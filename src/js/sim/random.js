/**
 * Seeded pseudo-random number generator (mulberry32).
 *
 * Every random choice in a run (spawn points, agent speeds, hazard position,
 * casualty rolls) comes from one generator, so the same seed and settings
 * reproduce the same run.
 */

/** Returns a function that yields floats in [0, 1), like Math.random. */
export function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fresh random seed in [1, 999999] (easy to read and type). */
export function randomSeed() {
  return 1 + Math.floor(Math.random() * 999999);
}

/** Parse user input into a valid seed, or null if it isn't one. */
export function parseSeed(value) {
  const n = Number(String(value).trim());
  return Number.isInteger(n) && n >= 0 && n <= 0xFFFFFFFF ? n : null;
}
