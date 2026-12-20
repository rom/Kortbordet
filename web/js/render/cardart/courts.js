// Court card illustrations (J, Q, K) – the showpiece of the card art.
//
// A figure is drawn once in a "half panel" coordinate system (100 units
// wide, head near the top, cut by a diagonal divider below the waist) and
// then repeated rotated 180° to give the traditional double-headed design.
// Three illustration styles: classic (French-suited woodcut colours with
// black outlines), nordic (Scandinavian folk art) and modern (flat).

import { roundRect, lighten, darken, rgba, rng, hash } from './util.js';
import { drawPip } from './suits.js';

const PAL = {
  classic: {
    red: '#c4282f', blue: '#2a4d9c', yellow: '#efbe35', black: '#1d1d24', green: '#2e7d4f', white: '#fbf7ec',
    skin: '#f8dcc3', skinShade: '#e2ad8c', gold: '#e3b23e', ink: '#141418', bg: '#fdfaf2', lips: '#b8322e',
  },
  nordic: {
    red: '#a9342a', blue: '#1f3d66', yellow: '#d9a43f', black: '#2c3b33', green: '#2f6a4a', white: '#f5ead2',
    skin: '#f5d4b6', skinShade: '#dca580', gold: '#d3a03c', ink: '#2a1d16', bg: '#f3e7cb', lips: '#a3302a',
  },
};

// Per-card design: who holds what, colours and patterns.
const SPECS = {
  KS: { item: 'sword', facing: 1, hair: '#e7e2d8', beard: true, robe: ['blue', 'black'], trim: 'yellow', pattern: 'fleur', eyes: '#3b5f8f', jewel: '#c4282f' },
  KH: { item: 'swordBehind', facing: -1, hair: '#d7a43c', beard: true, robe: ['red', 'yellow'], trim: 'blue', pattern: 'damask', eyes: '#3b6f5f', jewel: '#2a4d9c' },
  KD: { item: 'axe', facing: 1, hair: '#6e4426', beard: true, robe: ['yellow', 'red'], trim: 'blue', pattern: 'checks', eyes: '#5a3a22', jewel: '#2e7d4f' },
  KC: { item: 'orb', facing: -1, hair: '#2c2421', beard: true, robe: ['red', 'blue'], trim: 'yellow', pattern: 'dots', eyes: '#3a2a20', jewel: '#c4282f' },
  QS: { item: 'scepter', facing: 1, hair: '#2d211b', robe: ['blue', 'black'], trim: 'yellow', pattern: 'stripes', eyes: '#3a5a8a', jewel: '#c4282f' },
  QH: { item: 'rose', facing: -1, hair: '#e2b14b', robe: ['red', 'yellow'], trim: 'blue', pattern: 'fleur', eyes: '#3d6a8c', jewel: '#2a4d9c' },
  QD: { item: 'tulip', facing: 1, hair: '#7b4a2b', robe: ['yellow', 'blue'], trim: 'red', pattern: 'damask', eyes: '#4a3420', jewel: '#c4282f' },
  QC: { item: 'rose', facing: -1, hair: '#b0532a', robe: ['blue', 'red'], trim: 'yellow', pattern: 'checks', eyes: '#2f6a4a', jewel: '#2e7d4f' },
  JS: { item: 'sword', facing: -1, hair: '#e0b64e', robe: ['black', 'blue'], trim: 'yellow', pattern: 'stripes', eyes: '#3b5f8f', jewel: '#c4282f', moustache: false },
  JH: { item: 'axe', facing: 1, hair: '#9b4a25', robe: ['red', 'blue'], trim: 'yellow', pattern: 'dots', eyes: '#4a3a22', jewel: '#2a4d9c', moustache: true },
  JD: { item: 'halberd', facing: -1, hair: '#3a2a20', robe: ['yellow', 'red'], trim: 'blue', pattern: 'fleur', eyes: '#3a2a20', jewel: '#2e7d4f', moustache: true },
  JC: { item: 'lance', facing: 1, hair: '#c99a3e', robe: ['blue', 'red'], trim: 'yellow', pattern: 'damask', eyes: '#3d6a8c', jewel: '#c4282f', moustache: false },
};

let LW = 0.55; // outline width in panel units (set per style)

function ink(ctx, fill, pal, lw = LW) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (lw > 0) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = pal.ink;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

function goldGrad(ctx, x0, y0, x1, y1, pal) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, lighten(pal.gold, 0.45));
  g.addColorStop(0.45, pal.gold);
  g.addColorStop(0.55, darken(pal.gold, 0.18));
  g.addColorStop(1, lighten(pal.gold, 0.2));
  return g;
}

function steelGrad(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#f4f6f8');
  g.addColorStop(0.48, '#c9ced6');
  g.addColorStop(0.52, '#8c94a0');
  g.addColorStop(1, '#dfe3e8');
  return g;
}

// ---------------------------------------------------------------- patterns

function fleur(ctx, x, y, s, col) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(0, -1);
  ctx.bezierCurveTo(0.35, -0.6, 0.3, -0.1, 0, 0.2);
  ctx.bezierCurveTo(-0.3, -0.1, -0.35, -0.6, 0, -1);
  ctx.fill();
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sd * 0.1, 0.05);
    ctx.bezierCurveTo(sd * 0.4, -0.5, sd * 1.0, -0.3, sd * 0.75, 0.15);
    ctx.bezierCurveTo(sd * 0.65, -0.1, sd * 0.4, -0.05, sd * 0.25, 0.25);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillRect(-0.45, 0.2, 0.9, 0.18);
  ctx.beginPath();
  ctx.moveTo(-0.12, 0.38);
  ctx.lineTo(0, 0.8);
  ctx.lineTo(0.12, 0.38);
  ctx.fill();
  ctx.restore();
}

