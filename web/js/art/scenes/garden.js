// The Garden – a Swedish summer garden: red cottage with white trim, apple
// trees, flag pole, lupins and poppies, butterflies, drifting clouds.

import {
  TAU, lin, rad, rr, ellipse, rgba, mix, shade, texture, glow, glowEllipse, lightCone, makeCanvas, makeRng,
  foliage, spruce, ridge, grassTufts, cloudSprite, noise1, shadowBlob, bolt, flashLevel, drawSmoke,
} from './kit.js';

const DAY = {
  skyTop: '#5f9de0', skyMid: '#9cc8ef', skyLow: '#e4f1f6', far: '#7c9eaa', farDark: '#58808a',
  grass: '#5d9a3a', grassLite: '#9cc95a', grassDark: '#2f5e22', red: '#9b2a1d', redDark: '#5e140c',
  roof: '#3a3634', leaf: ['#1f4a1c', '#3d7a2c', '#7db446', '#c6e07a'], sun: '#fff2c0',
};
const STORM = {
  skyTop: '#140c22', skyMid: '#3a2a4a', skyLow: '#6a4a5a', far: '#2c2a3a', farDark: '#1c1a28',
  grass: '#2a4228', grassLite: '#3e5a32', grassDark: '#121e12', red: '#5a1414', redDark: '#2a0808',
  roof: '#18161a', leaf: ['#0c1a0e', '#1c3018', '#34502a', '#4a6438'], sun: '#ff8060',
};
const P = (g) => (g.boss ? STORM : DAY);

// ------------------------------------------------------------------ sky

function buildSky(ctx, g) {
  const { w, h, mx, my, S, rng } = g;
  const c = P(g);
  ctx.fillStyle = lin(ctx, 0, -my, 0, h * 0.55, [c.skyTop, c.skyMid, c.skyLow]);
  ctx.fillRect(-mx, -my, w + 2 * mx, h + 2 * my);
  if (!g.boss) {
    glow(ctx, w * 0.82, h * 0.05, 520 * S, '#fff6d8', 0.55, 'source-over');
    glow(ctx, w * 0.82, h * 0.05, 120 * S, '#ffffff', 0.9, 'source-over');
  } else {
    // heavy storm clouds baked into the sky
    for (let i = 0; i < 26; i++) {
      drawSmoke(ctx, rng() * w, rng() * h * 0.3, (160 + rng() * 220) * S, 0.5, i + 1, i % 3 ? '#1a1224' : '#4a3a58');
    }
  }
  // high thin cirrus
  ctx.save();
  ctx.globalAlpha = g.boss ? 0.15 : 0.35;
  for (let i = 0; i < 8; i++) {
    const y = h * (0.04 + rng() * 0.18), x = rng() * w;
    ctx.fillStyle = lin(ctx, x - 200 * S, 0, x + 200 * S, 0, [rgba('#fff', 0), rgba('#fff', 0.8), rgba('#fff', 0)]);
    ellipse(ctx, x, y, 260 * S * (0.5 + rng()), 4 * S, -0.03); ctx.fill();
  }
  ctx.restore();
}

function animSky(ctx, g, t, st) {
  const { w, h, S } = g;
  const c = P(g);
  for (const cl of st.clouds) {
    const s = cl.s * S;
    const spr = cloudSprite(cl.seed, s, g.boss ? { top: '#5a4a66', bottom: '#1c1428', n: 11 } : { top: '#ffffff', bottom: '#b8c8dc', n: 10 });
    const span = w + spr.width * 2;
    const x = ((cl.x * span + t * cl.v * S * 6) % span) - spr.width;
    ctx.globalAlpha = g.boss ? 0.9 : 0.95;
    ctx.drawImage(spr, x, cl.y * h - spr.height * 0.6);
    ctx.globalAlpha = 1;
  }
  if (g.boss) {
    const f = flashLevel(st.boss);
    if (f > 0.02) {
      glow(ctx, st.boss.boltX * w, h * 0.12, 500 * S, '#b090ff', f * 0.6);
      bolt(ctx, st.boss.boltX * w, -g.my, h * 0.42, makeRng(st.boss.boltSeed), 3 * S, '#efe6ff', f);
    }
  }
  // swallows
  for (const b of st.birds) {
    const span = w * 1.4;
    const x = ((b.x * span + t * b.v * S * 40) % span) - w * 0.2;
    const y = h * b.y + Math.sin(t * 0.8 + b.ph) * 30 * S;
    const flap = Math.sin(t * 10 + b.ph);
    ctx.strokeStyle = g.boss ? '#0a0610' : '#2a2a34';
    ctx.lineWidth = 2 * S; ctx.lineCap = 'round';
    const s = 9 * S * b.s;
    ctx.beginPath();
    ctx.moveTo(x - s, y - flap * s * 0.6);
    ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.2, x, y);
    ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.2, x + s, y - flap * s * 0.6);
    ctx.stroke();
  }
  void c;
}

// ------------------------------------------------------------------ far

