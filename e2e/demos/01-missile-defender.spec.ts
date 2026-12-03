import { expect, test } from "@playwright/test";
import {
  clickOnCanvas,
  demoClick,
  demoSelect,
  dragOnCanvas,
  installDemoCursor,
  openAol,
  setupEpisode,
  showIntroSplash,
  showOutroSplash,
  type EpisodeContext,
} from "../fixtures/demoHarness";

const NARRATION = {
  menu: "Welcome to The Arcade of Life, a cellular automaton arcade where Conway's Game of Life becomes your defense system.",
  launch: "Start Missile Defender to protect your cities from waves of descending enemy gliders.",
  freehand: "Draw living cyan cells in the lower draw zone. Every stroke evolves under Conway's rules and annihilates red missiles on contact.",
  lineTool: "Switch to the Line tool to lay down a clean horizontal barrier that blooms into a wide intercepting wave.",
  patternStamp: "Open Pattern mode and select a Lightweight Spaceship or R-Pentomino to stamp ready-made Life artillery straight onto the board.",
  closing: "Pause or step generation by generation at any time to study how your living defenses unfold.",
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: "01-missile-defender",
    title: "Episode 1 — Missile Defender & Living Defenses",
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

test("Episode 1: Launch Missile Defender, draw freehand, lines, and stamp patterns", async ({
  page,
}) => {
  if (!ep) throw new Error("Episode context not initialized");
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: "Episode 1",
    title: "Missile Defender & Living Defenses",
    subtitle: "Draw cells, lines, and classic Life patterns to intercept descending enemy gliders.",
    commands: ["Missile Defender", "Freehand & Line", "Pattern Stamp"],
  });

  await openAol(page, appUrl);
  await expect(page.locator("#overlay")).toBeVisible();

  await narrator.say(page, NARRATION.menu);
  await demo.capture(page, "main-menu", "The Arcade of Life main menu.");

  await narrator.speakDuring(page, NARRATION.launch, async () => {
    await demoClick(page, page.locator("#start-button"), paced, 500);
    await expect(page.locator("#overlay")).toBeHidden();
    await narrator.pause(page, 800);
  });
  await demo.capture(page, "missile-defender-start", "Missile Defender battlefield with cities and incoming waves.");

  await narrator.speakDuring(page, NARRATION.freehand, async () => {
    await dragOnCanvas(page, "#game-canvas", [0.22, 0.72], [0.38, 0.68], paced, 300);
    await dragOnCanvas(page, "#game-canvas", [0.62, 0.72], [0.78, 0.68], paced, 400);
    await narrator.pause(page, 600);
  });
  await demo.capture(page, "freehand-defenses", "Freehand living defenses evolving under Conway's Game of Life.");

  await narrator.speakDuring(page, NARRATION.lineTool, async () => {
    await demoClick(page, page.locator("#mode-dropdown-trigger"), paced, 250);
    await demoClick(page, page.locator('.mode-option[data-mode="line"]'), paced, 300);
    await dragOnCanvas(page, "#game-canvas", [0.35, 0.62], [0.65, 0.62], paced, 500);
    await narrator.pause(page, 700);
  });
  await demo.capture(page, "line-wave", "Horizontal line defense expanding into an intercepting wave.");

  await narrator.speakDuring(page, NARRATION.patternStamp, async () => {
    await demoClick(page, page.locator("#mode-dropdown-trigger"), paced, 250);
    await demoClick(page, page.locator('.mode-option[data-mode="pattern"]'), paced, 250);
    await demoSelect(page, page.locator("#pattern-presets"), "rpentomino", paced, 300);
    await clickOnCanvas(page, "#game-canvas", [0.5, 0.72], paced, 350);
    await demoSelect(page, page.locator("#pattern-presets"), "glider", paced, 250);
    await clickOnCanvas(page, "#game-canvas", [0.3, 0.76], paced, 400);
  });
  await demo.capture(page, "pattern-stamps", "Stamped R-Pentomino and glider artillery evolving in the draw zone.");

  await narrator.say(page, NARRATION.closing);
  await showOutroSplash(page, narrator);
});