function folkFlower(ctx, x, y, s, petal, centre) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = petal;
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i / 5) * Math.PI * 2);
    ctx.beginPath();
    ctx.ellipse(0, -0.55, 0.3, 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = centre;
  ctx.beginPath();
  ctx.arc(0, 0, 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Fill the current clip region (bbox) with a textile pattern. */
function textile(ctx, kind, base, accent, pal, x0, y0, x1, y1, seed = 1) {
  ctx.fillStyle = base;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  // fabric shading
  const sh = ctx.createLinearGradient(x0, y0, x1, y0);
  sh.addColorStop(0, 'rgba(0,0,0,0.18)');
  sh.addColorStop(0.35, 'rgba(255,255,255,0.08)');
  sh.addColorStop(0.7, 'rgba(0,0,0,0.0)');
  sh.addColorStop(1, 'rgba(0,0,0,0.2)');
  const acc = accent;
  const step = 6;
  const k = TEX_SCALE;
  ctx.save();
  // draw motifs at a finer scale: map the bbox into pattern space
  ctx.translate(x0, y0);
  ctx.scale(k, k);
  x1 = x0 + (x1 - x0) / k;
  y1 = y0 + (y1 - y0) / k;
  const ox = x0, oy = y0;
  x0 = 0;
  y0 = 0;
  x1 -= ox;
  y1 -= oy;
  switch (kind) {
    case 'stripes':
      ctx.strokeStyle = acc;
      ctx.lineWidth = 1.6;
      for (let x = x0 - (y1 - y0); x < x1; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, y1);
        ctx.lineTo(x + (y1 - y0), y0);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(pal.white, 0.6);
      ctx.lineWidth = 0.35;
      for (let x = x0 - (y1 - y0) + 2.2; x < x1; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, y1);
        ctx.lineTo(x + (y1 - y0), y0);
        ctx.stroke();
      }
      break;
    case 'fleur':
      for (let y = y0, r = 0; y < y1 + step; y += step * 1.1, r++)
        for (let x = x0 + (r % 2) * step * 0.6; x < x1 + step; x += step * 1.2) fleur(ctx, x, y, 1.6, acc);
      break;
    case 'dots':
      for (let y = y0, r = 0; y < y1 + step; y += step * 0.8, r++)
        for (let x = x0 + (r % 2) * step * 0.5; x < x1 + step; x += step) {
          ctx.fillStyle = acc;
          ctx.beginPath();
          ctx.arc(x, y, 1.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = rgba(pal.white, 0.8);
          ctx.fillRect(x - 0.15, y - 2.2, 0.3, 0.8);
          ctx.fillRect(x - 0.15, y + 1.4, 0.3, 0.8);
        }
      break;
    case 'checks':
      for (let y = y0, r = 0; y < y1 + step; y += step * 0.7, r++)
        for (let x = x0 + (r % 2) * step * 0.5; x < x1 + step; x += step) {
          ctx.fillStyle = acc;
          ctx.beginPath();
          ctx.moveTo(x, y - step * 0.35);
          ctx.lineTo(x + step * 0.25, y);
          ctx.lineTo(x, y + step * 0.35);
          ctx.lineTo(x - step * 0.25, y);
          ctx.fill();
        }
      break;
    case 'damask':
      for (let y = y0, r = 0; y < y1 + step; y += step * 1.2, r++)
        for (let x = x0 + (r % 2) * step * 0.7; x < x1 + step; x += step * 1.4) {
          ctx.fillStyle = acc;
          for (let i = 0; i < 4; i++) {
            ctx.beginPath();
            const a = (i * Math.PI) / 2 + Math.PI / 4;
            ctx.ellipse(x + Math.cos(a) * 1.3, y + Math.sin(a) * 1.3, 1.3, 0.6, a, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = rgba(pal.white, 0.85);
          ctx.beginPath();
          ctx.arc(x, y, 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
      break;
    case 'rose': {
      // rosemåling: scrolling acanthus with flowers
      const r = rng(seed);
      ctx.strokeStyle = acc;
      ctx.lineWidth = 0.9;
      for (let y = y0; y < y1 + 10; y += 11) {
        ctx.beginPath();
        ctx.moveTo(x0 - 5, y);
        for (let x = x0 - 5; x < x1 + 10; x += 10) ctx.bezierCurveTo(x + 3, y - 5, x + 7, y + 5, x + 10, y);
        ctx.stroke();
        for (let x = x0 + r() * 4; x < x1 + 5; x += 10) folkFlower(ctx, x, y + (r() - 0.5) * 3, 2, acc, rgba(pal.white, 0.9));
      }
      break;
    }
    case 'ermine':
      ctx.fillStyle = pal.ink;
      for (let y = y0, r = 0; y < y1 + step; y += step * 0.9, r++)
        for (let x = x0 + (r % 2) * step * 0.5; x < x1 + step; x += step) {
          ctx.beginPath();
          ctx.moveTo(x, y - 1.6);
          ctx.quadraticCurveTo(x + 0.9, y + 0.6, x, y + 1.4);
          ctx.quadraticCurveTo(x - 0.9, y + 0.6, x, y - 1.6);
          ctx.fill();
          ctx.fillRect(x - 0.9, y - 1.9, 0.5, 0.5);
          ctx.fillRect(x - 0.25, y - 2.3, 0.5, 0.5);
          ctx.fillRect(x + 0.4, y - 1.9, 0.5, 0.5);
        }
      break;
  }
  ctx.restore();
  ctx.fillStyle = sh;
  ctx.fillRect(ox, oy, (x1 - x0) * k, (y1 - y0) * k);
}

let TEX_SCALE = 0.72;

/** Soft drapery folds over a garment region (call while clipped to it). */
function folds(ctx, pal, xs, y0, y1, bend = 1) {
  for (const x of xs) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.bezierCurveTo(x + 2 * bend, y0 + (y1 - y0) * 0.35, x - 2 * bend, y0 + (y1 - y0) * 0.7, x + bend, y1);
    ctx.lineWidth = 4.2;
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.stroke();
    ctx.translate(2.2, 0);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.stroke();
    ctx.restore();
  }
}

/** Gold braid trim along a polyline. */
function braid(ctx, pal, pts, w = 2.2) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.lineCap = 'butt';
  ctx.lineWidth = w + LW * 2;
  ctx.strokeStyle = pal.ink;
  ctx.stroke();
  ctx.lineWidth = w;
  ctx.strokeStyle = pal.gold;
  ctx.stroke();
  ctx.setLineDash([0.6, 1.2]);
  ctx.lineWidth = w * 0.45;
  ctx.strokeStyle = lighten(pal.gold, 0.6);
  ctx.stroke();
  ctx.restore();
}

/** Fill a path with a textile, then outline it. */
function patterned(ctx, path, pal, kind, base, accent, x0, y0, x1, y1, seed) {
  path();
  ctx.save();
  ctx.clip();
  textile(ctx, kind, base, accent, pal, x0, y0, x1, y1, seed);
  ctx.restore();
  path();
  ink(ctx, null, pal);
}

// ------------------------------------------------------------------ items

function hand(ctx, x, y, pal, flip = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip, 1);
  // fist wrapped around a vertical shaft
  ctx.beginPath();
  ctx.moveTo(-3.6, -2.6);
  ctx.bezierCurveTo(-1.5, -4.2, 3.4, -3.9, 4, -1.5);
  ctx.bezierCurveTo(4.4, 1, 3.6, 3.4, 1, 3.6);
  ctx.bezierCurveTo(-1.6, 3.8, -4.2, 2.4, -4.2, 0);
  ctx.closePath();
  const g = ctx.createRadialGradient(-0.5, -1.5, 0.5, 0, 0, 5);
  g.addColorStop(0, lighten(pal.skin, 0.25));
  g.addColorStop(1, pal.skinShade);
  ink(ctx, g, pal);
  ctx.lineWidth = LW * 0.6;
  ctx.strokeStyle = rgba(pal.ink, 0.75);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(1.2 + i * 0.1, -2.4 + i * 1.6);
    ctx.quadraticCurveTo(3.2, -1.9 + i * 1.6, 3.9, -1.1 + i * 1.6);
    ctx.stroke();
  }
  // thumb
  ctx.beginPath();
  ctx.moveTo(-2.8, -2.2);
  ctx.quadraticCurveTo(0, -3.6, 2, -2.2);
  ctx.stroke();
  ctx.restore();
}

function cuff(ctx, x, y, pal, col, w = 9) {
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y + 2);
  ctx.quadraticCurveTo(x, y + 0.5, x + w / 2, y + 2);
  ctx.lineTo(x + w / 2 - 0.5, y + 5.5);
  ctx.quadraticCurveTo(x, y + 4.5, x - w / 2 + 0.5, y + 5.5);
  ctx.closePath();
  ink(ctx, col, pal);
  ctx.fillStyle = rgba(pal.white, 0.8);
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.arc(x + i * 2.6, y + 3.3, 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function sleeve(ctx, from, to, pal, col, accent, pattern, nordic) {
  // tapered sleeve from shoulder to wrist
  const [x0, y0] = from, [x1, y1] = to;
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
  ctx.save();
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(x0 + nx * 7, y0 + ny * 7);
    ctx.quadraticCurveTo(x0 + dx * 0.5 + nx * 9, y0 + dy * 0.5 + ny * 9, x1 + nx * 4.5, y1 + ny * 4.5);
    ctx.lineTo(x1 - nx * 4.5, y1 - ny * 4.5);
    ctx.quadraticCurveTo(x0 + dx * 0.5 - nx * 6, y0 + dy * 0.5 - ny * 6, x0 - nx * 7, y0 - ny * 7);
    ctx.closePath();
  };
  patterned(ctx, path, pal, nordic ? 'rose' : pattern === 'stripes' ? 'dots' : 'stripes', col, accent, Math.min(x0, x1) - 12, Math.min(y0, y1) - 12, Math.max(x0, x1) + 12, Math.max(y0, y1) + 12, 3);
  // fold lines
  ctx.strokeStyle = rgba(pal.ink, 0.45);
  ctx.lineWidth = LW * 0.6;
  for (let i = 1; i <= 2; i++) {
    const t = 0.3 + i * 0.2;
    ctx.beginPath();
    ctx.moveTo(x0 + dx * t + nx * 4, y0 + dy * t + ny * 4);
    ctx.quadraticCurveTo(x0 + dx * (t + 0.08), y0 + dy * (t + 0.08), x0 + dx * t - nx * 3, y0 + dy * t - ny * 3);
    ctx.stroke();
  }
  ctx.restore();
}

function sword(ctx, x, yTop, yHand, pal, tilt = 0.05, jewel = '#c4282f') {
  ctx.save();
  ctx.translate(x, yHand);
  ctx.rotate(tilt);
  const len = yHand - yTop;
  // blade
  ctx.beginPath();
  ctx.moveTo(-1.8, -4);
  ctx.lineTo(-1.6, -len + 4);
  ctx.lineTo(0, -len);
  ctx.lineTo(1.6, -len + 4);
  ctx.lineTo(1.8, -4);
  ctx.closePath();
  ink(ctx, steelGrad(ctx, -1.8, 0, 1.8, 0), pal);
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(0, -len + 5);
  ctx.lineWidth = 0.35;
  ctx.strokeStyle = 'rgba(60,70,80,0.6)';
  ctx.stroke();
  // crossguard
  ctx.beginPath();
  ctx.moveTo(-7, -4.8);
  ctx.quadraticCurveTo(0, -3.2, 7, -4.8);
  ctx.quadraticCurveTo(7.8, -3.2, 6.8, -2.4);
  ctx.quadraticCurveTo(0, -1.6, -6.8, -2.4);
  ctx.quadraticCurveTo(-7.8, -3.2, -7, -4.8);
  ink(ctx, goldGrad(ctx, -7, -5, 7, -2, pal), pal);
  ctx.beginPath();
  ctx.arc(0, -3.4, 1.1, 0, Math.PI * 2);
  ink(ctx, jewel, pal, LW * 0.6);
  // grip & pommel
  ctx.beginPath();
  ctx.rect(-1.2, -2.2, 2.4, 9);
  ink(ctx, '#6b3d1e', pal);
  ctx.beginPath();
  ctx.arc(0, 8, 1.9, 0, Math.PI * 2);
  ink(ctx, goldGrad(ctx, -2, 6, 2, 10, pal), pal);
  ctx.restore();
}

function axe(ctx, x, yTop, yBot, pal) {
  ctx.save();
  ctx.translate(x, 0);
  ctx.beginPath();
  ctx.rect(-1.1, yTop, 2.2, yBot - yTop);
  const g = ctx.createLinearGradient(-1.1, 0, 1.1, 0);
  g.addColorStop(0, '#a0673a');
  g.addColorStop(0.5, '#7a4a26');
  g.addColorStop(1, '#4e2c14');
  ink(ctx, g, pal);
  // binding rings
  for (const yy of [yTop + 14, yTop + 16]) {
    ctx.beginPath();
    ctx.rect(-1.5, yy, 3, 1);
    ink(ctx, pal.gold, pal, LW * 0.5);
  }
  // axe head (crescent toward outside)
  ctx.beginPath();
  ctx.moveTo(1, yTop + 3);
  ctx.lineTo(6, yTop + 2);
  ctx.bezierCurveTo(10, yTop - 1, 12.5, yTop + 6, 12, yTop + 12);
  ctx.bezierCurveTo(10.5, yTop + 9.5, 8.5, yTop + 9.5, 6, yTop + 11);
  ctx.lineTo(1, yTop + 9);
  ctx.closePath();
  ink(ctx, steelGrad(ctx, 4, yTop, 15, yTop + 10), pal);
  ctx.beginPath();
  ctx.moveTo(-1, yTop + 4);
  ctx.lineTo(-5, yTop + 6);
  ctx.lineTo(-1, yTop + 8);
  ink(ctx, steelGrad(ctx, -5, 0, -1, 0), pal);
  // spike
  ctx.beginPath();
  ctx.moveTo(-1.1, yTop);
  ctx.lineTo(0, yTop - 5);
  ctx.lineTo(1.1, yTop);
  ink(ctx, '#d6dbe1', pal);
  ctx.restore();
}

function halberd(ctx, x, yTop, yBot, pal) {
  ctx.save();
  ctx.translate(x, 0);
  ctx.beginPath();
  ctx.rect(-0.9, yTop + 8, 1.8, yBot - yTop);
  ink(ctx, '#7a4a26', pal);
  ctx.beginPath();
  ctx.moveTo(0, yTop - 4);
  ctx.lineTo(1.4, yTop + 6);
  ctx.lineTo(0, yTop + 9);
  ctx.lineTo(-1.4, yTop + 6);
  ctx.closePath();
  ink(ctx, steelGrad(ctx, -1.4, 0, 1.4, 0), pal);
  ctx.beginPath();
  ctx.moveTo(0.8, yTop + 8);
  ctx.lineTo(9, yTop + 5);
  ctx.quadraticCurveTo(10.5, yTop + 11, 9, yTop + 17);
  ctx.lineTo(0.8, yTop + 15);
  ctx.closePath();
  ink(ctx, steelGrad(ctx, 0, yTop + 5, 10, yTop + 17), pal);
  ctx.beginPath();
  ctx.moveTo(-0.8, yTop + 9);
  ctx.lineTo(-6, yTop + 13);
  ctx.lineTo(-0.8, yTop + 13);
  ink(ctx, steelGrad(ctx, -6, 0, 0, 0), pal);
  // tassel
  ctx.fillStyle = pal.red;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(0, yTop + 17);
    ctx.quadraticCurveTo(i * 1.2, yTop + 20, i * 1.4, yTop + 23);
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = pal.red;
    ctx.stroke();
  }
  ctx.restore();
}

function lance(ctx, x, yTop, yBot, pal, flagCol, accent) {
  ctx.save();
  ctx.translate(x, 0);
  ctx.beginPath();
  ctx.moveTo(-1, yBot);
  ctx.lineTo(-0.7, yTop + 6);
  ctx.lineTo(0.7, yTop + 6);
  ctx.lineTo(1, yBot);
  ink(ctx, '#8a5a30', pal);
  ctx.beginPath();
  ctx.moveTo(0, yTop - 3);
  ctx.lineTo(1.6, yTop + 4);
  ctx.lineTo(0.8, yTop + 7);
  ctx.lineTo(-0.8, yTop + 7);
  ctx.lineTo(-1.6, yTop + 4);
  ctx.closePath();
  ink(ctx, steelGrad(ctx, -1.6, 0, 1.6, 0), pal);
  // pennant
  ctx.beginPath();
  ctx.moveTo(-0.7, yTop + 8);
  ctx.bezierCurveTo(-6, yTop + 6, -10, yTop + 12, -16, yTop + 10);
  ctx.lineTo(-11, yTop + 14);
  ctx.lineTo(-16, yTop + 18);
  ctx.bezierCurveTo(-10, yTop + 19, -6, yTop + 15, -0.7, yTop + 17);
  ctx.closePath();
  ink(ctx, flagCol, pal);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = accent;
  ctx.fillRect(-17, yTop + 11.5, 17, 2.2);
  ctx.restore();
  ctx.restore();
}

function scepter(ctx, x, yTop, yBot, pal, jewel) {
  ctx.save();
  ctx.translate(x, 0);
  ctx.beginPath();
  ctx.rect(-0.9, yTop + 5, 1.8, yBot - yTop - 5);
  ink(ctx, goldGrad(ctx, -1, 0, 1, 0, pal), pal);
  for (let yy = yTop + 12; yy < yBot - 2; yy += 9) {
    ctx.beginPath();
    ctx.ellipse(0, yy, 1.8, 0.9, 0, 0, Math.PI * 2);
    ink(ctx, pal.gold, pal, LW * 0.5);
  }
  fleur(ctx, 0, yTop + 3, 4, pal.ink);
  fleur(ctx, 0, yTop + 3, 3.5, pal.gold);
  ctx.beginPath();
  ctx.arc(0, yTop + 6, 1.4, 0, Math.PI * 2);
  ink(ctx, jewel, pal, LW * 0.5);
  ctx.restore();
}

function orb(ctx, x, y, pal, jewel) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
  const g = ctx.createRadialGradient(-2, -2, 0.5, 0, 0, 6);
  g.addColorStop(0, lighten(pal.gold, 0.6));
  g.addColorStop(0.6, pal.gold);
  g.addColorStop(1, darken(pal.gold, 0.35));
  ink(ctx, g, pal);
  ctx.beginPath();
  ctx.ellipse(0, 0, 5.5, 1.4, 0, 0, Math.PI * 2);
  ctx.moveTo(0, -5.5);
  ctx.lineTo(0, 5.5);
  ctx.lineWidth = LW;
  ctx.strokeStyle = pal.ink;
  ctx.stroke();
  for (const [jx, jy] of [[-3, 0.4], [3, 0.4], [0, 1.2]]) {
    ctx.beginPath();
    ctx.arc(jx, jy, 0.7, 0, Math.PI * 2);
    ctx.fillStyle = jewel;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.rect(-0.7, -10, 1.4, 4.6);
  ctx.rect(-2.2, -8.6, 4.4, 1.4);
  ink(ctx, pal.gold, pal, LW * 0.6);
  ctx.restore();
}

function rose(ctx, x, y, pal, col, tulip = false) {
  // stem from hand (x,y) up to head
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y + 2);
  ctx.bezierCurveTo(x + 2, y - 6, x + 1, y - 10, x + 4, y - 16);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#2f6a3a';
  ctx.stroke();
  for (const [lx, ly, a] of [[x + 1.4, y - 6, -0.8], [x + 2.2, y - 11, 0.9]]) {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(2.5, -2, 5, 0);
    ctx.quadraticCurveTo(2.5, 2, 0, 0);
    ink(ctx, '#3f8a4a', pal, LW * 0.6);
    ctx.restore();
  }
  const hx = x + 4, hy = y - 19;
  if (tulip) {
    ctx.beginPath();
    ctx.moveTo(hx - 4, hy - 3);
    ctx.lineTo(hx - 2, hy - 0.5);
    ctx.lineTo(hx, hy - 4);
    ctx.lineTo(hx + 2, hy - 0.5);
    ctx.lineTo(hx + 4, hy - 3);
    ctx.bezierCurveTo(hx + 4.5, hy + 2, hx + 3, hy + 4, hx, hy + 4);
    ctx.bezierCurveTo(hx - 3, hy + 4, hx - 4.5, hy + 2, hx - 4, hy - 3);
    const g = ctx.createLinearGradient(hx - 4, hy, hx + 4, hy);
    g.addColorStop(0, lighten(col, 0.3));
    g.addColorStop(1, darken(col, 0.2));
    ink(ctx, g, pal);
    ctx.beginPath();
    ctx.moveTo(hx, hy - 3);
    ctx.quadraticCurveTo(hx - 0.5, hy + 1, hx, hy + 3.5);
    ctx.lineWidth = LW * 0.6;
    ctx.stroke();
  } else {
    for (let i = 0; i < 3; i++) {
      const r = 4.6 - i * 1.4;
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + i * 0.6;
        const a2 = a + (Math.PI * 2) / 5;
        ctx.moveTo(hx, hy);
        ctx.arc(hx + Math.cos((a + a2) / 2) * r * 0.35, hy + Math.sin((a + a2) / 2) * r * 0.35, r * 0.75, a, a2);
      }
      ink(ctx, i === 0 ? col : i === 1 ? lighten(col, 0.15) : darken(col, 0.15), pal, LW * 0.5);
    }
    ctx.beginPath();
    ctx.arc(hx, hy, 0.9, 0, Math.PI * 2);
    ctx.fillStyle = darken(col, 0.4);
    ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------- head parts

function face(ctx, spec, rank, pal, nordic) {
  const f = 1.3; // 3/4 view offset toward the facing side (drawing is pre-mirrored)
  // neck
  ctx.beginPath();
  ctx.moveTo(44.5, 30);
  ctx.lineTo(44, 42);
  ctx.lineTo(56, 42);
  ctx.lineTo(55.5, 30);
  ink(ctx, pal.skinShade, pal);
  // ears
  for (const ex of [40.6, 59.4]) {
    ctx.beginPath();
    ctx.ellipse(ex, 23.5, 1.6, 2.8, 0, 0, Math.PI * 2);
    ink(ctx, pal.skin, pal, LW * 0.7);
  }
  // face shape
  ctx.beginPath();
  ctx.moveTo(40.8, 19);
  ctx.bezierCurveTo(40.8, 10.5, 59.2, 10.5, 59.2, 19);
  ctx.bezierCurveTo(59.4, 28, 56.2, 35.2, 50.6, 36.4);
  ctx.bezierCurveTo(44.2, 35.6, 40.6, 28, 40.8, 19);
  ctx.closePath();
  const g = ctx.createRadialGradient(48 + f, 21, 1, 50, 24, 13);
  g.addColorStop(0, lighten(pal.skin, 0.35));
  g.addColorStop(0.65, pal.skin);
  g.addColorStop(1, pal.skinShade);
  ink(ctx, g, pal);
  // cheeks
  for (const cx of [44.5 + f, 55.5 + f * 0.6]) {
    const cg = ctx.createRadialGradient(cx, 28, 0.2, cx, 28, nordic ? 4.2 : 3.2);
    cg.addColorStop(0, rgba('#e0605a', nordic ? 0.75 : 0.45));
    cg.addColorStop(1, rgba('#e0605a', 0));
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, 28, nordic ? 4.2 : 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // eyes
  const brow = spec.beard ? spec.hair : darken(spec.hair, 0.25);
  for (const [ex, sc] of [[45.6 + f, 1], [54.6 + f, 0.92]]) {
    ctx.save();
    ctx.translate(ex, 22.6);
    ctx.scale(sc, 1);
    ctx.beginPath();
    ctx.moveTo(-2.2, 0);
    ctx.quadraticCurveTo(0, -1.9, 2.2, 0);
    ctx.quadraticCurveTo(0, 1.4, -2.2, 0);
    ink(ctx, '#fffdf8', pal, LW * 0.5);
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.arc(0.35 * f, -0.1, 1.05, 0, Math.PI * 2);
    ctx.fillStyle = spec.eyes;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0.35 * f, -0.1, 0.5, 0, Math.PI * 2);
    ctx.fillStyle = '#111';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0.35 * f - 0.35, -0.45, 0.25, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.restore();
    // lid
    ctx.beginPath();
    ctx.moveTo(-2.4, 0.1);
    ctx.quadraticCurveTo(0, -2.1, 2.4, -0.1);
    ctx.lineWidth = rank === 'Q' ? 0.75 : 0.6;
    ctx.strokeStyle = pal.ink;
    ctx.stroke();
    if (rank === 'Q') {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(0.8 + i * 0.6, -1.3 + i * 0.3);
        ctx.lineTo(1.3 + i * 0.7, -2 + i * 0.35);
        ctx.lineWidth = 0.3;
        ctx.stroke();
      }
    }
    // brow
    ctx.beginPath();
    ctx.moveTo(-2.6, -2.4);
    ctx.quadraticCurveTo(0, rank === 'Q' ? -4.2 : -3.8, 2.6, rank === 'K' ? -2.2 : -2.8);
    ctx.lineWidth = rank === 'Q' ? 0.5 : 0.9;
    ctx.strokeStyle = brow;
    ctx.stroke();
    ctx.restore();
  }
  // nose
  ctx.beginPath();
  ctx.moveTo(50 + f * 0.6, 23.5);
  ctx.bezierCurveTo(50.6 + f * 1.4, 26, 51.8 + f, 28, 50.8 + f, 28.8);
  ctx.quadraticCurveTo(49.8 + f, 29.3, 48.8 + f * 0.5, 28.7);
  ctx.lineWidth = LW * 0.8;
  ctx.strokeStyle = rgba(pal.ink, 0.85);
  ctx.stroke();
  // mouth
  const my = 32;
  ctx.beginPath();
  ctx.moveTo(47.6 + f * 0.5, my);
  ctx.quadraticCurveTo(49 + f * 0.5, my - 0.8, 50 + f * 0.5, my - 0.3);
  ctx.quadraticCurveTo(51 + f * 0.5, my - 0.8, 52.6 + f * 0.5, my);
  ctx.quadraticCurveTo(50.2 + f * 0.5, my + (rank === 'Q' ? 1.9 : 1.4), 47.6 + f * 0.5, my);
  ink(ctx, pal.lips, pal, LW * 0.45);
  ctx.beginPath();
  ctx.moveTo(47.8 + f * 0.5, my);
  ctx.quadraticCurveTo(50 + f * 0.5, my + 0.4, 52.4 + f * 0.5, my);
  ctx.lineWidth = 0.35;
  ctx.strokeStyle = darken(pal.lips, 0.5);
  ctx.stroke();
  // chin dimple / smile lines
  ctx.beginPath();
  ctx.moveTo(46.4 + f * 0.4, 30.4);
  ctx.quadraticCurveTo(46.2 + f * 0.4, 31.6, 46.8 + f * 0.4, 32.6);
  ctx.lineWidth = 0.3;
  ctx.strokeStyle = rgba(pal.ink, 0.4);
  ctx.stroke();
}

