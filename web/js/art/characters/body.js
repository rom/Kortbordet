// Body painter: torso + outfits (cached), necklaces, capes, arms, hands,
// legs and the fan of cards. Units: body space, origin = centre of the table
// edge for the seated pose (+y down); the head centre is at (0, L.HY).

import { shade, rgba, prng, clamp, lerp, mix, rrect } from './util.js';
import { flower, gem } from './head.js';

const TAU = Math.PI * 2;

function vgrad(c, y0, y1, stops) { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; }
function hgrad(c, x0, x1, stops) { const g = c.createLinearGradient(x0, 0, x1, 0); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; }
function rgrad(c, x, y, r0, r1, stops) { const g = c.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; }

export const TORSO_BOT = 14;
export function torsoBounds(L) { return [-L.W - 16, -74, L.W + 16, TORSO_BOT + 1]; }

export function torsoPath(c, L, bot = TORSO_BOT) {
  const W = L.W, nw = L.neckW + 1.2, sy = L.shY;
  c.beginPath();
  c.moveTo(-nw, sy - 8);
  c.bezierCurveTo(-nw - 5, sy - 5, -W + 7, sy - 4, -W + 1.5, sy);
  c.bezierCurveTo(-W - 3, sy + 3, -W - 2.2, sy + 14, -W, sy + 24);
  c.lineTo(-W * 0.86, bot);
  c.lineTo(W * 0.86, bot);
  c.lineTo(W, sy + 24);
  c.bezierCurveTo(W + 2.2, sy + 14, W + 3, sy + 3, W - 1.5, sy);
  c.bezierCurveTo(W - 7, sy - 4, nw + 5, sy - 5, nw, sy - 8);
  c.closePath();
}

function torsoOutline(c, L, bot = TORSO_BOT) {
  const W = L.W, nw = L.neckW + 1.2, sy = L.shY;
  c.beginPath();
  c.moveTo(-nw, sy - 8);
  c.bezierCurveTo(-nw - 5, sy - 5, -W + 7, sy - 4, -W + 1.5, sy);
  c.bezierCurveTo(-W - 3, sy + 3, -W - 2.2, sy + 14, -W, sy + 24);
  c.lineTo(-W * 0.86, bot);
  c.moveTo(W * 0.86, bot);
  c.lineTo(W, sy + 24);
  c.bezierCurveTo(W + 2.2, sy + 14, W + 3, sy + 3, W - 1.5, sy);
  c.bezierCurveTo(W - 7, sy - 4, nw + 5, sy - 5, nw, sy - 8);
}
function shadeTorso(c, L) {
  const W = L.W;
  c.fillStyle = hgrad(c, -W - 2, W + 2, [[0, 'rgba(255,255,255,0.10)'], [0.35, 'rgba(255,255,255,0)'], [0.7, 'rgba(0,0,0,0.08)'], [1, 'rgba(0,0,0,0.32)']]);
  c.fillRect(-W - 4, -80, W * 2 + 8, 100);
  c.fillStyle = vgrad(c, -20, TORSO_BOT, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.3)']]);
  c.fillRect(-W - 4, -20, W * 2 + 8, 40);
  // shoulder highlight
  c.fillStyle = rgrad(c, -W * 0.55, L.shY + 2, 0, 12, [[0, 'rgba(255,255,255,0.14)'], [1, 'rgba(255,255,255,0)']]);
  c.fillRect(-W - 4, -80, W * 2 + 8, 100);
}
function fillTorso(c, L, col) {
  torsoPath(c, L);
  c.fillStyle = col; c.fill();
}
function folds(c, L, col, a = 0.28) {
  const W = L.W, sy = L.shY;
  c.strokeStyle = rgba(shade(col, -0.45), a); c.lineCap = 'round';
  const f = (lw, x0, y0, cx, cy, x1, y1) => { c.lineWidth = lw; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1); c.stroke(); };
  f(0.9, -W + 2, sy + 18, -W * 0.55, sy + 30, -W * 0.25, sy + 46);
  f(0.9, W - 2, sy + 18, W * 0.6, sy + 32, W * 0.3, sy + 50);
  f(0.6, -W + 3, sy + 26, -W * 0.7, sy + 36, -W * 0.45, sy + 42);
  f(0.6, W - 3, sy + 28, W * 0.7, sy + 38, W * 0.5, sy + 44);
  f(0.5, -6, sy + 48, 0, sy + 50, 7, sy + 47);
  c.strokeStyle = rgba(shade(col, 0.4), a * 0.7);
  f(0.5, -W + 3, sy + 16, -W * 0.6, sy + 26, -W * 0.35, sy + 40);
}
function vRegion(c, L, vy, wTop) {
  c.beginPath(); c.moveTo(-wTop, L.shY - 9); c.lineTo(0, vy); c.lineTo(wTop, L.shY - 9); c.closePath();
}
function skinV(c, L, vy, wTop) {
  vRegion(c, L, vy, wTop);
  c.fillStyle = vgrad(c, L.shY - 9, vy, [[0, L.skin], [1, shade(L.skin, -0.06)]]); c.fill();
  // collarbones
  c.strokeStyle = rgba(L.skinDD, 0.25); c.lineWidth = 0.5;
  c.beginPath(); c.moveTo(-wTop * 0.8, L.shY - 6); c.quadraticCurveTo(-2, L.shY - 4, -1, L.shY - 5.5); c.moveTo(wTop * 0.8, L.shY - 6); c.quadraticCurveTo(2, L.shY - 4, 1, L.shY - 5.5); c.stroke();
}
function buttons(c, pts, col, r = 0.9) {
  for (const [x, y] of pts) {
    c.fillStyle = rgrad(c, x - r * 0.3, y - r * 0.3, 0.05, r * 1.2, [[0, shade(col, 0.45)], [1, shade(col, -0.35)]]);
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.fillStyle = rgba(shade(col, -0.6), 0.6);
    c.beginPath(); c.arc(x - r * 0.3, y, r * 0.16, 0, TAU); c.arc(x + r * 0.3, y, r * 0.16, 0, TAU); c.fill();
  }
}
function shirtCollar(c, L, col, spread = 1, len = 7) {
  const y0 = L.shY - 9;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * (L.neckW + 0.8), y0 - 1.5);
    c.lineTo(s * (L.neckW + 3.5 * spread), y0 + 1.5);
    c.lineTo(s * (2.2 * spread), y0 + len);
    c.lineTo(s * 0.4, y0 + 2.5);
    c.closePath();
    c.fillStyle = vgrad(c, y0 - 2, y0 + len, [[0, shade(col, 0.1)], [1, shade(col, -0.12)]]); c.fill();
    c.strokeStyle = rgba(shade(col, -0.45), 0.6); c.lineWidth = 0.35; c.stroke();
  }
}
function tie(c, L, col, vy) {
  const y0 = L.shY - 6.5;
  c.beginPath(); c.moveTo(-1.8, y0 - 1.5); c.lineTo(1.8, y0 - 1.5); c.lineTo(1.2, y0 + 2); c.lineTo(-1.2, y0 + 2); c.closePath();
  c.fillStyle = shade(col, -0.1); c.fill();
  c.beginPath(); c.moveTo(-1.2, y0 + 2); c.lineTo(1.2, y0 + 2); c.lineTo(2.6, vy + 2); c.lineTo(0, vy + 5); c.lineTo(-2.6, vy + 2); c.closePath();
  c.fillStyle = hgrad(c, -2.6, 2.6, [[0, shade(col, 0.15)], [1, shade(col, -0.25)]]); c.fill();
  c.save(); c.clip();
  c.strokeStyle = rgba(shade(col, 0.45), 0.5); c.lineWidth = 0.5;
  for (let y = y0; y < vy + 6; y += 2.4) { c.beginPath(); c.moveTo(-3, y); c.lineTo(3, y + 2.2); c.stroke(); }
  c.restore();
}
function bowtie(c, L, col) {
  const y = L.shY - 6;
  for (const s of [-1, 1]) {
    c.beginPath(); c.moveTo(0, y); c.quadraticCurveTo(s * 2.5, y - 3.4, s * 4.6, y - 2.4); c.lineTo(s * 4.6, y + 2.4); c.quadraticCurveTo(s * 2.5, y + 3.4, 0, y);
    c.fillStyle = vgrad(c, y - 3, y + 3, [[0, shade(col, 0.25)], [1, shade(col, -0.3)]]); c.fill();
  }
  c.fillStyle = shade(col, -0.15); rrect(c, -1.1, y - 1.5, 2.2, 3, 0.5); c.fill();
}
function lapels(c, L, col, vy, notch = true, satin = false) {
  const sy = L.shY, W = L.W;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * (L.neckW + 0.8), sy - 9);
    c.lineTo(s * (L.neckW + 5), sy - 6);
    c.lineTo(s * (W * 0.5), sy + 7);
    if (notch) { c.lineTo(s * (W * 0.38), sy + 8.5); c.lineTo(s * (W * 0.46), sy + 11); }
    c.lineTo(s * 1.6, vy + 1);
    c.lineTo(s * 0.4, vy);
    c.lineTo(s * (L.neckW - 0.4), sy - 7);
    c.closePath();
    c.fillStyle = satin ? hgrad(c, s * 2, s * W * 0.5, [[0, shade(col, 0.35)], [0.5, shade(col, 0.05)], [1, shade(col, -0.3)]])
      : vgrad(c, sy - 9, vy, [[0, shade(col, 0.12)], [1, shade(col, -0.08)]]);
    c.fill();
    c.strokeStyle = rgba(shade(col, -0.6), 0.7); c.lineWidth = 0.4; c.stroke();
    c.strokeStyle = rgba(shade(col, 0.5), 0.35); c.lineWidth = 0.3;
    c.beginPath(); c.moveTo(s * (L.neckW + 4.6), sy - 5.6); c.lineTo(s * (W * 0.46), sy + 6.6); c.stroke();
  }
}
function pocket(c, x, y, w, h, col, flap = false) {
  c.strokeStyle = rgba(shade(col, -0.5), 0.55); c.lineWidth = 0.4;
  rrect(c, x - w / 2, y, w, h, 1); c.stroke();
  if (flap) {
    c.beginPath(); c.moveTo(x - w / 2 - 0.3, y); c.lineTo(x + w / 2 + 0.3, y); c.lineTo(x + w / 2, y + 2.6); c.lineTo(x, y + 3.4); c.lineTo(x - w / 2, y + 2.6); c.closePath();
    c.fillStyle = shade(col, -0.06); c.fill(); c.stroke();
    buttons(c, [[x, y + 2.4]], shade(col, -0.3), 0.55);
  }
  c.strokeStyle = rgba(shade(col, 0.4), 0.35);
  c.beginPath(); c.moveTo(x - w / 2 + 0.5, y + 0.6); c.lineTo(x + w / 2 - 0.5, y + 0.6); c.stroke();
}
function crewNeck(c, L, col, h = 2.2) {
  const y0 = L.shY - 9;
  c.beginPath();
  c.ellipse(0, y0 + 0.5, L.neckW + 2.4, 3.6, 0, 0, Math.PI);
  c.lineTo(-L.neckW - 2.4 + h, y0 + 0.5);
  c.ellipse(0, y0 + 0.5, L.neckW + 2.4 - h, 3.6 - h * 0.7, 0, Math.PI, 0, true);
  c.closePath();
  c.fillStyle = shade(col, -0.12); c.fill();
  c.strokeStyle = rgba(shade(col, -0.5), 0.4); c.lineWidth = 0.3;
  for (let k = -6; k <= 6; k++) { const a = Math.PI / 2 + k * 0.2; c.beginPath(); c.moveTo(Math.cos(a) * (L.neckW + 2.4 - h), y0 + 0.5 + Math.sin(a) * (3.6 - h * 0.7)); c.lineTo(Math.cos(a) * (L.neckW + 2.4), y0 + 0.5 + Math.sin(a) * 3.6); c.stroke(); }
}
function ribs(c, L, col, step = 1.6, a = 0.12) {
  c.strokeStyle = rgba(shade(col, -0.5), a); c.lineWidth = 0.35;
  c.beginPath();
  for (let x = -L.W - 2; x < L.W + 2; x += step) { c.moveTo(x, -70); c.lineTo(x * 0.92, TORSO_BOT); }
  c.stroke();
}
function knitTexture(c, L, col) {
  c.strokeStyle = rgba(shade(col, -0.45), 0.18); c.lineWidth = 0.3;
  c.beginPath();
  for (let y = L.shY - 8; y < TORSO_BOT; y += 1.5) for (let x = -L.W - 2; x < L.W + 2; x += 1.6) { c.moveTo(x, y); c.lineTo(x + 0.8, y + 0.9); c.lineTo(x + 1.6, y); }
  c.stroke();
}

