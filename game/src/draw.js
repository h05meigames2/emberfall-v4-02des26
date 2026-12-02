// EMBERFALL v4 — all canvas drawing.
// One job: turn a state snapshot into one frame. No rules, no input, no
// sound here; every number comes from config.js or the state itself. v4
// adds a three-layer parallax sky, debris chunks, telegraph warnings for
// the dasher's lunge and the boss's attacks, an onboarding strip, a pause
// screen, and a game-over screen with a saved best score.

import {
  ARENA_W, ARENA_H, LIGHTHOUSE_X, LIGHTHOUSE_Y, LIGHTHOUSE_R,
  PALETTE, ENEMY_TYPES, PICKUP_TYPES, SCORING, LIGHTS, KEEPER, SPITTER,
} from './config.js';
import { onboardPrompt } from './state.js';

const KEEPER_R = KEEPER.radius;

const FONT = '"Segoe UI", Verdana, sans-serif';

function circle(c, x, y, r) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

function ring(c, x, y, r, width) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.lineWidth = width;
  c.stroke();
}

function text(c, str, x, y, size, color, weight, align) {
  c.font = (weight || 'bold') + ' ' + size + 'px ' + FONT;
  c.fillStyle = color;
  c.textAlign = align || 'center';
  c.textBaseline = 'middle';
  c.fillText(str, x, y);
}

function poly(c, pts) {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
  c.fill();
}

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const sec = Math.floor(t % 60);
  return m + ':' + String(sec).padStart(2, '0');
}

// --- backdrop -------------------------------------------------------------

function paintSky(c, s) {
  const grad = c.createLinearGradient(0, 0, 0, ARENA_H);
  grad.addColorStop(0, PALETTE.bg);
  grad.addColorStop(0.6, PALETTE.deep);
  grad.addColorStop(1, '#0a0618');
  c.fillStyle = grad;
  c.fillRect(0, 0, ARENA_W, ARENA_H);
  // Nebula blobs, drifting almost imperceptibly.
  for (const neb of s.sky.nebulae) {
    const nx = ((neb.x + s.clock * 2) % (ARENA_W + 2 * neb.r)) - neb.r;
    const blob = c.createRadialGradient(nx, neb.y, 10, nx, neb.y, neb.r);
    blob.addColorStop(0, neb.color);
    blob.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = blob;
    c.fillRect(nx - neb.r, neb.y - neb.r, neb.r * 2, neb.r * 2);
  }
  // Three parallax star layers: near stars slide fastest.
  for (const layer of s.sky.layers) {
    const w = ARENA_W + 40;
    for (const star of layer.stars) {
      const sx = (((star.x + s.clock * layer.depth) % w) + w) % w - 20;
      const tw = 0.3 + 0.7 * Math.abs(Math.sin(s.clock * star.rate + star.phase));
      c.globalAlpha = tw * 0.85;
      c.fillStyle = PALETTE.star;
      circle(c, sx, star.y, star.r);
    }
  }
  c.globalAlpha = 1;
}

function paintDangerZone(c, s) {
  // The close-call ring: kills inside it pay +50. It breathes slowly.
  const pulse = 0.10 + 0.06 * Math.sin(s.clock * 2.1);
  c.save();
  c.strokeStyle = 'rgba(255, 90, 60, ' + pulse.toFixed(3) + ')';
  c.setLineDash([10, 14]);
  c.lineDashOffset = -s.clock * 22;
  ring(c, LIGHTHOUSE_X, LIGHTHOUSE_Y, SCORING.closeCallRadius, 2);
  c.restore();
  const glow = c.createRadialGradient(
    LIGHTHOUSE_X, LIGHTHOUSE_Y, 10, LIGHTHOUSE_X, LIGHTHOUSE_Y, 210,
  );
  glow.addColorStop(0, 'rgba(255, 214, 120, 0.14)');
  glow.addColorStop(1, 'rgba(255, 214, 120, 0)');
  c.fillStyle = glow;
  c.fillRect(LIGHTHOUSE_X - 210, LIGHTHOUSE_Y - 210, 420, 420);
}

// --- lighthouse -----------------------------------------------------------

