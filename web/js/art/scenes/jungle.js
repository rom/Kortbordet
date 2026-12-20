// The Jungle – dense layered rainforest: misty depth, a roaring waterfall,
// an overgrown stone idol, hanging vines, scarlet macaws, giant swaying
// leaves and glowing insects.

import {
  TAU, lin, rad, rr, ellipse, rgba, mix, shade, texture, glow, glowEllipse, lightCone, makeCanvas, makeRng,
  foliage, frond, drawSmoke, noise1, fbm1, shadowBlob, flashLevel, bolt,
} from './kit.js';

const N = {
  sky: ['#e8f4d0', '#b8e0a8', '#7ab890'], haze: '#a8d8b0', far: '#4a8a6a', mid: '#2a5a3a', near: '#123a22',
  leaf: ['#0e2e16', '#1e5a2a', '#3e8a34', '#8ac850'], rock: '#6a7468', water: '#d8f4ff', ray: '#f4ffd0', bug: '#d8ff80',
};
const B = {
  sky: ['#0a0612', '#1a0a2a', '#2a1036'], haze: '#3a1a4a', far: '#1a1028', mid: '#100a1a', near: '#08040c',
  leaf: ['#06040a', '#0e0c16', '#1a1628', '#2a2240'], rock: '#2a2430', water: '#c080ff', ray: '#c060ff', bug: '#ff60c0',
};
const P = (g) => (g.boss ? B : N);

function buildSky(ctx, g) {
  const { w, h, S, mx, my } = g;
  const c = P(g);
  ctx.fillStyle = lin(ctx, 0, -my, 0, h * 0.7, c.sky);
  ctx.fillRect(-mx, -my, w + 2 * mx, h + 2 * my);
  glow(ctx, w * 0.45, -my, 600 * S, g.boss ? '#5a2a7a' : '#ffffe8', 0.8, 'source-over');
}

