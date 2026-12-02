// EMBERFALL v4 — combat rules.
// One job: advance the game one fixed step. Keeper movement and fire,
// every enemy's AI, bullets, boss attacks, collisions, drops, combos,
// waves and the game-over call. It only touches the state fields that
// state.js defines, and every roll draws from the state's seeded rng,
// so a seeded run replays identically.

import {
  ARENA_W, ARENA_H, LIGHTHOUSE_X, LIGHTHOUSE_Y, LIGHTHOUSE_R,
  KEEPER, LIGHTS, DASHER, SPITTER, BOSS, PICKUP_TYPES, SCORING,
} from './config.js';
import { finishRun } from './state.js';
import { beginWave, spawnFoe, spawnBoss, makeFoe, splitFoe, maybeDrop } from './spawn.js';
import {
  playShoot, playSpreadShoot, playHit, playKill, playComboUp, playPickup,
  playHurt, playAlarm, playBossAttack, playDash, playSpit, playGlobPop,
  playWaveClear, playGameOver,
} from './sound.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

const FOE_COLOR = {
  ember: '#ff9a3c',
  dart: '#ffd166',
  dasher: '#ff5d73',
  wisp: '#bfe3ff',
  splitter: '#c792ff',
  spitter: '#7cfc9a',
  brute: '#ff8c42',
  pyre: '#ff2d55',
};

function burst(s, x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = s.rng() * Math.PI * 2;
    const v = speed * (0.3 + s.rng() * 0.7);
    s.sparks.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life: 0.35 + s.rng() * 0.3,
      max: 0.65,
      color,
      size: 1.5 + s.rng() * 2.5,
    });
  }
}

function debrisBurst(s, x, y, kind) {
  const color = FOE_COLOR[kind] || '#ff9a3c';
  for (let i = 0; i < 5; i++) {
    const a = s.rng() * Math.PI * 2;
    const v = 60 + s.rng() * 140;
    s.debris.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 60,
      rot: s.rng() * Math.PI * 2,
      vr: (s.rng() - 0.5) * 12,
      life: 0.6 + s.rng() * 0.5,
      max: 1.1,
      color,
      size: 3 + s.rng() * 4,
    });
  }
}

function addFloat(s, x, y, text, color) {
  s.floats.push({ x, y, text, life: 0.9, max: 0.9, color: color || '#ffd166' });
}

function killFoe(s, idx) {
  const f = s.foes[idx];
  s.foes.splice(idx, 1);
  const bonus = Math.min(s.combo, 12) * SCORING.comboStep;
  const gain = f.score + bonus;
  s.score += gain;
  s.kills += 1;
  s.combo += 1;
  s.comboLeft = SCORING.comboWindow;
  if (s.combo > s.bestCombo) {
    s.bestCombo = s.combo;
    if (s.combo >= 5 && s.combo % 5 === 0) playComboUp(s.combo);
  }
  addFloat(s, f.x, f.y, '+' + gain, '#ffd166');
  burst(s, f.x, f.y, FOE_COLOR[f.kind] || '#ff9a3c', 14, 200);
  debrisBurst(s, f.x, f.y, f.kind);
  s.shakeLeft = Math.max(s.shakeLeft, 0.12);
  s.shakeMag = 4;
  if (f.kind === 'splitter') splitFoe(s, f);
  if (f.kind === 'pyre') {
    s.score += SCORING.bossBonus;
    addFloat(s, f.x, f.y - 34, 'BOSS +' + SCORING.bossBonus, '#ff5d73');
    s.shakeLeft = 0.4;
    s.shakeMag = 9;
    s.hitStop = 0.12;
  }
  maybeDrop(s, f.x, f.y, f.kind);
  playKill(f.kind, s.combo);
}

function collectDrop(s, d) {
  const def = PICKUP_TYPES[d.kind];
  if (d.kind === 'heart') {
    s.lights = Math.min(LIGHTS.max, s.lights + 1);
    addFloat(s, d.x, d.y - 10, '+1 LIGHT', def.color);
  } else if (d.kind === 'shield') {
    s.shieldLeft = def.duration;
    addFloat(s, d.x, d.y - 10, 'SHIELD', def.color);
  } else if (d.kind === 'rapid') {
    s.rapidLeft = def.duration;
    addFloat(s, d.x, d.y - 10, 'RAPID FIRE', def.color);
  } else if (d.kind === 'spread') {
    s.spreadLeft = def.duration;
    addFloat(s, d.x, d.y - 10, 'SPREAD SHOT', def.color);
  } else if (d.kind === 'magnet') {
    s.magnetLeft = def.duration;
    addFloat(s, d.x, d.y - 10, 'MAGNET', def.color);
  }
  playPickup(d.kind);
}

