// The Beach – sunset over the sea: glittering sun path, rolling waves with
// foam, swaying palms, gulls, a sailboat and a lighthouse on a far island.

import {
  TAU, lin, rad, rr, ellipse, rgba, mix, shade, texture, glow, glowEllipse, lightCone, makeCanvas, makeRng,
  frond, ridge, noise1, fbm1, shadowBlob, bolt, flashLevel, stars, flame, cloudSprite, clamp,
} from './kit.js';

const N = { sky: ['#1c1a4a', '#5a2a6a', '#d8506a', '#ff9a4a', '#ffd27a'], sea: ['#e88a6a', '#8a4a6a', '#2a2a5a', '#1a3a5a'], sand: '#e8b888', sandD: '#b07a58', sun: '#fff0b0', palm: ['#1a2a18', '#2e4a22', '#4a6a30'], trunk: '#5a4030' };
const B = { sky: ['#050208', '#2a0612', '#7a0a14', '#c0301a', '#ff5a2a'], sea: ['#a02a1a', '#4a0a14', '#1a0408', '#0a0206'], sand: '#5a3a30', sandD: '#2a1814', sun: '#ff3a1a', palm: ['#050405', '#0e0a0c', '#1a1214'], trunk: '#1a100c' };
const P = (g) => (g.boss ? B : N);
const HZ = 0.42; // horizon (fraction of h)

function buildSky(ctx, g) {
  const { w, h, S, mx, my, rng } = g;
  const c = P(g);
  const hz = h * HZ;
  ctx.fillStyle = lin(ctx, 0, -my, 0, hz, c.sky);
  ctx.fillRect(-mx, -my, w + 2 * mx, h + 2 * my);
  stars(ctx, -mx, -my, w + 2 * mx, h * 0.15, 70, makeRng(2), '#ffffff');
  const sx = w * 0.6, sy = hz - 24 * S;
  g.st.sun = [sx, sy];
  // huge atmospheric glow
  glowEllipse(ctx, sx, hz, w * 0.7, h * 0.35, g.boss ? '#ff2a10' : '#ffb060', 0.55, 'source-over');
  // streaky clouds lit from below
  for (let i = 0; i < 16; i++) {
    const cy = h * (0.04 + rng() * 0.3), cx = -mx + rng() * (w + 2 * mx), cw = (180 + rng() * 360) * S, ch = (6 + rng() * 14) * S;
    const lit = clamp(1 - Math.abs(cx - sx) / w, 0, 1) * clamp(cy / hz, 0, 1);
    const top = g.boss ? mix('#1a0408', '#5a0a10', lit) : mix('#4a2a5a', '#ff8a6a', lit);
    const bot = g.boss ? mix('#3a060c', '#ff4a1a', lit) : mix('#7a4a7a', '#ffd08a', lit);
    ctx.save();
    ctx.translate(cx, cy);
    for (let k = 0; k < 6; k++) {
      const ox = (rng() - 0.5) * cw * 0.6, oy = (rng() - 0.5) * ch;
      ctx.fillStyle = lin(ctx, 0, oy - ch, 0, oy + ch, [rgba(top, 0), rgba(top, 0.8), rgba(bot, 0.95), rgba(bot, 0)]);
      ellipse(ctx, ox, oy, cw * (0.3 + rng() * 0.3), ch * (0.6 + rng() * 0.6)); ctx.fill();
    }
    ctx.restore();
  }
  // sun disc
  if (g.boss) { // eclipse with red corona
    glow(ctx, sx, sy, 140 * S, '#ff4a1a', 0.9, 'source-over');
    ctx.fillStyle = '#0a0204'; ctx.beginPath(); ctx.arc(sx, sy, 50 * S, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba('#ffb080', 0.8); ctx.lineWidth = 2 * S; ctx.stroke();
  } else {
    glow(ctx, sx, sy, 220 * S, '#ffe0a0', 0.8, 'source-over');
    ctx.fillStyle = rad(ctx, sx, sy - 10 * S, 0, sx, sy, 54 * S, ['#fffbe8', '#fff0b0', '#ffc860']);
    ctx.beginPath(); ctx.arc(sx, sy, 54 * S, 0, TAU); ctx.fill();
    // flattened banding near the horizon
    ctx.fillStyle = rgba('#ff9a4a', 0.4);
    for (let i = 0; i < 4; i++) ctx.fillRect(sx - 60 * S, sy + 14 * S + i * 9 * S, 120 * S, 2 * S + i);
  }
  // haze at the horizon
  ctx.fillStyle = lin(ctx, 0, hz - 50 * S, 0, hz, [rgba(c.sky[4], 0), rgba(c.sky[4], 0.6)]);
  ctx.fillRect(-mx, hz - 50 * S, w + 2 * mx, 50 * S);
}

function animSky(ctx, g, t, st) {
  const { w, h, S } = g;
  // slow drifting puffy clouds high up
  for (const cl of st.clouds) {
    const s = cl.s * S;
    const spr = cloudSprite(cl.seed, s, g.boss ? { top: '#3a0a14', bottom: '#8a1a14', n: 8 } : { top: '#ffb0a0', bottom: '#7a4a7a', n: 8 });
    const span = w + spr.width * 2;
    const x = ((cl.x * span + t * cl.v * S * 4) % span) - spr.width;
    ctx.globalAlpha = 0.75; ctx.drawImage(spr, x, cl.y * h - spr.height * 0.6); ctx.globalAlpha = 1;
  }
  if (g.boss) {
    const f = flashLevel(st.boss);
    if (f > 0.02) bolt(ctx, st.boss.boltX * w, -g.my, h * HZ, makeRng(st.boss.boltSeed), 3 * S, '#ffd0c0', f);
  }
  // gulls
  for (const b of st.gulls) {
    const span = w * 1.4;
    const x = ((b.x * span + t * b.v * S * 30 * b.dir + span * 10) % span) - w * 0.2;
    const y = h * b.y + Math.sin(t * 0.5 + b.ph) * 20 * S;
    const flap = Math.sin(t * 5 * b.v + b.ph);
    const s = 12 * S * b.s;
    ctx.strokeStyle = g.boss ? '#050102' : '#2a1a2a'; ctx.lineWidth = 2.2 * S * b.s; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x - s, y - flap * s * 0.5 + s * 0.1);
    ctx.quadraticCurveTo(x - s * 0.5, y - s * 0.4 - flap * s * 0.2, x, y);
    ctx.quadraticCurveTo(x + s * 0.5, y - s * 0.4 - flap * s * 0.2, x + s, y - flap * s * 0.5 + s * 0.1);
    ctx.stroke();
  }
}

