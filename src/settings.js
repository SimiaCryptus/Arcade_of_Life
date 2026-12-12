import { CONFIG, RESOLUTION_PRESETS, GAME_MODE_PRESETS } from './config.js';
import { DEFAULT_DIFFICULTY, normalizeDifficulty } from './difficultySync.js';
import { getDifficultyConfig } from './difficultyConfig.js';
import { Logger } from './logger.js';
import { loadJSON, saveJSON } from './storage.js';
import {
  listRulesets,
  getRuleset,
  registerRuleset,
  listNeighborhoods,
  getNeighborhood,
  neighborhoodFromRadius,
  neighborhoodFromTransform,
  registerNeighborhood,
  rotatedScaleMatrix,
  shearMatrix,
} from './rules/index.js';

/**
 * Compute an automatic grid size that:
 *  - Matches the current window aspect ratio
 *  - Yields a reasonable cell size (4..12px)
 *  - Stays within sane bounds
 */
export function computeAutoGrid() {
  if (typeof window === 'undefined') {
    return { width: 160, height: 100 };
  }
  const reservedH = (CONFIG.HUD_HEIGHT || 40) + 220;
  const reservedW = 24;
  const availW = Math.max(400, window.innerWidth - reservedW);
  const availH = Math.max(300, window.innerHeight - reservedH);
  // Target a cell size around 8px for a good visual density.
  const targetCell = 8;
  let w = Math.round(availW / targetCell);
  let h = Math.round(availH / targetCell);
  // Snap to even multiples of 4 for nicer numbers.
  w = Math.max(80, Math.min(640, Math.round(w / 4) * 4));
  h = Math.max(60, Math.min(400, Math.round(h / 4) * 4));
  return { width: w, height: h };
}

/**
 * Settings manages user-tunable game parameters.
 * Settings are persisted to localStorage and applied to CONFIG at runtime.
 */

const STORAGE_KEY = 'missileDefenseSettings';

// Definition of all numeric tunable settings: maps CONFIG keys to display info.
export const SETTING_DEFS = [
  { key: 'INITIAL_INK', id: 'setting-ink', format: (v) => v },
  { key: 'MAX_INK', id: 'setting-max-ink', format: (v) => v },
  { key: 'INK_REGEN_RATE', id: 'setting-ink-regen', format: (v) => v.toFixed(1) },
  { key: 'TICK_RATE', id: 'setting-tick-rate', format: (v) => v },
  { key: 'STARTING_SPEED', id: 'setting-starting-speed', format: (v) => `${v.toFixed(2)}x` },
  { key: 'DEFENDER_TICKS', id: 'setting-defender-ticks', format: (v) => `${v}` },
  { key: 'ATTACKER_TICKS', id: 'setting-attacker-ticks', format: (v) => `${v}` },
  { key: 'MISSILES_PER_WAVE_BASE', id: 'setting-missiles-base', format: (v) => v },
  { key: 'MISSILES_PER_WAVE_INC', id: 'setting-missiles-inc', format: (v) => v },
  { key: 'MISSILE_SPAWN_INTERVAL', id: 'setting-spawn-interval', format: (v) => v },
  { key: 'MISSILE_SPAWN_DECREMENT', id: 'setting-spawn-decrement', format: (v) => v },
  { key: 'MISSILE_SPAWN_MIN', id: 'setting-spawn-min', format: (v) => v },
  // Region-specific age settings (matrix layout).
  { key: 'DEFENSE_AGE_FRIENDLY', id: 'setting-def-age-friendly', format: (v) => v },
  { key: 'DEFENSE_AGE_ENEMY', id: 'setting-def-age-enemy', format: (v) => v },
  { key: 'DEFENSE_AGE_NEUTRAL', id: 'setting-def-age-neutral', format: (v) => v },
  { key: 'MISSILE_AGE_FRIENDLY', id: 'setting-miss-age-friendly', format: (v) => v },
  { key: 'MISSILE_AGE_ENEMY', id: 'setting-miss-age-enemy', format: (v) => v },
  { key: 'MISSILE_AGE_NEUTRAL', id: 'setting-miss-age-neutral', format: (v) => v },
  { key: 'AGE_CONTAGION_AMOUNT', id: 'setting-age-contagion', format: (v) => v },
  { key: 'CLEAR_REFUND_FRACTION', id: 'setting-clear-refund', format: (v) => v.toFixed(2) },
  { key: 'INK_DRY_TICKS', id: 'setting-ink-dry', format: (v) => v },
  { key: 'DRAW_ZONE_FRACTION', id: 'setting-draw-zone', format: (v) => `${Math.round(v * 100)}%` },
  { key: 'REAR_DEAD_ZONE_HEIGHT', id: 'setting-rear-zone', format: (v) => `${v} rows` },
  { key: 'BASE_ZONE_HEIGHT', id: 'setting-base-zone', format: (v) => `${v} rows` },
  { key: 'BASE_SPAWN_COUNT_BASE', id: 'setting-base-count-base', format: (v) => v },
  { key: 'BASE_SPAWN_COUNT_INC', id: 'setting-base-count-inc', format: (v) => v.toFixed(1) },
  { key: 'BASE_SPAWN_MAX', id: 'setting-base-max', format: (v) => v },
  { key: 'BASE_GLIDER_BUFFER', id: 'setting-base-glider-buffer', format: (v) => `${v} rows` },
  // ── Scoring ──────────────────────────────────────────────────
  {
    key: 'SCORE_TARGET_DESTROYED',
    id: 'setting-score-target-destroyed',
    format: (v) => `${v} pts`,
  },
  {
    key: 'SCORE_FORTRESS_DESTROYED',
    id: 'setting-score-fortress-destroyed',
    format: (v) => `${v} pts`,
  },
  {
    key: 'SCORE_BUNKER_DESTROYED',
    id: 'setting-score-bunker-destroyed',
    format: (v) => `${v} pts`,
  },
  {
    key: 'SCORE_CRUISER_DESTROYED',
    id: 'setting-score-cruiser-destroyed',
    format: (v) => `${v} pts`,
  },
  {
    key: 'SCORE_SPAWNER_DESTROYED',
    id: 'setting-score-spawner-destroyed',
    format: (v) => `${v} pts`,
  },
  {
    key: 'SCORE_CITY_SURVIVAL_PER_WAVE',
    id: 'setting-score-city-survival-per-wave',
    format: (v) => `${v} pts/city/wave`,
  },
  {
    key: 'SCORE_WAVE_CLEAR_BASE',
    id: 'setting-score-wave-clear-base',
    format: (v) => `${v} pts/wave`,
  },
  {
    key: 'SCORE_INK_EFFICIENCY',
    id: 'setting-score-ink-efficiency',
    format: (v) => `${v.toFixed(2)}/ink`,
  },
  {
    key: 'SCORE_VICTORY_CITY_BONUS',
    id: 'setting-score-victory-city-bonus',
    format: (v) => `${v} pts/city`,
  },
  { key: 'SCORE_VICTORY_FLAT', id: 'setting-score-victory-flat', format: (v) => `${v} pts` },
  {
    key: 'SCORE_VICTORY_INK',
    id: 'setting-score-victory-ink',
    format: (v) => `${v.toFixed(2)}/ink`,
  },
  { key: 'SCORE_CITY_CELL_LOST', id: 'setting-score-city-cell-lost', format: (v) => `${v} pts` },
  {
    key: 'SCORE_FRIENDLY_FIRE_PENALTY',
    id: 'setting-score-friendly-fire-penalty',
    format: (v) => `${v} pts`,
  },
  { key: 'SCORE_BREACH_PENALTY', id: 'setting-score-breach-penalty', format: (v) => `${v} pts` },
  { key: 'COMBO_WINDOW_MS', id: 'setting-combo-window-ms', format: (v) => `${v} ms` },
  { key: 'COMBO_MAX_MULT', id: 'setting-combo-max-mult', format: (v) => `${v.toFixed(2)}x` },
  { key: 'COMBO_INCREMENT', id: 'setting-combo-increment', format: (v) => `+${v.toFixed(2)}/kill` },
  // ── Tower Defense mode ──────────────────────────────────────
  { key: 'TD_BARRIER_INK', id: 'setting-td-barrier-ink', format: (v) => (v > 0 ? `${v}` : 'off') },
  { key: 'TD_FIRE_INK', id: 'setting-td-fire-ink', format: (v) => (v > 0 ? `${v}` : 'off') },
  // ── Victory / defeat thresholds ─────────────────────────────
  {
    key: 'VICTORY_ENEMY_THRESHOLD',
    id: 'setting-victory-enemy-threshold',
    format: (v) => `${v} cells`,
  },
  {
    key: 'DEFEAT_CITY_THRESHOLD',
    id: 'setting-defeat-city-threshold',
    format: (v) => `${v} cells`,
  },
  // ── Base type spawn weights ─────────────────────────────────
  { key: 'BASE_TYPE_FORTRESS', id: 'setting-base-type-fortress', format: (v) => v.toFixed(2) },
  { key: 'BASE_TYPE_BUNKER', id: 'setting-base-type-bunker', format: (v) => v.toFixed(2) },
  { key: 'BASE_TYPE_CRUISER_E', id: 'setting-base-type-cruiser-e', format: (v) => v.toFixed(2) },
  { key: 'BASE_TYPE_CRUISER_W', id: 'setting-base-type-cruiser-w', format: (v) => v.toFixed(2) },
  // ── Misc ────────────────────────────────────────────────────
  {
    key: 'REAR_DEAD_ZONE_AGE_LIMIT',
    id: 'setting-rear-dead-zone-age-limit',
    format: (v) => `${v} ticks`,
  },
  { key: 'CITY_COUNT', id: 'setting-city-count', format: (v) => `${v}` },
];