function updateKeeper(s, input, dt) {
  const k = s.keeper;
  const mx = input.moveX || 0;
  const my = input.moveY || 0;
  k.x = clamp(k.x + mx * KEEPER.speed * dt, KEEPER.radius, ARENA_W - KEEPER.radius);
  k.y = clamp(k.y + my * KEEPER.speed * dt, KEEPER.radius, ARENA_H - KEEPER.radius);
  if (input.aimAngle) k.aim = input.aimAngle(k);
  k.trail.unshift({ x: k.x, y: k.y, life: 0.22 });
  if (k.trail.length > 16) k.trail.pop();
  for (const t of k.trail) t.life -= dt;
  k.trail = k.trail.filter((t) => t.life > 0);

  k.cooldown -= dt;
  if (input.firing && k.cooldown <= 0) {
    const gap = KEEPER.fireGap * (s.rapidLeft > 0 ? 0.55 : 1);
    k.cooldown = gap;
    const spread = s.spreadLeft > 0;
    const angles = spread ? [-0.17, 0, 0.17] : [0];
    for (const off of angles) {
      const a = k.aim + off;
      s.shotsFired.push({
        x: k.x + Math.cos(a) * 18,
        y: k.y + Math.sin(a) * 18,
        vx: Math.cos(a) * KEEPER.shotSpeed,
        vy: Math.sin(a) * KEEPER.shotSpeed,
        r: KEEPER.shotRadius,
        dmg: KEEPER.shotDamage,
        life: 1.1,
      });
    }
    s.shots += angles.length;
    if (spread) playSpreadShoot();
    else playShoot();
  }
}

function updateShots(s, dt) {
  for (let i = s.shotsFired.length - 1; i >= 0; i--) {
    const b = s.shotsFired[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.x < -20 || b.x > ARENA_W + 20 || b.y < -20 || b.y > ARENA_H + 20) {
      s.shotsFired.splice(i, 1);
      continue;
    }
    let consumed = false;
    // Globs can be shot out of the sky; fireballs cannot.
    for (let j = s.foeShots.length - 1; j >= 0; j--) {
      const g = s.foeShots[j];
      if (g.kind !== 'glob') continue;
      const dx = g.x - b.x;
      const dy = g.y - b.y;
      const rr = g.r + b.r;
      if (dx * dx + dy * dy < rr * rr) {
        s.foeShots.splice(j, 1);
        s.shotsFired.splice(i, 1);
        consumed = true;
        s.globsPopped += 1;
        s.score += SCORING.globPop;
        addFloat(s, g.x, g.y, '+' + SCORING.globPop, '#7cfc9a');
        burst(s, g.x, g.y, '#7cfc9a', 8, 120);
        playGlobPop();
        break;
      }
    }
    if (consumed) continue;
    for (let j = s.foes.length - 1; j >= 0; j--) {
      const f = s.foes[j];
      const dx = f.x - b.x;
      const dy = f.y - b.y;
      const rr = f.radius + b.r;
      if (dx * dx + dy * dy < rr * rr) {
        s.shotsFired.splice(i, 1);
        s.hits += 1;
        f.hp -= b.dmg;
        f.flash = 0.09;
        burst(s, b.x, b.y, '#ffd166', 4, 90);
        playHit();
        if (f.hp <= 0) killFoe(s, j);
        break;
      }
    }
  }
}

function updateDasher(s, f, dt, dL, ux, uy) {
  f.modeIn -= dt;
  if (f.mode === 'chase') {
    f.x += ux * DASHER.chase * dt;
    f.y += uy * DASHER.chase * dt;
    if (dL < DASHER.trigger) {
      f.mode = 'windup';
      f.modeIn = DASHER.windup;
      f.dashX = LIGHTHOUSE_X;
      f.dashY = LIGHTHOUSE_Y;
    }
  } else if (f.mode === 'windup') {
    if (f.modeIn <= 0) {
      f.mode = 'dash';
      f.modeIn = DASHER.dashTime;
      const dx = f.dashX - f.x;
      const dy = f.dashY - f.y;
      const d = Math.hypot(dx, dy) || 1;
      f.dashX = dx / d;
      f.dashY = dy / d;
      playDash();
    }
  } else if (f.mode === 'dash') {
    f.x += f.dashX * DASHER.dashSpeed * dt;
    f.y += f.dashY * DASHER.dashSpeed * dt;
    if (f.modeIn <= 0) {
      f.mode = 'recover';
      f.modeIn = DASHER.recover;
    }
  } else {
    // recover: slow drift back toward the lighthouse.
    f.x += ux * f.speed * 0.4 * dt;
    f.y += uy * f.speed * 0.4 * dt;
    if (f.modeIn <= 0) f.mode = 'chase';
  }
}

