import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  DEFAULT_CALIBRATION_TIERS,
  DemoNarrator,
  DemoReport,
  DemoTimeline,
  SKILL_PROFILES,
  buildPlaytestConfigUrl,
  createSeededRng,
  createStagnationWatchdog,
  getDifficultyMeta,
  installDemoCursor,
  startStaticServer,
  summarizePlaytestTrials,
  writePlaytestArtifacts,
  type PlaytestConfigSnapshot,
  type PlaytestLiveMetrics,
  type PlaytestTrialRecord,
  type SkillProfileName,
  type TrialOutcome,
} from "@cognotik/e2e-demo-kit";
import { DEMO_ROOT, harness, showIntroSplash, showOutroSplash } from "../fixtures/demoHarness.ts";

const PLAYTEST_DIR = path.join(DEMO_ROOT, "playtest");
const TRIALS_PER_TIER = Math.max(
  1,
  Number.parseInt(process.env.PLAYTEST_TRIALS ?? "3", 10) || 3,
);
const TIERS = (process.env.PLAYTEST_TIERS ?? DEFAULT_CALIBRATION_TIERS.join(","))
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const MAX_TRIAL_MS = Math.max(
  6_000,
  Number.parseInt(process.env.PLAYTEST_MAX_TRIAL_MS ?? "14000", 10) || 14_000,
);

const NARRATION = {
  intro:
    "Welcome to The Arcade of Life difficulty calibration report. A fair Playwright defender watches incoming cellular gliders and draws defensive barricades with real pointer strokes.",
  grade3:
    "At Grade 3, half-speed ticks, single-direction gliders, six cities, and abundant ink let beginners learn cellular interception.",
  normal:
    "At Grade 10 Normal, dual-diagonal gliders, enemy bases, and standard ink regeneration establish the signature arcade pace.",
  insane:
    "At Insane difficulty, spaceships, friendly-fire hardcore rules, scarce ink, and only three cities create relentless pressure.",
  outro:
    "All trial statistics, difficulty curves, and clickable configuration links are captured in the companion HTML report.",
} as const;

interface AolVisibleState {
  canvasRect: { x: number; y: number; width: number; height: number };
  gridCols: number;
  gridRows: number;
  drawZoneFraction: number;
  ink: number;
  maxInk: number;
  citiesAlive: number;
  wave: number;
  threats: Array<{ nx: number; ny: number }>;
}

