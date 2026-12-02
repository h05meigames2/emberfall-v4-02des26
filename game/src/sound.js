// EMBERFALL v4 — sound.
// One job: turn game events into small WebAudio synth blips. No audio
// files, no network: every sound is an oscillator or a noise burst built
// on the spot. Safe to call before any user gesture — the context is
// created lazily and every play call no-ops until it exists.

let ctx = null;
let master = null;
let muted = false;

try {
  muted = localStorage.getItem('emberfall.muted.v4') === '1';
} catch {
  muted = false;
}

export function ensureSound() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
}

export function toggleMute() {
  muted = !muted;
  try {
    localStorage.setItem('emberfall.muted.v4', muted ? '1' : '0');
  } catch {}
  return muted;
}

export function isMuted() {
  return muted;
}

// One oscillator note with an attack/decay envelope. `f2` slides the
// pitch; `when` delays the note so jingles can chain.
function tone({ f = 440, f2 = null, dur = 0.1, type = 'sine', vol = 0.15, when = 0 }) {
  if (!ctx || !master || muted) return;
  try {
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f), t0);
    if (f2 !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  } catch {}
}

// A burst of filtered noise: pops, whooshes, booms.
function noise({ dur = 0.1, vol = 0.2, freq = 1200, f2 = null, type = 'bandpass', when = 0 }) {
  if (!ctx || !master || muted) return;
  try {
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t0);
    if (f2 !== null) filter.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t0 + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
    src.stop(t0 + dur);
  } catch {}
}

export function playShoot() {
  tone({ f: 720, f2: 540, dur: 0.05, type: 'square', vol: 0.07 });
}

export function playSpreadShoot() {
  tone({ f: 380, f2: 260, dur: 0.07, type: 'sawtooth', vol: 0.09 });
  tone({ f: 760, f2: 520, dur: 0.05, type: 'square', vol: 0.05 });
}

export function playHit() {
  noise({ dur: 0.05, vol: 0.12, freq: 900 });
  tone({ f: 200, f2: 120, dur: 0.06, type: 'triangle', vol: 0.1 });
}

export function playKill(kind, combo) {
  // Kill pitch climbs with the combo: chains sound like they climb.
  const step = Math.min(combo || 0, 14);
  const base = 280 * Math.pow(2, step / 12);
  if (kind === 'pyre') {
    tone({ f: 160, f2: 40, dur: 0.5, type: 'sawtooth', vol: 0.28 });
    noise({ dur: 0.4, vol: 0.25, freq: 300, f2: 60, type: 'lowpass' });
    tone({ f: 880, f2: 1320, dur: 0.18, type: 'triangle', vol: 0.12, when: 0.05 });
    return;
  }
  tone({ f: base, f2: base * 1.6, dur: 0.09, type: 'triangle', vol: 0.14 });
  noise({ dur: 0.06, vol: 0.1, freq: 1600 });
}

export function playComboUp(combo) {
  const base = 520 * Math.pow(2, Math.min(combo || 5, 15) / 12);
  tone({ f: base, dur: 0.08, type: 'triangle', vol: 0.12 });
  tone({ f: base * 1.25, dur: 0.1, type: 'triangle', vol: 0.12, when: 0.07 });
}

export function playPickup(kind) {
  // Every power-up gets its own little jingle.
  if (kind === 'shield') {
    tone({ f: 523, dur: 0.1, type: 'triangle', vol: 0.14 });
    tone({ f: 659, dur: 0.1, type: 'triangle', vol: 0.14, when: 0.09 });
    tone({ f: 784, dur: 0.16, type: 'triangle', vol: 0.14, when: 0.18 });
  } else if (kind === 'rapid') {
    tone({ f: 880, dur: 0.05, type: 'square', vol: 0.08 });
    tone({ f: 1174, dur: 0.05, type: 'square', vol: 0.08, when: 0.05 });
    tone({ f: 1568, dur: 0.09, type: 'square', vol: 0.08, when: 0.1 });
  } else if (kind === 'spread') {
    tone({ f: 392, dur: 0.12, type: 'sawtooth', vol: 0.1 });
    tone({ f: 587, dur: 0.12, type: 'sawtooth', vol: 0.1, when: 0.08 });
    tone({ f: 784, dur: 0.18, type: 'sawtooth', vol: 0.1, when: 0.16 });
  } else if (kind === 'magnet') {
    tone({ f: 300, f2: 900, dur: 0.22, type: 'sine', vol: 0.14 });
  } else if (kind === 'heart') {
    tone({ f: 659, dur: 0.12, type: 'triangle', vol: 0.14 });
    tone({ f: 831, dur: 0.2, type: 'triangle', vol: 0.14, when: 0.1 });
  } else {
    tone({ f: 660, dur: 0.1, type: 'triangle', vol: 0.12 });
  }
}

export function playHurt() {
  tone({ f: 110, f2: 70, dur: 0.25, type: 'sawtooth', vol: 0.22 });
  noise({ dur: 0.2, vol: 0.18, freq: 400, f2: 120, type: 'lowpass' });
}

export function playHorn() {
  tone({ f: 196, dur: 0.4, type: 'sawtooth', vol: 0.12 });
  tone({ f: 294, dur: 0.5, type: 'sawtooth', vol: 0.12, when: 0.12 });
}

export function playBossHorn() {
  tone({ f: 98, dur: 0.9, type: 'sawtooth', vol: 0.16 });
  tone({ f: 147, dur: 0.9, type: 'sawtooth', vol: 0.14, when: 0.1 });
  tone({ f: 104, dur: 0.9, type: 'sawtooth', vol: 0.1, when: 0.05 });
}

export function playAlarm() {
  tone({ f: 880, dur: 0.11, type: 'square', vol: 0.1 });
  tone({ f: 660, dur: 0.11, type: 'square', vol: 0.1, when: 0.13 });
  tone({ f: 880, dur: 0.11, type: 'square', vol: 0.1, when: 0.26 });
}

export function playBossAttack() {
  tone({ f: 200, f2: 900, dur: 0.35, type: 'sawtooth', vol: 0.14 });
  noise({ dur: 0.35, vol: 0.2, freq: 500, f2: 90, type: 'lowpass', when: 0.05 });
}

export function playDash() {
  noise({ dur: 0.18, vol: 0.14, freq: 400, f2: 2400 });
}

export function playSpit() {
  tone({ f: 320, f2: 130, dur: 0.12, type: 'sine', vol: 0.12 });
}

export function playGlobPop() {
  tone({ f: 480, f2: 980, dur: 0.07, type: 'square', vol: 0.09 });
  noise({ dur: 0.05, vol: 0.08, freq: 2000 });
}

export function playWaveClear() {
  const notes = [523, 659, 784, 1046];
  notes.forEach((f, i) => tone({ f, dur: 0.12, type: 'triangle', vol: 0.13, when: i * 0.09 }));
}

export function playPause() {
  tone({ f: 440, dur: 0.07, type: 'sine', vol: 0.1 });
}

export function playGameOver() {
  const notes = [440, 349, 293, 220];
  notes.forEach((f, i) => tone({ f, dur: 0.24, type: 'triangle', vol: 0.14, when: i * 0.2 }));
}
