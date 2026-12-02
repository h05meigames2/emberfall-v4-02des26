// EMBERFALL v4 — entry point.
// One job: boot the game when this module loads. It wires the canvas to
// the controls, runs the fixed-step loop, owns the title/pause/over flow,
// and exposes the live state for testing. Gameplay lives in combat.js,
// painting in draw.js; nothing is drawn or decided here but the frame.

import { STEP, BEST_KEY, ARENA_W, ARENA_H, LIGHTHOUSE_X, LIGHTHOUSE_Y } from './config.js';
import { createState, resetRun, finishRun } from './state.js';
import { beginWave, spawnBoss } from './spawn.js';
import { bindControls, takePress, clearPresses } from './controls.js';
import { tickGame } from './combat.js';
import { drawScene } from './draw.js';
import { ensureSound, toggleMute, playPause } from './sound.js';

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const seed = seedParam !== null
  ? parseInt(seedParam, 10) >>> 0
  : (Math.random() * 0x7fffffff) | 0;
const demo = params.get('demo') || '';
const autoplay = params.get('autoplay') === '1' || demo === 'play' || demo === 'boss';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = bindControls(canvas);
const state = createState(seed);
try {
  state.best = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0;
} catch {
  state.best = 0;
}

function saveBest() {
  try {
    localStorage.setItem(BEST_KEY, String(state.best));
  } catch {}
}

function startRun() {
  ensureSound();
  resetRun(state);
  clearPresses(input);
}

// Deterministic autopilot: no randomness, only the state. It guards the
// lighthouse by standing on the threat side of it, shoots the closest
// foe (or glob) to the keeper, and detours for nearby drops.
function runAutopilot(s, inp) {
  inp.autopilot = true;
  const k = s.keeper;
  let threat = null;
  let threatD = Infinity;
  for (const f of s.foes) {
    const d = (f.x - LIGHTHOUSE_X) * (f.x - LIGHTHOUSE_X) + (f.y - LIGHTHOUSE_Y) * (f.y - LIGHTHOUSE_Y);
    if (d < threatD) {
      threatD = d;
      threat = f;
    }
  }
  // Aim at the closest foe to the keeper — but leave the Pyre Lord
  // alone while adds are up, so a boss fight lasts long enough to
  // show its attacks instead of melting in seconds.
  let aimT = threat;
  let aimD = Infinity;
  let anyAdd = false;
  for (const f of s.foes) if (f.kind !== 'pyre') { anyAdd = true; break; }
  for (const f of s.foes) {
    if (anyAdd && f.kind === 'pyre') continue;
    const d = (f.x - k.x) * (f.x - k.x) + (f.y - k.y) * (f.y - k.y);
    if (d < aimD) {
      aimD = d;
      aimT = f;
    }
  }
  for (const g of s.foeShots) {
    if (g.kind !== 'glob') continue;
    const d = (g.x - k.x) * (g.x - k.x) + (g.y - k.y) * (g.y - k.y);
    if (d < aimD) {
      aimD = d;
      aimT = g;
    }
  }
  if (aimT) {
    inp.autoAim = Math.atan2(aimT.y - k.y, aimT.x - k.x);
    inp.firing = true;
  } else {
    inp.firing = false;
  }
  let gx = LIGHTHOUSE_X;
  let gy = LIGHTHOUSE_Y;
  if (threat) {
    const dx = threat.x - LIGHTHOUSE_X;
    const dy = threat.y - LIGHTHOUSE_Y;
    const d = Math.hypot(dx, dy) || 1;
    gx = LIGHTHOUSE_X + (dx / d) * 140;
    gy = LIGHTHOUSE_Y + (dy / d) * 140;
  }
  let drop = null;
  let dropD = 200;
  for (const d of s.drops) {
    const dd = Math.hypot(d.x - k.x, d.y - k.y);
    if (dd < dropD) {
      dropD = dd;
      drop = d;
    }
  }
  if (drop) {
    gx = drop.x;
    gy = drop.y;
  }
  const mx = gx - k.x;
  const my = gy - k.y;
  const md = Math.hypot(mx, my);
  if (md > 12) {
    inp.moveX = mx / md;
    inp.moveY = my / md;
  } else {
    inp.moveX = 0;
    inp.moveY = 0;
  }
}

function step(dt) {
  if (takePress(input, 'KeyM')) toggleMute();

  if (state.phase === 'title') {
    if (takePress(input, 'Enter') || takePress(input, 'Space') || takePress(input, 'MouseClick')) {
      startRun();
    }
    return;
  }

  if (state.phase === 'playing') {
    if (takePress(input, 'KeyP') || takePress(input, 'Escape')) {
      state.phase = 'paused';
      playPause();
      return;
    }
    if (takePress(input, 'KeyR')) {
      startRun();
      return;
    }
    if (autoplay) runAutopilot(state, input);
    tickGame(state, input, dt);
    if (state.phase === 'over' && state.newBest) saveBest();
    return;
  }

  if (state.phase === 'paused') {
    if (takePress(input, 'KeyP') || takePress(input, 'Escape')) {
      state.phase = 'playing';
      playPause();
    } else if (takePress(input, 'KeyR')) {
      startRun();
    }
    return;
  }

  // Over: any start key restarts.
  if (takePress(input, 'KeyR') || takePress(input, 'Enter') || takePress(input, 'Space') || takePress(input, 'MouseClick')) {
    startRun();
  }
}

let last = performance.now();
let acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (!(dt > 0)) dt = 0;
  if (dt > 0.25) dt = 0.25;
  acc += dt;
  let n = 0;
  while (acc >= STEP && n < 5) {
    step(STEP);
    acc -= STEP;
    n += 1;
  }
  if (n === 5) acc = 0;
  drawScene(ctx, state);
}
requestAnimationFrame(frame);

document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.phase === 'playing') state.phase = 'paused';
});

// Demo hooks for screenshots and probes: ?demo=play|title|boss|over.
// The boss branch must be checked first: demo=boss also enables
// autoplay, so a plain `demo === 'play' || autoplay` test would swallow it.
if (demo === 'boss') {
  startRun();
  beginWave(state, 5);
  spawnBoss(state);
  state.shieldLeft = 25;
} else if (demo === 'play' || autoplay) {
  startRun();
} else if (demo === 'over') {
  startRun();
  state.score = 1870;
  state.kills = 64;
  state.wave = 4;
  state.runTime = 132;
  state.clock = 132;
  state.globsPopped = 7;
  state.shots = 300;
  state.hits = 181;
  state.bestCombo = 12;
  finishRun(state, 'wisp');
}

// Live state for the headless playtest drivers.
window.__emberfall = { state, input, start: startRun, restart: startRun };
