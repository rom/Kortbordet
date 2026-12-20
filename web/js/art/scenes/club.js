// The Club – a gentlemen's card club: wood panelling, damask wallpaper,
// fireplace, chandeliers, chesterfields and a rainy window. Cigar haze.

import {
  TAU, lin, rad, rr, ellipse, rgba, mix, shade, texture, glow, glowEllipse, lightCone, wood, makeCanvas,
  flame, fire, frond, drawSmoke, noise1, shadowBlob, bevel, bolt, makeRng, flashLevel, clamp,
} from './kit.js';

const C = {
  wall: '#173a2c', wallHi: '#2b5a43', gold: '#c9a24a', goldHi: '#f3dc8e', goldLo: '#6e5120',
  wood: '#4a2614', woodHi: '#7a4524', leather: '#5a1c12', fire: '#ff9a3a',
};
const B = { wall: '#3a0d16', wallHi: '#5e1a24', wood: '#2c140c', woodHi: '#4e2414', leather: '#3a0c10', fire: '#ff4a1a' };
const col = (g, k) => (g.boss && B[k]) || C[k];

// ------------------------------------------------------------------ helpers

function damaskTile(g) {
  const s = Math.round(54 * g.S);
  const c = makeCanvas(s, s * 1.5);
  const x = c.getContext('2d');
  const W = s, H = s * 1.5;
  x.fillStyle = col(g, 'wall'); x.fillRect(0, 0, W, H);
  const motif = (cx, cy, sc) => {
    x.save(); x.translate(cx, cy); x.scale(sc, sc);
    for (const m of [1, -1]) {
      x.save(); x.scale(m, 1);
      x.beginPath();
      x.moveTo(0, -0.62 * s);
      x.bezierCurveTo(0.12 * s, -0.45 * s, 0.32 * s, -0.4 * s, 0.26 * s, -0.18 * s);
      x.bezierCurveTo(0.22 * s, -0.04 * s, 0.08 * s, -0.08 * s, 0.1 * s, 0.02 * s);
      x.bezierCurveTo(0.3 * s, 0.02 * s, 0.36 * s, 0.22 * s, 0.2 * s, 0.32 * s);
      x.bezierCurveTo(0.12 * s, 0.4 * s, 0.04 * s, 0.5 * s, 0, 0.62 * s);
      x.closePath();
      x.fill();
      x.restore();
    }
    x.restore();
  };
  x.fillStyle = mix(col(g, 'wall'), col(g, 'wallHi'), 0.7);
  motif(W / 2, H / 2, 0.55);
  motif(0, 0, 0.55); motif(W, 0, 0.55); motif(0, H, 0.55); motif(W, H, 0.55);
  x.fillStyle = col(g, 'wall');
  motif(W / 2, H / 2, 0.3);
  x.fillStyle = rgba(col(g, 'wallHi'), 0.6);
  for (const [px, py] of [[0, H / 2], [W, H / 2], [W / 2, 0], [W / 2, H]]) { x.beginPath(); x.arc(px, py, s * 0.05, 0, TAU); x.fill(); }
  return c;
}

function giltFrame(ctx, x, y, w, h, b) {
  ctx.save();
  ctx.fillStyle = rgba('#000', 0.45);
  ctx.fillRect(x + b * 0.4, y + b * 0.6, w, h);
  const g = lin(ctx, x, y, x + w, y + h, [C.goldHi, C.gold, C.goldLo, C.gold, C.goldHi, C.goldLo]);
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  // inner bevels
  for (let i = 0; i < 3; i++) {
    const o = b * (0.25 + i * 0.25);
    ctx.strokeStyle = i % 2 ? rgba(C.goldLo, 0.9) : rgba(C.goldHi, 0.7);
    ctx.lineWidth = Math.max(1, b * 0.08);
    ctx.strokeRect(x + o, y + o, w - 2 * o, h - 2 * o);
  }
  // corner ornaments
  for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
    ctx.fillStyle = rad(ctx, cx, cy, 0, cx, cy, b * 1.2, [C.goldHi, C.gold, rgba(C.goldLo, 0)]);
    ctx.beginPath(); ctx.arc(cx, cy, b * 1.1, 0, TAU); ctx.fill();
  }
  texture(ctx, x, y, w, h, { alpha: 0.35, scale: 0.6, seed: 5 });
  ctx.restore();
}

