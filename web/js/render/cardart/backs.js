// Card back designs. All drawn in a 250 × 350 unit card, point-symmetric
// like real backs so a card looks the same either way up.

import { roundRect, rgba, rng, mirrorX, quad, grain } from './util.js';
import { drawPip } from './suits.js';
import { fleur, folkFlower } from './courts.js';

const W = 250, H = 350;

function halfTurn(ctx, fn) {
  fn();
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(Math.PI);
  ctx.translate(-W / 2, -H / 2);
  fn();
  ctx.restore();
}

function goldStroke(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#fff1b8');
  g.addColorStop(0.3, '#d9a944');
  g.addColorStop(0.5, '#8f6420');
  g.addColorStop(0.7, '#e7c063');
  g.addColorStop(1, '#fbe6a2');
  return g;
}

// ------------------------------------------------------------------ royal
function damaskMotif(ctx, col, hi) {
  // one ogee damask medallion centred at 0,0, about 40 × 56
  ctx.fillStyle = col;
  mirrorX(ctx, 0, () => {
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.bezierCurveTo(6, -18, 4, -12, 10, -8);
    ctx.bezierCurveTo(18, -3, 12, 6, 6, 4);
    ctx.bezierCurveTo(12, 10, 16, 18, 8, 22);
    ctx.bezierCurveTo(4, 24, 2, 26, 0, 28);
    ctx.lineTo(0, 22);
    ctx.bezierCurveTo(4, 18, 6, 12, 2, 8);
    ctx.bezierCurveTo(4, 2, 2, -6, 0, -10);
    ctx.closePath();
    ctx.fill();
    // side curls
    ctx.beginPath();
    ctx.moveTo(10, -8);
    ctx.bezierCurveTo(22, -16, 26, -2, 18, 2);
    ctx.bezierCurveTo(14, 4, 13, -1, 16, -2);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = col;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(13, 13, 5, 2, 0.9, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.beginPath();
  ctx.ellipse(0, -2, 2.4, 5.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = hi;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -16, 1.6, 0, Math.PI * 2);
  ctx.arc(0, 14, 1.6, 0, Math.PI * 2);
  ctx.fill();
}

function royal(ctx) {
  const g = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 230);
  g.addColorStop(0, '#a4202b');
  g.addColorStop(1, '#5e0f17');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (let r = -1, y = 0; y < H + 60; y += 54, r++)
    for (let x = (r & 1) * 30; x < W + 40; x += 60) {
      ctx.save();
      ctx.translate(x, y);
      damaskMotif(ctx, 'rgba(255,170,150,0.20)', 'rgba(255,215,140,0.35)');
      ctx.restore();
    }
  // ogee lattice
  ctx.strokeStyle = 'rgba(255,200,150,0.18)';
  ctx.lineWidth = 1;
  for (let x = -30; x < W + 60; x += 60) {
    ctx.beginPath();
    for (let y = -27; y < H + 60; y += 54) {
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + 18, y + 10, x + 12, y + 44, x + 30, y + 54);
      ctx.moveTo(x + 60, y);
      ctx.bezierCurveTo(x + 42, y + 10, x + 48, y + 44, x + 30, y + 54);
    }
    ctx.stroke();
  }
  // central medallion
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.beginPath();
  ctx.ellipse(0, 0, 46, 62, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#7d1520';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = goldStroke(ctx, -40, -60, 40, 60);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, 40, 56, 0, 0, Math.PI * 2);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.scale(1.2, 1.2);
  damaskMotif(ctx, '#e7c063', '#fff2c4');
  ctx.restore();
}

// ------------------------------------------------------------------- blue
function blue(ctx) {
  ctx.fillStyle = '#1f4f9e';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.1;
  const s = 18;
  for (let i = -40; i < 40; i++) {
    ctx.beginPath();
    ctx.moveTo(i * s, 0);
    ctx.lineTo(i * s + H * 0.7, H);
    ctx.moveTo(i * s, 0);
    ctx.lineTo(i * s - H * 0.7, H);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 0.5;
  for (let i = -40; i < 40; i++) {
    ctx.beginPath();
    ctx.moveTo(i * s + s / 2, 0);
    ctx.lineTo(i * s + s / 2 + H * 0.7, H);
    ctx.moveTo(i * s + s / 2, 0);
    ctx.lineTo(i * s + s / 2 - H * 0.7, H);
    ctx.stroke();
  }
  // dots at intersections
  ctx.fillStyle = '#ffffff';
  const dy = s / 0.7 / 2;
  for (let r = 0, y = 0; y <= H; y += dy, r++)
    for (let x = (r % 2) * (s / 2); x <= W; x += s) {
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  // central rosette
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.beginPath();
  ctx.ellipse(0, 0, 44, 58, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#1f4f9e';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 16; i++) {
    ctx.save();
    ctx.rotate((i / 16) * Math.PI * 2);
    ctx.beginPath();
    ctx.ellipse(0, -20, 5, 18, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  quad(ctx, () => drawPip(ctx, 'S', 0, -48, 9, '#fff', { detail: false }));
  ctx.restore();
}

// ----------------------------------------------------------------- nordic
function scroll(ctx, x, y, s, a, col, hi) {
  // C-scroll acanthus leaf, the core of rosemåling
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(10, -14, 32, -12, 34, 4);
  ctx.bezierCurveTo(35, 14, 24, 18, 18, 12);
  ctx.bezierCurveTo(14, 8, 18, 2, 23, 4);
  ctx.bezierCurveTo(20, -4, 8, -4, 2, 4);
  ctx.closePath();
  ctx.fillStyle = col;
  ctx.fill();
  // liner strokes
  ctx.strokeStyle = hi;
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(6 + i * 6, -4 - (i < 2 ? i * 2 : (3 - i) * 2));
    ctx.quadraticCurveTo(10 + i * 6, -2, 9 + i * 6, 3);
    ctx.stroke();
  }
  ctx.restore();
}

function tulip(ctx, x, y, s, a, col, hi) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, 8);
  ctx.bezierCurveTo(-9, 6, -9, -4, -6, -10);
  ctx.lineTo(-3, -4);
  ctx.lineTo(0, -12);
  ctx.lineTo(3, -4);
  ctx.lineTo(6, -10);
  ctx.bezierCurveTo(9, -4, 9, 6, 0, 8);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.strokeStyle = hi;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-4, 4);
  ctx.quadraticCurveTo(-5, -2, -4.5, -6);
  ctx.moveTo(4, 4);
  ctx.quadraticCurveTo(5, -2, 4.5, -6);
  ctx.stroke();
  ctx.restore();
}

function nordic(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#1b3358');
  g.addColorStop(0.5, '#22406b');
  g.addColorStop(1, '#1b3358');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // speckled sponge texture like painted wood
  const r = rng(5);
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = rgba(r() < 0.5 ? '#0e1d33' : '#3b5d8c', 0.25);
    ctx.beginPath();
    ctx.arc(r() * W, r() * H, 0.5 + r() * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const red = '#c0392b', ochre = '#e0a93b', green = '#3f7d58', cream = '#f6e7c8';
  halfTurn(ctx, () => {
    const cx = W / 2, cy = H / 2;
    // main stems
    ctx.strokeStyle = ochre;
    ctx.lineCap = 'round';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.bezierCurveTo(cx - 70, cy - 30, cx + 60, cy - 100, cx - 6, cy - 138);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.bezierCurveTo(cx + 60, cy - 10, cx + 80, cy - 60, cx + 70, cy - 100);
    ctx.moveTo(cx, cy);
    ctx.bezierCurveTo(cx - 60, cy + 10, cx - 90, cy - 20, cx - 84, cy - 60);
    ctx.stroke();
    scroll(ctx, cx - 6, cy - 34, 2.1, -2.7, red, cream);
    scroll(ctx, cx + 10, cy - 78, 1.8, -0.5, green, cream);
    scroll(ctx, cx - 26, cy - 112, 1.4, -2.3, ochre, '#7a4a12');
    scroll(ctx, cx + 52, cy - 22, 1.3, -1.2, green, cream);
    scroll(ctx, cx - 58, cy - 6, 1.3, 2.2, ochre, '#7a4a12');
    tulip(ctx, cx - 6, cy - 142, 2.3, -0.1, red, cream);
    tulip(ctx, cx + 70, cy - 104, 1.6, 0.3, ochre, red);
    tulip(ctx, cx - 84, cy - 64, 1.6, -0.3, cream, red);
    folkFlower(ctx, cx + 46, cy - 52, 9, cream, red);
    folkFlower(ctx, cx - 50, cy - 84, 8, ochre, red);
    folkFlower(ctx, cx + 30, cy - 128, 6, red, ochre);
    for (const [x, y, a, sc] of [[cx + 28, cy - 100, 0.5, 1.4], [cx - 40, cy - 40, -2.4, 1.3], [cx + 74, cy - 70, -0.4, 1.2], [cx - 74, cy - 30, 3.6, 1.2], [cx + 14, cy - 150, -0.6, 1]]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.scale(sc, sc);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(8, -6, 16, 0);
      ctx.quadraticCurveTo(8, 6, 0, 0);
      ctx.fillStyle = green;
      ctx.fill();
      ctx.strokeStyle = cream;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(1, 0);
      ctx.lineTo(14, 0);
      ctx.stroke();
      ctx.restore();
    }
    // dotted liner arcs
    ctx.fillStyle = cream;
    for (let i = 0; i < 18; i++) {
      const t = i / 17;
      ctx.beginPath();
      ctx.arc(cx + 96 - t * 40, cy - 160 + t * 70 + Math.sin(t * 3) * 10, 1.2, 0, Math.PI * 2);
      ctx.arc(cx - 98 + t * 30, cy - 150 + t * 40, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    // corner rosettes
    for (const x of [26, W - 26]) {
      folkFlower(ctx, x, 26, 6, red, ochre);
      ctx.beginPath();
      ctx.arc(x, 26, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = cream;
      ctx.fill();
    }
  });
  // painted inner border
  roundRect(ctx, 18, 18, W - 36, H - 36, 10);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = ochre;
  ctx.setLineDash([1, 4]);
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.setLineDash([]);
  folkFlower(ctx, W / 2, H / 2, 12, red, ochre);
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = cream;
  ctx.fill();
}

// ------------------------------------------------------------------ ocean
function ocean(ctx) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#0b4f6c');
  g.addColorStop(0.5, '#0a6c86');
  g.addColorStop(1, '#07384f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // seigaiha wave scales
  const R = 18;
  for (let r = 0, y = -R; y < H + R; y += R * 0.5, r++)
    for (let x = (r % 2) * R; x < W + 2 * R; x += R * 2) {
      for (let k = 4; k >= 1; k--) {
        ctx.beginPath();
        ctx.arc(x, y + R, (R * k) / 4, Math.PI, 0);
        ctx.fillStyle = k % 2 ? 'rgba(10,80,110,1)' : 'rgba(18,110,140,1)';
        ctx.fill();
        ctx.lineWidth = 0.9;
        ctx.strokeStyle = 'rgba(190,235,245,0.55)';
        ctx.stroke();
      }
    }
  // compass rose
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.beginPath();
  ctx.arc(0, 0, 50, 0, Math.PI * 2);
  ctx.fillStyle = '#073a52';
  ctx.fill();
  ctx.strokeStyle = '#e8d8a8';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.lineWidth = 0.7;
  ctx.stroke();
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 44, Math.sin(a) * 44);
    ctx.lineTo(Math.cos(a) * (i % 4 ? 41 : 38), Math.sin(a) * (i % 4 ? 41 : 38));
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i / 8) * Math.PI * 2);
    const L = i % 2 ? 26 : 40;
    ctx.beginPath();
    ctx.moveTo(0, -L);
    ctx.lineTo(5, -6);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = '#e8d8a8';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -L);
    ctx.lineTo(-5, -6);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = '#b89c5a';
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#073a52';
  ctx.fill();
  ctx.restore();
}

// ----------------------------------------------------------------- forest
function pine(ctx, x, y, s, col, snow) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = '#4a2f1a';
  ctx.fillRect(-1, 0, 2, 4);
  ctx.fillStyle = col;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(0, -14 + i * 4);
    ctx.lineTo(6 - i * 0.5 + i * 1.5, 0 - (2 - i) * 3.5);
    ctx.lineTo(-6 + i * 0.5 - i * 1.5, 0 - (2 - i) * 3.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = snow;
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(1.6, -10);
  ctx.lineTo(-1.6, -10);
  ctx.fill();
  ctx.restore();
}

function forest(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#173d2a');
  g.addColorStop(0.5, '#1f5338');
  g.addColorStop(1, '#173d2a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const r = rng(11);
  halfTurn(ctx, () => {
    for (let row = 0; row < 7; row++) {
      for (let x = (row % 2) * 12; x < W + 12; x += 24) {
        const y = 22 + row * 22 + (r() - 0.5) * 3;
        pine(ctx, x, y, 0.9 + r() * 0.2, row % 2 ? '#2f7a4c' : '#3c8f5a', 'rgba(230,245,235,0.6)');
      }
    }
  });
  // centre band with a stag silhouette replaced by a leaf wreath
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.beginPath();
  ctx.ellipse(0, 0, 48, 34, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#12301f';
  ctx.fill();
  ctx.strokeStyle = '#c9b27a';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    ctx.save();
    ctx.translate(Math.cos(a) * 38, Math.sin(a) * 25);
    ctx.rotate(a + Math.PI / 2 + 0.5);
    ctx.beginPath();
    ctx.ellipse(0, 0, 5, 2, 0, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 ? '#7fb069' : '#c9b27a';
    ctx.fill();
    ctx.restore();
  }
  pine(ctx, 0, 8, 1.6, '#7fb069', '#f2f2e6');
  ctx.restore();
}

// ------------------------------------------------------------------- gold
function filigree(ctx, s) {
  // one quadrant of a gold scroll corner
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(30 * s, -2 * s, 40 * s, 20 * s, 26 * s, 26 * s);
  ctx.bezierCurveTo(16 * s, 30 * s, 12 * s, 18 * s, 20 * s, 16 * s);
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-2 * s, 30 * s, 20 * s, 40 * s, 26 * s, 26 * s);
  ctx.moveTo(26 * s, 26 * s);
  ctx.bezierCurveTo(36 * s, 40 * s, 50 * s, 36 * s, 54 * s, 46 * s);
  ctx.stroke();
}

function goldBack(ctx) {
  const g = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, 240);
  g.addColorStop(0, '#1d1a16');
  g.addColorStop(1, '#070605');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const gold = goldStroke(ctx, 0, 0, W, H);
  ctx.strokeStyle = gold;
  // sunburst
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 0.6;
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 40, Math.sin(a) * 40);
    ctx.lineTo(Math.cos(a) * 300, Math.sin(a) * 300);
    ctx.stroke();
  }
  ctx.restore();
  // diamond frames
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.lineWidth = 1.4;
  for (const k of [1, 0.88]) {
    ctx.beginPath();
    ctx.moveTo(0, -120 * k);
    ctx.lineTo(80 * k, 0);
    ctx.lineTo(0, 120 * k);
    ctx.lineTo(-80 * k, 0);
    ctx.closePath();
    ctx.fillStyle = k === 1 ? '#0b0a08' : 'rgba(0,0,0,0)';
    ctx.fill();
    ctx.stroke();
  }
  ctx.lineWidth = 1.2;
  quad(ctx, () => {
    ctx.save();
    ctx.translate(0, -40);
    ctx.rotate(-0.2);
    filigree(ctx, 0.9);
    ctx.restore();
  });
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.stroke();
  quad(ctx, () => {
    ctx.save();
    ctx.translate(0, -12);
    fleur(ctx, 0, 0, 8, gold);
    ctx.restore();
  });
  ctx.restore();
  // corner filigree
  ctx.lineWidth = 1.2;
  for (const [x, y, sx, sy] of [[14, 14, 1, 1], [W - 14, 14, -1, 1], [14, H - 14, 1, -1], [W - 14, H - 14, -1, -1]]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    filigree(ctx, 1);
    ctx.restore();
  }
}

