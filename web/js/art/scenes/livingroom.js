// The Living Room – Scandinavian evening: white tiled stove (kakelugn) with a
// glowing fire door, big window onto a dusky sky, bookshelf, floor lamp,
// trailing pothos, a sofa with a sleeping cat.

import {
  TAU, lin, rad, rr, ellipse, rgba, mix, shade, texture, glow, glowEllipse, lightCone, wood, makeRng,
  foliage, spruce, fire, drawSmoke, noise1, shadowBlob, bolt, flashLevel, stars, frond,
} from './kit.js';

const N = { wall: '#ece6dc', wallSh: '#c8bfb2', floor: '#c49a6a', tile: '#2a5a9a', sky: ['#1a2350', '#5a4a7a', '#e88a5a', '#ffc87a'], fabric: '#7a8a84', lamp: '#ffcf8a' };
const B = { wall: '#3a2a34', wallSh: '#22161e', floor: '#4a2a1e', tile: '#6a1a2a', sky: ['#05020a', '#1a0a20', '#3a1030', '#5a1a2a'], fabric: '#3a2a30', lamp: '#ff6a4a' };
const P = (g) => (g.boss ? B : N);

function buildRoom(ctx, g) {
  const { w, h, S, mx, my, rng } = g;
  const c = P(g);
  const X0 = -mx, X1 = w + mx, Y0 = -my, Y1 = h + my;
  const floorY = h * 0.68;
  // walls with soft plaster texture and lamp-lit gradient
  ctx.fillStyle = lin(ctx, X0, 0, X1, 0, [c.wallSh, c.wall, c.wall, shade(c.wall, -0.08)]);
  ctx.fillRect(X0, Y0, X1 - X0, floorY - Y0);
  texture(ctx, X0, Y0, X1 - X0, floorY - Y0, { alpha: 0.18, scale: 1.6, seed: 5 });
  ctx.fillStyle = lin(ctx, 0, Y0, 0, floorY, [rgba('#000', 0.28), rgba('#000', 0), rgba('#000', 0.12)]);
  ctx.fillRect(X0, Y0, X1 - X0, floorY - Y0);
  // ceiling cornice
  ctx.fillStyle = lin(ctx, 0, h * 0.02, 0, h * 0.04, ['#ffffff', c.wallSh]);
  ctx.fillRect(X0, h * 0.02, X1 - X0, h * 0.02);
  // floor: light oak planks
  wood(ctx, X0, floorY, X1 - X0, Y1 - floorY, { base: c.floor, rng, plank: 26 * S, grain: 0.22, seam: 0.25, vary: 0.08 });
  ctx.fillStyle = lin(ctx, 0, floorY, 0, Y1, [rgba('#000', 0.3), rgba('#000', 0), rgba('#000', 0.2)]);
  ctx.fillRect(X0, floorY, X1 - X0, Y1 - floorY);
  ctx.fillStyle = '#f4f0ea'; ctx.fillRect(X0, floorY - 14 * S, X1 - X0, 14 * S); // skirting
  ctx.fillStyle = rgba('#000', 0.15); ctx.fillRect(X0, floorY, X1 - X0, 4 * S);
  // woven rug
  const ry = floorY + 40 * S;
  ctx.fillStyle = g.boss ? '#3a2a2a' : '#e8e0d0';
  ctx.beginPath(); ctx.moveTo(w * 0.15, ry); ctx.lineTo(w * 0.85, ry); ctx.lineTo(w * 1.05, Y1); ctx.lineTo(-w * 0.05, Y1); ctx.fill();
  ctx.strokeStyle = rgba(g.boss ? '#5a2a2a' : '#2a3a4a', 0.5); ctx.lineWidth = 3 * S;
  for (let i = 1; i < 6; i++) { const y = ry + (Y1 - ry) * Math.pow(i / 6, 1.4); ctx.beginPath(); ctx.moveTo(w * 0.15 - (y - ry) * 0.3, y); ctx.lineTo(w * 0.85 + (y - ry) * 0.3, y); ctx.stroke(); }
  texture(ctx, -w * 0.05, ry, w * 1.1, Y1 - ry, { alpha: 0.3, grain: true });

  // ---- big window (centre-left)
  const wx = w * 0.36, wy = h * 0.08, ww = Math.max(w * 0.26, 240 * S), wh = h * 0.42;
  g.st.win = { x: wx, y: wy, w: ww, h: wh };
  ctx.save();
  ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip();
  ctx.fillStyle = lin(ctx, 0, wy, 0, wy + wh, c.sky); ctx.fillRect(wx, wy, ww, wh);
  if (!g.boss) {
    stars(ctx, wx, wy, ww, wh * 0.35, 40, makeRng(4), '#fff8e0');
    glow(ctx, wx + ww * 0.3, wy + wh * 0.88, ww * 0.5, '#ffb070', 0.5, 'source-over');
    // moon
    ctx.fillStyle = '#fff4d8'; ctx.beginPath(); ctx.arc(wx + ww * 0.78, wy + wh * 0.2, 12 * S, 0, TAU); ctx.fill();
    ctx.fillStyle = c.sky[0]; ctx.beginPath(); ctx.arc(wx + ww * 0.78 + 5 * S, wy + wh * 0.2 - 3 * S, 11 * S, 0, TAU); ctx.fill();
  }
  // neighbour's red house + forest silhouette
  const hx = wx + ww * 0.12, hy = wy + wh * 0.86;
  ctx.fillStyle = g.boss ? '#1a080c' : '#5a1e1a';
  ctx.fillRect(hx, hy - 36 * S, 70 * S, 40 * S);
  ctx.fillStyle = '#1a1418'; ctx.beginPath(); ctx.moveTo(hx - 6 * S, hy - 36 * S); ctx.lineTo(hx + 35 * S, hy - 58 * S); ctx.lineTo(hx + 76 * S, hy - 36 * S); ctx.fill();
  g.st.nwin = [[hx + 14 * S, hy - 24 * S], [hx + 50 * S, hy - 24 * S]];
  const fr = makeRng(9);
  for (let x = wx - 10 * S; x < wx + ww + 10 * S; x += 14 * S) {
    if (x > hx - 10 * S && x < hx + 80 * S) continue;
    spruce(ctx, x, wy + wh + 2 * S, (50 + fr() * 70) * S, { dark: '#0c0e18', mid: '#141826', lite: '#1c2234', rng: fr, trunk: '#0c0e18' });
  }
  ctx.fillStyle = '#0c0e18'; ctx.fillRect(wx, wy + wh - 6 * S, ww, 8 * S);
  ctx.restore();
  // frame + mullions
  ctx.strokeStyle = '#f8f6f2'; ctx.lineWidth = 10 * S; ctx.strokeRect(wx, wy, ww, wh);
  ctx.lineWidth = 5 * S;
  ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh);
  ctx.moveTo(wx, wy + wh * 0.3); ctx.lineTo(wx + ww, wy + wh * 0.3); ctx.stroke();
  // deep window sill
  ctx.fillStyle = lin(ctx, 0, wy + wh, 0, wy + wh + 16 * S, ['#ffffff', '#cfc8bc']);
  ctx.fillRect(wx - 16 * S, wy + wh + 2 * S, ww + 32 * S, 14 * S);
  // candles + small plant on the sill
  g.st.candles = [];
  for (let i = 0; i < 3; i++) {
    const cx = wx + ww * (0.62 + i * 0.1), ch = (24 + i * 8) * S;
    ctx.fillStyle = lin(ctx, cx - 6 * S, 0, cx + 6 * S, 0, ['#e8e0cc', '#fffaf0', '#d8d0bc']);
    ctx.fillRect(cx - 6 * S, wy + wh + 2 * S - ch, 12 * S, ch);
    ctx.fillStyle = '#c8b8a0'; ellipse(ctx, cx, wy + wh + 2 * S, 10 * S, 3 * S); ctx.fill();
    g.st.candles.push([cx, wy + wh + 2 * S - ch]);
  }
  const ppx = wx + ww * 0.18;
  ctx.fillStyle = '#e8e4dc'; rr(ctx, ppx - 14 * S, wy + wh - 22 * S, 28 * S, 24 * S, 4 * S); ctx.fill();
  foliage(ctx, ppx, wy + wh - 36 * S, 22 * S, 18 * S, { colors: ['#1a3a1e', '#2e5a2a', '#5a8a3a', '#9ac060'], rng, n: 60, leaf: 1.2 });
  // linen curtains
  for (const side of [-1, 1]) {
    const cx = side < 0 ? wx - 50 * S : wx + ww + 6 * S, cw = 44 * S;
    const folds = []; for (let i = 0; i <= 6; i++) folds.push([i / 6, i % 2 ? shade(c.wall, -0.18) : shade(c.wall, 0.05)]);
    ctx.fillStyle = lin(ctx, cx, 0, cx + cw, 0, folds);
    ctx.fillRect(cx, h * 0.035, cw, floorY - h * 0.035 - 4 * S);
    ctx.fillStyle = lin(ctx, 0, h * 0.04, 0, floorY, [rgba('#000', 0), rgba('#000', 0.2)]); ctx.fillRect(cx, h * 0.035, cw, floorY - h * 0.035);
  }
  ctx.fillStyle = '#2a2a2a'; ctx.fillRect(wx - 70 * S, h * 0.03, ww + 140 * S, 4 * S); // curtain rod

  // ---- kakelugn (tiled stove), left
  const kx = w * 0.06, kw = Math.max(150 * S, w * 0.1), ky = h * 0.1;
  g.st.stove = { x: kx + kw / 2, y: floorY - 120 * S, w: kw * 0.36 };
  ctx.fillStyle = rgba('#000', 0.18); ctx.fillRect(kx + kw, ky + 20 * S, 26 * S, floorY - ky - 20 * S);
  // body
  ctx.fillStyle = lin(ctx, kx, 0, kx + kw, 0, ['#cfcac2', '#ffffff', '#f4f2ee', '#c4beb4']);
  ctx.fillRect(kx, ky + 40 * S, kw, floorY - ky - 40 * S);
  // tiles with blue flower motif
  const ts = kw / 5;
  for (let ty = ky + 46 * S; ty < floorY - 40 * S; ty += ts) {
    for (let i = 0; i < 5; i++) {
      const tx = kx + i * ts;
      ctx.strokeStyle = rgba('#8a8478', 0.5); ctx.lineWidth = 1 * S; ctx.strokeRect(tx, ty, ts, ts);
      const ccx = tx + ts / 2, ccy = ty + ts / 2;
      ctx.strokeStyle = rgba(c.tile, 0.75); ctx.lineWidth = 1.2 * S;
      for (let p = 0; p < 4; p++) { const a = p * TAU / 4 + Math.PI / 4; ctx.beginPath(); ctx.ellipse(ccx + Math.cos(a) * ts * 0.16, ccy + Math.sin(a) * ts * 0.16, ts * 0.14, ts * 0.06, a, 0, TAU); ctx.stroke(); }
      ctx.fillStyle = rgba(c.tile, 0.8); ctx.beginPath(); ctx.arc(ccx, ccy, ts * 0.05, 0, TAU); ctx.fill();
      for (const [qx, qy] of [[tx, ty], [tx + ts, ty], [tx, ty + ts], [tx + ts, ty + ts]]) { ctx.beginPath(); ctx.arc(qx, qy, ts * 0.12, 0, TAU); ctx.stroke(); }
    }
  }
  // glaze highlights
  ctx.fillStyle = lin(ctx, kx, 0, kx + kw, 0, [rgba('#fff', 0), rgba('#fff', 0.35), rgba('#fff', 0), rgba('#000', 0.1)]);
  ctx.fillRect(kx, ky + 40 * S, kw, floorY - ky - 40 * S);
  // crown cornice
  for (const [yy, hh, ex] of [[ky, 16 * S, 14 * S], [ky + 16 * S, 12 * S, 8 * S], [ky + 28 * S, 14 * S, 4 * S]]) {
    ctx.fillStyle = lin(ctx, 0, yy, 0, yy + hh, ['#ffffff', '#c8c2b8']);
    rr(ctx, kx - ex, yy, kw + ex * 2, hh, 4 * S); ctx.fill();
  }
  // brass doors (fire visible through the open lower door)
  const dw = kw * 0.46, dx = kx + (kw - dw) / 2;
  ctx.fillStyle = lin(ctx, dx, 0, dx + dw, 0, ['#8a6a2a', '#f4d88a', '#a8842a']);
  rr(ctx, dx, ky + 120 * S, dw, 44 * S, 4 * S); ctx.fill();
  ctx.fillStyle = rgba('#5a3a10', 0.6); ctx.fillRect(dx + dw * 0.48, ky + 124 * S, dw * 0.04, 36 * S);
  ctx.fillStyle = lin(ctx, dx, 0, dx + dw, 0, ['#8a6a2a', '#f4d88a', '#a8842a']);
  rr(ctx, dx - 4 * S, floorY - 160 * S, dw + 8 * S, 90 * S, 6 * S); ctx.fill();
  ctx.fillStyle = '#120804'; rr(ctx, dx + 6 * S, floorY - 152 * S, dw - 12 * S, 74 * S, 30 * S); ctx.fill();
  ctx.fillStyle = '#1a1410'; ctx.fillRect(kx - 8 * S, floorY - 40 * S, kw + 16 * S, 40 * S); // plinth
  ctx.fillStyle = lin(ctx, 0, floorY - 40 * S, 0, floorY - 30 * S, ['#4a4440', '#1a1410']); ctx.fillRect(kx - 8 * S, floorY - 40 * S, kw + 16 * S, 8 * S);
  g.st.stove.y = floorY - 82 * S; g.st.stove.w = dw - 16 * S;

  // ---- gallery wall prints (between stove and window)
  const gx0 = kx + kw + 40 * S, gx1 = wx - 70 * S;
  if (gx1 - gx0 > 80 * S) {
    const prints = [[0, 0.12, 0.55, 0.16], [0.6, 0.1, 0.4, 0.12], [0.6, 0.25, 0.4, 0.1], [0, 0.31, 0.55, 0.1]];
    prints.forEach(([u, v, pw, ph], i) => {
      const px = gx0 + u * (gx1 - gx0), py = h * v, pW = pw * (gx1 - gx0) - 8 * S, pH = h * ph;
      ctx.fillStyle = rgba('#000', 0.2); ctx.fillRect(px + 4 * S, py + 5 * S, pW, pH);
      ctx.fillStyle = i % 2 ? '#1a1a1a' : '#c8a878'; ctx.fillRect(px, py, pW, pH);
      ctx.fillStyle = '#faf8f2'; ctx.fillRect(px + 5 * S, py + 5 * S, pW - 10 * S, pH - 10 * S);
      const ix = px + 12 * S, iy = py + 12 * S, iw = pW - 24 * S, ih = pH - 24 * S;
      if (i === 0) { // Dala horse
        ctx.fillStyle = g.boss ? '#5a0a10' : '#c8281e';
        const s = Math.min(iw, ih) / 40, hx2 = ix + iw / 2, hy2 = iy + ih / 2;
        ctx.beginPath(); ctx.moveTo(hx2 - 14 * s, hy2 - 6 * s); ctx.lineTo(hx2 + 8 * s, hy2 - 6 * s); ctx.lineTo(hx2 + 10 * s, hy2 - 16 * s); ctx.lineTo(hx2 + 18 * s, hy2 - 12 * s); ctx.lineTo(hx2 + 14 * s, hy2 - 4 * s);
        ctx.lineTo(hx2 + 12 * s, hy2 + 16 * s); ctx.lineTo(hx2 + 6 * s, hy2 + 16 * s); ctx.lineTo(hx2 + 4 * s, hy2 + 4 * s); ctx.lineTo(hx2 - 8 * s, hy2 + 4 * s); ctx.lineTo(hx2 - 10 * s, hy2 + 16 * s); ctx.lineTo(hx2 - 16 * s, hy2 + 16 * s); ctx.lineTo(hx2 - 16 * s, hy2 + 2 * s); ctx.lineTo(hx2 - 20 * s, hy2 + 2 * s); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#f4e8a0'; ctx.lineWidth = 1 * S; ctx.beginPath(); ctx.arc(hx2 - 2 * s, hy2 - 1 * s, 4 * s, 0, Math.PI); ctx.stroke();
      } else if (i === 1) { // abstract circles
        ctx.fillStyle = '#e8b04a'; ctx.beginPath(); ctx.arc(ix + iw * 0.4, iy + ih * 0.45, Math.min(iw, ih) * 0.3, 0, TAU); ctx.fill();
        ctx.fillStyle = '#2a4a6a'; ctx.fillRect(ix + iw * 0.45, iy + ih * 0.5, iw * 0.45, ih * 0.4);
      } else if (i === 2) { // botanical line drawing
        ctx.strokeStyle = '#3a5a3a'; ctx.lineWidth = 1.2 * S;
        ctx.beginPath(); ctx.moveTo(ix + iw / 2, iy + ih); ctx.quadraticCurveTo(ix + iw * 0.4, iy + ih / 2, ix + iw / 2, iy); ctx.stroke();
        for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.ellipse(ix + iw / 2 + (k % 2 ? 6 : -6) * S, iy + ih * (0.2 + k * 0.2), 6 * S, 2.5 * S, k % 2 ? 0.5 : -0.5, 0, TAU); ctx.stroke(); }
      } else { // mountains
        ctx.fillStyle = '#8aa0b0'; ctx.beginPath(); ctx.moveTo(ix, iy + ih); ctx.lineTo(ix + iw * 0.35, iy + ih * 0.2); ctx.lineTo(ix + iw * 0.6, iy + ih * 0.6); ctx.lineTo(ix + iw * 0.8, iy + ih * 0.35); ctx.lineTo(ix + iw, iy + ih); ctx.fill();
      }
    });
  }

  // ---- bookshelf (right)
  const bx = Math.max(wx + ww + 120 * S, w * 0.72), bw = Math.min(X1 - bx, 300 * S), by = h * 0.06;
  if (bw > 60 * S) {
    ctx.fillStyle = rgba('#000', 0.18); ctx.fillRect(bx - 10 * S, by + 10 * S, bw, floorY - by);
    ctx.fillStyle = lin(ctx, bx, 0, bx + bw, 0, ['#f4f2ee', '#ffffff', '#d8d4cc']);
    ctx.fillRect(bx, by, bw, floorY - by);
    const shelves = 5, sh = (floorY - by - 20 * S) / shelves;
    for (let i = 0; i < shelves; i++) {
      const sy = by + 10 * S + i * sh;
      ctx.fillStyle = lin(ctx, 0, sy, 0, sy + sh, ['#cfc8bc', '#e8e4dc']); ctx.fillRect(bx + 8 * S, sy, bw - 16 * S, sh - 8 * S);
      ctx.fillStyle = '#f4f2ee'; ctx.fillRect(bx, sy + sh - 8 * S, bw, 8 * S);
      let x = bx + 12 * S;
      while (x < bx + bw - 20 * S) {
        if (rng() < 0.14) { // decor: vase / plant / box
          const k = rng.int(0, 2);
          if (k === 0) { ctx.fillStyle = rng.pick(['#3a6a8a', '#c86a4a', '#e8dcc8']); ctx.beginPath(); ctx.ellipse(x + 12 * S, sy + sh - 20 * S, 11 * S, 14 * S, 0, 0, TAU); ctx.fill(); ctx.fillRect(x + 8 * S, sy + sh - 40 * S, 8 * S, 10 * S); }
          else if (k === 1) { ctx.fillStyle = '#d8d0c0'; ctx.fillRect(x + 2 * S, sy + sh - 26 * S, 22 * S, 18 * S); foliage(ctx, x + 13 * S, sy + sh - 34 * S, 16 * S, 12 * S, { colors: ['#1a3a1e', '#2e5a2a', '#5a8a3a', '#8ab45a'], rng, n: 40, leaf: 1.2 }); }
          else { ctx.fillStyle = '#1a1a1a'; ctx.beginPath(); ctx.arc(x + 14 * S, sy + sh - 22 * S, 13 * S, 0, TAU); ctx.fill(); ctx.fillStyle = '#c8281e'; ctx.beginPath(); ctx.arc(x + 14 * S, sy + sh - 22 * S, 4 * S, 0, TAU); ctx.fill(); }
          x += 30 * S; continue;
        }
        const bkw = (8 + rng() * 9) * S, bkh = sh * (0.55 + rng() * 0.32);
        const bc = rng.pick(g.boss ? ['#3a1a24', '#2a1a2a', '#4a2a20', '#1a1a2a'] : ['#2a4a6a', '#8a2a2a', '#d8a848', '#3a6a4a', '#e8dcc8', '#5a3a6a', '#c86a4a', '#1a1a2a']);
        const lean = rng() < 0.08 ? 0.2 : 0;
        ctx.save(); ctx.translate(x, sy + sh - 8 * S); ctx.rotate(lean);
        ctx.fillStyle = lin(ctx, 0, 0, bkw, 0, [shade(bc, -0.25), shade(bc, 0.15), bc]);
        ctx.fillRect(0, -bkh, bkw, bkh);
        ctx.fillStyle = rgba('#f4e8c0', 0.6); ctx.fillRect(1.5 * S, -bkh * 0.8, bkw - 3 * S, 2 * S); ctx.fillRect(1.5 * S, -bkh * 0.25, bkw - 3 * S, 1.5 * S);
        ctx.restore();
        x += bkw + (lean ? 6 * S : 0.6 * S);
      }
      ctx.fillStyle = lin(ctx, 0, sy, 0, sy + 20 * S, [rgba('#000', 0.3), rgba('#000', 0)]); ctx.fillRect(bx + 8 * S, sy, bw - 16 * S, 20 * S);
    }
  }
}