function landscapePainting(ctx, x, y, w, h, rng, boss) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = lin(ctx, 0, y, 0, y + h * 0.6, boss ? ['#2a0a18', '#7a1e1e', '#d0602a'] : ['#3d4f66', '#a8916a', '#e8c48a']);
  ctx.fillRect(x, y, w, h);
  // sun
  glow(ctx, x + w * 0.7, y + h * 0.52, h * 0.5, boss ? '#ff5020' : '#ffd890', 0.6, 'source-over');
  // hills
  const hill = (by, amp, c, seed) => {
    ctx.beginPath(); ctx.moveTo(x, y + h);
    for (let i = 0; i <= 40; i++) { const u = i / 40; ctx.lineTo(x + u * w, y + h * by - (noise1(u * 4, seed) * 0.5 + 0.5) * h * amp); }
    ctx.lineTo(x + w, y + h); ctx.fillStyle = c; ctx.fill();
  };
  hill(0.62, 0.18, boss ? '#3a1420' : '#5a6a6a', 3);
  hill(0.72, 0.16, boss ? '#2a0c14' : '#3e4e3a', 8);
  // sea
  ctx.fillStyle = lin(ctx, 0, y + h * 0.74, 0, y + h, boss ? ['#5a1a1a', '#1a0608'] : ['#8a9a9a', '#2a3a3a']);
  ctx.fillRect(x, y + h * 0.74, w, h * 0.26);
  // a sailing ship
  ctx.fillStyle = boss ? '#100406' : '#2a2018';
  const sx = x + w * 0.32, sy = y + h * 0.8;
  ctx.beginPath(); ctx.moveTo(sx - w * 0.06, sy); ctx.lineTo(sx + w * 0.06, sy); ctx.lineTo(sx + w * 0.045, sy + h * 0.035); ctx.lineTo(sx - w * 0.045, sy + h * 0.035); ctx.fill();
  ctx.fillStyle = boss ? '#c8a090' : '#e8dcc0';
  for (const [o, hh] of [[-0.03, 0.16], [0.01, 0.2], [0.045, 0.13]]) {
    ctx.beginPath(); ctx.moveTo(sx + w * o, sy - h * 0.01); ctx.lineTo(sx + w * o, sy - h * hh); ctx.quadraticCurveTo(sx + w * (o + 0.03), sy - h * hh * 0.5, sx + w * o, sy - h * 0.02); ctx.fill();
  }
  // brush strokes & varnish
  for (let i = 0; i < 120; i++) {
    ctx.strokeStyle = rgba(rng() < 0.5 ? '#ffffff' : '#000000', 0.04);
    ctx.lineWidth = 1 + rng() * 2;
    const px = x + rng() * w, py = y + rng() * h;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + (rng() - 0.5) * w * 0.08, py + (rng() - 0.5) * h * 0.02); ctx.stroke();
  }
  ctx.fillStyle = rgba('#5a3a10', 0.22); ctx.fillRect(x, y, w, h); // old varnish
  texture(ctx, x, y, w, h, { alpha: 0.08, grain: true, scale: 1 });
  texture(ctx, x, y, w, h, { alpha: 0.2, scale: 0.4, seed: 2 });
  // craquelure-free varnish sheen
  ctx.fillStyle = lin(ctx, x, y, x + w, y + h, [rgba('#fff', 0.08), rgba('#fff', 0), rgba('#fff', 0.04)]);
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

function chesterfield(ctx, x, y, w, h, face, base) {
  // x,y = bottom-left; face 1 = facing right (seen from the side, slightly turned)
  ctx.save();
  shadowBlob(ctx, x + w / 2, y, w * 0.6, h * 0.12, 0.55);
  const dark = shade(base, -0.45), lite = shade(base, 0.25);
  // back
  rr(ctx, x, y - h, w, h * 0.62, h * 0.18);
  ctx.fillStyle = lin(ctx, 0, y - h, 0, y - h * 0.38, [lite, base, dark]); ctx.fill();
  // tufting: diamond pattern of buttons with creases
  ctx.save(); rr(ctx, x, y - h, w, h * 0.62, h * 0.18); ctx.clip();
  const step = h * 0.16;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c * step < w + step; c++) {
      const bx = x + c * step + (r % 2) * step / 2, by = y - h + h * 0.1 + r * step * 0.7;
      ctx.strokeStyle = rgba('#000', 0.35); ctx.lineWidth = Math.max(1, h * 0.01);
      ctx.beginPath(); ctx.moveTo(bx - step / 2, by + step * 0.35); ctx.lineTo(bx, by); ctx.lineTo(bx + step / 2, by + step * 0.35); ctx.stroke();
      ctx.fillStyle = rad(ctx, bx, by - step * 0.25, 0, bx, by - step * 0.1, step * 0.4, [rgba(lite, 0.5), rgba(lite, 0)]);
      ctx.beginPath(); ctx.arc(bx, by - step * 0.15, step * 0.35, 0, TAU); ctx.fill();
      ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(bx, by, h * 0.012, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
  // rolled arms
  for (const ax of [x - h * 0.06, x + w - h * 0.22]) {
    rr(ctx, ax, y - h * 0.72, h * 0.28, h * 0.62, h * 0.12);
    ctx.fillStyle = lin(ctx, ax, 0, ax + h * 0.28, 0, [dark, lite, base, dark]); ctx.fill();
    ctx.fillStyle = rad(ctx, ax + h * 0.14, y - h * 0.68, 0, ax + h * 0.14, y - h * 0.68, h * 0.14, [lite, base, dark]);
    ellipse(ctx, ax + h * 0.14, y - h * 0.68, h * 0.14, h * 0.09); ctx.fill();
    // nailhead trim
    ctx.fillStyle = C.goldHi;
    for (let k = 0; k < 9; k++) { ctx.beginPath(); ctx.arc(ax + h * 0.03 + k * h * 0.028, y - h * 0.58, h * 0.008, 0, TAU); ctx.fill(); }
  }
  // seat cushion
  rr(ctx, x + h * 0.15, y - h * 0.42, w - h * 0.3, h * 0.2, h * 0.06);
  ctx.fillStyle = lin(ctx, 0, y - h * 0.42, 0, y - h * 0.22, [lite, base, dark]); ctx.fill();
  // skirt
  ctx.fillStyle = lin(ctx, 0, y - h * 0.24, 0, y - h * 0.06, [base, dark]);
  ctx.fillRect(x - h * 0.04, y - h * 0.24, w + h * 0.08, h * 0.18);
  // legs
  ctx.fillStyle = '#1a0c06';
  for (const lx of [x + h * 0.02, x + w - h * 0.08]) ctx.fillRect(lx, y - h * 0.07, h * 0.06, h * 0.07);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - h * 0.04, y - h * 0.24, w + h * 0.08, h * 0.18);
  ctx.rect(x, y - h, w, h * 0.62);
  ctx.rect(x - h * 0.06, y - h * 0.77, h * 0.28, h * 0.67);
  ctx.rect(x + w - h * 0.22, y - h * 0.77, h * 0.28, h * 0.67);
  ctx.clip();
  texture(ctx, x - h * 0.1, y - h, w + h * 0.2, h, { alpha: 0.25, scale: 0.5, seed: 21 });
  ctx.restore();
  ctx.restore();
}

