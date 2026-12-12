/**
 * Standardized 11-level difficulty calibration for The Arcade of Life.
 *
 * Canonical scale:
 *   US Grade Levels (3-10): grade-3 .. grade-10  (grade-10 = Normal baseline)
 *   Challenge Levels:       hard, very-hard, insane
 *
 * Grade 10 (Normal) preserves the exact default CONFIG values in src/config.js
 * so existing players experience zero regression at default settings.
 */

import { describeDifficulty, interpolateDifficulty, pickDifficultyTier } from './difficultySync.js';

/**
 * Curriculum & enemy-variety tiers.
 * Monotonically introduces multi-directional gliders, static bases, heavy
 * emplacements, spaceships, twin formations, and hardcore friendly-fire.
 */
const ENEMY_TIERS = {
  'grade-3': {
    CITY_COUNT: 6,
    STARTING_SPEED: 0.5,
    GLIDER_SE: true,
    GLIDER_SW: false,
    GLIDER_HEAVY: false,
    GLIDER_LWSS: false,
    GLIDER_MWSS: false,
    GLIDER_TWIN: false,
    GLIDER_GUN: false,
    BASE_SPAWN_ENABLED: false,
    BASE_SPAWN_COUNT_BASE: 0,
    BASE_SPAWN_COUNT_INC: 0,
    BASE_SPAWN_MAX: 0,
    HARDCORE_MODE: false,
    summary: 'Half-speed start, single-direction gliders, no enemy bases, 6 cities, abundant ink.',
  },
  'grade-4': {
    CITY_COUNT: 6,
    STARTING_SPEED: 0.5,
    GLIDER_SE: true,
    GLIDER_SW: true,
    GLIDER_HEAVY: false,
    GLIDER_LWSS: false,
    GLIDER_MWSS: false,
    GLIDER_TWIN: false,
    GLIDER_GUN: false,
    BASE_SPAWN_ENABLED: false,
    BASE_SPAWN_COUNT_BASE: 0,
    BASE_SPAWN_COUNT_INC: 0,
    BASE_SPAWN_MAX: 0,
    HARDCORE_MODE: false,
    summary: 'Half-speed start, dual-diagonal gliders, no enemy bases, 6 cities, generous ink.',
  },
  'grade-5': {
    CITY_COUNT: 5,
    STARTING_SPEED: 0.5,
    GLIDER_SE: true,
    GLIDER_SW: true,
    GLIDER_HEAVY: false,
    GLIDER_LWSS: false,
    GLIDER_MWSS: false,
    GLIDER_TWIN: false,
    GLIDER_GUN: false,
    BASE_SPAWN_ENABLED: true,
    BASE_SPAWN_COUNT_BASE: 1,
    BASE_SPAWN_COUNT_INC: 0.25,
    BASE_SPAWN_MAX: 3,
    HARDCORE_MODE: false,
    summary: 'Gentle half-speed start, introduces enemy bases, 5 cities, high ink reserves.',
  },
  'grade-6': {
    CITY_COUNT: 5,
    STARTING_SPEED: 1.0,
    GLIDER_SE: true,
    GLIDER_SW: true,
    GLIDER_HEAVY: false,
    GLIDER_LWSS: false,
    GLIDER_MWSS: false,
    GLIDER_TWIN: false,
    GLIDER_GUN: false,
    BASE_SPAWN_ENABLED: true,
    BASE_SPAWN_COUNT_BASE: 1,
    BASE_SPAWN_COUNT_INC: 0.3,
    BASE_SPAWN_MAX: 4,
    HARDCORE_MODE: false,
    summary: 'Full 1x speed, gentle wave pacing, light enemy bases, roomy draw zone.',
  },
  'grade-7': {
    CITY_COUNT: 5,
    STARTING_SPEED: 1.0,
    GLIDER_SE: true,
    GLIDER_SW: true,
    GLIDER_HEAVY: false,
    GLIDER_LWSS: false,
    GLIDER_MWSS: false,
    GLIDER_TWIN: false,
    GLIDER_GUN: false,
    BASE_SPAWN_ENABLED: true,
    BASE_SPAWN_COUNT_BASE: 1,
    BASE_SPAWN_COUNT_INC: 0.35,
    BASE_SPAWN_MAX: 4,
    HARDCORE_MODE: false,
    summary: 'Steady wave ramp, balanced ink regeneration, moderate enemy bases.',
  },
  'grade-8': {
    CITY_COUNT: 5,
    STARTING_SPEED: 1.0,
    GLIDER_SE: true,
    GLIDER_SW: true,
    GLIDER_HEAVY: false,
    GLIDER_LWSS: false,
    GLIDER_MWSS: false,
    GLIDER_TWIN: false,
    GLIDER_GUN: false,
    BASE_SPAWN_ENABLED: true,
    BASE_SPAWN_COUNT_BASE: 1,
    BASE_SPAWN_COUNT_INC: 0.4,
    BASE_SPAWN_MAX: 5,
    HARDCORE_MODE: false,
    summary: 'Pre-standard pacing with active base spawning and tactical ink management.',
  },
  'grade-9': {
    CITY_COUNT: 5,
    STARTING_SPEED: 1.0,
    GLIDER_SE: true,
    GLIDER_SW: true,
    GLIDER_HEAVY: false,
    GLIDER_LWSS: false,
    GLIDER_MWSS: false,
    GLIDER_TWIN: false,
    GLIDER_GUN: false,
    BASE_SPAWN_ENABLED: true,
    BASE_SPAWN_COUNT_BASE: 1,
    BASE_SPAWN_COUNT_INC: 0.45,
    BASE_SPAWN_MAX: 5,
    HARDCORE_MODE: false,
    summary: 'Near-standard Arcade of Life balance with slightly softer ink pressure.',
  },
  'grade-10': {
    CITY_COUNT: 5,
    STARTING_SPEED: 1.0,
    GLIDER_SE: true,
    GLIDER_SW: true,
    GLIDER_HEAVY: false,
    GLIDER_LWSS: false,
    GLIDER_MWSS: false,
    GLIDER_TWIN: false,
    GLIDER_GUN: false,
    BASE_SPAWN_ENABLED: true,
    BASE_SPAWN_COUNT_BASE: 1,
    BASE_SPAWN_COUNT_INC: 0.5,
    BASE_SPAWN_MAX: 6,
    HARDCORE_MODE: false,
    summary: 'Standard Arcade of Life experience (Normal baseline).',
  },
  hard: {
    CITY_COUNT: 4,
    STARTING_SPEED: 1.0,
    GLIDER_SE: true,
    GLIDER_SW: true,
    GLIDER_HEAVY: true,
    GLIDER_LWSS: false,
    GLIDER_MWSS: false,
    GLIDER_TWIN: false,
    GLIDER_GUN: false,
    BASE_SPAWN_ENABLED: true,
    BASE_SPAWN_COUNT_BASE: 2,
    BASE_SPAWN_COUNT_INC: 0.6,
    BASE_SPAWN_MAX: 7,
    HARDCORE_MODE: false,
    summary: 'Faster waves, heavy spawner targets, 4 cities, tighter ink economy.',
  },
  'very-hard': {
    CITY_COUNT: 4,
    STARTING_SPEED: 1.0,
    GLIDER_SE: true,
    GLIDER_SW: true,
    GLIDER_HEAVY: true,
    GLIDER_LWSS: true,
    GLIDER_MWSS: false,
    GLIDER_TWIN: true,
    GLIDER_GUN: false,
    BASE_SPAWN_ENABLED: true,
    BASE_SPAWN_COUNT_BASE: 2,
    BASE_SPAWN_COUNT_INC: 0.75,
    BASE_SPAWN_MAX: 8,
    HARDCORE_MODE: false,
    summary: 'Spaceships, twin formations, heavy bases, rapid spawns, scarce ink.',
  },
  insane: {
    CITY_COUNT: 3,
    STARTING_SPEED: 1.0,
    GLIDER_SE: true,
    GLIDER_SW: true,
    GLIDER_HEAVY: true,
    GLIDER_LWSS: true,
    GLIDER_MWSS: true,
    GLIDER_TWIN: true,
    GLIDER_GUN: false,
    BASE_SPAWN_ENABLED: true,
    BASE_SPAWN_COUNT_BASE: 3,
    BASE_SPAWN_COUNT_INC: 1.0,
    BASE_SPAWN_MAX: 9,
    HARDCORE_MODE: true,
    summary: 'All spaceship classes, friendly fire ON, 3 cities, maximum wave intensity.',
  },
};