function paintTower(c, s) {
  const lx = LIGHTHOUSE_X;
  const ly = LIGHTHOUSE_Y;
  const flick = 0.75 + 0.25 * Math.sin(s.clock * 7.3);

  // Rotating beam: two soft wedges sweeping the dark.
  c.save();
  c.translate(lx, ly - 108);
  const beamAng = s.clock * 0.65;
  for (const side of [0, Math.PI]) {
    c.save();
    c.rotate(beamAng + side);
    const beam = c.createLinearGradient(0, 0, 430, 0);
    beam.addColorStop(0, 'rgba(255, 233, 168, ' + (0.20 * flick).toFixed(3) + ')');
    beam.addColorStop(1, 'rgba(255, 233, 168, 0)');
    c.fillStyle = beam;
    c.beginPath();
    c.moveTo(0, -7);
    c.lineTo(430, -52);
    c.lineTo(430, 52);
    c.lineTo(0, 7);
    c.closePath();
    c.fill();
    c.restore();
  }
  c.restore();

  // Rocky base.
  c.fillStyle = '#1b2138';
  c.beginPath();
  c.ellipse(lx, ly + LIGHTHOUSE_R - 4, LIGHTHOUSE_R + 16, 20, 0, Math.PI, 0);
  c.fill();

  // Tower body: warm stone, tapering upward, with two dark bands.
  c.fillStyle = '#e8d9b0';
  poly(c, [
    [lx - 26, ly + LIGHTHOUSE_R - 6],
    [lx + 26, ly + LIGHTHOUSE_R - 6],
    [lx + 15, ly - 78],
    [lx - 15, ly - 78],
  ]);
  c.fillStyle = '#c9403a';
  c.fillRect(lx - 22, ly - 34, 44, 12);
  c.fillRect(lx - 18, ly - 62, 36, 10);

  // Gallery + lamp room.
  c.fillStyle = '#2a3352';
  c.fillRect(lx - 21, ly - 96, 42, 20);
  const lamp = c.createRadialGradient(lx, ly - 106, 2, lx, ly - 106, 34);
  lamp.addColorStop(0, 'rgba(255, 240, 180, ' + (0.95 * flick).toFixed(3) + ')');
  lamp.addColorStop(0.4, 'rgba(255, 200, 90, 0.55)');
  lamp.addColorStop(1, 'rgba(255, 200, 90, 0)');
  c.fillStyle = lamp;
  circle(c, lx, ly - 106, 34);
  c.fillStyle = '#ffe9a8';
  circle(c, lx, ly - 106, 9);
  // Roof cap.
  c.fillStyle = '#c9403a';
  poly(c, [[lx - 24, ly - 96], [lx + 24, ly - 96], [lx, ly - 116]]);

  // Shield dome while the lighthouse is protected.
  if (s.shieldLeft > 0) {
    c.strokeStyle = 'rgba(77, 216, 255, ' + (0.5 + 0.3 * Math.sin(s.clock * 5)).toFixed(3) + ')';
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(lx, ly, LIGHTHOUSE_R + 18, Math.PI, 0);
    c.stroke();
  }
}

// --- keeper ---------------------------------------------------------------

function paintKeeper(c, s) {
  const k = s.keeper;
  // Motion trail.
  for (let i = k.trail.length - 1; i >= 1; i--) {
    const p = k.trail[i];
    c.globalAlpha = 0.16 * (1 - i / k.trail.length);
    c.fillStyle = '#8fd0ff';
    circle(c, p.x, p.y, KEEPER_R * (1 - i / k.trail.length * 0.5));
  }
  c.globalAlpha = 1;

  // Cloak: a hooded circle with a lantern dot, gun barrel toward the aim.
  const nx = Math.cos(k.aim);
  const ny = Math.sin(k.aim);
  c.strokeStyle = '#dfe9ff';
  c.lineWidth = 5;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(k.x + nx * 10, k.y + ny * 10);
  c.lineTo(k.x + nx * 24, k.y + ny * 24);
  c.stroke();
  const body = c.createRadialGradient(k.x - 4, k.y - 5, 2, k.x, k.y, KEEPER_R + 2);
  body.addColorStop(0, '#7fb2ff');
  body.addColorStop(1, '#2c4a8f');
  c.fillStyle = body;
  circle(c, k.x, k.y, KEEPER_R);
  c.fillStyle = '#ffe9a8';
  circle(c, k.x + nx * 5, k.y + ny * 5, 3.5);
  if (s.shieldLeft > 0) {
    c.strokeStyle = 'rgba(77, 216, 255, 0.85)';
    ring(c, k.x, k.y, KEEPER_R + 9 + Math.sin(s.clock * 5) * 2, 2.5);
  }
  if (s.rapidLeft > 0) {
    c.strokeStyle = 'rgba(255, 225, 77, 0.9)';
    ring(c, k.x, k.y, KEEPER_R + 4, 1.5);
  }
  if (s.spreadLeft > 0) {
    c.strokeStyle = 'rgba(255, 157, 46, 0.9)';
    ring(c, k.x, k.y, KEEPER_R + 13 + Math.sin(s.clock * 5) * 2, 1.5);
  }
  if (s.magnetLeft > 0) {
    c.strokeStyle = 'rgba(200, 107, 255, 0.55)';
    c.setLineDash([4, 6]);
    ring(c, k.x, k.y, 42, 1.5);
    c.setLineDash([]);
  }
}