// ───────────────────────────────────────────── outfits
export function drawTorso(c, L) {
  const O = L.outfit, W = L.W, sy = L.shY;
  const c1 = O.c1, c2 = O.c2 || shade(c1, 0.6), c3 = O.c3 || shade(c1, -0.4);
  const r = prng(L.seed + 5);
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round';
  // neck shadow on clothing area
  const T = O.type;
  const bareShoulders = T === 'dress' && O.neckline === 'sweetheart' || T === 'tank';
  if (bareShoulders) fillTorso(c, L, L.skin);
  else fillTorso(c, L, c1);
  torsoPath(c, L); c.save(); c.clip();

  switch (T) {
    case 'cardigan': {
      knitTexture(c, L, c1);
      folds(c, L, c1);
      const vy = sy + 22;
      vRegion(c, L, vy, L.neckW + 4.5); c.fillStyle = vgrad(c, sy - 9, vy, [[0, shade(c2, -0.1)], [1, c2]]); c.fill();
      // blouse round collar
      for (const s of [-1, 1]) {
        c.beginPath(); c.moveTo(0, sy - 4); c.quadraticCurveTo(s * 5.5, sy - 1.5, s * (L.neckW + 3), sy - 8.5); c.quadraticCurveTo(s * 2, sy - 8, 0, sy - 4);
        c.fillStyle = '#fbf8f2'; c.fill(); c.strokeStyle = rgba('#8a8070', 0.5); c.lineWidth = 0.3; c.stroke();
      }
      // button bands
      c.strokeStyle = shade(c1, -0.18); c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(-(L.neckW + 4.2), sy - 9); c.lineTo(-0.9, vy); c.lineTo(-0.9, TORSO_BOT); c.stroke();
      c.beginPath(); c.moveTo(L.neckW + 4.2, sy - 9); c.lineTo(0.9, vy); c.lineTo(0.9, TORSO_BOT); c.stroke();
      c.strokeStyle = rgba(shade(c1, -0.5), 0.5); c.lineWidth = 0.3;
      c.beginPath(); c.moveTo(0, vy); c.lineTo(0, TORSO_BOT); c.stroke();
      buttons(c, [[0, vy + 3], [0, vy + 12], [0, vy + 21], [0, vy + 30]], c3, 1.0);
      for (const s of [-1, 1]) {
        c.fillStyle = rgba(shade(c1, -0.15), 0.6); rrect(c, s * W * 0.5 - 5, sy + 36, 10, 9, 1.2); c.fill();
        c.strokeStyle = rgba(shade(c1, -0.5), 0.4); c.lineWidth = 0.35; c.stroke();
        c.beginPath(); for (let x = -4.5; x <= 4.5; x += 1) { c.moveTo(s * W * 0.5 + x, sy + 36.3); c.lineTo(s * W * 0.5 + x, sy + 38); } c.stroke();
      }
      break;
    }
    case 'suit': case 'tux': {
      const tux = T === 'tux';
      if (O.pattern === 'pinstripe') {
        c.strokeStyle = rgba(shade(c1, 0.5), 0.3); c.lineWidth = 0.22;
        c.beginPath(); for (let x = -W - 2; x < W + 2; x += 2.2) { c.moveTo(x, -70); c.lineTo(x * 0.93, TORSO_BOT); } c.stroke();
      } else if (O.pattern === 'check') {
        c.strokeStyle = rgba(shade(c1, -0.4), 0.35); c.lineWidth = 0.45;
        c.beginPath(); for (let x = -W - 2; x < W + 2; x += 3.2) { c.moveTo(x, -70); c.lineTo(x, TORSO_BOT); } for (let y = -70; y < TORSO_BOT; y += 3.2) { c.moveTo(-W - 2, y); c.lineTo(W + 2, y); } c.stroke();
        c.strokeStyle = rgba('#d8b060', 0.25); c.lineWidth = 0.25;
        c.beginPath(); for (let x = -W; x < W + 2; x += 9.6) { c.moveTo(x, -70); c.lineTo(x, TORSO_BOT); } for (let y = -68; y < TORSO_BOT; y += 9.6) { c.moveTo(-W - 2, y); c.lineTo(W + 2, y); } c.stroke();
      }
      folds(c, L, c1, 0.35);
      const vy = sy + (tux ? 26 : 22);
      vRegion(c, L, vy, L.neckW + 5.5);
      c.fillStyle = vgrad(c, sy - 9, vy, [[0, shade(c2, -0.12)], [1, c2]]); c.fill();
      if (tux) {
        c.strokeStyle = rgba(shade(c2, -0.3), 0.5); c.lineWidth = 0.3;
        for (const x of [-2.4, -1.2, 1.2, 2.4]) { c.beginPath(); c.moveTo(x * 0.8, sy - 3); c.lineTo(x * 0.5, vy); c.stroke(); }
        buttons(c, [[0, sy + 4], [0, sy + 10]], '#202020', 0.5);
        shirtCollar(c, L, c2, 0.8, 4);
        bowtie(c, L, c3);
      } else {
        shirtCollar(c, L, c2);
        tie(c, L, c3, vy);
      }
      lapels(c, L, tux ? shade(c1, -0.15) : c1, vy, !tux, tux);
      buttons(c, [[0.8, vy + 6], [0.8, vy + 16]], shade(c1, -0.35), 1.0);
      c.strokeStyle = rgba(shade(c1, -0.6), 0.6); c.lineWidth = 0.4;
      c.beginPath(); c.moveTo(0, vy); c.lineTo(-1, TORSO_BOT); c.stroke();
      // breast pocket + square
      pocket(c, -W * 0.55, sy + 13, 8, 0.6, c1);
      if (L.prop === 'aces') {
        for (let k = 0; k < 3; k++) {
          c.save(); c.translate(-W * 0.55 - 2 + k * 2, sy + 12.5); c.rotate(-0.3 + k * 0.3);
          c.fillStyle = '#fbf8f0'; rrect(c, -1.8, -5, 3.6, 5.4, 0.4); c.fill(); c.strokeStyle = '#888'; c.lineWidth = 0.15; c.stroke();
          c.fillStyle = k === 1 ? '#c01020' : '#111'; c.font = 'bold 2.6px serif'; c.textAlign = 'center'; c.fillText('A', 0, -2.4);
          c.restore();
        }
      } else if (!tux || true) {
        c.beginPath(); c.moveTo(-W * 0.55 - 3.4, sy + 13); c.lineTo(-W * 0.55 - 2.2, sy + 10.4); c.lineTo(-W * 0.55, sy + 12); c.lineTo(-W * 0.55 + 1.6, sy + 10); c.lineTo(-W * 0.55 + 3.2, sy + 13); c.closePath();
        c.fillStyle = tux ? '#f8f6f0' : shade(c3, 0.25); c.fill();
      }
      pocket(c, -W * 0.5, sy + 44, 10, 0.6, c1);
      pocket(c, W * 0.5, sy + 44, 10, 0.6, c1);
      break;
    }
    case 'hawaiian': {
      const pts = [];
      for (let k = 0; k < 22; k++) pts.push([(r() - 0.5) * (W * 2 + 6), lerp(sy - 8, TORSO_BOT, r()), 2.4 + r() * 2, r() * TAU]);
      for (const [x, y, s, a] of pts) {
        c.save(); c.translate(x + 3, y + 2); c.rotate(a);
        c.fillStyle = rgba(c3, 0.9);
        c.beginPath(); c.ellipse(0, 0, s * 1.6, s * 0.55, 0, 0, TAU); c.fill();
        c.strokeStyle = rgba(shade(c3, -0.4), 0.7); c.lineWidth = 0.25; c.beginPath(); c.moveTo(-s * 1.5, 0); c.lineTo(s * 1.5, 0); c.stroke();
        c.restore();
      }
      for (const [x, y, s] of pts) flower(c, x, y, s, c2, '#f8c020');
      folds(c, L, c1, 0.3);
      if (O.sleeve === 'none') {
        // wrap top with sweetheart cut handled as a halter top
        skinV(c, L, sy + 4, L.neckW + 6);
      } else {
        skinV(c, L, sy + 8, L.neckW + 4);
        for (const s of [-1, 1]) {
          c.beginPath();
          c.moveTo(s * (L.neckW + 1), sy - 9.5); c.lineTo(s * (L.neckW + 8), sy - 6); c.lineTo(s * (W * 0.45), sy + 6); c.lineTo(s * 1.2, sy + 9); c.lineTo(s * (L.neckW + 3.2), sy - 6.5); c.closePath();
          c.fillStyle = shade(c1, 0.08); c.fill(); c.strokeStyle = rgba(shade(c1, -0.5), 0.6); c.lineWidth = 0.4; c.stroke();
        }
        c.strokeStyle = rgba(shade(c1, -0.5), 0.6); c.lineWidth = 0.4;
        c.beginPath(); c.moveTo(0.6, sy + 9); c.lineTo(0, TORSO_BOT); c.stroke();
        buttons(c, [[1.8, sy + 16], [1.8, sy + 28], [1.8, sy + 40], [1.8, sy + 52]], '#f8f0e0', 0.8);
      }
      break;
    }
    case 'safari': {
      folds(c, L, c1, 0.35);
      skinV(c, L, sy + 3, L.neckW + 2.5);
      shirtCollar(c, L, c1, 1.2, 8);
      c.strokeStyle = rgba(shade(c1, -0.5), 0.6); c.lineWidth = 0.4;
      c.beginPath(); c.moveTo(-1.4, sy + 3); c.lineTo(-1.4, TORSO_BOT); c.moveTo(1.4, sy + 3); c.lineTo(1.4, TORSO_BOT); c.stroke();
      buttons(c, [[0, sy + 8], [0, sy + 19], [0, sy + 30], [0, sy + 41], [0, sy + 52]], shade(c1, -0.25), 0.75);
      for (const s of [-1, 1]) {
        c.fillStyle = rgba(shade(c1, -0.05), 1); rrect(c, s * W * 0.48 - 5, sy + 10, 10, 11, 1); c.fill();
        pocket(c, s * W * 0.48, sy + 10, 10, 11, c1, true);
        // epaulette
        c.save(); c.translate(s * (W - 6), sy - 2); c.rotate(s * 0.25);
        c.fillStyle = shade(c1, -0.08); rrect(c, -4.5, -1.4, 9, 2.8, 1.2); c.fill();
        c.strokeStyle = rgba(shade(c1, -0.5), 0.6); c.lineWidth = 0.3; c.stroke();
        buttons(c, [[-s * 3.2, 0]], shade(c1, -0.3), 0.6);
        c.restore();
      }
      // belt
      c.fillStyle = vgrad(c, 8, 13, [[0, shade(c2, 0.1)], [1, shade(c2, -0.3)]]); c.fillRect(-W, 8, W * 2, 5);
      c.fillStyle = '#c8a050'; rrect(c, -2.5, 8.2, 5, 4.6, 0.6); c.fill();
      break;
    }
    case 'waistcoat': {
      folds(c, L, c2, 0.4);
      shirtCollar(c, L, c2, 1, 6);
      if (O.neckwear === 'bowtie') bowtie(c, L, c3); else tie(c, L, c3, sy + 20);
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(s * (L.neckW + 2.5), sy - 8);
        c.lineTo(s * 1.2, sy + 18);
        c.lineTo(s * 1.2, TORSO_BOT);
        c.lineTo(s * W * 0.86, TORSO_BOT);
        c.lineTo(s * (W - 1.8), sy + 20);
        c.quadraticCurveTo(s * (W - 7.5), sy + 10, s * (W - 7), sy - 4);
        c.closePath();
        c.fillStyle = hgrad(c, s * 2, s * W, [[0, shade(c1, 0.12)], [0.6, c1], [1, shade(c1, -0.3)]]); c.fill();
        c.save(); c.clip();
        c.strokeStyle = rgba(shade(c1, 0.35), 0.18); c.lineWidth = 0.3;
        for (let y = sy - 8; y < TORSO_BOT; y += 2.6) for (let x = 0; x < W; x += 2.6) { c.beginPath(); c.arc(s * x, y + (x % 5.2 ? 1.3 : 0), 0.6, 0, TAU); c.stroke(); }
        c.restore();
        c.strokeStyle = rgba(shade(c1, -0.6), 0.7); c.lineWidth = 0.4; c.stroke();
        c.strokeStyle = rgba(shade(c1, -0.5), 0.7); c.beginPath(); c.moveTo(s * W * 0.32, sy + 40); c.lineTo(s * W * 0.68, sy + 39); c.stroke();
      }
      buttons(c, [[2.2, sy + 22], [2.2, sy + 30], [2.2, sy + 38], [2.2, sy + 46], [2.2, sy + 54]], '#d8b050', 0.85);
      c.strokeStyle = '#e0c060'; c.lineWidth = 0.4;
      c.beginPath(); c.moveTo(2.2, sy + 38); c.bezierCurveTo(-3, sy + 44, -W * 0.3, sy + 44, -W * 0.5, sy + 39.5); c.stroke();
      c.strokeStyle = rgba('#a08030', 0.7); c.lineWidth = 0.25; c.setLineDash([0.5, 0.4]);
      c.beginPath(); c.moveTo(2.2, sy + 38); c.bezierCurveTo(-3, sy + 44, -W * 0.3, sy + 44, -W * 0.5, sy + 39.5); c.stroke(); c.setLineDash([]);
      break;
    }
    case 'dress': {
      const sweet = O.neckline === 'sweetheart';
      const top = sweet ? sy + 12 : sy - 9;
      if (sweet) {
        c.strokeStyle = rgba(L.skinDD, 0.25); c.lineWidth = 0.5;
        c.beginPath(); c.moveTo(-L.neckW - 4, sy - 5); c.quadraticCurveTo(-3, sy - 2, -1, sy - 3.5); c.moveTo(L.neckW + 4, sy - 5); c.quadraticCurveTo(3, sy - 2, 1, sy - 3.5); c.stroke();
        c.fillStyle = rgba(L.skinDD, 0.12); c.beginPath(); c.ellipse(0, sy + 9, 5, 2.5, 0, 0, TAU); c.fill();
        c.beginPath();
        c.moveTo(-W * 0.92, sy + 14);
        c.quadraticCurveTo(-W * 0.55, sy + 5, -W * 0.25, sy + 7);
        c.quadraticCurveTo(-2, sy + 8, 0, sy + 12);
        c.quadraticCurveTo(2, sy + 8, W * 0.25, sy + 7);
        c.quadraticCurveTo(W * 0.55, sy + 5, W * 0.92, sy + 14);
        c.lineTo(W, TORSO_BOT); c.lineTo(-W, TORSO_BOT); c.closePath();
      } else {
        torsoPath(c, L);
      }
      c.fillStyle = hgrad(c, -W, W, [[0, shade(c1, 0.2)], [0.4, c1], [1, shade(c1, -0.35)]]); c.fill();
      c.save(); c.clip();
      folds(c, L, c1, 0.3);
      if (O.pattern === 'sequins') {
        for (let k = 0; k < 260; k++) {
          const x = (r() - 0.5) * W * 2.1, y = lerp(top, TORSO_BOT, r());
          c.fillStyle = r() < 0.15 ? 'rgba(255,255,255,0.8)' : rgba(shade(c1, r() < 0.5 ? 0.45 : -0.4), 0.6);
          c.beginPath(); c.arc(x, y, 0.35, 0, TAU); c.fill();
        }
      }
      c.restore();
      if (!sweet) {
        skinV(c, L, sy + 14, L.neckW + 4);
        c.strokeStyle = c2; c.lineWidth = 0.9;
        c.beginPath(); c.moveTo(-(L.neckW + 4), sy - 9); c.lineTo(0, sy + 14); c.lineTo(L.neckW + 4, sy - 9); c.stroke();
        c.fillStyle = c2;
        for (let k = 0; k < 7; k++) { const t = k / 6; flower(c, lerp(-(L.neckW + 4), 0, t) - 1.6, lerp(sy - 9, sy + 14, t), 0.9, c2, '#f8f0c0'); flower(c, lerp(L.neckW + 4, 0, t) + 1.6, lerp(sy - 9, sy + 14, t), 0.9, c2, '#f8f0c0'); }
        c.strokeStyle = rgba(c2, 0.7); c.lineWidth = 1; c.beginPath(); c.moveTo(-W, sy + 34); c.quadraticCurveTo(0, sy + 37, W, sy + 34); c.stroke();
      } else {
        c.strokeStyle = rgba(shade(c1, 0.5), 0.6); c.lineWidth = 0.5;
        c.beginPath(); c.moveTo(-W * 0.92, sy + 14); c.quadraticCurveTo(-W * 0.55, sy + 5, -W * 0.25, sy + 7); c.quadraticCurveTo(-2, sy + 8, 0, sy + 12); c.quadraticCurveTo(2, sy + 8, W * 0.25, sy + 7); c.quadraticCurveTo(W * 0.55, sy + 5, W * 0.92, sy + 14); c.stroke();
      }
      break;
    }
    case 'hoodie': {
      folds(c, L, c1, 0.35);
      // hood bunched around the neck
      c.beginPath();
      c.ellipse(0, sy - 6, L.neckW + 9, 6.5, 0, Math.PI * 0.98, Math.PI * 2.02);
      c.quadraticCurveTo(L.neckW + 5, sy + 2, 0, sy + 3);
      c.quadraticCurveTo(-L.neckW - 5, sy + 2, -L.neckW - 9, sy - 6);
      c.fillStyle = vgrad(c, sy - 12, sy + 3, [[0, shade(c1, 0.12)], [1, shade(c1, -0.25)]]); c.fill();
      c.strokeStyle = rgba(shade(c1, -0.55), 0.5); c.lineWidth = 0.45; c.stroke();
      c.beginPath(); c.ellipse(0, sy - 5, L.neckW + 1.5, 4, 0, 0, Math.PI); c.fillStyle = shade(c1, -0.4); c.fill();
      // strings
      c.strokeStyle = c3; c.lineWidth = 0.8;
      for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 3, sy + 1); c.quadraticCurveTo(s * 3.6, sy + 10, s * 2.8, sy + 18); c.stroke(); c.fillStyle = '#b0b0b8'; c.fillRect(s * 2.8 - 0.55, sy + 18, 1.1, 2.4); }
      // print
      if (O.pattern === 'print') {
        c.save(); c.translate(W * 0.36, sy + 16);
        c.fillStyle = c2; rrect(c, -5, -3, 10, 6, 2.6); c.fill();
        c.fillStyle = shade(c1, -0.1); c.fillRect(-3.4, -0.5, 3, 1); c.fillRect(-2.4, -1.5, 1, 3);
        c.beginPath(); c.arc(2.4, -0.6, 0.65, 0, TAU); c.arc(3.4, 0.6, 0.65, 0, TAU); c.fill();
        c.restore();
      }
      // pocket
      c.beginPath(); c.moveTo(-W * 0.55, TORSO_BOT); c.lineTo(-W * 0.45, sy + 40); c.lineTo(W * 0.45, sy + 40); c.lineTo(W * 0.55, TORSO_BOT);
      c.strokeStyle = rgba(shade(c1, -0.55), 0.55); c.lineWidth = 0.5; c.stroke();
      c.beginPath(); c.moveTo(-W * 0.45, sy + 40); c.quadraticCurveTo(-W * 0.6, sy + 50, -W * 0.55, TORSO_BOT); c.stroke();
      break;
    }
    case 'sweater': case 'turtleneck': {
      if (T === 'sweater') knitTexture(c, L, c1); else ribs(c, L, c1, 1.4, 0.15);
      folds(c, L, c1, 0.32);
      if (O.pattern === 'nordic') {
        const y0 = sy - 3;
        c.fillStyle = c2;
        for (let x = -W - 4; x < W + 4; x += 3.2) {
          c.beginPath(); c.moveTo(x, y0 + 2); c.lineTo(x + 1.6, y0); c.lineTo(x + 3.2, y0 + 2); c.lineTo(x + 1.6, y0 + 1.2); c.closePath(); c.fill();
          c.beginPath(); c.moveTo(x, y0 + 17); c.lineTo(x + 1.6, y0 + 19); c.lineTo(x + 3.2, y0 + 17); c.lineTo(x + 1.6, y0 + 17.8); c.closePath(); c.fill();
        }
        for (let x = -W; x < W + 4; x += 8) {
          const cx = x + 2, cy = y0 + 9.5;
          c.fillRect(cx - 0.5, cy - 4, 1, 8); c.fillRect(cx - 4, cy - 0.5, 8, 1);
          c.save(); c.translate(cx, cy); c.rotate(Math.PI / 4); c.fillRect(-0.4, -3, 0.8, 6); c.fillRect(-3, -0.4, 6, 0.8); c.restore();
          c.beginPath(); c.arc(cx, cy, 1.3, 0, TAU); c.fill();
        }
        c.fillRect(-W - 4, y0 + 4, W * 2 + 8, 0.9); c.fillRect(-W - 4, y0 + 14.2, W * 2 + 8, 0.9);
      }
      if (T === 'sweater') crewNeck(c, L, c1, 2.4);
      break;
    }
    case 'apron': {
      if (O.pattern === 'stripes') {
        c.fillStyle = rgba(shade(c1, -0.2), 0.7);
        for (let y = sy - 8; y < TORSO_BOT; y += 4) c.fillRect(-W - 4, y, W * 2 + 8, 1.6);
      }
      folds(c, L, c1, 0.3);
      crewNeck(c, L, c1, 1.6);
      const top = sy + 12;
      c.beginPath();
      c.moveTo(-W * 0.48, top); c.lineTo(W * 0.48, top); c.lineTo(W * 0.62, sy + 30); c.lineTo(W * 0.9, sy + 32); c.lineTo(W, TORSO_BOT); c.lineTo(-W, TORSO_BOT); c.lineTo(-W * 0.9, sy + 32); c.lineTo(-W * 0.62, sy + 30); c.closePath();
      c.fillStyle = hgrad(c, -W, W, [[0, shade(c2, 0.15)], [0.5, c2], [1, shade(c2, -0.3)]]); c.fill();
      c.strokeStyle = rgba(shade(c2, 0.4), 0.6); c.lineWidth = 0.35; c.setLineDash([0.8, 0.6]);
      c.beginPath(); c.moveTo(-W * 0.45, top + 0.8); c.lineTo(W * 0.45, top + 0.8); c.stroke(); c.setLineDash([]);
      c.strokeStyle = shade(c2, -0.1); c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(-W * 0.44, top + 0.5); c.lineTo(-L.neckW - 2, sy - 8); c.moveTo(W * 0.44, top + 0.5); c.lineTo(L.neckW + 2, sy - 8); c.stroke();
      c.strokeStyle = c3; c.lineWidth = 0.9; c.beginPath(); c.moveTo(-W * 0.62, sy + 30); c.lineTo(W * 0.62, sy + 30); c.stroke();
      // logo: coffee cup
      c.save(); c.translate(0, top + 8);
      c.strokeStyle = c3; c.lineWidth = 0.6; c.beginPath(); c.arc(0, 0, 4, 0, TAU); c.stroke();
      c.fillStyle = c3; c.beginPath(); c.moveTo(-2, -0.8); c.lineTo(2, -0.8); c.lineTo(1.5, 2); c.lineTo(-1.5, 2); c.closePath(); c.fill();
      c.beginPath(); c.arc(2.2, 0.3, 0.9, -1.4, 1.4); c.stroke();
      c.beginPath(); c.moveTo(-0.6, -1.6); c.quadraticCurveTo(0, -2.6, -0.4, -3.2); c.moveTo(0.8, -1.6); c.quadraticCurveTo(1.4, -2.6, 1, -3.2); c.lineWidth = 0.3; c.stroke();
      c.restore();
      pocket(c, W * 0.25, sy + 34, 9, 8, c2);
      c.fillStyle = '#2a2a2a'; c.fillRect(W * 0.25 + 1.5, sy + 30.5, 0.9, 4.5);
      break;
    }
    case 'tshirt': {
      if (O.pattern === 'stripes') {
        c.fillStyle = c2;
        for (let y = sy - 6; y < TORSO_BOT; y += 6) c.fillRect(-W - 4, y, W * 2 + 8, 2.6);
      }
      if (O.pattern === 'pixelheart') {
        const px = 1.7, rows = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
        rows.forEach((row, j) => [...row].forEach((ch, i) => {
          if (ch !== 'X') return;
          c.fillStyle = (i + j) % 3 ? c2 : shade(c2, 0.25);
          c.fillRect((i - 3.5) * px, sy + 12 + j * px, px - 0.15, px - 0.15);
        }));
      }
      folds(c, L, c1, 0.3);
      crewNeck(c, L, c1, 1.6);
      break;
    }
    case 'uniform': {
      folds(c, L, c1, 0.35);
      const vy = sy + 14;
      vRegion(c, L, vy, L.neckW + 4);
      c.fillStyle = '#f4f4f2'; c.fill();
      shirtCollar(c, L, '#f6f6f4', 0.9, 5);
      tie(c, L, '#141420', vy);
      lapels(c, L, c1, vy, true);
      buttons(c, [[-6.5, vy + 6], [6.5, vy + 6], [-6.5, vy + 17], [6.5, vy + 17], [-6.5, vy + 28], [6.5, vy + 28]], c2, 1.2);
      for (const s of [-1, 1]) {
        c.save(); c.translate(s * (W - 7), sy - 2); c.rotate(s * 0.22);
        c.fillStyle = shade(c1, -0.2); rrect(c, -5.5, -2, 11, 4, 1.4); c.fill();
        c.fillStyle = c2; for (let k = 0; k < 4; k++) c.fillRect(-4 + k * 1.6 * s * s, -1.5, 0.8, 3);
        c.restore();
      }
      const ribbon = ['#c02020', '#f0f0f0', '#2050c0', '#e0c040', '#20a050', '#c02020'];
      ribbon.forEach((rc, k) => { c.fillStyle = rc; c.fillRect(-W * 0.62 + (k % 3) * 2.8, sy + 10 + Math.floor(k / 3) * 1.8, 2.6, 1.6); });
      break;
    }
    case 'flannel': case 'leather': case 'raincoat': {
      if (T === 'flannel') {
        c.fillStyle = rgba(c2, 0.4);
        for (let x = -W - 4; x < W + 4; x += 7) c.fillRect(x, -72, 2.6, 90);
        for (let y = -70; y < TORSO_BOT; y += 7) c.fillRect(-W - 4, y, W * 2 + 8, 2.6);
        c.fillStyle = rgba(c3, 0.25);
        for (let x = -W - 1; x < W + 4; x += 7) c.fillRect(x, -72, 0.5, 90);
        for (let y = -67; y < TORSO_BOT; y += 7) c.fillRect(-W - 4, y, W * 2 + 8, 0.5);
      }
      if (T === 'leather') {
        for (let k = 0; k < 14; k++) {
          c.fillStyle = rgba('#ffffff', 0.05 + r() * 0.05);
          c.beginPath(); c.ellipse((r() - 0.5) * W * 2, lerp(sy, TORSO_BOT, r()), 3 + r() * 5, 1.5 + r() * 3, r() * 3, 0, TAU); c.fill();
        }
      }
      if (T === 'raincoat') {
        c.fillStyle = 'rgba(255,255,255,0.25)';
        c.beginPath(); c.moveTo(-W * 0.7, sy + 4); c.quadraticCurveTo(-W * 0.5, sy + 30, -W * 0.65, TORSO_BOT); c.lineTo(-W * 0.55, TORSO_BOT); c.quadraticCurveTo(-W * 0.4, sy + 30, -W * 0.6, sy + 4); c.fill();
        // hood behind neck
        c.beginPath(); c.ellipse(0, sy - 6, L.neckW + 8, 5, 0, Math.PI, TAU); c.quadraticCurveTo(L.neckW + 5, sy + 1, 0, sy + 1.5); c.quadraticCurveTo(-L.neckW - 5, sy + 1, -L.neckW - 8, sy - 6);
        c.fillStyle = shade(c1, -0.12); c.fill(); c.strokeStyle = rgba(shade(c1, -0.5), 0.5); c.lineWidth = 0.4; c.stroke();
      }
      folds(c, L, c1, T === 'leather' ? 0.5 : 0.35);
      const vy = T === 'raincoat' ? sy - 2 : sy + 10;
      if (T !== 'raincoat') {
        vRegion(c, L, vy, L.neckW + 3.5);
        c.fillStyle = T === 'flannel' ? c3 : c2; c.fill();
        crewNeck(c, L, T === 'flannel' ? c3 : c2, 1.4);
      }
      if (T === 'leather') lapels(c, L, shade(c1, 0.05), vy, false);
      else shirtCollar(c, L, c1, 1.3, 8);
      c.strokeStyle = rgba(shade(c1, -0.55), 0.65); c.lineWidth = 0.45;
      c.beginPath(); c.moveTo(T === 'leather' ? 3 : 0, vy); c.lineTo(T === 'leather' ? 3.4 : 0, TORSO_BOT); c.stroke();
      if (T === 'leather') {
        c.strokeStyle = '#b8b0a0'; c.lineWidth = 0.6; c.setLineDash([0.5, 0.5]);
        c.beginPath(); c.moveTo(3.2, vy + 2); c.lineTo(3.5, TORSO_BOT); c.stroke(); c.setLineDash([]);
        pocket(c, -W * 0.5, sy + 30, 9, 0.6, c1); pocket(c, W * 0.5, sy + 30, 9, 0.6, c1);
      } else {
        const bc = T === 'raincoat' ? '#2a2a2a' : shade(c1, -0.4);
        buttons(c, [[1.6, vy + 5], [1.6, vy + 16], [1.6, vy + 27], [1.6, vy + 38], [1.6, vy + 49]].filter((p) => p[1] < TORSO_BOT), bc, 0.75);
        for (const s of [-1, 1]) pocket(c, s * W * 0.48, sy + (T === 'raincoat' ? 36 : 10), 9, 9, c1, true);
      }
      break;
    }
    case 'blouse': {
      folds(c, L, c1, 0.3);
      const long = O.sleeve === 'long';
      if (long) {
        // high neck with a bow
        crewNeck(c, L, c1, 1.6);
        c.fillStyle = c2;
        for (const s of [-1, 1]) {
          c.beginPath(); c.moveTo(0, sy - 4); c.quadraticCurveTo(s * 3.6, sy - 8, s * 5.2, sy - 4.5); c.quadraticCurveTo(s * 3.6, sy - 1, 0, sy - 4); c.fill();
          c.beginPath(); c.moveTo(0, sy - 4); c.quadraticCurveTo(s * 2.4, sy + 2, s * 2.8, sy + 9); c.lineTo(s * 1.2, sy + 8); c.quadraticCurveTo(s * 1.2, sy + 2, 0, sy - 4); c.fill();
        }
        c.beginPath(); c.arc(0, sy - 4, 1.3, 0, TAU); c.fillStyle = shade(c2, -0.1); c.fill();
        buttons(c, [[0, sy + 14], [0, sy + 24], [0, sy + 34], [0, sy + 44]], c2, 0.7);
      } else {
        c.beginPath(); c.ellipse(0, sy - 7, L.neckW + 7, 6.5, 0, 0, Math.PI); c.lineTo(-L.neckW - 7, sy - 12); c.lineTo(L.neckW + 7, sy - 12); c.closePath();
        c.fillStyle = L.skin; c.fill();
        c.strokeStyle = rgba(L.skinDD, 0.22); c.lineWidth = 0.5;
        c.beginPath(); c.moveTo(-L.neckW - 4, sy - 5); c.quadraticCurveTo(-3, sy - 3, -1, sy - 4.5); c.moveTo(L.neckW + 4, sy - 5); c.quadraticCurveTo(3, sy - 3, 1, sy - 4.5); c.stroke();
        c.strokeStyle = rgba(shade(c1, -0.4), 0.4); c.lineWidth = 0.3;
        for (let k = 0; k < 16; k++) { const a = Math.PI * (0.05 + 0.9 * k / 15); const x = Math.cos(a) * (L.neckW + 7), y = sy - 7 + Math.sin(a) * 6.5; c.beginPath(); c.moveTo(x, y); c.lineTo(x * 1.1, y + 3); c.stroke(); }
        for (let k = 0; k < 13; k++) {
          const a = Math.PI * (0.06 + 0.88 * k / 12); const x = Math.cos(a) * (L.neckW + 8.4), y = sy - 7 + Math.sin(a) * 7.8;
          flower(c, x, y, 1.15, k % 2 ? c2 : '#f0a020', '#ffe080');
        }
      }
      break;
    }
    case 'tank': {
      c.beginPath();
      c.moveTo(-L.neckW - 6, sy - 6);
      c.lineTo(-L.neckW - 3, sy - 6);
      c.quadraticCurveTo(0, sy + 10, L.neckW + 3, sy - 6);
      c.lineTo(L.neckW + 6, sy - 6);
      c.quadraticCurveTo(W * 0.7, sy + 12, W * 0.92, sy + 16);
      c.lineTo(W, TORSO_BOT); c.lineTo(-W, TORSO_BOT);
      c.lineTo(-W * 0.92, sy + 16);
      c.quadraticCurveTo(-W * 0.7, sy + 12, -L.neckW - 6, sy - 6);
      c.closePath();
      c.fillStyle = hgrad(c, -W, W, [[0, shade(c1, 0.2)], [0.5, c1], [1, shade(c1, -0.3)]]); c.fill();
      c.save(); c.clip(); ribs(c, L, c1, 1.2, 0.15); folds(c, L, c1, 0.3); c.restore();
      c.strokeStyle = rgba(L.skinDD, 0.25); c.lineWidth = 0.5;
      c.beginPath(); c.moveTo(-L.neckW - 2.5, sy - 4); c.quadraticCurveTo(-3, sy - 2, -1, sy - 3); c.moveTo(L.neckW + 2.5, sy - 4); c.quadraticCurveTo(3, sy - 2, 1, sy - 3); c.stroke();
      break;
    }
    case 'robe': {
      c.fillStyle = hgrad(c, -W, W, [[0, shade(c1, 0.25)], [0.3, c1], [0.7, shade(c1, -0.2)], [1, shade(c1, -0.45)]]);
      torsoPath(c, L); c.fill();
      folds(c, L, c1, 0.45);
      const vy = TORSO_BOT;
      c.beginPath(); c.moveTo(-8, sy - 2); c.lineTo(-5, vy); c.lineTo(5, vy); c.lineTo(8, sy - 2); c.closePath();
      c.fillStyle = hgrad(c, -8, 8, [[0, shade(c3, -0.2)], [0.4, shade(c3, 0.3)], [1, shade(c3, -0.35)]]); c.fill();
      c.font = 'bold 4px serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      ['♠', '♥', '♦', '♣', '♠', '♥'].forEach((s, k) => { c.fillStyle = k % 2 ? '#a00018' : '#2a1a08'; c.fillText(s, 0, sy + 12 + k * 7); });
      // ermine mantle
      c.beginPath();
      c.moveTo(-W - 4, sy + 2);
      c.quadraticCurveTo(-W - 2, sy - 9, -L.neckW - 2, sy - 10);
      c.quadraticCurveTo(0, sy - 7, L.neckW + 2, sy - 10);
      c.quadraticCurveTo(W + 2, sy - 9, W + 4, sy + 2);
      c.quadraticCurveTo(W * 0.6, sy + 16, 0, sy + 14);
      c.quadraticCurveTo(-W * 0.6, sy + 16, -W - 4, sy + 2);
      c.closePath();
      c.fillStyle = vgrad(c, sy - 10, sy + 16, [[0, '#ffffff'], [1, '#d8d2c8']]); c.fill();
      c.save(); c.clip();
      for (let k = 0; k < 28; k++) {
        const x = (r() - 0.5) * W * 2.2, y = lerp(sy - 8, sy + 14, r());
        c.fillStyle = '#141010'; c.beginPath(); c.moveTo(x, y - 1.6); c.quadraticCurveTo(x + 0.9, y, x, y + 1.4); c.quadraticCurveTo(x - 0.9, y, x, y - 1.6); c.fill();
      }
      c.strokeStyle = 'rgba(150,140,130,0.25)'; c.lineWidth = 0.25;
      for (let k = 0; k < 120; k++) { const x = (r() - 0.5) * W * 2.2, y = lerp(sy - 8, sy + 14, r()); c.beginPath(); c.moveTo(x, y); c.lineTo(x + 0.4, y + 1); c.stroke(); }
      c.restore();
      c.strokeStyle = c3; c.lineWidth = 0.9;
      c.beginPath(); c.moveTo(-W - 4, sy + 2); c.quadraticCurveTo(-W * 0.6, sy + 16, 0, sy + 14); c.quadraticCurveTo(W * 0.6, sy + 16, W + 4, sy + 2); c.stroke();
      break;
    }
    case 'gown': {
      c.fillStyle = hgrad(c, -W, W, [[0, shade(c1, 0.25)], [0.5, c1], [1, shade(c1, -0.4)]]);
      torsoPath(c, L); c.fill();
      folds(c, L, c1, 0.5);
      c.fillStyle = rgba(c2, 0.8);
      for (let k = 0; k < 40; k++) { const x = (r() - 0.5) * W * 2, y = lerp(sy, TORSO_BOT, r()); const s = 0.4 + r() * 0.6; c.beginPath(); for (let j = 0; j < 8; j++) { const a = j / 8 * TAU, rr = j % 2 ? s * 0.35 : s; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.fill(); }
      skinV(c, L, sy + 16, L.neckW + 5);
      // shawl crossing
      for (const s of [-1, 1]) {
        c.beginPath(); c.moveTo(s * (L.neckW + 5), sy - 9); c.quadraticCurveTo(s * W * 0.9, sy + 6, s * W, sy + 26); c.lineTo(s * (W - 6), sy + 30); c.quadraticCurveTo(s * 2, sy + 22, s * (L.neckW + 3), sy - 8); c.closePath();
        c.fillStyle = rgba(shade(c2, -0.4), 0.55); c.fill();
        c.strokeStyle = rgba('#e0c060', 0.8); c.lineWidth = 0.5; c.stroke();
      }
      break;
    }
  }
  c.restore();
  // outline
  torsoPath(c, L);
  c.save(); c.clip(); shadeTorso(c, L); c.restore();
  torsoOutline(c, L);
  c.strokeStyle = rgba('#000000', 0.25); c.lineWidth = 0.5; c.stroke();
  drawNecklace(c, L, r);
  c.restore();
}