function buildFar(ctx, g) {
  const { w, h, mx, S, rng } = g;
  const c = P(g);
  const X0 = -mx, X1 = w + mx;
  const hz = h * 0.4;
  // distant hills
  ridge(ctx, X0, X1, hz - 40 * S, 50 * S, { seed: 3, freq: 0.0025 / S, fill: mix(c.far, c.skyLow, 0.5), bottom: h });
  // lake strip
  ctx.fillStyle = lin(ctx, 0, hz - 10 * S, 0, hz + 30 * S, g.boss ? ['#3a3048', '#1a1426'] : ['#c8e2f0', '#6aa0c0']);
  ctx.fillRect(X0, hz - 12 * S, X1 - X0, 50 * S);
  g.st.lake = { y: hz - 6 * S, h: 30 * S };
  // far forest line of spruces with aerial haze
  const fr = makeRng(31);
  for (let x = X0; x < X1; x += 9 * S) {
    const th = (40 + fr() * 50) * S;
    spruce(ctx, x + fr() * 8 * S, hz + 2 * S + fr() * 6 * S, th, { dark: c.farDark, mid: c.far, lite: mix(c.far, '#ffffff', 0.15), rng: fr, trunk: c.farDark, w: 0.3 });
  }
  // a little red barn far away with a white trim
  const bx = w * 0.2, by = hz + 6 * S;
  ctx.fillStyle = mix(c.red, c.far, 0.35);
  ctx.fillRect(bx, by - 18 * S, 34 * S, 18 * S);
  ctx.fillStyle = mix(c.roof, c.far, 0.4);
  ctx.beginPath(); ctx.moveTo(bx - 3 * S, by - 18 * S); ctx.lineTo(bx + 17 * S, by - 30 * S); ctx.lineTo(bx + 37 * S, by - 18 * S); ctx.fill();
  ctx.fillStyle = mix('#ffffff', c.far, 0.3); ctx.fillRect(bx + 13 * S, by - 12 * S, 8 * S, 12 * S);
  // meadow
  ctx.fillStyle = lin(ctx, 0, hz + 10 * S, 0, h, [mix(c.grassLite, c.far, 0.3), c.grass, c.grassDark]);
  ctx.beginPath(); ctx.moveTo(X0, hz + 20 * S);
  for (let x = X0; x <= X1; x += 20 * S) ctx.lineTo(x, hz + 14 * S + noise1(x / (300 * S), 5) * 8 * S);
  ctx.lineTo(X1, h + 100 * S); ctx.lineTo(X0, h + 100 * S); ctx.fill();
  texture(ctx, X0, hz, X1 - X0, h, { alpha: 0.35, scale: 1.2, seed: 13, op: 'soft-light' });
  // mown stripes (perspective bands)
  ctx.save();
  for (let i = 0, y = hz + 20 * S, bh = 6 * S; y < h + g.my; i++, y += bh, bh *= 1.28) {
    ctx.fillStyle = rgba(i % 2 ? '#ffffff' : '#000000', 0.035);
    ctx.fillRect(X0, y, X1 - X0, bh);
  }
  ctx.restore();
  void rng;
}

function animFar(ctx, g, t, st) {
  if (g.boss || !st.lake) return;
  const { w, S } = g;
  // glitter on the lake
  for (let i = 0; i < 40; i++) {
    const x = ((i * 97.3) % 1) * w + noise1(i, 1) * w * 0.5 + w * 0.3;
    const a = Math.max(0, Math.sin(t * 2 + i * 1.7)) ** 6;
    if (a < 0.05) continue;
    glow(ctx, (x % (w * 1.1)), st.lake.y + ((i * 13) % 10) / 10 * st.lake.h, 5 * S, '#ffffff', a * 0.8);
  }
}

// ------------------------------------------------------------------ cottage (mid)