// ---------------------------------------------------------------- sea

function buildSea(ctx, g) {
  const { w, h, S, mx, my } = g;
  const c = P(g);
  const hz = h * HZ, shore = h * 0.62;
  ctx.fillStyle = lin(ctx, 0, hz, 0, shore, c.sea);
  ctx.fillRect(-mx, hz, w + 2 * mx, h + my - hz);
  // sun reflection column
  const [sx] = g.st.sun || [w * 0.6];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = lin(ctx, sx - 120 * S, 0, sx + 120 * S, 0, [rgba('#ffb060', 0), rgba(g.boss ? '#ff3010' : '#ffc070', 0.35), rgba('#ffb060', 0)]);
  ctx.beginPath(); ctx.moveTo(sx - 50 * S, hz); ctx.lineTo(sx + 50 * S, hz); ctx.lineTo(sx + 220 * S, shore); ctx.lineTo(sx - 220 * S, shore); ctx.fill();
  ctx.restore();
  // swell lines
  for (let i = 0; i < 40; i++) {
    const u = i / 40, y = hz + (shore - hz) * u * u;
    ctx.strokeStyle = rgba('#000', 0.06 + u * 0.08); ctx.lineWidth = (0.5 + u * 2) * S;
    ctx.beginPath();
    for (let x = -mx; x <= w + mx; x += 30 * S) ctx.lineTo(x, y + fbm1(x / (90 * S) + i * 3, 4, 3) * 2 * S * (1 + u * 3));
    ctx.stroke();
  }
  // far island with a lighthouse
  const ix = w * 0.16, iy = hz + 2 * S;
  ctx.fillStyle = g.boss ? '#0a0204' : '#3a2040';
  ctx.beginPath(); ctx.moveTo(ix - 160 * S, iy);
  for (let k = 0; k <= 20; k++) { const u = k / 20; ctx.lineTo(ix - 160 * S + u * 320 * S, iy - Math.sin(u * Math.PI) * 26 * S * (0.7 + 0.3 * noise1(u * 6, 3))); }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = g.boss ? '#1a0a0c' : '#e8d8d0'; ctx.fillRect(ix + 40 * S, iy - 58 * S, 8 * S, 34 * S);
  ctx.fillStyle = g.boss ? '#3a0a0a' : '#b03a3a'; ctx.fillRect(ix + 40 * S, iy - 46 * S, 8 * S, 6 * S);
  ctx.fillStyle = '#2a1a1a'; ctx.fillRect(ix + 38 * S, iy - 64 * S, 12 * S, 6 * S);
  g.st.light = [ix + 44 * S, iy - 61 * S];
}