// ───────────────────────────────────────────── necklaces
function drawNecklace(c, L, r) {
  const n = L.necklace;
  if (!n || n === 'none') return;
  const sy = L.shY, col = L.neckC;
  const curve = (t, w, d) => [lerp(-w, w, t), sy - 8.5 + Math.sin(t * Math.PI) * d];
  if (n === 'pearls' || n === 'beads' || n === 'shells') {
    const N = n === 'pearls' ? 22 : 16;
    for (let k = 0; k <= N; k++) {
      const [x, y] = curve(k / N, L.neckW + 3, n === 'pearls' ? 8 : 10);
      if (n === 'shells' && k % 3 === 1) {
        c.save(); c.translate(x, y + 0.6); c.fillStyle = '#f8e8d8';
        c.beginPath(); c.moveTo(0, -1.2); c.lineTo(1.3, 0.8); c.quadraticCurveTo(0, 1.6, -1.3, 0.8); c.closePath(); c.fill();
        c.strokeStyle = '#c0a080'; c.lineWidth = 0.15; c.stroke(); c.restore();
        continue;
      }
      const bc = n === 'pearls' ? '#f4f0ea' : n === 'shells' ? '#8a6a4a' : [col, '#f8f4e8', '#1a1a1a', '#2a8a4a'][k % 4];
      const rr = n === 'pearls' ? 0.85 : n === 'shells' ? 0.45 : 0.9;
      c.fillStyle = rgrad(c, x - rr * 0.35, y - rr * 0.35, 0.05, rr * 1.2, [[0, '#ffffff'], [0.4, bc], [1, shade(bc, -0.4)]]);
      c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill();
    }
  } else if (n === 'chain' || n === 'pendant' || n === 'sharktooth' || n === 'medallion') {
    const w = L.neckW + 3, d = n === 'medallion' ? 18 : 12;
    c.strokeStyle = n === 'sharktooth' ? '#3a2a1a' : '#d8b048'; c.lineWidth = n === 'medallion' ? 0.9 : 0.4;
    c.beginPath(); for (let k = 0; k <= 20; k++) { const [x, y] = curve(k / 20, w, d); k ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
    if (n === 'medallion') {
      c.strokeStyle = 'rgba(120,80,10,0.6)'; c.lineWidth = 0.3; c.setLineDash([0.6, 0.5]);
      c.beginPath(); for (let k = 0; k <= 20; k++) { const [x, y] = curve(k / 20, w, d); k ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); c.setLineDash([]);
    }
    const [px, py] = curve(0.5, w, d);
    if (n === 'pendant') gem(c, px, py + 1.6, 1.6, col);
    if (n === 'sharktooth') {
      c.beginPath(); c.moveTo(px - 1.5, py); c.quadraticCurveTo(px - 0.6, py + 3, px + 0.3, py + 5); c.quadraticCurveTo(px + 0.6, py + 2.4, px + 1.5, py); c.closePath();
      c.fillStyle = vgrad(c, py, py + 5, [[0, '#f8f4ea'], [1, '#d0c8b0']]); c.fill(); c.strokeStyle = '#8a8070'; c.lineWidth = 0.15; c.stroke();
      c.strokeStyle = '#e0c050'; c.lineWidth = 0.55;
      c.beginPath(); for (let k = 0; k <= 20; k++) { const [x, y] = curve(k / 20, w + 1, d + 5); k ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
    }
    if (n === 'medallion') {
      c.fillStyle = rgrad(c, px - 1.2, py + 2, 0.3, 4.4, [[0, '#fff6c0'], [0.5, col], [1, shade(col, -0.45)]]);
      c.beginPath(); c.arc(px, py + 3.4, 4, 0, TAU); c.fill();
      c.strokeStyle = shade(col, -0.5); c.lineWidth = 0.3; c.stroke();
      c.beginPath(); c.arc(px, py + 3.4, 3, 0, TAU); c.stroke();
      c.fillStyle = shade(col, -0.55); c.font = 'bold 4px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(L.boss === 2 ? '☾' : '♠', px, py + 3.6);
    }
  } else if (n === 'stethoscope') {
    c.strokeStyle = '#2a2a30'; c.lineWidth = 1.1;
    c.beginPath(); c.moveTo(-L.neckW - 3, sy - 8); c.bezierCurveTo(-L.neckW - 5, sy + 6, -8, sy + 18, -5, sy + 24); c.stroke();
    c.beginPath(); c.moveTo(L.neckW + 3, sy - 8); c.bezierCurveTo(L.neckW + 5, sy + 4, 6, sy + 10, 4, sy + 14); c.stroke();
    c.fillStyle = rgrad(c, -5.5, sy + 24.5, 0.2, 2.4, [[0, '#ffffff'], [1, '#808890']]);
    c.beginPath(); c.arc(-5, sy + 25, 2, 0, TAU); c.fill();
    c.strokeStyle = '#a0a8b0'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(4, sy + 14); c.lineTo(3, sy + 16); c.stroke();
  } else if (n === 'scarf') {
    c.beginPath();
    c.moveTo(-L.neckW - 4, sy - 10); c.quadraticCurveTo(0, sy - 7, L.neckW + 4, sy - 10);
    c.lineTo(L.neckW + 5, sy - 3); c.quadraticCurveTo(0, sy + 1, -L.neckW - 5, sy - 3); c.closePath();
    c.fillStyle = vgrad(c, sy - 10, sy, [[0, shade(col, 0.2)], [1, shade(col, -0.3)]]); c.fill();
    c.beginPath(); c.moveTo(L.neckW - 1, sy - 3); c.quadraticCurveTo(L.neckW + 3, sy + 12, L.neckW + 1, sy + 26); c.lineTo(L.neckW + 6.5, sy + 26); c.quadraticCurveTo(L.neckW + 7, sy + 10, L.neckW + 5, sy - 3); c.closePath();
    c.fillStyle = hgrad(c, L.neckW, L.neckW + 7, [[0, shade(col, 0.1)], [1, shade(col, -0.35)]]); c.fill();
    c.strokeStyle = shade(col, -0.3); c.lineWidth = 0.35;
    for (let k = 0; k < 6; k++) { c.beginPath(); c.moveTo(L.neckW + 1.2 + k * 0.95, sy + 26); c.lineTo(L.neckW + 1.2 + k * 0.95, sy + 28.5); c.stroke(); }
    c.strokeStyle = rgba(shade(col, -0.5), 0.4); c.lineWidth = 0.4;
    c.beginPath(); c.moveTo(-L.neckW - 4, sy - 6.5); c.quadraticCurveTo(0, sy - 3, L.neckW + 4, sy - 6.5); c.stroke();
  }
}

// ───────────────────────────────────────────── cape (live: it moves)
export function drawCape(c, L, P, bottom) {
  if (!L.cape) return;
  const W = L.W, sy = L.shY;
  const wave = Math.sin(P.t * 1.3) * 1.5 + (P.walk != null ? Math.sin(P.walk * 2) * 2 : 0);
  c.save();
  // high collar behind the head
  if (L.boss !== 3) {
    c.beginPath();
    c.moveTo(-L.neckW - 3, sy - 7);
    c.bezierCurveTo(-W * 0.9, sy - 14, -W * 1.05, sy - 34, -W * 0.95, sy - 46);
    c.quadraticCurveTo(-W * 0.5, sy - 30, -L.neckW, sy - 18);
    c.lineTo(L.neckW, sy - 18);
    c.quadraticCurveTo(W * 0.5, sy - 30, W * 0.95, sy - 46);
    c.bezierCurveTo(W * 1.05, sy - 34, W * 0.9, sy - 14, L.neckW + 3, sy - 7);
    c.closePath();
    c.fillStyle = rgrad(c, 0, sy - 20, 2, W * 1.2, [[0, shade(L.capeLining, -0.4)], [0.6, L.capeLining], [1, shade(L.capeLining, 0.2)]]); c.fill();
    c.strokeStyle = L.boss === 4 ? '#e8b830' : rgba(shade(L.capeLining, 0.4), 0.8); c.lineWidth = 0.8; c.stroke();
  }
  c.beginPath();
  c.moveTo(-L.neckW - 2, sy - 8);
  c.bezierCurveTo(-W - 4, sy - 6, -W - 8, sy + 20, -W - 14 - wave, bottom);
  c.lineTo(W + 14 + wave, bottom);
  c.bezierCurveTo(W + 8, sy + 20, W + 4, sy - 6, L.neckW + 2, sy - 8);
  c.closePath();
  c.fillStyle = hgrad(c, -W - 14, W + 14, [[0, shade(L.cape, 0.15)], [0.5, shade(L.cape, -0.25)], [1, shade(L.cape, -0.1)]]); c.fill();
  // lining at the edges
  c.fillStyle = L.capeLining;
  for (const s of [-1, 1]) {
    c.beginPath(); c.moveTo(s * (W + 2), sy + 4); c.quadraticCurveTo(s * (W + 8), sy + 30, s * (W + 14 + wave * s), bottom); c.lineTo(s * (W + 10 + wave * s), bottom); c.quadraticCurveTo(s * (W + 5), sy + 30, s * (W + 1), sy + 6); c.fill();
  }
  c.strokeStyle = rgba('#000000', 0.3); c.lineWidth = 0.6;
  for (const k of [-0.6, -0.2, 0.25, 0.65]) { c.beginPath(); c.moveTo(k * W * 0.8, sy + 2); c.quadraticCurveTo(k * W * 1.2, sy + 40, k * (W + 14), bottom); c.stroke(); }
  c.restore();
}

// ───────────────────────────────────────────── limbs
export function limb(c, x0, y0, w0, x1, y1, w1, col, light = 0.12, dark = -0.28) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  c.beginPath();
  c.moveTo(x0 + nx * w0, y0 + ny * w0);
  c.lineTo(x1 + nx * w1, y1 + ny * w1);
  c.arc(x1, y1, w1, Math.atan2(ny, nx), Math.atan2(-ny, -nx), true);
  c.lineTo(x0 - nx * w0, y0 - ny * w0);
  c.arc(x0, y0, w0, Math.atan2(-ny, -nx), Math.atan2(ny, nx), true);
  c.closePath();
  // gradient across the limb, lit from the upper left
  const lx = nx * (nx < 0 || (nx === 0 && ny < 0) ? 1 : -1), ly = ny * (nx < 0 || (nx === 0 && ny < 0) ? 1 : -1);
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, w = Math.max(w0, w1);
  const g = c.createLinearGradient(mx + lx * w, my + ly * w, mx - lx * w, my - ly * w);
  g.addColorStop(0, shade(col, light)); g.addColorStop(0.45, col); g.addColorStop(1, shade(col, dark));
  c.fillStyle = g; c.fill();
  c.strokeStyle = rgba(shade(col, -0.55), 0.45); c.lineWidth = 0.35; c.stroke();
}

export function ik(sx, sy, hx, hy, l1, l2, side) {
  let dx = hx - sx, dy = hy - sy;
  let d = Math.hypot(dx, dy);
  const maxd = (l1 + l2) * 0.999;
  if (d > maxd) { hx = sx + (dx / d) * maxd; hy = sy + (dy / d) * maxd; dx = hx - sx; dy = hy - sy; d = maxd; }
  d = Math.max(d, Math.abs(l1 - l2) + 0.1);
  const a = Math.atan2(dy, dx);
  const A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const e1 = [sx + Math.cos(a + A) * l1, sy + Math.sin(a + A) * l1];
  const e2 = [sx + Math.cos(a - A) * l1, sy + Math.sin(a - A) * l1];
  const score = (e) => side * e[0] + 0.35 * e[1];
  const e = score(e1) > score(e2) ? e1 : e2;
  return [e[0], e[1], hx, hy];
}

export function drawArm(c, L, side, hand, P) {
  const sx = side * (L.W - 5.5), sy = L.shY + 2.5;
  const [ex, ey, hx, hy] = ik(sx, sy, hand.x, hand.y, L.l1, L.l2, side);
  const S = L.sleeve, sk = L.skin;
  const w0 = L.armW, w1 = L.armW * 0.8, w2 = L.armW * 0.62;
  const lerpP = (t) => [lerp(sx, ex, t), lerp(sy, ey, t)];
  const lerpF = (t) => [lerp(ex, hx, t), lerp(ey, hy, t)];
  if (S.type === 'none') {
    limb(c, sx, sy, w0 * 0.92, ex, ey, w1 * 0.9, sk, 0.2, -0.25);
    limb(c, ex, ey, w1 * 0.88, hx, hy, w2 * 0.85, sk, 0.2, -0.25);
  } else if (S.type === 'short' || S.type === 'puff') {
    limb(c, sx, sy, w0 * 0.9, ex, ey, w1 * 0.88, sk, 0.2, -0.25);
    limb(c, ex, ey, w1 * 0.86, hx, hy, w2 * 0.85, sk, 0.2, -0.25);
    const [mx, my] = lerpP(S.type === 'puff' ? 0.4 : 0.5);
    limb(c, sx, sy, w0 * (S.type === 'puff' ? 1.2 : 1.08), mx, my, w0 * (S.type === 'puff' ? 1.0 : 0.98), S.color);
    if (S.pattern === 'stripes') { c.save(); c.clip(); c.strokeStyle = S.color2; c.lineWidth = 2.6; for (let k = -2; k < 3; k++) { c.beginPath(); c.moveTo(sx - 12, sy + k * 6); c.lineTo(sx + 12, sy + k * 6 + 2); c.stroke(); } c.restore(); }
  } else {
    // long / rolled
    const rolled = S.type === 'rolled';
    limb(c, sx, sy, w0 * 1.08, ex, ey, w1 * 1.05, S.color);
    if (S.pattern === 'check') {
      c.save(); c.clip(); c.fillStyle = rgba(S.color2, 0.4); for (let k = -4; k < 6; k++) c.fillRect(sx - 15, sy + k * 7, 30, 2.6); c.restore();
    }
    if (rolled) {
      limb(c, ex, ey, w1 * 0.88, hx, hy, w2 * 0.85, sk, 0.2, -0.25);
      const [mx, my] = lerpF(0.28);
      limb(c, ex, ey, w1 * 1.06, mx, my, w1 * 1.02, shade(S.color, 0.05));
      c.strokeStyle = rgba(shade(S.color, -0.5), 0.5); c.lineWidth = 0.4;
      const [m2x, m2y] = lerpF(0.14);
      c.beginPath(); c.arc(m2x, m2y, w1 * 0.9, 0, TAU); c.stroke();
    } else {
      limb(c, ex, ey, w1 * 1.04, hx, hy, w2 * 1.08, S.color);
      if (S.pattern === 'check') { c.save(); c.clip(); c.fillStyle = rgba(S.color2, 0.4); for (let k = -4; k < 6; k++) c.fillRect(ex - 15, ey + k * 7, 30, 2.6); c.restore(); }
      const [cx, cy] = lerpF(0.86);
      limb(c, cx, cy, w2 * 1.12, hx, hy, w2 * 1.12, S.cuff || shade(S.color, -0.1));
      if (S.goldCuff) { c.strokeStyle = '#e0b84a'; c.lineWidth = 0.6; c.beginPath(); c.arc(cx, cy, w2 * 1.1, 0, TAU); c.stroke(); }
      if (S.ermine) limb(c, cx, cy, w2 * 1.5, hx, hy, w2 * 1.4, '#f4f0e8', 0.1, -0.15);
    }
    // elbow crease
    c.strokeStyle = rgba(shade(S.color, -0.55), 0.45); c.lineWidth = 0.45;
    c.beginPath(); c.moveTo(ex - side * 1, ey - 2); c.quadraticCurveTo(ex + side * 1.5, ey, ex - side * 0.5, ey + 2.2); c.stroke();
  }
  return { ex, ey, hx, hy, ang: Math.atan2(hy - ey, hx - ex) };
}

// ───────────────────────────────────────────── hands
function finger(c, L, x0, y0, x1, y1, w) {
  c.lineCap = 'round';
  c.strokeStyle = rgba(L.skinDD, 0.8); c.lineWidth = w + 0.5;
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  c.strokeStyle = L.skin; c.lineWidth = w;
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  c.strokeStyle = rgba(L.skinL, 0.7); c.lineWidth = w * 0.35;
  c.beginPath(); c.moveTo(x0 - 0.25, y0 - 0.1); c.lineTo(x1 - 0.25, y1 - 0.1); c.stroke();
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
  c.fillStyle = L.nailC;
  c.beginPath(); c.ellipse(x1 - dx / l * 0.5, y1 - dy / l * 0.5, w * 0.3, w * 0.4, Math.atan2(dy, dx) + Math.PI / 2, 0, TAU); c.fill();
}
function palm(c, L, w, h) {
  c.beginPath(); c.ellipse(0, 0, w, h, 0, 0, TAU);
  c.fillStyle = rgrad(c, -w * 0.3, -h * 0.3, 0.2, Math.max(w, h) * 1.2, [[0, L.skinL], [0.6, L.skin], [1, L.skinD]]); c.fill();
  c.strokeStyle = rgba(L.skinDD, 0.6); c.lineWidth = 0.35; c.stroke();
}

/** pose: rest | hold | thumb | open | fist | point | chin | card */
export function drawHand(c, L, x, y, ang, pose, side, extra) {
  const s = L.handS;
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  if (pose === 'open' || pose === 'chin' || pose === 'point' && false) c.rotate(side * 0.15);
  else c.rotate(ang - Math.PI / 2);
  // local: +y points along the forearm direction (towards the fingers)
  switch (pose) {
    case 'rest': {
      palm(c, L, 3.3, 3.6);
      for (let k = 0; k < 4; k++) {
        const fx = (k - 1.5) * 1.55;
        finger(c, L, fx, 1.8, fx * 1.1 - side * 0.2, 5.6 - Math.abs(k - 1.5) * 0.6, 1.45);
      }
      finger(c, L, -side * 2.6, -0.5, -side * 4.2, 2.6, 1.6);
      c.strokeStyle = rgba(L.skinDD, 0.35); c.lineWidth = 0.25;
      for (let k = 0; k < 4; k++) { c.beginPath(); c.arc((k - 1.5) * 1.55, 1.6, 0.5, Math.PI, TAU); c.stroke(); }
      break;
    }
    case 'hold': {
      palm(c, L, 3.2, 3.4);
      for (let k = 0; k < 4; k++) finger(c, L, (k - 1.5) * 1.5, 1.2, (k - 1.5) * 1.6 + side * 0.5, 3.6, 1.45);
      break;
    }
    case 'thumb': {
      finger(c, L, -side * 2.2, 0.6, -side * 0.2, -3.2, 1.7);
      break;
    }
    case 'open': {
      c.rotate(Math.PI);
      palm(c, L, 3.4, 3.8);
      c.strokeStyle = rgba(L.skinDD, 0.35); c.lineWidth = 0.3;
      c.beginPath(); c.moveTo(-2.2, -0.5); c.quadraticCurveTo(0, 0.6, 2.4, -1); c.moveTo(-1.6, 1.2); c.quadraticCurveTo(0.5, 1.5, 2.0, 0.6); c.stroke();
      for (let k = 0; k < 4; k++) {
        const a = -Math.PI / 2 + (k - 1.5) * 0.24;
        const bx = (k - 1.5) * 1.5, by = -2.8;
        const len = [4.2, 5.0, 4.8, 3.9][k];
        finger(c, L, bx, by, bx + Math.cos(a) * len, by + Math.sin(a) * len, 1.45);
      }
      finger(c, L, side * 2.8, 0.6, side * 5.6, -2.2, 1.6);
      break;
    }
    case 'fist': case 'point': case 'chin': {
      if (pose === 'chin') c.rotate(Math.PI);
      c.beginPath(); rrect(c, -3.4, -3, 6.8, 6.4, 2.6);
      c.fillStyle = rgrad(c, -1, -1.5, 0.2, 5.5, [[0, L.skinL], [0.6, L.skin], [1, L.skinD]]); c.fill();
      c.strokeStyle = rgba(L.skinDD, 0.6); c.lineWidth = 0.35; c.stroke();
      c.strokeStyle = rgba(L.skinDD, 0.45); c.lineWidth = 0.3;
      for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(-3.2 + (k + 1) * 1.65, 0.6); c.lineTo(-3.2 + (k + 1) * 1.65, 3.2); c.stroke(); }
      if (pose === 'fist') finger(c, L, -side * 3.0, -1.0, side * 0.8, 1.6, 1.6);
      else {
        finger(c, L, side * -1.6, -2.4, side * -1.8, -7.6, 1.45);
        finger(c, L, -side * 3.0, -0.2, -side * 1.2, 1.8, 1.55);
      }
      break;
    }
    case 'card': {
      palm(c, L, 3.0, 3.3);
      c.save(); c.translate(0, 4.2); c.rotate(0.25 * side);
      if (extra) c.drawImage(extra, -5.5 / s, -8 / s, 11 / s, 16 / s);
      c.restore();
      finger(c, L, -side * 2.3, 0.4, -side * 0.4, 3.6, 1.6);
      break;
    }
  }
  c.restore();
}