/**
 * Compute the complete calibrated configuration for any canonical difficulty ID,
 * alias, rank, or level info object.
 *
 * @param {string|number|object} [levelOrId='grade-10']
 * @returns {{
 *   info: object,
 *   summary: string,
 *   waveRefillInk: number,
 *   invadersIntervalMultiplier: number,
 *   invadersEmitMultiplier: number,
 *   invadersInkMultiplier: number,
 *   configPatch: Record<string, number|boolean>,
 * }}
 */
export function getDifficultyConfig(levelOrId = 'grade-10') {
  const info = describeDifficulty(levelOrId);
  const tier = pickDifficultyTier(ENEMY_TIERS, info.id);

  const initialInk = Math.round(interpolateDifficulty(320, 120, 75, info.id));
  const maxInk = Math.round(interpolateDifficulty(450, 180, 120, info.id));
  const inkRegenRate = +interpolateDifficulty(1.0, 0.3, 0.16, info.id).toFixed(2);
  const inkDryTicks = Math.round(interpolateDifficulty(1, 5, 8, info.id));
  const clearRefundFraction = +interpolateDifficulty(0.85, 0.5, 0.25, info.id).toFixed(2);
  const drawZoneFraction = +interpolateDifficulty(0.65, 0.5, 0.4, info.id).toFixed(2);

  const missilesPerWaveBase = Math.round(interpolateDifficulty(3, 8, 14, info.id));
  const missilesPerWaveInc = Math.round(interpolateDifficulty(1, 3, 5, info.id));
  const missileSpawnInterval = Math.round(interpolateDifficulty(1800, 800, 450, info.id));
  const missileSpawnMin = Math.round(interpolateDifficulty(900, 300, 160, info.id));
  const missileSpawnDecrement = Math.round(interpolateDifficulty(25, 75, 105, info.id));

  const waveRefillInk = Math.round(interpolateDifficulty(160, 80, 45, info.id));

  // Multipliers for Space Invaders mode (all 1.0 at grade-10 Normal).
  const invadersIntervalMultiplier = +interpolateDifficulty(1.6, 1.0, 0.65, info.id).toFixed(2);
  const invadersEmitMultiplier = +interpolateDifficulty(0.6, 1.0, 1.45, info.id).toFixed(2);
  const invadersInkMultiplier = +interpolateDifficulty(1.75, 1.0, 0.7, info.id).toFixed(2);

  const configPatch = {
    INITIAL_INK: initialInk,
    MAX_INK: maxInk,
    INK_REGEN_RATE: inkRegenRate,
    INK_DRY_TICKS: inkDryTicks,
    CLEAR_REFUND_FRACTION: clearRefundFraction,
    DRAW_ZONE_FRACTION: drawZoneFraction,
    CITY_COUNT: tier.CITY_COUNT,
    STARTING_SPEED: tier.STARTING_SPEED,
    MISSILES_PER_WAVE_BASE: missilesPerWaveBase,
    MISSILES_PER_WAVE_INC: missilesPerWaveInc,
    MISSILE_SPAWN_INTERVAL: missileSpawnInterval,
    MISSILE_SPAWN_MIN: missileSpawnMin,
    MISSILE_SPAWN_DECREMENT: missileSpawnDecrement,
    GLIDER_SE: tier.GLIDER_SE,
    GLIDER_SW: tier.GLIDER_SW,
    GLIDER_HEAVY: tier.GLIDER_HEAVY,
    GLIDER_LWSS: tier.GLIDER_LWSS,
    GLIDER_MWSS: tier.GLIDER_MWSS,
    GLIDER_TWIN: tier.GLIDER_TWIN,
    GLIDER_GUN: tier.GLIDER_GUN,
    BASE_SPAWN_ENABLED: tier.BASE_SPAWN_ENABLED,
    BASE_SPAWN_COUNT_BASE: tier.BASE_SPAWN_COUNT_BASE,
    BASE_SPAWN_COUNT_INC: tier.BASE_SPAWN_COUNT_INC,
    BASE_SPAWN_MAX: tier.BASE_SPAWN_MAX,
    HARDCORE_MODE: tier.HARDCORE_MODE,
  };

  return {
    info,
    summary: tier.summary,
    waveRefillInk,
    invadersIntervalMultiplier,
    invadersEmitMultiplier,
    invadersInkMultiplier,
    configPatch,
  };
}
