// EMBERFALL v4 — tuning and constants.
// One job: hold every number the rest of the game reads, so balance lives
// in exactly one place. Nothing here runs; the other modules import these
// values and never hard-code their own copies.

export const ARENA_W = 960;
export const ARENA_H = 600;
export const LIGHTHOUSE_X = 480;
export const LIGHTHOUSE_Y = 300;
export const LIGHTHOUSE_R = 42;
export const STEP = 1 / 60;

// The keeper: how fast he walks, how big he is, how his lantern fires.
// `radius` is load-bearing: drops are only collected inside it, and foes
// only touch him inside it.
export const KEEPER = {
  speed: 255,
  radius: 13,
  fireGap: 0.16,
  shotSpeed: 560,
  shotDamage: 1,
  shotRadius: 4,
};

// The lighthouse's health: one LIGHT per hit it takes.
export const LIGHTS = { start: 3, max: 3 };

// Enemy table. Every kind: hit points, cruise speed, body radius, score.
// The boss ('pyre') lives here too because spawn.js builds it through
// the same makeFoe path as every other foe.
export const ENEMY_TYPES = {
  ember: { hp: 1, speed: 52, radius: 11, score: 10 },
  dart: { hp: 1, speed: 96, radius: 9, score: 15 },
  dasher: { hp: 2, speed: 46, radius: 12, score: 25 },
  wisp: { hp: 1, speed: 66, radius: 10, score: 20 },
  splitter: { hp: 3, speed: 44, radius: 15, score: 30 },
  spitter: { hp: 2, speed: 40, radius: 13, score: 30 },
  brute: { hp: 8, speed: 30, radius: 22, score: 60 },
  pyre: { hp: 46, speed: 26, radius: 34, score: 500 },
};

// Dasher behaviour: drift in, freeze and telegraph, then lunge.
export const DASHER = {
  trigger: 215, // start the windup this close to the lighthouse
  windup: 0.55, // seconds the red telegraph shows before the lunge
  dashSpeed: 540,
  dashTime: 0.32,
  recover: 0.9, // seconds of slow drift after a lunge
  chase: 46, // drift speed while closing in
};

// Spitter behaviour: hold a ring around the lighthouse and lob globs.
export const SPITTER = {
  hold: 250, // preferred distance from the lighthouse
  spitMin: 2.6,
  spitMax: 3.9, // seconds between globs, rolled per spit
  globSpeed: 155,
  globRadius: 8,
};

// The Pyre Lord: one per wave multiple of 5, 46 HP, telegraphed attacks.
export const BOSS = {
  hp: 46,
  attackGap: 5.5, // seconds between attacks, jittered ±15%
  telegraph: 1.15, // seconds of warning before an attack lands
  volleyShots: 9, // EMBER VOLLEY: fireballs in a fan
  volleySpeed: 215,
  summonCount: 6, // SUMMON RING: embers raised around the boss
  minionGap: 7, // seconds between lone ember reinforcements
  hoverDist: 190, // how far from the lighthouse the boss parks
};

// Pickups. `duration` is seconds the effect lasts; heart is instant.
export const PICKUP_TYPES = {
  shield: { duration: 12, label: 'SHIELD', color: '#6ec6ff' },
  rapid: { duration: 8, label: 'RAPID FIRE', color: '#ffe066' },
  spread: { duration: 9, label: 'SPREAD SHOT', color: '#ff9a3c' },
  magnet: { duration: 10, label: 'MAGNET', color: '#c792ff' },
  heart: { duration: 0, label: '+1 LIGHT', color: '#ff6b81' },
};

// Scoring: kill values live in ENEMY_TYPES; the rest lives here.
export const SCORING = {
  comboWindow: 3, // seconds a kill chain stays alive
  comboStep: 5, // extra points per combo level on a kill
  waveClear: 50,
  globPop: 5,
  bossBonus: 250,
};

// Wave n: how many foes, how fast they arrive, how fast they move, the
// mix of kinds, and whether the Pyre Lord shows up.
export function wavePlan(n) {
  const boss = n % 5 === 0;
  const total = Math.min(6 + n * 3, 48);
  const gap = Math.max(0.38, 1.05 - n * 0.05);
  const speedMul = Math.min(1 + (n - 1) * 0.045, 1.8);
  const raw = { ember: 1 };
  if (n >= 2) {
    raw.dart = 0.55;
    raw.wisp = 0.5;
  }
  if (n >= 3) raw.dasher = 0.45;
  if (n >= 4) {
    raw.splitter = 0.4;
    raw.spitter = 0.4;
  }
  if (n >= 5) raw.brute = 0.35;
  let sum = 0;
  for (const k of Object.keys(raw)) sum += raw[k];
  const mix = {};
  for (const k of Object.keys(raw)) mix[k] = raw[k] / sum;
  return { total, gap, speedMul, mix, boss };
}

// Night palette for the arena.
export const PALETTE = {
  skyTop: '#070a18',
  skyBottom: '#131a3a',
  star: '#cfe4ff',
  ember: '#ff9a3c',
  gold: '#ffd166',
  teal: '#5eead4',
  keeper: '#7df0d4',
  lighthouse: '#e8d9a0',
  danger: '#ff4d5e',
  wisp: '#bfe3ff',
  glob: '#7cfc9a',
  shield: '#6ec6ff',
};

export const BEST_KEY = 'emberfall.best.v4';