// --- foes -----------------------------------------------------------------

function paintFoe(c, s, foe) {
  const def = ENEMY_TYPES[foe.kind];
  const age = s.clock - foe.born;
  const grow = age < 0.35 ? 0.4 + 0.6 * (age / 0.35) : 1;
  const r = foe.radius * grow;
  const x = foe.x;
  const y = foe.y;
  const flick = 1 + 0.12 * Math.sin(s.clock * 9 + foe.wobble);
  const ang = Math.atan2(LIGHTHOUSE_Y - y, LIGHTHOUSE_X - x);

  // Dasher wind-up telegraph: a dashed red line to the tower, flashing.
  if (foe.kind === 'dasher' && foe.mode === 'windup') {
    const blink = 0.35 + 0.4 * Math.abs(Math.sin(s.clock * 18));
    c.save();
    c.strokeStyle = 'rgba(255, 60, 40, ' + blink.toFixed(3) + ')';
    c.lineWidth = 2;
    c.setLineDash([8, 8]);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(LIGHTHOUSE_X, LIGHTHOUSE_Y);
    c.stroke();
    c.restore();
    text(c, '!', x, y - r - 14, 16, '#ff3b30', 'bold');
  }

  c.save();
  c.translate(x, y);
  if (foe.kind === 'ember') {
    // Teardrop flame leaning toward the tower.
    c.rotate(ang);
    c.fillStyle = def.color;
    c.beginPath();
    c.moveTo(r * 1.25, 0);
    c.quadraticCurveTo(0, -r, -r * 0.8, 0);
    c.quadraticCurveTo(0, r, r * 1.25, 0);
    c.fill();
    c.fillStyle = def.core;
    circle(c, r * 0.2, 0, r * 0.45);
  } else if (foe.kind === 'dart') {
    // Slim teal arrowhead.
    c.rotate(ang);
    c.fillStyle = def.color;
    poly(c, [[r * 1.5, 0], [-r * 0.9, -r * 0.75], [-r * 0.4, 0], [-r * 0.9, r * 0.75]]);
    c.fillStyle = def.core;
    circle(c, r * 0.3, 0, r * 0.32);
  } else if (foe.kind === 'dasher') {
    // Orange diamond, stretched along its run, with speed lines.
    c.rotate(ang);
    const stretch = foe.mode === 'dash' ? 1.6 : 1.25;
    c.fillStyle = def.color;
    poly(c, [[r * stretch, 0], [0, -r * 0.7], [-r * 0.9, 0], [0, r * 0.7]]);
    c.fillStyle = def.core;
    circle(c, r * 0.25, 0, r * 0.4);
    c.strokeStyle = 'rgba(255, 157, 46, 0.6)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-r * 1.1, -r * 0.4);
    c.lineTo(-r * 1.9, -r * 0.4);
    c.moveTo(-r * 1.1, r * 0.4);
    c.lineTo(-r * 1.9, r * 0.4);
    c.stroke();
  } else if (foe.kind === 'wisp') {
    // Round ember with a wavy halo and two dark eyes.
    c.fillStyle = def.color;
    circle(c, 0, 0, r * flick);
    c.strokeStyle = def.color;
    c.globalAlpha = 0.5;
    ring(c, 0, 0, r * 1.25, 1.5);
    c.globalAlpha = 1;
    c.fillStyle = def.core;
    circle(c, 0, 0, r * 0.55);
    c.fillStyle = '#3a0d08';
    circle(c, -r * 0.22, -r * 0.1, r * 0.12);
    circle(c, r * 0.22, -r * 0.1, r * 0.12);
  } else if (foe.kind === 'splitter') {
    // Blue orb cracked down the middle — it pops into two embers.
    c.fillStyle = def.color;
    circle(c, 0, 0, r);
    c.strokeStyle = def.core;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, -r * 0.8);
    c.lineTo(-r * 0.25, 0);
    c.lineTo(r * 0.2, r * 0.4);
    c.lineTo(0, r * 0.85);
    c.stroke();
    c.fillStyle = def.core;
    circle(c, -r * 0.4, -r * 0.35, r * 0.2);
    circle(c, r * 0.4, r * 0.3, r * 0.2);
  } else if (foe.kind === 'spitter') {
    // Green blob with a swollen spit sac that pulses before it fires.
    const sac = 1 + 0.25 * Math.sin(s.clock * 6 + foe.wobble);
    c.fillStyle = def.color;
    circle(c, 0, 0, r);
    c.fillStyle = '#d8ff9e';
    circle(c, Math.cos(ang) * r * 0.3, Math.sin(ang) * r * 0.3, r * 0.45 * sac);
    c.fillStyle = '#2b3d08';
    circle(c, -r * 0.25, -r * 0.2, r * 0.13);
    circle(c, r * 0.25, -r * 0.2, r * 0.13);
    // Spit timer ring: full when it is about to lob a glob.
    const frac = 1 - Math.max(0, foe.spitIn) / SPITTER.spitGap;
    c.strokeStyle = 'rgba(164, 255, 94, 0.8)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    c.stroke();
  } else if (foe.kind === 'brute') {
    // Heavy purple hex with a glowing core.
    c.fillStyle = def.color;
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.fill();
    c.fillStyle = def.core;
    circle(c, 0, 0, r * 0.4);
    c.strokeStyle = 'rgba(20, 4, 30, 0.7)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-r * 0.6, -r * 0.2);
    c.lineTo(-r * 0.1, r * 0.3);
    c.lineTo(r * 0.5, -r * 0.4);
    c.stroke();
  } else if (foe.kind === 'pyre') {
    // The Pyre Lord: big crowned flame with horns and a molten core.
    c.fillStyle = def.color;
    c.beginPath();
    c.moveTo(0, -r * 1.15);
    c.quadraticCurveTo(r * 0.9, -r * 0.5, r * 0.85, r * 0.25);
    c.quadraticCurveTo(r * 0.5, r * 0.95, 0, r * 0.95);
    c.quadraticCurveTo(-r * 0.5, r * 0.95, -r * 0.85, r * 0.25);
    c.quadraticCurveTo(-r * 0.9, -r * 0.5, 0, -r * 1.15);
    c.fill();
    // Crown spikes.
    c.fillStyle = '#ffd9c4';
    for (const sx of [-0.62, -0.22, 0.22, 0.62]) {
      poly(c, [[sx * r - 5, -r * 0.72], [sx * r + 5, -r * 0.72], [sx * r, -r * 1.08]]);
    }
    // Horns.
    c.strokeStyle = '#ffd9c4';
    c.lineWidth = 5;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-r * 0.55, -r * 0.55);
    c.quadraticCurveTo(-r * 1.15, -r * 0.9, -r * 1.05, -r * 1.35);
    c.moveTo(r * 0.55, -r * 0.55);
    c.quadraticCurveTo(r * 1.15, -r * 0.9, r * 1.05, -r * 1.35);
    c.stroke();
    c.fillStyle = def.core;
    circle(c, 0, r * 0.1, r * 0.38);
    c.fillStyle = '#2b0202';
    circle(c, -r * 0.3, -r * 0.15, r * 0.11);
    circle(c, r * 0.3, -r * 0.15, r * 0.11);
  }
  c.restore();

  // Hit flash: a white veil right after a shot lands.
  if (foe.flash > 0) {
    c.globalAlpha = Math.min(0.85, foe.flash * 6);
    c.fillStyle = '#ffffff';
    circle(c, x, y, r);
    c.globalAlpha = 1;
  }

  // Boss telegraph: a pulsing red ring + the attack name above the Lord.
  if (foe.kind === 'pyre' && foe.telegraph) {
    const blink = 0.4 + 0.45 * Math.abs(Math.sin(s.clock * 14));
    c.save();
    c.strokeStyle = 'rgba(255, 46, 99, ' + blink.toFixed(3) + ')';
    c.lineWidth = 3;
    c.setLineDash([12, 8]);
    ring(c, x, y, r + 22 + Math.sin(s.clock * 14) * 4, 3);
    c.restore();
    const name = foe.telegraph.kind === 'volley' ? 'EMBER VOLLEY!' : 'SUMMON RING!';
    text(c, name, x, y - r - 34, 15, '#ff2e63', 'bold');
  }

  // Boss health arc above the Lord.
  if (foe.kind === 'pyre') {
    c.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    c.lineWidth = 5;
    c.beginPath();
    c.arc(x, y, r + 12, -Math.PI * 0.85, Math.PI * 0.15);
    c.stroke();
    c.strokeStyle = '#ff2e63';
    c.beginPath();
    c.arc(x, y, r + 12, -Math.PI * 0.85,
      -Math.PI * 0.85 + Math.PI * (foe.hp / foe.maxHp));
    c.stroke();
  }

  // Wounded foes show a sliver of health (brutes and the Lord are the ones
  // that survive more than one hit).
  if (foe.maxHp > 2 && foe.hp < foe.maxHp && foe.kind !== 'pyre') {
    c.fillStyle = 'rgba(255, 255, 255, 0.25)';
    c.fillRect(x - 14, y - r - 10, 28, 3);
    c.fillStyle = '#ff5e7a';
    c.fillRect(x - 14, y - r - 10, 28 * (foe.hp / foe.maxHp), 3);
  }
}