function cottage(ctx, g, x, base, W, H) {
  const { S, rng } = g;
  const c = P(g);
  const wallTop = base - H * 0.55;
  const roofTop = base - H;
  // shadow on the lawn
  shadowBlob(ctx, x + W / 2 + 20 * S, base + 4 * S, W * 0.65, 18 * S, 0.35);
  // wall: board-and-batten falu red
  ctx.fillStyle = lin(ctx, x, 0, x + W, 0, [shade(c.red, 0.08), c.red, shade(c.red, -0.2)]);
  ctx.fillRect(x, wallTop, W, base - wallTop);
  for (let bx = x + 6 * S; bx < x + W; bx += 11 * S) {
    ctx.fillStyle = rgba('#000', 0.18); ctx.fillRect(bx + 2.5 * S, wallTop, 1.2 * S, base - wallTop);
    ctx.fillStyle = rgba('#fff', 0.07); ctx.fillRect(bx, wallTop, 2.5 * S, base - wallTop);
  }
  texture(ctx, x, wallTop, W, base - wallTop, { alpha: 0.3, scale: 0.6, seed: 17 });
  // shadow under the eaves
  ctx.fillStyle = lin(ctx, 0, wallTop, 0, wallTop + 26 * S, [rgba('#000', 0.45), rgba('#000', 0)]);
  ctx.fillRect(x, wallTop, W, 26 * S);
  // white corner boards & foundation
  ctx.fillStyle = '#f4f1ea';
  ctx.fillRect(x - 3 * S, wallTop, 9 * S, base - wallTop);
  ctx.fillRect(x + W - 6 * S, wallTop, 9 * S, base - wallTop);
  ctx.fillStyle = lin(ctx, 0, base - 12 * S, 0, base, ['#8a8a86', '#5a5a58']);
  ctx.fillRect(x - 4 * S, base - 12 * S, W + 8 * S, 12 * S);
  // roof (tiles)
  const ov = 22 * S;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - ov, wallTop + 4 * S); ctx.lineTo(x + W * 0.12, roofTop); ctx.lineTo(x + W * 0.88, roofTop); ctx.lineTo(x + W + ov, wallTop + 4 * S); ctx.closePath();
  ctx.fillStyle = lin(ctx, 0, roofTop, 0, wallTop, [shade(c.roof, 0.15), c.roof, shade(c.roof, -0.3)]);
  ctx.fill();
  ctx.clip();
  const rowH = 9 * S;
  for (let y = roofTop; y < wallTop + 6 * S; y += rowH) {
    const off = ((y - roofTop) / rowH) % 2 ? 6 * S : 0;
    for (let tx = x - ov + off; tx < x + W + ov; tx += 12 * S) {
      ctx.fillStyle = rgba('#000', 0.35);
      ctx.beginPath(); ctx.arc(tx + 6 * S, y + rowH, 6 * S, 0, Math.PI); ctx.fill();
      ctx.fillStyle = rgba('#fff', 0.06);
      ctx.beginPath(); ctx.arc(tx + 6 * S, y + rowH * 0.5, 5 * S, Math.PI, 0); ctx.fill();
    }
  }
  if (!g.boss) {
    ctx.fillStyle = lin(ctx, x, roofTop, x + W, wallTop, [rgba('#fff', 0.16), rgba('#fff', 0)]);
    ctx.fillRect(x - ov, roofTop, W + 2 * ov, wallTop - roofTop);
  }
  // moss patches
  for (let i = 0; i < 14; i++) { ctx.fillStyle = rgba('#5a7a2a', 0.25); ellipse(ctx, x + rng() * W, roofTop + rng() * (wallTop - roofTop), 10 * S, 3 * S); ctx.fill(); }
  ctx.restore();
  // white fascia boards
  ctx.strokeStyle = '#f4f1ea'; ctx.lineWidth = 5 * S; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(x - ov, wallTop + 4 * S); ctx.lineTo(x + W * 0.12, roofTop); ctx.lineTo(x + W * 0.88, roofTop); ctx.lineTo(x + W + ov, wallTop + 4 * S); ctx.stroke();
  // chimney
  const chx = x + W * 0.66;
  ctx.fillStyle = lin(ctx, chx, 0, chx + 24 * S, 0, ['#d8d4cc', '#a8a49c']);
  ctx.fillRect(chx, roofTop - 34 * S, 24 * S, 40 * S);
  ctx.fillStyle = '#3a3634'; ctx.fillRect(chx - 3 * S, roofTop - 38 * S, 30 * S, 6 * S);
  g.st.chimney = [chx + 12 * S, roofTop - 40 * S];
  // dormer window in roof
  // windows
  const win = (wx, wy, ww, wh) => {
    ctx.fillStyle = '#f4f1ea';
    ctx.fillRect(wx - 5 * S, wy - 5 * S, ww + 10 * S, wh + 10 * S);
    ctx.fillRect(wx - 9 * S, wy + wh + 3 * S, ww + 18 * S, 5 * S); // sill
    ctx.fillStyle = g.boss ? lin(ctx, wx, wy, wx + ww, wy + wh, ['#ffb060', '#c05a20']) : lin(ctx, wx, wy, wx + ww, wy + wh, ['#cfe4f4', '#4e6e8e', '#2a3e56', '#8ab0d0']);
    ctx.fillRect(wx, wy, ww, wh);
    // lace curtains
    ctx.fillStyle = rgba('#ffffff', 0.55);
    ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + ww * 0.32, wy); ctx.quadraticCurveTo(wx + ww * 0.12, wy + wh * 0.5, wx + ww * 0.2, wy + wh); ctx.lineTo(wx, wy + wh); ctx.fill();
    ctx.beginPath(); ctx.moveTo(wx + ww, wy); ctx.lineTo(wx + ww * 0.68, wy); ctx.quadraticCurveTo(wx + ww * 0.88, wy + wh * 0.5, wx + ww * 0.8, wy + wh); ctx.lineTo(wx + ww, wy + wh); ctx.fill();
    ctx.strokeStyle = '#f4f1ea'; ctx.lineWidth = 3 * S;
    ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh);
    ctx.moveTo(wx, wy + wh / 3); ctx.lineTo(wx + ww, wy + wh / 3); ctx.moveTo(wx, wy + wh * 2 / 3); ctx.lineTo(wx + ww, wy + wh * 2 / 3); ctx.stroke();
    // geraniums on the sill
    for (let i = 0; i < 2; i++) {
      const px = wx + ww * (0.25 + i * 0.5);
      ctx.fillStyle = '#b05a2a'; ctx.fillRect(px - 5 * S, wy + wh - 6 * S, 10 * S, 9 * S);
      foliage(ctx, px, wy + wh - 10 * S, 10 * S, 7 * S, { colors: ['#1c4a1a', '#2f6a28', '#4a8a3a'], rng, n: 30, leaf: 1.6 });
      for (let k = 0; k < 5; k++) { ctx.fillStyle = rng() < 0.5 ? '#e8283a' : '#ff5a6a'; ctx.beginPath(); ctx.arc(px + (rng() - 0.5) * 14 * S, wy + wh - 14 * S - rng() * 6 * S, 2.6 * S, 0, TAU); ctx.fill(); }
    }
    // reflection sheen
    ctx.fillStyle = lin(ctx, wx, wy, wx + ww, wy + wh, [rgba('#fff', 0.35), rgba('#fff', 0), rgba('#fff', 0.1)]);
    ctx.fillRect(wx, wy, ww, wh);
  };
  const wh = (base - wallTop) * 0.42, ww = wh * 0.78;
  const wy = wallTop + (base - wallTop) * 0.22;
  win(x + W * 0.12, wy, ww, wh);
  win(x + W * 0.72, wy, ww, wh);
  // door with little porch
  const dx = x + W * 0.42, dw = W * 0.14, dy = wallTop + (base - wallTop) * 0.18;
  ctx.fillStyle = '#f4f1ea'; ctx.fillRect(dx - 5 * S, dy - 5 * S, dw + 10 * S, base - dy);
  ctx.fillStyle = g.boss ? '#24301c' : '#3a5a3a'; ctx.fillRect(dx, dy, dw, base - dy - 12 * S);
  ctx.strokeStyle = rgba('#000', 0.3); ctx.lineWidth = 1.5 * S;
  ctx.strokeRect(dx + dw * 0.15, dy + 8 * S, dw * 0.7, (base - dy) * 0.3); ctx.strokeRect(dx + dw * 0.15, dy + (base - dy) * 0.45, dw * 0.7, (base - dy) * 0.3);
  ctx.fillStyle = '#c8a040'; ctx.beginPath(); ctx.arc(dx + dw * 0.82, dy + (base - dy) * 0.5, 2.5 * S, 0, TAU); ctx.fill();
  // porch roof
  ctx.fillStyle = '#f4f1ea';
  ctx.beginPath(); ctx.moveTo(dx - 18 * S, dy - 6 * S); ctx.lineTo(dx + dw / 2, dy - 30 * S); ctx.lineTo(dx + dw + 18 * S, dy - 6 * S); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c.roof; ctx.beginPath(); ctx.moveTo(dx - 12 * S, dy - 8 * S); ctx.lineTo(dx + dw / 2, dy - 25 * S); ctx.lineTo(dx + dw + 12 * S, dy - 8 * S); ctx.closePath(); ctx.fill();
  g.st.windows = [[x + W * 0.12 + ww / 2, wy + wh / 2], [x + W * 0.72 + ww / 2, wy + wh / 2]];
}