// far layer: misty tree silhouettes + waterfall cliff
function buildFar(ctx, g) {
  const { w, h, S, mx, my, rng } = g;
  const c = P(g);
  const rows = [[0.38, 0.65], [0.46, 0.4], [0.55, 0.15]];
  const row = ([y, fogK], ri) => {
    const col = mix(c.far, c.haze, fogK);
    const r = makeRng(40 + ri);
    for (let x = -mx; x < w + mx; x += (45 + r() * 50) * S) {
      const th = (170 + r() * 220) * S * (1 - ri * 0.15);
      ctx.fillStyle = shade(col, -0.1); ctx.fillRect(x - 3 * S, h * y - th * 0.5, 6 * S, th * 0.6);
      const rx = (70 + r() * 70) * S;
      foliage(ctx, x, h * y - th * 0.55, rx, rx * (0.45 + r() * 0.2), { colors: [shade(col, -0.18), col, shade(col, 0.08), shade(col, 0.16)], rng: r, n: 110, leaf: 0.5 });
    }
    ctx.fillStyle = lin(ctx, 0, h * y - 80 * S, 0, h * y + 60 * S, [rgba(c.haze, 0), rgba(c.haze, 0.55), rgba(col, 1)]);
    ctx.fillRect(-mx, h * y - 80 * S, w + 2 * mx, h + my);
  };
  row(rows[0], 0); row(rows[1], 1);
  // cliff with waterfall (centre-left, upper part of the screen)
  const cx = w * 0.36, top = h * 0.1, bot = h * 0.5, cw = 120 * S;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(cx - cw * 1.6, bot);
  for (let i = 0; i <= 30; i++) {
    const u = i / 30;
    const edge = Math.pow(Math.abs(u - 0.5) * 2, 3);
    ctx.lineTo(cx - cw * 1.6 + u * cw * 3.2, top + edge * (bot - top) * 0.75 + fbm1(u * 6, 4, 4) * 26 * S);
  }
  ctx.lineTo(cx + cw * 1.6, bot); ctx.closePath();
  ctx.fillStyle = lin(ctx, cx - cw * 1.6, 0, cx + cw * 1.6, 0, [shade(c.rock, -0.55), shade(c.rock, -0.1), shade(c.rock, 0.05), shade(c.rock, -0.35), shade(c.rock, -0.6)]);
  ctx.fill();
  ctx.clip();
  // rock strata
  for (let i = 0; i < 22; i++) {
    const y = top + rng() * (bot - top);
    ctx.fillStyle = rgba(rng() < 0.5 ? '#000000' : '#ffffff', 0.08);
    ctx.beginPath(); ctx.ellipse(cx + (rng() - 0.5) * cw * 2.4, y, (40 + rng() * 80) * S, (4 + rng() * 6) * S, (rng() - 0.5) * 0.2, 0, TAU); ctx.fill();
  }
  texture(ctx, cx - cw * 1.7, top - 40 * S, cw * 3.4, bot - top + 40 * S, { alpha: 0.25, scale: 0.5, seed: 51 });
  // wet dark streak behind the fall
  ctx.fillStyle = lin(ctx, cx - 50 * S, 0, cx + 50 * S, 0, [rgba('#000', 0), rgba('#000', 0.35), rgba('#000', 0)]);
  ctx.fillRect(cx - 50 * S, top, 100 * S, bot - top);
  ctx.fillStyle = lin(ctx, 0, top, 0, bot, [rgba(c.haze, 0), rgba(c.haze, 0.35)]); ctx.fillRect(cx - cw * 2, top, cw * 4, bot - top);
  ctx.restore();
  // greenery draping over the top edge
  for (let i = 0; i < 9; i++) foliage(ctx, cx - cw * 1.2 + i * cw * 0.3, top + 6 * S + Math.pow(Math.abs(i / 8 - 0.5) * 2, 3) * (bot - top) * 0.75, (26 + rng() * 16) * S, (14 + rng() * 6) * S, { colors: [shade(c.mid, -0.2), c.mid, mix(c.mid, c.leaf[2], 0.5), c.leaf[3]], rng, n: 50, leaf: 0.8 });
  // moss & ferns on the cliff
  for (let i = 0; i < 10; i++) foliage(ctx, cx + (rng() < 0.5 ? -1 : 1) * (0.5 + rng() * 0.7) * cw, top + 60 * S + rng() * (bot - top - 80 * S), (14 + rng() * 18) * S, (8 + rng() * 8) * S, { colors: [shade(c.mid, -0.2), c.mid, mix(c.mid, c.leaf[2], 0.5), c.leaf[3]], rng, n: 40, leaf: 0.8 });
  g.st.fall = { x: cx, top: top + 14 * S, bot: bot - 8 * S, w: 44 * S };
  // pool at the base
  ctx.fillStyle = lin(ctx, 0, bot - 14 * S, 0, bot + 16 * S, g.boss ? ['#3a2a5a', '#120a1e'] : ['#a8e0d8', '#3a7a6a']);
  ctx.beginPath(); ctx.ellipse(cx, bot - 2 * S, cw * 1.1, 14 * S, 0, 0, TAU); ctx.fill();
  row(rows[2], 2);
}

