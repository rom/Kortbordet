// The Lounge – a rooftop sky bar at night: floor-to-ceiling windows onto a
// glittering skyline with blinking aircraft lights, a backlit bar with
// bottles, a grand piano and saxophone, mood lighting and bokeh.

import {
  TAU, lin, rad, rr, ellipse, rgba, mix, shade, texture, glow, glowEllipse, lightCone, makeCanvas, makeRng,
  noise1, shadowBlob, flashLevel, bolt, stars, cloudSprite, foliage, frond,
} from './kit.js';

const N = { sky: ['#05061a', '#14183a', '#3a2a5a', '#a0506a', '#e8905a'], bld: '#0c0e1c', win: ['#ffd890', '#ffe8b8', '#a8d0ff', '#ffc070'], moodA: '#8a4aff', moodB: '#ffb050', wood: '#3a1e14', velvet: '#3a1a4a' };
const B = { sky: ['#050002', '#1a0206', '#4a0610', '#8a1414', '#d8401a'], bld: '#080204', win: ['#ff5a3a', '#ff8a5a', '#c02a2a', '#ff3a1a'], moodA: '#ff1a3a', moodB: '#ff6a1a', wood: '#1a0a08', velvet: '#3a0a14' };
const P = (g) => (g.boss ? B : N);
const HZ = 0.5;

function buildSky(ctx, g) {
  const { w, h, S, mx, my } = g;
  const c = P(g);
  ctx.fillStyle = lin(ctx, 0, -my, 0, h * HZ, c.sky);
  ctx.fillRect(-mx, -my, w + 2 * mx, h + 2 * my);
  stars(ctx, -mx, -my, w + 2 * mx, h * 0.3, 140, makeRng(3), '#ffffff');
  // moon with halo
  const mx2 = w * 0.8, my2 = h * 0.14;
  glow(ctx, mx2, my2, 160 * S, g.boss ? '#ff4a3a' : '#c8d0ff', 0.35, 'source-over');
  ctx.fillStyle = rad(ctx, mx2 - 8 * S, my2 - 8 * S, 2, mx2, my2, 34 * S, g.boss ? ['#ffb0a0', '#c03a2a'] : ['#ffffff', '#e8e4d8', '#b8b4a8']);
  ctx.beginPath(); ctx.arc(mx2, my2, 32 * S, 0, TAU); ctx.fill();
  ctx.fillStyle = rgba('#000', 0.08);
  for (const [ox, oy, r] of [[-10, -6, 8], [8, 8, 10], [10, -12, 5]]) { ctx.beginPath(); ctx.arc(mx2 + ox * S, my2 + oy * S, r * S, 0, TAU); ctx.fill(); }
}

function animSky(ctx, g, t, st) {
  const { w, h, S } = g;
  // airplane crossing with blinking nav lights
  const u = (t * 0.02) % 1;
  const px = -50 * S + u * (w + 100 * S), py = h * 0.1 + u * h * 0.05;
  const on = Math.sin(t * 6) > 0.7;
  ctx.fillStyle = rgba('#ffffff', 0.7); ctx.fillRect(px, py, 2 * S, 2 * S);
  if (on) { glow(ctx, px - 6 * S, py, 8 * S, '#ff3030', 0.9); glow(ctx, px + 6 * S, py, 8 * S, '#30ff60', 0.9); }
  // thin clouds drifting across the moon
  for (const cl of st.clouds) {
    const s = cl.s * S;
    const spr = cloudSprite(cl.seed, s, g.boss ? { top: '#5a1a1a', bottom: '#1a0404', n: 7 } : { top: '#4a4a7a', bottom: '#14143a', n: 7 });
    const span = w + spr.width * 2;
    const x = ((cl.x * span + t * cl.v * S * 3) % span) - spr.width;
    ctx.globalAlpha = 0.5; ctx.drawImage(spr, x, cl.y * h - spr.height * 0.6); ctx.globalAlpha = 1;
  }
  if (g.boss) {
    const f = flashLevel(st.boss);
    if (f > 0.02) bolt(ctx, st.boss.boltX * w, -g.my, h * 0.45, makeRng(st.boss.boltSeed), 3 * S, '#ffe0d0', f);
  }
}

