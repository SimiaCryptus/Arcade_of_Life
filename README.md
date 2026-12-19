# The Arcade of Life

[![CI](https://github.com/SimiaCryptus/Arcade_of_Life/actions/workflows/ci.yml/badge.svg)](https://github.com/SimiaCryptus/Arcade_of_Life/actions/workflows/ci.yml)
[![Play on GitHub Pages](https://img.shields.io/badge/Play-GitHub%20Pages-brightgreen)](https://simiacryptus.github.io/Arcade_of_Life/)
[![Cognotik Games](https://img.shields.io/badge/Arcade-Cognotik%20Games-blue)](https://aol.cognotik.com)
[![License: LGPL v3](https://img.shields.io/badge/License-LGPL_v3-blue.svg)](LICENSE)

> **Draw living pixel patterns on a cellular automaton grid and watch them grow into shields, shockwaves, and counterattacks against waves of incoming missiles.**

![The Arcade of Life screenshot](screenshot/missile_defense.webp)

## Play Online

- **Play this repo (GitHub Pages):** https://simiacryptus.github.io/Arcade_of_Life/
- **Play on Cognotik:** https://aol.cognotik.com
- **Player guide & game overview:** See [`COGNOTIK.md`](COGNOTIK.md).

## Quick Start (Local Development)

Requires **Node.js 20+** ([download here](https://nodejs.org/)).

```bash
git clone https://github.com/SimiaCryptus/Arcade_of_Life.git
cd Arcade_of_Life
./setup
./serve
```

Open **http://localhost:8080** in your browser.
_(On Windows PowerShell/CMD, run `npm run setup` and `npm run serve`.)_

## Fork & Make It Yours

This repo is designed to be forked, customized, and self-hosted for free on GitHub Pages:

1. Click **Fork** at the top right of this repository.
2. In your fork, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push any change to `main` — your live playable version will automatically deploy to `https://<your-username>.github.io/Arcade_of_Life/`!

### Easy First Tweaks (5-Minute Experiments)

- **Tune wave pacing, grid size, or scoring:** Edit constants in `src/config.js` and `src/scoring.js`.
- **Add or tweak a cellular automaton ruleset:** Explore `src/rules/ruleset.js` and `src/rules/extraRulesets.js`, then verify with `npm run test:rules`.
- **Design a custom arcade level:** Edit or duplicate one of the JSON levels in `levels/` (for example `levels/invaders.json` or `levels/fireline.json`) and register it in `levels/index.json`.
- **Experiment with grid topologies:** See `src/topology.js` (square, hex, and triangular grids) and run `npm run test:topology`.

## Project Map

```text
├── index.html          # Main entry page & game HUD
├── style.css           # Stylesheet & theme tokens
├── levels/             # Built-in arcade & sandbox level JSON definitions
├── src/
│   ├── config.js       # Tunable game constants, defaults & difficulty presets
│   ├── rules/          # Cellular automaton rulesets, neighborhoods & exotic engines
│   ├── sim/            # CPU simulation backend & Hashlife cache
│   ├── patterns/       # Pattern library, parsers & metadata inference
│   ├── game/           # Arcade game modes & entities
│   └── main.js         # App entrypoint, loop & UI wiring
├── tests/              # Fast unit tests (run with ./test)
├── e2e/                # Playwright browser tests & narrated demo scripts
├── scripts/            # Build, version generation & asset scripts
├── COGNOTIK.md         # Player-facing arcade description
├── setup / serve / build / test / check  # Standard lifecycle scripts
└── .github/workflows/  # CI validation & GitHub Pages auto-deploy
```

## Scripts

| Command   | Windows / npm   | What it does                                            |
| :-------- | :-------------- | :------------------------------------------------------ |
| `./setup` | `npm run setup` | Checks Node version and installs dev dependencies       |
| `./serve` | `npm run serve` | Starts local dev server at `http://localhost:8080`      |
| `./test`  | `npm test`      | Runs fast unit tests (`./test --coverage` for coverage) |
| `./build` | `npm run build` | Builds standalone static bundle in `dist/`              |
| `./check` | `npm run check` | Runs format, lint, tests with coverage, and build       |

## Contributing & License

Ideas, bug reports, custom levels, patterns, and pull requests are all welcome! See [`CONTRIBUTING.md`](CONTRIBUTING.md) for a beginner-friendly walkthrough.

Licensed under the [GNU Lesser General Public License v3.0](LICENSE).