function animFar(ctx, g, t, st) {
  const { w, h, S } = g;
  const c = P(g);
  const f = st.fall;
  if (f) {
    // water body
    ctx.save();
    ctx.beginPath(); ctx.moveTo(f.x - f.w * 0.5, f.top); ctx.lineTo(f.x + f.w * 0.5, f.top); ctx.lineTo(f.x + f.w * 0.75, f.bot); ctx.lineTo(f.x - f.w * 0.75, f.bot); ctx.closePath();
    ctx.fillStyle = lin(ctx, f.x - f.w, 0, f.x + f.w, 0, [rgba(c.water, 0.5), rgba(c.water, 0.9), rgba(c.water, 0.6), rgba(c.water, 0.85), rgba(c.water, 0.5)]);
    ctx.fill();
    ctx.clip();
    // falling streaks
    ctx.strokeStyle = rgba('#ffffff', 0.7); ctx.lineWidth = 1.5 * S;
    ctx.beginPath();
    for (let i = 0; i < 26; i++) {
      const x = f.x + ((i * 0.618) % 1 - 0.5) * f.w * 1.3;
      const len = (30 + (i * 37) % 50) * S;
      const y = f.top + ((t * 0.9 + i * 0.13) % 1) * (f.bot - f.top + len) - len;
      ctx.moveTo(x, y); ctx.lineTo(x + (x - f.x) * 0.02, y + len);
    }
    ctx.stroke();
    ctx.strokeStyle = rgba(g.boss ? '#3a1a5a' : '#6ab0c8', 0.4); ctx.lineWidth = 2 * S;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const x = f.x + ((i * 0.381) % 1 - 0.5) * f.w;
      const y = f.top + ((t * 0.7 + i * 0.29) % 1) * (f.bot - f.top);
      ctx.moveTo(x, y); ctx.lineTo(x, y + 20 * S);
    }
    ctx.stroke();
    ctx.restore();
    // lip highlight + splash mist
    glowEllipse(ctx, f.x, f.top, f.w * 0.7, 6 * S, '#ffffff', 0.6);
    for (let i = 0; i < 5; i++) {
      const life = (t * 0.25 + i / 5) % 1;
      drawSmoke(ctx, f.x + (i - 2) * 22 * S, f.bot - life * 50 * S, (30 + life * 50) * S, (1 - life) * 0.4, i + 60, g.boss ? '#a070d0' : '#ffffff');
    }
    // ripples
    ctx.strokeStyle = rgba('#ffffff', 0.35); ctx.lineWidth = 1.2 * S;
    for (let i = 0; i < 3; i++) { const r = ((t * 0.4 + i / 3) % 1); ctx.globalAlpha = 1 - r; ctx.beginPath(); ctx.ellipse(f.x, f.bot + 4 * S, f.w * (0.8 + r * 1.6), 4 * S * (1 + r), 0, 0, TAU); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
  // drifting mist layers
  for (let i = 0; i < 4; i++) {
    const x = ((i * 0.31 + t * 0.008 * (1 + i * 0.4)) % 1.4 - 0.2) * w;
    drawSmoke(ctx, x, h * (0.42 + (i % 2) * 0.08), 230 * S, 0.3, i + 70, c.haze);
  }
  if (g.boss) {
    const fl = flashLevel(st.boss);
    if (fl > 0.02) bolt(ctx, st.boss.boltX * w, -g.my, h * 0.4, makeRng(st.boss.boltSeed), 3 * S, '#f0d0ff', fl);
  }
}

// ---------------------------------------------------------------- mid: giant trees, idol, vines

function jungleTree(ctx, g, x, base, H, rng, flip) {
  const { S } = g;
  const c = P(g);
  const tw = H * 0.05;
  const bark = g.boss ? '#1a1418' : '#4a3a2a';
  // buttress roots
  for (let i = 0; i < 5; i++) {
    const d = (i - 2) * tw * 1.2;
    ctx.fillStyle = shade(bark, -0.15 - Math.abs(i - 2) * 0.1);
    ctx.beginPath(); ctx.moveTo(x + d * 0.2, base - H * 0.25); ctx.quadraticCurveTo(x + d * 0.6, base - H * 0.05, x + d * 2.4, base + 6 * S); ctx.lineTo(x + d * 0.4, base + 6 * S); ctx.fill();
  }
  ctx.fillStyle = lin(ctx, x - tw, 0, x + tw, 0, [shade(bark, -0.5), shade(bark, 0.2), bark, shade(bark, -0.6)]);
  ctx.beginPath(); ctx.moveTo(x - tw, base); ctx.lineTo(x - tw * 0.6, base - H); ctx.lineTo(x + tw * 0.6, base - H); ctx.lineTo(x + tw, base); ctx.fill();
  // moss & lichen patches + strangler fig lines
  ctx.strokeStyle = rgba(g.boss ? '#2a2030' : '#6a5a40', 0.7); ctx.lineWidth = 3 * S;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); let yy = base; ctx.moveTo(x - tw * 0.8 + i * tw * 0.5, yy); for (let k = 0; k < 8; k++) { yy -= H * 0.1; ctx.lineTo(x - tw * 0.8 + i * tw * 0.5 + Math.sin(k + i) * tw * 0.3, yy); } ctx.stroke(); }
  for (let i = 0; i < 10; i++) { ctx.fillStyle = rgba(c.leaf[2], 0.5); ellipse(ctx, x + (rng() - 0.5) * tw * 1.4, base - rng() * H, tw * 0.4, 6 * S); ctx.fill(); }
  // canopy masses
  for (let i = 0; i < 4; i++) foliage(ctx, x + (rng() - 0.5) * H * 0.4 + (flip ? -1 : 1) * H * 0.1, base - H * (0.95 + rng() * 0.15), H * (0.2 + rng() * 0.1), H * 0.13, { colors: [c.near, c.mid, c.leaf[2], c.leaf[3]], rng, n: 160, leaf: 0.7 });
  // bromeliads clinging to the trunk
  for (let i = 0; i < 3; i++) {
    const by = base - H * (0.35 + i * 0.18), bx = x + (i % 2 ? tw : -tw);
    for (let k = 0; k < 7; k++) {
      const a = -Math.PI / 2 + (k / 6 - 0.5) * 2.2;
      ctx.strokeStyle = mix(c.leaf[1], c.leaf[3], k / 7); ctx.lineWidth = 4 * S; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + Math.cos(a) * 14 * S, by + Math.sin(a) * 20 * S, bx + Math.cos(a) * 26 * S, by + Math.sin(a) * 16 * S + 8 * S); ctx.stroke();
    }
    ctx.fillStyle = g.boss ? '#5a1a3a' : '#ff3a5a'; ctx.beginPath(); ctx.arc(bx, by - 6 * S, 5 * S, 0, TAU); ctx.fill();
  }
}