function picketFence(ctx, g, x0, x1, y, hgt) {
  const { S } = g;
  const sp = 13 * S;
  ctx.fillStyle = rgba('#000', 0.18);
  ctx.fillRect(x0, y + 2 * S, x1 - x0, 5 * S);
  for (const ry of [y - hgt * 0.75, y - hgt * 0.3]) {
    ctx.fillStyle = lin(ctx, 0, ry, 0, ry + 5 * S, ['#ffffff', '#c8c4bc']);
    ctx.fillRect(x0, ry, x1 - x0, 5 * S);
  }
  for (let x = x0; x < x1; x += sp) {
    ctx.fillStyle = lin(ctx, x, 0, x + 8 * S, 0, ['#ffffff', '#e8e4dc', '#b0aca4']);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - hgt); ctx.lineTo(x + 4 * S, y - hgt - 6 * S); ctx.lineTo(x + 8 * S, y - hgt); ctx.lineTo(x + 8 * S, y); ctx.fill();
  }
}

function lilac(ctx, g, x, y, r) {
  const { rng } = g;
  foliage(ctx, x, y, r, r * 0.8, { colors: P(g).leaf, rng, n: 260, leaf: 0.9 });
  for (let i = 0; i < 16; i++) {
    const a = rng() * TAU, d = Math.sqrt(rng()) * 0.85;
    const px = x + Math.cos(a) * r * d, py = y + Math.sin(a) * r * 0.75 * d;
    for (let k = 0; k < 18; k++) {
      ctx.fillStyle = mix(g.boss ? '#4a2a5a' : '#9a6ac8', g.boss ? '#6a4a7a' : '#e0c8f4', rng());
      ctx.beginPath(); ctx.arc(px + (rng() - 0.5) * r * 0.12, py - k * r * 0.012 + rng() * r * 0.05, r * 0.025, 0, TAU); ctx.fill();
    }
  }
}