function updateSpitter(s, f, dt, dL, ux, uy) {
  const hold = SPITTER.hold;
  let mx = 0;
  let my = 0;
  if (dL > hold + 50) {
    mx = ux;
    my = uy;
  } else if (dL < hold - 50) {
    mx = -ux;
    my = -uy;
  } else {
    // Strafe sideways at holding range.
    const sw = Math.sin(s.clock * 1.1 + f.wobble);
    mx = -uy * sw * 0.6;
    my = ux * sw * 0.6;
  }
  f.x += mx * f.speed * dt;
  f.y += my * f.speed * dt;
  f.spitIn -= dt;
  if (f.spitIn <= 0 && dL < 420) {
    f.spitIn = SPITTER.spitMin + s.rng() * (SPITTER.spitMax - SPITTER.spitMin);
    const gx = LIGHTHOUSE_X - f.x;
    const gy = LIGHTHOUSE_Y - f.y;
    const gd = Math.hypot(gx, gy) || 1;
    s.foeShots.push({
      kind: 'glob',
      x: f.x,
      y: f.y,
      vx: (gx / gd) * SPITTER.globSpeed,
      vy: (gy / gd) * SPITTER.globSpeed,
      r: SPITTER.globRadius,
      life: 8,
    });
    playSpit();
  }
}

function fireVolley(s, f) {
  const base = Math.atan2(LIGHTHOUSE_Y - f.y, LIGHTHOUSE_X - f.x);
  for (let i = 0; i < BOSS.volleyShots; i++) {
    const a = base + (i - (BOSS.volleyShots - 1) / 2) * 0.22;
    s.foeShots.push({
      kind: 'fireball',
      x: f.x,
      y: f.y,
      vx: Math.cos(a) * BOSS.volleySpeed,
      vy: Math.sin(a) * BOSS.volleySpeed,
      r: 9,
      life: 6,
    });
  }
}

function summonRing(s, f) {
  for (let i = 0; i < BOSS.summonCount; i++) {
    const a = (i / BOSS.summonCount) * Math.PI * 2;
    const m = makeFoe(s, 'ember', f.x + Math.cos(a) * 56, f.y + Math.sin(a) * 56);
    s.foes.push(m);
  }
  burst(s, f.x, f.y, '#ff5d73', 20, 240);
}

function updateBoss(s, f, dt, dL, ux, uy) {
  // Park at hover distance from the lighthouse, drifting slowly.
  const tx = LIGHTHOUSE_X - ux * BOSS.hoverDist;
  const ty = LIGHTHOUSE_Y - uy * BOSS.hoverDist;
  const dx = tx - f.x;
  const dy = ty - f.y;
  const d = Math.hypot(dx, dy) || 1;
  const sp = Math.min(f.speed, d * 2);
  f.x += (dx / d) * sp * dt;
  f.y += (dy / d) * sp * dt;
  // Lone ember reinforcements on a slow timer.
  f.minionIn -= dt;
  if (f.minionIn <= 0) {
    f.minionIn = BOSS.minionGap;
    const m = makeFoe(s, 'ember', f.x + 40, f.y);
    m.speed *= 1.1;
    s.foes.push(m);
  }
  if (f.telegraph) {
    f.telegraph.left -= dt;
    if (f.telegraph.left <= 0) {
      const kind = f.telegraph.kind;
      f.telegraph = null;
      if (kind === 'volley') fireVolley(s, f);
      else summonRing(s, f);
      playBossAttack();
      f.attackIn = BOSS.attackGap * (0.85 + s.rng() * 0.3);
    }
  } else {
    f.attackIn -= dt;
    if (f.attackIn <= 0) {
      // Alternate attacks so both are always seen: a volley, then a
      // summon, then a volley again. Players can read the pattern.
      const kind = f.lastAttack === 'volley' ? 'summon' : 'volley';
      f.lastAttack = kind;
      f.telegraph = { kind, left: BOSS.telegraph };
      playAlarm();
    }
  }
}