function curls(ctx, pts, col, pal, r = 2.2) {
  for (const [x, y] of pts) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ink(ctx, col, pal, LW * 0.55);
    ctx.beginPath();
    ctx.arc(x + 0.3, y + 0.2, r * 0.55, Math.PI * 0.2, Math.PI * 1.6);
    ctx.lineWidth = 0.35;
    ctx.strokeStyle = darken(col, 0.4);
    ctx.stroke();
  }
}

function hairBack(ctx, spec, rank, pal) {
  const h = spec.hair;
  if (rank === 'K') {
    ctx.beginPath();
    ctx.moveTo(39, 14);
    ctx.bezierCurveTo(33, 22, 33, 34, 35, 42);
    ctx.lineTo(65, 42);
    ctx.bezierCurveTo(67, 34, 67, 22, 61, 14);
    ctx.closePath();
    ink(ctx, h, pal);
    curls(ctx, [[36, 30], [35.5, 35], [37, 40], [64, 30], [64.5, 35], [63, 40]], h, pal, 2.4);
  } else if (rank === 'Q') {
    ctx.beginPath();
    ctx.moveTo(39, 14);
    ctx.bezierCurveTo(32, 24, 33, 38, 31, 48);
    ctx.lineTo(40, 46);
    ctx.lineTo(60, 46);
    ctx.lineTo(69, 48);
    ctx.bezierCurveTo(67, 38, 68, 24, 61, 14);
    ctx.closePath();
    ink(ctx, h, pal);
    ctx.strokeStyle = darken(h, 0.35);
    ctx.lineWidth = 0.4;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(37 - i * 0.3, 18 + i * 4);
      ctx.quadraticCurveTo(34 - i * 0.2, 26 + i * 4, 35 - i * 0.4, 32 + i * 3);
      ctx.moveTo(63 + i * 0.3, 18 + i * 4);
      ctx.quadraticCurveTo(66 + i * 0.2, 26 + i * 4, 65 + i * 0.4, 32 + i * 3);
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(39.5, 14);
    ctx.bezierCurveTo(36, 20, 36.5, 28, 38, 32);
    ctx.quadraticCurveTo(40, 34, 42, 32);
    ctx.lineTo(58, 32);
    ctx.quadraticCurveTo(60, 34, 62, 32);
    ctx.bezierCurveTo(63.5, 28, 64, 20, 60.5, 14);
    ctx.closePath();
    ink(ctx, h, pal);
    curls(ctx, [[38.5, 31], [61.5, 31]], h, pal, 2);
  }
}