function animSea(ctx, g, t, st) {
  const { w, h, S } = g;
  const hz = h * HZ, shore = h * 0.62;
  const [sx] = st.sun || [w * 0.6];
  // glitter on the sun path
  for (const gl of st.glitter) {
    const u = gl.v;
    const y = hz + (shore - hz) * u * u + 2 * S;
    const spread = 40 * S + 200 * S * u * u;
    const x = sx + gl.u * spread + Math.sin(t * 0.7 + gl.ph) * 6 * S;
    const a = Math.max(0, Math.sin(t * gl.f + gl.ph)) ** 3;
    if (a < 0.05) continue;
    ctx.fillStyle = rgba(g.boss ? '#ff8a5a' : '#fff4c8', a * (0.5 + u * 0.5));
    ctx.fillRect(x - (3 + u * 10) * S, y, (6 + u * 20) * S, Math.max(1, 1.4 * S * (0.4 + u)));
  }
  // sailboat crossing slowly
  const bx = ((t * 6 * S + w * 0.35) % (w * 1.3)) - w * 0.15, by = hz + 10 * S;
  ctx.fillStyle = g.boss ? '#050102' : '#2a1a2a';
  ctx.beginPath(); ctx.moveTo(bx - 16 * S, by); ctx.lineTo(bx + 16 * S, by); ctx.lineTo(bx + 11 * S, by + 5 * S); ctx.lineTo(bx - 11 * S, by + 5 * S); ctx.fill();
  ctx.fillStyle = g.boss ? '#3a0a0a' : '#f4e0d0';
  ctx.beginPath(); ctx.moveTo(bx, by - 2 * S); ctx.lineTo(bx, by - 38 * S); ctx.lineTo(bx + 15 * S, by - 4 * S); ctx.fill();
  ctx.beginPath(); ctx.moveTo(bx - 2 * S, by - 4 * S); ctx.lineTo(bx - 2 * S, by - 30 * S); ctx.lineTo(bx - 13 * S, by - 4 * S); ctx.fill();
  // lighthouse beam
  if (st.light) {
    const [lx, ly] = st.light;
    const a = t * 0.9;
    const k = Math.cos(a);
    lightCone(ctx, lx, ly, 2 * S, 70 * S, 380 * S * Math.abs(k) + 20 * S, k > 0 ? -Math.PI / 2 + 0.06 : Math.PI / 2 - 0.06, '#fff0c0', 0.35 * Math.abs(Math.sin(a)) + 0.05);
    glow(ctx, lx, ly, 16 * S, '#fff8d0', 0.6 + 0.4 * Math.abs(Math.sin(a)));
  }
}

// ---------------------------------------------------------------- shore & waves