function idol(ctx, g, x, base, s) {
  const { S, rng } = g;
  const c = P(g);
  const stone = g.boss ? '#3a3440' : '#8a8a74', stoneD = shade(stone, -0.45);
  // stepped base
  for (let i = 0; i < 3; i++) {
    const ww = (200 - i * 40) * s, hh = 30 * s;
    ctx.fillStyle = lin(ctx, 0, base - (i + 1) * hh, 0, base - i * hh, [shade(stone, 0.1), stoneD]);
    ctx.fillRect(x - ww / 2, base - (i + 1) * hh, ww, hh);
    ctx.strokeStyle = rgba('#000', 0.3); ctx.lineWidth = 1.5 * S;
    for (let bx = x - ww / 2; bx < x + ww / 2; bx += 30 * s) { ctx.beginPath(); ctx.moveTo(bx, base - (i + 1) * hh); ctx.lineTo(bx, base - i * hh); ctx.stroke(); }
  }
  // the head
  const hy = base - 90 * s, hw = 110 * s, hh = 150 * s;
  ctx.fillStyle = lin(ctx, x - hw / 2, 0, x + hw / 2, 0, [stoneD, shade(stone, 0.15), stone, stoneD]);
  rr(ctx, x - hw / 2, hy - hh, hw, hh, 12 * s); ctx.fill();
  // carved brow, eyes, nose, mouth
  ctx.fillStyle = stoneD;
  ctx.fillRect(x - hw * 0.42, hy - hh * 0.72, hw * 0.84, 10 * s);
  for (const ex of [-0.22, 0.22]) { ctx.beginPath(); ctx.ellipse(x + hw * ex, hy - hh * 0.58, 14 * s, 8 * s, 0, 0, TAU); ctx.fill(); }
  ctx.beginPath(); ctx.moveTo(x - 10 * s, hy - hh * 0.5); ctx.lineTo(x + 10 * s, hy - hh * 0.5); ctx.lineTo(x + 14 * s, hy - hh * 0.3); ctx.lineTo(x - 14 * s, hy - hh * 0.3); ctx.fill();
  ctx.fillRect(x - hw * 0.3, hy - hh * 0.2, hw * 0.6, 12 * s);
  for (let k = 0; k < 5; k++) { ctx.fillStyle = shade(stone, 0.1); ctx.fillRect(x - hw * 0.27 + k * hw * 0.12, hy - hh * 0.2, hw * 0.06, 8 * s); }
  // headdress
  ctx.fillStyle = stone;
  ctx.beginPath(); ctx.moveTo(x - hw * 0.6, hy - hh); ctx.lineTo(x, hy - hh - 40 * s); ctx.lineTo(x + hw * 0.6, hy - hh); ctx.fill();
  ctx.fillStyle = stoneD; ctx.beginPath(); ctx.arc(x, hy - hh - 12 * s, 8 * s, 0, TAU); ctx.fill();
  ctx.save(); rr(ctx, x - hw / 2, hy - hh, hw, hh, 12 * s); ctx.clip();
  texture(ctx, x - hw * 0.6, hy - hh - 40 * s, hw * 1.2, hh + 40 * s, { alpha: 0.4, scale: 0.5, seed: 55 });
  ctx.fillStyle = lin(ctx, 0, hy - hh, 0, hy, [rgba('#ffffff', 0.08), rgba('#000', 0.25)]); ctx.fillRect(x - hw, hy - hh, hw * 2, hh);
  ctx.restore();
  // overgrowth
  for (let i = 0; i < 8; i++) foliage(ctx, x + (rng() < 0.5 ? -1 : 1) * (70 + rng() * 40) * s, base - rng() * 140 * s, (16 + rng() * 22) * S, (10 + rng() * 10) * S, { colors: [c.near, c.mid, c.leaf[2], c.leaf[3]], rng, n: 40, leaf: 0.8 });
  ctx.strokeStyle = c.leaf[1]; ctx.lineWidth = 2 * S;
  for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x - hw * 0.5 + k * 8 * s, hy - hh); ctx.bezierCurveTo(x - hw * 0.4, hy - hh * 0.6, x - hw * 0.55, hy - hh * 0.3, x - hw * 0.45 + k * 5 * s, hy); ctx.stroke(); }
  g.st.idolEyes = [[x - hw * 0.22, hy - hh * 0.58], [x + hw * 0.22, hy - hh * 0.58]];
}