// Boolean settings (checkboxes), e.g. enabled glider types.
export const BOOLEAN_SETTING_DEFS = [
  { key: 'GLIDER_SE', id: 'setting-glider-se' },
  { key: 'GLIDER_SW', id: 'setting-glider-sw' },
  { key: 'GLIDER_HEAVY', id: 'setting-glider-heavy' },
  { key: 'GLIDER_LWSS', id: 'setting-glider-lwss' },
  { key: 'GLIDER_MWSS', id: 'setting-glider-mwss' },
  { key: 'GLIDER_TWIN', id: 'setting-glider-twin' },
  { key: 'GLIDER_GUN', id: 'setting-glider-gun' },
  { key: 'HARDCORE_MODE', id: 'setting-hardcore' },
  { key: 'SHOW_DRAW_ZONE', id: 'setting-show-draw-zone' },
  { key: 'BASE_SPAWN_ENABLED', id: 'setting-base-spawn-enabled' },
  { key: 'ABILITY_DOUBLE_SCORE', id: 'setting-ability-double-score' },
  { key: 'ABILITY_NO_DRY', id: 'setting-ability-no-dry' },
  { key: 'ABILITY_WAVE_BONUS', id: 'setting-ability-wave-bonus' },
  { key: 'ABILITY_SAFE_ZONE', id: 'setting-ability-safe-zone' },
  { key: 'ABILITY_SLOW_MISSILES', id: 'setting-ability-slow-missiles' },
  { key: 'ABILITY_EMP_BURST', id: 'setting-ability-emp-burst' },
  { key: 'ABILITY_INK_SURGE', id: 'setting-ability-ink-surge' },
  { key: 'ABILITY_FREEZE', id: 'setting-ability-freeze' },
  { key: 'SIM_HASHLIFE_ENABLED', id: 'setting-hashlife' },
  { key: 'VFX_PARTICLES', id: 'setting-vfx-particles' },
  { key: 'VFX_SHOCKWAVES', id: 'setting-vfx-shockwaves' },
  { key: 'VFX_FLOATERS', id: 'setting-vfx-floaters' },
  { key: 'VFX_SCREEN_SHAKE', id: 'setting-vfx-shake' },
  { key: 'VFX_CELL_GLOW', id: 'setting-vfx-glow' },
  { key: 'VFX_DRAW_ZONE_TINT', id: 'setting-vfx-draw-zone-tint' },
  // Tower Defense mode toggle
  { key: 'TD_ALLOW_INGAME_PLACEMENT', id: 'setting-td-allow-ingame-placement' },
  // Event detection toggles
  { key: 'EVENT_RETURN_FIRE', id: 'setting-event-return-fire' },
  { key: 'EVENT_RICOCHET', id: 'setting-event-ricochet' },
  { key: 'EVENT_BREACH', id: 'setting-event-breach' },
  { key: 'EVENT_CITY_HIT', id: 'setting-event-city-hit' },
  { key: 'EVENT_ANNIHILATION', id: 'setting-event-annihilation' },
  // Allow opening Settings mid-game
  { key: 'IN_PLAY_SETTINGS_ENABLED', id: 'setting-in-play-settings-enabled' },
];

// Store defaults at module load (before any modification).
const DEFAULTS = {};
for (const def of SETTING_DEFS) {
  DEFAULTS[def.key] = CONFIG[def.key];
}
for (const def of BOOLEAN_SETTING_DEFS) {
  DEFAULTS[def.key] = CONFIG[def.key];
}
// Resolution preset index (default = 0 = Auto fit window)
DEFAULTS.RESOLUTION_INDEX = 0;
DEFAULTS.CUSTOM_GRID_WIDTH = 160;
DEFAULTS.CUSTOM_GRID_HEIGHT = 100;
// Game mode preset (default = 'custom' = no preset applied)
DEFAULTS.GAME_MODE_ID = 'custom';
// Cellular automaton ruleset (default = Conway's Game of Life)
DEFAULTS.ACTIVE_RULESET = CONFIG.ACTIVE_RULESET || 'conway';
// Enemy ruleset (null = symmetric with ACTIVE_RULESET)
DEFAULTS.ENEMY_RULESET = CONFIG.ENEMY_RULESET || '';
// Numeric settings added in v2
DEFAULTS.BASE_GLIDER_BUFFER = CONFIG.BASE_GLIDER_BUFFER;
// Unlimited toggles (true = the corresponding numeric setting is ignored / treated as ∞)
DEFAULTS.UNLIMITED_MAX_INK = false;
DEFAULTS.UNLIMITED_INK_REGEN = false;
DEFAULTS.UNLIMITED_CELL_AGE = true;
// Unlimited flags for region-specific age settings.
DEFAULTS.UNLIMITED_DEF_AGE_FRIENDLY = true;
DEFAULTS.UNLIMITED_DEF_AGE_ENEMY = true;
DEFAULTS.UNLIMITED_DEF_AGE_NEUTRAL = true;
DEFAULTS.UNLIMITED_MISS_AGE_FRIENDLY = true;
DEFAULTS.UNLIMITED_MISS_AGE_ENEMY = true;
DEFAULTS.UNLIMITED_MISS_AGE_NEUTRAL = true;
DEFAULTS.CLASSIC_MODE = false;

export class Settings {
  constructor() {
    this.values = { ...DEFAULTS };
    this.difficultyId = DEFAULT_DIFFICULTY;
    this.load();
    this.apply();
  }

  setDifficulty(levelOrId) {
    this.difficultyId = normalizeDifficulty(levelOrId);
    this.apply();
  }

  getDifficultyConfig() {
    return getDifficultyConfig(this.difficultyId);
  }

  load() {
    const parsed = loadJSON(STORAGE_KEY, null);
    if (!parsed || typeof parsed !== 'object') return;
    let mismatches = 0;
    for (const key of Object.keys(DEFAULTS)) {
      if (parsed[key] === undefined) continue;
      if (typeof parsed[key] === typeof DEFAULTS[key]) {
        this.values[key] = parsed[key];
      } else {
        mismatches++;
      }
    }
    if (mismatches > 0) {
      Logger.warn(`Settings: ${mismatches} stored value(s) had unexpected types and were ignored.`);
    }
  }

