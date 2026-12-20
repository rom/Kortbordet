// The Woods – a Nordic forest clearing at golden hour: layered spruce walls
// in mist, tall Scots pines and birches, mossy boulders, fly agarics,
// a crackling campfire with sparks, god rays, fireflies and an owl.

import {
  TAU, lin, rad, ellipse, rgba, mix, shade, texture, glow, glowEllipse, lightCone, makeCanvas, makeRng,
  foliage, spruce, ridge, grassTufts, fire, drawSmoke, noise1, fbm1, shadowBlob, flashLevel, bolt, stars,
} from './kit.js';

const N = {
  sky: ['#f4c890', '#f8dca8', '#fff0c8'], fog: '#d8c8b0', far: '#6a7a78', mid: '#3a4e42', near: '#1e2e24',
  moss: '#5a7a2a', mossL: '#8aa83a', ground: '#4a3a22', ray: '#ffe0a0', trunk: '#8a4a2a', leaf: ['#1e3418', '#3a5a22', '#6a8a30', '#a8c050'],
};
const B = {
  sky: ['#0a0410', '#2a0a1a', '#4a1020'], fog: '#3a1a3a', far: '#1a1020', mid: '#120a16', near: '#08040a',
  moss: '#1a2214', mossL: '#2a3418', ground: '#140c0a', ray: '#ff4a6a', trunk: '#2a1410', leaf: ['#08100a', '#101a10', '#1a2814', '#24341a'],
};
const P = (g) => (g.boss ? B : N);

