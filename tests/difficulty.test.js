/**
 * Tests for standardized 11-level difficulty calibration & sync helpers.
 *
 * Run via:  node tests/difficulty.test.js
 */

import assert from 'node:assert/strict';
import { CONFIG } from '../src/config.js';
import {
  DIFFICULTY_LEVELS,
  DEFAULT_DIFFICULTY,
  normalizeDifficulty,
  describeDifficulty,
} from '../src/difficultySync.js';
import { getDifficultyConfig } from '../src/difficultyConfig.js';

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    console.error(`  ✗ ${name}`);
    console.error(`    ${e.message}`);
  }
}
function section(name) {
  console.log(`\n${name}`);
}

section('Difficulty calibration (11-level standardized scale):');

test('all 11 canonical levels exist and resolve cleanly', () => {
  assert.equal(DIFFICULTY_LEVELS.length, 11);
  assert.equal(DEFAULT_DIFFICULTY, 'grade-10');
  for (const lvl of DIFFICULTY_LEVELS) {
    const cfg = getDifficultyConfig(lvl.id);
    assert.equal(cfg.info.id, lvl.id);
    assert.ok(typeof cfg.summary === 'string' && cfg.summary.length > 0);
    assert.ok(Number.isFinite(cfg.waveRefillInk));
    assert.ok(Number.isFinite(cfg.invadersIntervalMultiplier));
    assert.ok(Number.isFinite(cfg.invadersEmitMultiplier));
    assert.ok(Number.isFinite(cfg.invadersInkMultiplier));
    for (const [k, v] of Object.entries(cfg.configPatch)) {
      assert.notEqual(v, undefined, `${lvl.id}.${k} must not be undefined`);
      if (typeof v === 'number') {
        assert.ok(Number.isFinite(v), `${lvl.id}.${k} must be finite (got ${v})`);
      }
    }
  }
});

test('grade-10 (Normal) matches exact CONFIG defaults', () => {
  const normal = getDifficultyConfig('grade-10');
  assert.equal(normal.waveRefillInk, 80);
  assert.equal(normal.invadersIntervalMultiplier, 1.0);
  assert.equal(normal.invadersEmitMultiplier, 1.0);
  assert.equal(normal.invadersInkMultiplier, 1.0);
  for (const [k, v] of Object.entries(normal.configPatch)) {
    assert.equal(
      v,
      CONFIG[k],
      `grade-10 configPatch.${k} (${v}) must match CONFIG.${k} (${CONFIG[k]})`
    );
  }
});

test('monotonic progression from grade-3 through insane', () => {
  const configs = DIFFICULTY_LEVELS.map((l) => getDifficultyConfig(l.id));

  const nonIncreasing = [
    (c) => c.configPatch.INITIAL_INK,
    (c) => c.configPatch.MAX_INK,
    (c) => c.configPatch.INK_REGEN_RATE,
    (c) => c.configPatch.CLEAR_REFUND_FRACTION,
    (c) => c.configPatch.DRAW_ZONE_FRACTION,
    (c) => c.configPatch.CITY_COUNT,
    (c) => c.configPatch.MISSILE_SPAWN_INTERVAL,
    (c) => c.configPatch.MISSILE_SPAWN_MIN,
    (c) => c.waveRefillInk,
    (c) => c.invadersIntervalMultiplier,
    (c) => c.invadersInkMultiplier,
  ];

  const nonDecreasing = [
    (c) => c.configPatch.INK_DRY_TICKS,
    (c) => c.configPatch.STARTING_SPEED,
    (c) => c.configPatch.MISSILES_PER_WAVE_BASE,
    (c) => c.configPatch.MISSILES_PER_WAVE_INC,
    (c) => c.configPatch.MISSILE_SPAWN_DECREMENT,
    (c) => c.configPatch.BASE_SPAWN_COUNT_BASE,
    (c) => c.configPatch.BASE_SPAWN_COUNT_INC,
    (c) => c.configPatch.BASE_SPAWN_MAX,
    (c) => c.invadersEmitMultiplier,
    (c) =>
      [
        'GLIDER_SE',
        'GLIDER_SW',
        'GLIDER_HEAVY',
        'GLIDER_LWSS',
        'GLIDER_MWSS',
        'GLIDER_TWIN',
        'GLIDER_GUN',
      ].filter((k) => c.configPatch[k]).length,
  ];

  for (let i = 1; i < configs.length; i++) {
    const prev = configs[i - 1];
    const curr = configs[i];
    for (const getter of nonIncreasing) {
      assert.ok(
        getter(curr) <= getter(prev),
        `Expected non-increasing from ${prev.info.id} (${getter(prev)}) to ${curr.info.id} (${getter(curr)})`
      );
    }
    for (const getter of nonDecreasing) {
      assert.ok(
        getter(curr) >= getter(prev),
        `Expected non-decreasing from ${prev.info.id} (${getter(prev)}) to ${curr.info.id} (${getter(curr)})`
      );
    }
  }
});

test('normalizeDifficulty resolves aliases, ranks, and fallbacks', () => {
  assert.equal(normalizeDifficulty('easy'), 'grade-6');
  assert.equal(normalizeDifficulty('normal'), 'grade-10');
  assert.equal(normalizeDifficulty('medium'), 'grade-10');
  assert.equal(normalizeDifficulty('expert'), 'very-hard');
  assert.equal(normalizeDifficulty('nightmare'), 'insane');
  assert.equal(normalizeDifficulty(3), 'grade-3');
  assert.equal(normalizeDifficulty(13), 'insane');
  assert.equal(normalizeDifficulty('unknown-value'), 'grade-10');
  assert.equal(describeDifficulty('grade-4').shortLabel, 'G4');
});

console.log(`\n${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
