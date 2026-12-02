// EMBERFALL v4 — rules tick.
// One job: advance one fixed step of play — keeper, shots, foes, boss
// attacks, pickups, scoring, waves — and nothing else. Drawing lives in
// draw.js, sound in sound.js, spawning decisions in spawn.js. v4 adds the
// dasher's telegraphed lunge, the spitter's globs, the Pyre Lord's
// telegraphed volley and summon, spread-shot and magnet power-ups, debris
// explosions and hit-stop on big kills.

import {
  ARENA_W, ARENA_H, LIGHTHOUSE_X, LIGHTHOUSE_Y, LIGHTHOUSE_R,
  KEEPER, LIGHTS, ENEMY_TYPES, PICKUP_TYPES, SCORING, DASHER, SPITTER, BOSS,
} from './config.js';
import { finishRun } from './state.js';
import { spawnFoe, spawnBoss, splitFoe, beginWave, maybeDrop, makeFoe } from './spawn.js';
import {
  playShoot, playSpreadShoot, playHit, playKill, playComboUp, playPickup,
  playHurt, playWaveClear, playDash, playSpit, playGlobPop, playAlarm, playBossAttack,
} from './sound.js';
import { range } from './rng.js';

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

// --- keeper ---------------------------------------------------------------

function moveKeeper(s, input, dt) {
  const k = s.keeper;
  k.x += input.moveX * KEEPER.speed * dt;
  k.y += input.moveY * KEEPER.speed * dt;
  if (k.x < KEEPER.radius) k.x = KEEPER.radius;
  if (k.x > ARENA_W - KEEPER.radius) k.x = ARENA_W - KEEPER.radius;
  if (k.y < KEEPER.radius) k.y = KEEPER.radius;
  if (k.y > ARENA_H - KEEPER.radius) k.y = ARENA_H - KEEPER.radius;
  k.aim = input.aimAngle(k);
  // Fading motion trail, newest first.
  k.trail.unshift({ x: k.x, y: k.y });
  if (k.trail.length > 12) k.trail.pop();
}

function fireIfHeld(s, input, dt) {
  const k = s.keeper;
  k.cooldown -= dt;
  if (!input.firing || k.cooldown > 0) return;
  const gap = s.rapidLeft > 0 ? KEEPER.rapidGap : KEEPER.shotGap;
  k.cooldown = gap;
  const spread = s.spreadLeft > 0;
  const angles = spread ? [-KEEPER.spreadAngle, 0, KEEPER.spreadAngle] : [0];
  for (const off of angles) {
    const a = k.aim + off;
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    s.shotsFired.push({
      x: k.x + nx * (KEEPER.radius + 6),
      y: k.y + ny * (KEEPER.radius + 6),
      vx: nx * KEEPER.shotSpeed,
      vy: ny * KEEPER.shotSpeed,
      life: KEEPER.shotLife,
      r: KEEPER.shotRadius,
    });
  }
  s.shots += 1;
  if (spread) playSpreadShoot();
  else playShoot();
}

// --- shots ----------------------------------------------------------------

function advanceShots(s, dt) {
  for (const shot of s.shotsFired) {
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    shot.life -= dt;
  }
  s.shotsFired = s.shotsFired.filter(
    (shot) => shot.life > 0 && shot.x > -30 && shot.x < ARENA_W + 30
      && shot.y > -30 && shot.y < ARENA_H + 30,
  );
}

// --- foes -----------------------------------------------------------------

function hatchMinion(s, boss) {
  if (s.foes.length >= 42) return;
  const ang = s.rng() * Math.PI * 2;
  const child = makeFoe(s, 'ember', boss.x + Math.cos(ang) * 56, boss.y + Math.sin(ang) * 56);
  child.speed *= 1.15;
  s.foes.push(child);
}

function fireBossVolley(s, boss) {
  const base = Math.atan2(LIGHTHOUSE_Y - boss.y, LIGHTHOUSE_X - boss.x);
  for (let i = 0; i < BOSS.volleyCount; i++) {
    const a = base + (i - (BOSS.volleyCount - 1) / 2) * 0.22;
    s.foeShots.push({
      kind: 'fireball',
      x: boss.x + Math.cos(a) * (boss.radius + 8),
      y: boss.y + Math.sin(a) * (boss.radius + 8),
      vx: Math.cos(a) * BOSS.volleySpeed,
      vy: Math.sin(a) * BOSS.volleySpeed,
      r: 9,
      life: 6,
    });
  }
}