// --- shots, drops, particles ----------------------------------------------

function paintShots(c, s) {
  for (const shot of s.shotsFired) {
    c.fillStyle = 'rgba(255, 233, 168, 0.35)';
    circle(c, shot.x, shot.y, shot.r + 4);
    c.fillStyle = '#fff3c4';
    circle(c, shot.x, shot.y, shot.r);
  }
}

function paintFoeShots(c, s) {
  for (const shot of s.foeShots) {
    if (shot.kind === 'glob') {
      c.fillStyle = 'rgba(164, 255, 94, 0.35)';
      circle(c, shot.x, shot.y, shot.r + 4);
      c.fillStyle = '#a4ff5e';
      circle(c, shot.x, shot.y, shot.r);
      c.fillStyle = '#2b3d08';
      circle(c, shot.x - 2, shot.y - 2, 2);
    } else {
      // Fireball: hot core, angry rim, trailing flicker.
      c.fillStyle = 'rgba(255, 46, 99, 0.35)';
      circle(c, shot.x, shot.y, shot.r + 6);
      c.fillStyle = '#ff2e63';
      circle(c, shot.x, shot.y, shot.r);
      c.fillStyle = '#ffe9a8';
      circle(c, shot.x, shot.y, shot.r * 0.45);
    }
  }
}

