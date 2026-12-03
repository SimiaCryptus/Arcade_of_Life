import { expect, test } from "@playwright/test";
import {
  clickOnCanvas,
  demoClick,
  demoSelect,
  demoType,
  dragOnCanvas,
  installDemoCursor,
  openAol,
  setupEpisode,
  showIntroSplash,
  showOutroSplash,
  type EpisodeContext,
} from "../fixtures/demoHarness";

const NARRATION = {
  openDesigner: "Open the Library tab and launch the Level Designer to craft your own cellular automaton scenarios from scratch.",
  mapTools: "Name your scenario, pick a ruleset, and paint static barriers, persistent fire tiles, and cities directly onto the grid.",
  tabs: "Customize allowed tools and patterns, override the visual color theme, or bake full engine settings right into the level file.",
  play: "Click Save and Play to launch your custom scenario immediately and watch your creation come alive.",
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: "04-level-designer",
    title: "Episode 4 — Level Designer & Custom Scenarios",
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

test("Episode 4: Build a custom scenario in Level Designer and launch it", async ({
  page,
}) => {
  if (!ep) throw new Error("Episode context not initialized");
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: "Episode 4",
    title: "Level Designer & Custom Scenarios",
    subtitle: "Paint barriers, fire lines, and cities, tune themes and rulesets, then launch your level in one click.",
    commands: ["Level Designer", "Map & Theme", "Save & Play"],
  });

  await openAol(page, appUrl);
  await expect(page.locator("#overlay")).toBeVisible();

  await narrator.speakDuring(page, NARRATION.openDesigner, async () => {
    await demoClick(page, page.locator('.menu-tab[data-tab="library"]'), paced, 300);
    await demoClick(page, page.locator("#level-designer-button"), paced, 500);
    await expect(page.locator("#ld-canvas")).toBeVisible();
  });

  await narrator.speakDuring(page, NARRATION.mapTools, async () => {
    await demoType(page, page.locator("#ld-name"), "Citadel Demo", paced, 300);
    await demoSelect(page, page.locator("#ld-ruleset"), "highlife", paced, 300);

    // Paint static barrier walls with Line tool
    await demoClick(page, page.locator('.ld-mode-btn[data-mode="line"]'), paced, 250);
    await demoClick(page, page.locator('.ld-target-btn[data-target="barrier"]'), paced, 250);
    await dragOnCanvas(page, "#ld-canvas", [0.2, 0.55], [0.42, 0.55], paced, 250);
    await dragOnCanvas(page, "#ld-canvas", [0.58, 0.55], [0.8, 0.55], paced, 250);

    // Paint a central fire bridge
    await demoClick(page, page.locator('.ld-target-btn[data-target="fire"]'), paced, 250);
    await dragOnCanvas(page, "#ld-canvas", [0.44, 0.45], [0.56, 0.45], paced, 250);

    // Place two cities at the bottom
    await demoClick(page, page.locator('.ld-mode-btn[data-mode="city"]'), paced, 250);
    await clickOnCanvas(page, "#ld-canvas", [0.3, 0.85], paced, 250);
    await clickOnCanvas(page, "#ld-canvas", [0.7, 0.85], paced, 300);
  });
  await demo.capture(page, "designer-map", "Custom Citadel Demo level with barriers, fire line, and cities.");

  await narrator.speakDuring(page, NARRATION.tabs, async () => {
    await demoClick(page, page.locator('.ld-tab[data-tab="tools"]'), paced, 450);
    await demoClick(page, page.locator('.ld-tab[data-tab="theme"]'), paced, 450);
    await demo.capture(page, "designer-theme", "Level Designer Color Theme tab for per-level visual overrides.");
    await demoClick(page, page.locator('.ld-tab[data-tab="settings"]'), paced, 450);
    await demoClick(page, page.locator('.ld-tab[data-tab="map"]'), paced, 350);
  });

  await narrator.speakDuring(page, NARRATION.play, async () => {
    await demoClick(page, page.locator("#ld-play-btn"), paced, 500);
    await expect(page.locator("#level-designer-content")).toBeHidden();
    await narrator.pause(page, 1200);
  });
  await demo.capture(page, "custom-level-live", "Playing the custom Citadel Demo scenario live.");

  await showOutroSplash(page, narrator);
});
