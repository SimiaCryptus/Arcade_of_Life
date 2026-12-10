# The Arcade of Life — Multiplayer Design

> **Pattern:** Parallel Attack ("VS") + Seeded Race (Event-Driven, No Grid Sync)  
> **Players:** 2–4 (Salvo VS, default 2) · 2–8 (Seeded Survival Race)  
> **Server Primitives Used:** Monotonic `seq`, Ring Buffer (`?since=seq` replay), `targetId` routing (optional `claimKey` for match-win adjudication)  
> **Hosting / Origin:** Standalone subdomain `https://aol.cognotik.com` (`entry.json`, `deploy.sh`) and/or `https://games.cognotik.com/games/aol/`; shares `.cognotik.com` `HttpOnly` OAuth cookie

---

## 1. Concept & Player Experience

**The Arcade of Life** turns Conway's Game of Life into an arcade defense game where players sketch living shields, shockwaves, and counterattacks against waves of descending gliders and bases. In multiplayer, each player runs their own full-speed local cellular automaton (CA) board on the **same seeded wave schedule** and pressures rivals through discrete, high-impact **missile salvos**.

- **What playing with friends feels like:** You and a friend launch Missile Defender on identical wave seeds and rulesets. Clearing a wave cleanly, demolishing a Fortress, or sending a glider into the top return-fire dead zone launches a telegraphed **Incoming Salvo** onto your rival's top spawn line. A compact rival status strip shows each opponent's surviving cities, current wave, score, and incoming-attack alerts — creating Tetris-99-style tension without touching 60 Hz simulation performance.
- **Explicitly NOT synced:**
  - Individual CA cell grids (`grid.cells`, `cellAge`, `cellColor`), pen strokes, or WebGL/CPU backend ticks.
  - Particle bursts, shockwaves, camera pan/zoom, or SFX.
  - Sandbox / Level Designer / Story Mode / Pattern Zoo editing sessions (single-player only).

---

## 2. Codebase Readiness Audit