function paintDrops(c, s) {
  for (const drop of s.drops) {
    const def = PICKUP_TYPES[drop.kind];
    const bob = Math.sin(s.clock * 3 + drop.x) * 3;
    const y = drop.y + bob;
    // Light pillar telegraphing the pickup.
    const pillar = c.createLinearGradient(0, y - 84, 0, y);
    pillar.addColorStop(0, 'rgba(255, 255, 255, 0)');
    pillar.addColorStop(1, def.color);
    c.globalAlpha = 0.28 + 0.10 * Math.sin(s.clock * 4);
    c.fillStyle = pillar;
    c.fillRect(drop.x - 3, y - 84, 6, 84);
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(5, 6, 15, 0.85)';
    circle(c, drop.x, y, def.radius + 2);
    c.strokeStyle = def.color;
    ring(c, drop.x, y, def.radius + 2, 2);
    text(c, def.text, drop.x, y + 1, 15, def.color, 'bold');
    text(c, def.word, drop.x, y + def.radius + 14, 10, def.color, 'bold');
  }
}

function paintParticles(c, s) {
  for (const spark of s.sparks) {
    const a = Math.max(0, spark.left / spark.life);
    c.globalAlpha = a;
    c.strokeStyle = spark.color;
    ring(c, spark.x, spark.y, spark.r, 3);
    c.globalAlpha = a * 0.5;
    ring(c, spark.x, spark.y, spark.r * 0.6, 1.5);
  }
  c.globalAlpha = 1;
  for (const d of s.debris) {
    c.globalAlpha = Math.max(0, d.left / d.life);
    c.fillStyle = d.color;
    circle(c, d.x, d.y, d.r);
  }
  c.globalAlpha = 1;
  for (const f of s.floats) {
    c.globalAlpha = Math.max(0, f.left / f.life);
    text(c, f.text, f.x, f.y, f.size || 15, f.color, 'bold');
  }
  c.globalAlpha = 1;
}

// --- HUD ------------------------------------------------------------------