function updateFoes(s, dt) {
  for (let i = s.foes.length - 1; i >= 0; i--) {
    const f = s.foes[i];
    if (f.flash > 0) f.flash -= dt;
    const dxL = LIGHTHOUSE_X - f.x;
    const dyL = LIGHTHOUSE_Y - f.y;
    const dL = Math.hypot(dxL, dyL) || 1;
    const ux = dxL / dL;
    const uy = dyL / dL;

    if (f.kind === 'dasher') updateDasher(s, f, dt, dL, ux, uy);
    else if (f.kind === 'spitter') updateSpitter(s, f, dt, dL, ux, uy);
    else if (f.kind === 'pyre') updateBoss(s, f, dt, dL, ux, uy);
    else {
      // Straight chasers with a sine wobble across their path.
      const wob = Math.sin(s.clock * 1.8 + f.wobble);
      const vx = ux * f.speed + -uy * wob * f.wobbleAmp * 0.6;
      const vy = uy * f.speed + ux * wob * f.wobbleAmp * 0.6;
      f.x += vx * dt;
      f.y += vy * dt;
    }

    // Foe reaches the lighthouse: it burns out on the wall.
    const hx = f.x - LIGHTHOUSE_X;
    const hy = f.y - LIGHTHOUSE_Y;
    const rrL = LIGHTHOUSE_R + f.radius - 4;
    if (hx * hx + hy * hy < rrL * rrL) {
      s.foes.splice(i, 1);
      burst(s, f.x, f.y, FOE_COLOR[f.kind] || '#ff9a3c', 16, 220);
      debrisBurst(s, f.x, f.y, f.kind);
      if (s.shieldLeft > 0) {
        addFloat(s, f.x, f.y - 14, 'BLOCKED', '#6ec6ff');
        playHit();
      } else {
        s.lights -= 1;
        s.deathBy = f.kind;
        s.damageFlash = 0.6;
        s.shakeLeft = 0.4;
        s.shakeMag = 8;
        s.combo = 0;
        s.comboLeft = 0;
        playHurt();
      }
      continue;
    }

    // Foe touches the keeper: the keeper body-blocks it, breaking combo.
    const kx = f.x - s.keeper.x;
    const ky = f.y - s.keeper.y;
    const rrK = KEEPER.radius + f.radius;
    if (kx * kx + ky * ky < rrK * rrK) {
      if (f.kind === 'pyre') {
        // The boss shoves the keeper away instead of dying.
        const d = Math.hypot(kx, ky) || 1;
        s.keeper.x = clamp(s.keeper.x - (kx / d) * 46, KEEPER.radius, ARENA_W - KEEPER.radius);
        s.keeper.y = clamp(s.keeper.y - (ky / d) * 46, KEEPER.radius, ARENA_H - KEEPER.radius);
        s.combo = 0;
        s.comboLeft = 0;
        s.shakeLeft = 0.2;
        s.shakeMag = 6;
        playHurt();
      } else {
        s.foes.splice(i, 1);
        burst(s, f.x, f.y, FOE_COLOR[f.kind] || '#ff9a3c', 10, 160);
        s.combo = 0;
        s.comboLeft = 0;
        playHit();
      }
      continue;
    }
  }
}

function updateFoeShots(s, dt) {
  for (let i = s.foeShots.length - 1; i >= 0; i--) {
    const g = s.foeShots[i];
    g.x += g.vx * dt;
    g.y += g.vy * dt;
    g.life -= dt;
    let dead = g.life <= 0 || g.x < -30 || g.x > ARENA_W + 30 || g.y < -30 || g.y > ARENA_H + 30;
    if (!dead) {
      const dxL = g.x - LIGHTHOUSE_X;
      const dyL = g.y - LIGHTHOUSE_Y;
      const rrL = LIGHTHOUSE_R + g.r;
      if (dxL * dxL + dyL * dyL < rrL * rrL) {
        dead = true;
        if (s.shieldLeft > 0) {
          burst(s, g.x, g.y, '#6ec6ff', 8, 120);
          playHit();
        } else {
          s.lights -= 1;
          s.deathBy = g.kind === 'glob' ? 'spitter glob' : 'pyre volley';
          s.damageFlash = 0.6;
          s.shakeLeft = 0.35;
          s.shakeMag = 8;
          burst(s, g.x, g.y, '#ff4d5e', 12, 180);
          playHurt();
        }
      }
    }
    if (!dead) {
      const dxK = g.x - s.keeper.x;
      const dyK = g.y - s.keeper.y;
      const rrK = KEEPER.radius + g.r;
      if (dxK * dxK + dyK * dyK < rrK * rrK) {
        dead = true;
        s.combo = 0;
        s.comboLeft = 0;
        s.shakeLeft = Math.max(s.shakeLeft, 0.15);
        s.shakeMag = 5;
        burst(s, g.x, g.y, '#ffd166', 8, 120);
        playHit();
      }
    }
    if (dead) s.foeShots.splice(i, 1);
  }
}

