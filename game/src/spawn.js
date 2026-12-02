// EMBERFALL v4 — waves and spawning.
// One job: decide what appears, when, and where. Nothing here moves or
// damages anything; it only creates enemies and pickups. Every roll draws
// from the state's seeded rng, so a seeded run replays identically.

import {
  ARENA_W, ARENA_H, LIGHTHOUSE_X, LIGHTHOUSE_Y, ENEMY_TYPES, wavePlan,
} from './config.js';
import { pickWeighted, range } from './rng.js';
import { playHorn, playBossHorn } from './sound.js';

const MIX_ORDER = ['ember', 'dart', 'dasher', 'wisp', 'splitter', 'spitter', 'brute'];

function rollKind(rng, mix) {
  const entries = MIX_ORDER.map((kind) => [kind, mix[kind] || 0]);
  return pickWeighted(rng, entries);
}

function edgePoint(rng) {
  const side = Math.floor(rng() * 4);
  const m = 34;
  if (side === 0) return { x: rng() * ARENA_W, y: -m };
  if (side === 1) return { x: ARENA_W + m, y: rng() * ARENA_H };
  if (side === 2) return { x: rng() * ARENA_W, y: ARENA_H + m };
  return { x: -m, y: rng() * ARENA_H };
}

export function makeFoe(s, kind, x, y) {
  const def = ENEMY_TYPES[kind];
  const rng = s.rng;
  const foe = {
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: def.radius,
    hp: def.hp,
    maxHp: def.hp,
    speed: def.speed * s.speedMul * range(rng, 0.9, 1.1),
    score: def.score,
    wobble: rng() * Math.PI * 2,
    wobbleAmp: kind === 'dart' ? 46 : kind === 'dasher' ? 8 : 12 + rng() * 18,
    born: s.clock,
    flash: 0,
    // Dasher state machine: chase -> windup -> dash -> recover.
    mode: 'chase',
    modeIn: 0,
    dashX: 0,
    dashY: 0,
    // Spitter: counts down to its next glob.
    spitIn: range(rng, 1.2, 2.4),
    // Boss: counts down to its next telegraphed attack.
    attackIn: 4,
    telegraph: null, // { kind: 'volley' | 'summon', left }
    minionIn: 4,
  };
  return foe;
}

// Pick a spawn point at the arena edge that is never on top of the keeper:
// re-roll while the point is within 210px of the player.
export function spawnFoe(s) {
  const kind = rollKind(s.rng, s.mix);
  let p = edgePoint(s.rng);
  let tries = 0;
  while (tries < 6) {
    const dx = p.x - s.keeper.x;
    const dy = p.y - s.keeper.y;
    if (dx * dx + dy * dy > 210 * 210) break;
    p = edgePoint(s.rng);
    tries += 1;
  }
  const foe = makeFoe(s, kind, p.x, p.y);
  s.foes.push(foe);
  return foe;
}

export function spawnBoss(s) {
  const p = edgePoint(s.rng);
  const boss = makeFoe(s, 'pyre', p.x, p.y);
  s.foes.push(boss);
  s.bossSpawned = true;
  return boss;
}

// A splitter pops into two small embers where it died.
export function splitFoe(s, foe) {
  for (let i = 0; i < 2; i++) {
    const child = makeFoe(s, 'ember', foe.x + (i === 0 ? -16 : 16), foe.y);
    child.speed *= 1.15;
    s.foes.push(child);
  }
}

export function beginWave(s, n) {
  const plan = wavePlan(n);
  s.wave = n;
  s.waveRunning = true;
  s.spawned = 0;
  s.toSpawn = plan.total;
  s.spawnGap = plan.gap;
  s.spawnIn = 1.2; // grace second: wave 1 never ambushes the player.
  s.speedMul = plan.speedMul;
  s.mix = plan.mix;
  s.bossWave = plan.boss;
  s.bossSpawned = false;
  s.banner = plan.boss ? 'BOSS WAVE ' + n + ' — THE PYRE LORD' : 'WAVE ' + n;
  s.bannerLeft = 2.4;
  if (plan.boss) playBossHorn();
  else playHorn();
}

// Elites drop power-ups: the Pyre Lord always drops two (one is always a
// new SPREAD or MAGNET), a brute has a one-in-four chance of one. Ordinary
// foes rarely drop the old three: heart is rare, shield and rapid share
// the rest. The boss always drops a heart too, on top of the power-ups.
export function maybeDrop(s, x, y, kind) {
  const rng = s.rng;
  if (kind === 'pyre') {
    const first = rng() < 0.5 ? 'spread' : 'magnet';
    s.drops.push({ kind: first, x: x - 26, y, born: s.clock });
    const second = rng() < 0.5 ? 'rapid' : 'shield';
    s.drops.push({ kind: second, x: x + 26, y, born: s.clock });
    s.drops.push({ kind: 'heart', x, y: y + 30, born: s.clock });
    return;
  }
  if (kind === 'brute' && rng() < 0.25) {
    const elite = rng() < 0.5 ? 'spread' : 'magnet';
    s.drops.push({ kind: elite, x, y, born: s.clock });
    return;
  }
  const roll = rng();
  let drop = null;
  if (roll < 0.04) drop = 'heart';
  else if (roll < 0.09) drop = 'shield';
  else if (roll < 0.16) drop = 'rapid';
  if (drop) s.drops.push({ kind: drop, x, y, born: s.clock });
}