async function runAolTrial(
  page: Page,
  appUrl: string,
  difficultyId: string,
  seed: string,
  skill: SkillProfileName,
  options?: { maxMs?: number; captureMid?: (label: string) => Promise<void> },
): Promise<PlaytestTrialRecord> {
  const profile = SKILL_PROFILES[skill];
  const rng = createSeededRng(`${difficultyId}:${seed}:${skill}`);
  const maxMs = options?.maxMs ?? MAX_TRIAL_MS;

  await page.addInitScript(() => {
    try {
      localStorage.setItem("arcadeOfLifeEpilepsyAcknowledged", "true");
    } catch {
      /* ignore */
    }
  });

  const queryUrl = buildPlaytestConfigUrl(appUrl, {
    difficultyId,
    seed,
  });

  await page.goto(queryUrl, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => Boolean((window as any).__cognotikPlaytest));

  const startVisible = await page.locator("#start-button").isVisible().catch(() => false);
  if (startVisible) {
    await page.locator("#start-button").click().catch(() => {});
  }
  await page.waitForTimeout(200);

  const watchdog = createStagnationWatchdog({
    maxStagnantMs: 8_000,
    maxTotalMs: maxMs,
  });

  let outcome: TrialOutcome = "timeout";
  let capturedMid = false;
  let strokes = 0;
  let lastDrawAt = 0;

  while (true) {
    const snap = await page.evaluate(() => {
      const pt = (window as any).__cognotikPlaytest;
      if (!pt) return null;
      return {
        phase: pt.getPhase() as string,
        metrics: pt.getMetrics() as PlaytestLiveMetrics,
        visible: pt.getVisibleState() as AolVisibleState,
      };
    });
    if (!snap) break;

    if (snap.phase === "won") {
      outcome = "won";
      break;
    }
    if (snap.phase === "lost") {
      outcome = "lost";
      break;
    }

    const now = Date.now();
    if (
      snap.phase === "playing" &&
      snap.visible.ink >= 10 &&
      now - lastDrawAt >= Math.max(380, profile.reactionMs * 2.2)
    ) {
      const rect = snap.visible.canvasRect;
      if (rect.width > 0 && rect.height > 0) {
        const minDrawNy = Math.max(0.52, 1 - snap.visible.drawZoneFraction + 0.04);
        let targetNx = 0.2 + rng() * 0.6;
        let targetNy = minDrawNy + rng() * (0.82 - minDrawNy);
        if (snap.visible.threats.length > 0) {
          const lowest = snap.visible.threats.reduce((a, b) => (b.ny > a.ny ? b : a));
          targetNx = Math.max(
            0.08,
            Math.min(0.92, lowest.nx + (rng() - 0.5) * 0.14 * (1 + profile.jitter)),
          );
          targetNy = Math.max(minDrawNy, Math.min(0.84, Math.max(lowest.ny + 0.08, minDrawNy + 0.04)));
        }
        const x0 = rect.x + targetNx * rect.width - 18;
        const x1 = rect.x + targetNx * rect.width + 18;
        const y0 = rect.y + targetNy * rect.height;
        await page.mouse.move(x0, y0);
        await page.mouse.down();
        await page.mouse.move(x1, y0, { steps: 4 });
        await page.mouse.up();
        strokes += 1;
        lastDrawAt = now;
      }
    }

    if (
      !capturedMid &&
      options?.captureMid &&
      watchdog.elapsedMs() >= Math.min(3000, maxMs * 0.45)
    ) {
      capturedMid = true;
      await options.captureMid(`${difficultyId} (${seed})`);
    }

    const fp = `${snap.metrics.score}:${snap.visible.citiesAlive}:${snap.visible.ink}:${strokes}:${Math.floor(snap.metrics.elapsedMs / 500)}`;
    const status = watchdog.tick(fp);
    if (status !== "ok") {
      outcome = status;
      break;
    }

    await page.waitForTimeout(90);
  }

  const finalSnap = await page.evaluate(() => {
    const pt = (window as any).__cognotikPlaytest;
    return {
      cfg: pt.getConfig() as PlaytestConfigSnapshot,
      metrics: pt.getMetrics() as PlaytestLiveMetrics,
    };
  });

  return {
    gameId: "aol",
    difficultyId,
    difficultyRank: getDifficultyMeta(difficultyId).rank,
    levelOrMode: finalSnap.cfg.levelOrMode ?? "missile_defender",
    seed,
    skillProfile: skill,
    outcome,
    score: finalSnap.metrics.score,
    elapsedMs: Math.max(finalSnap.metrics.elapsedMs, watchdog.elapsedMs()),
    moves: Math.max(strokes, finalSnap.metrics.moves ?? 0),
    progress: finalSnap.metrics.progress ?? 0,
    mistakes: finalSnap.metrics.mistakes ?? 0,
    configUrl: buildPlaytestConfigUrl("../../index.html", {
      difficultyId,
      seed,
    }),
    params: finalSnap.cfg.params,
    custom: finalSnap.metrics.custom,
    timestamp: new Date().toISOString(),
  };
}