function buildMid(ctx, g) {
  const { w, h, S, rng } = g;
  const c = P(g);
  const base = h * 0.64;
  // ground: roots, leaf litter
  ctx.fillStyle = lin(ctx, 0, base - 20 * S, 0, h + g.my, [c.mid, shade(c.near, -0.3)]);
  ctx.beginPath(); ctx.moveTo(-g.mx, base);
  for (let x = -g.mx; x <= w + g.mx; x += 20 * S) ctx.lineTo(x, base - 10 * S + fbm1(x / (200 * S), 11) * 16 * S);
  ctx.lineTo(w + g.mx, h + g.my); ctx.lineTo(-g.mx, h + g.my); ctx.fill();
  idol(ctx, g, w * 0.66, base + 10 * S, S * 0.9);
  jungleTree(ctx, g, w * 0.08, base + 20 * S, 620 * S, rng, false);
  jungleTree(ctx, g, w * 0.92, base + 20 * S, 600 * S, rng, true);
  jungleTree(ctx, g, w * 0.21, base, 480 * S, rng, false);
  // undergrowth bushes along the base
  for (let i = 0; i < 22; i++) {
    const u = rng();
    foliage(ctx, (u * 1.1 - 0.05) * w, base + rng() * 30 * S, (40 + rng() * 50) * S, (20 + rng() * 20) * S, { colors: [c.near, c.mid, c.leaf[2], c.leaf[3]], rng, n: 70, leaf: 0.9 });
  }
  // branch for the macaws (left)
  g.st.perch = [w * 0.08 + 30 * S, h * 0.26];
  ctx.strokeStyle = g.boss ? '#1a1418' : '#4a3a2a'; ctx.lineWidth = 9 * S; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(w * 0.08, h * 0.3); ctx.quadraticCurveTo(w * 0.08 + 80 * S, h * 0.25, w * 0.08 + 170 * S, h * 0.27); ctx.stroke();
}

