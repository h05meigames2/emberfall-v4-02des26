// EMBERFALL v4 — entry point: loop, phases, demo hooks, autopilot.
// One job: wire controls + rules + drawing together and keep the frame loop
// alive. The loop runs on a fixed 1/60 s step (several steps in a slow
// frame, none in a fast one) so a seeded run plays the same on any machine.
// Demo hooks (?demo=play / boss / over / title) only stage a scene for
// screenshots; they change no rules. ?autoplay=1 steers the keeper so a
// headless browser can play-test the game with no human at the keys.
// ?seed=N fixes the dice; without it the seed is random per visit.

import { createState, resetRun } from './state.js';
import { tickGame } from './combat.js';
import { drawScene } from './draw.js';
import { bindControls, takePress, clearPresses } from './controls.js';
import { beginWave, spawnBoss, spawnFoe } from './spawn.js';
import { ensureSound, toggleMute, playGameOver, playPause } from './sound.js';
import { ENEMY_TYPES, LIGHTHOUSE_X, LIGHTHOUSE_Y, STEP, BEST_KEY } from './config.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = bindControls(canvas);

function readParam(name) {
  try {
    return new URLSearchParams(window.location.search).get(name) || '';
  } catch (_err) {
    return '';
  }
}

const seedParam = Number.parseInt(readParam('seed') || '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const state = createState(seed);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts
    // this visit only.
  }
}

state.best = readBest();

// Stage a busy mid-game scene for the cover screenshot.
function stagePlayScene() {
  resetRun(state);
  beginWave(state, 3);
  state.score = 3120;
  state.kills = 21;
  state.combo = 5;
  state.bestCombo = 5;
  state.comboLeft = 2.0;
  state.shots = 118;
  state.hits = 96;
  state.shieldLeft = 9;
  state.spreadLeft = 6;
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2 + state.rng() * 0.4;
    const dist = 300 + state.rng() * 140;
    const kind = i % 6 === 0 ? 'brute' : i % 5 === 0 ? 'dasher' : i % 4 === 0 ? 'spitter' : i % 3 === 0 ? 'ember' : 'wisp';
    const def = ENEMY_TYPES[kind];
    state.foes.push({
      kind,
      x: LIGHTHOUSE_X + Math.cos(angle) * dist,
      y: LIGHTHOUSE_Y + Math.sin(angle) * dist * 0.8,
      vx: 0, vy: 0, radius: def.radius, hp: def.hp, maxHp: def.hp,
      speed: 70, score: def.score,
      wobble: state.rng() * Math.PI * 2, wobbleAmp: 20,
      born: state.clock, flash: 0,
      mode: 'chase', modeIn: 0, dashX: 0, dashY: 0,
      spitIn: 1.5, attackIn: 4, telegraph: null, minionIn: 4,
    });
  }
  state.spawned = 18;
  state.toSpawn = 21;
  state.drops.push({ kind: 'spread', x: 640, y: 420, born: state.clock });
  state.drops.push({ kind: 'magnet', x: 300, y: 440, born: state.clock });
}

// Stage the boss wave mid-telegraph: the Pyre Lord about to fire.
function stageBossScene() {
  resetRun(state);
  beginWave(state, 5);
  state.score = 9680;
  state.kills = 58;
  state.combo = 6;
  state.bestCombo = 6;
  state.comboLeft = 2.2;
  state.shots = 340;
  state.hits = 281;
  spawnBoss(state);
  // Park the Lord well inside the frame, clear of the banner text, so the
  // screenshot shows him whole — mid-volley-telegraph.
  const lord = state.foes.find((f) => f.kind === 'pyre');
  if (lord) {
    lord.x = 680;
    lord.y = 255;
    lord.telegraph = { kind: 'volley', left: 1.1 };
  }
  // A demo shield keeps the tower untouched while the shot is taken.
  state.shieldLeft = 9;
  for (let i = 0; i < 10; i++) {
    spawnFoe(state);
  }
  state.spawned = 10;
  state.toSpawn = 11;
}

function stageOverScene() {
  state.phase = 'over';
  state.score = 14820;
  state.finalScore = 14820;
  state.finalWave = 8;
  state.finalTime = 274;
  state.wave = 8;
  state.kills = 97;
  state.bestCombo = 8;
  state.shots = 486;
  state.hits = 402;
  state.globsPopped = 11;
  state.lights = 0;
  state.deathBy = 'a DASHER';
  state.best = 14820;
  state.newBest = true;
}

const demo = readParam('demo');
if (demo === 'play') stagePlayScene();
else if (demo === 'boss') stageBossScene();
else if (demo === 'over') stageOverScene();

// Autopilot for headless play-testing: chase the nearest foe, keep a
// standoff from the tower, grab nearby drops, and fire constantly. It
// plays by the same rules and the same input snapshot a human would use.
const autoplay = readParam('autoplay') === '1';
if (autoplay) {
  input.autopilot = true;
  state.phase = 'playing';
  if (state.wave === 0) beginWave(state, 1);
}