function hairFront(ctx, spec, rank, pal) {
  const h = spec.hair;
  // fringe under the crown / hat
  ctx.beginPath();
  ctx.moveTo(40.5, 19);
  ctx.bezierCurveTo(41, 13, 46, 12, 50, 12.2);
  ctx.bezierCurveTo(54, 12, 59, 13, 59.5, 19);
  if (rank === 'J') {
    ctx.bezierCurveTo(57, 16.5, 54, 17.5, 51, 16.2);
    ctx.bezierCurveTo(48, 17.6, 44, 16.8, 40.5, 19);
  } else if (rank === 'Q') {
    ctx.bezierCurveTo(57, 15, 52, 15, 50, 16.4);
    ctx.bezierCurveTo(48, 15, 43, 15, 40.5, 19);
  } else {
    ctx.bezierCurveTo(57, 16, 52, 15.5, 50, 16);
    ctx.bezierCurveTo(48, 15.5, 43, 16, 40.5, 19);
  }
  ink(ctx, h, pal, LW * 0.8);
  ctx.strokeStyle = darken(h, 0.3);
  ctx.lineWidth = 0.35;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(43 + i * 3.4, 13.4);
    ctx.quadraticCurveTo(43.5 + i * 3.4, 15.5, 42.5 + i * 3.6, 17);
    ctx.stroke();
  }
  if (rank === 'Q') {
    // side braids
    for (const sx of [39.5, 60.5]) {
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.ellipse(sx, 22 + i * 3.4, 1.7, 2, sx < 50 ? 0.3 : -0.3, 0, Math.PI * 2);
        ink(ctx, h, pal, LW * 0.5);
      }
      ctx.beginPath();
      ctx.arc(sx, 36, 0.9, 0, Math.PI * 2);
      ink(ctx, pal.red, pal, LW * 0.4);
    }
  }
}