function buildBeach(ctx, g) {
  const { w, h, S, mx, my, rng } = g;
  const c = P(g);
  const shore = h * 0.62;
  ctx.fillStyle = lin(ctx, 0, shore, 0, h + my, [shade(c.sandD, -0.1), c.sandD, c.sand, shade(c.sand, 0.1)]);
  ctx.beginPath(); ctx.moveTo(-mx, shore + 6 * S);
  for (let x = -mx; x <= w + mx; x += 20 * S) ctx.lineTo(x, shore + fbm1(x / (300 * S), 9) * 8 * S);
  ctx.lineTo(w + mx, h + my); ctx.lineTo(-mx, h + my); ctx.fill();
  texture(ctx, -mx, shore + 10 * S, w + 2 * mx, h + my - shore, { alpha: 0.35, grain: true, op: 'overlay' });
  texture(ctx, -mx, shore + 10 * S, w + 2 * mx, h + my - shore, { alpha: 0.3, scale: 1.4, sy: 0.4, seed: 23, op: 'soft-light' });
  // sun-lit rim on the sand
  ctx.fillStyle = lin(ctx, 0, shore, 0, shore + 80 * S, [rgba(g.boss ? '#ff3a1a' : '#ffb080', 0.35), rgba('#ffb080', 0)]);
  ctx.fillRect(-mx, shore, w + 2 * mx, 80 * S);
  // ripples, shells, footprints
  for (let i = 0; i < 60; i++) {
    const y = shore + 30 * S + rng() * (h - shore), x = rng() * w;
    const sc = 0.5 + (y - shore) / (h - shore);
    ctx.strokeStyle = rgba('#000', 0.08); ctx.lineWidth = 1.5 * S * sc;
    ctx.beginPath(); ctx.ellipse(x, y, 40 * S * sc, 3 * S * sc, 0, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  }
  for (let i = 0; i < 18; i++) {
    const x = rng() < 0.5 ? rng() * w * 0.25 : w * 0.75 + rng() * w * 0.25, y = shore + 40 * S + rng() * (h - shore);
    const sc = 0.5 + (y - shore) / (h - shore);
    ctx.fillStyle = rng.pick(['#fff0e8', '#f4c0b0', '#e8d8c8']);
    ctx.beginPath(); ctx.arc(x, y, 4 * S * sc, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = rgba('#a07a6a', 0.6); ctx.lineWidth = 0.8 * S;
    for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + k * 1.6 * S * sc, y - 3.6 * S * sc); ctx.stroke(); }
  }
  // starfish
  const fx = w * 0.12, fy = h * 0.86;
  ctx.fillStyle = g.boss ? '#5a1a10' : '#e8703a';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, r = (i % 2 ? 8 : 22) * S; ctx.lineTo(fx + Math.cos(a) * r, fy + Math.sin(a) * r * 0.6); }
  ctx.fill();
  ctx.fillStyle = rgba('#fff', 0.4); for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.arc(fx + (rng() - 0.5) * 24 * S, fy + (rng() - 0.5) * 12 * S, 1.2 * S, 0, TAU); ctx.fill(); }
}