function autopilotStep() {
  if (!input.autopilot || state.phase !== 'playing') return;
  const k = state.keeper;
  // A close drop is worth a detour.
  let target = null;
  let best = Infinity;
  for (const d of state.drops) {
    const dist = Math.hypot(d.x - k.x, d.y - k.y);
    if (dist < 170 && dist < best) { best = dist; target = { x: d.x, y: d.y, drop: true }; }
  }
  // Globs and fireballs closing on the tower outrank everything: shoot
  // them down before they land.
  if (!target) {
    for (const g of state.foeShots) {
      const towerDist = Math.hypot(g.x - LIGHTHOUSE_X, g.y - LIGHTHOUSE_Y);
      if (towerDist < 260) { target = { x: g.x, y: g.y, glob: true }; break; }
    }
  }
  // Otherwise hunt the foe nearest the TOWER, not nearest the keeper:
  // the tower is what loses the run.
  if (!target) {
    let towerBest = Infinity;
    for (const f of state.foes) {
      const d = Math.hypot(f.x - LIGHTHOUSE_X, f.y - LIGHTHOUSE_Y);
      if (d < towerBest) { towerBest = d; target = f; }
    }
  }
  if (target) {
    input.autoAim = Math.atan2(target.y - k.y, target.x - k.x);
    // Strafe: hold a ring ~190px from the target so shots stay short-range.
    const dx = target.x - k.x;
    const dy = target.y - k.y;
    const d = Math.hypot(dx, dy) || 1;
    const want = target.drop ? 1 : d > 200 ? 1 : d < 120 ? -1 : 0;
    input.moveX = (dx / d) * want;
    input.moveY = (dy / d) * want;
    // Drift sideways so the keeper does not sit on one spot.
    const side = Math.sin(state.clock * 1.3) * 0.6;
    input.moveX += -dy / d * side;
    input.moveY += dx / d * side;
  } else {
    // No foes: drift back toward the tower and wait for the next wave.
    const dx = LIGHTHOUSE_X - k.x;
    const dy = LIGHTHOUSE_Y + 110 - k.y;
    const d = Math.hypot(dx, dy) || 1;
    input.moveX = d > 30 ? dx / d : 0;
    input.moveY = d > 30 ? dy / d : 0;
    input.autoAim = -Math.PI / 2;
  }
  input.firing = true;
}

// Debug handle for headless play-tests: read-only state snapshot.
window.__emberfall = {
  state,
  input,
  version: 'v4',
  seed,
};

// Leaving the tab pauses a running game rather than letting wisps swarm
// in unseen.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.phase === 'playing') {
    state.phase = 'paused';
    playPause();
  }
});

let lastTime = performance.now();
let accumulator = 0;
let wasPlaying = state.phase === 'playing';

function startFreshRun() {
  ensureSound();
  resetRun(state);
  beginWave(state, 1);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.25, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  if (takePress(input, 'KeyM')) toggleMute();

  if (state.phase === 'title') {
    if (takePress(input, 'MouseClick') || takePress(input, 'Enter') || takePress(input, 'Space')) {
      startFreshRun();
    }
    state.clock += dt;
  } else if (state.phase === 'playing') {
    if (takePress(input, 'KeyP') || takePress(input, 'Escape')) {
      state.phase = 'paused';
      playPause();
    } else {
      ensureSound();
      // Hit-stop: freeze the rules for a beat after a big kill, but keep
      // drawing (the frozen frame is the punch).
      if (state.hitStop > 0) {
        state.hitStop -= dt;
      } else {
        accumulator += dt;
        let guard = 0;
        while (accumulator >= STEP && guard < 8) {
          // The autopilot steers once per STEP, not once per frame: its
          // input is then a pure function of the state, so a seeded run
          // replays the same steps on any machine.
          autopilotStep();
          tickGame(state, input, STEP);
          accumulator -= STEP;
          guard += 1;
          if (state.phase !== 'playing') { accumulator = 0; break; }
        }
      }
      if (state.phase === 'over' && wasPlaying) {
        playGameOver();
        if (state.newBest) saveBest(state.best);
      }
      if (takePress(input, 'KeyR')) startFreshRun();
    }
  } else if (state.phase === 'paused') {
    if (takePress(input, 'KeyP') || takePress(input, 'Escape') || takePress(input, 'Enter')) {
      state.phase = 'playing';
      lastTime = performance.now();
      accumulator = 0;
      playPause();
    } else if (takePress(input, 'KeyR')) {
      startFreshRun();
    }
  } else if (state.phase === 'over') {
    state.clock += dt;
    tickGame(state, input, dt);
    if (takePress(input, 'KeyR') || takePress(input, 'MouseClick')) {
      startFreshRun();
    }
  }

  wasPlaying = state.phase === 'playing';
  clearPresses(input);
  drawScene(ctx, state);
}

requestAnimationFrame(frame);