function animRoom(ctx, g, t, st) {
  const { S } = g;
  const c = P(g);
  const win = st.win;
  if (win) {
    ctx.save(); ctx.beginPath(); ctx.rect(win.x, win.y, win.w, win.h); ctx.clip();
    if (!g.boss) {
      for (let i = 0; i < 6; i++) { // twinkles
        const a = Math.max(0, Math.sin(t * 1.3 + i * 2.1)) ** 8;
        glow(ctx, win.x + win.w * ((i * 0.37) % 1), win.y + win.h * (0.05 + (i * 0.13) % 0.3), 6 * S, '#ffffff', a);
      }
    } else {
      const f = flashLevel(st.boss);
      if (f > 0.02) { ctx.fillStyle = rgba('#c8b0ff', f * 0.6); ctx.fillRect(win.x, win.y, win.w, win.h); bolt(ctx, win.x + win.w * st.boss.boltX, win.y, win.h * 0.7, makeRng(st.boss.boltSeed), 2 * S, '#efe6ff', f); }
      ctx.strokeStyle = rgba('#a8a0d0', 0.35); ctx.lineWidth = 1 * S; ctx.beginPath();
      for (const r of st.rain) { const y = win.y + ((r.y + t * r.v) % 1) * win.h, x = win.x + r.x * win.w; ctx.moveTo(x, y); ctx.lineTo(x - 2 * S, y + 14 * S); }
      ctx.stroke();
    }
    for (const [x, y] of st.nwin || []) { ctx.fillStyle = g.boss ? '#8a2a1a' : '#ffcf7a'; ctx.fillRect(x - 5 * S, y - 6 * S, 10 * S, 12 * S); glow(ctx, x, y, 16 * S, '#ffb050', 0.5); }
    ctx.restore();
  }
  // tiled stove fire
  if (st.stove) {
    const s = st.stove;
    const fl = 0.8 + 0.2 * noise1(t * 5, 3);
    fire(ctx, s.x, s.y, s.w, 44 * S, t, { n: 6, seed: 5, q: 0.3, cols: g.boss ? { core: '#ffd0a0', mid: '#ff4a1a', outer: '#a01010' } : {} });
    glow(ctx, s.x, s.y + 10 * S, 160 * S * fl, g.boss ? '#ff3010' : '#ff9a40', 0.25);
  }
  for (const [x, y] of st.candles || []) {
    const fl = 0.8 + 0.2 * noise1(t * 7 + x, 2);
    glow(ctx, x, y - 6 * S, 60 * S * fl, c.lamp, 0.35);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = rgba('#ffe8a0', 0.9);
    const sw = noise1(t * 3 + x, 7) * 1.5 * S;
    ctx.beginPath(); ctx.moveTo(x - 3 * S, y); ctx.quadraticCurveTo(x - 3 * S, y - 7 * S, x + sw, y - 14 * S * fl); ctx.quadraticCurveTo(x + 3 * S, y - 7 * S, x + 3 * S, y); ctx.fill();
    ctx.restore();
  }
}