function buildMid(ctx, g) {
  const { w, h, S, rng } = g;
  const c = P(g);
  const base = h * 0.5;
  const W = Math.max(380 * S, w * 0.3), H = 250 * S;
  const cx = w * 0.58;
  // birches behind the cottage
  for (const bx of [cx - 30 * S, cx + W + 40 * S]) birchTree(ctx, g, bx, base, 260 * S);
  lilac(ctx, g, cx - 30 * S, base - 40 * S, 70 * S);
  cottage(ctx, g, cx, base, W, H);
  lilac(ctx, g, cx + W + 10 * S, base - 30 * S, 55 * S);
  picketFence(ctx, g, -g.mx, w + g.mx, base + 30 * S, 34 * S);
  // flag pole base (flag is animated)
  const fx = w * 0.42;
  g.st.flag = { x: fx, top: base - 250 * S, base: base + 26 * S };
  ctx.fillStyle = lin(ctx, fx - 3 * S, 0, fx + 3 * S, 0, ['#ffffff', '#c8c8c8']);
  ctx.fillRect(fx - 2.5 * S, g.st.flag.top, 5 * S, g.st.flag.base - g.st.flag.top);
  ctx.fillStyle = '#d8b040'; ctx.beginPath(); ctx.arc(fx, g.st.flag.top - 4 * S, 5 * S, 0, TAU); ctx.fill();
  grassTufts(ctx, -g.mx, w + g.mx, base + 32 * S, 14 * S, { rng, colors: [c.grassDark, c.grass, c.grassLite] });
}

function birchTree(ctx, g, x, y, h) {
  const { S, rng } = g;
  const c = P(g);
  ctx.save();
  const tw = 8 * S;
  ctx.fillStyle = lin(ctx, x - tw, 0, x + tw, 0, ['#d8d4cc', '#fbfaf6', '#b8b4ac']);
  ctx.beginPath(); ctx.moveTo(x - tw, y); ctx.lineTo(x - tw * 0.4, y - h); ctx.lineTo(x + tw * 0.4, y - h); ctx.lineTo(x + tw, y); ctx.fill();
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = '#2a2622';
    const yy = y - rng() * h * 0.9;
    ctx.fillRect(x - tw * 0.8 + rng() * tw * 0.6, yy, tw * (0.4 + rng() * 0.7), 1.5 * S + rng() * 2 * S);
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const yy = y - h * (0.4 + i * 0.08), dir = i % 2 ? 1 : -1;
    ctx.strokeStyle = '#5a524a'; ctx.lineWidth = 1.6 * S;
    ctx.beginPath(); ctx.moveTo(x, yy); ctx.quadraticCurveTo(x + dir * h * 0.08, yy - h * 0.06, x + dir * h * 0.16, yy - h * 0.02); ctx.stroke();
  }
  const lc = [shade(c.leaf[1], -0.1), c.leaf[1], c.leaf[2], c.leaf[3]];
  for (let i = 0; i < 9; i++) {
    const fx = x + (rng() - 0.5) * h * 0.4, fy = y - h * (0.5 + rng() * 0.48);
    foliage(ctx, fx, fy, h * 0.09, h * 0.07, { colors: lc, rng, n: 70, leaf: 0.45, alpha: 0.9 });
    // hanging leaf strands
    for (let k = 0; k < 5; k++) {
      const sx = fx + (rng() - 0.5) * h * 0.14;
      for (let m = 0; m < 8; m++) {
        ctx.fillStyle = mix(c.leaf[1], c.leaf[3], rng());
        ellipse(ctx, sx + Math.sin(m) * 2 * S, fy + h * 0.04 + m * 4 * S, 2.6 * S, 1.6 * S, rng()); ctx.fill();
      }
    }
  }
  ctx.restore();
}

function animMid(ctx, g, t, st) {
  const { S } = g;
  // Swedish flag
  const f = st.flag;
  if (f) {
    const fw = 90 * S, fh = 56 * S;
    const speed = g.boss ? 9 : 4, amp = g.boss ? 9 : 5;
    const seg = 18;
    const top = [], bot = [];
    for (let i = 0; i <= seg; i++) {
      const u = i / seg;
      const wv = Math.sin(u * 7 - t * speed) * amp * S * u + Math.sin(u * 3 - t * speed * 0.6) * amp * 0.6 * S * u;
      top.push([f.x + u * fw, f.top + wv + u * 6 * S]);
      bot.push([f.x + u * fw, f.top + fh + wv + u * 10 * S]);
    }
    const fill = (fy0, fy1, fx0, fx1, col) => {
      ctx.beginPath();
      for (let i = 0; i <= seg; i++) { const u = i / seg; if (u < fx0 || u > fx1) continue; const [x, y0] = top[i]; const y1 = bot[i][1]; const yy = y0 + (y1 - y0) * fy0; ctx.lineTo(x, yy); }
      for (let i = seg; i >= 0; i--) { const u = i / seg; if (u < fx0 || u > fx1) continue; const [x, y0] = top[i]; const y1 = bot[i][1]; ctx.lineTo(x, y0 + (y1 - y0) * fy1); }
      ctx.closePath(); ctx.fillStyle = col; ctx.fill();
    };
    fill(0, 1, 0, 1, g.boss ? '#1a3050' : '#006aa7');
    fill(0.4, 0.6, 0, 1, g.boss ? '#9a8030' : '#fecc00');
    fill(0, 1, 5 / 16 - 0.001, 7 / 16 + 0.06, g.boss ? '#9a8030' : '#fecc00');
    // shading folds
    for (let i = 0; i < seg; i++) {
      const d = top[i + 1][1] - top[i][1];
      ctx.fillStyle = d > 0 ? rgba('#000', Math.min(0.25, d / S * 0.06)) : rgba('#fff', Math.min(0.2, -d / S * 0.05));
      ctx.beginPath(); ctx.moveTo(top[i][0], top[i][1]); ctx.lineTo(top[i + 1][0], top[i + 1][1]); ctx.lineTo(bot[i + 1][0], bot[i + 1][1]); ctx.lineTo(bot[i][0], bot[i][1]); ctx.fill();
    }
  }
  // chimney smoke
  if (st.chimney) {
    for (let i = 0; i < 5; i++) {
      const life = (t * 0.12 + i / 5) % 1;
      drawSmoke(ctx, st.chimney[0] + life * 60 * S + Math.sin(t + i) * 6 * S, st.chimney[1] - life * 120 * S, (10 + life * 40) * S, (1 - life) * 0.35, i + 2, g.boss ? '#6a5a6a' : '#e8e8e8');
    }
  }
  if (g.boss && st.windows) {
    const fl = 0.7 + 0.3 * noise1(t * 5, 3);
    for (const [x, y] of st.windows) glow(ctx, x, y, 60 * S, '#ff7a30', 0.4 * fl);
  }
}