function updateDrops(s, dt) {
  for (let i = s.drops.length - 1; i >= 0; i--) {
    const d = s.drops[i];
    if (s.clock - d.born > 30) {
      s.drops.splice(i, 1);
      continue;
    }
    const dx = s.keeper.x - d.x;
    const dy = s.keeper.y - d.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (s.magnetLeft > 0 && dist < 240 && dist > 1) {
      d.x += (dx / dist) * 330 * dt;
      d.y += (dy / dist) * 330 * dt;
    }
    // Collected only when the keeper is actually close: KEEPER.radius
    // is the whole point — a drop is never vacuumed from across the map.
    if (dist < KEEPER.radius + 16) {
      collectDrop(s, d);
      s.drops.splice(i, 1);
    }
  }
}

function updateParticles(s, dt) {
  for (let i = s.sparks.length - 1; i >= 0; i--) {
    const p = s.sparks[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    p.life -= dt;
    if (p.life <= 0) s.sparks.splice(i, 1);
  }
  for (let i = s.debris.length - 1; i >= 0; i--) {
    const p = s.debris[i];
    p.vy += 420 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    p.life -= dt;
    if (p.life <= 0 || p.y > ARENA_H + 20) s.debris.splice(i, 1);
  }
  for (let i = s.floats.length - 1; i >= 0; i--) {
    const p = s.floats[i];
    p.y -= 26 * dt;
    p.life -= dt;
    if (p.life <= 0) s.floats.splice(i, 1);
  }
}

export function tickGame(s, input, dt) {
  if (s.phase !== 'playing') return;
  if (s.hitStop > 0) {
    s.hitStop -= dt;
    return;
  }
  s.clock += dt;
  s.runTime += dt;

  if (s.bannerLeft > 0) s.bannerLeft -= dt;
  if (s.comboLeft > 0) {
    s.comboLeft -= dt;
    if (s.comboLeft <= 0) s.combo = 0;
  }
  for (const k of ['shieldLeft', 'rapidLeft', 'spreadLeft', 'magnetLeft']) {
    if (s[k] > 0) s[k] -= dt;
  }
  if (s.shakeLeft > 0) s.shakeLeft -= dt;
  if (s.damageFlash > 0) s.damageFlash -= dt;

  // Wave flow: open the next wave, or count down between waves.
  if (!s.waveRunning && !s.betweenWaves) beginWave(s, s.wave + 1);
  if (s.betweenWaves) {
    s.betweenIn -= dt;
    if (s.betweenIn <= 0) {
      s.betweenWaves = false;
      beginWave(s, s.wave + 1);
    }
  }
  if (s.waveRunning) {
    if (s.bossWave && !s.bossSpawned) spawnBoss(s);
    if (s.spawned < s.toSpawn) {
      s.spawnIn -= dt;
      if (s.spawnIn <= 0) {
        spawnFoe(s);
        s.spawned += 1;
        s.spawnIn = s.spawnGap * (0.75 + s.rng() * 0.5);
      }
    }
  }

  updateKeeper(s, input, dt);
  updateShots(s, dt);
  updateFoes(s, dt);
  updateFoeShots(s, dt);
  updateDrops(s, dt);
  updateParticles(s, dt);

  // Wave cleared: every foe spawned, none left standing.
  if (s.waveRunning && s.spawned >= s.toSpawn && s.foes.length === 0) {
    const bonus = SCORING.waveClear + s.wave * 10;
    s.score += bonus;
    s.banner = 'WAVE ' + s.wave + ' CLEAR  +' + bonus;
    s.bannerLeft = 2.4;
    s.waveRunning = false;
    s.betweenWaves = true;
    s.betweenIn = 2.6;
    playWaveClear();
  }

  if (s.lights <= 0 && s.phase === 'playing') {
    finishRun(s, s.deathBy || 'the dark');
    playGameOver();
  }
}