// ---------------------------------------------------------------- skyline

function buildCity(ctx, g) {
  const { w, h, S, mx, rng } = g;
  const c = P(g);
  const hz = h * HZ;
  // city glow on the horizon
  glowEllipse(ctx, w * 0.5, hz, w * 0.9, h * 0.18, g.boss ? '#ff3a1a' : '#ff9a5a', 0.4, 'source-over');
  const blinks = [];
  const toggles = [];
  const layer = (depth, hmin, hmax, wmin, wmax, col, winA) => {
    let x = -mx - 20 * S;
    while (x < w + mx) {
      const bw = (wmin + rng() * (wmax - wmin)) * S, bh = (hmin + rng() * (hmax - hmin)) * S;
      const top = hz - bh;
      ctx.fillStyle = lin(ctx, 0, top, 0, hz, [shade(col, 0.12), col]);
      ctx.fillRect(x, top, bw, bh + 4 * S);
      // roof details
      const kind = rng();
      if (kind < 0.25) { ctx.fillRect(x + bw * 0.3, top - bh * 0.15, bw * 0.4, bh * 0.15); ctx.fillRect(x + bw * 0.48, top - bh * 0.3, bw * 0.04, bh * 0.15); blinks.push([x + bw * 0.5, top - bh * 0.3, rng() * TAU]); }
      else if (kind < 0.4) { ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x + bw / 2, top - bw * 0.6); ctx.lineTo(x + bw, top); ctx.fill(); blinks.push([x + bw / 2, top - bw * 0.6, rng() * TAU]); }
      else if (kind < 0.5) { ctx.fillRect(x + bw * 0.45, top - 30 * S, 2 * S, 30 * S); blinks.push([x + bw * 0.45 + 1 * S, top - 30 * S, rng() * TAU]); }
      // windows
      const ws = 4.5 * S * (0.6 + depth * 0.5), gap = ws * 1.1;
      for (let wy = top + gap; wy < hz - gap; wy += ws + gap) {
        for (let wx = x + gap; wx < x + bw - ws; wx += ws + gap) {
          if (rng() < winA) {
            const wc = rng.pick(c.win);
            ctx.fillStyle = rgba(wc, 0.55 + rng() * 0.45);
            ctx.fillRect(wx, wy, ws, ws * 1.2);
            if (rng() < 0.012) toggles.push([wx, wy, ws, wc, rng() * TAU]);
          }
        }
      }
      x += bw + rng() * 6 * S;
    }
  };
  layer(0.2, 80, 200, 30, 70, mix(c.bld, c.sky[3], 0.35), 0.12);
  ctx.fillStyle = rgba(c.sky[3], 0.25); ctx.fillRect(-mx, hz - 320 * S, w + 2 * mx, 330 * S);
  layer(0.5, 100, 300, 40, 90, mix(c.bld, c.sky[3], 0.15), 0.18);
  layer(1, 60, 200, 60, 120, c.bld, 0.26);
  // a landmark spire
  const sx = w * 0.42;
  ctx.fillStyle = lin(ctx, sx - 30 * S, 0, sx + 30 * S, 0, [shade(c.bld, 0.25), shade(c.bld, 0.05), c.bld]);
  ctx.beginPath(); ctx.moveTo(sx - 30 * S, hz); ctx.lineTo(sx - 14 * S, hz - 340 * S); ctx.lineTo(sx, hz - 440 * S); ctx.lineTo(sx + 14 * S, hz - 340 * S); ctx.lineTo(sx + 30 * S, hz); ctx.fill();
  for (let i = 0; i < 40; i++) { ctx.fillStyle = rgba(c.win[i % 4], 0.5); const u = i / 40; ctx.fillRect(sx - (28 - u * 14) * S + (i % 3) * 8 * S, hz - u * 330 * S, 3 * S, 4 * S); }
  ctx.fillStyle = rgba(c.moodA, 0.9); ctx.fillRect(sx - 14 * S, hz - 344 * S, 28 * S, 5 * S);
  glowEllipse(ctx, sx, hz - 342 * S, 50 * S, 14 * S, c.moodA, 0.6, 'lighter');
  blinks.push([sx, hz - 440 * S, 0]);
  // street haze
  ctx.fillStyle = lin(ctx, 0, hz - 60 * S, 0, hz + 10 * S, [rgba(c.sky[4], 0), rgba(c.sky[4], 0.35)]);
  ctx.fillRect(-mx, hz - 60 * S, w + 2 * mx, 70 * S);
  g.st.blinks = blinks; g.st.toggles = toggles;
}