function bossSummonRing(s, boss) {
  for (let i = 0; i < BOSS.summonCount; i++) {
    const a = (i / BOSS.summonCount) * Math.PI * 2;
    const child = makeFoe(s, 'ember', boss.x + Math.cos(a) * 70, boss.y + Math.sin(a) * 70);
    s.foes.push(child);
  }
}

function bossAttack(s, boss, dt) {
  if (boss.telegraph) {
    boss.telegraph.left -= dt;
    if (boss.telegraph.left <= 0) {
      if (boss.telegraph.kind === 'volley') fireBossVolley(s, boss);
      else bossSummonRing(s, boss);
      playBossAttack();
      boss.telegraph = null;
      boss.attackIn = BOSS.attackGap * range(s.rng, 0.9, 1.15);
    }
    return;
  }
  boss.attackIn -= dt;
  if (boss.attackIn <= 0) {
    const kind = s.rng() < 0.55 ? 'volley' : 'summon';
    boss.telegraph = { kind, left: BOSS.telegraphSeconds };
    playAlarm();
  }
  boss.minionIn -= dt;
  if (boss.minionIn <= 0) {
    boss.minionIn = BOSS.minionGap;
    hatchMinion(s, boss);
  }
}

function advanceDasher(s, foe, dt) {
  const dx = LIGHTHOUSE_X - foe.x;
  const dy = LIGHTHOUSE_Y - foe.y;
  const d = Math.hypot(dx, dy) || 1;
  if (foe.mode === 'chase') {
    foe.vx = (dx / d) * foe.speed;
    foe.vy = (dy / d) * foe.speed;
    if (d < DASHER.triggerRange) {
      foe.mode = 'windup';
      foe.modeIn = DASHER.windupSeconds;
      foe.dashX = dx / d;
      foe.dashY = dy / d;
    }
  } else if (foe.mode === 'windup') {
    // Frozen, trembling, drawing a bead on the tower — the telegraph.
    foe.vx = 0;
    foe.vy = 0;
    foe.modeIn -= dt;
    if (foe.modeIn <= 0) {
      foe.mode = 'dash';
      foe.modeIn = DASHER.dashSeconds;
      playDash();
    }
  } else if (foe.mode === 'dash') {
    foe.vx = foe.dashX * DASHER.dashSpeed;
    foe.vy = foe.dashY * DASHER.dashSpeed;
    foe.modeIn -= dt;
    if (foe.modeIn <= 0) {
      foe.mode = 'recover';
      foe.modeIn = DASHER.recoverSeconds;
    }
  } else {
    foe.vx = (dx / d) * foe.speed * 0.3;
    foe.vy = (dy / d) * foe.speed * 0.3;
    foe.modeIn -= dt;
    if (foe.modeIn <= 0) foe.mode = 'chase';
  }
  foe.x += foe.vx * dt;
  foe.y += foe.vy * dt;
}

function advanceSpitter(s, foe, dt) {
  const dx = LIGHTHOUSE_X - foe.x;
  const dy = LIGHTHOUSE_Y - foe.y;
  const d = Math.hypot(dx, dy) || 1;
  const nx = dx / d;
  const ny = dy / d;
  // Hold a ring around the tower, strafing sideways; lob a glob on a timer.
  let radial = 0;
  if (d > SPITTER.holdRange + 24) radial = 1;
  else if (d < SPITTER.holdRange - 40) radial = -0.7;
  const side = Math.sin(s.clock * 1.1 + foe.wobble) > 0 ? 1 : -1;
  foe.vx = nx * foe.speed * radial + -ny * foe.speed * 0.55 * side;
  foe.vy = ny * foe.speed * radial + nx * foe.speed * 0.55 * side;
  foe.x += foe.vx * dt;
  foe.y += foe.vy * dt;
  foe.spitIn -= dt;
  if (foe.spitIn <= 0) {
    foe.spitIn = SPITTER.spitGap * range(s.rng, 0.9, 1.1);
    s.foeShots.push({
      kind: 'glob',
      x: foe.x + nx * (foe.radius + 6),
      y: foe.y + ny * (foe.radius + 6),
      vx: nx * SPITTER.globSpeed,
      vy: ny * SPITTER.globSpeed,
      r: SPITTER.globRadius,
      life: 6,
    });
    playSpit();
  }
}

