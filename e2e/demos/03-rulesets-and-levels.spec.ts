import { expect, test } from "@playwright/test";
import {
  clickOnCanvas,
  demoClick,
  demoSelect,
  installDemoCursor,
  openAol,
  setupEpisode,
  showIntroSplash,
  showOutroSplash,
  type EpisodeContext,
} from "../fixtures/demoHarness";

const NARRATION = {
  settings: "Conway's Game of Life is only the beginning. Open Settings to explore fourteen game mode presets and over fifty cellular automaton rulesets.",
  rulesets: "Switch to HighLife for self-replicators, Seeds for explosive chaos, or Life Without Death for permanent fortifications—each changes the physics of every stroke.",
  spaceInvaders: "Back on the main menu, launch Space Invaders. Your cursor is pre-loaded with a glider—click to fire upward and annihilate descending invaders on contact.",
  library: "Under the Library tab, you'll also find curated scenarios like Pillbox, Mothership, and Fire Line.",
  fireline: "Fire Line pits opposing glider guns across a line of static fire tiles, turning cellular automata into a living battlefield spectacle.",
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: "03-rulesets-and-levels",
    title: "Episode 3 — Rulesets, Space Invaders & Curated Levels",
    narrationLines: Object.values(NARRATION),
  });
});

test.beforeEach(({}, testInfo) => {
  ep?.demo.startSection(testInfo.title);
});

test.afterEach(async ({ page }, testInfo) => {
  const video = page.video();
  if (video) {
    rawVideoPath = await video.path();
  }
  passed = testInfo.status === "passed";
  ep?.demo.endSection(passed ? "passed" : "failed", testInfo.duration);
});

test.afterAll(async () => {
  await ep?.stopAll(passed, rawVideoPath);
});

test("Episode 3: Explore rulesets, Space Invaders mode, and Fire Line curated level", async ({
  page,
}) => {
  if (!ep) throw new Error("Episode context not initialized");
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: "Episode 3",
    title: "Rulesets, Space Invaders & Curated Levels",
    subtitle: "Switch cellular automaton physics, fire gliders in Space Invaders, and watch Fire Line unfold.",
    commands: ["50+ Rulesets", "Space Invaders", "Curated Levels"],
  });

  await openAol(page, appUrl);
  await expect(page.locator("#overlay")).toBeVisible();

  await narrator.speakDuring(page, NARRATION.settings, async () => {
    await demoClick(page, page.locator("#settings-button"), paced, 400);
    await expect(page.locator("#settings-overlay")).toBeVisible();
  });

  await narrator.speakDuring(page, NARRATION.rulesets, async () => {
    await demoSelect(page, page.locator("#setting-game-mode"), "armada", paced, 400);
    await demoSelect(page, page.locator("#setting-ruleset"), "highlife", paced, 450);
    await demoSelect(page, page.locator("#setting-ruleset"), "seeds", paced, 450);
    await demoSelect(page, page.locator("#setting-ruleset"), "life_without_death", paced, 450);
    await demo.capture(page, "settings-rulesets", "Settings panel with Game Mode presets and 50+ cellular automaton rulesets.");
    await demoClick(page, page.locator("#settings-reset-button"), paced, 300);
    await demoClick(page, page.locator("#settings-back-button"), paced, 350);
    await expect(page.locator("#settings-overlay")).toBeHidden();
  });

  await narrator.speakDuring(page, NARRATION.spaceInvaders, async () => {
    await demoClick(page, page.locator("#space-invaders-btn"), paced, 500);
    await expect(page.locator("#overlay")).toBeHidden();
    await clickOnCanvas(page, "#game-canvas", [0.35, 0.78], paced, 350);
    await clickOnCanvas(page, "#game-canvas", [0.52, 0.78], paced, 350);
    await clickOnCanvas(page, "#game-canvas", [0.68, 0.78], paced, 450);
  });
  await demo.capture(page, "space-invaders", "Space Invaders mode firing gliders upward against descending formations.");

  await narrator.speakDuring(page, NARRATION.library, async () => {
    await demoClick(page, page.locator("#game-menu-button"), paced, 250);
    page.once("dialog", (d) => d.accept());
    await demoClick(page, page.locator("#gm-exit"), paced, 350);
    await expect(page.locator("#overlay")).toBeVisible();
    await demoClick(page, page.locator('.menu-tab[data-tab="library"]'), paced, 400);
    await expect(page.locator("#level-catalog-section")).toBeVisible();
  });
  await demo.capture(page, "curated-level-catalog", "Library tab showcasing curated scenarios.");

  await narrator.speakDuring(page, NARRATION.fireline, async () => {
    const firelineCard = page.locator('#level-catalog-section a.level-catalog-card[href*="fireline"]');
    await demoClick(page, firelineCard, paced, 600);
    await expect(page.locator("#overlay")).toBeHidden();
    await narrator.pause(page, 1800);
  });
  await demo.capture(page, "fire-line-spectacle", "Fire Line curated level: opposing glider guns firing across fire tiles.");

  await showOutroSplash(page, narrator);
});