test.describe("The Arcade of Life — Fair Playtest & Difficulty Calibration", () => {
  test("runs multi-seed difficulty benchmark and builds narrated HTML analysis report", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const server = await (harness.config.startServer
      ? harness.config.startServer()
      : startStaticServer({
          rootDir: harness.config.repoRoot,
          ...(harness.config.server ?? {}),
        }));

    const timeline = new DemoTimeline({
      slug: "playtest",
      title: "The Arcade of Life — Difficulty Playtest & Calibration",
    });
    const report = new DemoReport({
      demoDir: PLAYTEST_DIR,
      demoRoot: DEMO_ROOT,
      slug: "playtest",
      title: "The Arcade of Life — Difficulty Playtest & Calibration Report",
      projectName: "The Arcade of Life",
      tokensCssPath: harness.config.tokensCssPath,
      timeline,
    });
    const narrator = new DemoNarrator({
      demoDir: PLAYTEST_DIR,
      ...(harness.config.narrator ?? {}),
    });

    report.init();
    await installDemoCursor(page);
    await narrator.prerender(Object.values(NARRATION));
    narrator.start();

    const trials: PlaytestTrialRecord[] = [];

    try {
      await showIntroSplash(page, narrator, {
        badge: "Playtest Analysis",
        title: "The Arcade of Life",
        subtitle: "Fair Simulated Defender · Empirical Difficulty Calibration",
        commands: ["playtest:bench", "playtest:report"],
      });

      report.startSection("Empirical Benchmark Sweep");
      report.logNarration(NARRATION.intro);

      const showcaseTiers = new Set(["grade-3", "grade-10", "insane"]);
      for (const tier of TIERS) {
        for (let i = 0; i < TRIALS_PER_TIER; i += 1) {
          const seed = `cal-${String(i + 1).padStart(2, "0")}`;
          const isShowcase = i === 0 && showcaseTiers.has(tier);
          const rec = await runAolTrial(page, server.url, tier, seed, "average", {
            captureMid: isShowcase
              ? async (label) => {
                  await report.capture(
                    page,
                    `mid-${tier}`,
                    `Live cellular interception at ${label}.`,
                  );
                }
              : undefined,
          });
          trials.push(rec);
        }
      }
      report.endSection("passed");

      report.startSection("Difficulty Contrast Showcase");
      for (const [tier, line] of [
        ["grade-3", NARRATION.grade3],
        ["grade-10", NARRATION.normal],
        ["insane", NARRATION.insane],
      ] as const) {
        report.logNarration(line);
        await narrator.speakDuring(page, line, async () => {
          await runAolTrial(page, server.url, tier, "showcase-01", "average", {
            maxMs: narrator.enabled ? 7000 : 2500,
          });
        });
        await report.capture(
          page,
          `showcase-${tier}`,
          `End-of-clip grid state at ${getDifficultyMeta(tier).label}.`,
        );
      }
      report.endSection("passed");

      const summary = summarizePlaytestTrials(trials, {
        gameId: "aol",
        gameTitle: "The Arcade of Life",
        archetype: "Cellular Automaton Strategy Defense",
        scoringMode: "endless-score",
        notes: [
          `Fair pointer-drawing defender (average profile: ${SKILL_PROFILES.average.reactionMs}ms reaction latency, ${Math.round(SKILL_PROFILES.average.jitter * 100)}% aim jitter).`,
          `Tested ${TRIALS_PER_TIER} seeded trials across ${TIERS.length} difficulty tiers.`,
        ],
      });
      writePlaytestArtifacts(PLAYTEST_DIR, trials, summary);
      report.attachPlaytestSummary(summary);

      report.startSection("Calibration Summary");
      report.logNarration(NARRATION.outro);
      await narrator.say(page, NARRATION.outro);
      await showOutroSplash(page, narrator);
      report.endSection("passed");

      expect(trials.length).toBeGreaterThan(0);
    } finally {
      const video = page.video();
      await page.close().catch(() => {});
      const rawVideoPath = video ? await video.path().catch(() => undefined) : undefined;
      if (narrator.enabled && rawVideoPath) {
        const composed = narrator.composeVideo(rawVideoPath);
        if (composed) {
          report.setVideo(composed);
        }
      }
      report.write();
      await server.stop();
    }
  });
});
