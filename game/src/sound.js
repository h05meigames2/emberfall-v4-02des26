// EMBERFALL v4 — synthesized sound.
// Every sound is built live with WebAudio oscillators and filtered noise:
// no audio files, no network. The context is created lazily on the first
// user gesture (ensureSound) so autoplay policies never block the game.
// v4 adds a whoosh for the dasher's lunge, a spit for the spitter, an
// alarm for the boss's telegraphed attacks, and a rising arpeggio as the
// combo climbs — the kill pitch now follows the combo, not just the foe.

let ctx = null;
let master = null;
let muted = false;

export function ensureSound() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch (_err) {
    ctx = null;
  }
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}

function ready() {
  return ctx && !muted && ctx.state === 'running';
}

// One oscillator note with a fast attack and an exponential decay.
function note(freq, dur, type, vol, slideTo, delay) {
  if (!ready()) return;
  const t0 = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// A short burst of white noise through a low-pass filter.
function thud(dur, vol, cutoff) {
  if (!ready()) return;
  const t0 = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff || 900;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start(t0);
}

// A noise sweep that rises (whoosh up) or falls (whoosh down).
function sweep(dur, vol, fromCutoff, toCutoff) {
  if (!ready()) return;
  const t0 = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(fromCutoff, t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, toCutoff), t0 + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start(t0);
}

export function playShoot() {
  note(920, 0.07, 'square', 0.05, 540);
}

export function playSpreadShoot() {
  note(880, 0.07, 'square', 0.045, 500);
  note(1100, 0.06, 'square', 0.035, 640, 0.015);
  note(700, 0.07, 'square', 0.035, 430, 0.03);
}

export function playHit() {
  thud(0.06, 0.09, 1400);
  note(240, 0.05, 'triangle', 0.05, 170);
}

// Pitch follows the victim's size and climbs with the combo: a long chain
// sounds higher and higher, so the player hears the multiplier grow.
const KILL_PITCH = { ember: 660, dart: 740, dasher: 700, wisp: 520, splitter: 430, spitter: 480, brute: 300, pyre: 140 };

export function playKill(kind, combo) {
  const base = KILL_PITCH[kind] || 520;
  const lift = 1 + Math.min(7, Math.max(0, combo - 1)) * 0.06;
  note(base * lift, 0.16, 'sawtooth', 0.085, base * 0.45);
  note(base * 1.5 * lift, 0.12, 'triangle', 0.06, base * 0.8);
  thud(0.12, 0.11, 1100);
}

export function playComboUp(combo) {
  // A little rising arpeggio when the chain hits x3, x5 and x8.
  const root = 523 * Math.pow(1.059, Math.min(7, combo - 1));
  note(root, 0.1, 'sine', 0.1);
  note(root * 1.25, 0.1, 'sine', 0.1, undefined, 0.06);
  note(root * 1.5, 0.16, 'sine', 0.11, undefined, 0.12);
}

export function playPickup(kind) {
  if (kind === 'magnet') {
    note(392, 0.1, 'sine', 0.11);
    note(587, 0.14, 'sine', 0.11, undefined, 0.07);
    sweep(0.18, 0.06, 500, 2400);
    return;
  }
  if (kind === 'spread') {
    note(523, 0.08, 'square', 0.07);
    note(659, 0.08, 'square', 0.07, undefined, 0.06);
    note(784, 0.08, 'square', 0.07, undefined, 0.12);
    note(1047, 0.16, 'square', 0.08, undefined, 0.18);
    return;
  }
  note(523, 0.09, 'sine', 0.11);
  note(659, 0.09, 'sine', 0.11, undefined, 0.07);
  note(784, 0.16, 'sine', 0.12, undefined, 0.14);
}

export function playHurt() {
  note(120, 0.32, 'sawtooth', 0.15, 52);
  thud(0.28, 0.19, 500);
}

export function playHorn() {
  note(196, 0.28, 'triangle', 0.12);
  note(294, 0.42, 'triangle', 0.12, undefined, 0.22);
}

export function playBossHorn() {
  note(65, 0.9, 'sawtooth', 0.15, 49);
  note(98, 0.9, 'sawtooth', 0.09, 73, 0.08);
  thud(0.8, 0.09, 300);
}

// The boss telegraphs an attack: two alarm tones before it fires.
export function playAlarm() {
  note(880, 0.14, 'square', 0.07);
  note(880, 0.14, 'square', 0.07, undefined, 0.2);
  note(660, 0.22, 'square', 0.06, undefined, 0.4);
}

export function playBossAttack() {
  thud(0.35, 0.18, 420);
  note(98, 0.4, 'sawtooth', 0.13, 55);
}

export function playDash() {
  sweep(0.22, 0.11, 300, 3200);
}

export function playSpit() {
  note(340, 0.12, 'triangle', 0.08, 140);
  thud(0.08, 0.05, 800);
}

export function playGlobPop() {
  note(520, 0.08, 'triangle', 0.07, 780);
  thud(0.05, 0.05, 2000);
}

export function playWaveClear() {
  const steps = [523, 659, 784, 1047];
  steps.forEach((freq, i) => note(freq, 0.14, 'sine', 0.11, undefined, i * 0.08));
}

export function playPause() {
  note(440, 0.08, 'sine', 0.08);
  note(330, 0.12, 'sine', 0.08, undefined, 0.08);
}

export function playGameOver() {
  const steps = [392, 330, 262, 196];
  steps.forEach((freq, i) => note(freq, 0.34, 'triangle', 0.12, undefined, i * 0.22));
  thud(0.9, 0.07, 240);
}