function animCity(ctx, g, t, st) {
  const { S } = g;
  for (const [x, y, ph] of st.blinks || []) {
    const on = Math.sin(t * 2.2 + ph) > 0.6;
    if (on) { glow(ctx, x, y, 9 * S, '#ff2020', 0.9); ctx.fillStyle = '#ffd0d0'; ctx.fillRect(x - 1 * S, y - 1 * S, 2 * S, 2 * S); }
  }
  for (const [x, y, s, col, ph] of st.toggles || []) {
    const v = noise1(t * 0.15 + ph * 10, 3);
    ctx.fillStyle = v > 0 ? rgba(col, 0.95) : rgba('#05060c', 0.95);
    ctx.fillRect(x, y, s, s * 1.2);
  }
  if (g.boss) { // rolling blackouts
    const v = noise1(t * 0.8, 9);
    if (v > 0.55) { ctx.fillStyle = rgba('#000', (v - 0.55) * 1.4); ctx.fillRect(-g.mx, 0, g.w + 2 * g.mx, g.h * HZ + 4 * S); }
  }
}

// ---------------------------------------------------------------- interior

function buildInterior(ctx, g) {
  const { w, h, S, mx, my, rng } = g;
  const c = P(g);
  const X0 = -mx, X1 = w + mx, Y0 = -my, Y1 = h + my;
  const ceil = h * 0.06, floorY = h * 0.6;
  // ceiling
  ctx.fillStyle = lin(ctx, 0, Y0, 0, ceil, ['#050408', '#14101a']);
  ctx.fillRect(X0, Y0, X1 - X0, ceil - Y0);
  ctx.fillStyle = rgba(c.moodA, 0.5); ctx.fillRect(X0, ceil - 3 * S, X1 - X0, 3 * S);
  // window mullions (thin steel)
  ctx.fillStyle = '#0a0a10';
  for (let x = X0 + 10 * S; x < X1; x += 220 * S) ctx.fillRect(x, ceil, 6 * S, floorY - ceil);
  ctx.fillRect(X0, h * 0.42, X1 - X0, 4 * S);
  // glass reflections
  ctx.fillStyle = lin(ctx, 0, ceil, w, floorY, [rgba('#ffffff', 0.04), rgba('#ffffff', 0), rgba('#ffffff', 0.05), rgba('#ffffff', 0)]);
  ctx.fillRect(X0, ceil, X1 - X0, floorY - ceil);
  // low wall/railing under the glass + floor
  ctx.fillStyle = lin(ctx, 0, floorY - 40 * S, 0, floorY, ['#1a1420', '#0a080e']);
  ctx.fillRect(X0, floorY - 40 * S, X1 - X0, 40 * S);
  ctx.fillStyle = rgba(c.moodB, 0.6); ctx.fillRect(X0, floorY - 40 * S, X1 - X0, 2 * S);
  ctx.fillStyle = lin(ctx, 0, floorY, 0, Y1, ['#1a1218', '#08060a']);
  ctx.fillRect(X0, floorY, X1 - X0, Y1 - floorY);
  // polished floor reflection strips
  for (let i = 0; i < 10; i++) { ctx.fillStyle = rgba('#ffffff', 0.02); ctx.fillRect(X0, floorY + i * 30 * S, X1 - X0, 1.5 * S); }
  // recessed ceiling lights
  g.st.downlights = [];
  for (let x = w * 0.1; x < w; x += w * 0.2) { ctx.fillStyle = '#fff4d8'; ellipse(ctx, x, ceil - 6 * S, 14 * S, 3 * S); ctx.fill(); g.st.downlights.push([x, ceil - 4 * S]); }

  // ---- bar (right)
  const bx = Math.max(w * 0.68, w - 520 * S), bTop = h * 0.5;
  // back bar shelves with backlight
  const shX = bx + 30 * S, shW = X1 - shX, shY = h * 0.12, shH = bTop - shY - 30 * S;
  ctx.fillStyle = '#0a0608'; ctx.fillRect(shX - 10 * S, shY - 10 * S, shW + 20 * S, shH + 20 * S);
  ctx.fillStyle = lin(ctx, 0, shY, 0, shY + shH, [rgba(c.moodB, 0.9), rgba(c.moodA, 0.7)]);
  ctx.fillRect(shX, shY, shW, shH);
  g.st.barGlow = [shX + shW / 2, shY + shH / 2, shW, shH];
  const rows = 3;
  for (let r = 0; r < rows; r++) {
    const sy = shY + (r + 1) * shH / rows - 4 * S;
    ctx.fillStyle = rgba('#ffffff', 0.5); ctx.fillRect(shX, sy, shW, 3 * S);
    let x = shX + 8 * S;
    while (x < shX + shW - 20 * S) {
      const bw2 = (12 + rng() * 10) * S, bh2 = (40 + rng() * 34) * S;
      const col = rng.pick(['#2a6a3a', '#8a4a1a', '#c8c0a0', '#3a1a1a', '#1a3a6a', '#a02a2a', '#d8a030']);
      ctx.save(); ctx.globalAlpha = 0.92;
      ctx.fillStyle = lin(ctx, x, 0, x + bw2, 0, [shade(col, -0.5), col, shade(col, 0.4), shade(col, -0.3)]);
      ctx.beginPath(); ctx.moveTo(x, sy); ctx.lineTo(x, sy - bh2 * 0.62); ctx.quadraticCurveTo(x, sy - bh2 * 0.75, x + bw2 * 0.35, sy - bh2 * 0.8); ctx.lineTo(x + bw2 * 0.35, sy - bh2); ctx.lineTo(x + bw2 * 0.65, sy - bh2); ctx.lineTo(x + bw2 * 0.65, sy - bh2 * 0.8); ctx.quadraticCurveTo(x + bw2, sy - bh2 * 0.75, x + bw2, sy - bh2 * 0.62); ctx.lineTo(x + bw2, sy); ctx.fill();
      ctx.fillStyle = rgba('#f4ecd8', 0.85); ctx.fillRect(x + 2 * S, sy - bh2 * 0.45, bw2 - 4 * S, bh2 * 0.2);
      ctx.fillStyle = rgba('#ffffff', 0.5); ctx.fillRect(x + bw2 * 0.18, sy - bh2 * 0.6, 1.5 * S, bh2 * 0.5);
      ctx.restore();
      x += bw2 + 4 * S;
    }
  }
  // mirror sheen
  ctx.fillStyle = lin(ctx, shX, shY, shX + shW, shY + shH, [rgba('#fff', 0.1), rgba('#fff', 0), rgba('#fff', 0.06)]);
  ctx.fillRect(shX, shY, shW, shH);
  // counter
  ctx.fillStyle = lin(ctx, 0, bTop, 0, bTop + 14 * S, ['#3a3038', '#14101a']);
  ctx.fillRect(bx - 30 * S, bTop, X1 - bx + 30 * S, 14 * S);
  ctx.fillStyle = rgba('#ffffff', 0.25); ctx.fillRect(bx - 30 * S, bTop, X1 - bx + 30 * S, 2 * S);
  ctx.fillStyle = lin(ctx, 0, bTop + 14 * S, 0, Y1, [c.wood, shade(c.wood, -0.6)]);
  ctx.fillRect(bx - 20 * S, bTop + 14 * S, X1 - bx + 20 * S, Y1 - bTop);
  for (let x = bx - 20 * S; x < X1; x += 40 * S) { ctx.fillStyle = rgba('#000', 0.3); ctx.fillRect(x, bTop + 14 * S, 2 * S, Y1); }
  ctx.fillStyle = rgba(c.moodA, 0.8); ctx.fillRect(bx - 20 * S, bTop + 30 * S, X1 - bx + 20 * S, 2 * S); // LED strip
  // shaker and glasses on the counter
  const gx = bx + 40 * S;
  ctx.fillStyle = lin(ctx, gx - 8 * S, 0, gx + 8 * S, 0, ['#888', '#fff', '#888']);
  ctx.beginPath(); ctx.moveTo(gx - 9 * S, bTop); ctx.lineTo(gx - 7 * S, bTop - 36 * S); ctx.lineTo(gx + 7 * S, bTop - 36 * S); ctx.lineTo(gx + 9 * S, bTop); ctx.fill();
  ctx.fillRect(gx - 5 * S, bTop - 44 * S, 10 * S, 8 * S);
  for (let i = 0; i < 3; i++) {
    const x = gx + 40 * S + i * 30 * S;
    ctx.strokeStyle = rgba('#ffffff', 0.6); ctx.lineWidth = 1.2 * S;
    ctx.beginPath(); ctx.moveTo(x - 10 * S, bTop - 30 * S); ctx.lineTo(x, bTop - 16 * S); ctx.lineTo(x + 10 * S, bTop - 30 * S); ctx.moveTo(x, bTop - 16 * S); ctx.lineTo(x, bTop - 2 * S); ctx.moveTo(x - 6 * S, bTop - 1 * S); ctx.lineTo(x + 6 * S, bTop - 1 * S); ctx.stroke();
    ctx.fillStyle = rgba(['#ff6a8a', '#8af0ff', '#ffd060'][i], 0.7);
    ctx.beginPath(); ctx.moveTo(x - 8 * S, bTop - 28 * S); ctx.lineTo(x, bTop - 18 * S); ctx.lineTo(x + 8 * S, bTop - 28 * S); ctx.fill();
  }

  // ---- grand piano (left) with saxophone on a stand
  const px = w * 0.1, py = h * 0.58;
  shadowBlob(ctx, px + 60 * S, py + 6 * S, 170 * S, 16 * S, 0.6);
  ctx.fillStyle = '#060508';
  // body
  ctx.beginPath(); ctx.moveTo(px - 70 * S, py - 60 * S); ctx.lineTo(px + 150 * S, py - 60 * S); ctx.bezierCurveTo(px + 230 * S, py - 60 * S, px + 210 * S, py - 10 * S, px + 160 * S, py - 20 * S); ctx.lineTo(px - 70 * S, py - 20 * S); ctx.fill();
  ctx.fillRect(px - 70 * S, py - 20 * S, 220 * S, 14 * S);
  // open lid
  ctx.fillStyle = lin(ctx, px - 40 * S, py - 200 * S, px + 160 * S, py - 60 * S, ['#2a2430', '#0a080c']);
  ctx.beginPath(); ctx.moveTo(px - 50 * S, py - 62 * S); ctx.lineTo(px + 40 * S, py - 210 * S); ctx.quadraticCurveTo(px + 160 * S, py - 170 * S, px + 190 * S, py - 62 * S); ctx.fill();
  ctx.strokeStyle = '#1a1820'; ctx.lineWidth = 2 * S; ctx.beginPath(); ctx.moveTo(px + 60 * S, py - 62 * S); ctx.lineTo(px + 40 * S, py - 170 * S); ctx.stroke();
  ctx.strokeStyle = rgba('#ffffff', 0.25); ctx.lineWidth = 1.5 * S; ctx.beginPath(); ctx.moveTo(px - 46 * S, py - 64 * S); ctx.lineTo(px + 40 * S, py - 206 * S); ctx.stroke();
  // keyboard
  ctx.fillStyle = '#f4f0e8'; ctx.fillRect(px - 80 * S, py - 30 * S, 80 * S, 10 * S);
  ctx.fillStyle = '#111'; for (let k = 0; k < 14; k++) if (k % 7 !== 2 && k % 7 !== 6) ctx.fillRect(px - 78 * S + k * 5.6 * S, py - 30 * S, 3 * S, 6 * S);
  // legs
  ctx.fillStyle = '#060508'; for (const lx of [px - 60 * S, px + 130 * S]) ctx.fillRect(lx, py - 8 * S, 10 * S, 14 * S);
  // saxophone
  const sx = px + 250 * S, sy = py;
  ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 2 * S;
  ctx.beginPath(); ctx.moveTo(sx - 14 * S, sy); ctx.lineTo(sx, sy - 40 * S); ctx.lineTo(sx + 14 * S, sy); ctx.stroke();
  ctx.save(); ctx.translate(sx, sy - 40 * S);
  ctx.strokeStyle = lin(ctx, -10 * S, 0, 20 * S, 0, ['#8a6a1a', '#ffe08a', '#b08a2a']); ctx.lineWidth = 9 * S; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-4 * S, -90 * S); ctx.lineTo(0, -10 * S); ctx.quadraticCurveTo(4 * S, 14 * S, 20 * S, 4 * S); ctx.lineTo(24 * S, -14 * S); ctx.stroke();
  ctx.fillStyle = '#d8b050'; ctx.beginPath(); ctx.ellipse(26 * S, -18 * S, 9 * S, 5 * S, -0.3, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#d8b050'; ctx.lineWidth = 3 * S; ctx.beginPath(); ctx.moveTo(-4 * S, -90 * S); ctx.quadraticCurveTo(-6 * S, -104 * S, -18 * S, -102 * S); ctx.stroke();
  ctx.fillStyle = '#f4e0a0'; for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.arc(4 * S, -78 * S + k * 12 * S, 2 * S, 0, TAU); ctx.fill(); }
  ctx.restore();
  // mic stand
  const mx3 = px + 320 * S;
  ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 2.5 * S;
  ctx.beginPath(); ctx.moveTo(mx3, py); ctx.lineTo(mx3, py - 160 * S); ctx.moveTo(mx3 - 14 * S, py); ctx.lineTo(mx3 + 14 * S, py); ctx.stroke();
  ctx.fillStyle = lin(ctx, mx3 - 6 * S, 0, mx3 + 6 * S, 0, ['#666', '#eee', '#666']); ctx.beginPath(); ctx.ellipse(mx3, py - 168 * S, 6 * S, 10 * S, 0, 0, TAU); ctx.fill();
  g.st.spot = [mx3 - 40 * S, ceil];
  // tall kentia palm in a black planter (far left)
  const plx = w * 0.035, ply = floorY - 50 * S;
  const pr = makeRng(41);
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i / 8 - 0.5) * 2.2 + (pr() - 0.5) * 0.2;
    frond(ctx, plx, ply, a, (120 + pr() * 60) * S, { droop: 0.2 + Math.abs(a + Math.PI / 2) * 0.35, rng: pr, n: 18, leaf: 0.36, colors: g.boss ? ['#050405', '#120a10', '#1e141a'] : ['#0a1a10', '#1a3a22', '#3a5a32'], stem: '#1a2a18' });
  }
  ctx.fillStyle = lin(ctx, plx - 22 * S, 0, plx + 22 * S, 0, ['#0a0a0c', '#3a3a40', '#0a0a0c']);
  ctx.fillRect(plx - 22 * S, ply, 44 * S, 50 * S);
}

