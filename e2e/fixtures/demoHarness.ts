import path from "node:path";
import type { Page } from "@playwright/test";
import {
  createDemoHarness,
  demoClick,
  demoClickCanvas,
  demoClickPoint,
  demoDragCanvas,
  demoHoverPoint,
  demoPressKey,
  demoSelect,
  demoSetRange,
  demoType,
  installDemoCursor,
  type EpisodeContext,
} from "@cognotik/e2e-demo-kit";

export {
  demoClick,
  demoClickCanvas,
  demoClickPoint,
  demoDragCanvas,
  demoHoverPoint,
  demoPressKey,
  demoSelect,
  demoSetRange,
  demoType,
  installDemoCursor,
  type EpisodeContext,
};

const E2E_ROOT = path.resolve(import.meta.dirname, "..");
const REPO_ROOT = path.resolve(E2E_ROOT, "..");

export const harness = createDemoHarness({
  projectName: "The Arcade of Life",
  brandLabel: "The Arcade of Life · Cellular Automaton Arcade",
  repoRoot: REPO_ROOT,
  repoUrl: "https://aol.cognotik.com",
  installCmd: "npm run serve",
});

export const {
  DEMO_ROOT,
  SERIES_DIR,
  setupEpisode,
  defineEpisode,
  showIntroSplash,
  showOutroSplash,
  buildSeriesIndex,
} = harness;

/**
 * Opens The Arcade of Life with the photosensitivity warning pre-acknowledged
 * so the main menu or target level appears immediately.
 */
export async function openAol(
  page: Page,
  appUrl: string,
  query = "",
): Promise<void> {
  await page.addInitScript(() => {
    try {
      localStorage.setItem("arcadeOfLifeEpilepsyAcknowledged", "true");
    } catch {
      /* ignore */
    }
  });
  const target = query ? `${appUrl}${query.startsWith("?") ? query : `?${query}`}` : appUrl;
  await page.goto(target, { waitUntil: "domcontentloaded" });
  await page.locator("#game-canvas").waitFor({ state: "visible" });
}

/**
 * Smoothly moves the pointer (and visible demo cursor) to a normalized [x, y]
 * coordinate inside a canvas and clicks.
 */
export async function clickOnCanvas(
  page: Page,
  canvasSelector: string,
  norm: [number, number],
  paced: boolean,
  pauseAfterMs = 260,
): Promise<void> {
  const canvas = page.locator(canvasSelector);
  const box = await canvas.boundingBox();
  if (!box) throw new Error(`Canvas not visible: ${canvasSelector}`);
  const x = box.x + box.width * norm[0];
  const y = box.y + box.height * norm[1];

  if (paced) {
    await page.evaluate(([cx, cy]) => {
      (window as any).__demoCursorMove?.(cx, cy);
    }, [x, y]);
    await page.mouse.move(x, y, { steps: 10 });
    await page.waitForTimeout(220);
    await page.evaluate(([cx, cy]) => {
      (window as any).__demoCursorClick?.(cx, cy);
    }, [x, y]);
  }
  await page.mouse.click(x, y);
  if (paced && pauseAfterMs > 0) {
    await page.waitForTimeout(pauseAfterMs);
  }
}

/**
 * Drags across a canvas from one normalized [x, y] point to another, moving
 * the visible demo cursor along the stroke.
 */
export async function dragOnCanvas(
  page: Page,
  canvasSelector: string,
  fromNorm: [number, number],
  toNorm: [number, number],
  paced: boolean,
  pauseAfterMs = 260,
): Promise<void> {
  const canvas = page.locator(canvasSelector);
  const box = await canvas.boundingBox();
  if (!box) throw new Error(`Canvas not visible: ${canvasSelector}`);

  const x0 = box.x + box.width * fromNorm[0];
  const y0 = box.y + box.height * fromNorm[1];
  const x1 = box.x + box.width * toNorm[0];
  const y1 = box.y + box.height * toNorm[1];

  if (paced) {
    await page.evaluate(([cx, cy]) => {
      (window as any).__demoCursorMove?.(cx, cy);
    }, [x0, y0]);
    await page.mouse.move(x0, y0, { steps: 8 });
    await page.waitForTimeout(200);
    await page.evaluate(([cx, cy]) => {
      (window as any).__demoCursorClick?.(cx, cy);
    }, [x0, y0]);
  } else {
    await page.mouse.move(x0, y0);
  }

  await page.mouse.down();
  const steps = paced ? 16 : 6;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    await page.mouse.move(x, y);
    if (paced) {
      await page.evaluate(([cx, cy]) => {
        (window as any).__demoCursorMove?.(cx, cy);
      }, [x, y]);
      await page.waitForTimeout(22);
    }
  }
  await page.mouse.up();

  if (paced && pauseAfterMs > 0) {
    await page.waitForTimeout(pauseAfterMs);
  }
}