// ------------------------------------------------------------------ apple trees (sway)

function appleTreeSprite(g, seed, sizeH) {
  const { S } = g;
  const c = P(g);
  const W = Math.round(sizeH * 1.1), H = Math.round(sizeH);
  const cv = makeCanvas(W, H);
  const x = cv.getContext('2d');
  const rng = makeRng(seed);
  const tx = W / 2, ty = H;
  // trunk & limbs
  const bark = g.boss ? '#1a120e' : '#4a3424';
  x.lineCap = 'round';
  const limb = (x0, y0, a, len, wd, depth) => {
    const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len;
    x.strokeStyle = lin(x, x0 - wd, 0, x0 + wd, 0, [shade(bark, -0.3), shade(bark, 0.25), bark]);
    x.lineWidth = wd;
    x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo((x0 + x1) / 2 + (rng() - 0.5) * len * 0.3, (y0 + y1) / 2, x1, y1); x.stroke();
    if (depth > 0) for (let k = 0; k < 2 + (depth > 1 ? 1 : 0); k++) limb(x1, y1, a + (rng() - 0.5) * 1.3, len * 0.68, wd * 0.62, depth - 1);
  };
  limb(tx, ty, -Math.PI / 2 + (rng() - 0.5) * 0.15, H * 0.36, 22 * S * H / (420 * S), 3);
  // canopy clusters
  const blobs = [];
  for (let i = 0; i < 9; i++) blobs.push([tx + (rng() - 0.5) * W * 0.7, H * (0.18 + rng() * 0.35), W * (0.16 + rng() * 0.1)]);
  blobs.sort((a, b) => a[1] - b[1]);
  for (const [bx, by, r] of blobs) foliage(x, bx, by, r, r * 0.82, { colors: c.leaf, rng, n: Math.round(r / S * 2.2), leaf: 0.7 });
  // apples
  for (let i = 0; i < 26; i++) {
    const [bx, by, r] = blobs[Math.floor(rng() * blobs.length)];
    const a = rng() * TAU, d = Math.sqrt(rng()) * 0.8;
    const ax = bx + Math.cos(a) * r * d, ay = by + Math.sin(a) * r * 0.8 * d;
    const ar = 5.5 * S;
    x.fillStyle = rad(x, ax - ar * 0.35, ay - ar * 0.4, 0, ax, ay, ar, g.boss ? ['#a04040', '#5a1010', '#2a0606'] : ['#ffb0a0', '#d8281e', '#7a0c08']);
    x.beginPath(); x.arc(ax, ay, ar, 0, TAU); x.fill();
  }
  return cv;
}

function animTrees(ctx, g, t, st) {
  const { w, h, S } = g;
  const k = Math.max(0.6, Math.min(1, w / (1400 * S)));
  const key = Math.round(S * 1000) + ':' + Math.round(w) + (g.boss ? 'b' : '');
  if (!st.trees || st.trees.key !== key) {
    st.trees = { key, list: [
      { spr: appleTreeSprite(g, 11, 520 * S * k), x: w * 0.1 - (1 - k) * 120 * S, y: h * 0.62, ph: 0 },
      { spr: appleTreeSprite(g, 23, 470 * S * k), x: w * 0.93 + (1 - k) * 120 * S, y: h * 0.6, ph: 2 },
    ] };
  }
  const wind = g.boss ? 0.035 : 0.012;
  for (const tr of st.trees.list) {
    const a = Math.sin(t * 0.9 + tr.ph) * wind + noise1(t * 0.7, tr.ph) * wind;
    shadowBlob(ctx, tr.x, tr.y, 140 * S, 26 * S, 0.3);
    ctx.save();
    ctx.translate(tr.x, tr.y);
    ctx.transform(1, 0, a, 1, 0, 0); // shear = sway, keeps the trunk base fixed
    ctx.drawImage(tr.spr, -tr.spr.width / 2, -tr.spr.height);
    ctx.restore();
  }
}

// ------------------------------------------------------------------ flower beds (near)

