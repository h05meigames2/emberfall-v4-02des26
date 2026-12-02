// EMBERFALL v4 — drawing.
// One job: paint one whole frame from the state onto a canvas context.
// It never mutates the state (screen shake and star twinkle are the only
// Math.random use, and neither feeds back into the rules).

import {
  ARENA_W, ARENA_H, LIGHTHOUSE_X, LIGHTHOUSE_Y, LIGHTHOUSE_R,
  KEEPER, LIGHTS, SPITTER, PICKUP_TYPES, SCORING, PALETTE,
} from './config.js';
import { onboardPrompt } from './state.js';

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

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const sec = Math.floor(t % 60);
  return m + ':' + String(sec).padStart(2, '0');
}

function drawSky(c, s) {
  const grad = c.createLinearGradient(0, 0, 0, ARENA_H);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(1, PALETTE.skyBottom);
  c.fillStyle = grad;
  c.fillRect(-30, -30, ARENA_W + 60, ARENA_H + 60);
  // Nebula blobs drift slowly across the sky.
  for (const n of s.sky.nebulae) {
    const nx = ((n.x + s.clock * 2) % (ARENA_W + 2 * n.r)) - n.r;
    const g = c.createRadialGradient(nx, n.y, 0, nx, n.y, n.r);
    g.addColorStop(0, n.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(nx, n.y, n.r, 0, Math.PI * 2);
    c.fill();
  }
  // Three star layers; the keeper's position parallaxes them.
  for (const layer of s.sky.layers) {
    const shift = (s.keeper.x - LIGHTHOUSE_X) * layer.depth * 0.004;
    for (const st of layer.stars) {
      let x = st.x - shift;
      x = ((x % ARENA_W) + ARENA_W) % ARENA_W;
      const a = 0.45 + 0.4 * Math.sin(s.clock * st.rate + st.phase);
      c.globalAlpha = Math.max(0.1, Math.min(1, a));
      c.fillStyle = PALETTE.star;
      c.beginPath();
      c.arc(x, st.y, st.r, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.globalAlpha = 1;
}

function drawLighthouse(c, s) {
  const pulse = 0.75 + 0.25 * Math.sin(s.clock * 2.4);
  // Lamp glow.
  const glow = c.createRadialGradient(LIGHTHOUSE_X, LIGHTHOUSE_Y - 46, 4, LIGHTHOUSE_X, LIGHTHOUSE_Y - 46, 120);
  glow.addColorStop(0, 'rgba(255, 209, 102, ' + (0.5 * pulse).toFixed(3) + ')');
  glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
  c.fillStyle = glow;
  c.beginPath();
  c.arc(LIGHTHOUSE_X, LIGHTHOUSE_Y - 46, 120, 0, Math.PI * 2);
  c.fill();
  // Rotating beam.
  const beamA = s.clock * 0.55;
  c.save();
  c.translate(LIGHTHOUSE_X, LIGHTHOUSE_Y - 46);
  c.rotate(beamA);
  const beam = c.createLinearGradient(0, 0, 260, 0);
  beam.addColorStop(0, 'rgba(255, 230, 150, 0.20)');
  beam.addColorStop(1, 'rgba(255, 230, 150, 0)');
  c.fillStyle = beam;
  c.beginPath();
  c.moveTo(0, -7);
  c.lineTo(260, -34);
  c.lineTo(260, 34);
  c.lineTo(0, 7);
  c.closePath();
  c.fill();
  c.restore();
  // Tower: tapered body with warm stripes.
  c.fillStyle = '#3a3348';
  c.beginPath();
  c.moveTo(LIGHTHOUSE_X - 30, LIGHTHOUSE_Y + LIGHTHOUSE_R);
  c.lineTo(LIGHTHOUSE_X - 18, LIGHTHOUSE_Y - 44);
  c.lineTo(LIGHTHOUSE_X + 18, LIGHTHOUSE_Y - 44);
  c.lineTo(LIGHTHOUSE_X + 30, LIGHTHOUSE_Y + LIGHTHOUSE_R);
  c.closePath();
  c.fill();
  c.fillStyle = 'rgba(255, 209, 102, 0.85)';
  c.fillRect(LIGHTHOUSE_X - 24, LIGHTHOUSE_Y + 2, 48, 9);
  c.fillRect(LIGHTHOUSE_X - 21, LIGHTHOUSE_Y - 22, 42, 9);
  // Lamp room and roof.
  c.fillStyle = '#ffd166';
  c.beginPath();
  c.arc(LIGHTHOUSE_X, LIGHTHOUSE_Y - 46, 13, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#241f33';
  c.beginPath();
  c.moveTo(LIGHTHOUSE_X - 16, LIGHTHOUSE_Y - 52);
  c.lineTo(LIGHTHOUSE_X, LIGHTHOUSE_Y - 68);
  c.lineTo(LIGHTHOUSE_X + 16, LIGHTHOUSE_Y - 52);
  c.closePath();
  c.fill();
  // Base ring: the wall the foes burn against.
  c.strokeStyle = 'rgba(232, 217, 160, 0.5)';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(LIGHTHOUSE_X, LIGHTHOUSE_Y, LIGHTHOUSE_R, 0, Math.PI * 2);
  c.stroke();
  // Shield dome while the shield timer runs.
  if (s.shieldLeft > 0) {
    const a = 0.35 + 0.2 * Math.sin(s.clock * 6);
    c.strokeStyle = 'rgba(110, 198, 255, ' + a.toFixed(3) + ')';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(LIGHTHOUSE_X, LIGHTHOUSE_Y, LIGHTHOUSE_R + 26, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = 'rgba(110, 198, 255, 0.06)';
    c.beginPath();
    c.arc(LIGHTHOUSE_X, LIGHTHOUSE_Y, LIGHTHOUSE_R + 26, 0, Math.PI * 2);
    c.fill();
  }
}

function drawDrops(c, s) {
  for (const d of s.drops) {
    const def = PICKUP_TYPES[d.kind];
    const color = def ? def.color : '#ffffff';
    const bob = Math.sin(s.clock * 3 + d.x) * 3;
    const blink = s.clock - d.born > 24 ? (Math.sin(s.clock * 10) > 0 ? 1 : 0.35) : 1;
    c.globalAlpha = blink;
    // Light pillar.
    const pillar = c.createLinearGradient(d.x, d.y - 70, d.x, d.y);
    pillar.addColorStop(0, 'rgba(255,255,255,0)');
    pillar.addColorStop(1, color);
    c.globalAlpha = blink * 0.25;
    c.fillStyle = pillar;
    c.fillRect(d.x - 3, d.y - 70 + bob, 6, 70);
    c.globalAlpha = blink;
    c.fillStyle = color;
    c.beginPath();
    c.arc(d.x, d.y + bob, 10, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#0a0d1d';
    c.font = 'bold 11px Verdana, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(d.kind === 'heart' ? '+' : d.kind[0].toUpperCase(), d.x, d.y + bob + 0.5);
    c.globalAlpha = 1;
  }
}

function drawFoe(c, s, f) {
  const color = FOE_COLOR[f.kind] || '#ff9a3c';
  const ang = Math.atan2(LIGHTHOUSE_Y - f.y, LIGHTHOUSE_X - f.x);
  c.save();
  c.translate(f.x, f.y);

  if (f.kind === 'dasher' && f.mode === 'windup') {
    // Red telegraph line: where the lunge is going.
    c.strokeStyle = 'rgba(255, 60, 80, ' + (0.5 + 0.5 * Math.sin(s.clock * 14)).toFixed(3) + ')';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(LIGHTHOUSE_X - f.x, LIGHTHOUSE_Y - f.y);
    c.stroke();
  }

  if (f.kind === 'ember') {
    const flick = 1 + 0.12 * Math.sin(s.clock * 9 + f.wobble);
    c.fillStyle = color;
    c.beginPath();
    c.arc(0, 0, f.radius * flick, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#ffe9a8';
    c.beginPath();
    c.arc(0, -2, f.radius * 0.45, 0, Math.PI * 2);
    c.fill();
  } else if (f.kind === 'dart') {
    c.rotate(ang);
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(f.radius + 6, 0);
    c.lineTo(-f.radius, -f.radius * 0.8);
    c.lineTo(-f.radius, f.radius * 0.8);
    c.closePath();
    c.fill();
  } else if (f.kind === 'dasher') {
    c.rotate(ang);
    const stretch = f.mode === 'dash' ? 1.5 : 1;
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(f.radius * stretch, 0);
    c.lineTo(0, -f.radius * 0.75);
    c.lineTo(-f.radius * stretch, 0);
    c.lineTo(0, f.radius * 0.75);
    c.closePath();
    c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(f.radius * 0.35, 0, 3, 0, Math.PI * 2);
    c.fill();
  } else if (f.kind === 'wisp') {
    c.globalAlpha = 0.85;
    c.fillStyle = color;
    c.beginPath();
    c.arc(0, 0, f.radius, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 0.4;
    c.beginPath();
    c.arc(-Math.cos(ang) * 12, -Math.sin(ang) * 12, f.radius * 0.6, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
    c.fillStyle = '#0a0d1d';
    c.beginPath();
    c.arc(-3, -2, 2, 0, Math.PI * 2);
    c.arc(4, -2, 2, 0, Math.PI * 2);
    c.fill();
  } else if (f.kind === 'splitter') {
    c.fillStyle = color;
    c.beginPath();
    c.arc(-6, -3, f.radius * 0.7, 0, Math.PI * 2);
    c.arc(6, 3, f.radius * 0.7, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#e9d5ff';
    c.beginPath();
    c.arc(0, 0, f.radius * 0.35, 0, Math.PI * 2);
    c.fill();
  } else if (f.kind === 'spitter') {
    c.fillStyle = color;
    c.beginPath();
    c.arc(0, 0, f.radius, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#0c2b16';
    c.beginPath();
    c.arc(0, 0, f.radius * 0.45, 0, Math.PI * 2);
    c.fill();
    // Ring timer: how close the next glob is.
    const frac = 1 - Math.max(0, Math.min(1, f.spitIn / SPITTER.spitMax));
    c.strokeStyle = '#7cfc9a';
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(0, 0, f.radius + 6, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    c.stroke();
  } else if (f.kind === 'brute') {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const px = Math.cos(a) * f.radius;
      const py = Math.sin(a) * f.radius;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.fill();
    c.fillStyle = '#7a2d00';
    c.beginPath();
    c.arc(0, 0, f.radius * 0.4, 0, Math.PI * 2);
    c.fill();
  } else if (f.kind === 'pyre') {
    // The Pyre Lord: big flame body, crown spikes, burning eyes.
    const flick = 1 + 0.06 * Math.sin(s.clock * 7);
    c.fillStyle = color;
    c.beginPath();
    c.arc(0, 0, f.radius * flick, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#ffd166';
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.5;
      c.beginPath();
      c.moveTo(Math.cos(a - 0.16) * f.radius * 0.8, Math.sin(a - 0.16) * f.radius * 0.8);
      c.lineTo(Math.cos(a) * (f.radius + 16), Math.sin(a) * (f.radius + 16));
      c.lineTo(Math.cos(a + 0.16) * f.radius * 0.8, Math.sin(a + 0.16) * f.radius * 0.8);
      c.closePath();
      c.fill();
    }
    c.fillStyle = '#1a0510';
    c.beginPath();
    c.arc(-11, -6, 4, 0, Math.PI * 2);
    c.arc(11, -6, 4, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#ffe9a8';
    c.beginPath();
    c.arc(-11, -6, 1.8, 0, Math.PI * 2);
    c.arc(11, -6, 1.8, 0, Math.PI * 2);
    c.fill();
    // Telegraph: pulsing red ring and the attack's name.
    if (f.telegraph) {
      const pr = 72 + 10 * Math.sin(s.clock * 10);
      c.strokeStyle = 'rgba(255, 45, 85, ' + (0.55 + 0.35 * Math.sin(s.clock * 10)).toFixed(3) + ')';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(0, 0, pr, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = '#ff5d73';
      c.font = 'bold 15px Verdana, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'bottom';
      c.fillText(f.telegraph.kind === 'volley' ? 'EMBER VOLLEY!' : 'SUMMON RING!', 0, -f.radius - 22);
    }
  }

  c.restore();

  // White flash on a fresh hit, health sliver while wounded.
  if (f.flash > 0) {
    c.globalAlpha = Math.min(1, f.flash * 8);
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
  }
  if (f.hp < f.maxHp) {
    const w = 30;
    const frac = Math.max(0, f.hp / f.maxHp);
    c.fillStyle = 'rgba(0,0,0,0.6)';
    c.fillRect(f.x - w / 2, f.y - f.radius - 12, w, 4);
    c.fillStyle = frac > 0.5 ? '#7cfc9a' : frac > 0.25 ? '#ffd166' : '#ff4d5e';
    c.fillRect(f.x - w / 2, f.y - f.radius - 12, w * frac, 4);
  }
}

function drawFoes(c, s) {
  for (const f of s.foes) drawFoe(c, s, f);
}

function drawKeeper(c, s) {
  const k = s.keeper;
  for (const t of k.trail) {
    c.globalAlpha = Math.max(0, t.life / 0.22) * 0.25;
    c.fillStyle = PALETTE.teal;
    c.beginPath();
    c.arc(t.x, t.y, KEEPER.radius * 0.8, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  // Lantern glow.
  const glow = c.createRadialGradient(k.x, k.y, 2, k.x, k.y, 46);
  glow.addColorStop(0, 'rgba(125, 240, 212, 0.35)');
  glow.addColorStop(1, 'rgba(125, 240, 212, 0)');
  c.fillStyle = glow;
  c.beginPath();
  c.arc(k.x, k.y, 46, 0, Math.PI * 2);
  c.fill();
  // Body: hooded keeper.
  c.fillStyle = '#2dd4bf';
  c.beginPath();
  c.arc(k.x, k.y, KEEPER.radius, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#0f766e';
  c.beginPath();
  c.arc(k.x, k.y, KEEPER.radius * 0.55, 0, Math.PI * 2);
  c.fill();
  // Lantern held toward the aim.
  const lx = k.x + Math.cos(k.aim) * 17;
  const ly = k.y + Math.sin(k.aim) * 17;
  c.fillStyle = '#ffd166';
  c.beginPath();
  c.arc(lx, ly, 4.5, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = 'rgba(255, 209, 102, 0.7)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(k.x + Math.cos(k.aim) * (KEEPER.radius - 2), k.y + Math.sin(k.aim) * (KEEPER.radius - 2));
  c.lineTo(lx, ly);
  c.stroke();
}

function drawShots(c, s) {
  for (const b of s.shotsFired) {
    c.strokeStyle = '#ffe9a8';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(b.x - b.vx * 0.02, b.y - b.vy * 0.02);
    c.lineTo(b.x, b.y);
    c.stroke();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(b.x, b.y, 2, 0, Math.PI * 2);
    c.fill();
  }
  for (const g of s.foeShots) {
    if (g.kind === 'glob') {
      c.fillStyle = '#7cfc9a';
      c.beginPath();
      c.arc(g.x, g.y, g.r, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#d9ffe2';
      c.beginPath();
      c.arc(g.x - 2.5, g.y - 2.5, g.r * 0.4, 0, Math.PI * 2);
      c.fill();
    } else {
      // Fireball: hot core, orange halo, short tail.
      c.strokeStyle = 'rgba(255, 120, 40, 0.6)';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(g.x - g.vx * 0.03, g.y - g.vy * 0.03);
      c.lineTo(g.x, g.y);
      c.stroke();
      c.fillStyle = '#ff6a00';
      c.beginPath();
      c.arc(g.x, g.y, g.r, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffe9a8';
      c.beginPath();
      c.arc(g.x, g.y, g.r * 0.5, 0, Math.PI * 2);
      c.fill();
    }
  }
}

function drawParticles(c, s) {
  for (const p of s.sparks) {
    c.globalAlpha = Math.max(0, p.life / p.max);
    c.fillStyle = p.color;
    c.beginPath();
    c.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    c.fill();
  }
  for (const p of s.debris) {
    c.globalAlpha = Math.max(0, p.life / p.max);
    c.fillStyle = p.color;
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.rot);
    c.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    c.restore();
  }
  c.globalAlpha = 1;
  c.font = 'bold 13px Verdana, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const f of s.floats) {
    c.globalAlpha = Math.max(0, f.life / f.max);
    c.fillStyle = f.color;
    c.fillText(f.text, f.x, f.y);
  }
  c.globalAlpha = 1;
}

function drawHud(c, s) {
  c.textBaseline = 'top';
  // Score and wave, top-left.
  c.textAlign = 'left';
  c.fillStyle = '#ffffff';
  c.font = 'bold 24px Verdana, sans-serif';
  c.fillText('SCORE ' + s.score, 16, 14);
  c.fillStyle = '#9fb4d8';
  c.font = 'bold 14px Verdana, sans-serif';
  c.fillText('WAVE ' + Math.max(1, s.wave) + (s.bossWave ? ' — BOSS' : ''), 16, 44);
  // Combo bar under the score.
  if (s.combo >= 2) {
    c.fillStyle = '#ffd166';
    c.font = 'bold 16px Verdana, sans-serif';
    c.fillText('COMBO x' + s.combo, 16, 66);
    c.fillStyle = 'rgba(255,255,255,0.2)';
    c.fillRect(16, 88, 120, 6);
    c.fillStyle = '#ffd166';
    c.fillRect(16, 88, 120 * Math.max(0, s.comboLeft / SCORING.comboWindow), 6);
  }
  // Lights, top-right: one lantern dot per light left.
  c.textAlign = 'right';
  c.fillStyle = '#9fb4d8';
  c.font = 'bold 14px Verdana, sans-serif';
  c.fillText('LIGHTS', ARENA_W - 16, 14);
  for (let i = 0; i < LIGHTS.max; i++) {
    const x = ARENA_W - 26 - i * 26;
    c.fillStyle = i < s.lights ? '#ffd166' : 'rgba(255,255,255,0.15)';
    c.beginPath();
    c.arc(x, 46, 8, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = '#9fb4d8';
  c.fillText('BEST ' + Math.max(s.best, s.score), ARENA_W - 16, 62);
  c.fillText(fmtTime(s.runTime), ARENA_W - 16, 82);
  // Active power-up timers, bottom-left.
  const chips = [];
  if (s.shieldLeft > 0) chips.push(['SHIELD', s.shieldLeft, '#6ec6ff']);
  if (s.rapidLeft > 0) chips.push(['RAPID', s.rapidLeft, '#ffe066']);
  if (s.spreadLeft > 0) chips.push(['SPREAD', s.spreadLeft, '#ff9a3c']);
  if (s.magnetLeft > 0) chips.push(['MAGNET', s.magnetLeft, '#c792ff']);
  c.textAlign = 'left';
  c.font = 'bold 12px Verdana, sans-serif';
  chips.forEach(([label, left, color], i) => {
    const y = ARENA_H - 24 - i * 22;
    c.fillStyle = 'rgba(10, 13, 29, 0.7)';
    c.fillRect(12, y - 2, 132, 18);
    c.fillStyle = color;
    c.fillText(label + ' ' + left.toFixed(0) + 's', 18, y);
  });
}

function drawBanner(c, s) {
  const a = Math.min(1, s.bannerLeft);
  c.globalAlpha = a;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#ffd166';
  c.font = 'bold 40px Verdana, sans-serif';
  c.fillText(s.banner, ARENA_W / 2, 120);
  c.globalAlpha = 1;
}

function drawOnboard(c, s, prompt) {
  const steps = ['MOVE', 'AIM', 'SHOOT', 'DEFEND'];
  const active = steps.indexOf(prompt.key);
  const y = ARENA_H - 64;
  c.fillStyle = 'rgba(5, 7, 18, 0.72)';
  c.fillRect(ARENA_W / 2 - 210, y - 34, 420, 62);
  c.strokeStyle = 'rgba(255, 209, 102, 0.5)';
  c.lineWidth = 1;
  c.strokeRect(ARENA_W / 2 - 210, y - 34, 420, 62);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#ffd166';
  c.font = 'bold 15px Verdana, sans-serif';
  c.fillText(prompt.key + ' — ' + prompt.text, ARENA_W / 2, y - 12);
  c.fillStyle = '#9fb4d8';
  c.font = '12px Verdana, sans-serif';
  c.fillText(prompt.sub, ARENA_W / 2, y + 8);
  for (let i = 0; i < steps.length; i++) {
    c.fillStyle = i <= active ? '#ffd166' : 'rgba(255,255,255,0.25)';
    c.beginPath();
    c.arc(ARENA_W / 2 - 27 + i * 18, y + 22, 4, 0, Math.PI * 2);
    c.fill();
  }
}

function drawTitle(c, s) {
  c.fillStyle = 'rgba(4, 6, 15, 0.72)';
  c.fillRect(-30, -30, ARENA_W + 60, ARENA_H + 60);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#ffd166';
  c.font = 'bold 64px Verdana, sans-serif';
  c.fillText('EMBERFALL', ARENA_W / 2, 170);
  c.fillStyle = '#ffffff';
  c.font = 'bold 18px Verdana, sans-serif';
  c.fillText('DEFEND THE LAST LIGHTHOUSE', ARENA_W / 2, 218);
  c.fillStyle = '#9fb4d8';
  c.font = '15px Verdana, sans-serif';
  c.fillText('WASD / ARROWS — move      MOUSE — aim      CLICK / SPACE — shoot', ARENA_W / 2, 268);
  c.fillText('P — pause      R — restart      M — mute', ARENA_W / 2, 292);
  c.fillText('Wisps that touch the lighthouse cost a LIGHT. Lose all three and the dark wins.', ARENA_W / 2, 322);
  const blink = 0.6 + 0.4 * Math.sin(s.clock * 4);
  c.globalAlpha = blink;
  c.fillStyle = '#ffffff';
  c.font = 'bold 17px Verdana, sans-serif';
  c.fillText('CLICK OR PRESS ENTER TO BEGIN', ARENA_W / 2, 380);
  c.globalAlpha = 1;
  if (s.best > 0) {
    c.fillStyle = '#ffd166';
    c.font = 'bold 15px Verdana, sans-serif';
    c.fillText('BEST SCORE ' + s.best, ARENA_W / 2, 414);
  }
}

function drawPaused(c, s) {
  c.fillStyle = 'rgba(4, 6, 15, 0.6)';
  c.fillRect(-30, -30, ARENA_W + 60, ARENA_H + 60);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#ffffff';
  c.font = 'bold 44px Verdana, sans-serif';
  c.fillText('PAUSED', ARENA_W / 2, ARENA_H / 2 - 12);
  c.fillStyle = '#9fb4d8';
  c.font = '15px Verdana, sans-serif';
  c.fillText('P TO RESUME  ·  R TO RESTART', ARENA_W / 2, ARENA_H / 2 + 30);
}

function drawOver(c, s) {
  c.fillStyle = 'rgba(4, 6, 15, 0.78)';
  c.fillRect(-30, -30, ARENA_W + 60, ARENA_H + 60);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#ff5d73';
  c.font = 'bold 44px Verdana, sans-serif';
  c.fillText('THE LIGHT HAS FALLEN', ARENA_W / 2, 150);
  c.fillStyle = '#9fb4d8';
  c.font = '15px Verdana, sans-serif';
  c.fillText('brought down by ' + (s.deathBy || 'the dark'), ARENA_W / 2, 190);
  const acc = s.shots > 0 ? Math.round((s.hits / s.shots) * 100) : 0;
  const rows = [
    ['SCORE', String(s.finalScore)],
    ['WAVE REACHED', String(Math.max(1, s.finalWave))],
    ['TIME SURVIVED', fmtTime(s.finalTime)],
    ['KILLS', String(s.kills)],
    ['BEST COMBO', 'x' + s.bestCombo],
    ['ACCURACY', acc + '%'],
    ['GLOBS POPPED', String(s.globsPopped)],
  ];
  c.font = 'bold 16px Verdana, sans-serif';
  rows.forEach(([label, value], i) => {
    const y = 232 + i * 26;
    c.fillStyle = '#9fb4d8';
    c.textAlign = 'right';
    c.fillText(label, ARENA_W / 2 - 12, y);
    c.fillStyle = '#ffffff';
    c.textAlign = 'left';
    c.fillText(value, ARENA_W / 2 + 12, y);
  });
  c.textAlign = 'center';
  c.fillStyle = '#ffd166';
  c.font = 'bold 18px Verdana, sans-serif';
  c.fillText('BEST SCORE ' + Math.max(s.best, s.finalScore), ARENA_W / 2, 440);
  if (s.newBest) {
    c.fillStyle = '#7cfc9a';
    c.font = 'bold 16px Verdana, sans-serif';
    c.fillText('★ NEW BEST ★', ARENA_W / 2, 466);
  }
  const blink = 0.6 + 0.4 * Math.sin(s.clock * 4);
  c.globalAlpha = blink;
  c.fillStyle = '#ffffff';
  c.font = 'bold 16px Verdana, sans-serif';
  c.fillText('PRESS R TO PLAY AGAIN', ARENA_W / 2, 506);
  c.globalAlpha = 1;
}

export function drawScene(c, s) {
  c.save();
  if (s.shakeLeft > 0) {
    const m = s.shakeMag * Math.min(1, s.shakeLeft * 3);
    c.translate((Math.random() * 2 - 1) * m, (Math.random() * 2 - 1) * m);
  }
  drawSky(c, s);
  drawDrops(c, s);
  drawLighthouse(c, s);
  drawFoes(c, s);
  drawKeeper(c, s);
  drawShots(c, s);
  drawParticles(c, s);
  if (s.phase !== 'title') drawHud(c, s);
  if (s.bannerLeft > 0 && s.banner) drawBanner(c, s);
  const prompt = onboardPrompt(s);
  if (prompt) drawOnboard(c, s, prompt);
  if (s.phase === 'title') drawTitle(c, s);
  else if (s.phase === 'paused') drawPaused(c, s);
  else if (s.phase === 'over') drawOver(c, s);
  if (s.damageFlash > 0) {
    c.fillStyle = 'rgba(255, 60, 70, ' + Math.min(0.35, s.damageFlash * 0.4).toFixed(3) + ')';
    c.fillRect(-30, -30, ARENA_W + 60, ARENA_H + 60);
  }
  c.restore();
}