function animInterior(ctx, g, t, st) {
  const { w, h, S } = g;
  const c = P(g);
  const pulse = 0.75 + 0.25 * Math.sin(t * 0.8);
  // backlit bar glow
  if (st.barGlow) {
    const [x, y, bw] = st.barGlow;
    glowEllipse(ctx, x, y, bw * 0.8, 140 * S, c.moodB, 0.25 * pulse);
  }
  // downlight cones
  for (const [x, y] of st.downlights || []) {
    lightCone(ctx, x, y, 20 * S, 220 * S, h * 0.55, 0, g.boss ? '#ff6040' : '#ffe0b0', 0.12);
    glow(ctx, x, y, 24 * S, '#fff4d8', 0.6);
  }
  // stage spotlight on the mic, slowly breathing in colour
  if (st.spot) {
    const [x, y] = st.spot;
    const col = mix(c.moodA, c.moodB, 0.5 + 0.5 * Math.sin(t * 0.3));
    lightCone(ctx, x, y, 16 * S, 220 * S, h * 0.52, -0.12, col, 0.16);
  }
  // mood light wash along the floor and ceiling edges
  glowEllipse(ctx, w * 0.25, h * 0.6, w * 0.4, 60 * S, c.moodA, 0.18 * pulse);
  glowEllipse(ctx, w * 0.75, h * 0.06, w * 0.4, 40 * S, c.moodB, 0.15 * (1.5 - pulse));
  if (g.boss) {
    const f = flashLevel(st.boss);
    if (f > 0.02) { ctx.fillStyle = rgba('#ffd0c0', f * 0.12); ctx.fillRect(-g.mx, -g.my, w + 2 * g.mx, h + 2 * g.my); }
  }
}