  save() {
    saveJSON(STORAGE_KEY, this.values);
    this._syncUrlParams();
  }

  _syncUrlParams() {
    if (
      typeof window === 'undefined' ||
      !window.history ||
      typeof window.history.replaceState !== 'function'
    ) {
      return;
    }
    try {
      const url = new URL(window.location.href);
      const setOrDelete = (param, value, defaultVal) => {
        if (value === defaultVal || value === '' || value === null || value === undefined) {
          url.searchParams.delete(param);
        } else {
          url.searchParams.set(param, String(value));
        }
      };
      setOrDelete('classic', this.values.CLASSIC_MODE ? '1' : null, null);
      setOrDelete('preset', this.values.GAME_MODE_ID, DEFAULTS.GAME_MODE_ID);
      setOrDelete(
        'ruleset',
        this.values.CLASSIC_MODE ? DEFAULTS.ACTIVE_RULESET : this.values.ACTIVE_RULESET,
        DEFAULTS.ACTIVE_RULESET
      );
      setOrDelete(
        'enemyRuleset',
        this.values.CLASSIC_MODE ? DEFAULTS.ENEMY_RULESET : this.values.ENEMY_RULESET,
        DEFAULTS.ENEMY_RULESET
      );
      setOrDelete(
        'hardcore',
        this.values.HARDCORE_MODE ? '1' : '0',
        DEFAULTS.HARDCORE_MODE ? '1' : '0'
      );
      const next =
        url.pathname +
        (url.searchParams.toString() ? `?${url.searchParams.toString()}` : '') +
        url.hash;
      const cur = window.location.pathname + window.location.search + window.location.hash;
      if (next !== cur) {
        window.history.replaceState(window.history.state, '', next);
      }
    } catch (_e) {
      /* ignore URL sync errors in restricted contexts */
    }
  }

  // Apply current values into the live CONFIG object.
  apply() {
    try {
      for (const def of SETTING_DEFS) {
        CONFIG[def.key] = this.values[def.key];
      }
      for (const def of BOOLEAN_SETTING_DEFS) {
        CONFIG[def.key] = this.values[def.key];
      }
      // Apply Classic Mode (pure Conway B3/S23 orthogonal square grid).
      CONFIG.CLASSIC_MODE = !!this.values.CLASSIC_MODE;
      if (CONFIG.CLASSIC_MODE) {
        CONFIG.ACTIVE_RULESET = 'conway';
        CONFIG.ENEMY_RULESET = null;
      } else {
        // Apply ruleset.
        if (this.values.ACTIVE_RULESET) {
          CONFIG.ACTIVE_RULESET = this.values.ACTIVE_RULESET;
        }
        // Apply enemy ruleset (empty string = symmetric).
        CONFIG.ENEMY_RULESET =
          this.values.ENEMY_RULESET && this.values.ENEMY_RULESET !== ''
            ? this.values.ENEMY_RULESET
            : null;
      }
      // Respect OS reduced-motion preference for screen shake.
      if (
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        CONFIG.VFX_SCREEN_SHAKE = false;
      }
      // Apply calibrated site-wide difficulty layer when no explicit
      // game-mode preset overrides it, preserving any user-customized sliders.
      if (
        this.difficultyId &&
        this.difficultyId !== DEFAULT_DIFFICULTY &&
        (!this.values.GAME_MODE_ID || this.values.GAME_MODE_ID === 'custom')
      ) {
        const diffCfg = getDifficultyConfig(this.difficultyId);
        if (diffCfg && diffCfg.configPatch) {
          for (const [k, v] of Object.entries(diffCfg.configPatch)) {
            if (!(k in DEFAULTS) || this.values[k] === DEFAULTS[k]) {
              CONFIG[k] = v;
            }
          }
        }
      }
      // Apply unlimited overrides — when the "unlimited" toggle is on,
      // write the sentinel value into CONFIG regardless of the slider.
      if (this.values.UNLIMITED_MAX_INK) {
        CONFIG.MAX_INK = 999999;
        // Also bump starting ink so the player begins with a full reservoir
        // (otherwise INITIAL_INK might still be 200 from the slider).
        CONFIG.INITIAL_INK = 999999;
      }
      if (this.values.UNLIMITED_INK_REGEN) CONFIG.INK_REGEN_RATE = 999999;
      if (this.values.UNLIMITED_DEF_AGE_FRIENDLY) CONFIG.DEFENSE_AGE_FRIENDLY = 999999;
      if (this.values.UNLIMITED_DEF_AGE_ENEMY) CONFIG.DEFENSE_AGE_ENEMY = 999999;
      if (this.values.UNLIMITED_DEF_AGE_NEUTRAL) CONFIG.DEFENSE_AGE_NEUTRAL = 999999;
      if (this.values.UNLIMITED_MISS_AGE_FRIENDLY) CONFIG.MISSILE_AGE_FRIENDLY = 999999;
      if (this.values.UNLIMITED_MISS_AGE_ENEMY) CONFIG.MISSILE_AGE_ENEMY = 999999;
      if (this.values.UNLIMITED_MISS_AGE_NEUTRAL) CONFIG.MISSILE_AGE_NEUTRAL = 999999;
      // Apply resolution preset.
      const idx = Math.max(
        0,
        Math.min(RESOLUTION_PRESETS.length - 1, this.values.RESOLUTION_INDEX | 0)
      );
      const res = RESOLUTION_PRESETS[idx];
      if (res.auto) {
        // Compute grid size to match window aspect ratio.
        const dims = computeAutoGrid();
        CONFIG.GRID_WIDTH = dims.width;
        CONFIG.GRID_HEIGHT = dims.height;
      } else if (res.custom) {
        CONFIG.GRID_WIDTH = Math.max(60, Math.min(800, this.values.CUSTOM_GRID_WIDTH | 0));
        CONFIG.GRID_HEIGHT = Math.max(40, Math.min(600, this.values.CUSTOM_GRID_HEIGHT | 0));
      } else {
        CONFIG.GRID_WIDTH = res.width;
        CONFIG.GRID_HEIGHT = res.height;
      }
      // CELL_SIZE is computed dynamically from window size in main.js fitToWindow().
      // Provide a fallback if window not available yet.
      if (!CONFIG.CELL_SIZE) CONFIG.CELL_SIZE = 8;
      // Ensure at least one glider type is enabled.
      if (!CONFIG.GLIDER_SE && !CONFIG.GLIDER_SW && !CONFIG.GLIDER_HEAVY) {
        CONFIG.GLIDER_SE = true;
        this.values.GLIDER_SE = true;
        Logger.info('Settings: at least one glider must be enabled; restored R-Glider (SE).');
      }
      // Apply game mode patch on top of individual settings.
      // The patch is re-applied every time so it stays dominant over
      // slider tweaks made before the game starts.
      if (this.values.GAME_MODE_ID && this.values.GAME_MODE_ID !== 'custom') {
        const mode = GAME_MODE_PRESETS.find((m) => m.id === this.values.GAME_MODE_ID);
        if (mode && mode.patch) {
          for (const [k, v] of Object.entries(mode.patch)) {
            CONFIG[k] = v;
          }
        }
      }
    } catch (e) {
      Logger.error('Settings.apply() failed; CONFIG may be in an inconsistent state.', e);
    }
  }

  set(key, value) {
    this.values[key] = value;
    // Reapply en masse so derived fields (resolution) update too.
    this.apply();
  }