function paintFlame(c, x, y, r, lit) {
  c.save();
  c.translate(x, y);
  c.fillStyle = lit ? '#ffb347' : 'rgba(143, 163, 204, 0.3)';
  c.beginPath();
  c.moveTo(0, -r);
  c.quadraticCurveTo(r * 0.9, -r * 0.2, r * 0.7, r * 0.4);
  c.quadraticCurveTo(r * 0.3, r, 0, r);
  c.quadraticCurveTo(-r * 0.3, r, -r * 0.7, r * 0.4);
  c.quadraticCurveTo(-r * 0.9, -r * 0.2, 0, -r);
  c.fill();
  if (lit) {
    c.fillStyle = '#fff3c4';
    circle(c, 0, r * 0.25, r * 0.35);
  }
  c.restore();
}

function paintHud(c, s) {
  // Score, top centre.
  text(c, 'SCORE', ARENA_W / 2, 22, 11, PALETTE.dim, 'bold');
  text(c, String(s.score), ARENA_W / 2, 48, 30, PALETTE.score, 'bold');
  // Combo chain under the score: big multiplier + draining timer bar.
  if (s.combo >= 2) {
    const w = 120;
    const frac = Math.max(0, s.comboLeft / SCORING.comboWindow);
    const big = s.combo >= 5;
    text(c, 'COMBO x' + s.combo, ARENA_W / 2, 74, big ? 18 : 14, big ? '#ffe14d' : '#7dff9e', 'bold');
    c.fillStyle = 'rgba(125, 255, 158, 0.25)';
    c.fillRect(ARENA_W / 2 - w / 2, 84, w, 4);
    c.fillStyle = s.combo >= 5 ? '#ffe14d' : '#7dff9e';
    c.fillRect(ARENA_W / 2 - w / 2, 84, w * frac, 4);
  }
  // Boss bar under the score while the Lord lives.
  const lord = s.foes.find((f) => f.kind === 'pyre');
  if (lord) {
    const bw = 260;
    const bx = ARENA_W / 2 - bw / 2;
    const by = s.combo >= 2 ? 102 : 78;
    text(c, 'PYRE LORD', ARENA_W / 2, by - 8, 11, '#ff5e7a', 'bold');
    c.fillStyle = 'rgba(255, 255, 255, 0.18)';
    c.fillRect(bx, by, bw, 8);
    c.fillStyle = '#ff2e63';
    c.fillRect(bx, by, bw * Math.max(0, lord.hp / lord.maxHp), 8);
  }
  // Lights, top left — one flame per light, dim slots for the missing.
  text(c, 'LIGHTS', 24, 22, 11, PALETTE.dim, 'bold', 'left');
  for (let i = 0; i < LIGHTS.max; i++) {
    paintFlame(c, 34 + i * 26, 48, 11, i < s.lights);
  }
  // Active power-up timers under the lights.
  let ty = 74;
  const timers = [
    ['SHIELD', s.shieldLeft, '#4dd8ff'],
    ['RAPID', s.rapidLeft, '#ffe14d'],
    ['SPREAD', s.spreadLeft, '#ff9d2e'],
    ['MAGNET', s.magnetLeft, '#c86bff'],
  ];
  for (const [word, left, color] of timers) {
    if (left > 0) {
      text(c, word + ' ' + Math.ceil(left) + 's', 24, ty, 12, color, 'bold', 'left');
      ty += 18;
    }
  }
  // Wave, top right.
  text(c, 'WAVE', ARENA_W - 24, 22, 11, PALETTE.dim, 'bold', 'right');
  text(c, String(Math.max(1, s.wave)), ARENA_W - 24, 48, 30, '#ffffff', 'bold', 'right');
  text(c, s.kills + ' KILLS', ARENA_W - 24, 74, 11, PALETTE.dim, 'bold', 'right');
  if (s.best > 0) text(c, 'BEST ' + s.best, ARENA_W - 24, 92, 11, PALETTE.dim, 'bold', 'right');
}

function paintBanner(c, s) {
  if (s.bannerLeft <= 0 || !s.banner) return;
  c.globalAlpha = Math.min(1, s.bannerLeft);
  text(c, s.banner, ARENA_W / 2, 150, 30, PALETTE.score, 'bold');
  c.globalAlpha = 1;
}

