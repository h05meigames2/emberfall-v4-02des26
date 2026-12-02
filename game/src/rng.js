// EMBERFALL v4 — seeded random numbers.
// One job: give the game a deterministic dice bag. Every gameplay roll
// (spawns, mixes, wobbles, drops) draws from the state's rng, so the same
// seed replays the same game. `?seed=N` fixes it; otherwise the seed is
// random per visit. Drawing-only jitter (screen shake, star twinkle) is
// allowed to use Math.random — it never feeds back into the rules.

// mulberry32: small, fast, good enough for a wave shooter.
export function createRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function range(rng, lo, hi) {
  return lo + rng() * (hi - lo);
}

export function pickWeighted(rng, entries) {
  // entries: array of [key, weight]. Returns the first key whose slice
  // the roll lands in, or the last key if the weights do not sum to 1.
  let r = rng();
  for (const [key, weight] of entries) {
    r -= weight;
    if (r < 0) return key;
  }
  return entries[entries.length - 1][0];
}