function chandelierSprite(S, boss) {
  S *= 0.78;
  const W = Math.round(260 * S), H = Math.round(200 * S);
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const cx = W / 2;
  const brass = lin(x, cx - W * 0.4, 0, cx + W * 0.4, 0, [C.goldLo, C.goldHi, C.gold, C.goldLo]);
  // central stem
  x.fillStyle = brass;
  x.fillRect(cx - 3 * S, 0, 6 * S, H * 0.6);
  for (const [yy, r] of [[0.2, 12], [0.38, 18], [0.58, 26]]) { ellipse(x, cx, H * yy, r * S, r * S * 0.6); x.fill(); }
  // arms with candles
  const arms = 6;
  const pts = [];
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * TAU + 0.3;
    const ax = cx + Math.cos(a) * W * 0.4, ay = H * 0.5 + Math.sin(a) * H * 0.08;
    pts.push([ax, ay, Math.sin(a)]);
  }
  pts.sort((p, q) => p[2] - q[2]);
  for (const [ax, ay, dz] of pts) {
    x.strokeStyle = brass; x.lineWidth = 4 * S * (0.8 + dz * 0.2);
    x.beginPath(); x.moveTo(cx, H * 0.58); x.quadraticCurveTo((cx + ax) / 2, H * 0.78, ax, ay); x.stroke();
    // cup + candle
    x.fillStyle = brass; ellipse(x, ax, ay, 9 * S, 4 * S); x.fill();
    x.fillStyle = lin(x, ax - 4 * S, 0, ax + 4 * S, 0, ['#d8cdb0', '#fff8e8', '#c8bca0']);
    x.fillRect(ax - 3.5 * S, ay - 22 * S, 7 * S, 22 * S);
    // crystal drops
    for (let k = -1; k <= 1; k++) {
      const dx = ax + k * 7 * S, dy = ay + 10 * S + Math.abs(k) * -3 * S;
      x.strokeStyle = rgba('#ffffff', 0.4); x.lineWidth = 1;
      x.beginPath(); x.moveTo(dx, ay + 2 * S); x.lineTo(dx, dy); x.stroke();
      x.fillStyle = lin(x, dx - 3 * S, dy, dx + 3 * S, dy + 9 * S, ['#ffffff', '#b8d0ff', '#fff0c0']);
      x.beginPath(); x.moveTo(dx, dy); x.lineTo(dx + 3 * S, dy + 5 * S); x.lineTo(dx, dy + 11 * S); x.lineTo(dx - 3 * S, dy + 5 * S); x.fill();
    }
  }
  // bottom crystal cascade
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    const dx = cx + Math.cos(a) * 20 * S, dy = H * 0.66 + Math.sin(a) * 5 * S + (i % 3) * 6 * S;
    x.fillStyle = lin(x, dx, dy, dx, dy + 12 * S, ['#ffffff', '#c8d8ff']);
    x.beginPath(); x.moveTo(dx, dy); x.lineTo(dx + 3 * S, dy + 6 * S); x.lineTo(dx, dy + 13 * S); x.lineTo(dx - 3 * S, dy + 6 * S); x.fill();
  }
  x.fillStyle = brass; ellipse(x, cx, H * 0.86, 6 * S, 10 * S); x.fill();
  if (boss) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(60,8,30,0.45)'; x.fillRect(0, 0, W, H); }
  return { c, W, H, candles: pts.map(([ax, ay]) => [ax - cx, ay - 22 * S]) };
}

// ------------------------------------------------------------------ layers