function macaw(ctx, x, y, s, t, ph, boss, flip) {
  ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -s : s, s);
  const bob = Math.sin(t * 1.6 + ph) > 0.85 ? -3 : 0;
  const red = boss ? '#3a0a1a' : '#e01a1a', blue = boss ? '#1a1030' : '#1a5ad8', yel = boss ? '#4a3a10' : '#ffd020';
  // tail
  ctx.fillStyle = red; ctx.beginPath(); ctx.moveTo(-2, 6); ctx.lineTo(4, 6); ctx.lineTo(-2, 58); ctx.lineTo(-8, 56); ctx.fill();
  ctx.fillStyle = blue; ctx.beginPath(); ctx.moveTo(2, 20); ctx.lineTo(-1, 60); ctx.lineTo(3, 60); ctx.fill();
  // body
  ctx.fillStyle = red; ctx.beginPath(); ctx.ellipse(0, -6, 9, 17, 0.15, 0, TAU); ctx.fill();
  // wing (yellow + blue bands); occasional stretch
  const flap = Math.max(0, Math.sin(t * 0.7 + ph * 3)) ** 20;
  ctx.save(); ctx.translate(4, -12); ctx.rotate(-flap * 1.2);
  ctx.fillStyle = yel; ctx.beginPath(); ctx.ellipse(2, 6, 6, 14, 0.2, 0, TAU); ctx.fill();
  ctx.fillStyle = blue; ctx.beginPath(); ctx.ellipse(3, 14, 5, 10, 0.25, 0, TAU); ctx.fill();
  ctx.restore();
  // head
  ctx.fillStyle = red; ctx.beginPath(); ctx.arc(-2, -24 + bob, 8, 0, TAU); ctx.fill();
  ctx.fillStyle = boss ? '#4a4050' : '#ffffff'; ctx.beginPath(); ctx.ellipse(-5, -24 + bob, 4, 5, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = boss ? '#ff2a2a' : '#1a1a1a'; ctx.beginPath(); ctx.arc(-5, -25 + bob, 1.6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2a2a2a'; ctx.beginPath(); ctx.moveTo(-9, -26 + bob); ctx.quadraticCurveTo(-17, -24 + bob, -12, -16 + bob); ctx.lineTo(-9, -20 + bob); ctx.fill();
  ctx.fillStyle = '#e8e0d0'; ctx.beginPath(); ctx.moveTo(-9, -27 + bob); ctx.quadraticCurveTo(-16, -27 + bob, -14, -20 + bob); ctx.lineTo(-10, -22 + bob); ctx.fill();
  ctx.restore();
}

function animMid(ctx, g, t, st) {
  const { w, h, S } = g;
  const c = P(g);
  // light shafts through the canopy
  for (let i = 0; i < 4; i++) {
    const k = 0.5 + 0.5 * Math.sin(t * 0.3 + i * 2.1);
    lightCone(ctx, w * (0.3 + i * 0.12), -g.my, 26 * S, 140 * S, h * 0.75, -0.12 + i * 0.03, c.ray, 0.06 + 0.06 * k);
  }
  // macaws on the perch
  if (st.perch) {
    const [px, py] = st.perch;
    macaw(ctx, px + 40 * S, py - 4 * S, S * 1.1, t, 0, g.boss, false);
    macaw(ctx, px + 100 * S, py, S * 1.05, t, 2.3, g.boss, true);
  }
  // idol eyes glow in boss mode, flicker of torches otherwise
  if (st.idolEyes) {
    for (const [x, y] of st.idolEyes) {
      if (g.boss) { glow(ctx, x, y, 26 * S, '#ff1a3a', 0.7 + 0.3 * Math.sin(t * 3)); glow(ctx, x, y, 8 * S, '#ffd0d0', 0.9); }
    }
  }
  // flying parrot crossing high up now and then
  const cyc = (t * 0.06) % 1;
  if (cyc < 0.35) {
    const u = cyc / 0.35;
    const x = -60 * S + u * (w + 120 * S), y = h * 0.12 + Math.sin(u * 5) * 20 * S;
    const flap = Math.sin(t * 14);
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = g.boss ? '#2a0a1a' : '#1aa04a';
    ctx.beginPath(); ctx.ellipse(0, 0, 14 * S, 5 * S, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-14 * S, 0); ctx.lineTo(-34 * S, 4 * S); ctx.lineTo(-14 * S, 3 * S); ctx.fill();
    ctx.fillStyle = g.boss ? '#3a1028' : '#30c060';
    ctx.beginPath(); ctx.moveTo(-4 * S, 0); ctx.lineTo(4 * S, -22 * S * flap); ctx.lineTo(10 * S, 0); ctx.fill();
    ctx.fillStyle = g.boss ? '#5a1a2a' : '#ffd020'; ctx.beginPath(); ctx.arc(14 * S, -2 * S, 4 * S, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // hanging vines (sway)
  for (const v of st.vines) {
    const x0 = v.x * w, len = v.len * h;
    const sway = Math.sin(t * 0.6 + v.ph) * 14 * S * (g.boss ? 1.8 : 1);
    ctx.strokeStyle = g.boss ? '#1a2018' : '#3a5a22'; ctx.lineWidth = 2.5 * S;
    ctx.beginPath(); ctx.moveTo(x0, -g.my); ctx.quadraticCurveTo(x0 + sway * 0.4, len * 0.5, x0 + sway, len); ctx.stroke();
    for (let k = 1; k < 12; k++) {
      const u = k / 12;
      const lx = x0 + sway * u * u, ly = -g.my + (len + g.my) * u;
      ctx.fillStyle = k % 2 ? c.leaf[2] : c.leaf[1];
      ctx.beginPath(); ctx.ellipse(lx + (k % 2 ? 6 : -6) * S, ly, 7 * S, 3.5 * S, k % 2 ? 0.5 : -0.5, 0, TAU); ctx.fill();
    }
  }
}

// ---------------------------------------------------------------- near: giant leaves (sway)

function leafSprite(kind, L, colors, rng, S) {
  const c = makeCanvas(L * 1.3, L * 2.2);
  const x = c.getContext('2d');
  const cx = L * 0.65, by = L * 2.15;
  x.translate(cx, by);
  if (kind === 'banana') {
    x.strokeStyle = colors[1]; x.lineWidth = L * 0.03;
    x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -L * 0.9); x.stroke();
    x.translate(0, -L * 0.9);
    x.fillStyle = lin(x, -L * 0.3, 0, L * 0.3, 0, [colors[1], colors[2], colors[1]]);
    x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(-L * 0.35, -L * 0.2, -L * 0.3, -L * 0.9, 0, -L * 1.2); x.bezierCurveTo(L * 0.3, -L * 0.9, L * 0.35, -L * 0.2, 0, 0); x.fill();
    x.strokeStyle = rgba(colors[0], 0.5); x.lineWidth = 1 * S;
    for (let k = 1; k < 22; k++) { const y = -k * L * 0.052; const ww = Math.sin(k / 22 * Math.PI) * L * 0.3; x.beginPath(); x.moveTo(0, y); x.lineTo(-ww, y + L * 0.06); x.moveTo(0, y); x.lineTo(ww, y + L * 0.06); x.stroke(); }
    // tears
    x.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 5; k++) { const y = -L * (0.2 + rng() * 0.8), sd = rng() < 0.5 ? -1 : 1; x.fillRect(sd < 0 ? -L * 0.4 : L * 0.05, y, L * 0.35, 1.5 * S); }
    x.globalCompositeOperation = 'source-over';
    x.strokeStyle = colors[3]; x.lineWidth = L * 0.012; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -L * 1.18); x.stroke();
  } else { // elephant ear
    x.strokeStyle = colors[1]; x.lineWidth = L * 0.035;
    x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(L * 0.05, -L * 0.5, 0, -L * 0.8); x.stroke();
    x.translate(0, -L * 0.8);
    x.fillStyle = rad(x, -L * 0.1, -L * 0.4, L * 0.05, 0, -L * 0.3, L * 0.6, [colors[3], colors[2], colors[1]]);
    x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(-L * 0.55, L * 0.05, -L * 0.6, -L * 0.7, 0, -L * 0.95); x.bezierCurveTo(L * 0.6, -L * 0.7, L * 0.55, L * 0.05, 0, 0); x.fill();
    x.strokeStyle = rgba(colors[3], 0.6); x.lineWidth = 1.5 * S;
    for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k / 6 - 0.5) * 2.2; x.beginPath(); x.moveTo(0, -L * 0.05); x.quadraticCurveTo(Math.cos(a) * L * 0.2, -L * 0.2 + Math.sin(a) * L * 0.2, Math.cos(a) * L * 0.45, -L * 0.4 + Math.sin(a) * L * 0.45); x.stroke(); }
  }
  return { c, ox: cx, oy: by };
}