function advanceFoes(s, dt) {
  for (const foe of s.foes) {
    if (foe.kind === 'dasher') {
      advanceDasher(s, foe, dt);
    } else if (foe.kind === 'spitter') {
      advanceSpitter(s, foe, dt);
    } else {
      const dx = LIGHTHOUSE_X - foe.x;
      const dy = LIGHTHOUSE_Y - foe.y;
      const d = Math.hypot(dx, dy) || 1;
      // Sideways sway: darts zigzag hard, the rest drift gently.
      const sway = Math.sin(s.clock * 2.4 + foe.wobble) * foe.wobbleAmp;
      foe.vx = (dx / d) * foe.speed + (-dy / d) * sway;
      foe.vy = (dy / d) * foe.speed + (dx / d) * sway;
      foe.x += foe.vx * dt;
      foe.y += foe.vy * dt;
    }
    if (foe.flash > 0) foe.flash -= dt;
    if (foe.kind === 'pyre') bossAttack(s, foe, dt);
  }
}

function advanceFoeShots(s, dt) {
  for (const shot of s.foeShots) {
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    shot.life -= dt;
  }
  s.foeShots = s.foeShots.filter(
    (shot) => shot.life > 0 && shot.x > -40 && shot.x < ARENA_W + 40
      && shot.y > -40 && shot.y < ARENA_H + 40,
  );
}

// --- combat ---------------------------------------------------------------

function burstRing(s, x, y, radius, color) {
  s.sparks.push({ x, y, r: radius, max: radius * 3.4, left: 0.45, life: 0.45, color });
}

function burstDebris(s, x, y, radius, color) {
  const count = Math.min(18, 6 + Math.floor(radius / 3));
  for (let i = 0; i < count; i++) {
    const a = s.rng() * Math.PI * 2;
    const sp = range(s.rng, 60, 60 + radius * 9);
    s.debris.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 40,
      r: range(s.rng, 1.5, 3.5 + radius * 0.06),
      left: range(s.rng, 0.35, 0.7),
      life: 0.7,
      color,
    });
  }
}

function floatText(s, x, y, text, color, size) {
  s.floats.push({ x, y, text, left: 1.0, life: 1.0, color, size: size || 15 });
}

function awardKill(s, foe) {
  // Chain: a kill inside the window raises the multiplier, capped at x8.
  if (s.comboLeft > 0) s.combo = Math.min(s.combo + 1, SCORING.comboCap);
  else s.combo = 1;
  s.comboLeft = SCORING.comboWindow;
  if (s.combo > s.bestCombo) s.bestCombo = s.combo;

  let points = foe.score * s.combo;
  const nearTower = dist2(foe.x, foe.y, LIGHTHOUSE_X, LIGHTHOUSE_Y)
    < SCORING.closeCallRadius * SCORING.closeCallRadius;
  if (nearTower) points += SCORING.closeCallBonus;
  s.score += points;
  s.kills += 1;
  floatText(s, foe.x, foe.y - foe.radius - 6, '+' + points, '#ffe9a8');
  if (nearTower) floatText(s, foe.x, foe.y - foe.radius - 26, 'CLOSE CALL +50', '#7dff9e');
  if (s.combo === 3 || s.combo === 5 || s.combo === 8) {
    floatText(s, foe.x, foe.y - foe.radius - 46, 'COMBO x' + s.combo + '!', '#7dff9e', 18);
    playComboUp(s.combo);
  }
  burstRing(s, foe.x, foe.y, foe.radius, ENEMY_TYPES[foe.kind].color);
  burstDebris(s, foe.x, foe.y, foe.radius, ENEMY_TYPES[foe.kind].color);
  if (foe.kind === 'splitter') splitFoe(s, foe);
  maybeDrop(s, foe.x, foe.y, foe.kind);
  playKill(foe.kind, s.combo);
  // Hit-stop: the world freezes for a beat on the big kills.
  if (foe.kind === 'pyre') s.hitStop = Math.max(s.hitStop, 0.12);
  else if (foe.kind === 'brute') s.hitStop = Math.max(s.hitStop, 0.07);
  else if (foe.kind === 'splitter') s.hitStop = Math.max(s.hitStop, 0.045);
  if (s.shakeLeft < 0.12) {
    s.shakeLeft = 0.12;
    s.shakeMag = 8;
  }
}