| Area                  | Current State in `games/aol/`                                                                                                                                                                                                                                                                                                                                                     | Multiplayer Impact / Gap                                                                                                                                                                                                                                                                                                                                                                                                                              |
| :-------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Core Architecture** | Modular ES modules orchestrated by `Game` in `src/main.js` (exposed as `window.game`, `window.MD`): `Grid` (`src/grid.js`), `Simulation` (`src/simulation.js`), `Missiles` (`src/entities/missiles.js`), `Cities` (`src/entities/cities.js`), `Defenses` (`src/entities/defenses.js`), `HUD` (`src/hud.js`), `ScoreManager` (`src/scoring.js`), `GameState` (`src/gameState.js`). | Clean separation of concerns; `GameState` already exposes pub/sub `onChange(fn)` and `src/simCallbacks.js` centralizes kill/city/return-fire hooks.                                                                                                                                                                                                                                                                                                   |
| **Existing Modes**    | `MissileDefenderMode` (`src/game/missileDefender.js`), `SpaceInvadersMode` (`src/game/spaceInvadersMode.js`), `StoryEngine` (`src/story.js`), `TowerDefenseManager` (`src/towerDefense.js`), custom JSON levels (`src/customLevelLoader.js`). No local 2P or AI opponent exists.                                                                                                  | `MissileDefenderMode` is the primary VS target; `SpaceInvadersMode` and custom levels fit Seeded Race with minimal glue.                                                                                                                                                                                                                                                                                                                              |
| **URL Settings**      | `src/urlParams.js` already supports `?mode=`, `?preset=`, `?ruleset=`, `?enemyRuleset=`, `?grid=`, `?cities=`, `?speed=`, `?ink=`, `?maxInk=`, `?regen=`, `?hardcore=`, `?nodry=`, `?seed=`, and `?level=`.                                                                                                                                                                       | Strong foundation. Must ignore cheat params (`?god=1`, `?cheats=1`, `?wave=`) when `?room=` is active.                                                                                                                                                                                                                                                                                                                                                |
| **RNG & Seeding**     | `src/urlParams.js` (`installSeededRandom(seed)`) **already implements `mulberry32`** and patches `Math.random`, saving `window._seededRandomSeed`.                                                                                                                                                                                                                                | **Two gaps:** (1) `installSeededRandom` is module-private (not exported) and only runs on initial URL parse; (2) `Math.random()` is shared by both gameplay (`src/entities/missiles.js` spawn jitter, Fisher-Yates shuffle, base placement) and cosmetic callers (`src/renderer.js` particles/shake, `src/simulation.js` cell colors, `src/audio.js` noise). `Missiles` needs a dedicated per-wave seeded PRNG so visual FX never desync wave spawns. |
| **Speed & Pause**     | `timeControl.js` and `Space` / `0–7` hotkeys (`src/hotkeys.js`) let players pause (`SPEED_MULTIPLIER = 0`) or slow-mo. `Game._checkAndPromptForReset()` pops `window.confirm()` on non-default settings.                                                                                                                                                                          | In multiplayer rooms, lock `CONFIG.SPEED_MULTIPLIER` to room `speed`, disable pause/step/cheats, and bypass `window.confirm()` in `applyRoomConfig()`.                                                                                                                                                                                                                                                                                                |
| **Boot Gate**         | `src/bootstrap.js` (`installEpilepsyGate`) delays `new Game()` until `#epilepsy-warning-overlay` is accepted (persisted in `localStorage['arcadeOfLifeEpilepsyAcknowledged']`).                                                                                                                                                                                                   | Wait to call `CognotikMultiplayer.registerGame()` until `Game` constructs (or buffer room join until after epilepsy acknowledgement).                                                                                                                                                                                                                                                                                                                 |
| **Origin, CSP & SW**  | Hosted at `https://aol.cognotik.com` (`deploy.sh`), no `<meta http-equiv="Content-Security-Policy">` in `index.html`. Loads `/js/game-bar.js` and respects `--cognotik-bar-height` / `--cognotik-safe-left` (`style.css`). **`sw.js` intercepts all same-origin `GET` requests with `cacheFirst()`** except `NEVER_CACHE = ['src/version.js']`.                                   | **Critical SW fix:** bypass `/api/mp/` and `/ws/mp/` in `sw.js` so auth/room requests are never cached. On `aol.cognotik.com`, either add CloudFront `/api/mp/*` + `/ws/mp/*` behaviors on the `aol` distribution or point the SDK to `https://games.cognotik.com` (reusing the `.cognotik.com` cookie with CORS `credentials: 'include'`).                                                                                                           |

---

## 3. Multiplayer Modes & Rules

### Mode 1: Salvo VS (`vs-salvo`, 2–4 Players, Default 2)

- **Setup:** All players start `MissileDefenderMode` simultaneously on `match:start` with identical `seed`, `preset`, `ruleset`, `enemyRuleset`, `grid`, `cities`, and locked `speed` (default `1.0x`).
- **Sending Attacks (`attack:missile_salvo`):**
  1. **Wave Clear** (`MissileDefenderMode.nextWave()`): emits a salvo of `min(2 + clearedWave, 8)` gliders (`SE`/`SW`; upgrades to `LWSS` on wave 4+).
  2. **Structure Kill** (`missiles.onBaseDestroyed` / `onTargetDestroyed` in `src/simCallbacks.js`): Fortress kill sends a `bunker` drop + 2 gliders; Cruiser/Target/Bunker kill sends 2 gliders (plus +1 glider if `ScoreManager.comboCount >= 3`).
  3. **Return Fire** (`simulation.onMissileReturn` when `kind === 'return_fire'`): throttled to max 1 per 2s, sends 1 retaliatory glider to the rival.