function buildWall(ctx, g) {
  const { w, h, S, mx, my, rng } = g;
  const X0 = -mx, X1 = w + mx, Y0 = -my, Y1 = h + my;
  const ceil = h * 0.07, rail = h * 0.53, floor = h * 0.72;
  // wallpaper
  const tile = damaskTile(g);
  ctx.fillStyle = ctx.createPattern(tile, 'repeat');
  ctx.fillRect(X0, ceil, X1 - X0, rail - ceil);
  // warm light falloff on the wall
  ctx.fillStyle = lin(ctx, 0, ceil, 0, rail, [rgba('#000', 0.5), rgba('#000', 0.05), rgba('#000', 0.25)]);
  ctx.fillRect(X0, ceil, X1 - X0, rail - ceil);
  texture(ctx, X0, ceil, X1 - X0, rail - ceil, { alpha: 0.3, scale: 1.5, seed: 9 });
  // ceiling + crown moulding
  wood(ctx, X0, Y0, X1 - X0, ceil - Y0, { base: col(g, 'wood'), rng, plank: 26 * S, grain: 0.3 });
  ctx.fillStyle = lin(ctx, 0, Y0, 0, ceil, [rgba('#000', 0.75), rgba('#000', 0.3)]);
  ctx.fillRect(X0, Y0, X1 - X0, ceil - Y0);
  for (const [yy, hh, c] of [[ceil - 10 * S, 10 * S, col(g, 'woodHi')], [ceil, 6 * S, C.goldLo], [ceil + 6 * S, 4 * S, col(g, 'wood')]]) {
    ctx.fillStyle = lin(ctx, 0, yy, 0, yy + hh, [shade(c, 0.3), c, shade(c, -0.4)]);
    ctx.fillRect(X0, yy, X1 - X0, hh);
  }
  // dentil row
  ctx.fillStyle = rgba('#000', 0.4);
  for (let x = X0; x < X1; x += 12 * S) ctx.fillRect(x, ceil - 8 * S, 6 * S, 5 * S);
  // wainscot
  wood(ctx, X0, rail, X1 - X0, floor - rail, { base: col(g, 'wood'), rng, plank: 40 * S, vertical: true, grain: 0.3, seam: 0.15 });
  const pw = 130 * S;
  for (let x = X0 + 10 * S; x < X1; x += pw) {
    bevel(ctx, x + 10 * S, rail + 22 * S, pw - 20 * S, floor - rail - 44 * S, col(g, 'woodHi'), 5 * S, 2 * S);
    ctx.fillStyle = rgba(col(g, 'wood'), 0.6);
    ctx.fillRect(x + 20 * S, rail + 32 * S, pw - 40 * S, floor - rail - 64 * S);
  }
  // chair rail
  ctx.fillStyle = lin(ctx, 0, rail - 8 * S, 0, rail + 10 * S, [shade(col(g, 'woodHi'), 0.3), col(g, 'woodHi'), shade(col(g, 'wood'), -0.5)]);
  ctx.fillRect(X0, rail - 8 * S, X1 - X0, 18 * S);
  ctx.fillStyle = rgba(C.gold, 0.6); ctx.fillRect(X0, rail - 1 * S, X1 - X0, 1.5 * S);
  // floor: herringbone-ish parquet + rug
  wood(ctx, X0, floor, X1 - X0, Y1 - floor, { base: shade(col(g, 'wood'), 0.1), rng, plank: 22 * S, grain: 0.35 });
  ctx.fillStyle = lin(ctx, 0, floor, 0, Y1, [rgba('#000', 0.55), rgba('#000', 0.2)]); ctx.fillRect(X0, floor, X1 - X0, Y1 - floor);
  ctx.fillStyle = rgba('#000', 0.5); ctx.fillRect(X0, floor, X1 - X0, 6 * S); // skirting shadow
  const rugY = floor + (Y1 - floor) * 0.25;
  const rugC = g.boss ? '#3a0a12' : '#6a1a18', rugD = g.boss ? '#1a0408' : '#2a0a10';
  ctx.fillStyle = rugC; ctx.fillRect(w * 0.08, rugY, w * 0.84, Y1 - rugY);
  for (const [o, c, lw] of [[8, C.gold, 3], [18, rugD, 10], [34, C.goldLo, 2]]) {
    ctx.strokeStyle = rgba(c, 0.8); ctx.lineWidth = lw * S; ctx.strokeRect(w * 0.08 + o * S, rugY + o * S, w * 0.84 - 2 * o * S, (Y1 - rugY) * 3);
  }
  ctx.save(); ctx.beginPath(); ctx.rect(w * 0.08 + 40 * S, rugY + 40 * S, w * 0.84 - 80 * S, Y1); ctx.clip();
  ctx.strokeStyle = rgba(rugD, 0.7); ctx.lineWidth = 2 * S;
  for (let x = 0; x < w * 1.2; x += 40 * S) {
    ctx.beginPath(); ctx.moveTo(x, rugY); ctx.lineTo(x + 200 * S, Y1 + 100 * S); ctx.moveTo(x, rugY); ctx.lineTo(x - 200 * S, Y1 + 100 * S); ctx.stroke();
  }
  ctx.fillStyle = rgba(C.gold, 0.35);
  for (let x = 0; x < w * 1.2; x += 80 * S) for (let y = rugY + 60 * S; y < Y1; y += 50 * S) { ctx.beginPath(); ctx.arc(x + ((y / (50 * S)) % 2) * 40 * S, y, 3 * S, 0, TAU); ctx.fill(); }
  ctx.restore();
  texture(ctx, w * 0.08, rugY, w * 0.84, Y1 - rugY, { alpha: 0.35, grain: true });
  ctx.fillStyle = lin(ctx, 0, rugY, 0, Y1, [rgba('#000', 0.35), rgba('#000', 0)]); ctx.fillRect(w * 0.08, rugY, w * 0.84, Y1 - rugY);

  // --- tall window on the right (drawn into the wall; rain is animated)
  const wx = w * 0.7, wy = h * 0.11, ww = Math.max(150 * S, w * 0.12), wh = h * 0.38;
  g.st.win = { x: wx, y: wy, w: ww, h: wh };
  ctx.fillStyle = lin(ctx, 0, wy, 0, wy + wh, g.boss ? ['#0c0412', '#2a0a26', '#120410'] : ['#060c1a', '#14243c', '#1c2c3a']);
  ctx.fillRect(wx, wy, ww, wh);
  // street lamps + city glow behind the glass
  for (let i = 0; i < 9; i++) glow(ctx, wx + rng() * ww, wy + wh * (0.55 + rng() * 0.4), (6 + rng() * 16) * S, rng() < 0.6 ? '#ffb860' : '#9ac0ff', 0.6);
  ctx.fillStyle = rgba('#050608', 0.9);
  for (let i = 0; i < 6; i++) { const bx = wx + rng() * ww, bh = wh * (0.15 + rng() * 0.3); ctx.fillRect(bx, wy + wh - bh, ww * 0.25, bh); }
  // panes
  ctx.strokeStyle = col(g, 'woodHi'); ctx.lineWidth = 5 * S;
  for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(wx + ww * i / 3, wy); ctx.lineTo(wx + ww * i / 3, wy + wh); ctx.stroke(); }
  for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(wx, wy + wh * i / 4); ctx.lineTo(wx + ww, wy + wh * i / 4); ctx.stroke(); }
  bevelFrame(ctx, wx, wy, ww, wh, 12 * S, col(g, 'woodHi'));
  // velvet drapes
  for (const side of [-1, 1]) {
    const dx = side < 0 ? wx - 40 * S : wx + ww - 30 * S, dw = 70 * S;
    const drape = g.boss ? '#4a0a2a' : '#6a1420';
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(dx, wy - 30 * S);
    ctx.lineTo(dx + dw, wy - 30 * S);
    ctx.quadraticCurveTo(dx + dw * (side < 0 ? 0.9 : 0.2), wy + wh * 0.6, dx + dw * (side < 0 ? 0.75 : 0.3), floor);
    ctx.lineTo(dx + dw * (side < 0 ? -0.1 : 1.1), floor);
    ctx.closePath();
    ctx.clip();
    const folds = [];
    for (let i = 0; i <= 8; i++) folds.push([i / 8, i % 2 ? shade(drape, -0.5) : shade(drape, 0.2)]);
    ctx.fillStyle = lin(ctx, dx - 10 * S, 0, dx + dw + 10 * S, 0, folds);
    ctx.fillRect(dx - 20 * S, wy - 40 * S, dw + 40 * S, floor);
    ctx.fillStyle = lin(ctx, 0, wy, 0, floor, [rgba('#000', 0), rgba('#000', 0.45)]);
    ctx.fillRect(dx - 20 * S, wy - 40 * S, dw + 40 * S, floor);
    texture(ctx, dx - 20 * S, wy - 40 * S, dw + 40 * S, floor, { alpha: 0.3, sx: 0.2, sy: 3, seed: 4 });
    ctx.restore();
    // gold tieback
    ctx.fillStyle = C.gold; ellipse(ctx, dx + dw * 0.5, wy + wh * 0.62, 12 * S, 5 * S); ctx.fill();
  }
  // pelmet
  ctx.fillStyle = lin(ctx, 0, wy - 46 * S, 0, wy - 10 * S, [g.boss ? '#5a0a2e' : '#7a1a24', g.boss ? '#2a0414' : '#3a0810']);
  ctx.fillRect(wx - 50 * S, wy - 46 * S, ww + 100 * S, 30 * S);
  ctx.fillStyle = C.gold;
  for (let x = wx - 46 * S; x < wx + ww + 50 * S; x += 9 * S) { ctx.fillRect(x, wy - 16 * S, 2 * S, 9 * S); }

  // --- fireplace on the left with a painting above
  const fx = w * 0.13, fw = Math.max(230 * S, w * 0.16), mantel = h * 0.4;
  g.st.fire = { x: fx + fw / 2, y: floor - 8 * S, w: fw * 0.5 };
  // painting
  const pw2 = fw * 0.92, ph = mantel - h * 0.13 - 30 * S;
  const px = fx + (fw - pw2) / 2, py = h * 0.12;
  giltFrame(ctx, px - 14 * S, py - 14 * S, pw2 + 28 * S, ph + 28 * S, 14 * S);
  landscapePainting(ctx, px, py, pw2, ph, rng, g.boss);
  // picture light
  ctx.fillStyle = lin(ctx, 0, py - 22 * S, 0, py - 12 * S, [C.goldHi, C.goldLo]);
  rr(ctx, px + pw2 * 0.3, py - 24 * S, pw2 * 0.4, 9 * S, 4 * S); ctx.fill();
  // chimney breast stone
  ctx.fillStyle = lin(ctx, fx, 0, fx + fw, 0, ['#3e3630', '#6a5e52', '#57493e', '#2e2620']);
  ctx.fillRect(fx, mantel, fw, floor - mantel);
  texture(ctx, fx, mantel, fw, floor - mantel, { alpha: 0.5, scale: 0.7, seed: 31 });
  // marble surround
  const ix = fx + fw * 0.18, iw = fw * 0.64, iy = mantel + (floor - mantel) * 0.22;
  ctx.fillStyle = '#0a0604';
  rr(ctx, ix, iy, iw, floor - iy, iw * 0.25); ctx.fill();
  ctx.fillRect(ix, iy + iw * 0.25, iw, floor - iy);
  ctx.fillStyle = rad(ctx, ix + iw / 2, floor, 0, ix + iw / 2, floor, iw * 0.7, [rgba('#ff7a2a', 0.35), rgba('#200804', 0)]);
  ctx.fillRect(ix, iy, iw, floor - iy);
  // grate & logs
  ctx.fillStyle = '#1a1008';
  for (let i = 0; i < 3; i++) { rr(ctx, ix + iw * (0.2 + i * 0.1), floor - 18 * S - i * 6 * S, iw * 0.5, 9 * S, 4 * S); ctx.fill(); }
  ctx.strokeStyle = '#111'; ctx.lineWidth = 3 * S;
  for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(ix + iw * (0.18 + i * 0.1), floor); ctx.lineTo(ix + iw * (0.18 + i * 0.1), floor - 26 * S); ctx.stroke(); }
  // mantel shelf
  bevel(ctx, fx - 16 * S, mantel - 14 * S, fw + 32 * S, 18 * S, '#d8d0c0', 3 * S, 2 * S);
  ctx.fillStyle = rgba('#000', 0.3); ctx.fillRect(fx - 10 * S, mantel + 4 * S, fw + 20 * S, 6 * S);
  // mantel clock + candlesticks
  const cx = fx + fw / 2;
  ctx.fillStyle = lin(ctx, cx - 22 * S, 0, cx + 22 * S, 0, [col(g, 'wood'), col(g, 'woodHi'), col(g, 'wood')]);
  rr(ctx, cx - 22 * S, mantel - 60 * S, 44 * S, 46 * S, 18 * S); ctx.fill();
  ctx.fillStyle = '#f0e6cc'; ctx.beginPath(); ctx.arc(cx, mantel - 40 * S, 13 * S, 0, TAU); ctx.fill();
  ctx.strokeStyle = C.gold; ctx.lineWidth = 2 * S; ctx.stroke();
  ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5 * S;
  ctx.beginPath(); ctx.moveTo(cx, mantel - 40 * S); ctx.lineTo(cx + 6 * S, mantel - 44 * S); ctx.moveTo(cx, mantel - 40 * S); ctx.lineTo(cx - 2 * S, mantel - 50 * S); ctx.stroke();
  for (const sx of [fx + fw * 0.14, fx + fw * 0.86]) {
    ctx.fillStyle = lin(ctx, sx - 6 * S, 0, sx + 6 * S, 0, [C.goldLo, C.goldHi, C.goldLo]);
    ctx.fillRect(sx - 2 * S, mantel - 44 * S, 4 * S, 30 * S);
    ellipse(ctx, sx, mantel - 15 * S, 9 * S, 3 * S); ctx.fill();
    ellipse(ctx, sx, mantel - 44 * S, 6 * S, 2 * S); ctx.fill();
    ctx.fillStyle = '#efe6d0'; ctx.fillRect(sx - 2.5 * S, mantel - 64 * S, 5 * S, 20 * S);
  }
  g.st.candles = [[fx + fw * 0.14, mantel - 66 * S], [fx + fw * 0.86, mantel - 66 * S]];

  // --- club crest centre top
  const kx = w * 0.585, ky = h * 0.2, ks = 46 * S;
  ctx.save();
  ctx.translate(kx, ky);
  ctx.fillStyle = rgba('#000', 0.4);
  shieldPath(ctx, ks, 4 * S, 6 * S); ctx.fill();
  shieldPath(ctx, ks, 0, 0);
  ctx.fillStyle = lin(ctx, -ks, -ks, ks, ks, [C.goldHi, C.gold, C.goldLo]); ctx.fill();
  shieldPath(ctx, ks * 0.84, 0, 0);
  ctx.fillStyle = g.boss ? '#300818' : '#0f2a1e'; ctx.fill();
  ctx.fillStyle = C.goldHi; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `${Math.round(ks * 0.5)}px Georgia, serif`;
  ctx.fillText('♠', -ks * 0.32, -ks * 0.3); ctx.fillText('♥', ks * 0.32, -ks * 0.3);
  ctx.fillText('♣', -ks * 0.32, ks * 0.28); ctx.fillText('♦', ks * 0.32, ks * 0.28);
  ctx.fillRect(-ks * 0.04, -ks * 0.75, ks * 0.08, ks * 1.6); ctx.fillRect(-ks * 0.7, -ks * 0.03, ks * 1.4, ks * 0.06);
  // ribbon
  ctx.fillStyle = lin(ctx, 0, ks * 1.05, 0, ks * 1.35, [g.boss ? '#8a1020' : '#8a1a1a', '#4a0808']);
  ctx.beginPath(); ctx.moveTo(-ks * 1.4, ks * 1.0); ctx.quadraticCurveTo(0, ks * 1.25, ks * 1.4, ks * 1.0); ctx.lineTo(ks * 1.4, ks * 1.3); ctx.quadraticCurveTo(0, ks * 1.55, -ks * 1.4, ks * 1.3); ctx.fill();
  ctx.fillStyle = C.goldHi; ctx.font = `bold ${Math.round(ks * 0.22)}px Georgia, serif`;
  ctx.fillText('KORTBORDET · MCMXII', 0, ks * 1.28);
  ctx.restore();

  // sconces (static brass) – glow is animated
  g.st.sconces = [];
  for (const sx of [w * 0.045, (w * 0.585 + 64 * S + w * 0.7 - 40 * S) / 2]) {
    const sy = h * 0.3;
    g.st.sconces.push([sx, sy - 34 * S]);
    ctx.fillStyle = lin(ctx, sx - 10 * S, 0, sx + 10 * S, 0, [C.goldLo, C.goldHi, C.goldLo]);
    rr(ctx, sx - 8 * S, sy - 4 * S, 16 * S, 34 * S, 5 * S); ctx.fill();
    ctx.strokeStyle = C.gold; ctx.lineWidth = 3 * S;
    ctx.beginPath(); ctx.moveTo(sx, sy + 10 * S); ctx.quadraticCurveTo(sx, sy - 10 * S, sx, sy - 18 * S); ctx.stroke();
    // fabric shade
    ctx.fillStyle = lin(ctx, sx - 18 * S, 0, sx + 18 * S, 0, ['#a8743a', '#ffd89a', '#b07a3a']);
    ctx.beginPath(); ctx.moveTo(sx - 9 * S, sy - 50 * S); ctx.lineTo(sx + 9 * S, sy - 50 * S); ctx.lineTo(sx + 16 * S, sy - 24 * S); ctx.lineTo(sx - 16 * S, sy - 24 * S); ctx.fill();
  }

  // atmospheric depth: darken toward edges and top
  ctx.fillStyle = lin(ctx, X0, 0, X1, 0, [rgba('#000', 0.35), rgba('#000', 0), rgba('#000', 0), rgba('#000', 0.35)]);
  ctx.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
}