function beard(ctx, spec, pal) {
  const h = spec.hair;
  ctx.beginPath();
  ctx.moveTo(41, 24);
  ctx.bezierCurveTo(41.5, 30, 43, 31, 45, 33);
  ctx.quadraticCurveTo(50, 30.5, 55, 33);
  ctx.bezierCurveTo(57, 31, 58.5, 30, 59, 24);
  ctx.bezierCurveTo(61, 33, 59, 41, 50, 45);
  ctx.bezierCurveTo(41, 41, 39, 33, 41, 24);
  ctx.closePath();
  ink(ctx, h, pal);
  ctx.strokeStyle = darken(h, 0.35);
  ctx.lineWidth = 0.4;
  for (let i = 0; i < 7; i++) {
    const x = 43 + i * 2.3;
    ctx.beginPath();
    ctx.moveTo(x, 34 + Math.abs(3 - i) * -0.5);
    ctx.bezierCurveTo(x + 1, 37, x - 1, 40, x + 0.3 * (i - 3), 43 - Math.abs(3 - i) * 0.9);
    ctx.stroke();
  }
  curls(ctx, [[46, 42], [50, 44], [54, 42]], h, pal, 1.6);
  // moustache
  moustache(ctx, h, pal, 1.2);
  // lips peek between
  ctx.beginPath();
  ctx.ellipse(50.6, 32.6, 1.8, 0.7, 0, 0, Math.PI * 2);
  ctx.fillStyle = pal.lips;
  ctx.fill();
}

function moustache(ctx, h, pal, s = 1) {
  ctx.save();
  ctx.translate(50.6, 30.4);
  ctx.scale(s, s);
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, -0.2);
    ctx.bezierCurveTo(sd * 2, -1.2, sd * 4, -0.6, sd * 5.2, 0.8);
    ctx.bezierCurveTo(sd * 4.6, 0.2, sd * 3, 0.6, 0, 0.6);
    ctx.closePath();
    ink(ctx, h, pal, LW * 0.5);
  }
  ctx.restore();
}

