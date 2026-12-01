// Hollowlight — a tiny seeded random source so the world, the staging and the
// screenshots are reproducible: the same seed always grows the same clearing.

/** mulberry32: a small, fast, seedable pseudo-random generator. */
export function makeRandom(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random number in [min, max). */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** A random integer in [min, max]. */
export function rangeInt(random, min, max) {
  return Math.floor(range(random, min, max + 1));
}

/** One element of `items`, picked by `random`. */
export function pick(random, items) {
  return items[Math.floor(random() * items.length)];
}
