import { loadInt, saveString } from './storage.js';

const HIGH_SCORE_KEY_SIGNATURE = 'missileDefenseHighScore';
const HIGH_SCORE_KEY_CLASSIC = 'missileDefenseHighScore_classic';

/**
 * HUD data container.
 */
export class HUD {
  constructor() {
    this.score = 0;
    this.wave = 1;
    this.citiesAlive = 0;
    this.ink = 0;
    this.maxInk = 0;
    this.classicMode = false;
    this.highScore = loadInt(HIGH_SCORE_KEY_SIGNATURE, 0);
    // Throttle high-score writes: only save when score actually advances
    // past previously-saved value, and at most once per second.
    this._lastHighScoreSave = 0;
  }

  _storageKey() {
    return this.classicMode ? HIGH_SCORE_KEY_CLASSIC : HIGH_SCORE_KEY_SIGNATURE;
  }

  setClassicMode(isClassic) {
    const next = !!isClassic;
    if (next === this.classicMode) return;
    // Flush current bucket before switching.
    saveString(this._storageKey(), this.highScore);
    this.classicMode = next;
    this.highScore = loadInt(this._storageKey(), 0);
    this._lastHighScoreSave = 0;
  }

  getHighScore(isClassic = this.classicMode) {
    const key = isClassic ? HIGH_SCORE_KEY_CLASSIC : HIGH_SCORE_KEY_SIGNATURE;
    return isClassic === this.classicMode ? this.highScore : loadInt(key, 0);
  }

  addScore(amount) {
    if (!Number.isFinite(amount)) return;
    this.score += amount;
    // Clamp to non-negative.
    if (this.score < 0) this.score = 0;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      // Throttle disk writes to avoid spamming localStorage during fast play.
      // Use Date.now() for wall-clock throttling; performance.now() resets
      // between page loads so it's not appropriate here.
      const now = Date.now();
      if (now - this._lastHighScoreSave > 1000) {
        saveString(this._storageKey(), this.highScore);
        this._lastHighScoreSave = now;
      }
    }
  }

  reset() {
    // Final flush of high score on reset, in case throttle skipped it.
    saveString(this._storageKey(), this.highScore);
    this.score = 0;
    this.wave = 1;
    this.citiesAlive = 0;
    // Reset throttle so the next big score gets saved promptly.
    this._lastHighScoreSave = 0;
  }
}