  reset() {
    this.values = { ...DEFAULTS };
    this.apply();
    this.save();
  }
  // ---- Profile management ----
  // Profiles are stored as a map: { profileName: settingsValues }
  // Persisted under a separate localStorage key.
  static get PROFILES_KEY() {
    return 'missileDefenseSettingsProfiles';
  }
  listProfiles() {
    const profiles = loadJSON(Settings.PROFILES_KEY, {});
    return Object.keys(profiles).sort();
  }
  saveProfile(name) {
    if (!name || typeof name !== 'string') return false;
    const profiles = loadJSON(Settings.PROFILES_KEY, {});
    profiles[name] = { ...this.values };
    saveJSON(Settings.PROFILES_KEY, profiles);
    Logger.info(`Settings: saved profile "${name}".`);
    return true;
  }
  loadProfile(name) {
    const profiles = loadJSON(Settings.PROFILES_KEY, {});
    if (!profiles[name]) return false;
    // Merge stored values with defaults so any new keys get default values.
    this.values = { ...DEFAULTS, ...profiles[name] };
    this.apply();
    this.save();
    Logger.info(`Settings: loaded profile "${name}".`);
    return true;
  }
  deleteProfile(name) {
    const profiles = loadJSON(Settings.PROFILES_KEY, {});
    if (!profiles[name]) return false;
    delete profiles[name];
    saveJSON(Settings.PROFILES_KEY, profiles);
    Logger.info(`Settings: deleted profile "${name}".`);
    return true;
  }
  exportJSON() {
    return JSON.stringify(this.values, null, 2);
  }
  importJSON(jsonStr) {
    let parsed;
    try {
      parsed = JSON.parse(jsonStr);
    } catch (e) {
      Logger.warn('Settings: invalid JSON for import.', e);
      return { ok: false, error: 'Invalid JSON syntax.' };
    }
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'JSON must be an object.' };
    }
    // Merge with defaults so missing keys get defaults.
    const merged = { ...DEFAULTS };
    let applied = 0;
    for (const key of Object.keys(DEFAULTS)) {
      if (parsed[key] !== undefined && typeof parsed[key] === typeof DEFAULTS[key]) {
        merged[key] = parsed[key];
        applied++;
      }
    }
    this.values = merged;
    this.apply();
    this.save();
    Logger.info(`Settings: imported ${applied} values from JSON.`);
    return { ok: true, applied };
  }

  applyGameMode(id) {
    const mode = GAME_MODE_PRESETS.find((m) => m.id === id);
    if (!mode) return;
    this.values.GAME_MODE_ID = id;
    if (mode.patch) {
      // Mirror patch values into this.values so sliders reflect the mode.
      for (const [k, v] of Object.entries(mode.patch)) {
        if (k in this.values) this.values[k] = v;
      }
    }
    this.apply();
    this.save();
    Logger.info(`Settings: game mode "${mode.name}" applied.`);
  }

  setClassicMode(enabled) {
    const on = !!enabled;
    this.values.CLASSIC_MODE = on;
    if (on) {
      this.values.ACTIVE_RULESET = 'conway';
      this.values.ENEMY_RULESET = '';
    }
    this.apply();
    this.save();
    Logger.info(
      `Settings: Classic Mode ${on ? 'enabled (Conway B3/S23)' : 'disabled (Signature)'}.`
    );
  }

  getDefault(key) {
    return DEFAULTS[key];
  }
  /**
   * Check whether current settings differ from defaults, excluding
   * board-size related keys (resolution, custom width/height).
   * Returns an array of key names that differ. Empty array = standard config.
   */
  getNonDefaultKeys() {
    // Keys to exclude from the comparison (board size & Classic Mode variant).
    const excluded = new Set([
      'RESOLUTION_INDEX',
      'CUSTOM_GRID_WIDTH',
      'CUSTOM_GRID_HEIGHT',
      'CLASSIC_MODE',
    ]);
    const diffs = [];
    for (const key of Object.keys(DEFAULTS)) {
      if (excluded.has(key)) continue;
      const cur = this.values[key];
      const def = DEFAULTS[key];
      if (cur !== def) diffs.push(key);
    }
    if (diffs.length > 0) {
      Logger.info(
        `[Settings] getNonDefaultKeys: ${diffs.length} differ from DEFAULTS: ` +
          diffs
            .slice(0, 10)
            .map((k) => `${k}=${this.values[k]} (def=${DEFAULTS[k]})`)
            .join(', ')
      );
    }
    return diffs;
  }
  /**
   * Reset settings to defaults but preserve board-size related keys.
   */
  resetExceptBoardSize() {
    const preserved = {
      RESOLUTION_INDEX: this.values.RESOLUTION_INDEX,
      CUSTOM_GRID_WIDTH: this.values.CUSTOM_GRID_WIDTH,
      CUSTOM_GRID_HEIGHT: this.values.CUSTOM_GRID_HEIGHT,
    };
    this.values = { ...DEFAULTS, ...preserved };
    this.apply();
    this.save();
    Logger.info('Settings: reset to defaults (board size preserved).');
  }
}

/**
 * Wires up the settings panel DOM and binds inputs to the Settings instance.
 */
export class SettingsPanel {
  constructor(settings, { onClose, onResolutionChange, onClassicModeChange } = {}) {
    this.settings = settings;
    this.onClose = onClose;
    this.onResolutionChange = onResolutionChange;
    this.onClassicModeChange = onClassicModeChange;
    this.overlay = document.getElementById('settings-overlay');
    this.backButton = document.getElementById('settings-back-button');
    this.resetButton = document.getElementById('settings-reset-button');
    this._initTabs();
    this._initClassicModeToggle();
    this._initResolutionSelect();
    this._initCustomResInputs();
    this._initInputs();
    this._initBooleanInputs();
    this._initUnlimitedCheckboxes();
    this._initGameModeSelect();
    this._initRulesetSelect();
    this._initEnemyRulesetSelect();
    this._initProfileControls();
    this._initJSONIO();
    this.backButton.addEventListener('click', () => this.hide());
    this.resetButton.addEventListener('click', () => this._onReset());
  }

  _initClassicModeToggle() {
    this.classicCheckbox = document.getElementById('setting-classic-mode');
    this.classicStatusEl = document.getElementById('setting-classic-mode-status');
    if (!this.classicCheckbox) return;
    this.classicCheckbox.addEventListener('change', () => {
      const enabled = !!this.classicCheckbox.checked;
      this.settings.setClassicMode(enabled);
      this._syncClassicModeToggle();
      if (this.onClassicModeChange) this.onClassicModeChange(enabled);
    });
  }