function kingCrown(ctx, pal, spec, nordic) {
  // velvet cap
  ctx.beginPath();
  ctx.moveTo(41, 12);
  ctx.bezierCurveTo(41, 1, 59, 1, 59, 12);
  ink(ctx, nordic ? pal.red : darken(pal.red, 0.05), pal);
  // points
  const xs = [39.4, 44.7, 50, 55.3, 60.6];
  ctx.beginPath();
  ctx.moveTo(39, 13.5);
  for (let i = 0; i < xs.length; i++) {
    const top = i === 2 ? -1.5 : i === 0 || i === 4 ? 3 : 1;
    if (nordic) {
      // tulip-tipped folk crown
      ctx.lineTo(xs[i] - 1.6, 9);
      ctx.quadraticCurveTo(xs[i] - 2.2, top + 2, xs[i], top);
      ctx.quadraticCurveTo(xs[i] + 2.2, top + 2, xs[i] + 1.6, 9);
    } else {
      ctx.lineTo(xs[i] - 1.1, 9);
      ctx.lineTo(xs[i], top + 2);
      ctx.lineTo(xs[i] + 1.1, 9);
    }
    if (i < xs.length - 1) ctx.lineTo(xs[i] + 2.65, 10.5);
  }
  ctx.lineTo(61, 13.5);
  ctx.closePath();
  ink(ctx, goldGrad(ctx, 39, 0, 61, 14, pal), pal);
  if (!nordic) {
    for (let i = 0; i < xs.length; i++) {
      const top = i === 2 ? -1.5 : i === 0 || i === 4 ? 3 : 1;
      ctx.beginPath();
      ctx.arc(xs[i], top + 1.2, 1.1, 0, Math.PI * 2);
      ink(ctx, i === 2 ? spec.jewel : '#fbf3e0', pal, LW * 0.5);
    }
    fleur(ctx, 50, -2.4, 2.2, pal.gold);
  }
  // band
  ctx.beginPath();
  ctx.moveTo(38.8, 11.4);
  ctx.quadraticCurveTo(50, 9.6, 61.2, 11.4);
  ctx.lineTo(61.2, 14.8);
  ctx.quadraticCurveTo(50, 13, 38.8, 14.8);
  ctx.closePath();
  ink(ctx, goldGrad(ctx, 39, 10, 61, 15, pal), pal);
  const jewels = [spec.jewel, '#2e7d4f', spec.jewel, '#2a4d9c', spec.jewel];
  for (let i = 0; i < 5; i++) {
    const x = 41.5 + i * 4.25;
    ctx.beginPath();
    if (i % 2) ctx.rect(x - 0.9, 11.3, 1.8, 2);
    else ctx.ellipse(x, 12.3, 1.1, 1.3, 0, 0, Math.PI * 2);
    ink(ctx, jewels[i], pal, LW * 0.45);
    ctx.beginPath();
    ctx.arc(x - 0.3, 11.8, 0.3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fill();
  }
}

function queenCrown(ctx, pal, spec, nordic) {
  // coronet with arches and pearls
  ctx.beginPath();
  ctx.moveTo(41.5, 12.5);
  const n = nordic ? 5 : 7;
  for (let i = 0; i <= n; i++) {
    const x = 41.5 + (17 * i) / n;
    const up = i % 2 === 0 ? 4.2 : 6.6;
    if (i > 0) ctx.quadraticCurveTo(x - 17 / n / 2, 12.5 - up - (nordic ? 1.5 : 0), x, 12.5 - (i % 2 ? 4.5 : 2.4));
  }
  ctx.lineTo(58.5, 12.5);
  ctx.closePath();
  ink(ctx, goldGrad(ctx, 41, 4, 59, 13, pal), pal);
  for (let i = 0; i <= n; i++) {
    const x = 41.5 + (17 * i) / n;
    ctx.beginPath();
    ctx.arc(x, 12.5 - (i % 2 ? 4.8 : 2.6), 0.75, 0, Math.PI * 2);
    ink(ctx, '#fffaf0', pal, LW * 0.35);
  }
  ctx.beginPath();
  ctx.moveTo(41, 11.5);
  ctx.quadraticCurveTo(50, 10, 59, 11.5);
  ctx.lineTo(59, 13.6);
  ctx.quadraticCurveTo(50, 12.2, 41, 13.6);
  ctx.closePath();
  ink(ctx, goldGrad(ctx, 41, 11, 59, 14, pal), pal);
  ctx.beginPath();
  ctx.moveTo(50, 7.5);
  ctx.lineTo(51.3, 9.6);
  ctx.lineTo(50, 11.7);
  ctx.lineTo(48.7, 9.6);
  ctx.closePath();
  ink(ctx, spec.jewel, pal, LW * 0.4);
}

function jackHat(ctx, pal, spec, nordic) {
  const col = pal[spec.robe[0]];
  // feather plume
  ctx.beginPath();
  ctx.moveTo(56, 9);
  ctx.bezierCurveTo(64, 2, 70, 4, 74, 14);
  ctx.bezierCurveTo(70, 9, 66, 8, 58, 11);
  ctx.closePath();
  ink(ctx, nordic ? pal.white : pal[spec.trim], pal);
  ctx.strokeStyle = rgba(pal.ink, 0.6);
  ctx.lineWidth = 0.3;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.moveTo(58 + i * 2, 9 - Math.sin(i / 2) * 1.2);
    ctx.lineTo(60 + i * 2.1, 6.5 + i * 0.6);
    ctx.stroke();
  }
  // beret crown
  ctx.beginPath();
  ctx.moveTo(38.5, 13.5);
  ctx.bezierCurveTo(36, 5, 48, 1.5, 56, 3.5);
  ctx.bezierCurveTo(64, 5.5, 64, 11, 61.5, 13.5);
  ctx.closePath();
  const g = ctx.createLinearGradient(40, 2, 60, 14);
  g.addColorStop(0, lighten(col, 0.2));
  g.addColorStop(1, darken(col, 0.25));
  ink(ctx, g, pal);
  // brim band
  ctx.beginPath();
  ctx.moveTo(38, 12);
  ctx.quadraticCurveTo(50, 9.6, 62, 12);
  ctx.lineTo(62, 15.2);
  ctx.quadraticCurveTo(50, 12.8, 38, 15.2);
  ctx.closePath();
  ink(ctx, pal[spec.trim], pal);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = rgba(pal.ink, 0.5);
  for (let x = 38; x < 62; x += 2.4) ctx.fillRect(x, 10, 0.5, 6);
  ctx.restore();
  // brooch
  ctx.beginPath();
  ctx.arc(56.5, 11.2, 1.6, 0, Math.PI * 2);
  ink(ctx, goldGrad(ctx, 55, 10, 58, 13, pal), pal, LW * 0.5);
  ctx.beginPath();
  ctx.arc(56.5, 11.2, 0.8, 0, Math.PI * 2);
  ctx.fillStyle = spec.jewel;
  ctx.fill();
}

// ------------------------------------------------------------------- body

function body(ctx, spec, rank, pal, nordic, suit) {
  const main = pal[spec.robe[0]], second = pal[spec.robe[1]], trim = pal[spec.trim];
  const pattern = nordic ? 'rose' : spec.pattern;
  // robe silhouette
  const robePath = () => {
    ctx.beginPath();
    ctx.moveTo(6, 96);
    ctx.lineTo(10, 60);
    ctx.bezierCurveTo(12, 49, 25, 43.5, 40, 41.5);
    ctx.lineTo(60, 41.5);
    ctx.bezierCurveTo(75, 43.5, 88, 49, 90, 60);
    ctx.lineTo(94, 96);
    ctx.closePath();
  };
  robePath();
  ctx.save();
  ctx.clip();
  // two-tone robe split at the placket
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 30, 50, 70);
  ctx.clip();
  textile(ctx, pattern, main, nordic ? lighten(pal.yellow, 0.1) : second === pal.black ? pal.yellow : darken(second, 0.05), pal, 0, 30, 50, 100, hash(suit) & 255);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.rect(50, 30, 50, 100);
  ctx.clip();
  textile(ctx, nordic ? 'rose' : spec.pattern === 'stripes' ? 'damask' : 'stripes', second, nordic ? pal.red : second === pal.yellow ? pal.red : pal.yellow, pal, 50, 30, 100, 100, 9);
  ctx.restore();
  // placket
  ctx.beginPath();
  ctx.moveTo(45, 41);
  ctx.lineTo(43, 100);
  ctx.lineTo(57, 100);
  ctx.lineTo(55, 41);
  ctx.closePath();
  ctx.save();
  ctx.clip();
  textile(ctx, nordic ? 'rose' : 'checks', trim, rgba(pal.ink, 0.35), pal, 42, 40, 58, 100, 4);
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(45, 41);
  ctx.lineTo(43, 100);
  ctx.moveTo(57, 100);
  ctx.lineTo(55, 41);
  ink(ctx, null, pal);
  for (let y = 50; y < 96; y += 8) {
    ctx.beginPath();
    ctx.arc(50, y, 1.3, 0, Math.PI * 2);
    ink(ctx, goldGrad(ctx, 49, y - 1, 51, y + 1, pal), pal, LW * 0.5);
  }
  ctx.restore();
  robePath();
  ink(ctx, null, pal);
  braid(ctx, pal, [[45, 41.5], [43, 100]]);
  braid(ctx, pal, [[55, 41.5], [57, 100]]);

  if (rank === 'K') {
    // ermine mantle collar
    patterned(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(14, 50);
      ctx.bezierCurveTo(22, 44, 34, 41, 44, 43);
      ctx.lineTo(50, 49);
      ctx.lineTo(56, 43);
      ctx.bezierCurveTo(66, 41, 78, 44, 86, 50);
      ctx.lineTo(85, 55);
      ctx.bezierCurveTo(74, 50, 62, 51, 52, 56);
      ctx.lineTo(48, 56);
      ctx.bezierCurveTo(38, 51, 26, 50, 15, 55);
      ctx.closePath();
    }, pal, 'ermine', pal.white, pal.ink, 10, 38, 90, 60);
    // chain of office
    ctx.beginPath();
    ctx.moveTo(34, 52);
    ctx.quadraticCurveTo(50, 68, 66, 52);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = pal.gold;
    ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const x = (1 - t) * (1 - t) * 34 + 2 * (1 - t) * t * 50 + t * t * 66;
      const y = (1 - t) * (1 - t) * 52 + 2 * (1 - t) * t * 68 + t * t * 52;
      ctx.beginPath();
      ctx.arc(x, y, 0.9, 0, Math.PI * 2);
      ink(ctx, pal.gold, pal, LW * 0.4);
    }
    ctx.beginPath();
    ctx.arc(50, 60.5, 2.8, 0, Math.PI * 2);
    ink(ctx, goldGrad(ctx, 47, 58, 53, 63, pal), pal);
    drawPip(ctx, suit, 50, 60.5, 3.2, suit === 'H' || suit === 'D' ? pal.red : pal.ink, { detail: false });
  } else if (rank === 'Q') {
    // bodice neckline + pearls
    ctx.beginPath();
    ctx.moveTo(38, 42);
    ctx.quadraticCurveTo(50, 56, 62, 42);
    ctx.lineTo(60, 41.4);
    ctx.lineTo(40, 41.4);
    ctx.closePath();
    ink(ctx, pal.skin, pal);
    ctx.beginPath();
    ctx.moveTo(36, 42);
    ctx.quadraticCurveTo(50, 59, 64, 42);
    ctx.quadraticCurveTo(50, 55, 36, 42);
    ink(ctx, pal[spec.trim], pal, LW * 0.6);
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const x = (1 - t) * (1 - t) * 41 + 2 * (1 - t) * t * 50 + t * t * 59;
      const y = (1 - t) * (1 - t) * 43 + 2 * (1 - t) * t * 51 + t * t * 43;
      ctx.beginPath();
      ctx.arc(x, y, 0.75, 0, Math.PI * 2);
      ink(ctx, '#fffaf0', pal, LW * 0.3);
    }
    ctx.beginPath();
    ctx.moveTo(50, 47.5);
    ctx.lineTo(51.4, 49.6);
    ctx.lineTo(50, 52);
    ctx.lineTo(48.6, 49.6);
    ctx.closePath();
    ink(ctx, spec.jewel, pal, LW * 0.4);
  } else {
    // jack: pleated collar (ruff) and shoulder pieces
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (0.05 + (i / 10) * 0.9);
      const x = 50 - Math.cos(a) * 13, y = 41 + Math.sin(a) * 5;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.quadraticCurveTo(50 - Math.cos(a - 0.15) * 15.5, 41 + Math.sin(a - 0.15) * 7.5, x, y);
    }
    ctx.lineTo(56, 38);
    ctx.lineTo(44, 38);
    ctx.closePath();
    ink(ctx, pal.white, pal);
    for (const sx of [21, 79]) {
      ctx.beginPath();
      ctx.moveTo(sx - 10, 54);
      ctx.quadraticCurveTo(sx, 42, sx + 10, 50);
      ctx.lineTo(sx + 8, 58);
      ctx.quadraticCurveTo(sx, 52, sx - 9, 60);
      ctx.closePath();
      ink(ctx, pal[spec.trim], pal);
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.arc(sx + k * 4, 51 + Math.abs(k) * 1.2, 0.8, 0, Math.PI * 2);
        ink(ctx, pal.gold, pal, LW * 0.4);
      }
    }
  }
}