function buildSky(ctx, g) {
  const { w, h, S, mx, my } = g;
  const c = P(g);
  ctx.fillStyle = lin(ctx, 0, -my, 0, h * 0.55, c.sky);
  ctx.fillRect(-mx, -my, w + 2 * mx, h + 2 * my);
  if (g.boss) {
    stars(ctx, -mx, -my, w + 2 * mx, h * 0.3, 80, makeRng(6), '#ffd0d0');
    const mx2 = w * 0.7, my2 = h * 0.14;
    glow(ctx, mx2, my2, 200 * S, '#ff2a2a', 0.6, 'source-over');
    ctx.fillStyle = rad(ctx, mx2 - 10 * S, my2 - 10 * S, 2, mx2, my2, 50 * S, ['#ff9a7a', '#c81a1a', '#6a0a0a']);
    ctx.beginPath(); ctx.arc(mx2, my2, 48 * S, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba('#000', 0.18);
    for (const [ox, oy, r] of [[-14, -8, 10], [12, 10, 13], [6, -18, 6]]) { ctx.beginPath(); ctx.arc(mx2 + ox * S, my2 + oy * S, r * S, 0, TAU); ctx.fill(); }
    g.st.moon = [mx2, my2];
  } else {
    glow(ctx, w * 0.72, h * 0.22, 420 * S, '#fff4d0', 0.9, 'source-over');
  }
}

function buildFar(ctx, g) {
  const { w, h, S, mx } = g;
  const c = P(g);
  const rows = [
    { y: 0.4, hmin: 120, hmax: 220, col: mix(c.far, c.fog, 0.55), step: 16, seed: 11 },
    { y: 0.46, hmin: 160, hmax: 280, col: mix(c.far, c.fog, 0.3), step: 20, seed: 12 },
    { y: 0.52, hmin: 200, hmax: 340, col: c.far, step: 26, seed: 13 },
  ];
  for (const r of rows) {
    const rng = makeRng(r.seed);
    for (let x = -mx - 20 * S; x < w + mx + 20 * S; x += r.step * S * (0.6 + rng() * 0.8)) {
      // keep a little gap in the middle so the clearing reads
      const centre = Math.abs(x - w * 0.55) / w;
      const hh = (r.hmin + rng() * (r.hmax - r.hmin)) * S * (centre < 0.2 ? 0.45 + centre * 2.5 : 1);
      spruce(ctx, x, h * r.y + rng() * 10 * S, hh, { dark: shade(r.col, -0.15), mid: r.col, lite: shade(r.col, 0.12), rng, trunk: shade(r.col, -0.2), w: 0.3 });
    }
    // mist band in front of each row
    ctx.fillStyle = lin(ctx, 0, h * r.y - 120 * S, 0, h * r.y + 20 * S, [rgba(c.fog, 0), rgba(c.fog, 0.45)]);
    ctx.fillRect(-mx, h * r.y - 120 * S, w + 2 * mx, 140 * S);
  }
  // meadow floor of the clearing
  ctx.fillStyle = lin(ctx, 0, h * 0.5, 0, h, [mix(c.moss, c.fog, 0.4), c.moss, shade(c.moss, -0.4)]);
  ctx.beginPath(); ctx.moveTo(-mx, h * 0.54);
  for (let x = -mx; x <= w + mx; x += 20 * S) ctx.lineTo(x, h * 0.52 + fbm1(x / (260 * S), 3) * 14 * S);
  ctx.lineTo(w + mx, h * 1.1); ctx.lineTo(-mx, h * 1.1); ctx.fill();
  texture(ctx, -mx, h * 0.55, w + 2 * mx, h * 0.6, { alpha: 0.4, scale: 1.3, seed: 15, op: 'soft-light' });
}

function animFar(ctx, g, t, st) {
  const { w, h, S } = g;
  const c = P(g);
  // drifting mist banks
  for (let i = 0; i < 4; i++) {
    const x = ((i * 0.33 + t * 0.006 * (1 + i * 0.3)) % 1.4 - 0.2) * w;
    drawSmoke(ctx, x, h * (0.47 + (i % 3) * 0.03), 200 * S, g.boss ? 0.35 : 0.25, i + 20, c.fog);
  }
  if (g.boss) {
    // glowing eyes watching from the trees
    for (const e of st.eyes) {
      const blink = ((t * 0.3 + e.ph) % 1) < 0.04 ? 0.1 : 1;
      const on = Math.sin(t * 0.2 + e.ph * 6) > -0.3 ? 1 : 0;
      if (!on) continue;
      const x = e.x * w, y = h * e.y;
      for (const dx of [-5, 5]) { glow(ctx, x + dx * S * e.s, y, 10 * S * e.s, '#ff2020', 0.8 * blink); ctx.fillStyle = rgba('#ffd0a0', blink); ctx.fillRect(x + dx * S * e.s - 1.5 * S, y - 1 * S * blink, 3 * S, 2 * S * blink); }
    }
    const f = flashLevel(st.boss);
    if (f > 0.02) bolt(ctx, st.boss.boltX * w, -g.my, h * 0.35, makeRng(st.boss.boltSeed), 3 * S, '#ffc0d0', f);
  }
}

// ---------------------------------------------------------------- mid: pines, birches, rocks

function scotsPine(ctx, g, x, base, H, rng) {
  const { S } = g;
  const c = P(g);
  const tw = H * 0.028;
  // tall bare orange trunk
  ctx.fillStyle = lin(ctx, x - tw, 0, x + tw, 0, [shade(c.trunk, -0.5), shade(c.trunk, 0.25), c.trunk, shade(c.trunk, -0.6)]);
  ctx.beginPath(); ctx.moveTo(x - tw, base); ctx.lineTo(x - tw * 0.5, base - H); ctx.lineTo(x + tw * 0.5, base - H); ctx.lineTo(x + tw, base); ctx.fill();
  // bark plates on the lower part
  for (let i = 0; i < 26; i++) {
    const y = base - rng() * H * 0.5;
    ctx.fillStyle = rgba('#000', 0.25);
    ctx.fillRect(x - tw * 0.8 + rng() * tw * 1.2, y, tw * (0.2 + rng() * 0.4), 3 * S + rng() * 5 * S);
  }
  // branches + needle clouds at the top
  for (let i = 0; i < 6; i++) {
    const by = base - H * (0.72 + i * 0.05), dir = i % 2 ? 1 : -1, len = H * (0.12 + rng() * 0.1);
    ctx.strokeStyle = shade(c.trunk, -0.3); ctx.lineWidth = tw * 0.4;
    ctx.beginPath(); ctx.moveTo(x, by); ctx.quadraticCurveTo(x + dir * len * 0.5, by - len * 0.3, x + dir * len, by - len * 0.15); ctx.stroke();
    foliage(ctx, x + dir * len * 0.9, by - len * 0.25, len * 0.55, len * 0.28, { colors: [c.near, c.mid, mix(c.mid, c.leaf[2], 0.5), c.leaf[2]], rng, n: 90, leaf: 0.6, light: [0.7, -0.7], shape: 'needle' });
  }
  foliage(ctx, x, base - H * 1.02, H * 0.14, H * 0.08, { colors: [c.near, c.mid, mix(c.mid, c.leaf[2], 0.5), c.leaf[2]], rng, n: 120, leaf: 0.6, light: [0.7, -0.7], shape: 'needle' });
}

function birch(ctx, g, x, base, H, rng) {
  const { S } = g;
  const c = P(g);
  const tw = H * 0.02;
  ctx.fillStyle = lin(ctx, x - tw, 0, x + tw, 0, g.boss ? ['#3a3438', '#6a6268', '#2a2428'] : ['#c8c4bc', '#fbfaf6', '#a8a49c']);
  ctx.beginPath(); ctx.moveTo(x - tw, base); ctx.lineTo(x - tw * 0.4, base - H); ctx.lineTo(x + tw * 0.4, base - H); ctx.lineTo(x + tw, base); ctx.fill();
  for (let i = 0; i < 22; i++) { ctx.fillStyle = '#1a1612'; ctx.fillRect(x - tw * 0.9 + rng() * tw * 0.5, base - rng() * H, tw * (0.4 + rng() * 0.9), 1.5 * S + rng() * 2.5 * S); }
  for (let i = 0; i < 7; i++) foliage(ctx, x + (rng() - 0.5) * H * 0.3, base - H * (0.6 + rng() * 0.42), H * 0.08, H * 0.06, { colors: c.leaf, rng, n: 60, leaf: 0.5, light: [0.7, -0.7] });
}

function boulder(ctx, g, x, y, r, rng) {
  const c = P(g);
  ctx.save();
  shadowBlob(ctx, x, y + r * 0.1, r * 1.2, r * 0.25, 0.5);
  ctx.beginPath();
  for (let i = 0; i <= 16; i++) { const a = Math.PI + i / 16 * Math.PI; const rr2 = r * (0.85 + noise1(i * 0.7, x) * 0.15); ctx.lineTo(x + Math.cos(a) * rr2 * 1.3, y + Math.sin(a) * rr2 * 0.9); }
  ctx.closePath();
  ctx.fillStyle = rad(ctx, x - r * 0.4, y - r * 0.7, r * 0.1, x, y - r * 0.3, r * 1.4, g.boss ? ['#3a3438', '#1a161a', '#0a080a'] : ['#a8a49a', '#6a6a64', '#3a3a36']);
  ctx.fill();
  ctx.clip();
  texture(ctx, x - r * 1.4, y - r, r * 2.8, r, { alpha: 0.5, scale: 0.5, seed: 33 });
  // moss cap
  foliage(ctx, x - r * 0.1, y - r * 0.85, r * 1.0, r * 0.35, { colors: [shade(c.moss, -0.3), c.moss, c.mossL, mix(c.mossL, '#e8f080', 0.3)], rng, n: Math.round(r / g.S * 3), leaf: 0.35 });
  ctx.restore();
}

function buildMid(ctx, g) {
  const { w, h, S, rng } = g;
  const c = P(g);
  const base = h * 0.62;
  // trees on both sides, the middle stays open
  const xs = [-0.02, 0.07, 0.15, 0.24, 0.8, 0.88, 0.96, 1.03];
  xs.forEach((u, i) => {
    const H = (430 + rng() * 140) * S;
    if (i % 3 === 1) birch(ctx, g, w * u, base + rng() * 20 * S, H * 0.8, rng);
    else scotsPine(ctx, g, w * u, base + rng() * 20 * S, H, rng);
  });
  // ground layer: moss bumps, blueberry bushes, ferns, rocks, mushrooms
  ctx.fillStyle = lin(ctx, 0, base - 10 * S, 0, h, [c.moss, shade(c.moss, -0.35)]);
  ctx.beginPath(); ctx.moveTo(-g.mx, base + 10 * S);
  for (let x = -g.mx; x <= w + g.mx; x += 16 * S) ctx.lineTo(x, base + fbm1(x / (180 * S), 7) * 10 * S);
  ctx.lineTo(w + g.mx, h + g.my); ctx.lineTo(-g.mx, h + g.my); ctx.fill();
  for (let i = 0; i < 26; i++) {
    const u = rng() < 0.5 ? rng() * 0.3 : 0.7 + rng() * 0.3;
    foliage(ctx, w * u, base + rng() * 30 * S, (30 + rng() * 40) * S, (14 + rng() * 14) * S, { colors: c.leaf, rng, n: 60, leaf: 0.8 });
    if (!g.boss && rng() < 0.5) for (let k = 0; k < 8; k++) { ctx.fillStyle = rng() < 0.5 ? '#2a3a8a' : '#c81a2a'; ctx.beginPath(); ctx.arc(w * u + (rng() - 0.5) * 50 * S, base + rng() * 26 * S - 8 * S, 2.4 * S, 0, TAU); ctx.fill(); }
  }
  grassTufts(ctx, -g.mx, w + g.mx, base + 16 * S, 16 * S, { rng, colors: [c.leaf[1], c.leaf[2], shade(c.moss, -0.2)], density: 0.7 });
  boulder(ctx, g, w * 0.3, base + 30 * S, 60 * S, rng);
  boulder(ctx, g, w * 0.76, base + 24 * S, 48 * S, rng);
  boulder(ctx, g, w * 0.69, base + 34 * S, 26 * S, rng);
  // fly agarics
  for (const [u, s] of [[0.34, 1], [0.355, 0.7], [0.72, 0.9]]) {
    const mx = w * u, my = base + 44 * S;
    ctx.fillStyle = g.boss ? '#5a5050' : '#f4f0e4'; ctx.fillRect(mx - 3 * S * s, my - 18 * S * s, 6 * S * s, 18 * S * s);
    ctx.fillStyle = rad(ctx, mx - 4 * S * s, my - 24 * S * s, 1, mx, my - 18 * S * s, 16 * S * s, g.boss ? ['#8a2020', '#4a0808'] : ['#ff6a4a', '#d81a10', '#8a0a08']);
    ctx.beginPath(); ctx.ellipse(mx, my - 18 * S * s, 14 * S * s, 10 * S * s, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.arc(mx + (rng() - 0.5) * 18 * S * s, my - 20 * S * s - rng() * 6 * S * s, 1.6 * S * s, 0, TAU); ctx.fill(); }
  }
}

function animMid(ctx, g, t, st) {
  const { w, h, S } = g;
  const c = P(g);
  // god rays through the trees (breathing intensity)
  if (!g.boss) {
    for (let i = 0; i < 5; i++) {
      const a = 0.32 + i * 0.07;
      const k = 0.5 + 0.5 * Math.sin(t * 0.25 + i * 1.7);
      lightCone(ctx, w * (0.66 + i * 0.04), -g.my, 30 * S, 160 * S, h * 0.85, a, c.ray, 0.09 * k + 0.03);
    }
  } else {
    lightCone(ctx, w * 0.7, h * 0.14, 60 * S, 260 * S, h * 0.7, 0.2, c.ray, 0.08);
  }
  // owl on a branch (top-right pine), blinks and turns its head
  const ox = w * 0.86, oy = h * 0.22;
  ctx.save(); ctx.translate(ox, oy);
  const s = S * 1.1;
  ctx.fillStyle = g.boss ? '#1a1214' : '#6a5038';
  ctx.beginPath(); ctx.ellipse(0, 0, 14 * s, 20 * s, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = g.boss ? '#2a1e20' : '#c8a878'; ctx.beginPath(); ctx.ellipse(0, 5 * s, 9 * s, 13 * s, 0, 0, TAU); ctx.fill();
  const turn = Math.sin(t * 0.4) > 0.6 ? 4 * s : 0;
  ctx.fillStyle = g.boss ? '#1a1214' : '#7a5c40'; ctx.beginPath(); ctx.arc(turn, -20 * s, 12 * s, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(turn - 10 * s, -26 * s); ctx.lineTo(turn - 8 * s, -36 * s); ctx.lineTo(turn - 3 * s, -28 * s); ctx.moveTo(turn + 10 * s, -26 * s); ctx.lineTo(turn + 8 * s, -36 * s); ctx.lineTo(turn + 3 * s, -28 * s); ctx.fill();
  const bl = ((t * 0.25) % 1) < 0.03 ? 0.15 : 1;
  for (const ex of [-5, 5]) {
    ctx.fillStyle = g.boss ? '#ff2a1a' : '#ffc030'; ctx.beginPath(); ctx.ellipse(turn + ex * s, -21 * s, 4 * s, 4 * s * bl, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(turn + ex * s, -21 * s, 1.8 * s, 1.8 * s * bl, 0, 0, TAU); ctx.fill();
    if (g.boss) glow(ctx, turn + ex * s, -21 * s, 10 * s, '#ff2a1a', 0.7 * bl);
  }
  ctx.fillStyle = '#3a2a1a'; ctx.beginPath(); ctx.moveTo(turn - 2 * s, -16 * s); ctx.lineTo(turn + 2 * s, -16 * s); ctx.lineTo(turn, -12 * s); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = shade(c.trunk, -0.4); ctx.lineWidth = 5 * S; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ox - 40 * S, oy + 22 * S); ctx.lineTo(ox + 70 * S, oy + 18 * S); ctx.stroke();
}

// ---------------------------------------------------------------- campfire (near-mid)

function buildCamp(ctx, g) {
  const { w, h, S, rng } = g;
  const c = P(g);
  const fx = w * 0.16, fy = h * 0.72;
  g.st.fire = [fx, fy];
  shadowBlob(ctx, fx, fy + 8 * S, 120 * S, 20 * S, 0.5);
  // log bench behind the fire
  const lx = fx + 90 * S, ly = fy - 24 * S, ll = 210 * S, lr = 20 * S;
  shadowBlob(ctx, lx + ll / 2, ly + lr, ll * 0.6, 10 * S, 0.45);
  ctx.fillStyle = lin(ctx, 0, ly - lr, 0, ly + lr, [shade(c.trunk, 0.05), shade(c.trunk, -0.25), shade(c.trunk, -0.65)]);
  ctx.beginPath(); ctx.moveTo(lx, ly - lr); ctx.lineTo(lx + ll, ly - lr); ctx.ellipse(lx + ll, ly, lr * 0.45, lr, 0, -Math.PI / 2, Math.PI / 2); ctx.lineTo(lx, ly + lr); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = rgba('#000', 0.3); ctx.lineWidth = 1.2 * S;
  for (let i = 0; i < 14; i++) { const yy = ly - lr + rng() * lr * 2, x0 = lx + rng() * ll * 0.8; ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x0 + (20 + rng() * 50) * S, yy + (rng() - 0.5) * 3 * S); ctx.stroke(); }
  // sawn end with rings
  ctx.fillStyle = g.boss ? '#3a2a20' : '#d8b080'; ctx.beginPath(); ctx.ellipse(lx, ly, lr * 0.45, lr, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = rgba('#6a4020', 0.6); ctx.lineWidth = 0.8 * S;
  for (let r = 0.25; r < 1; r += 0.22) { ctx.beginPath(); ctx.ellipse(lx, ly, lr * 0.45 * r, lr * r, 0, 0, TAU); ctx.stroke(); }
  ctx.strokeStyle = shade(c.trunk, -0.5); ctx.lineWidth = 2 * S; ctx.beginPath(); ctx.ellipse(lx, ly, lr * 0.45, lr, 0, 0, TAU); ctx.stroke();
  // ring of stones
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU;
    const sx = fx + Math.cos(a) * 62 * S, sy = fy + Math.sin(a) * 16 * S;
    ctx.fillStyle = rad(ctx, sx - 4 * S, sy - 6 * S, 1, sx, sy, 16 * S, g.boss ? ['#3a3438', '#0a080a'] : ['#b0aaa0', '#5a5650', '#2a2826']);
    ctx.beginPath(); ctx.ellipse(sx, sy - 5 * S, (14 + rng() * 6) * S, (9 + rng() * 4) * S, 0, 0, TAU); ctx.fill();
  }
  // logs crossed
  for (const [a, d] of [[-0.35, 1], [0.35, -1], [0.05, 1]]) {
    ctx.save(); ctx.translate(fx, fy - 6 * S); ctx.rotate(a);
    ctx.fillStyle = lin(ctx, 0, -8 * S, 0, 8 * S, [shade(c.trunk, -0.2), '#2a1408']);
    ctx.fillRect(-50 * S, -7 * S, 100 * S, 14 * S);
    ctx.fillStyle = '#1a0a04'; ctx.fillRect(-12 * S * d, -7 * S, 24 * S, 14 * S);
    ctx.restore();
  }
}

function animCamp(ctx, g, t, st) {
  const { S } = g;
  if (!st.fire) return;
  const [x, y] = st.fire;
  const fl = 0.8 + 0.2 * noise1(t * 5, 1) + 0.08 * noise1(t * 13, 2);
  const cols = g.boss ? { core: '#ffd0ff', mid: '#c040ff', outer: '#6a10c0' } : {};
  glow(ctx, x, y - 30 * S, 360 * S * fl, g.boss ? '#9a2aff' : '#ff8a30', 0.28);
  glowEllipse(ctx, x, y, 180 * S * fl, 40 * S, g.boss ? '#c040ff' : '#ffb050', 0.4);
  fire(ctx, x, y - 6 * S, 80 * S, 120 * S, t, { n: 9, seed: 7, q: 0.28, cols });
  // smoke column
  for (let i = 0; i < 5; i++) {
    const life = (t * 0.15 + i / 5) % 1;
    drawSmoke(ctx, x + Math.sin(life * 4 + i) * 20 * S + life * 30 * S, y - 120 * S - life * 260 * S, (20 + life * 70) * S, (1 - life) * 0.18, i + 30, g.boss ? '#3a2040' : '#c8c0b8');
  }
  // sparks
  for (const s of st.sparks) {
    const p = s.p;
    const sx = x + (s.x - 0.5) * 60 * S + Math.sin(t * 4 + s.ph) * 14 * S * p + s.dx * p * 60 * S;
    const sy = y - 30 * S - p * 280 * S * s.v;
    const a = (1 - p) * (0.6 + 0.4 * Math.sin(t * 20 + s.ph));
    glow(ctx, sx, sy, 6 * S, g.boss ? '#e080ff' : '#ffb040', a);
    ctx.fillStyle = rgba('#fff0c0', a); ctx.fillRect(sx - 1 * S, sy - 1 * S, 2 * S, 2 * S);
  }
}

// ---------------------------------------------------------------- foreground framing

function buildNear(ctx, g) {
  const { w, h, S, rng } = g;
  const c = P(g);
  // big dark spruces framing the edges
  for (const [x, hh] of [[-70 * S, 1000 * S], [w + 80 * S, 1050 * S]]) {
    spruce(ctx, x, h * 1.08, hh, { dark: shade(c.near, -0.4), mid: c.near, lite: mix(c.near, c.mid, 0.7), rng, trunk: '#120c08', w: 0.42 });
  }
  // ferns in the bottom corners
  for (const [fx, flip] of [[40 * S, 1], [w - 40 * S, -1]]) {
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i / 6 - 0.5) * 2.2;
      const len = (120 + rng() * 60) * S;
      ctx.save(); ctx.translate(fx, h + 10 * S); ctx.scale(flip, 1); ctx.rotate(a + Math.PI / 2);
      ctx.strokeStyle = c.leaf[1]; ctx.lineWidth = 2 * S;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(len * 0.1, -len * 0.6, len * 0.3, -len); ctx.stroke();
      for (let k = 1; k < 18; k++) {
        const u = k / 18, px = len * 0.3 * u * u, py = -len * u;
        const pl = 26 * S * Math.sin(u * Math.PI) * (1 - u * 0.3);
        for (const d of [-1, 1]) {
          ctx.fillStyle = mix(c.leaf[1], c.leaf[2], rng());
          ctx.beginPath(); ctx.ellipse(px + d * pl * 0.5, py + pl * 0.15, pl * 0.5, pl * 0.14, d * 0.35, 0, TAU); ctx.fill();
        }
      }
      ctx.restore();
    }
  }
}

