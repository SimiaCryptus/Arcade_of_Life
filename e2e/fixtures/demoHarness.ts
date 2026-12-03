import { existsSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import type { Page } from "@playwright/test";
import { DemoReport } from "../demoReport";
import { DemoNarrator } from "../narrator";
import { createSplashHelpers } from "./splash";
import { demoClick, demoSelect, demoType, installDemoCursor } from "./uiMotion";

export { demoClick, demoSelect, demoType, installDemoCursor };

const PROJECT_NAME = "The Arcade of Life";
const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
export const DEMO_ROOT = path.join(REPO_ROOT, "demo");
export const SERIES_DIR = path.join(DEMO_ROOT, "series");

const splash = createSplashHelpers({
  brandLabel: "The Arcade of Life · Cellular Automaton Arcade",
  repoUrl: "https://aol.cognotik.com",
  installCmd: "npm run serve",
});

export const { showIntroSplash, showOutroSplash } = splash;

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".md": "text/markdown; charset=utf-8",
  ".woff2": "font/woff2",
};

interface LocalServer {
  url: string;
  stop: () => Promise<void>;
}

async function startAolServer(): Promise<LocalServer> {
  const server = http.createServer((req, res) => {
    const rawUrl = req.url ?? "/";
    const pathname = decodeURIComponent(rawUrl.split("?")[0] || "/");
    const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const filePath = path.resolve(REPO_ROOT, rel);

    if (!filePath.startsWith(REPO_ROOT)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }

    if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] ?? "application/octet-stream";
    res.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
    });
    res.end(readFileSync(filePath));
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("Failed to bind local Arcade of Life server");
  }
  const url = `http://127.0.0.1:${addr.port}/`;
  return {
    url,
    stop: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

export interface EpisodeContext {
  slug: string;
  title: string;
  appUrl: string;
  demo: DemoReport;
  narrator: DemoNarrator;
  stopAll: (passed: boolean, rawVideoPath?: string) => Promise<void>;
}

export async function setupEpisode(options: {
  slug: string;
  title: string;
  narrationLines: readonly string[];
}): Promise<EpisodeContext> {
  const episodeDir = path.join(SERIES_DIR, options.slug);
  const demo = new DemoReport({
    demoDir: episodeDir,
    demoRoot: DEMO_ROOT,
    title: options.title,
    projectName: PROJECT_NAME,
  });
  const narrator = new DemoNarrator();

  demo.init();
  await narrator.prerender(options.narrationLines);

  if (process.env.DEMO_THEME?.trim()) {
    demo.setTheme(process.env.DEMO_THEME.trim());
  }

  const server = await startAolServer();

  return {
    slug: options.slug,
    title: options.title,
    appUrl: server.url,
    demo,
    narrator,
    stopAll: async (passed: boolean, rawVideoPath?: string) => {
      try {
        if (passed && narrator.enabled && rawVideoPath) {
          const composed = narrator.composeVideo(rawVideoPath, demo.demoDir, "video");
          demo.setVideo({
            videoRelPath: path.basename(composed.videoPath),
            srtRelPath: path.basename(composed.srtPath),
            vttRelPath: path.basename(composed.vttPath),
            ttsProvider: composed.provider,
            durationSec: composed.durationSec,
            cueCount: composed.cueCount,
          });
        }
      } finally {
        narrator.cleanup();
        demo.write();
        await server.stop();
      }
    },
  };
}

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