function resolveShotHits(s) {
  for (const shot of s.shotsFired) {
    if (shot.life <= 0) continue;
    let spent = false;
    for (const foe of s.foes) {
      if (foe.hp <= 0) continue;
      const rr = foe.radius + shot.r;
      if (dist2(shot.x, shot.y, foe.x, foe.y) < rr * rr) {
        shot.life = 0;
        foe.hp -= 1;
        foe.flash = 0.12;
        s.hits += 1;
        burstRing(s, shot.x, shot.y, 5, '#fff3c4');
        playHit();
        if (foe.hp <= 0) awardKill(s, foe);
        spent = true;
        break;
      }
    }
    if (spent) continue;
    // Keeper shots can pop globs and fireballs mid-air.
    for (const glob of s.foeShots) {
      const rr = glob.r + shot.r;
      if (dist2(shot.x, shot.y, glob.x, glob.y) < rr * rr) {
        shot.life = 0;
        glob.life = 0;
        s.globsPopped += 1;
        s.score += SCORING.globKill;
        floatText(s, glob.x, glob.y - 10, '+' + SCORING.globKill, '#a4ff5e', 12);
        burstRing(s, glob.x, glob.y, glob.r, '#a4ff5e');
        playGlobPop();
        break;
      }
    }
  }
  s.shotsFired = s.shotsFired.filter((shot) => shot.life > 0);
  s.foes = s.foes.filter((foe) => foe.hp > 0);
  s.foeShots = s.foeShots.filter((shot) => shot.life > 0);
}

// A foe that touches the tower while the shield holds burns up harmlessly;
// otherwise the tower loses a light.
function towerStrike(s, x, y, label) {
  if (s.shieldLeft > 0) {
    burstRing(s, x, y, 14, '#4dd8ff');
    floatText(s, x, y - 24, 'BLOCKED', '#4dd8ff');
    playHit();
    return false;
  }
  s.lights -= 1;
  s.damageFlash = 0.5;
  s.shakeLeft = 0.55;
  s.shakeMag = 16;
  burstRing(s, LIGHTHOUSE_X, LIGHTHOUSE_Y, LIGHTHOUSE_R, '#ff3b30');
  playHurt();
  if (s.lights <= 0) {
    finishRun(s, label);
    return true;
  }
  return false;
}

function resolveTowerHits(s) {
  for (const foe of s.foes) {
    const reach = LIGHTHOUSE_R + foe.radius * 0.75;
    if (dist2(foe.x, foe.y, LIGHTHOUSE_X, LIGHTHOUSE_Y) >= reach * reach) continue;
    foe.hp = 0;
    if (towerStrike(s, foe.x, foe.y, ENEMY_TYPES[foe.kind].label)) return;
  }
  s.foes = s.foes.filter((foe) => foe.hp > 0);
  for (const shot of s.foeShots) {
    const reach = LIGHTHOUSE_R + shot.r;
    if (dist2(shot.x, shot.y, LIGHTHOUSE_X, LIGHTHOUSE_Y) >= reach * reach) continue;
    shot.life = 0;
    if (towerStrike(s, shot.x, shot.y, shot.kind === 'fireball' ? 'the PYRE LORD' : 'a SPITTER')) return;
  }
  s.foeShots = s.foeShots.filter((shot) => shot.life > 0);
}

// --- pickups --------------------------------------------------------------

