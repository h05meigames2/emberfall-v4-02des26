// EMBERFALL v4 — tuning table.
// Every number that balances the game lives here and nowhere else, so a
// difficulty tweak is one edit in one place. v4 adds the DASHER and the
// SPITTER, spread-shot and magnet power-ups, and a busier boss.

export const ARENA_W = 960;
export const ARENA_H = 600;
export const LIGHTHOUSE_X = 480;
export const LIGHTHOUSE_Y = 300;
export const LIGHTHOUSE_R = 42;

export const STEP = 1 / 60;

export const KEEPER = {
  radius: 14,
  speed: 285,
  shotGap: 0.16,
  rapidGap: 0.07,
  shotSpeed: 580,
  shotRadius: 4,
  shotLife: 0.85,
  spreadAngle: 0.15,
};

export const LIGHTS = {
  start: 3,
  max: 5,
  shieldSeconds: 8,
  rapidSeconds: 6,
  spreadSeconds: 9,
  magnetSeconds: 10,
};

// One entry per enemy kind. `label` is the display name the game-over
// screen uses to explain what killed the lighthouse.
export const ENEMY_TYPES = {
  ember:    { radius: 10, hp: 1, speed: 116, score: 100, color: '#ffb347', core: '#fff3c4', label: 'an EMBER' },
  dart:     { radius: 9,  hp: 1, speed: 212, score: 120, color: '#7dffd4', core: '#eafff6', label: 'a DART' },
  dasher:   { radius: 11, hp: 2, speed: 96,  score: 180, color: '#ff9d2e', core: '#ffe9c4', label: 'a DASHER' },
  wisp:     { radius: 15, hp: 2, speed: 86,  score: 150, color: '#ff5e3a', core: '#ffd9c4', label: 'a WISP' },
  splitter: { radius: 18, hp: 3, speed: 68,  score: 250, color: '#8fd0ff', core: '#eaf6ff', label: 'a SPLITTER' },
  spitter:  { radius: 14, hp: 2, speed: 74,  score: 200, color: '#a4ff5e', core: '#f0ffd9', label: 'a SPITTER' },
  brute:    { radius: 24, hp: 5, speed: 50,  score: 400, color: '#c86bff', core: '#f2e6ff', label: 'a BRUTE' },
  pyre:     { radius: 46, hp: 46, speed: 30, score: 2000, color: '#ff2e63', core: '#ffe9a8', label: 'the PYRE LORD' },
};

// Dasher behaviour: drift in, wind up on a telegraphed line, then lunge.
export const DASHER = {
  windupSeconds: 0.55,
  dashSeconds: 0.42,
  dashSpeed: 430,
  recoverSeconds: 0.9,
  triggerRange: 330,
};

// Spitter behaviour: hold a ring around the tower and lob globs at it.
export const SPITTER = {
  holdRange: 265,
  spitGap: 2.7,
  globSpeed: 150,
  globRadius: 7,
};

// The Pyre Lord's telegraphed attacks, one every few seconds.
export const BOSS = {
  attackGap: 6.5,
  telegraphSeconds: 1.25,
  volleyCount: 9,
  volleySpeed: 210,
  summonCount: 6,
  minionGap: 4.5,
};

export const PICKUP_TYPES = {
  shield: { radius: 13, color: '#4dd8ff', text: 'S', word: 'SHIELD' },
  rapid:  { radius: 13, color: '#ffe14d', text: 'R', word: 'RAPID FIRE' },
  spread: { radius: 13, color: '#ff9d2e', text: 'W', word: 'SPREAD SHOT' },
  magnet: { radius: 13, color: '#c86bff', text: 'M', word: 'MAGNET' },
  heart:  { radius: 13, color: '#ff5e7a', text: '+', word: '+1 LIGHT' },
};

export const SCORING = {
  comboWindow: 2.5,
  comboCap: 8,
  clearBonus: 250,
  closeCallRadius: 170,
  closeCallBonus: 50,
  globKill: 25,
};

// Wave n: gentle early ramp, then a steady climb. Every 5th wave is a BOSS
// wave: the PYRE LORD leads the swarm and attacks on a telegraph.
export function wavePlan(n) {
  const boss = n % 5 === 0;
  const total = boss ? 6 + n : 5 + n * 2;
  const gap = Math.max(0.5, 1.5 - n * 0.08);
  const speedMul = Math.min(1.6, 0.85 + (n - 1) * 0.05);
  // Mix weights shift as waves go on: darts wave 2, dashers wave 2,
  // splitters wave 3, spitters wave 4, brutes wave 4.
  const mix = { ember: 0.44, dart: 0, dasher: 0, wisp: 0.36, splitter: 0, spitter: 0, brute: 0 };
  if (n >= 2) { mix.dart = 0.12; mix.dasher = 0.10; mix.ember = 0.30; mix.wisp = 0.28; }
  if (n >= 3) { mix.splitter = 0.10; mix.wisp = 0.22; }
  if (n >= 4) {
    mix.spitter = 0.08;
    mix.brute = Math.min(0.20, 0.04 + n * 0.015);
    mix.ember -= 0.04;
  }
  return { total, gap, speedMul, mix, boss };
}

export const PALETTE = {
  bg: '#05060f',
  deep: '#0a1030',
  star: '#cdd8ff',
  score: '#ffe9a8',
  dim: '#8fa3cc',
  danger: '#ff3b30',
  ok: '#7dff9e',
};

export const BEST_KEY = 'emberfall.best.v4';