function buildNear(ctx, g) {
  const { w, h, S, rng, mx, my } = g;
  const c = P(g);
  const bed = (x0, x1) => {
    const y = h * 0.86;
    ctx.fillStyle = lin(ctx, 0, y - 40 * S, 0, h + my, ['#3a2a1c', '#1e140c']);
    ctx.beginPath(); ctx.moveTo(x0, h + my); ctx.quadraticCurveTo(x0 + (x1 - x0) * 0.2, y - 40 * S, (x0 + x1) / 2, y - 30 * S); ctx.quadraticCurveTo(x1 - (x1 - x0) * 0.2, y - 40 * S, x1, h + my); ctx.fill();
    // lupins (tall spikes)
    for (let i = 0; i < 9; i++) {
      const lx = x0 + (x1 - x0) * (0.1 + rng() * 0.8), ly = y - 10 * S + rng() * 40 * S;
      const lh = (110 + rng() * 90) * S;
      const hue = rng.pick(g.boss ? ['#3a2a5a', '#5a2a4a', '#2a2a4a'] : ['#7a4ac8', '#c85aa8', '#f0a0c8', '#5a5ad8', '#ffffff']);
      ctx.strokeStyle = c.grassDark; ctx.lineWidth = 3 * S;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + (rng() - 0.5) * 10 * S, ly - lh); ctx.stroke();
      foliage(ctx, lx, ly - 10 * S, 26 * S, 14 * S, { colors: c.leaf, rng, n: 22, leaf: 1.2 });
      for (let k = 0; k < 24; k++) {
        const u = k / 24;
        const fx = lx + (rng() - 0.5) * 10 * S * (1 - u), fy = ly - lh * (0.35 + u * 0.65);
        ctx.fillStyle = mix(shade(hue, -0.3), shade(hue, 0.3), rng() * (1 - u * 0.5));
        ellipse(ctx, fx, fy, 5 * S * (1 - u * 0.6), 3.5 * S * (1 - u * 0.6)); ctx.fill();
      }
    }
    // poppies & daisies
    for (let i = 0; i < 26; i++) {
      const fx = x0 + rng() * (x1 - x0), fy = y + rng() * 70 * S;
      const st = (30 + rng() * 50) * S;
      ctx.strokeStyle = c.grass; ctx.lineWidth = 1.5 * S;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.quadraticCurveTo(fx + 5 * S, fy - st * 0.5, fx, fy - st); ctx.stroke();
      if (rng() < 0.5) {
        ctx.fillStyle = g.boss ? '#6a1010' : '#e8281e';
        for (let p = 0; p < 4; p++) { const a = p * TAU / 4 + rng(); ellipse(ctx, fx + Math.cos(a) * 5 * S, fy - st + Math.sin(a) * 4 * S, 6 * S, 5 * S, a); ctx.fill(); }
        ctx.fillStyle = '#1a1010'; ctx.beginPath(); ctx.arc(fx, fy - st, 2.5 * S, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = g.boss ? '#8a8090' : '#ffffff';
        for (let p = 0; p < 12; p++) { const a = p * TAU / 12; ellipse(ctx, fx + Math.cos(a) * 5 * S, fy - st + Math.sin(a) * 5 * S, 4 * S, 1.6 * S, a); ctx.fill(); }
        ctx.fillStyle = '#f4c020'; ctx.beginPath(); ctx.arc(fx, fy - st, 2.4 * S, 0, TAU); ctx.fill();
      }
    }
  };
  bed(-mx, Math.max(w * 0.2, 260 * S));
  bed(w - Math.max(w * 0.2, 260 * S), w + mx);
}

function animNear(ctx, g, t, st) {
  const { w, h, S } = g;
  const c = P(g);
  // swaying grass blades along the bottom edges
  const wind = g.boss ? 2.2 : 1;
  ctx.lineCap = 'round';
  for (const b of st.blades) {
    const x = b.x * w, y = h + g.my * 0.5;
    const sway = (Math.sin(t * 1.6 * wind + b.x * 9) * 0.5 + noise1(t * 0.8 + b.x * 5, 3) * 0.5) * 18 * S * wind;
    ctx.strokeStyle = b.c ? c.grassLite : c.grass;
    ctx.lineWidth = b.wd * S;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + sway * 0.2, y - b.h * S * 0.6, x + sway + b.lean * S, y - b.h * S); ctx.stroke();
  }
  // butterflies (only around the upper area and edges)
  if (!g.boss) {
    for (const bf of st.butterflies) {
      const x = bf.cx * w + Math.sin(t * 0.37 * bf.sp + bf.ph) * 140 * S + Math.sin(t * 1.3 + bf.ph) * 30 * S;
      const y = bf.cy * h + Math.sin(t * 0.53 * bf.sp + bf.ph * 2) * 60 * S + Math.sin(t * 2.1 + bf.ph) * 12 * S;
      const flap = Math.abs(Math.sin(t * 14 + bf.ph));
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t + bf.ph) * 0.3);
      const s = 9 * S;
      for (const side of [-1, 1]) {
        ctx.save(); ctx.scale(side * (0.25 + flap * 0.75), 1);
        ctx.fillStyle = bf.col;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(s * 0.6, -s * 1.4, s * 1.6, -s * 0.8, s * 1.1, 0); ctx.bezierCurveTo(s * 1.3, s * 0.8, s * 0.4, s * 1.0, 0, s * 0.2); ctx.fill();
        ctx.fillStyle = rgba('#000', 0.4); ctx.beginPath(); ctx.arc(s * 0.95, -s * 0.5, s * 0.18, 0, TAU); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#2a2018'; ctx.fillRect(-s * 0.06, -s * 0.5, s * 0.12, s);
      ctx.restore();
    }
  } else {
    // rain streaks
    ctx.strokeStyle = 'rgba(180,170,220,0.35)'; ctx.lineWidth = 1.2 * S;
    ctx.beginPath();
    for (const r of st.rain) {
      const y = ((r.y + t * r.v) % 1.1) * h - 40 * S;
      const x = r.x * w - y * 0.15;
      ctx.moveTo(x, y); ctx.lineTo(x - 5 * S, y + 28 * S);
    }
    ctx.stroke();
  }
}