// ---------------------------------------------------------------- mid: floor lamp, hanging pothos

function animMid(ctx, g, t, st) {
  const { w, h, S } = g;
  const c = P(g);
  // floor lamp (right of window)
  const lx = Math.min(w * 0.68, (st.win ? st.win.x + st.win.w : w * 0.62) + 70 * S), ly = h * 0.24;
  ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 4 * S;
  ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, h * 0.68); ctx.stroke();
  ctx.fillStyle = '#2a2a2a'; ellipse(ctx, lx, h * 0.68, 28 * S, 6 * S); ctx.fill();
  const flick = g.boss ? (noise1(t * 8, 4) > 0.5 ? 0.3 : 1) : 1;
  lightCone(ctx, lx, ly + 40 * S, 70 * S, 260 * S, h * 0.4, 0, c.lamp, 0.18 * flick);
  lightCone(ctx, lx, ly, 60 * S, 160 * S, h * 0.22, Math.PI, c.lamp, 0.14 * flick);
  glow(ctx, lx, ly + 20 * S, 220 * S, c.lamp, 0.3 * flick);
  ctx.fillStyle = lin(ctx, lx - 40 * S, 0, lx + 40 * S, 0, g.boss ? ['#5a3020', '#a85a30', '#5a3020'] : ['#e8c890', '#fff4dc', '#e0c088']);
  ctx.beginPath(); ctx.moveTo(lx - 26 * S, ly - 10 * S); ctx.lineTo(lx + 26 * S, ly - 10 * S); ctx.lineTo(lx + 40 * S, ly + 44 * S); ctx.lineTo(lx - 40 * S, ly + 44 * S); ctx.closePath(); ctx.fill();
  glowEllipse(ctx, lx, ly + 44 * S, 40 * S, 8 * S, '#fff4d0', 0.8 * flick);
  // hanging pothos from a ceiling hook (sways)
  const px = w * 0.3, py = h * 0.1;
  ctx.strokeStyle = '#8a7a60'; ctx.lineWidth = 1.5 * S;
  ctx.beginPath(); ctx.moveTo(px, -g.my); ctx.lineTo(px - 20 * S, py); ctx.moveTo(px, -g.my); ctx.lineTo(px + 20 * S, py); ctx.stroke();
  ctx.fillStyle = lin(ctx, px - 24 * S, 0, px + 24 * S, 0, ['#c8b8a0', '#f4ece0', '#b8a890']);
  ctx.beginPath(); ctx.moveTo(px - 24 * S, py); ctx.lineTo(px + 24 * S, py); ctx.quadraticCurveTo(px + 22 * S, py + 30 * S, px, py + 32 * S); ctx.quadraticCurveTo(px - 22 * S, py + 30 * S, px - 24 * S, py); ctx.fill();
  for (let v = 0; v < 5; v++) {
    const vx = px + (v - 2) * 10 * S, len = (90 + v * 37 % 90) * S;
    const sway = Math.sin(t * 0.7 + v) * 6 * S * (g.boss ? 2 : 1);
    ctx.strokeStyle = '#3a5a2a'; ctx.lineWidth = 1.2 * S;
    ctx.beginPath(); ctx.moveTo(vx, py + 4 * S); ctx.quadraticCurveTo(vx + sway * 0.3, py + len * 0.5, vx + sway, py + len); ctx.stroke();
    for (let k = 0; k < 9; k++) {
      const u = (k + 1) / 10;
      const lx2 = vx + sway * u * u, ly2 = py + 4 * S + len * u;
      ctx.fillStyle = k % 2 ? (g.boss ? '#1c2a18' : '#4a8a3a') : (g.boss ? '#2a3a20' : '#7ab04a');
      ctx.beginPath(); ctx.ellipse(lx2 + (k % 2 ? 5 : -5) * S, ly2, 6 * S, 4 * S, k % 2 ? 0.6 : -0.6, 0, TAU); ctx.fill();
    }
  }
  foliage(ctx, px, py - 4 * S, 30 * S, 14 * S, { colors: g.boss ? ['#0e1a0c', '#1c2a18', '#2a3a20', '#3a4a2a'] : ['#2a4a1e', '#4a8a3a', '#7ab04a', '#a8d070'], rng: makeRng(3), n: 40, leaf: 1.2 });
}