// ------------------------------------------------------------------ figure

function drawFigure(ctx, card, style) {
  const nordic = style === 'nordic';
  const pal = PAL[nordic ? 'nordic' : 'classic'];
  const spec = SPECS[card];
  const rank = card[0], suit = card[1];
  LW = nordic ? 0.7 : 0.55;
  const f = spec.facing;
  ctx.save();
  if (f < 0) {
    ctx.translate(100, 0);
    ctx.scale(-1, 1);
  }
  const leftHanded = spec.item === 'orb' || spec.item === 'swordBehind';
  const itemCol = pal[spec.robe[leftHanded ? 1 : 0]];
  // items behind the figure
  if (spec.item === 'swordBehind') {
    ctx.save();
    ctx.translate(28.5, 66);
    ctx.rotate(0.26);
    sword(ctx, 0, -78, 0, pal, 0, spec.jewel);
    ctx.restore();
  }
  if (rank === 'Q') {
    // veil
    ctx.beginPath();
    ctx.moveTo(42, 8);
    ctx.bezierCurveTo(28, 14, 26, 40, 22, 56);
    ctx.lineTo(78, 56);
    ctx.bezierCurveTo(74, 40, 72, 14, 58, 8);
    ctx.closePath();
    ctx.fillStyle = nordic ? rgba(pal.white, 0.95) : rgba('#ffffff', 0.85);
    ink(ctx, ctx.fillStyle, pal, LW * 0.6);
    ctx.strokeStyle = rgba(pal.ink, 0.25);
    ctx.lineWidth = 0.35;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(36 - i * 0.6, 18 + i * 6);
      ctx.quadraticCurveTo(30 - i, 30 + i * 4, 27 - i * 0.5, 54);
      ctx.moveTo(64 + i * 0.6, 18 + i * 6);
      ctx.quadraticCurveTo(70 + i, 30 + i * 4, 73 + i * 0.5, 54);
      ctx.stroke();
    }
  }
  hairBack(ctx, spec, rank, pal);
  body(ctx, spec, rank, pal, nordic, suit);
  face(ctx, spec, rank, pal, nordic);
  if (spec.beard) beard(ctx, spec, pal);
  else if (spec.moustache) moustache(ctx, darken(spec.hair, 0.1), pal, 0.8);
  hairFront(ctx, spec, rank, pal);
  if (rank === 'K') kingCrown(ctx, pal, spec, nordic);
  else if (rank === 'Q') queenCrown(ctx, pal, spec, nordic);
  else jackHat(ctx, pal, spec, nordic);

  // arm + hand + front items
  const shoulder = [76, 50];
  switch (spec.item) {
    case 'sword':
      sleeve(ctx, shoulder, [71, 64], pal, itemCol, pal.white, spec.pattern, nordic);
      cuff(ctx, 71, 60, pal, pal[spec.trim]);
      sword(ctx, 70.5, 2, 60, pal, 0.06, spec.jewel);
      hand(ctx, 70.5, 61, pal);
      break;
    case 'swordBehind':
      sleeve(ctx, [25, 52], [28, 68], pal, itemCol, pal.white, spec.pattern, nordic);
      cuff(ctx, 28, 64, pal, pal[spec.trim]);
      hand(ctx, 28.5, 65, pal, -1);
      break;
    case 'axe':
    case 'halberd':
    case 'lance':
    case 'scepter': {
      const x = spec.item === 'axe' ? 73 : spec.item === 'halberd' ? 74 : spec.item === 'lance' ? 75 : 72;
      if (spec.item === 'axe') axe(ctx, 73, 6, 80, pal);
      if (spec.item === 'halberd') halberd(ctx, 74, 2, 80, pal);
      if (spec.item === 'lance') lance(ctx, 75, 0, 80, pal, pal[spec.trim], pal[spec.robe[0]]);
      if (spec.item === 'scepter') scepter(ctx, 72, 12, 80, pal, spec.jewel);
      sleeve(ctx, shoulder, [x - 1, 60], pal, itemCol, pal.white, spec.pattern, nordic);
      cuff(ctx, x - 1, 56, pal, pal[spec.trim]);
      hand(ctx, x, 57, pal);
      break;
    }
    case 'orb':
      sleeve(ctx, [25, 52], [31, 68], pal, itemCol, pal.white, spec.pattern, nordic);
      cuff(ctx, 30, 64, pal, pal[spec.trim]);
      orb(ctx, 30, 56, pal, spec.jewel);
      hand(ctx, 30, 65, pal, -1);
      break;
    case 'rose':
    case 'tulip':
      sleeve(ctx, shoulder, [66, 64], pal, itemCol, pal.white, spec.pattern, nordic);
      cuff(ctx, 66, 60, pal, pal[spec.trim]);
      rose(ctx, 66, 58, pal, spec.item === 'tulip' ? pal.yellow === itemCol ? pal.red : pal.yellow : pal.red, spec.item === 'tulip');
      hand(ctx, 66, 61, pal);
      break;
  }
  ctx.restore();
}

// ------------------------------------------------------------ modern style

const MODERN = {
  S: { a: '#24304a', b: '#3d5a80', c: '#98c1d9', d: '#e0fbfc' },
  C: { a: '#1f3d36', b: '#2a6f5f', c: '#8fc1a9', d: '#eef7f1' },
  H: { a: '#9e2a2b', b: '#e63946', c: '#f4a29a', d: '#fff1ee' },
  D: { a: '#b5452c', b: '#f07b3f', c: '#ffd166', d: '#fff8e7' },
};