function front(ctx, g, t, st) {
  const { w, h, S } = g;
  // fireflies (or ghost lights in boss mode)
  for (const f of st.flies) {
    const x = f.cx * w + Math.sin(t * 0.4 * f.sp + f.ph) * 80 * S + Math.sin(t * 1.3 + f.ph) * 15 * S;
    const y = f.cy * h + Math.cos(t * 0.33 * f.sp + f.ph) * 50 * S;
    const blink = Math.max(0, Math.sin(t * f.bl + f.ph * 3));
    glow(ctx, x, y, 14 * S, g.boss ? '#c060ff' : '#d8ff70', 0.55 * blink);
    ctx.fillStyle = rgba(g.boss ? '#f0d0ff' : '#f8ffc0', blink); ctx.fillRect(x - 1 * S, y - 1 * S, 2 * S, 2 * S);
  }
  // drifting needles / birch leaves
  for (const l of st.leaves) {
    const life = (t * l.v * 0.05 + l.ph) % 1;
    const x = (l.x + Math.sin(life * 8 + l.ph * 5) * 0.03) * w;
    const y = life * h * 1.1 - 20 * S;
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * 2 + l.ph * 9);
    ctx.fillStyle = rgba(g.boss ? '#4a2a2a' : (l.k ? '#e8c040' : '#8aa040'), 0.55 * Math.sin(life * Math.PI));
    ctx.beginPath(); ctx.ellipse(0, 0, 5 * S, 2.6 * S * Math.abs(Math.sin(t * 3 + l.ph)) + 0.5, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
}

export default {
  id: 'woods',
  base: '#1e2e24',
  palette: { felt: '#2e5a34', rail: '#6a4428', accent: '#e8a040', light: '#ffe0a0', text: '#f4f0e0' },
  bossPalette: { felt: '#2a1438', rail: '#1a0c10', accent: '#c040ff', light: '#e080ff', text: '#f4e4ff' },
  vignette: 0.5,
  vignetteCol: '#0a1006',
  bossFx: { fogCol: '#2a103a', emberCol: '#b050ff' },
  init(rng) {
    return {
      sparks: Array.from({ length: 22 }, () => ({ p: rng(), x: rng(), ph: rng() * TAU, v: 0.6 + rng() * 0.6, dx: (rng() - 0.5), sp: 0.4 + rng() * 0.5 })),
      flies: Array.from({ length: 16 }, () => { const x = rng(); return { cx: x < 0.5 ? 0.05 + x * 0.5 : 0.72 + (x - 0.5) * 0.5, cy: 0.25 + rng() * 0.4, sp: 0.6 + rng(), ph: rng() * TAU, bl: 0.8 + rng() * 1.5 }; }),
      leaves: Array.from({ length: 9 }, () => { const x = rng(); return { x: x < 0.5 ? x * 0.5 : 0.75 + (x - 0.5) * 0.5, v: 0.6 + rng(), ph: rng(), k: rng() < 0.5 }; }),
      eyes: Array.from({ length: 6 }, () => ({ x: 0.3 + rng() * 0.4, y: 0.42 + rng() * 0.1, ph: rng(), s: 0.6 + rng() * 0.5 })),
    };
  },
  update(st, dt) {
    for (const s of st.sparks) { s.p += dt * s.sp; if (s.p > 1) { s.p = 0; s.x = Math.random(); s.dx = Math.random() - 0.5; } }
  },
  layers: [
    { depth: 0.03, build: buildSky, bossTint: 0 },
    { depth: 0.12, build: buildFar, anim: animFar, bossTint: 0.15 },
    { depth: 0.3, build: buildMid, anim: animMid, bossTint: 0.2 },
    { depth: 0.55, build: buildCamp, anim: animCamp, bossTint: 0.2 },
    { depth: 0.9, build: buildNear, bossTint: 0.2 },
  ],
  front,
};
void ridge; void makeCanvas;