// ---------------------------------------------------------------- near: sofa + cat, monstera

function buildNear(ctx, g) {
  const { w, h, S } = g;
  const c = P(g);
  // sofa on the right, seen from its side/back
  const sx = w - 300 * S, sy = h * 0.88, sw = 360 * S, sh = 170 * S;
  g.st.cat = { x: sx + 40 * S, y: sy - sh * 0.72 };
  shadowBlob(ctx, sx + sw / 2, sy + 6 * S, sw * 0.7, 20 * S, 0.45);
  ctx.fillStyle = lin(ctx, 0, sy - sh, 0, sy, [shade(c.fabric, 0.15), c.fabric, shade(c.fabric, -0.4)]);
  rr(ctx, sx + 40 * S, sy - sh, sw, sh * 0.8, 24 * S); ctx.fill(); // back
  rr(ctx, sx - 6 * S, sy - sh * 0.7, 90 * S, sh * 0.7, 26 * S); ctx.fill(); // arm
  ctx.fillStyle = lin(ctx, sx, 0, sx + 90 * S, 0, [shade(c.fabric, 0.12), shade(c.fabric, -0.1)]);
  rr(ctx, sx - 6 * S, sy - sh * 0.7, 90 * S, 30 * S, 14 * S); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.roundRect ? (ctx.roundRect(sx + 40 * S, sy - sh, sw, sh * 0.8, 24 * S), ctx.roundRect(sx - 6 * S, sy - sh * 0.7, 90 * S, sh * 0.7, 26 * S)) : ctx.rect(sx - 6 * S, sy - sh, sw + 46 * S, sh);
  ctx.clip();
  texture(ctx, sx - 10 * S, sy - sh, sw + 60 * S, sh, { alpha: 0.12, grain: true });
  texture(ctx, sx - 10 * S, sy - sh, sw + 60 * S, sh, { alpha: 0.3, scale: 0.3, seed: 4 });
  ctx.restore();
  // knitted throw blanket
  ctx.fillStyle = g.boss ? '#4a2020' : '#e8dcc8';
  ctx.beginPath(); ctx.moveTo(sx + 150 * S, sy - sh); ctx.lineTo(sx + 240 * S, sy - sh); ctx.lineTo(sx + 230 * S, sy - sh * 0.15); ctx.quadraticCurveTo(sx + 190 * S, sy - sh * 0.05, sx + 160 * S, sy - sh * 0.18); ctx.fill();
  ctx.strokeStyle = rgba('#000', 0.12); ctx.lineWidth = 2 * S;
  for (let k = 0; k < 8; k++) { ctx.beginPath(); ctx.moveTo(sx + (156 + k * 10) * S, sy - sh); ctx.lineTo(sx + (162 + k * 8.5) * S, sy - sh * 0.15); ctx.stroke(); }
  // cushion
  ctx.fillStyle = g.boss ? '#5a1a1a' : '#d8a848';
  rr(ctx, sx + 260 * S, sy - sh * 1.05, 80 * S, 70 * S, 20 * S); ctx.fill();
  ctx.fillStyle = rgba('#000', 0.15); ctx.beginPath(); ctx.arc(sx + 300 * S, sy - sh * 0.85, 4 * S, 0, TAU); ctx.fill();
  // legs
  ctx.fillStyle = '#5a3a20'; ctx.fillRect(sx + 4 * S, sy - 4 * S, 10 * S, 14 * S);
  // monstera in a pot (bottom-left)
  const mx2 = 70 * S, my2 = h * 0.99;
  const r = makeRng(17);
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i / 8 - 0.5) * 2.6;
    const len = (90 + r() * 60) * S;
    const ex = mx2 + Math.cos(a) * len, ey = my2 - 50 * S + Math.sin(a) * len;
    ctx.strokeStyle = g.boss ? '#1a2a14' : '#3a6a2a'; ctx.lineWidth = 3 * S;
    ctx.beginPath(); ctx.moveTo(mx2, my2 - 40 * S); ctx.quadraticCurveTo(mx2 + Math.cos(a) * len * 0.5, my2 - 40 * S + Math.sin(a) * len * 0.8, ex, ey); ctx.stroke();
    // split leaf
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(a + Math.PI / 2 + (r() - 0.5) * 0.4);
    const L = (44 + r() * 20) * S;
    ctx.fillStyle = lin(ctx, -L, 0, L, 0, g.boss ? ['#0e1a0c', '#1c2e16', '#0e1a0c'] : ['#1e4a1c', '#3a7a2e', '#2a5a22']);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-L * 1.1, -L * 0.2, -L * 0.9, -L * 1.6, 0, -L * 1.5); ctx.bezierCurveTo(L * 0.9, -L * 1.6, L * 1.1, -L * 0.2, 0, 0); ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = '#000'; ctx.lineWidth = 1.6 * S;
    for (let k = 1; k < 5; k++) { for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * L * 1.0, -L * (k * 0.3 + 0.1)); ctx.quadraticCurveTo(sd * L * 0.6, -L * k * 0.3, sd * L * 0.42, -L * (k * 0.28 - 0.04)); ctx.stroke(); } }
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = rgba('#a8d080', 0.5); ctx.lineWidth = 1.2 * S; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -L * 1.45); ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = lin(ctx, mx2 - 40 * S, 0, mx2 + 40 * S, 0, ['#a8a094', '#e8e2d8', '#9a9286']);
  ctx.beginPath(); ctx.moveTo(mx2 - 40 * S, my2 - 46 * S); ctx.lineTo(mx2 + 40 * S, my2 - 46 * S); ctx.lineTo(mx2 + 32 * S, my2 + 20 * S); ctx.lineTo(mx2 - 32 * S, my2 + 20 * S); ctx.fill();
  void frond;
}