function drawModern(ctx, card) {
  const rank = card[0], suit = card[1];
  const p = MODERN[suit];
  const f = SPECS[card].facing;
  ctx.save();
  if (f < 0) {
    ctx.translate(100, 0);
    ctx.scale(-1, 1);
  }
  // big geometric backdrop
  ctx.fillStyle = p.d;
  ctx.fillRect(0, 0, 100, 100);
  ctx.fillStyle = p.c;
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.arc(50, 26, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  // item: simple geometric
  ctx.fillStyle = p.a;
  if (rank === 'K') {
    ctx.fillRect(76, 8, 3, 70);
    ctx.fillRect(70, 58, 15, 3);
  } else if (rank === 'Q') {
    ctx.fillRect(75, 30, 2, 50);
    ctx.beginPath();
    ctx.arc(76, 28, 5, 0, Math.PI * 2);
    ctx.fillStyle = p.b;
    ctx.fill();
  } else {
    ctx.fillRect(76, 4, 2.4, 80);
    ctx.beginPath();
    ctx.moveTo(77.2, 0);
    ctx.lineTo(81, 8);
    ctx.lineTo(73.4, 8);
    ctx.fill();
  }
  // body: two colour blocks with a diagonal
  ctx.beginPath();
  ctx.moveTo(10, 100);
  ctx.lineTo(14, 56);
  ctx.quadraticCurveTo(18, 44, 40, 42);
  ctx.lineTo(60, 42);
  ctx.quadraticCurveTo(82, 44, 86, 56);
  ctx.lineTo(90, 100);
  ctx.closePath();
  ctx.fillStyle = p.b;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = p.a;
  ctx.beginPath();
  ctx.moveTo(50, 40);
  ctx.lineTo(100, 40);
  ctx.lineTo(100, 100);
  ctx.lineTo(30, 100);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = p.c;
  for (let i = 0; i < 4; i++) ctx.fillRect(48 - i * 6, 56 + i * 9, 4, 4);
  // collar V
  ctx.fillStyle = p.d;
  ctx.beginPath();
  ctx.moveTo(40, 42);
  ctx.lineTo(50, rank === 'Q' ? 58 : 54);
  ctx.lineTo(60, 42);
  ctx.fill();
  ctx.restore();
  // hand
  ctx.fillStyle = '#f2c9a5';
  ctx.beginPath();
  ctx.arc(77.5, 64, 4, 0, Math.PI * 2);
  ctx.fill();
  // neck + head
  ctx.fillStyle = '#e8b892';
  ctx.fillRect(45, 30, 10, 13);
  ctx.fillStyle = '#f2c9a5';
  ctx.beginPath();
  ctx.ellipse(50, 24, 9.5, 11.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // hair
  ctx.fillStyle = p.a;
  ctx.beginPath();
  if (rank === 'Q') {
    ctx.moveTo(40, 22);
    ctx.quadraticCurveTo(38, 10, 50, 11);
    ctx.quadraticCurveTo(62, 10, 60, 22);
    ctx.lineTo(63, 42);
    ctx.lineTo(57, 42);
    ctx.lineTo(57, 20);
    ctx.quadraticCurveTo(50, 15, 43, 20);
    ctx.lineTo(43, 42);
    ctx.lineTo(37, 42);
    ctx.closePath();
  } else {
    ctx.moveTo(40.5, 22);
    ctx.quadraticCurveTo(40, 11, 50, 11.5);
    ctx.quadraticCurveTo(60, 11, 59.5, 22);
    ctx.quadraticCurveTo(54, 16, 41, 22);
  }
  ctx.fill();
  if (rank === 'K') {
    ctx.beginPath();
    ctx.moveTo(41, 27);
    ctx.quadraticCurveTo(41, 42, 50, 42);
    ctx.quadraticCurveTo(59, 42, 59, 27);
    ctx.quadraticCurveTo(50, 33, 41, 27);
    ctx.fill();
  }
  // eyes (simple dots) and mouth
  ctx.fillStyle = '#1b1b24';
  ctx.beginPath();
  ctx.arc(46.5, 23, 1, 0, Math.PI * 2);
  ctx.arc(54.5, 23, 1, 0, Math.PI * 2);
  ctx.fill();
  if (rank !== 'K') {
    ctx.strokeStyle = '#1b1b24';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(50.5, 29, 2.2, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  }
  // crown / hat
  ctx.fillStyle = suit === 'H' || suit === 'D' ? '#ffd166' : '#f4c95d';
  ctx.beginPath();
  if (rank === 'K') {
    ctx.moveTo(40, 14);
    ctx.lineTo(40, 3);
    ctx.lineTo(45, 9);
    ctx.lineTo(50, 1);
    ctx.lineTo(55, 9);
    ctx.lineTo(60, 3);
    ctx.lineTo(60, 14);
  } else if (rank === 'Q') {
    ctx.moveTo(42, 13);
    ctx.lineTo(44, 6);
    ctx.lineTo(50, 10);
    ctx.lineTo(56, 6);
    ctx.lineTo(58, 13);
  } else {
    ctx.fillStyle = p.b;
    ctx.ellipse(50, 11, 13, 5, -0.1, 0, Math.PI * 2);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------- public API

/**
 * Draw a full double-headed court panel into the rectangle (x, y, w, h)
 * of the current context. style: classic | nordic | modern.
 */
export function drawCourt(ctx, card, x, y, w, h, style = 'classic', opts = {}) {
  const nordic = style === 'nordic', modern = style === 'modern';
  const pal = PAL[nordic ? 'nordic' : 'classic'];
  const suitCol = opts.suitColor || (card[1] === 'H' || card[1] === 'D' ? pal.red : pal.ink);
  const scale = w / 72; // the panel shows figure units 14..86
  const d = h * 0.05; // diagonal divider offset
  ctx.save();
  // frame background
  roundRect(ctx, x, y, w, h, modern ? w * 0.06 : w * 0.02);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = modern ? MODERN[card[1]].d : nordic ? pal.bg : '#fffdf6';
  ctx.fillRect(x, y, w, h);
  if (nordic) {
    // faint background scrolls
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    textile(ctx, 'rose', pal.bg, pal.green, pal, 0, 0, 100, h / scale, 11);
    ctx.restore();
  }
  for (let half = 0; half < 2; half++) {
    ctx.save();
    if (half) {
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(Math.PI);
      ctx.translate(-(x + w / 2), -(y + h / 2));
    }
    ctx.beginPath();
    ctx.moveTo(x - 1, y - 1);
    ctx.lineTo(x + w + 1, y - 1);
    ctx.lineTo(x + w + 1, y + h / 2 - d);
    ctx.lineTo(x - 1, y + h / 2 + d);
    ctx.closePath();
    ctx.clip();
    ctx.translate(x - 14 * scale, y);
    ctx.scale(scale, scale);
    if (modern) drawModern(ctx, card);
    else drawFigure(ctx, card, style);
    // corner suit emblem opposite the held item
    const f = SPECS[card].facing;
    const ex = f > 0 ? 21.5 : 78.5;
    if (modern) drawPip(ctx, card[1], ex, 8, 7, MODERN[card[1]].b, { style: 'flat' });
    else {
      drawPip(ctx, card[1], ex, 8, 7, suitCol, { style: nordic ? 'nordic' : 'classic' });
    }
    ctx.restore();
  }
  // divider line
  ctx.beginPath();
  ctx.moveTo(x, y + h / 2 + d);
  ctx.lineTo(x + w, y + h / 2 - d);
  ctx.lineWidth = Math.max(0.6, scale * (modern ? 0.6 : 0.9));
  ctx.strokeStyle = modern ? MODERN[card[1]].a : pal.ink;
  ctx.stroke();
  if (nordic) {
    ctx.beginPath();
    ctx.moveTo(x, y + h / 2 + d + scale * 1.2);
    ctx.lineTo(x + w, y + h / 2 - d + scale * 1.2);
    ctx.moveTo(x, y + h / 2 + d - scale * 1.2);
    ctx.lineTo(x + w, y + h / 2 - d - scale * 1.2);
    ctx.lineWidth = Math.max(0.4, scale * 0.4);
    ctx.strokeStyle = pal.red;
    ctx.stroke();
  }
  ctx.restore();
  // frame border
  roundRect(ctx, x, y, w, h, modern ? w * 0.06 : w * 0.02);
  if (!modern) {
    ctx.lineWidth = Math.max(0.8, scale * (nordic ? 1.4 : 0.9));
    ctx.strokeStyle = nordic ? pal.red : '#1d1d24';
    ctx.stroke();
    if (nordic) {
      roundRect(ctx, x - scale * 1.8, y - scale * 1.8, w + scale * 3.6, h + scale * 3.6, w * 0.03);
      ctx.lineWidth = Math.max(0.5, scale * 0.5);
      ctx.strokeStyle = pal.blue;
      ctx.stroke();
      // corner tulips
      for (const [cx, cy, a] of [[x, y, 0], [x + w, y, Math.PI / 2], [x + w, y + h, Math.PI], [x, y + h, -Math.PI / 2]]) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a);
        ctx.scale(scale, scale);
        folkFlower(ctx, 0, 0, 2.6, pal.red, pal.yellow);
        ctx.restore();
      }
    } else {
      roundRect(ctx, x + scale * 1.4, y + scale * 1.4, w - scale * 2.8, h - scale * 2.8, w * 0.015);
      ctx.lineWidth = Math.max(0.4, scale * 0.35);
      ctx.strokeStyle = 'rgba(29,29,36,0.6)';
      ctx.stroke();
    }
  }
  ctx.restore();
}

export { PAL as COURT_PALETTES, MODERN as MODERN_PALETTES, fleur, folkFlower, textile };