function animNear(ctx, g, t, st) {
  const { w, h, S } = g;
  const c = P(g);
  const key = Math.round(S * 1000) + ':' + Math.round(w) + (g.boss ? 'b' : '');
  if (!st.leaves || st.leaves.key !== key) {
    const rng = makeRng(99);
    const k = Math.max(0.55, Math.min(1, w / (1400 * S)));
    const list = [];
    const add = (x, y, a, L, kind) => (L *= k, list.push({ ...leafSprite(kind, L, kind === 'ear' ? [shade(c.near, -0.3), c.near, c.mid, mix(c.mid, c.leaf[2], 0.5)] : [c.near, c.mid, c.leaf[2], c.leaf[3]], rng, S), x, y, a, ph: rng() * TAU }));
    add(-30 * S, h * 1.02, 0.5, 260 * S, 'banana');
    add(30 * S, h * 1.1, 0.2, 190 * S, 'ear');
    add(130 * S, h * 1.14, 0.75, 150 * S, 'ear');
    add(w + 30 * S, h * 1.02, -0.55, 270 * S, 'banana');
    add(w - 40 * S, h * 1.1, -0.2, 200 * S, 'ear');
    add(w - 140 * S, h * 1.14, -0.7, 150 * S, 'ear');
    st.leaves = { key, list };
  }
  const wind = g.boss ? 2 : 1;
  for (const l of st.leaves.list) {
    const a = l.a + (Math.sin(t * 0.8 + l.ph) * 0.03 + noise1(t * 0.6 + l.ph, 5) * 0.03) * wind;
    ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(a);
    ctx.drawImage(l.c, -l.ox, -l.oy);
    ctx.restore();
  }
}