function paintOnboarding(c, s) {
  const prompt = onboardPrompt(s);
  if (!prompt) return;
  const step = s.clock < 5 ? 1 : s.clock < 10 ? 2 : s.clock < 15 ? 3 : 4;
  const y = ARENA_H - 56;
  c.fillStyle = 'rgba(5, 6, 15, 0.72)';
  c.fillRect(ARENA_W / 2 - 260, y - 26, 520, 52);
  c.strokeStyle = 'rgba(205, 216, 255, 0.35)';
  c.lineWidth = 1;
  c.strokeRect(ARENA_W / 2 - 260, y - 26, 520, 52);
  text(c, prompt.key + ' — ' + prompt.text, ARENA_W / 2, y - 8, 14, '#ffe9a8', 'bold');
  text(c, prompt.sub, ARENA_W / 2, y + 12, 11, PALETTE.dim, 'normal');
  // Progress dots: four steps, the current one lit.
  for (let i = 1; i <= 4; i++) {
    c.fillStyle = i <= step ? '#7dff9e' : 'rgba(143, 163, 204, 0.35)';
    circle(c, ARENA_W / 2 - 30 + (i - 1) * 20, y + 24 - 8, 3);
  }
}

// --- screens ---------------------------------------------------------------

function paintTitle(c, s) {
  c.fillStyle = 'rgba(5, 6, 15, 0.45)';
  c.fillRect(0, 0, ARENA_W, ARENA_H);
  text(c, 'EMBERFALL', ARENA_W / 2, 108, 64, PALETTE.score, 'bold');
  text(c, 'DEFEND THE LAST LIGHTHOUSE', ARENA_W / 2, 152, 16, '#cdd8ff', 'bold');
  text(c, 'Fire wisps swarm in from the dark to swallow its light.', ARENA_W / 2, 184, 14, PALETTE.dim, 'normal');
  text(c, 'Hold the line. Chain your kills. Keep the flame alive.', ARENA_W / 2, 206, 14, PALETTE.dim, 'normal');

  // How-to box.
  const bx = ARENA_W / 2 - 250;
  const by = 236;
  c.fillStyle = 'rgba(10, 16, 48, 0.85)';
  c.fillRect(bx, by, 500, 196);
  c.strokeStyle = 'rgba(205, 216, 255, 0.35)';
  c.lineWidth = 1;
  c.strokeRect(bx, by, 500, 196);
  text(c, 'HOW TO PLAY', ARENA_W / 2, by + 22, 13, PALETTE.score, 'bold');
  const lines = [
    ['MOVE', 'WASD / ARROW KEYS'],
    ['AIM', 'MOUSE'],
    ['SHOOT', 'CLICK / HOLD'],
    ['KEYBOARD ONLY', 'ARROWS AIM + SPACE SHOOTS'],
    ['PAUSE', 'P / ESC      ·      MUTE: M'],
    ['RESTART', 'R'],
  ];
  lines.forEach((row, i) => {
    text(c, row[0], bx + 24, by + 52 + i * 26, 12, '#7dff9e', 'bold', 'left');
    text(c, row[1], bx + 190, by + 52 + i * 26, 12, '#cdd8ff', 'normal', 'left');
  });

  const blink = 0.55 + 0.45 * Math.sin(s.clock * 4);
  c.globalAlpha = blink;
  text(c, 'CLICK OR PRESS ENTER TO START', ARENA_W / 2, 468, 16, '#ffffff', 'bold');
  c.globalAlpha = 1;
  text(c, 'Embers 100 · Darts 120 · Dashers 180 · Wisps 150 · Splitters 250 · Spitters 200 · Brutes 400 · Pyre Lord 2000', ARENA_W / 2, 500, 11, PALETTE.dim, 'normal');
  text(c, 'Kills chained within 2.5s multiply up to x8  ·  kills near the tower pay CLOSE CALL +50', ARENA_W / 2, 522, 11, PALETTE.dim, 'normal');
  text(c, 'Elites drop power-ups: SHIELD · RAPID FIRE · SPREAD SHOT · MAGNET · +1 LIGHT', ARENA_W / 2, 544, 11, PALETTE.dim, 'normal');
  if (s.best > 0) text(c, 'BEST SCORE ' + s.best, ARENA_W / 2, 572, 12, '#ffe9a8', 'bold');
}

