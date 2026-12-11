#!/usr/bin/env node
/**
 * Builds a clean, self-contained static bundle in `dist/` for GitHub Pages and static hosting.
 * When `STANDALONE=1`, strips the managed `cognotik:game-bar` block and optional `/js/multiplayer.js`
 * script tag from `dist/index.html` so forks have zero 404 console errors.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = resolve(ROOT, 'dist');
const STANDALONE = process.env.STANDALONE === '1';

const RUNTIME_ENTRIES = [
  'index.html',
  'privacy.html',
  'style.css',
  'sw.js',
  'manifest.json',
  'robots.txt',
  'sitemap.xml',
  'logo.svg',
  'favicon.svg',
  'favicon-32.png',
  'apple-touch-icon.png',
  'icon.png',
  'icon-192.png',
  'icon-512.png',
  'maskable-512.png',
  'og-image.png',
  'COGNOTIK.md',
  'play_guide.md',
  'console_guide.md',
  'bookmarks.md',
  'mechanics_and_theme.md',
  'src',
  'levels',
  'icons',
  'screenshot',
];

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

for (const entry of RUNTIME_ENTRIES) {
  const srcPath = resolve(ROOT, entry);
  if (existsSync(srcPath)) {
    cpSync(srcPath, resolve(DIST, entry), { recursive: true });
  }
}

if (STANDALONE) {
  const indexPath = resolve(DIST, 'index.html');
  if (existsSync(indexPath)) {
    let html = readFileSync(indexPath, 'utf8');
    html = html.replace(
      /[ \t]*<!--\s*cognotik:game-bar:start[\s\S]*?cognotik:game-bar:end\s*-->\r?\n?/gi,
      ''
    );
    html = html.replace(
      /[ \t]*<script\b[^>]*\bsrc=["']\/js\/multiplayer\.js["'][^>]*>\s*<\/script>\r?\n?/gi,
      ''
    );
    writeFileSync(indexPath, html, 'utf8');
  }
}

writeFileSync(resolve(DIST, '.nojekyll'), '', 'utf8');
console.log(`[build] Built dist/ (standalone=${STANDALONE})`);