function collectDrops(s, dt) {
  const k = s.keeper;
  for (const drop of s.drops) {
    // The magnet drags nearby drops toward the keeper.
    if (s.magnetLeft > 0) {
      const dx = k.x - drop.x;
      const dy = k.y - drop.y;
      const d = Math.hypot(dx, dy);
      if (d > 1 && d < 240) {
        const pull = 420 * (1 - d / 240) + 120;
        drop.x += (dx / d) * pull * dt;
        drop.y += (dy / d) * pull * dt;
      }
    }
    // The keeper object carries no radius of its own: the arena radius
    // lives in config. (Using k.radius here is undefined, and undefined
    // poisons the comparison to NaN, which would collect every drop on
    // the screen the moment it spawns.)
    const rr = KEEPER.radius + PICKUP_TYPES[drop.kind].radius + 8;
    if (dist2(drop.x, drop.y, k.x, k.y) >= rr * rr) continue;
    drop.taken = true;
    if (drop.kind === 'shield') s.shieldLeft = LIGHTS.shieldSeconds;
    else if (drop.kind === 'rapid') s.rapidLeft = LIGHTS.rapidSeconds;
    else if (drop.kind === 'spread') s.spreadLeft = LIGHTS.spreadSeconds;
    else if (drop.kind === 'magnet') s.magnetLeft = LIGHTS.magnetSeconds;
    else if (drop.kind === 'heart') s.lights = Math.min(LIGHTS.max, s.lights + 1);
    floatText(s, k.x, k.y - 26, PICKUP_TYPES[drop.kind].word, PICKUP_TYPES[drop.kind].color);
    burstRing(s, drop.x, drop.y, 16, PICKUP_TYPES[drop.kind].color);
    playPickup(drop.kind);
  }
  s.drops = s.drops.filter(
    (drop) => !drop.taken && s.clock - drop.born < 12,
  );
}

// --- waves ----------------------------------------------------------------

function updateWaveClock(s, dt) {
  if (s.betweenWaves) {
    s.betweenIn -= dt;
    if (s.betweenIn <= 0) {
      s.betweenWaves = false;
      beginWave(s, s.wave + 1);
    }
    return;
  }
  if (!s.waveRunning) return;
  if (s.spawned < s.toSpawn) {
    s.spawnIn -= dt;
    if (s.spawnIn <= 0) {
      if (s.bossWave && !s.bossSpawned) spawnBoss(s);
      else spawnFoe(s);
      s.spawned += 1;
      s.spawnIn = s.spawnGap;
    }
  } else if (s.foes.length === 0 && s.foeShots.length === 0) {
    // Wave cleared: bonus, banner, breather, then the next wave.
    s.score += SCORING.clearBonus;
    s.waveRunning = false;
    s.betweenWaves = true;
    s.betweenIn = 2.4;
    s.banner = 'WAVE ' + s.wave + ' CLEAR  +' + SCORING.clearBonus;
    s.bannerLeft = 2.2;
    playWaveClear();
  }
}

// --- particles ------------------------------------------------------------

function tickParticles(s, dt) {
  for (const spark of s.sparks) {
    spark.left -= dt;
    spark.r += 130 * dt;
  }
  s.sparks = s.sparks.filter((spark) => spark.left > 0);
  for (const d of s.debris) {
    d.left -= dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.vy += 260 * dt;
    d.vx *= 0.985;
  }
  s.debris = s.debris.filter((d) => d.left > 0);
  for (const f of s.floats) {
    f.left -= dt;
    f.y -= 34 * dt;
  }
  s.floats = s.floats.filter((f) => f.left > 0);
}

function tickTimers(s, dt) {
  if (s.shieldLeft > 0) s.shieldLeft -= dt;
  if (s.rapidLeft > 0) s.rapidLeft -= dt;
  if (s.spreadLeft > 0) s.spreadLeft -= dt;
  if (s.magnetLeft > 0) s.magnetLeft -= dt;
  if (s.shakeLeft > 0) s.shakeLeft -= dt;
  if (s.damageFlash > 0) s.damageFlash -= dt;
  if (s.bannerLeft > 0) s.bannerLeft -= dt;
  if (s.comboLeft > 0) {
    s.comboLeft -= dt;
    if (s.comboLeft <= 0) s.combo = 0;
  }
}

// --- main tick ------------------------------------------------------------

export function tickGame(s, input, dt) {
  if (s.phase === 'over') {
    // The loop keeps calling us on the game-over screen: only the
    // particles keep moving. (game.js owns the clock here.)
    tickParticles(s, dt);
    return;
  }
  if (s.phase !== 'playing') return;

  s.clock += dt;
  s.runTime += dt;
  tickTimers(s, dt);
  moveKeeper(s, input, dt);
  fireIfHeld(s, input, dt);
  advanceShots(s, dt);
  advanceFoes(s, dt);
  advanceFoeShots(s, dt);
  resolveShotHits(s);
  resolveTowerHits(s);
  if (s.phase !== 'playing') return; // the tower just fell
  collectDrops(s, dt);
  updateWaveClock(s, dt);
  tickParticles(s, dt);
}