function paintPaused(c, s) {
  c.fillStyle = 'rgba(5, 6, 15, 0.68)';
  c.fillRect(0, 0, ARENA_W, ARENA_H);
  text(c, 'PAUSED', ARENA_W / 2, 220, 44, '#ffffff', 'bold');
  text(c, 'SCORE ' + s.score + '   ·   WAVE ' + s.wave + '   ·   LIGHTS ' + s.lights, ARENA_W / 2, 268, 15, PALETTE.dim, 'bold');
  const blink = 0.55 + 0.45 * Math.sin(s.clock * 4);
  c.globalAlpha = blink;
  text(c, 'PRESS P OR ESC TO RESUME', ARENA_W / 2, 320, 16, '#ffffff', 'bold');
  c.globalAlpha = 1;
  text(c, 'R restarts the run  ·  M mutes', ARENA_W / 2, 356, 12, PALETTE.dim, 'normal');
}

function paintGameOver(c, s) {
  c.fillStyle = 'rgba(5, 6, 15, 0.72)';
  c.fillRect(0, 0, ARENA_W, ARENA_H);
  text(c, 'THE LIGHT HAS FALLEN', ARENA_W / 2, 108, 40, '#ff5e7a', 'bold');
  const cause = s.deathBy ? 'swallowed by ' + s.deathBy.toUpperCase() : 'swallowed by the dark';
  text(c, cause, ARENA_W / 2, 148, 16, PALETTE.dim, 'normal');
  text(c, 'FINAL SCORE', ARENA_W / 2, 198, 13, PALETTE.dim, 'bold');
  text(c, String(s.finalScore), ARENA_W / 2, 240, 52, PALETTE.score, 'bold');
  if (s.newBest) {
    const pulse = 0.7 + 0.3 * Math.sin(s.clock * 5);
    c.globalAlpha = pulse;
    text(c, '★ NEW BEST SCORE ★', ARENA_W / 2, 282, 16, '#ffe14d', 'bold');
    c.globalAlpha = 1;
  } else if (s.best > 0) {
    text(c, 'BEST ' + s.best, ARENA_W / 2, 282, 13, PALETTE.dim, 'bold');
  }

  const acc = s.shots > 0 ? Math.round((s.hits / s.shots) * 100) : 0;
  const rows = [
    ['WAVE REACHED', String(Math.max(1, s.finalWave))],
    ['TIME SURVIVED', fmtTime(s.finalTime)],
    ['KILLS', String(s.kills)],
    ['BEST COMBO', 'x' + s.bestCombo],
    ['GLOBS POPPED', String(s.globsPopped)],
    ['ACCURACY', acc + '%  (' + s.hits + '/' + s.shots + ')'],
  ];
  rows.forEach((row, i) => {
    const y = 322 + i * 28;
    text(c, row[0], ARENA_W / 2 - 130, y, 14, PALETTE.dim, 'bold', 'left');
    text(c, row[1], ARENA_W / 2 + 130, y, 14, '#ffffff', 'bold', 'right');
  });

  const blink = 0.55 + 0.45 * Math.sin(s.clock * 4);
  c.globalAlpha = blink;
  text(c, 'PRESS R TO PLAY AGAIN', ARENA_W / 2, 516, 16, '#ffffff', 'bold');
  c.globalAlpha = 1;
}

// --- main -----------------------------------------------------------------

export function drawScene(c, s) {
  c.save();
  if (s.shakeLeft > 0) {
    const mag = (s.shakeMag || 8) * (s.shakeLeft / 0.55);
    c.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }
  paintSky(c, s);
  paintDangerZone(c, s);
  paintTower(c, s);
  if (s.phase !== 'title') {
    paintDrops(c, s);
    for (const foe of s.foes) paintFoe(c, s, foe);
    paintFoeShots(c, s);
    paintShots(c, s);
    if (s.phase === 'playing' || s.phase === 'paused' || s.phase === 'over') paintKeeper(c, s);
    paintParticles(c, s);
  }
  if (s.phase === 'playing') {
    paintHud(c, s);
    paintBanner(c, s);
    paintOnboarding(c, s);
  } else if (s.phase === 'paused') {
    paintHud(c, s);
    paintPaused(c, s);
  } else if (s.phase === 'title') {
    paintTitle(c, s);
  } else if (s.phase === 'over') {
    paintHud(c, s);
    paintGameOver(c, s);
  }
  c.restore();

  // Damage flash: a red veil over everything, fading fast.
  if (s.damageFlash > 0) {
    c.fillStyle = 'rgba(255, 40, 30, ' + (s.damageFlash * 0.35).toFixed(3) + ')';
    c.fillRect(0, 0, ARENA_W, ARENA_H);
  }
}