- **Targeting:** In 2P, attacks go to the other player (`targetId`). In 3–4P, players default to targeting the current score leader (computed locally from rival heartbeats) or round-robin.
- **Receiving Attacks:** Incoming salvos enter a 1.2s telegraph queue (`renderer.addBigFloater` warning + `Sfx.missileSpawn()`), then `Missiles.injectAttackSalvo()` stamps them along `grid.missileSpawnY()` using `_isSpawnClear()`. Injected gliders do **not** increment `targetMissiles` (preventing wave-lock) and are tagged as bonus threats.
- **Win Condition:** Last player with `cities.aliveCount() > 0` wins. When a player hits `MissileDefenderMode.gameOver()`, they emit `player:eliminated` and enter spectator status until one survivor remains (ties within 500ms broken by `hud.score`).

### Mode 2: Seeded Survival Race (`seeded-race`, 2–8 Players)

- **Setup:** Supports `MissileDefenderMode`, `SpaceInvadersMode`, or a built-in custom level (`levels/*.json`). Shared `seed` and locked `speed`; **no cross-board attacks**.
- **Rules:** Players survive as long as possible on identical waves. Live leaderboard ranks by `wave` → `score` → `citiesAlive`. Match ends when all players emit `player:eliminated` (or when a custom level's `_customLevelVictory()` fires, declaring the fastest clear winner).

---

## 4. Room Settings, Determinism & URL Format

### `getSettings()` Schema

```json
{
  "gameMode": "defender",
  "preset": "classic",
  "ruleset": "conway",
  "enemyRuleset": null,
  "grid": "120x80",
  "cities": 5,
  "speed": 1.0,
  "hardcore": false,
  "level": null
}
```

- **Determinism Strategy:**
  - Export `createMulberry32(seed)` from a tiny shared `src/prng.js` module (reused by `urlParams.js`).
  - Give `Missiles` its own `this.rng = createMulberry32(seed ^ (waveNum * 0x9e3779b9))` re-seeded at the start of every `startWave(waveNum)`. Every spawn point's `x` jitter, `initialCooldown`, `_updateSpawnPoints` shuffle, and `_spawnRandomBase` / `_placeBase` roll reads `this.rng()` instead of `Math.random()`.
  - Cosmetic randomness (`renderer.js` particles/shake, `simulation.js` `cellColor`, `audio.js` noise) remains on native `Math.random()` so visual effects and frame rate never perturb wave fairness.
- **Example Share URL:**
  ```text
  https://aol.cognotik.com/?mode=defender&preset=classic&ruleset=conway&grid=120x80&speed=1&room=k4x9m2-7p2q8r
  ```

---

## 5. Event Bus Protocol

All events ride the standard flat envelope (`{ seq, ts, senderId, type, targetId, claimKey, payload }`) within the server's 10 events/sec and 4 KB frame limits.

| Event `type`           | Direction                    | `claimKey` / `turnMode`           | Payload JSON                                                                               | Rate / Frequency                                         |
| :--------------------- | :--------------------------- | :-------------------------------- | :----------------------------------------------------------------------------------------- | :------------------------------------------------------- |
| `match:ready`          | Client → Room                | —                                 | `{ "ready": true }`                                                                        | Once per lobby / rematch                                 |
| `match:start`          | Host → Room                  | `claimKey: "start:<round>"`       | `{ "round": 1, "startAt": 1765396515000 }`                                                 | Once per round (3s countdown)                            |
| `state:heartbeat`      | Client → Room                | —                                 | `{ "wave": 3, "score": 4200, "cities": 4, "maxCities": 5, "inkPct": 0.65, "alive": true }` | **1 Hz** while `STATE.PLAYING`                           |
| `attack:missile_salvo` | Client → Target (`targetId`) | —                                 | `{ "round": 1, "count": 3, "pattern": "glider", "source": "wave_clear", "wave": 2 }`       | Discrete (~0.1–0.5/sec; return-fire throttled to 1 / 2s) |
| `player:eliminated`    | Client → Room                | `claimKey: "elim:<round>:<uid>"`  | `{ "round": 1, "score": 6850, "wave": 5, "elapsedMs": 142300 }`                            | Once per player per round                                |
| `level:cleared`        | Client → Room                | `claimKey: "clear:<round>:<uid>"` | `{ "round": 1, "score": 9100, "cities": 4, "elapsedMs": 88400 }`                           | Once per player (custom-level race)                      |
| `match:rematch`        | Host → Room                  | `claimKey: "rematch:<round>"`     | `{ "round": 2, "seed": 88419203 }`                                                         | Once on rematch                                          |

### Reconnect & Replay (`?since=seq`)

- Client tracks `lastSeq` in memory. On reconnect, `js/multiplayer.js` connects to `/ws/mp/rooms/:roomId?since=<lastSeq>`.
- During replay, `state:heartbeat` updates rival HUD cards immediately; `player:eliminated` / `level:cleared` updates match standings; **stale `attack:missile_salvo` events older than 10s (`Date.now() - ev.ts > 10000`) are ignored** so a reconnecting player isn't hit by a sudden burst of historical gliders.

---

## 6. Client Integration Plan

### Files to Modify / Add

1. **Add `games/aol/src/prng.js`**: Export `createMulberry32(seed)` and `installSeededRandom(seed)` (imported by `src/urlParams.js` and `src/entities/missiles.js`).
2. **Modify `games/aol/src/entities/missiles.js`**: Use `this.rng` (seeded per wave) for spawn jitter/shuffles/bases; add `injectAttackSalvo({ count, pattern, senderName })` using `_isSpawnClear()` and `markAnchor()`.
3. **Modify `games/aol/src/game/missileDefender.js` & `src/simCallbacks.js`**: Emit hooks (`onWaveCleared`, `onStructureKilled`, `onReturnFire`, `onGameOver`) consumed by the multiplayer adapter; skip `_checkAndPromptForReset()` when `game._mpActive` is true.
4. **Add `games/aol/src/multiplayerAdapter.js`**: Registers with `window.CognotikMultiplayer`, manages the 1 Hz heartbeat timer, locks speed/pause/cheats during active matches, and renders the compact `#mp-rival-bar`.
5. **Modify `games/aol/src/main.js`**: Initialize `initMultiplayerAdapter(this)` inside `Game` constructor (after `_exposeGlobals()` and before `processUrlParams()`).
6. **Modify `games/aol/sw.js`**: Add `if (url.pathname.startsWith('/api/mp/') || url.pathname.startsWith('/ws/mp/')) return;` at the top of the `fetch` listener.

### Concrete `registerGame` Adapter Sketch (`src/multiplayerAdapter.js`)

```js
export function initMultiplayerAdapter(game) {
  if (!window.CognotikMultiplayer) return null;
  let round = 0,
    lastReturnFireAt = 0,
    heartbeatId = null;

  window.CognotikMultiplayer.registerGame({
    gameId: 'arcade-of-life',
    modes: [
      { id: 'vs-salvo', label: 'Salvo VS (2–4P)', minPlayers: 2, maxPlayers: 4 },
      { id: 'seeded-race', label: 'Seeded Race (2–8P)', minPlayers: 2, maxPlayers: 8 },
    ],
    getSettings: () => ({
      gameMode: game.spaceInvadersMode?.active ? 'invaders' : 'defender',
      preset: game.settings.values.GAME_MODE_PRESET || 'classic',
      ruleset: CONFIG.ACTIVE_RULESET || 'conway',
      enemyRuleset: CONFIG.ENEMY_RULESET || null,
      grid: `${CONFIG.GRID_WIDTH}x${CONFIG.GRID_HEIGHT}`,
      cities: CONFIG.CITY_COUNT,
      speed: CONFIG.SPEED_MULTIPLIER || 1.0,
      hardcore: !!CONFIG.HARDCORE_MODE,
    }),
    applyRoomConfig: ({ settings, seed, mode }) => {
      game._mpActive = true;
      game._mpMode = mode;
      game._godMode = false;
      applySettingsToConfig(game, settings);
      game.missiles.setWaveSeed(seed);
      game.lockSpeedControls(settings.speed || 1.0); // disables pause/step/speed slider
      if (settings.gameMode === 'invaders') game.spaceInvadersMode.start();
      else game.missileDefenderMode.start();
      startHeartbeat(game);
    },
    onEvent: (ev, meta) => {
      if (ev.type === 'attack:missile_salvo' && ev.targetId === meta.selfId) {
        if (Date.now() - ev.ts > 10000) return; // skip stale replay attacks
        game.missiles.injectAttackSalvo(ev.payload);
      } else if (ev.type === 'state:heartbeat') {
        updateRivalBar(ev.senderId, ev.payload);
      } else if (ev.type === 'player:eliminated') {
        markRivalEliminated(ev.senderId, ev.payload);
        checkMatchWinner(game);
      }
    },
    onPresence: (players) => renderRivalRoster(players),
  });
}
```

### Minimal HUD / UI Additions

- Add a slim `#mp-rival-bar` (hidden in single-player) inside `#game-container` at `order: 1` (above `#game-canvas`, below `<cognotik-game-bar>`), respecting `padding-left: max(12px, var(--cognotik-safe-left, 0px))` so it never collides with the top-left game-bar pill.
- Style rival pills with existing tokens from `style.css` / `src/color/themeSync.js`: `--color-surface-1`, `--color-border`, `--color-text`, `--color-brand` (wave), `--color-success` (cities alive), `--color-danger` (eliminated / incoming salvo flash).

---

## 7. Edge Cases & Verification

- **Epilepsy Warning Gate (`src/bootstrap.js`):** A guest opening a `?room=` link on a fresh device sees `#epilepsy-warning-overlay` before `new Game()` runs. `js/multiplayer.js` must either hold the WebSocket join until `registerGame()` is called after acceptance, or display "Accept warning to enter room" rather than timing out.
- **Disconnects & Host Leaving:** If a player disconnects mid-match, their rival pill dims (`reconnecting…`); after 30s without heartbeat they are marked forfeit so remaining players can finish. If the host leaves, the lowest-seat connected player assumes host duties for `match:rematch` (no server change needed — `claimKey: "rematch:<round>"` prevents duplicate starts).
- **Race Conditions:** Simultaneous last-city destruction uses server `seq` order plus `player:eliminated` `claimKey: "elim:<round>:<uid>"`; if two eliminations occur within 500ms, higher `score` wins.
- **Spawn-Zone Congestion:** If `injectAttackSalvo()` finds the top spawn band full (`_isSpawnClear()` false), it retries up to 5 times at 250ms intervals before dropping excess gliders (preventing infinite queues or overlapping cell corruption).
- **Single-Player Offline Isolation:** Without `?room=` and without opening the Multiplayer menu, `js/multiplayer.js` is never loaded, `game._mpActive` stays `false`, `sw.js` continues serving all static assets offline, and pause/speed/cheats/editor work identically to today.

### 2-Player Playwright E2E Verification Plan

1. Start the local Rust server (`cargo run` in `server/`) with mock OAuth dev login and serve `games/aol/` locally.
2. Launch two isolated Playwright `BrowserContext`s (`hostPage`, `guestPage`), pre-seeding `localStorage.arcadeOfLifeEpilepsyAcknowledged = 'true'`.
3. `hostPage` signs in, creates a `vs-salvo` room (`POST /api/mp/rooms` via `<cognotik-game-bar>`), and copies the invite URL (`?mode=defender&...&room=<id>`).
4. `guestPage` signs in and navigates to the invite URL; assert both pages render `#mp-rival-bar` with 2 players and locked speed controls.
5. Verify **determinism**: assert `window.game.missiles.spawnPoints` coordinates `(x, y)` and `patternName` on Wave 1 match identically on both pages.
6. Verify **salvo attack**: on `hostPage`, clear Wave 1 (via `window.game.missileDefenderMode.nextWave()`), and assert `guestPage` receives `attack:missile_salvo`, displays the incoming floater, and stamps extra `CELL_TYPE.MISSILE` cells in the top spawn band.
7. Verify **elimination & win**: destroy all cities on `guestPage`, assert `player:eliminated` broadcasts, and verify `hostPage` displays the Victory overlay while `guestPage` shows Defeat.
8. Verify **single-player isolation**: open a third context without `?room=` with network offline (`context.setOffline(true)`) and assert `MissileDefenderMode` starts cleanly with zero console errors.
