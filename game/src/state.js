// EMBERFALL v4 — game state.
// One job: build a fresh state object and reset it. No drawing, no input,
// no rules live here; the other modules read and mutate this shape.

import { ARENA_W, ARENA_H, LIGHTHOUSE_X, LIGHTHOUSE_Y, LIGHTS } from './config.js';
import { createRandom } from './rng.js';

// Three parallax starfields: near stars drift fastest, far stars slowest.
// Nebula blobs drift slower still, far behind everything.
export function makeSky(rng) {
  const layers = [];
  for (let layer = 0; layer < 3; layer++) {
    const stars = [];
    const count = [46, 34, 22][layer];
    for (let i = 0; i < count; i++) {
      stars.push({
        x: rng() * ARENA_W,
        y: rng() * ARENA_H,
        r: [0.7, 1.1, 1.7][layer] * (0.7 + rng() * 0.6),
        phase: rng() * Math.PI * 2,
        rate: 0.4 + rng() * 1.1,
      });
    }
    layers.push({ depth: [6, 14, 26][layer], stars });
  }
  const nebulae = [];
  for (let i = 0; i < 4; i++) {
    nebulae.push({
      x: rng() * ARENA_W,
      y: rng() * ARENA_H,
      r: 90 + rng() * 130,
      color: ['rgba(90, 60, 160, 0.10)', 'rgba(40, 90, 140, 0.10)', 'rgba(150, 60, 90, 0.08)', 'rgba(50, 110, 90, 0.08)'][i],
    });
  }
  return { layers, nebulae };
}

export function createState(seed) {
  const rng = createRandom(seed >>> 0);
  return {
    phase: 'title', // 'title' | 'playing' | 'paused' | 'over'
    clock: 0,
    runTime: 0,
    seed: seed >>> 0,
    rng,
    score: 0,
    wave: 0,
    lights: LIGHTS.start,
    combo: 0,
    comboLeft: 0,
    bestCombo: 0,
    kills: 0,
    shots: 0,
    hits: 0,
    globsPopped: 0,
    // Wave bookkeeping.
    waveRunning: false,
    spawned: 0,
    toSpawn: 0,
    spawnGap: 1,
    spawnIn: 0,
    speedMul: 1,
    mix: null,
    bossWave: false,
    bossSpawned: false,
    banner: '',
    bannerLeft: 0,
    betweenWaves: false,
    betweenIn: 0,
    // Power-ups.
    shieldLeft: 0,
    rapidLeft: 0,
    spreadLeft: 0,
    magnetLeft: 0,
    // Feel: shake, damage flash, hit-stop freeze.
    shakeLeft: 0,
    shakeMag: 0,
    damageFlash: 0,
    hitStop: 0,
    // What killed the lighthouse, for the game-over screen.
    deathBy: '',
    best: 0,
    newBest: false,
    keeper: {
      x: LIGHTHOUSE_X,
      y: LIGHTHOUSE_Y + 110,
      aim: -Math.PI / 2,
      cooldown: 0,
      trail: [],
    },
    foes: [],
    shotsFired: [],
    foeShots: [],
    sparks: [],
    debris: [],
    floats: [],
    drops: [],
    sky: makeSky(rng),
    finalScore: 0,
    finalWave: 0,
    finalTime: 0,
  };
}

// Reset `s` in place to a brand-new run and open wave 1. Keeps the seed and
// the saved best score: a fresh run is the same dice, a new score.
export function resetRun(s) {
  const seed = s.seed;
  const best = s.best;
  const fresh = createState(seed);
  fresh.best = best;
  for (const key of Object.keys(fresh)) s[key] = fresh[key];
  s.phase = 'playing';
}

export function finishRun(s, deathBy) {
  s.phase = 'over';
  s.deathBy = deathBy || 'the dark';
  s.finalScore = s.score;
  s.finalWave = s.wave;
  s.finalTime = s.runTime;
  s.newBest = s.score > s.best && s.score > 0;
  if (s.newBest) s.best = s.score;
  s.foes = [];
  s.shotsFired = [];
  s.foeShots = [];
  s.drops = [];
}

// Onboarding prompts for the first 20 seconds of wave 1: one skill at a
// time, in the order a new player needs them.
export function onboardPrompt(s) {
  if (s.phase !== 'playing' || s.wave !== 1 || s.clock >= 20) return null;
  if (s.clock < 5) return { key: 'MOVE', text: 'WASD or ARROW KEYS', sub: 'stay between the wisps and the light' };
  if (s.clock < 10) return { key: 'AIM', text: 'MOUSE TO AIM', sub: 'your lantern fires where you point' };
  if (s.clock < 15) return { key: 'SHOOT', text: 'HOLD CLICK TO SHOOT', sub: 'or hold SPACE with keyboard only' };
  return { key: 'DEFEND', text: 'DEFEND THE LIGHTHOUSE', sub: 'a wisp that touches it costs a LIGHT' };
}