// ───────────────────────────────────────────── cards
export function drawFan(c, sprite, x, y, n, spread, rot) {
  if (n <= 0) return;
  const k = Math.min(n, 9);
  const total = Math.min(1.15, 0.13 * (k - 1) + 0.05) * spread;
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  for (let i = 0; i < k; i++) {
    const a = k === 1 ? 0 : -total / 2 + (total * i) / (k - 1);
    c.save(); c.rotate(a);
    c.drawImage(sprite, -6, -18.5, 12, 17);
    c.restore();
  }
  c.restore();
}

export function paintCardBack(c, w, h, col, accent) {
  c.save();
  rrect(c, 0.5, 0.5, w - 1, h - 1, w * 0.09);
  c.fillStyle = '#fbf8f0'; c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = Math.max(1, w * 0.015); c.stroke();
  const m = w * 0.08;
  rrect(c, m, m, w - 2 * m, h - 2 * m, w * 0.05);
  const g = c.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, shade(col, 0.2)); g.addColorStop(1, shade(col, -0.3));
  c.fillStyle = g; c.fill();
  c.save(); c.clip();
  c.strokeStyle = rgba(accent, 0.45); c.lineWidth = w * 0.02;
  const step = w * 0.12;
  c.beginPath();
  for (let k = -h; k < w + h; k += step) { c.moveTo(k, 0); c.lineTo(k + h, h); c.moveTo(k, h); c.lineTo(k + h, 0); }
  c.stroke();
  c.fillStyle = rgba('#ffffff', 0.85);
  c.font = `bold ${w * 0.42}px serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.beginPath(); c.ellipse(w / 2, h / 2, w * 0.26, w * 0.32, 0, 0, TAU); c.fillStyle = shade(col, -0.25); c.fill();
  c.strokeStyle = rgba(accent, 0.9); c.lineWidth = w * 0.025; c.stroke();
  c.fillStyle = accent; c.fillText('♠', w / 2, h / 2 + w * 0.02);
  c.restore();
  c.restore();
}

// ───────────────────────────────────────────── legs
export function drawLegs(c, L, P) {
  const ph = P.walk;
  const hipY = 8, legLen1 = 39, legLen2 = 37;
  const pants = L.pants, shoe = L.shoe;
  const legs = [];
  for (const side of [-1, 1]) {
    let a = 0, b = 0;
    if (ph != null) {
      const amp = L.skirt === 'long' ? 0.16 : 0.3;
      const s = Math.sin(ph + (side > 0 ? Math.PI : 0));
      a = s * amp;
      b = Math.max(0, -Math.sin(ph + (side > 0 ? Math.PI : 0) + 1.0)) * amp * 1.7;
    }
    const hx = side * L.W * 0.3, hy = hipY;
    const kx = hx + Math.sin(a) * legLen1, ky = hy + Math.cos(a) * legLen1;
    const a2 = a - b;
    const fx = kx + Math.sin(a2) * legLen2, fy = ky + Math.cos(a2) * legLen2;
    legs.push({ side, hx, hy, kx, ky, fx, fy, front: ph == null ? side < 0 : Math.sin(ph + (side > 0 ? Math.PI : 0)) > 0 });
  }
  legs.sort((p, q) => p.front - q.front);
  const longSkirt = L.skirt === 'long';
  for (const g of legs) {
    // shoe
    c.save(); c.translate(g.fx, g.fy);
    c.beginPath(); c.moveTo(-3.4, -2.4); c.quadraticCurveTo(-4, 2.6, -2, 2.8); c.lineTo(6.5, 2.8); c.quadraticCurveTo(7.6, 0.2, 4.6, -1.2); c.quadraticCurveTo(1, -3.2, -3.4, -2.4);
    c.fillStyle = vgrad(c, -3, 3, [[0, shade(shoe, 0.3)], [1, shade(shoe, -0.4)]]); c.fill();
    c.fillStyle = rgba('#ffffff', 0.3); c.beginPath(); c.ellipse(3.6, -0.8, 1.8, 0.6, -0.2, 0, TAU); c.fill();
    c.fillStyle = shade(shoe, -0.5); c.fillRect(-3.5, 2.3, 10.5, 0.9);
    c.restore();
    if (longSkirt) continue;
    if (L.skirt === 'knee') {
      limb(c, g.kx, g.ky, 2.6, g.fx, g.fy - 2, 2.1, L.legSkin || L.skin, 0.2, -0.25);
      continue;
    }
    const lw = L.W / 27;
    limb(c, g.hx, g.hy, 7.6 * lw, g.kx, g.ky, 5.6 * lw, pants);
    limb(c, g.kx, g.ky, 5.6 * lw, g.fx, g.fy - 2.2, 4.6 * lw, pants);
    c.strokeStyle = rgba(shade(pants, -0.5), 0.4); c.lineWidth = 0.35;
    c.beginPath(); c.moveTo(g.hx + 1, g.hy + 6); c.lineTo(g.kx + 0.5, g.ky); c.lineTo(g.fx + 0.5, g.fy - 3); c.stroke();
  }
  // hips / skirt
  if (L.skirt === 'long' || L.skirt === 'knee') {
    const bot = L.skirt === 'long' ? 86 : 58;
    const sw = ph != null ? Math.sin(ph) * 2 : 0;
    c.beginPath();
    c.moveTo(-L.W * 0.86, 4);
    c.quadraticCurveTo(-L.W - 2, bot * 0.5, -L.W - 8 + sw, bot);
    c.quadraticCurveTo(0, bot + 3, L.W + 8 + sw, bot);
    c.quadraticCurveTo(L.W + 2, bot * 0.5, L.W * 0.86, 4);
    c.closePath();
    c.fillStyle = hgrad(c, -L.W - 8, L.W + 8, [[0, shade(L.skirtC, 0.2)], [0.45, L.skirtC], [1, shade(L.skirtC, -0.4)]]); c.fill();
    c.strokeStyle = rgba(shade(L.skirtC, -0.5), 0.45); c.lineWidth = 0.6;
    for (const k of [-0.6, -0.2, 0.2, 0.6]) { c.beginPath(); c.moveTo(k * L.W * 0.8, 8); c.quadraticCurveTo(k * L.W, bot * 0.6, k * (L.W + 8) + sw, bot); c.stroke(); }
    if (L.outfit.type === 'robe') { c.strokeStyle = '#e8b830'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-L.W - 8 + sw, bot - 1); c.quadraticCurveTo(0, bot + 2, L.W + 8 + sw, bot - 1); c.stroke(); }
  } else {
    c.beginPath();
    c.moveTo(-L.W * 0.86, 2); c.lineTo(L.W * 0.86, 2); c.quadraticCurveTo(L.W * 0.86, 14, L.W * 0.62, 22); c.lineTo(-L.W * 0.62, 22); c.quadraticCurveTo(-L.W * 0.86, 14, -L.W * 0.86, 2); c.closePath();
    c.fillStyle = hgrad(c, -L.W, L.W, [[0, shade(pants, 0.15)], [1, shade(pants, -0.3)]]); c.fill();
    c.fillStyle = shade(pants, -0.45); c.fillRect(-L.W * 0.86, 2, L.W * 1.72, 2.4);
  }
}