function drawCat(ctx, x, y, S, t, boss) {
  const breathe = 1 + Math.sin(t * 1.6) * 0.03;
  const fur = boss ? '#1a1418' : '#e08a3a', furD = boss ? '#0a0608' : '#a85a20', furL = boss ? '#2a2228' : '#f8c088';
  ctx.save(); ctx.translate(x, y);
  shadowBlob(ctx, 0, 6 * S, 50 * S, 8 * S, 0.35);
  // tail wrapped around, tip twitches
  const tw = Math.sin(t * 2.3) > 0.7 ? Math.sin(t * 20) * 0.25 : 0;
  ctx.strokeStyle = furD; ctx.lineWidth = 10 * S; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(34 * S, -4 * S); ctx.quadraticCurveTo(40 * S, 10 * S, 0, 8 * S); ctx.quadraticCurveTo(-26 * S, 8 * S, -34 * S + Math.sin(tw) * 8 * S, -2 * S + tw * 10 * S); ctx.stroke();
  // body (curled loaf)
  ctx.save(); ctx.scale(1, breathe);
  ctx.fillStyle = rad(ctx, -6 * S, -24 * S, 2 * S, 0, -10 * S, 46 * S, [furL, fur, furD]);
  ctx.beginPath(); ctx.ellipse(4 * S, -14 * S, 40 * S, 24 * S, 0, 0, TAU); ctx.fill();
  // tabby stripes
  ctx.strokeStyle = rgba(furD, 0.7); ctx.lineWidth = 3 * S;
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(10 * S + i * 6 * S, -14 * S, 20 * S, -2.2, -1.4); ctx.stroke(); }
  ctx.restore();
  // head tucked on the left
  const hx = -26 * S, hy = -16 * S;
  ctx.fillStyle = rad(ctx, hx - 4 * S, hy - 6 * S, 1, hx, hy, 18 * S, [furL, fur, furD]);
  ctx.beginPath(); ctx.ellipse(hx, hy, 16 * S, 14 * S, -0.2, 0, TAU); ctx.fill();
  // ears
  ctx.fillStyle = fur;
  for (const [ex, a] of [[-10, -0.5], [6, 0.3]]) {
    ctx.save(); ctx.translate(hx + ex * S, hy - 10 * S); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(-6 * S, 2 * S); ctx.lineTo(0, -11 * S); ctx.lineTo(6 * S, 2 * S); ctx.fill();
    ctx.fillStyle = boss ? '#3a1a1a' : '#f4a0a0'; ctx.beginPath(); ctx.moveTo(-3 * S, 1 * S); ctx.lineTo(0, -7 * S); ctx.lineTo(3 * S, 1 * S); ctx.fill();
    ctx.fillStyle = fur; ctx.restore();
  }
  // face: closed eyes (or glowing in boss mode)
  if (boss) {
    for (const ex of [-8, 2]) { glow(ctx, hx + ex * S, hy, 9 * S, '#ff2a2a', 0.9); ctx.fillStyle = '#ffe0a0'; ctx.beginPath(); ctx.ellipse(hx + ex * S, hy, 3 * S, 2 * S, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#000'; ctx.fillRect(hx + ex * S - 0.6 * S, hy - 2 * S, 1.2 * S, 4 * S); }
  } else {
    ctx.strokeStyle = '#3a1a08'; ctx.lineWidth = 1.4 * S;
    for (const ex of [-8, 2]) { ctx.beginPath(); ctx.arc(hx + ex * S, hy - 1 * S, 3 * S, 0.3, Math.PI - 0.3); ctx.stroke(); }
  }
  ctx.fillStyle = '#c86a6a'; ctx.beginPath(); ctx.moveTo(hx - 4 * S, hy + 4 * S); ctx.lineTo(hx, hy + 4 * S); ctx.lineTo(hx - 2 * S, hy + 6 * S); ctx.fill();
  // front paw
  ctx.fillStyle = furL; ctx.beginPath(); ctx.ellipse(hx + 8 * S, hy + 12 * S, 9 * S, 5 * S, 0, 0, TAU); ctx.fill();
  ctx.restore();
  // Zzz
  if (!boss) {
    const z = (t * 0.4) % 1;
    ctx.fillStyle = rgba('#ffffff', Math.sin(z * Math.PI) * 0.7);
    ctx.font = `bold ${Math.round((10 + z * 8) * S)}px Georgia`;
    ctx.fillText('z', x - 40 * S + z * 10 * S, y - 40 * S - z * 30 * S);
  }
}

function animNear(ctx, g, t, st) {
  if (st.cat) drawCat(ctx, st.cat.x, st.cat.y, g.S * 1.1, t, g.boss);
}

function front(ctx, g, t, st) {
  const { w, h, S } = g;
  for (const m of st.motes) {
    const x = m.x * w + Math.sin(t * 0.3 + m.ph) * 25 * S;
    const y = (((m.y - t * 0.006 * m.v) % 1) + 1) % 1 * h * 0.6;
    glow(ctx, x, y, 3 * S * m.s, g.boss ? '#ff6a4a' : '#ffe8b8', 0.28 * (0.5 + 0.5 * Math.sin(t * 1.7 + m.ph)));
  }
}

export default {
  id: 'livingroom',
  base: '#2a2018',
  palette: { felt: '#3a5a6a', rail: '#c49a6a', accent: '#d8a848', light: '#ffe6c0', text: '#fff8ee' },
  bossPalette: { felt: '#3a1a2a', rail: '#3a2018', accent: '#ff4a4a', light: '#ff8a6a', text: '#ffe4e0' },
  vignette: 0.45,
  vignetteCol: '#1a0e04',
  bossFx: { fogCol: '#2a1020', emberCol: '#ff5a3a', indoor: true },
  init(rng) {
    return {
      rain: Array.from({ length: 50 }, () => ({ x: rng(), y: rng(), v: 0.8 + rng() * 0.6 })),
      motes: Array.from({ length: 22 }, () => { const x = rng(); return { x: x < 0.5 ? x * 0.5 : 0.7 + (x - 0.5) * 0.6, y: rng(), v: 0.5 + rng(), s: 0.5 + rng(), ph: rng() * TAU }; }),
    };
  },
  layers: [
    { depth: 0.1, build: buildRoom, anim: animRoom, bossTint: 0.45 },
    { depth: 0.35, anim: animMid },
    { depth: 0.75, build: buildNear, anim: animNear, bossTint: 0.2 },
  ],
  front,
};
void drawSmoke;