function animBeach(ctx, g, t, st) {
  const { w, h, S, mx } = g;
  const c = P(g);
  const shore = h * 0.62;
  const sp = g.boss ? 0.32 : 0.18;
  for (let k = 0; k < 2; k++) {
    const ph = (t * sp + k / 2) % 1;
    // wave runs up then retreats
    const run = Math.sin(ph * Math.PI);
    const reach = shore + (10 + run * (g.boss ? 70 : 46)) * S;
    const a = Math.sin(ph * Math.PI) * (1 - ph * 0.5);
    // thin water sheet
    ctx.fillStyle = lin(ctx, 0, shore - 6 * S, 0, reach, [rgba(g.boss ? '#5a0a10' : '#8a6a8a', 0.0), rgba(g.boss ? '#7a1a14' : '#d8b8c0', 0.55 * a)]);
    ctx.beginPath(); ctx.moveTo(-mx, shore - 6 * S);
    for (let x = -mx; x <= w + mx; x += 24 * S) ctx.lineTo(x, reach + fbm1(x / (160 * S) + k * 7 + t * 0.05, 3 + k, 3) * 12 * S);
    ctx.lineTo(w + mx, shore - 6 * S); ctx.fill();
    // foam edge
    ctx.strokeStyle = rgba('#ffffff', 0.85 * a); ctx.lineWidth = 3.2 * S;
    ctx.beginPath();
    for (let x = -mx; x <= w + mx; x += 12 * S) {
      const y = reach + fbm1(x / (160 * S) + k * 7 + t * 0.05, 3 + k, 3) * 12 * S;
      x === -mx ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    // foam bubbles
    ctx.fillStyle = rgba('#ffffff', 0.4 * a);
    for (let i = 0; i < 120; i++) {
      const x = ((i * 137.5 + k * 61) % (w + 2 * mx)) - mx;
      const y = reach - (i % 7) * 2.5 * S + fbm1(x / (160 * S) + k * 7 + t * 0.05, 3 + k, 3) * 12 * S;
      ctx.fillRect(x, y - 2 * S, (2 + (i % 3)) * S, 1.5 * S);
    }
  }
  // breaking wave line just off shore
  const bl = shore - 18 * S + Math.sin(t * sp * TAU) * 3 * S;
  ctx.strokeStyle = rgba('#ffffff', 0.5); ctx.lineWidth = 2 * S;
  ctx.beginPath();
  for (let x = -mx; x <= w + mx; x += 16 * S) ctx.lineTo(x, bl + fbm1(x / (200 * S) + t * 0.1, 8, 3) * 4 * S);
  ctx.stroke();
  void c;
}

// ---------------------------------------------------------------- palms

function palmSprites(g, seed, H, flip) {
  const { S } = g;
  const c = P(g);
  const rng = makeRng(seed);
  // trunk sprite: continuous tapered trunk with ring scars
  const tw = Math.round(H * 0.6), th = Math.round(H);
  const trunk = makeCanvas(tw, th);
  const x = trunk.getContext('2d');
  const bx = flip ? tw * 0.75 : tw * 0.25, by = th;
  const top = [flip ? tw * 0.3 : tw * 0.7, th * 0.08];
  const segs = 40;
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    pts.push([bx + (top[0] - bx) * u + Math.sin(u * Math.PI) * (flip ? -1 : 1) * H * 0.06, by + (top[1] - by) * u, (17 - u * 8) * S * H / (500 * S)]);
  }
  const tg = lin(x, 0, 0, tw, 0, [shade(c.trunk, -0.5), shade(c.trunk, -0.1)]);
  for (let i = 0; i < segs; i++) {
    const [x0, y0, r0] = pts[i], [x1, y1, r1] = pts[i + 1];
    x.fillStyle = lin(x, x0 - r0, 0, x0 + r0, 0, [shade(c.trunk, -0.55), shade(c.trunk, 0.2), c.trunk, shade(c.trunk, -0.45)]);
    x.beginPath(); x.moveTo(x0 - r0, y0 + 1); x.lineTo(x1 - r1, y1 - 1); x.lineTo(x1 + r1, y1 - 1); x.lineTo(x0 + r0, y0 + 1); x.closePath(); x.fill();
  }
  void tg;
  for (let i = 1; i < segs; i++) {
    const [px, py, r] = pts[i];
    x.strokeStyle = rgba('#000', 0.35); x.lineWidth = 1.3 * S;
    x.beginPath(); x.ellipse(px, py, r * 1.02, r * 0.28, 0, 0.15, Math.PI - 0.15); x.stroke();
    x.strokeStyle = rgba('#ffffff', 0.12); x.lineWidth = 1 * S;
    x.beginPath(); x.ellipse(px, py - 2 * S, r * 0.9, r * 0.25, 0, 0.4, Math.PI * 0.6); x.stroke();
  }
  // fibrous bark streaks
  for (let i = 0; i < segs * 3; i++) {
    const [px, py, r] = pts[Math.floor(rng() * segs)];
    x.strokeStyle = rgba(rng() < 0.5 ? '#000000' : '#ffffff', 0.08); x.lineWidth = 1 * S;
    const ox2 = (rng() - 0.5) * r * 1.6;
    x.beginPath(); x.moveTo(px + ox2, py); x.lineTo(px + ox2 + (rng() - 0.5) * 3 * S, py - 8 * S); x.stroke();
  }
  // coconuts
  for (let i = 0; i < 4; i++) {
    const cx = top[0] + (rng() - 0.5) * 20 * S, cy = top[1] + 10 * S + rng() * 10 * S;
    x.fillStyle = rad(x, cx - 2 * S, cy - 2 * S, 1, cx, cy, 8 * S, g.boss ? ['#2a1a10', '#0a0604'] : ['#8a6a3a', '#3a2a14']);
    x.beginPath(); x.arc(cx, cy, 7 * S, 0, TAU); x.fill();
  }
  // crown: two sprite groups (alternate fronds) that sway with different phases
  const n = 11;
  const defs = [];
  let maxL = 0;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / (n - 1) - 0.5) * 3.6 + (rng() - 0.5) * 0.2;
    const len = H * (0.32 + rng() * 0.12);
    maxL = Math.max(maxL, len);
    defs.push([a, len]);
  }
  const groups = [0, 1].map((gi) => {
    // bounds of this group's fronds relative to the crown point
    let x0 = 0, y0 = 0, x1 = 0, y1 = 0;
    defs.forEach(([a, len], i) => {
      if (i % 2 !== gi) return;
      const droop = 0.35 + Math.abs(Math.cos(a)) * 0.4;
      const ex = Math.cos(a) * len, ey = Math.sin(a) * len + droop * len * 0.9;
      const m = len * 0.5;
      x0 = Math.min(x0, ex - m, -m * 0.3); x1 = Math.max(x1, ex + m, m * 0.3);
      y0 = Math.min(y0, ey - m, Math.sin(a) * len * 0.55 - m); y1 = Math.max(y1, ey + m);
    });
    const cw = Math.ceil(x1 - x0), ch = Math.ceil(y1 - y0);
    const cv = makeCanvas(cw, ch);
    const k = cv.getContext('2d');
    const fr = makeRng(seed * 10 + gi);
    defs.forEach(([a, len], i) => {
      if (i % 2 !== gi) return;
      frond(k, -x0, -y0, a, len, { droop: 0.35 + Math.abs(Math.cos(a)) * 0.4, colors: c.palm, rng: fr, n: 26, leaf: 0.42, width: 1.3, stem: shade(c.palm[1], -0.2) });
    });
    return { c: cv, ox: -x0, oy: -y0, ph: gi * 2.1 };
  });
  return { trunk, top, fronds: groups, bx, by };
}