function front(ctx, g, t, st) {
  const { w, h, S } = g;
  // dappled leaf shadows hanging into the top corners
  for (const side of [0, 1]) {
    const x = side ? w + 40 * S : -40 * S;
    const sw = Math.sin(t * 0.8 + side) * 0.02;
    ctx.save();
    ctx.translate(x, -60 * S);
    ctx.rotate(sw);
    ctx.globalAlpha = g.boss ? 0.5 : 0.35;
    if (!st.corner || st.corner.S !== S || st.corner.b !== g.boss) {
      const c = makeCanvas(360 * S, 260 * S);
      const cx = c.getContext('2d');
      const r = makeRng(5);
      foliage(cx, 180 * S, 80 * S, 170 * S, 90 * S, { colors: g.boss ? ['#020402', '#0a120a', '#121c10'] : ['#0c2010', '#1a3a18', '#2e5a26', '#4a7a30'], rng: r, n: 260, leaf: 0.6 });
      st.corner = { S, b: g.boss, c };
    }
    ctx.drawImage(st.corner.c, side ? -st.corner.c.width : 0, 0);
    ctx.restore();
  }
  // drifting dandelion seeds / petals
  for (const p of st.seeds) {
    const x = ((p.x + t * p.v * 0.02) % 1.2 - 0.1) * w;
    const y = p.y * h * 0.6 + Math.sin(t * 0.7 + p.ph) * 25 * S;
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = g.boss ? '#a090b0' : '#ffffff'; ctx.lineWidth = 0.8 * S;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + t * 0.5; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 5 * S, y + Math.sin(a) * 5 * S - 2 * S); }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // sun flare
  if (!g.boss) {
    const fl = 0.8 + 0.2 * Math.sin(t * 0.3);
    glow(ctx, w * 0.82, h * 0.05, 200 * S, '#fff0c0', 0.15 * fl);
    glow(ctx, w * 0.62, h * 0.2, 30 * S, '#c0ffd0', 0.06);
    glow(ctx, w * 0.5, h * 0.3, 60 * S, '#ffd0a0', 0.04);
  }
}

export default {
  id: 'garden',
  base: '#5f9de0',
  palette: { felt: '#2e6b34', rail: '#8a5a32', accent: '#e8b830', light: '#fff4d0', text: '#fffaf0' },
  bossPalette: { felt: '#2a2a3e', rail: '#2a1a14', accent: '#b04ae0', light: '#c8a0ff', text: '#f0e6ff' },
  vignette: 0.32,
  vignetteCol: '#0a2010',
  bossFx: { fogCol: '#2a2438', emberCol: '#c070ff' },
  init(rng) {
    return {
      clouds: Array.from({ length: 6 }, (_, i) => ({ x: rng(), y: 0.08 + rng() * 0.2, s: 100 + rng() * 70, v: 0.6 + rng() * 0.8, seed: 100 + i })),
      birds: Array.from({ length: 4 }, () => ({ x: rng(), y: 0.08 + rng() * 0.18, v: 1 + rng(), ph: rng() * TAU, s: 0.7 + rng() * 0.6 })),
      butterflies: [
        { cx: 0.18, cy: 0.42, sp: 1, ph: 0, col: '#f4c020' },
        { cx: 0.85, cy: 0.38, sp: 1.3, ph: 2, col: '#ffffff' },
        { cx: 0.5, cy: 0.12, sp: 0.8, ph: 4, col: '#5aa0f0' },
      ],
      blades: Array.from({ length: 90 }, () => { const x = rng(); return { x: x < 0.5 ? x * 0.45 - 0.05 : 0.83 + (x - 0.5) * 0.45, h: 30 + rng() * 50, wd: 1.5 + rng() * 2, lean: (rng() - 0.5) * 20, c: rng() < 0.5 }; }),
      seeds: Array.from({ length: 10 }, () => ({ x: rng() * 1.2, y: rng(), v: 0.5 + rng(), ph: rng() * TAU })),
      rain: Array.from({ length: 140 }, () => ({ x: rng() * 1.2, y: rng(), v: 0.9 + rng() * 0.5 })),
    };
  },
  layers: [
    { depth: 0.04, build: buildSky, anim: animSky, bossTint: 0 },
    { depth: 0.14, build: buildFar, anim: animFar, bossTint: 0.15 },
    { depth: 0.3, build: buildMid, anim: animMid, bossTint: 0.2 },
    { depth: 0.55, anim: animTrees },
    { depth: 0.85, build: buildNear, anim: animNear, bossTint: 0.2 },
  ],
  front,
};
void rr; void lightCone; void glowEllipse;