function shieldPath(ctx, s, ox, oy) {
  ctx.beginPath();
  ctx.moveTo(ox - s * 0.85, oy - s * 0.9);
  ctx.lineTo(ox + s * 0.85, oy - s * 0.9);
  ctx.lineTo(ox + s * 0.85, oy + s * 0.1);
  ctx.quadraticCurveTo(ox + s * 0.8, oy + s * 0.75, ox, oy + s * 1.05);
  ctx.quadraticCurveTo(ox - s * 0.8, oy + s * 0.75, ox - s * 0.85, oy + s * 0.1);
  ctx.closePath();
}

function bevelFrame(ctx, x, y, w, h, b, c) {
  ctx.save();
  ctx.lineWidth = b;
  ctx.strokeStyle = lin(ctx, x, y, x + w, y + h, [shade(c, 0.3), c, shade(c, -0.4)]);
  ctx.strokeRect(x - b / 2, y - b / 2, w + b, h + b);
  ctx.restore();
}

function animWall(ctx, g, t, st) {
  const { S, w, h } = g;
  const fl = 0.8 + 0.2 * noise1(t * 4, 2) + 0.1 * noise1(t * 11, 5);
  // rain on the window
  const win = st.win;
  if (win) {
    ctx.save();
    ctx.beginPath(); ctx.rect(win.x, win.y, win.w, win.h); ctx.clip();
    const f = flashLevel(st.boss);
    if (f > 0.02) {
      ctx.fillStyle = rgba('#c8b0ff', f * 0.8); ctx.fillRect(win.x, win.y, win.w, win.h);
      bolt(ctx, win.x + win.w * st.boss.boltX, win.y, win.h * 0.8, makeRng(st.boss.boltSeed), 2 * S, '#efe6ff', f);
    }
    ctx.strokeStyle = rgba('#a8c0e0', 0.35); ctx.lineWidth = Math.max(1, 1.2 * S);
    for (const d of st.rain) {
      const y = win.y + ((d.y + t * d.v) % 1) * win.h;
      const x = win.x + d.x * win.w;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.6 * S, y + d.l * S); ctx.stroke();
    }
    for (const d of st.drops) {
      ctx.fillStyle = rgba('#d0e0ff', 0.25);
      ctx.beginPath(); ctx.arc(win.x + d.x * win.w, win.y + ((d.y + t * d.v * 0.05) % 1) * win.h, d.r * S, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  // fire
  const fp = st.fire;
  if (fp) {
    const fc = g.boss ? { core: '#ffe0a0', mid: '#ff5a1a', outer: '#a01010' } : {};
    glowEllipse(ctx, fp.x, fp.y - 30 * S, fp.w * 2.2 * fl, 110 * S * fl, g.boss ? '#ff3010' : '#ff8a2a', 0.35);
    fire(ctx, fp.x, fp.y - 8 * S, fp.w * 1.15, 105 * S, t, { n: 11, seed: 3, q: 0.25, cols: fc });
    glow(ctx, fp.x, fp.y - 10 * S, fp.w * 0.5, '#ffe090', 0.5 * fl);
    // firelight on the room (left side)
    glow(ctx, fp.x, fp.y - 80 * S, 420 * S * fl, g.boss ? '#ff2a10' : '#ff9440', 0.12 + 0.05 * fl, 'lighter');
    // sparks
    for (const s of st.sparks) {
      const y = fp.y - 20 * S - s.p * 160 * S;
      const x = fp.x + (s.x - 0.5) * fp.w + Math.sin(t * 3 + s.ph) * 10 * S * s.p;
      glow(ctx, x, y, 4 * S, '#ffb050', (1 - s.p) * 0.9);
    }
  }
  // sconces & candles
  for (const [x, y] of st.sconces || []) {
    glow(ctx, x, y + 6 * S, 110 * S, g.boss ? '#ff6a4a' : '#ffbf70', 0.3 + 0.03 * fl);
    lightCone(ctx, x, y + 18 * S, 30 * S, 120 * S, 140 * S, 0, '#ffd090', 0.12);
    lightCone(ctx, x, y - 20 * S, 14 * S, 90 * S, 110 * S, Math.PI, '#ffd090', 0.1);
  }
  for (const [x, y] of st.candles || []) {
    flame(ctx, x, y + 3 * S, 5 * S, 14 * S, t, x, {});
    glow(ctx, x, y - 4 * S, 40 * S, '#ffb860', 0.35 * fl);
  }
  void w; void h;
}

// chandeliers + haze (mid layer)
function animMid(ctx, g, t, st) {
  const { w, h, S } = g;
  if (!st.ch || st.ch.S !== S) st.ch = { S, spr: chandelierSprite(S, g.boss) };
  const Sc = S * 0.78;
  const { spr } = st.ch;
  const fl = 0.85 + 0.15 * noise1(t * 6, 4);
  for (const [k, cx] of [[0, w * 0.44], [1, w * 0.915]]) {
    const len = h * 0.06 + k * h * 0.02;
    const ang = Math.sin(t * 0.7 + k * 2) * 0.012;
    ctx.save();
    ctx.translate(cx, -g.my);
    ctx.rotate(ang);
    ctx.strokeStyle = '#2a1e10'; ctx.lineWidth = 2 * S;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, len + g.my); ctx.stroke();
    ctx.drawImage(spr.c, -spr.W / 2, len + g.my, spr.W, spr.H);
    for (const [dx, dy] of spr.candles) {
      const x = dx, y = len + g.my + dy + spr.H * 0;
      flame(ctx, x, y + 1 * Sc, 4 * Sc, 12 * Sc, t, dx, g.boss ? { mid: '#ff6a2a', outer: '#c01a1a' } : {});
      glow(ctx, x, y - 4 * Sc, 34 * Sc, '#ffc070', 0.45 * fl);
    }
    // twinkle on crystals
    for (let i = 0; i < 4; i++) {
      const a = Math.sin(t * 2.3 + i * 1.7 + k);
      if (a > 0.85) {
        const x = (i - 1.5) * spr.W * 0.18, y = len + g.my + spr.H * (0.6 + (i % 2) * 0.1);
        glow(ctx, x, y, 10 * S, '#ffffff', (a - 0.85) * 6);
      }
    }
    ctx.restore();
    glow(ctx, cx, len + spr.H * 0.4, spr.W * 1.4, g.boss ? '#ff5050' : '#ffcf80', 0.2 * fl);
  }
  // cigar haze drifting under the ceiling
  for (const p of st.haze) {
    const x = ((p.x + t * p.v) % 1.4 - 0.2) * w;
    drawSmoke(ctx, x, p.y * h, p.r * S, p.a, p.seed, g.boss ? '#c07080' : '#d8c8b0');
  }
}

function buildNear(ctx, g) {
  const { w, h, S, rng } = g;
  const sh = 150 * S, sw = 300 * S;
  chesterfield(ctx, -sw * 0.45, h * 0.9, sw, sh, 1, col(g, 'leather'));
  chesterfield(ctx, w - sw * 0.55, h * 0.9, sw, sh, -1, col(g, 'leather'));
  // side table with decanter and glasses (left)
  const tx = sw * 0.62, ty = h * 0.72;
  ctx.fillStyle = '#1a0e08';
  ctx.fillRect(tx - 4 * S, ty, 8 * S, h * 0.9 - ty);
  ctx.fillStyle = lin(ctx, tx - 40 * S, 0, tx + 40 * S, 0, [col(g, 'wood'), col(g, 'woodHi'), col(g, 'wood')]);
  ellipse(ctx, tx, ty, 40 * S, 9 * S); ctx.fill();
  // decanter
  ctx.save();
  ctx.translate(tx - 12 * S, ty);
  ctx.fillStyle = lin(ctx, -14 * S, 0, 14 * S, 0, ['rgba(255,255,255,0.25)', 'rgba(170,90,20,0.75)', 'rgba(255,255,255,0.4)', 'rgba(120,60,10,0.8)']);
  ctx.beginPath(); ctx.moveTo(-14 * S, 0); ctx.lineTo(14 * S, 0); ctx.lineTo(14 * S, -26 * S); ctx.lineTo(5 * S, -34 * S); ctx.lineTo(5 * S, -46 * S); ctx.lineTo(-5 * S, -46 * S); ctx.lineTo(-5 * S, -34 * S); ctx.lineTo(-14 * S, -26 * S); ctx.closePath(); ctx.fill();
  ctx.fillStyle = rgba('#fff', 0.6); ctx.fillRect(-10 * S, -24 * S, 2.5 * S, 20 * S);
  ctx.fillStyle = 'rgba(220,240,255,0.7)'; ellipse(ctx, 0, -50 * S, 6 * S, 6 * S); ctx.fill();
  ctx.restore();
  // tumbler
  ctx.fillStyle = 'rgba(200,220,240,0.35)'; ctx.fillRect(tx + 12 * S, ty - 16 * S, 14 * S, 16 * S);
  ctx.fillStyle = 'rgba(190,110,30,0.7)'; ctx.fillRect(tx + 13 * S, ty - 8 * S, 12 * S, 8 * S);
  // potted kentia palm (right)
  const px = w - sw * 0.7, py = h * 0.78;
  const fr = makeRng(77);
  const fronds = [];
  for (let i = 0; i < 11; i++) fronds.push([-Math.PI / 2 + (i / 10 - 0.5) * 2.7 + (fr() - 0.5) * 0.2, (110 + fr() * 70) * S]);
  fronds.sort((a, b) => Math.abs(b[0] + Math.PI / 2) - Math.abs(a[0] + Math.PI / 2));
  for (const [a, len] of fronds) {
    frond(ctx, px + Math.cos(a) * 6 * S, py - 52 * S, a, len, { droop: 0.25 + Math.abs(a + Math.PI / 2) * 0.35, rng: fr, n: 18, leaf: 0.38, colors: g.boss ? ['#0e1a0c', '#24361a', '#3e5228'] : ['#16301a', '#2f5a28', '#6a9a48'], stem: '#3a4a22' });
  }
  ctx.fillStyle = lin(ctx, px - 30 * S, 0, px + 30 * S, 0, ['#3a2410', '#8a6030', '#3a2410']);
  ctx.beginPath(); ctx.moveTo(px - 32 * S, py - 52 * S); ctx.lineTo(px + 32 * S, py - 52 * S); ctx.lineTo(px + 24 * S, py + 10 * S); ctx.lineTo(px - 24 * S, py + 10 * S); ctx.fill();
  ctx.fillStyle = C.gold; ctx.fillRect(px - 32 * S, py - 52 * S, 64 * S, 5 * S);
}

function front(ctx, g, t, st) {
  const { w, h, S } = g;
  // thin cigar smoke wisps curling up at the sides
  for (const p of st.wisps) {
    const life = (t * p.v + p.ph) % 1;
    const x = p.x * w + Math.sin(life * 6 + p.ph * 9) * 30 * S;
    const y = h * (0.95 - life * 0.75);
    const a = Math.sin(life * Math.PI) * 0.07;
    drawSmoke(ctx, x, y, (60 + life * 140) * S, a, p.seed, g.boss ? '#a06070' : '#e8dcc8');
  }
  // dust motes catching the light (edges only)
  for (const m of st.motes) {
    const x = m.x * w + Math.sin(t * 0.3 + m.ph) * 20 * S;
    const y = ((m.y - t * 0.01 * m.v) % 1 + 1) % 1 * h * 0.7;
    const a = 0.25 * (0.5 + 0.5 * Math.sin(t * 1.5 + m.ph));
    glow(ctx, x, y, 3 * S * m.s, '#ffe0a8', a);
  }
}

export default {
  id: 'club',
  base: '#120a06',
  palette: { felt: '#1d5a3c', rail: '#4a2614', accent: '#d4a84a', light: '#ffd9a0', text: '#f4e8cc' },
  bossPalette: { felt: '#4a0f1c', rail: '#24100a', accent: '#e0423a', light: '#ff8a6a', text: '#ffe2d6' },
  vignette: 0.6,
  bossFx: { fogCol: '#3a1028', emberCol: '#ff5a1f', indoor: true },
  init(rng) {
    return {
      rain: Array.from({ length: 70 }, () => ({ x: rng(), y: rng(), v: 0.5 + rng() * 0.8, l: 8 + rng() * 14 })),
      drops: Array.from({ length: 30 }, () => ({ x: rng(), y: rng(), v: rng(), r: 0.8 + rng() * 1.6 })),
      sparks: Array.from({ length: 16 }, () => ({ p: rng(), x: rng(), ph: rng() * TAU, v: 0.3 + rng() * 0.5 })),
      haze: Array.from({ length: 5 }, (_, i) => ({ x: rng() * 1.4, y: 0.08 + rng() * 0.3, r: 200 + rng() * 200, v: 0.004 + rng() * 0.006, a: 0.07 + rng() * 0.05, seed: i + 1 })),
      wisps: Array.from({ length: 5 }, (_, i) => ({ x: i < 3 ? 0.03 + i * 0.07 : 0.87 + (i - 3) * 0.08, v: 0.05 + rng() * 0.04, ph: rng(), seed: 10 + i })),
      motes: Array.from({ length: 30 }, () => { const x = rng(); return { x: x < 0.5 ? x * 0.5 : 0.75 + x * 0.25, y: rng(), v: 0.5 + rng(), s: 0.5 + rng(), ph: rng() * TAU }; }),
    };
  },
  update(st, dt) {
    for (const s of st.sparks) { s.p += dt * s.v; if (s.p > 1) { s.p = 0; s.x = Math.random(); } }
  },
  layers: [
    { depth: 0.12, build: buildWall, anim: animWall },
    { depth: 0.35, anim: animMid },
    { depth: 0.75, build: buildNear },
  ],
  front,
};
void clamp;