function animPalms(ctx, g, t, st) {
  const { w, h, S } = g;
  const key = Math.round(S * 1000) + (g.boss ? 'b' : '');
  if (!st.palms || st.palms.key !== key) {
    st.palms = { key, list: [
      { ...palmSprites(g, 3, 560 * S, false), x: -40 * S, y: h * 0.95 },
      { ...palmSprites(g, 8, 420 * S, false), x: w * 0.1, y: h * 0.8 },
      { ...palmSprites(g, 12, 600 * S, true), x: w + 40 * S, y: h * 0.97 },
    ] };
  }
  const wind = g.boss ? 2.4 : 1;
  for (const p of st.palms.list) {
    const ox = p.x - p.bx, oy = p.y - p.by;
    const sway = Math.sin(t * 0.6 + p.x) * 0.01 * wind;
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(sway); ctx.translate(-p.x, -p.y);
    ctx.drawImage(p.trunk, ox, oy);
    const tx = ox + p.top[0], ty = oy + p.top[1];
    for (const f of p.fronds) {
      const a = (Math.sin(t * 1.1 * wind + f.ph + p.x) * 0.035 + noise1(t * 0.9 + f.ph, 3) * 0.025) * wind;
      ctx.save(); ctx.translate(tx, ty); ctx.rotate(a);
      ctx.drawImage(f.c, -f.ox, -f.oy);
      ctx.restore();
    }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- near: tiki torch + surfboard

function buildNear(ctx, g) {
  const { w, h, S } = g;
  const c = P(g);
  // surfboard stuck in the sand (right)
  const sx = w - 170 * S, sy = h * 0.92;
  shadowBlob(ctx, sx + 30 * S, sy + 4 * S, 60 * S, 10 * S, 0.4);
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(0.12);
  ctx.fillStyle = lin(ctx, -30 * S, 0, 30 * S, 0, g.boss ? ['#2a0a0a', '#4a1414', '#2a0a0a'] : ['#2a8ab0', '#8ad8f0', '#2a8ab0']);
  ctx.beginPath(); ctx.ellipse(0, -150 * S, 30 * S, 150 * S, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = g.boss ? '#6a1a10' : '#ff8a3a'; ctx.fillRect(-30 * S, -170 * S, 60 * S, 12 * S);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-1 * S, -296 * S, 2 * S, 290 * S);
  ctx.restore();
  // sand covering the board's base
  ctx.fillStyle = c.sand; ctx.beginPath(); ctx.ellipse(sx, sy, 50 * S, 12 * S, 0, 0, TAU); ctx.fill();
  // tiki torch (left)
  const tx = 200 * S, ty = h * 0.94;
  g.st.torch = [tx, ty - 230 * S];
  ctx.fillStyle = lin(ctx, tx - 6 * S, 0, tx + 6 * S, 0, ['#3a2410', '#8a6a3a', '#3a2410']);
  ctx.fillRect(tx - 5 * S, ty - 210 * S, 10 * S, 210 * S);
  ctx.fillStyle = lin(ctx, tx - 16 * S, 0, tx + 16 * S, 0, ['#5a3a1a', '#b08a4a', '#5a3a1a']);
  ctx.beginPath(); ctx.moveTo(tx - 16 * S, ty - 230 * S); ctx.lineTo(tx + 16 * S, ty - 230 * S); ctx.lineTo(tx + 9 * S, ty - 196 * S); ctx.lineTo(tx - 9 * S, ty - 196 * S); ctx.fill();
  ctx.strokeStyle = rgba('#2a1808', 0.8); ctx.lineWidth = 1.5 * S;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(tx - 15 * S + i * 2 * S, ty - 226 * S + i * 8 * S); ctx.lineTo(tx + 15 * S - i * 2 * S, ty - 226 * S + i * 8 * S); ctx.stroke(); }
}

function animNear(ctx, g, t, st) {
  const { S } = g;
  if (!st.torch) return;
  const [x, y] = st.torch;
  const fl = 0.85 + 0.15 * noise1(t * 6, 2);
  glow(ctx, x, y - 20 * S, 140 * S * fl, g.boss ? '#ff3010' : '#ff9a40', 0.35);
  flame(ctx, x, y + 2 * S, 22 * S, 56 * S, t, 1, g.boss ? { mid: '#ff4a1a', outer: '#a01010' } : {});
  flame(ctx, x + 4 * S, y + 2 * S, 12 * S, 34 * S, t * 1.3, 4, {});
}

function front(ctx, g, t, st) {
  const { w, h, S } = g;
  // warm lens flare & drifting sparkles (sea spray)
  const [sx, sy] = st.sun || [w * 0.6, h * 0.4];
  if (!g.boss) {
    glow(ctx, sx, sy, 160 * S, '#ffd8a0', 0.12 + 0.03 * Math.sin(t * 0.5));
    const dx = w / 2 - sx, dy = h * 0.3 - sy;
    for (const [k, r, col] of [[0.6, 26, '#ffb0a0'], [1.1, 14, '#a0d0ff'], [1.5, 40, '#ffe0a0']]) glow(ctx, sx + dx * k, sy + dy * k, r * S, col, 0.07);
  }
  for (const p of st.spray) {
    const x = ((p.x + t * 0.01 * p.v) % 1) * w;
    const y = h * (0.5 + p.y * 0.1) - ((t * 0.05 * p.v + p.ph) % 1) * 60 * S;
    glow(ctx, x, y, 3 * S, g.boss ? '#ff8060' : '#ffffff', 0.25 * Math.sin(((t * 0.05 * p.v + p.ph) % 1) * Math.PI));
  }
}

export default {
  id: 'beach',
  base: '#1c1a4a',
  palette: { felt: '#1a6a7a', rail: '#c8955a', accent: '#ff8a4a', light: '#ffd8a0', text: '#fff6ea' },
  bossPalette: { felt: '#4a0a14', rail: '#2a1410', accent: '#ff3a1a', light: '#ff8a5a', text: '#ffe6dc' },
  vignette: 0.35,
  vignetteCol: '#1a0820',
  bossFx: { fogCol: '#3a0a14', emberCol: '#ff4a1a' },
  init(rng) {
    return {
      clouds: Array.from({ length: 4 }, (_, i) => ({ x: rng(), y: 0.06 + rng() * 0.12, s: 60 + rng() * 50, v: 0.5 + rng(), seed: 300 + i })),
      gulls: Array.from({ length: 5 }, () => ({ x: rng(), y: 0.1 + rng() * 0.22, v: 0.6 + rng() * 0.6, ph: rng() * TAU, s: 0.6 + rng() * 0.7, dir: rng() < 0.5 ? 1 : -1 })),
      glitter: Array.from({ length: 140 }, () => ({ u: (rng() - 0.5) * 2, v: Math.sqrt(rng()), f: 1 + rng() * 4, ph: rng() * TAU })),
      spray: Array.from({ length: 16 }, () => { const x = rng(); return { x: x < 0.5 ? x * 0.5 : 0.75 + (x - 0.5) * 0.5, y: rng(), v: 0.5 + rng(), ph: rng() }; }),
    };
  },
  layers: [
    { depth: 0.03, build: buildSky, anim: animSky, bossTint: 0 },
    { depth: 0.12, build: buildSea, anim: animSea, bossTint: 0.1 },
    { depth: 0.3, build: buildBeach, anim: animBeach, bossTint: 0.15 },
    { depth: 0.6, anim: animPalms },
    { depth: 0.85, build: buildNear, anim: animNear, bossTint: 0.2 },
  ],
  front,
};
void rr; void ridge;
