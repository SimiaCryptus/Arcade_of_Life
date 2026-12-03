import { expect, test } from "@playwright/test";
import {
  clickOnCanvas,
  demoClick,
  demoSelect,
  demoType,
  installDemoCursor,
  openAol,
  setupEpisode,
  showIntroSplash,
  showOutroSplash,
  type EpisodeContext,
} from "../fixtures/demoHarness";

const NARRATION = {
  openZoo: "Open the Library tab and launch the Pattern Zoo to explore hundreds of live-animated cellular automaton patterns.",
  browse: "Every card simulates in real time, from still lifes and oscillators to spaceships, methuselahs, and glider guns.",
  search: "Filter by category or search by name—let's search for a glider gun and inspect it up close.",
  detail: "The detail inspector tracks generation and population live, with step, pause, speed, and a one-click Place in Game button.",
  deploy: "Click Place in Game to jump straight onto the battlefield with your chosen pattern loaded on the cursor, ready to stamp.",
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: "02-pattern-zoo",
    title: "Episode 2 — Pattern Zoo & Live Previews",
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

test("Episode 2: Browse Pattern Zoo, inspect a pattern, and deploy it in-game", async ({
  page,
}) => {
  if (!ep) throw new Error("Episode context not initialized");
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: "Episode 2",
    title: "Pattern Zoo & Live Previews",
    subtitle: "Search 600+ documented Life patterns, inspect live evolutions, and deploy them into combat.",
    commands: ["Pattern Zoo", "Live Inspector", "Place in Game"],
  });

  await openAol(page, appUrl);
  await expect(page.locator("#overlay")).toBeVisible();

  await narrator.speakDuring(page, NARRATION.openZoo, async () => {
    await demoClick(page, page.locator('.menu-tab[data-tab="library"]'), paced, 300);
    await demoClick(page, page.locator("#pattern-zoo-button"), paced, 500);
    await expect(page.locator("#pattern-zoo-grid")).toBeVisible();
  });

  await narrator.say(page, NARRATION.browse);
  await demo.capture(page, "pattern-zoo-grid", "Live-animated Pattern Zoo catalog.");

  await narrator.speakDuring(page, NARRATION.search, async () => {
    await demoType(page, page.locator("#pz-search"), "gosper", paced, 400);
    await expect(page.locator("#pattern-zoo-grid .pz-card").first()).toBeVisible();
    await narrator.pause(page, 400);
    await demoClick(page, page.locator("#pattern-zoo-grid .pz-card").first(), paced, 500);
    await expect(page.locator("#pattern-zoo-detail")).toBeVisible();
  });

  await narrator.say(page, NARRATION.detail);
  await demo.capture(page, "pattern-zoo-detail", "Live Pattern Zoo detail inspector with generation and population counters.");

  await narrator.speakDuring(page, NARRATION.deploy, async () => {
    const placeBtn = page.locator("#pz-detail-place");
    if (await placeBtn.isVisible()) {
      await demoClick(page, placeBtn, paced, 400);
    } else {
      await demoClick(page, page.locator("#pz-detail-back"), paced, 250);
      await demoClick(page, page.locator("#pattern-zoo-close-button"), paced, 250);
      await demoClick(page, page.locator('.menu-tab[data-tab="play"]'), paced, 250);
      await demoClick(page, page.locator("#start-button"), paced, 400);
    }
    // If still on main menu after placing, start Missile Defender
    if (await page.locator("#overlay").isVisible()) {
      await demoClick(page, page.locator('.menu-tab[data-tab="play"]'), paced, 200);
      await demoClick(page, page.locator("#start-button"), paced, 400);
    }
    await expect(page.locator("#overlay")).toBeHidden();
    await clickOnCanvas(page, "#game-canvas", [0.5, 0.72], paced, 600);
    await narrator.pause(page, 600);
  });
  await demo.capture(page, "pattern-deployed", "Zoo pattern deployed directly onto the Missile Defender battlefield.");

  await showOutroSplash(page, narrator);
});