function front(ctx, g, t, st) {
  const { w, h, S } = g;
  const c = P(g);
  for (const b of st.bugs) {
    const x = b.cx * w + Math.sin(t * 0.5 * b.sp + b.ph) * 70 * S + Math.sin(t * 2.1 + b.ph) * 10 * S;
    const y = b.cy * h + Math.cos(t * 0.37 * b.sp + b.ph) * 40 * S;
    const bl = 0.4 + 0.6 * Math.max(0, Math.sin(t * b.bl + b.ph * 2));
    glow(ctx, x, y, 12 * S, c.bug, 0.5 * bl);
    ctx.fillStyle = rgba('#ffffff', bl * 0.9); ctx.fillRect(x - 1 * S, y - 1 * S, 2 * S, 2 * S);
  }
  // soft mist creeping along the edges
  for (let i = 0; i < 2; i++) {
    const x = i ? w - 60 * S : 60 * S;
    drawSmoke(ctx, x + Math.sin(t * 0.2 + i) * 40 * S, h * 0.7, 220 * S, 0.12, 80 + i, c.haze);
  }
}

export default {
  id: 'jungle',
  base: '#123a22',
  palette: { felt: '#1e5a3a', rail: '#5a3a1e', accent: '#ff5a3a', light: '#e8ffb0', text: '#f0fff0' },
  bossPalette: { felt: '#241434', rail: '#140a10', accent: '#ff2a6a', light: '#d080ff', text: '#f4e4ff' },
  vignette: 0.55,
  vignetteCol: '#02100a',
  bossFx: { fogCol: '#2a1040', emberCol: '#ff3a8a' },
  init(rng) {
    return {
      vines: Array.from({ length: 7 }, (_, i) => ({ x: i < 4 ? 0.02 + i * 0.09 + rng() * 0.03 : 0.72 + (i - 4) * 0.1 + rng() * 0.03, len: 0.2 + rng() * 0.25, ph: rng() * TAU })),
      bugs: Array.from({ length: 18 }, () => { const x = rng(); return { cx: x < 0.5 ? 0.04 + x * 0.5 : 0.72 + (x - 0.5) * 0.5, cy: 0.2 + rng() * 0.5, sp: 0.5 + rng(), ph: rng() * TAU, bl: 1 + rng() * 2 }; }),
    };
  },
  layers: [
    { depth: 0.03, build: buildSky, bossTint: 0 },
    { depth: 0.14, build: buildFar, anim: animFar, bossTint: 0.2 },
    { depth: 0.35, build: buildMid, anim: animMid, bossTint: 0.2 },
    { depth: 0.8, anim: animNear },
  ],
  front,
};
void shadowBlob; void frond;