  _syncClassicModeToggle() {
    const isClassic = !!this.settings.values.CLASSIC_MODE;
    if (this.classicCheckbox) this.classicCheckbox.checked = isClassic;
    if (this.classicStatusEl) this.classicStatusEl.textContent = isClassic ? 'On (B3/S23)' : 'Off';
    if (this.rulesetSelect) {
      if (isClassic) this.rulesetSelect.value = 'conway';
      this.rulesetSelect.disabled = isClassic;
    }
    if (this.enemyRulesetSelect) {
      if (isClassic) this.enemyRulesetSelect.value = '';
      this.enemyRulesetSelect.disabled = isClassic;
    }
    const nbhdToggle = document.getElementById('setting-nbhd-builder-toggle');
    const nbhdPanel = document.getElementById('setting-nbhd-builder-panel');
    if (nbhdToggle) nbhdToggle.disabled = isClassic;
    if (nbhdPanel && isClassic) nbhdPanel.style.display = 'none';
    if (this._syncRulesetDescription) this._syncRulesetDescription();
  }
  _initTabs() {
    const tabBtns = document.querySelectorAll('#settings-tabs .settings-tab');
    const panels = document.querySelectorAll('#settings-list .settings-tab-panel');
    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.tab;
        tabBtns.forEach((b) => b.classList.toggle('active', b === btn));
        panels.forEach((p) => p.classList.toggle('active', p.dataset.panel === target));
      });
    });
  }

  _initResolutionSelect() {
    this.resolutionSelect = document.getElementById('setting-resolution');
    if (!this.resolutionSelect) return;
    this._populateResolutionSelect(this.resolutionSelect);
    // Mirror select on Display tab.
    this.resolutionSelectDisplay = document.getElementById('setting-resolution-display');
    if (this.resolutionSelectDisplay) {
      this._populateResolutionSelect(this.resolutionSelectDisplay);
      this.resolutionSelectDisplay.addEventListener('change', () => {
        const idx = parseInt(this.resolutionSelectDisplay.value, 10) || 0;
        this.settings.set('RESOLUTION_INDEX', idx);
        this.settings.save();
        this.resolutionSelect.value = String(idx);
        this._updateCustomVisibility();
        if (this.onResolutionChange) this.onResolutionChange();
      });
    }
  }

  _populateResolutionSelect(sel) {
    sel.innerHTML = '';
    RESOLUTION_PRESETS.forEach((preset, i) => {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = preset.name;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', () => {
      const idx = parseInt(sel.value, 10) || 0;
      this.settings.set('RESOLUTION_INDEX', idx);
      this.settings.save();
      // Keep both selects in sync.
      if (this.resolutionSelect && this.resolutionSelect !== sel)
        this.resolutionSelect.value = String(idx);
      if (this.resolutionSelectDisplay && this.resolutionSelectDisplay !== sel)
        this.resolutionSelectDisplay.value = String(idx);
      this._updateCustomVisibility();
      if (this.onResolutionChange) this.onResolutionChange();
    });
  }

  _initCustomResInputs() {
    this.customRow = document.getElementById('setting-custom-res-row');
    this.customW = document.getElementById('setting-custom-w');
    this.customH = document.getElementById('setting-custom-h');
    if (!this.customW || !this.customH) return;
    const update = () => {
      const w = Math.max(60, Math.min(800, parseInt(this.customW.value, 10) || 160));
      const h = Math.max(40, Math.min(600, parseInt(this.customH.value, 10) || 100));
      this.settings.set('CUSTOM_GRID_WIDTH', w);
      this.settings.set('CUSTOM_GRID_HEIGHT', h);
      this.settings.save();
      if (this.onResolutionChange) this.onResolutionChange();
    };
    this.customW.addEventListener('change', update);
    this.customH.addEventListener('change', update);
  }

  _updateCustomVisibility() {
    if (!this.customRow) return;
    const idx = this.settings.values.RESOLUTION_INDEX | 0;
    const preset = RESOLUTION_PRESETS[idx];
    this.customRow.style.display = preset && preset.custom ? 'grid' : 'none';
  }
  _initGameModeSelect() {
    this.gameModeSelect = document.getElementById('setting-game-mode');
    if (!this.gameModeSelect) return;
    // Populate options.
    this.gameModeSelect.innerHTML = '';
    for (const mode of GAME_MODE_PRESETS) {
      const opt = document.createElement('option');
      opt.value = mode.id;
      opt.textContent = mode.name;
      opt.title = mode.desc;
      this.gameModeSelect.appendChild(opt);
    }
    this.gameModeSelect.addEventListener('change', () => {
      const id = this.gameModeSelect.value;
      this.settings.applyGameMode(id);
      // Re-sync all sliders/checkboxes to reflect the new values.
      this._syncInputs();
      // Show description.
      const mode = GAME_MODE_PRESETS.find((m) => m.id === id);
      const descEl = document.getElementById('setting-game-mode-desc');
      if (descEl && mode) descEl.textContent = mode.desc;
      if (this.onResolutionChange) this.onResolutionChange();
    });
    this._syncGameModeSelect();
  }
  _initRulesetSelect() {
    this.rulesetSelect = document.getElementById('setting-ruleset');
    if (!this.rulesetSelect) return;
    this._populateRulesetSelect();
    this.rulesetSelect.value = this.settings.values.ACTIVE_RULESET || 'conway';
    this._syncRulesetDescription();
    this.rulesetSelect.addEventListener('change', () => {
      this.settings.set('ACTIVE_RULESET', this.rulesetSelect.value);
      this.settings.save();
      this._syncRulesetDescription();
    });
    // Wire the exotic neighborhood builder.
    this._initNeighborhoodBuilder();
  }
  _initEnemyRulesetSelect() {
    this.enemyRulesetSelect = document.getElementById('setting-enemy-ruleset');
    if (!this.enemyRulesetSelect) return;
    this._populateEnemyRulesetSelect();
    this.enemyRulesetSelect.value = this.settings.values.ENEMY_RULESET || '';
    this.enemyRulesetSelect.addEventListener('change', () => {
      this.settings.set('ENEMY_RULESET', this.enemyRulesetSelect.value);
      this.settings.save();
    });
  }
  _populateEnemyRulesetSelect() {
    if (!this.enemyRulesetSelect) return;
    this.enemyRulesetSelect.innerHTML = '';
    const optNone = document.createElement('option');
    optNone.value = '';
    optNone.textContent = '— Same as defender (symmetric) —';
    this.enemyRulesetSelect.appendChild(optNone);
    // Group rulesets by type for clarity (mirror the defender select).
    const standard = [];
    const hex = [];
    const tri = [];
    const exoticEucl = [];
    const exoticAniso = [];
    const tca = [];
    const timeInt = [];
    const lightcone = [];
    const custom = [];
    for (const def of listRulesets()) {
      if (def._exoticType === 'tca') tca.push(def);
      else if (def._exoticType === 'time_integrated') timeInt.push(def);
      else if (def._exoticType === 'fractional_lightcone') lightcone.push(def);
      else if (def.id && def.id.startsWith('custom_')) custom.push(def);
      else if (def.neighborhood && def.neighborhood.startsWith('hex')) hex.push(def);
      else if (def.neighborhood && def.neighborhood.startsWith('tri')) tri.push(def);
      else if (def.neighborhood && def.neighborhood.startsWith('eucl_')) exoticEucl.push(def);
      else if (def.neighborhood && def.neighborhood.startsWith('aniso_')) exoticAniso.push(def);
      else standard.push(def);
    }
    const addGroup = (label, items) => {
      if (items.length === 0) return;
      const group = document.createElement('optgroup');
      group.label = label;
      for (const def of items) {
        const opt = document.createElement('option');
        opt.value = def.id;
        opt.textContent = `${def.name} (${def.notation})`;
        opt.title = def.description || '';
        group.appendChild(opt);
      }
      this.enemyRulesetSelect.appendChild(group);
    };
    addGroup('━━ Standard (Square Grid) ━━', standard);
    addGroup('━━ Hexagonal Grid ━━', hex);
    addGroup('━━ Triangular Grid ━━', tri);
    addGroup('━━ Exotic: Euclidean Radius ━━', exoticEucl);
    addGroup('━━ Exotic: Anisotropic ━━', exoticAniso);
    addGroup('━━ 🧠 Teleological CA (TCA) ━━', tca);
    addGroup('━━ ⏳ Time-Integrated ━━', timeInt);
    addGroup('━━ 🌌 Fractional Lightcone ━━', lightcone);
    addGroup('━━ Custom (user-built) ━━', custom);
  }
  _populateRulesetSelect() {
    if (!this.rulesetSelect) return;
    this.rulesetSelect.innerHTML = '';
    // Group rulesets by type for clarity.
    const standard = [];
    const hex = [];
    const tri = [];
    const exoticEucl = [];
    const exoticAniso = [];
    const tca = [];
    const timeInt = [];
    const lightcone = [];
    const custom = [];
    for (const def of listRulesets()) {
      if (def._exoticType === 'tca') {
        tca.push(def);
      } else if (def._exoticType === 'time_integrated') {
        timeInt.push(def);
      } else if (def._exoticType === 'fractional_lightcone') {
        lightcone.push(def);
      } else if (def.id && def.id.startsWith('custom_')) {
        custom.push(def);
      } else if (def.neighborhood && def.neighborhood.startsWith('hex')) {
        hex.push(def);
      } else if (def.neighborhood && def.neighborhood.startsWith('tri')) {
        tri.push(def);
      } else if (def.neighborhood && def.neighborhood.startsWith('eucl_')) {
        exoticEucl.push(def);
      } else if (def.neighborhood && def.neighborhood.startsWith('aniso_')) {
        exoticAniso.push(def);
      } else {
        standard.push(def);
      }
    }
    const addGroup = (label, items) => {
      if (items.length === 0) return;
      const group = document.createElement('optgroup');
      group.label = label;
      for (const def of items) {
        const opt = document.createElement('option');
        opt.value = def.id;
        opt.textContent = `${def.name} (${def.notation})`;
        opt.title = def.description || '';
        group.appendChild(opt);
      }
      this.rulesetSelect.appendChild(group);
    };
    addGroup('━━ Standard (Square Grid) ━━', standard);
    addGroup('━━ Hexagonal Grid ━━', hex);
    addGroup('━━ Triangular Grid ━━', tri);
    addGroup('━━ Exotic: Euclidean Radius ━━', exoticEucl);
    addGroup('━━ Exotic: Anisotropic ━━', exoticAniso);
    addGroup('━━ 🧠 Teleological CA (TCA) ━━', tca);
    addGroup('━━ ⏳ Time-Integrated ━━', timeInt);
    addGroup('━━ 🌌 Fractional Lightcone ━━', lightcone);
    addGroup('━━ Custom (user-built) ━━', custom);
  }
  _syncRulesetDescription() {
    const descEl = document.getElementById('setting-ruleset-desc');
    if (!descEl || !this.rulesetSelect) return;
    const def = getRuleset(this.rulesetSelect.value);
    if (def) descEl.textContent = def.description;
    // Also update the neighborhood info label.
    const nbhdLabel = document.getElementById('setting-ruleset-nbhd');
    if (nbhdLabel && def) {
      // Exotic rule? Show type info instead of neighborhood.
      if (def._exoticType && def._exoticCompiled) {
        const c = def._exoticCompiled;
        let info = '';
        if (def._exoticType === 'tca') {
          info = `TCA: ${c.proposals.length} proposals, lookahead=${c.lookahead}, objective="${c.objectiveName}"`;
        } else if (def._exoticType === 'time_integrated') {
          info = `Time-Integrated: window=${c.windowSize}, threshold=${c.threshold}`;
        } else if (def._exoticType === 'fractional_lightcone') {
          info = `Fractional Lightcone: r=${c.spatialRadius}, α=${c.alpha}, β=${c.beta}, w=${c.windowSize}`;
        }
        nbhdLabel.textContent = info;
        nbhdLabel.style.color = '#ff80ff';
        return;
      }
      nbhdLabel.style.color = '#66ccff';
      const nbhdId = def.neighborhood || 'moore';
      const nbhd = getNeighborhood(nbhdId);
      if (nbhd) {
        const detail = nbhd.radius != null ? ` r=${nbhd.radius}` : '';
        nbhdLabel.textContent = `Neighborhood: ${nbhd.name} — ${nbhd.size} cells${detail}`;
      }
    }
  }
  // ---- Custom neighborhood builder ----
  _initNeighborhoodBuilder() {
    const btn = document.getElementById('setting-nbhd-builder-toggle');
    const panel = document.getElementById('setting-nbhd-builder-panel');
    if (!btn || !panel) return;
    btn.addEventListener('click', () => {
      const visible = panel.style.display !== 'none';
      panel.style.display = visible ? 'none' : 'block';
      btn.textContent = visible ? '▸ Build Custom Neighborhood' : '▾ Hide Builder';
    });
    const typeSel = document.getElementById('setting-nbhd-type');
    const radiusInp = document.getElementById('setting-nbhd-radius');
    const sxInp = document.getElementById('setting-nbhd-sx');
    const syInp = document.getElementById('setting-nbhd-sy');
    const thetaInp = document.getElementById('setting-nbhd-theta');
    const shearInp = document.getElementById('setting-nbhd-shear');
    const birthInp = document.getElementById('setting-nbhd-birth');
    const survivalInp = document.getElementById('setting-nbhd-survival');
    const previewEl = document.getElementById('setting-nbhd-preview');
    const buildBtn = document.getElementById('setting-nbhd-build-btn');
    const statusEl = document.getElementById('setting-nbhd-status');
    const updateVisibility = () => {
      const t = typeSel.value;
      document.getElementById('setting-nbhd-ellipse-row').style.display =
        t === 'ellipse' || t === 'rotated' ? 'flex' : 'none';
      document.getElementById('setting-nbhd-theta-row').style.display =
        t === 'rotated' ? 'flex' : 'none';
      document.getElementById('setting-nbhd-shear-row').style.display =
        t === 'shear' ? 'flex' : 'none';
      this._updateNbhdPreview();
    };
    const updatePreview = () => this._updateNbhdPreview();
    typeSel.addEventListener('change', updateVisibility);
    radiusInp.addEventListener('input', updatePreview);
    sxInp.addEventListener('input', updatePreview);
    syInp.addEventListener('input', updatePreview);
    thetaInp.addEventListener('input', updatePreview);
    shearInp.addEventListener('input', updatePreview);
    buildBtn.addEventListener('click', () => {
      try {
        const result = this._buildCustomNeighborhoodAndRule();
        if (!result) return;
        this._setNbhdStatus(`✓ Created "${result.ruleName}" — selecting it now.`, 'ok');
        // Refresh ruleset dropdown.
        this._populateRulesetSelect();
        this.rulesetSelect.value = result.ruleId;
        this.settings.set('ACTIVE_RULESET', result.ruleId);
        this.settings.save();
        this._syncRulesetDescription();
      } catch (e) {
        this._setNbhdStatus(`✗ ${e.message}`, 'err');
      }
    });
    updateVisibility();
  }
  _buildCustomNeighborhood() {
    const typeSel = document.getElementById('setting-nbhd-type');
    const radius = parseFloat(document.getElementById('setting-nbhd-radius').value);
    if (!Number.isFinite(radius) || radius <= 0 || radius > 8) {
      throw new Error('Radius must be between 0 and 8.');
    }
    const t = typeSel.value;
    const id = `custom_${t}_${Date.now()}`;
    if (t === 'euclidean') {
      return neighborhoodFromRadius(radius, id, `Custom Euclidean r=${radius}`);
    }
    const sx = parseFloat(document.getElementById('setting-nbhd-sx').value) || 1;
    const sy = parseFloat(document.getElementById('setting-nbhd-sy').value) || 1;
    if (t === 'ellipse') {
      return neighborhoodFromTransform(
        radius,
        [
          [sx, 0],
          [0, sy],
        ],
        id,
        `Custom Ellipse r=${radius} (${sx}, ${sy})`
      );
    }
    if (t === 'rotated') {
      const theta = parseFloat(document.getElementById('setting-nbhd-theta').value) || 0;
      return neighborhoodFromTransform(
        radius,
        rotatedScaleMatrix((theta * Math.PI) / 180, sx, sy),
        id,
        `Custom Rotated r=${radius} θ=${theta}°`
      );
    }
    if (t === 'shear') {
      const k = parseFloat(document.getElementById('setting-nbhd-shear').value) || 0;
      return neighborhoodFromTransform(
        radius,
        shearMatrix(k),
        id,
        `Custom Shear r=${radius} k=${k}`
      );
    }
    throw new Error(`Unknown neighborhood type: ${t}`);
  }
  _buildCustomNeighborhoodAndRule() {
    const nbhd = this._buildCustomNeighborhood();
    registerNeighborhood(nbhd);
    const birthStr = (document.getElementById('setting-nbhd-birth').value || '').trim();
    const survivalStr = (document.getElementById('setting-nbhd-survival').value || '').trim();
    const parseList = (s) => {
      if (!s) return [];
      return s
        .split(/[\s,]+/)
        .filter(Boolean)
        .map((n) => parseInt(n, 10))
        .filter((n) => Number.isInteger(n) && n >= 0 && n <= nbhd.size);
    };
    const birth = parseList(birthStr);
    const survival = parseList(survivalStr);
    if (birth.length === 0 && survival.length === 0) {
      throw new Error('Provide at least one birth or survival count.');
    }
    const ruleId = `custom_rule_${Date.now()}`;
    const ruleName = `Custom: B${birth.join('')}/S${survival.join('')} on ${nbhd.name}`;
    const def = {
      id: ruleId,
      name: ruleName,
      notation: `B${birth.join('')}/S${survival.join('')} (${nbhd.id})`,
      description: `User-built rule on ${nbhd.name}.`,
      birth,
      survival,
      neighborhood: nbhd.id,
    };
    registerRuleset(def);
    return { ruleId, ruleName };
  }
  _updateNbhdPreview() {
    const previewEl = document.getElementById('setting-nbhd-preview');
    if (!previewEl) return;
    try {
      const nbhd = this._buildCustomNeighborhood();
      this._drawNeighborhoodPreview(previewEl, nbhd);
    } catch (e) {
      // ignore preview errors during typing
    }
  }
  _drawNeighborhoodPreview(canvas, nbhd) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#000010';
    ctx.fillRect(0, 0, w, h);
    // Determine cell size from bounds.
    const b = nbhd.bounds;
    const range = Math.max(Math.abs(b.minX), Math.abs(b.minY), Math.abs(b.maxX), Math.abs(b.maxY));
    const span = range * 2 + 1;
    const cs = Math.floor(Math.min(w, h) / Math.max(span + 2, 1));
    const cx = w / 2;
    const cy = h / 2;
    // Grid lines.
    ctx.strokeStyle = '#1a1a3a';
    ctx.lineWidth = 1;
    for (let i = -range - 1; i <= range + 1; i++) {
      const x = cx + i * cs + 0.5;
      const y = cy + i * cs + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // Center cell.
    ctx.fillStyle = '#ffaa00';
    ctx.fillRect(cx - cs / 2, cy - cs / 2, cs, cs);
    // Neighborhood cells.
    ctx.fillStyle = '#00ffcc';
    for (const [dx, dy] of nbhd.offsets) {
      ctx.fillRect(cx + dx * cs - cs / 2 + 1, cy + dy * cs - cs / 2 + 1, cs - 2, cs - 2);
    }
    // Cell count.
    ctx.fillStyle = '#e0e0ff';
    ctx.font = '11px monospace';
    ctx.fillText(`${nbhd.size} cells`, 4, 14);
  }
  _setNbhdStatus(msg, kind) {
    const el = document.getElementById('setting-nbhd-status');
    if (!el) return;
    el.textContent = msg;
    el.style.color = kind === 'ok' ? '#00ff88' : '#ff8888';
    if (this._nbhdStatusTimer) clearTimeout(this._nbhdStatusTimer);
    this._nbhdStatusTimer = setTimeout(() => {
      if (el) el.textContent = '';
    }, 4000);
  }
  _syncGameModeSelect() {
    if (!this.gameModeSelect) return;
    this.gameModeSelect.value = this.settings.values.GAME_MODE_ID || 'custom';
    const mode = GAME_MODE_PRESETS.find((m) => m.id === this.gameModeSelect.value);
    const descEl = document.getElementById('setting-game-mode-desc');
    if (descEl && mode) descEl.textContent = mode.desc;
  }

  _initInputs() {
    this.bindings = [];
    for (const def of SETTING_DEFS) {
      const input = document.getElementById(def.id);
      const valueEl = document.getElementById(def.id + '-value');
      if (!input || !valueEl) {
        Logger.warn(
          `Settings: missing DOM element(s) for "${def.key}" (id="${def.id}"); skipping binding.`
        );
        continue;
      }
      const update = () => {
        try {
          const step = parseFloat(input.step) || 1;
          const raw = parseFloat(input.value);
          if (!Number.isFinite(raw)) {
            Logger.warn(`Settings: invalid numeric input for "${def.key}"; ignoring.`);
            return;
          }
          const isInt = Number.isInteger(step);
          const value = isInt ? Math.round(raw) : raw;
          this.settings.set(def.key, value);
          valueEl.textContent = def.format(value);
          this.settings.save();
        } catch (e) {
          Logger.error(`Settings: error updating "${def.key}".`, e);
        }
      };
      input.addEventListener('input', update);
      this.bindings.push({ def, input, valueEl });
    }
  }

  _initBooleanInputs() {
    this.boolBindings = [];
    for (const def of BOOLEAN_SETTING_DEFS) {
      const input = document.getElementById(def.id);
      if (!input) continue;
      const update = () => {
        this.settings.set(def.key, !!input.checked);
        this._enforceGliderMin();
        this.settings.save();
      };
      input.addEventListener('change', update);
      this.boolBindings.push({ def, input });
    }
    // Wire the mirrored show-draw-zone checkbox on the Display tab.
    const mirrorDZ = document.getElementById('setting-show-draw-zone-display');
    const primaryDZ = document.getElementById('setting-show-draw-zone');
    if (mirrorDZ && primaryDZ) {
      mirrorDZ.addEventListener('change', () => {
        primaryDZ.checked = mirrorDZ.checked;
        this.settings.set('SHOW_DRAW_ZONE', !!mirrorDZ.checked);
        this.settings.save();
      });
    }
  }

  _enforceGliderMin() {
    // If user just unchecked the last enabled glider, re-check SE.
    const anyEnabled = BOOLEAN_SETTING_DEFS.some(
      (d) => d.key.startsWith('GLIDER_') && this.settings.values[d.key]
    );
    if (!anyEnabled) {
      this.settings.set('GLIDER_SE', true);
      const seInput = document.getElementById('setting-glider-se');
      if (seInput) seInput.checked = true;
    }
  }
  // ---- Unlimited checkbox wiring ----
  // Maps: { valueKey, checkboxId, sliderId, valueId, label }
  static get UNLIMITED_DEFS() {
    return [
      {
        valueKey: 'UNLIMITED_MAX_INK',
        checkboxId: 'setting-unlimited-max-ink',
        sliderId: 'setting-max-ink',
        valueId: 'setting-max-ink-value',
        label: '∞',
      },
      {
        valueKey: 'UNLIMITED_INK_REGEN',
        checkboxId: 'setting-unlimited-ink-regen',
        sliderId: 'setting-ink-regen',
        valueId: 'setting-ink-regen-value',
        label: '∞',
      },
      // Region-specific age unlimited toggles.
      {
        valueKey: 'UNLIMITED_DEF_AGE_FRIENDLY',
        checkboxId: 'setting-unlimited-def-age-friendly',
        sliderId: 'setting-def-age-friendly',
        valueId: 'setting-def-age-friendly-value',
        label: '∞',
      },
      {
        valueKey: 'UNLIMITED_DEF_AGE_ENEMY',
        checkboxId: 'setting-unlimited-def-age-enemy',
        sliderId: 'setting-def-age-enemy',
        valueId: 'setting-def-age-enemy-value',
        label: '∞',
      },
      {
        valueKey: 'UNLIMITED_DEF_AGE_NEUTRAL',
        checkboxId: 'setting-unlimited-def-age-neutral',
        sliderId: 'setting-def-age-neutral',
        valueId: 'setting-def-age-neutral-value',
        label: '∞',
      },
      {
        valueKey: 'UNLIMITED_MISS_AGE_FRIENDLY',
        checkboxId: 'setting-unlimited-miss-age-friendly',
        sliderId: 'setting-miss-age-friendly',
        valueId: 'setting-miss-age-friendly-value',
        label: '∞',
      },
      {
        valueKey: 'UNLIMITED_MISS_AGE_ENEMY',
        checkboxId: 'setting-unlimited-miss-age-enemy',
        sliderId: 'setting-miss-age-enemy',
        valueId: 'setting-miss-age-enemy-value',
        label: '∞',
      },
      {
        valueKey: 'UNLIMITED_MISS_AGE_NEUTRAL',
        checkboxId: 'setting-unlimited-miss-age-neutral',
        sliderId: 'setting-miss-age-neutral',
        valueId: 'setting-miss-age-neutral-value',
        label: '∞',
      },
    ];
  }
  _initUnlimitedCheckboxes() {
    for (const def of SettingsPanel.UNLIMITED_DEFS) {
      const cb = document.getElementById(def.checkboxId);
      if (!cb) continue;
      cb.addEventListener('change', () => {
        this.settings.values[def.valueKey] = cb.checked;
        this.settings.apply();
        this.settings.save();
        this._applyUnlimitedState(def);
      });
    }
  }
  _applyUnlimitedState(def) {
    const cb = document.getElementById(def.checkboxId);
    const slider = document.getElementById(def.sliderId);
    const valueEl = document.getElementById(def.valueId);
    if (!cb || !slider) return;
    const unlimited = cb.checked;
    slider.disabled = unlimited;
    slider.style.opacity = unlimited ? '0.35' : '';
    if (valueEl) valueEl.textContent = unlimited ? '∞' : slider.value;
  }
  _syncUnlimitedCheckboxes() {
    // Deduplicate by valueKey so we don't double-apply for the mirrored
    // cell-age slider (Drawing tab + Advanced tab share the same valueKey).
    const seen = new Set();
    for (const def of SettingsPanel.UNLIMITED_DEFS) {
      const cb = document.getElementById(def.checkboxId);
      if (!cb) continue;
      cb.checked = !!this.settings.values[def.valueKey];
      this._applyUnlimitedState(def);
      seen.add(def.valueKey);
    }
  }

  _syncInputs() {
    for (const { def, input, valueEl } of this.bindings) {
      const value = this.settings.values[def.key];
      input.value = value;
      valueEl.textContent = def.format(value);
    }
    for (const { def, input } of this.boolBindings) {
      input.checked = !!this.settings.values[def.key];
    }
    if (this.resolutionSelect) {
      this.resolutionSelect.value = String(this.settings.values.RESOLUTION_INDEX || 0);
    }
    if (this.resolutionSelectDisplay) {
      this.resolutionSelectDisplay.value = String(this.settings.values.RESOLUTION_INDEX || 0);
    }
    if (this.resolutionSelectDisplay) {
      this.resolutionSelectDisplay.value = String(this.settings.values.RESOLUTION_INDEX || 0);
    }
    if (this.customW) this.customW.value = this.settings.values.CUSTOM_GRID_WIDTH || 160;
    if (this.customH) this.customH.value = this.settings.values.CUSTOM_GRID_HEIGHT || 100;
    this._updateCustomVisibility();
    this._syncGameModeSelect();
    if (this.rulesetSelect) {
      this.rulesetSelect.value = this.settings.values.ACTIVE_RULESET || 'conway';
      this._syncRulesetDescription();
    }
    if (this.enemyRulesetSelect) {
      this.enemyRulesetSelect.value = this.settings.values.ENEMY_RULESET || '';
    }
  }

  _onReset() {
    this.settings.reset();
    this._syncInputs();
    this._syncGameModeSelect();
    this._syncUnlimitedCheckboxes();
    this._syncClassicModeToggle();
    if (this.onClassicModeChange) this.onClassicModeChange(!!this.settings.values.CLASSIC_MODE);
    if (this.onResolutionChange) this.onResolutionChange();
  }
  // ---- Profile UI ----
  _initProfileControls() {
    this.profileSelect = document.getElementById('setting-profile-select');
    this.profileNameInput = document.getElementById('setting-profile-name');
    this.profileSaveBtn = document.getElementById('setting-profile-save');
    this.profileLoadBtn = document.getElementById('setting-profile-load');
    this.profileDeleteBtn = document.getElementById('setting-profile-delete');
    if (!this.profileSelect) return;
    this._refreshProfileList();
    if (this.profileSaveBtn) {
      this.profileSaveBtn.addEventListener('click', () => {
        const name = (this.profileNameInput?.value || '').trim();
        if (!name) {
          window.alert('Please enter a profile name.');
          return;
        }
        if (this.settings.saveProfile(name)) {
          this._refreshProfileList();
          this.profileSelect.value = name;
          if (this.profileNameInput) this.profileNameInput.value = '';
        }
      });
    }
    if (this.profileLoadBtn) {
      this.profileLoadBtn.addEventListener('click', () => {
        const name = this.profileSelect.value;
        if (!name) return;
        if (this.settings.loadProfile(name)) {
          this._syncInputs();
          this._syncGameModeSelect();
          this._syncUnlimitedCheckboxes();
          if (this.onResolutionChange) this.onResolutionChange();
        }
      });
    }
    if (this.profileDeleteBtn) {
      this.profileDeleteBtn.addEventListener('click', () => {
        const name = this.profileSelect.value;
        if (!name) return;
        if (!window.confirm(`Delete profile "${name}"?`)) return;
        if (this.settings.deleteProfile(name)) {
          this._refreshProfileList();
        }
      });
    }
  }
  _refreshProfileList() {
    if (!this.profileSelect) return;
    const current = this.profileSelect.value;
    const names = this.settings.listProfiles();
    this.profileSelect.innerHTML = '<option value="">-- Select Profile --</option>';
    for (const name of names) {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      this.profileSelect.appendChild(opt);
    }
    if (current && names.includes(current)) {
      this.profileSelect.value = current;
    }
  }
  // ---- JSON Import / Export UI ----
  _initJSONIO() {
    this.jsonTextarea = document.getElementById('setting-json-textarea');
    this.jsonExportBtn = document.getElementById('setting-json-export');
    this.jsonCopyBtn = document.getElementById('setting-json-copy');
    this.jsonImportBtn = document.getElementById('setting-json-import');
    this.jsonStatusEl = document.getElementById('setting-json-status');
    if (!this.jsonTextarea) return;
    if (this.jsonExportBtn) {
      this.jsonExportBtn.addEventListener('click', () => {
        this.jsonTextarea.value = this.settings.exportJSON();
        this._setJSONStatus('Current config exported below.', 'ok');
      });
    }
    if (this.jsonCopyBtn) {
      this.jsonCopyBtn.addEventListener('click', async () => {
        const json = this.settings.exportJSON();
        this.jsonTextarea.value = json;
        try {
          await navigator.clipboard.writeText(json);
          this._setJSONStatus('✓ Copied to clipboard!', 'ok');
        } catch (e) {
          // Fallback: select textarea content.
          this.jsonTextarea.select();
          document.execCommand('copy');
          this._setJSONStatus('✓ Copied (fallback method).', 'ok');
        }
      });
    }
    if (this.jsonImportBtn) {
      this.jsonImportBtn.addEventListener('click', () => {
        const txt = (this.jsonTextarea.value || '').trim();
        if (!txt) {
          this._setJSONStatus('Paste JSON into the box first.', 'err');
          return;
        }
        const result = this.settings.importJSON(txt);
        if (result.ok) {
          this._setJSONStatus(`✓ Imported ${result.applied} settings.`, 'ok');
          this._syncInputs();
          this._syncGameModeSelect();
          this._syncUnlimitedCheckboxes();
          if (this.onResolutionChange) this.onResolutionChange();
        } else {
          this._setJSONStatus(`✗ ${result.error}`, 'err');
        }
      });
    }
  }
  _setJSONStatus(msg, kind) {
    if (!this.jsonStatusEl) return;
    this.jsonStatusEl.textContent = msg;
    this.jsonStatusEl.style.color = kind === 'ok' ? '#00ff88' : '#ff8888';
    if (this._jsonStatusTimer) clearTimeout(this._jsonStatusTimer);
    this._jsonStatusTimer = setTimeout(() => {
      if (this.jsonStatusEl) this.jsonStatusEl.textContent = '';
    }, 4000);
  }

  show() {
    this._syncInputs();
    this._syncGameModeSelect();
    this._syncUnlimitedCheckboxes();
    this._syncClassicModeToggle();
    this.overlay.classList.remove('hidden');
  }

  hide() {
    this.overlay.classList.add('hidden');
    if (this.onClose) this.onClose();
  }
}