// ---------------------------------------------------------------- near: armchair & cocktail, bar stools

function buildNear(ctx, g) {
  const { w, h, S } = g;
  const c = P(g);
  // velvet club armchair (bottom-left)
  const ax = 40 * S, ay = h * 0.97;
  shadowBlob(ctx, ax + 90 * S, ay, 160 * S, 16 * S, 0.6);
  ctx.fillStyle = lin(ctx, 0, ay - 230 * S, 0, ay, [shade(c.velvet, 0.25), c.velvet, shade(c.velvet, -0.5)]);
  rr(ctx, ax - 40 * S, ay - 230 * S, 200 * S, 200 * S, 60 * S); ctx.fill();
  ctx.fillStyle = lin(ctx, ax + 140 * S, 0, ax + 210 * S, 0, [shade(c.velvet, 0.1), shade(c.velvet, -0.4)]);
  rr(ctx, ax + 130 * S, ay - 150 * S, 80 * S, 150 * S, 34 * S); ctx.fill();
  // channel tufting
  ctx.strokeStyle = rgba('#000', 0.35); ctx.lineWidth = 3 * S;
  for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(ax - 40 * S + i * 40 * S, ay - 220 * S); ctx.lineTo(ax - 40 * S + i * 40 * S, ay - 60 * S); ctx.stroke(); }
  ctx.fillStyle = rgba('#ffffff', 0.08); ctx.fillRect(ax - 30 * S, ay - 226 * S, 180 * S, 10 * S);
  // side table with a martini + candle
  const tx = ax + 280 * S, ty = h * 0.86;
  ctx.fillStyle = '#0a080c'; ctx.fillRect(tx - 4 * S, ty, 8 * S, h);
  ctx.fillStyle = lin(ctx, tx - 50 * S, 0, tx + 50 * S, 0, ['#14101a', '#4a4050', '#14101a']);
  ellipse(ctx, tx, ty, 50 * S, 10 * S); ctx.fill();
  ctx.strokeStyle = rgba('#ffffff', 0.7); ctx.lineWidth = 1.5 * S;
  const mx2 = tx - 12 * S;
  ctx.beginPath(); ctx.moveTo(mx2 - 16 * S, ty - 50 * S); ctx.lineTo(mx2, ty - 30 * S); ctx.lineTo(mx2 + 16 * S, ty - 50 * S); ctx.moveTo(mx2, ty - 30 * S); ctx.lineTo(mx2, ty - 4 * S); ctx.moveTo(mx2 - 9 * S, ty - 3 * S); ctx.lineTo(mx2 + 9 * S, ty - 3 * S); ctx.stroke();
  ctx.fillStyle = rgba(g.boss ? '#c02020' : '#e8f0c8', 0.6);
  ctx.beginPath(); ctx.moveTo(mx2 - 13 * S, ty - 47 * S); ctx.lineTo(mx2, ty - 32 * S); ctx.lineTo(mx2 + 13 * S, ty - 47 * S); ctx.fill();
  ctx.fillStyle = '#5a8a2a'; ctx.beginPath(); ctx.arc(mx2 + 3 * S, ty - 40 * S, 3.5 * S, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#d8c8a0'; ctx.lineWidth = 1 * S; ctx.beginPath(); ctx.moveTo(mx2 + 3 * S, ty - 40 * S); ctx.lineTo(mx2 + 12 * S, ty - 56 * S); ctx.stroke();
  ctx.fillStyle = rgba('#ffffff', 0.25); ctx.fillRect(tx + 14 * S, ty - 22 * S, 14 * S, 20 * S); // candle glass
  g.st.candle = [tx + 21 * S, ty - 18 * S];
  // bar stools (right)
  for (const [x, s] of [[w - 260 * S, 1], [w - 90 * S, 1.1]]) {
    const y = h * 0.98;
    shadowBlob(ctx, x, y, 50 * S * s, 8 * S, 0.5);
    ctx.fillStyle = lin(ctx, x - 4 * S, 0, x + 4 * S, 0, ['#555', '#ddd', '#555']);
    ctx.fillRect(x - 3 * S * s, y - 170 * S * s, 6 * S * s, 170 * S * s);
    ctx.strokeStyle = '#999'; ctx.lineWidth = 3 * S * s; ctx.beginPath(); ctx.ellipse(x, y - 60 * S * s, 26 * S * s, 6 * S * s, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = lin(ctx, 0, y - 190 * S * s, 0, y - 166 * S * s, [shade(c.velvet, 0.3), shade(c.velvet, -0.4)]);
    rr(ctx, x - 36 * S * s, y - 192 * S * s, 72 * S * s, 24 * S * s, 12 * S * s); ctx.fill();
  }
}

function animNear(ctx, g, t, st) {
  const { S } = g;
  if (!st.candle) return;
  const [x, y] = st.candle;
  const fl = 0.8 + 0.2 * noise1(t * 7, 5);
  glow(ctx, x, y - 6 * S, 70 * S * fl, g.boss ? '#ff4a2a' : '#ffb860', 0.4);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = rgba('#ffe8a0', 0.9);
  ctx.beginPath(); ctx.moveTo(x - 2.5 * S, y); ctx.quadraticCurveTo(x - 2.5 * S, y - 6 * S, x + noise1(t * 3, 2) * S, y - 12 * S * fl); ctx.quadraticCurveTo(x + 2.5 * S, y - 6 * S, x + 2.5 * S, y); ctx.fill();
  ctx.restore();
}

function front(ctx, g, t, st) {
  const { w, h, S } = g;
  const c = P(g);
  // bokeh discs drifting slowly near the edges
  for (const b of st.bokeh) {
    const x = b.x * w + Math.sin(t * 0.1 * b.v + b.ph) * 40 * S;
    const y = b.y * h + Math.cos(t * 0.13 * b.v + b.ph) * 20 * S;
    const r = b.r * S;
    const a = 0.07 + 0.04 * Math.sin(t * 0.5 + b.ph);
    glow(ctx, x, y, r, b.k ? c.moodA : c.moodB, a * 1.6, 'lighter', 1);
  }
}

export default {
  id: 'lounge',
  base: '#05061a',
  palette: { felt: '#3a2a5a', rail: '#1a1218', accent: '#c89aff', light: '#ffd8a0', text: '#f4ecff' },
  bossPalette: { felt: '#4a0a1a', rail: '#0e0406', accent: '#ff2a3a', light: '#ff7a5a', text: '#ffe4e4' },
  vignette: 0.55,
  vignetteCol: '#02000a',
  bossFx: { fogCol: '#3a0812', emberCol: '#ff3a2a', indoor: true },
  init(rng) {
    return {
      clouds: Array.from({ length: 3 }, (_, i) => ({ x: rng(), y: 0.1 + rng() * 0.12, s: 60 + rng() * 40, v: 0.5 + rng(), seed: 500 + i })),
      bokeh: Array.from({ length: 14 }, () => { const x = rng(); return { x: x < 0.5 ? x * 0.4 : 0.8 + (x - 0.5) * 0.4, y: rng() * 0.9, r: 14 + rng() * 30, v: 0.5 + rng(), ph: rng() * TAU, k: rng() < 0.5 }; }),
    };
  },
  layers: [
    { depth: 0.02, build: buildSky, anim: animSky, bossTint: 0 },
    { depth: 0.08, build: buildCity, anim: animCity, bossTint: 0.1 },
    { depth: 0.3, build: buildInterior, anim: animInterior, bossTint: 0.25 },
    { depth: 0.8, build: buildNear, anim: animNear, bossTint: 0.2 },
  ],
  front,
};
void texture; void makeCanvas;