// ------------------------------------------------------------- kortbordet
function logoBack(ctx) {
  const g = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, 230);
  g.addColorStop(0, '#2b7a52');
  g.addColorStop(1, '#0f3624');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // guilloche rosette lines
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.lineWidth = 0.6;
  for (let k = 0; k < 3; k++) {
    ctx.strokeStyle = ['rgba(240,220,160,0.35)', 'rgba(255,255,255,0.18)', 'rgba(240,220,160,0.22)'][k];
    ctx.beginPath();
    const R = 150 - k * 40, r = 37 - k * 6, d = 60 - k * 12;
    for (let i = 0; i <= 1440; i++) {
      const t = (i / 1440) * Math.PI * 2 * r;
      const x = (R - r) * Math.cos(t) + d * Math.cos(((R - r) / r) * t);
      const y = (R - r) * Math.sin(t) - d * Math.sin(((R - r) / r) * t);
      if (i === 0) ctx.moveTo(x * 0.62, y * 0.85);
      else ctx.lineTo(x * 0.62, y * 0.85);
    }
    ctx.stroke();
  }
  // emblem
  ctx.beginPath();
  ctx.arc(0, 0, 50, 0, Math.PI * 2);
  ctx.fillStyle = '#0f3624';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = goldStroke(ctx, -50, -50, 50, 50);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 45, 0, Math.PI * 2);
  ctx.lineWidth = 0.8;
  ctx.stroke();
  const suits = ['S', 'H', 'C', 'D'];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 - Math.PI / 2;
    drawPip(ctx, suits[i], Math.cos(a) * 32, Math.sin(a) * 32, 15, i % 2 ? '#e05a4f' : '#f2e6c4', { detail: false });
  }
  ctx.font = 'bold 40px Georgia, "Liberation Serif", "DejaVu Serif", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = goldStroke(ctx, -20, -20, 20, 20);
  ctx.fillText('K', 0, 2);
  // arched name, top and (rotated) bottom
  for (const rot of [0, Math.PI]) {
    ctx.save();
    ctx.rotate(rot);
    const text = 'KORTBORDET';
    ctx.font = 'bold 13px Georgia, "Liberation Serif", "DejaVu Serif", serif';
    ctx.fillStyle = '#f2e6c4';
    const R = 64, span = 1.5;
    for (let i = 0; i < text.length; i++) {
      const a = -Math.PI / 2 - span / 2 + (span * i) / (text.length - 1);
      ctx.save();
      ctx.rotate(a + Math.PI / 2);
      ctx.fillText(text[i], 0, -R);
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.restore();
}

const DRAW = { royal, blue, nordic, ocean, forest, gold: goldBack, kortbordet: logoBack };

export const BACKS = [
  { id: 'royal', name: { en: 'Royal damask', sv: 'Kunglig damast' } },
  { id: 'blue', name: { en: 'Classic blue', sv: 'Klassisk blå' } },
  { id: 'nordic', name: { en: 'Rosemåling', sv: 'Rosmålning' } },
  { id: 'ocean', name: { en: 'Ocean', sv: 'Hav' } },
  { id: 'forest', name: { en: 'Forest', sv: 'Skog' } },
  { id: 'gold', name: { en: 'Black & gold', sv: 'Svart & guld' } },
  { id: 'kortbordet', name: { en: 'Kortbordet', sv: 'Kortbordet' } },
];

const BORDER = { royal: '#fbf6ea', blue: '#ffffff', nordic: '#f3e6c8', ocean: '#f4efe2', forest: '#f1eddf', gold: '#0d0b09', kortbordet: '#f6f0de' };
const LINE = { royal: '#e7c063', blue: '#1f4f9e', nordic: '#c0392b', ocean: '#0a6c86', forest: '#2f7a4c', gold: '#d9a944', kortbordet: '#c8a44c' };

/** Draw a back into a 250×350 unit space (caller scales). */
export function drawBack(ctx, id) {
  const fn = DRAW[id] || royal;
  const R = 14;
  roundRect(ctx, 0, 0, W, H, R);
  ctx.fillStyle = BORDER[id] || '#fff';
  ctx.fill();
  const m = id === 'gold' ? 7 : 11;
  ctx.save();
  roundRect(ctx, m, m, W - 2 * m, H - 2 * m, 8);
  ctx.clip();
  fn(ctx);
  // inner gloss and edge shade
  const sh = ctx.createLinearGradient(0, 0, W, H);
  sh.addColorStop(0, 'rgba(255,255,255,0.10)');
  sh.addColorStop(0.5, 'rgba(255,255,255,0)');
  sh.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = sh;
  ctx.fillRect(0, 0, W, H);
  grain(ctx, W, H, { alpha: 0.08, mode: 'overlay', size: 128 });
  ctx.restore();
  roundRect(ctx, m, m, W - 2 * m, H - 2 * m, 8);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = LINE[id] || '#999';
  ctx.stroke();
  if (id === 'gold') {
    roundRect(ctx, m + 4, m + 4, W - 2 * m - 8, H - 2 * m - 8, 6);
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = goldStroke(ctx, 0, 0, W, H);
    ctx.stroke();
  }
}
