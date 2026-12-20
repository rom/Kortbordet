// The Café – a cosy Swedish konditori at dusk: shop window onto a snowy
// street, chalkboard menu, pastry counter with prinsesstårta and kanelbullar,
// a chrome espresso machine hissing steam, pendant lamps.

import {
  TAU, lin, rad, rr, ellipse, rgba, mix, shade, texture, glow, glowEllipse, lightCone, wood, makeCanvas, makeRng,
  drawSmoke, noise1, shadowBlob, bevel, bolt, flashLevel, foliage,
} from './kit.js';

const N = { wall: '#e9dcc0', stripe: '#dccaa6', wood: '#5a3420', woodHi: '#8a5a34', street: '#1c2a44', snow: '#ffffff', lamp: '#ffc878' };
const B = { wall: '#3a2630', stripe: '#2e1c26', wood: '#2a1410', woodHi: '#4a2418', street: '#0c0612', snow: '#a8a0c0', lamp: '#ff6a4a' };
const P = (g) => (g.boss ? B : N);

const MENU = [['MENY', 0], ['Kaffe', '30:-'], ['Cappuccino', '38:-'], ['Kanelbulle', '28:-'], ['Prinsesstårta', '45:-'], ['Semla', '42:-'], ['Chokladboll', '18:-']];

function buildBack(ctx, g) {
  const { w, h, S, mx, my, rng } = g;
  const c = P(g);
  const X0 = -mx, X1 = w + mx, Y0 = -my, Y1 = h + my;
  const ceil = h * 0.05, wain = h * 0.56;
  // striped wallpaper
  ctx.fillStyle = c.wall; ctx.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
  for (let x = X0; x < X1; x += 36 * S) {
    ctx.fillStyle = c.stripe; ctx.fillRect(x, ceil, 14 * S, wain - ceil);
    ctx.fillStyle = rgba('#b08850', 0.25); ctx.fillRect(x + 16 * S, ceil, 2 * S, wain - ceil);
  }
  texture(ctx, X0, ceil, X1 - X0, wain - ceil, { alpha: 0.25, scale: 1.4, seed: 3 });
  ctx.fillStyle = lin(ctx, 0, ceil, 0, wain, [rgba('#3a1a08', 0.35), rgba('#3a1a08', 0), rgba('#3a1a08', 0.2)]);
  ctx.fillRect(X0, ceil, X1 - X0, wain - ceil);
  // ceiling with beams
  ctx.fillStyle = lin(ctx, 0, Y0, 0, ceil, [shade(c.wood, -0.5), c.wood]);
  ctx.fillRect(X0, Y0, X1 - X0, ceil - Y0);
  ctx.fillStyle = lin(ctx, 0, ceil - 6 * S, 0, ceil + 8 * S, [c.woodHi, shade(c.wood, -0.3)]);
  ctx.fillRect(X0, ceil - 4 * S, X1 - X0, 12 * S);
  // wainscot (beadboard)
  wood(ctx, X0, wain, X1 - X0, Y1 - wain, { base: g.boss ? '#2a3a34' : '#5e8a7a', rng, plank: 14 * S, vertical: true, grain: 0.1, seam: 0.25, vary: 0.04 });
  ctx.fillStyle = lin(ctx, 0, wain - 6 * S, 0, wain + 8 * S, ['#ffffff', g.boss ? '#5a6a64' : '#c8d8d0']);
  ctx.fillRect(X0, wain - 6 * S, X1 - X0, 12 * S);
  ctx.fillStyle = lin(ctx, 0, wain, 0, Y1, [rgba('#000', 0.1), rgba('#000', 0.55)]); ctx.fillRect(X0, wain, X1 - X0, Y1 - wain);

  // ---- shop window (left)
  const wx = w * 0.03, wy = h * 0.1, ww = Math.max(w * 0.3, 260 * S), wh = h * 0.47;
  g.st.win = { x: wx, y: wy, w: ww, h: wh };
  // street outside (dusk)
  ctx.save();
  ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip();
  ctx.fillStyle = lin(ctx, 0, wy, 0, wy + wh, g.boss ? ['#08020e', '#2a0a26', '#1a0614'] : ['#1a2a52', '#4a5a8a', '#c88a6a']);
  ctx.fillRect(wx, wy, ww, wh);
  // facades across the street
  const fy = wy + wh * 0.2;
  let bx = wx - 10 * S;
  const fcols = g.boss ? ['#2a1a24', '#1e1420', '#2a141c'] : ['#c8a060', '#a8584a', '#d8c098', '#7a8aa0', '#c07a4a'];
  while (bx < wx + ww) {
    const bw = (70 + rng() * 50) * S, top = fy + rng() * wh * 0.15;
    const fc = rng.pick(fcols);
    ctx.fillStyle = lin(ctx, 0, top, 0, wy + wh, [mix(fc, '#2a3050', 0.35), mix(fc, '#101020', 0.6)]);
    ctx.fillRect(bx, top, bw, wy + wh - top);
    // gable / roof
    ctx.fillStyle = mix(fc, '#101020', 0.7);
    ctx.beginPath(); ctx.moveTo(bx - 3 * S, top); ctx.lineTo(bx + bw / 2, top - 20 * S); ctx.lineTo(bx + bw + 3 * S, top); ctx.fill();
    // lit windows
    for (let yy = top + 12 * S; yy < wy + wh * 0.78; yy += 26 * S) {
      for (let xx = bx + 8 * S; xx < bx + bw - 14 * S; xx += 20 * S) {
        const lit = rng() < 0.55;
        ctx.fillStyle = lit ? (g.boss ? '#a03a2a' : rng.pick(['#ffd080', '#ffc060', '#ffe0a8'])) : '#20243a';
        ctx.fillRect(xx, yy, 10 * S, 15 * S);
        if (lit) glow(ctx, xx + 5 * S, yy + 7 * S, 16 * S, g.boss ? '#ff4020' : '#ffb050', 0.4);
      }
    }
    bx += bw;
  }
  // street level: snowy pavement and street lamp
  ctx.fillStyle = lin(ctx, 0, wy + wh * 0.8, 0, wy + wh, g.boss ? ['#1a1420', '#0a060c'] : ['#9aa0b8', '#d8dcec']);
  ctx.fillRect(wx, wy + wh * 0.8, ww, wh * 0.2);
  const lx = wx + ww * 0.7;
  ctx.fillStyle = '#14141c'; ctx.fillRect(lx - 2 * S, wy + wh * 0.25, 4 * S, wh * 0.6);
  ctx.beginPath(); ctx.moveTo(lx - 9 * S, wy + wh * 0.25); ctx.lineTo(lx + 9 * S, wy + wh * 0.25); ctx.lineTo(lx + 5 * S, wy + wh * 0.25 - 16 * S); ctx.lineTo(lx - 5 * S, wy + wh * 0.25 - 16 * S); ctx.fill();
  g.st.streetLamp = [lx, wy + wh * 0.25 - 6 * S];
  ctx.restore();
  // window frame: mullions + arched transom with mirrored gold lettering
  ctx.strokeStyle = '#f2ece0'; ctx.lineWidth = 8 * S;
  ctx.strokeRect(wx, wy, ww, wh);
  ctx.lineWidth = 5 * S;
  ctx.beginPath();
  ctx.moveTo(wx + ww / 2, wy + wh * 0.22); ctx.lineTo(wx + ww / 2, wy + wh);
  ctx.moveTo(wx, wy + wh * 0.22); ctx.lineTo(wx + ww, wy + wh * 0.22);
  ctx.stroke();
  ctx.save();
  ctx.translate(wx + ww / 2, wy + wh * 0.13);
  ctx.scale(-1, 1);
  ctx.font = `bold ${Math.round(26 * S)}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = rgba('#000', 0.4); ctx.fillText('KONDITORI', 2 * S, 2 * S);
  ctx.fillStyle = lin(ctx, 0, -14 * S, 0, 14 * S, ['#fff0b0', '#d0a040', '#8a6020']);
  ctx.fillText('KONDITORI', 0, 0);
  ctx.restore();
  // window sill with a little candle arch (adventsljusstake) and plants
  ctx.fillStyle = lin(ctx, 0, wy + wh, 0, wy + wh + 14 * S, ['#ffffff', '#b8b0a0']);
  ctx.fillRect(wx - 10 * S, wy + wh, ww + 20 * S, 12 * S);
  const ax = wx + ww * 0.25, ay = wy + wh;
  ctx.fillStyle = g.boss ? '#2a1a1a' : '#3a2a1a';
  ctx.beginPath(); ctx.moveTo(ax - 50 * S, ay); ctx.lineTo(ax - 40 * S, ay - 22 * S); ctx.lineTo(ax, ay - 44 * S); ctx.lineTo(ax + 40 * S, ay - 22 * S); ctx.lineTo(ax + 50 * S, ay); ctx.closePath(); ctx.fill();
  g.st.arch = [];
  for (let i = 0; i < 7; i++) {
    const u = i / 6 - 0.5;
    const cx = ax + u * 90 * S, cy = ay - 44 * S * (1 - Math.abs(u) * 1.6) - 4 * S;
    ctx.fillStyle = '#f4f0e0'; ctx.fillRect(cx - 2 * S, cy - 4 * S, 4 * S, 8 * S);
    g.st.arch.push([cx, cy - 6 * S]);
  }
  // cactus pot
  const px = wx + ww * 0.8;
  ctx.fillStyle = '#b8603a'; ctx.beginPath(); ctx.moveTo(px - 14 * S, ay - 22 * S); ctx.lineTo(px + 14 * S, ay - 22 * S); ctx.lineTo(px + 10 * S, ay); ctx.lineTo(px - 10 * S, ay); ctx.fill();
  foliage(ctx, px, ay - 36 * S, 22 * S, 18 * S, { colors: ['#1a3a1a', '#2e5a2a', '#5a8a3a', '#8ab45a'], rng, n: 50, leaf: 1.3 });

  // ---- chalkboard menu
  const bw = Math.min(260 * S, Math.max(w * 0.2, w < h ? w * 0.3 : 0)), bh = 262 * S;
  const cbx = Math.max(wx + ww + 40 * S, w * 0.4), cby = h * 0.12;
  bevel(ctx, cbx - 12 * S, cby - 12 * S, bw + 24 * S, bh + 24 * S, c.woodHi, 5 * S, 3 * S);
  ctx.fillStyle = lin(ctx, cbx, cby, cbx + bw, cby + bh, ['#2a3230', '#1a201e', '#242c2a']);
  ctx.fillRect(cbx, cby, bw, bh);
  texture(ctx, cbx, cby, bw, bh, { alpha: 0.25, scale: 0.6, seed: 8, op: 'screen' });
  ctx.fillStyle = rgba('#ffffff', 0.05);
  for (let i = 0; i < 8; i++) { ellipse(ctx, cbx + rng() * bw, cby + rng() * bh, 40 * S, 10 * S, rng()); ctx.fill(); } // smudges
  ctx.textBaseline = 'middle';
  const fz = Math.min(1, bw / (260 * S));
  MENU.forEach(([name, price], i) => {
    const y = cby + (30 + i * 31) * S * (i ? 1 : 1);
    if (i === 0) {
      ctx.font = `bold ${Math.round(28 * S * fz)}px "Comic Sans MS", "Segoe Print", cursive`;
      ctx.textAlign = 'center'; ctx.fillStyle = g.boss ? '#ff8a8a' : '#ffe8b0';
      ctx.fillText(g.boss ? 'MENY?!' : name, cbx + bw / 2, y);
      ctx.strokeStyle = rgba('#fff', 0.6); ctx.lineWidth = 1.5 * S;
      ctx.beginPath(); ctx.moveTo(cbx + bw * 0.25, y + 16 * S); ctx.quadraticCurveTo(cbx + bw / 2, y + 22 * S, cbx + bw * 0.75, y + 16 * S); ctx.stroke();
      return;
    }
    ctx.font = `${Math.round(17 * S * fz)}px "Comic Sans MS", "Segoe Print", cursive`;
    ctx.textAlign = 'left'; ctx.fillStyle = rgba('#f4f0e8', 0.88);
    ctx.fillText(name, cbx + 16 * S * fz, y);
    ctx.textAlign = 'right'; ctx.fillStyle = rgba(i % 2 ? '#ffd0e0' : '#c8f0d0', 0.9);
    ctx.fillText(price, cbx + bw - 16 * S * fz, y);
  });
  // chalk doodle: coffee cup
  ctx.strokeStyle = rgba('#fff', 0.7); ctx.lineWidth = 1.5 * S;
  const dx = cbx + bw / 2 - 6 * S, dy = cby + bh - 14 * S;
  ctx.beginPath(); ctx.moveTo(dx - 12 * S, dy - 8 * S); ctx.lineTo(dx - 9 * S, dy + 8 * S); ctx.lineTo(dx + 9 * S, dy + 8 * S); ctx.lineTo(dx + 12 * S, dy - 8 * S); ctx.closePath(); ctx.stroke();
  ctx.beginPath(); ctx.arc(dx + 14 * S, dy - 1 * S, 5 * S, -1.2, 1.2); ctx.stroke();
  for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(dx - 5 * S + k * 5 * S, dy - 12 * S); ctx.bezierCurveTo(dx - 9 * S + k * 5 * S, dy - 18 * S, dx - 1 * S + k * 5 * S, dy - 22 * S, dx - 5 * S + k * 5 * S, dy - 28 * S); ctx.stroke(); }

  // ---- wall clock
  const ckx = cbx + bw + 80 * S, cky = h * 0.16, ckr = 34 * S;
  g.st.clock = [ckx, cky, ckr];
  ctx.fillStyle = rgba('#000', 0.3); ctx.beginPath(); ctx.arc(ckx + 3 * S, cky + 5 * S, ckr + 6 * S, 0, TAU); ctx.fill();
  ctx.fillStyle = lin(ctx, ckx - ckr, cky - ckr, ckx + ckr, cky + ckr, ['#3a3a3a', '#101010']);
  ctx.beginPath(); ctx.arc(ckx, cky, ckr + 6 * S, 0, TAU); ctx.fill();
  ctx.fillStyle = rad(ctx, ckx - ckr * 0.3, cky - ckr * 0.3, 0, ckx, cky, ckr, ['#fffdf6', '#e8e0cc']);
  ctx.beginPath(); ctx.arc(ckx, cky, ckr, 0, TAU); ctx.fill();
  ctx.fillStyle = '#222';
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; ctx.fillRect(ckx + Math.cos(a) * ckr * 0.82 - 1.5 * S, cky + Math.sin(a) * ckr * 0.82 - 1.5 * S, 3 * S, 3 * S); }

  // ---- shelves behind the counter (right)
  const sx0 = Math.max(ckx + 60 * S, w * 0.64), sx1 = X1;
  for (const [k, sy] of [[0, h * 0.2], [1, h * 0.34]]) {
    ctx.fillStyle = rgba('#000', 0.25); ctx.fillRect(sx0, sy + 8 * S, sx1 - sx0, 10 * S);
    ctx.fillStyle = lin(ctx, 0, sy, 0, sy + 10 * S, [c.woodHi, c.wood]); ctx.fillRect(sx0, sy, sx1 - sx0, 10 * S);
    // jars, cups, tins, coffee bags
    let x = sx0 + 14 * S;
    while (x < sx1 - 40 * S) {
      const kind = rng.int(0, 3);
      if (kind === 0) { // glass jar with cookies / beans
        const jw = 30 * S, jh = 44 * S;
        ctx.fillStyle = rgba('#d8e8f0', 0.25); rr(ctx, x, sy - jh, jw, jh, 6 * S); ctx.fill();
        ctx.fillStyle = rng.pick(['#5a3018', '#c88a4a', '#e8c880', '#7a2a1a']);
        rr(ctx, x + 3 * S, sy - jh * 0.7, jw - 6 * S, jh * 0.68, 4 * S); ctx.fill();
        for (let i = 0; i < 8; i++) { ctx.fillStyle = rgba('#000', 0.2); ctx.beginPath(); ctx.arc(x + 6 * S + rng() * (jw - 12 * S), sy - rng() * jh * 0.6 - 4 * S, 3 * S, 0, TAU); ctx.fill(); }
        ctx.fillStyle = lin(ctx, x, 0, x + jw, 0, ['#8a6a3a', '#d8b878', '#8a6a3a']); ctx.fillRect(x - 1 * S, sy - jh - 7 * S, jw + 2 * S, 8 * S);
        ctx.fillStyle = rgba('#fff', 0.35); ctx.fillRect(x + 4 * S, sy - jh + 6 * S, 3 * S, jh - 12 * S);
        x += jw + 10 * S;
      } else if (kind === 1) { // stacked cups
        for (let i = 0; i < 3; i++) {
          const cy = sy - 14 * S - i * 12 * S;
          ctx.fillStyle = lin(ctx, x, 0, x + 26 * S, 0, ['#d8d0c0', '#ffffff', '#c8c0b0']);
          ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x + 26 * S, cy); ctx.lineTo(x + 22 * S, cy + 13 * S); ctx.lineTo(x + 4 * S, cy + 13 * S); ctx.fill();
          ctx.strokeStyle = rng.pick(['#3a6ab0', '#c03a3a', '#3a8a5a']); ctx.lineWidth = 2 * S;
          ctx.beginPath(); ctx.moveTo(x + 2 * S, cy + 4 * S); ctx.lineTo(x + 24 * S, cy + 4 * S); ctx.stroke();
        }
        x += 36 * S;
      } else if (kind === 2) { // coffee tin
        const tw = 28 * S, th = 38 * S, col = rng.pick(['#b8282a', '#1a4a8a', '#e8b020', '#2a6a3a']);
        ctx.fillStyle = lin(ctx, x, 0, x + tw, 0, [shade(col, -0.3), shade(col, 0.3), col, shade(col, -0.4)]);
        ctx.fillRect(x, sy - th, tw, th);
        ctx.fillStyle = '#f4e8c8'; ctx.fillRect(x + 3 * S, sy - th * 0.65, tw - 6 * S, th * 0.3);
        ctx.fillStyle = lin(ctx, x, 0, x + tw, 0, ['#888', '#eee', '#888']); ctx.fillRect(x, sy - th - 3 * S, tw, 4 * S);
        x += tw + 8 * S;
      } else { // bag of beans
        const bw2 = 34 * S, bh2 = 52 * S;
        ctx.fillStyle = lin(ctx, x, 0, x + bw2, 0, ['#8a6a48', '#c8a478', '#7a5a38']);
        ctx.beginPath(); ctx.moveTo(x, sy); ctx.lineTo(x + 3 * S, sy - bh2); ctx.lineTo(x + bw2 - 3 * S, sy - bh2); ctx.lineTo(x + bw2, sy); ctx.fill();
        ctx.fillStyle = '#2a1a10'; ctx.font = `bold ${Math.round(9 * S)}px Georgia`; ctx.textAlign = 'center';
        ctx.fillText(k ? 'MÖRKROST' : 'BRYGG', x + bw2 / 2, sy - bh2 * 0.45);
        x += bw2 + 10 * S;
      }
    }
  }
  // depth shade
  ctx.fillStyle = lin(ctx, X0, 0, X1, 0, [rgba('#1a0a00', 0.3), rgba('#000', 0), rgba('#000', 0), rgba('#1a0a00', 0.3)]);
  ctx.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
}

function animBack(ctx, g, t, st) {
  const { S } = g;
  const win = st.win;
  if (win) {
    ctx.save();
    ctx.beginPath(); ctx.rect(win.x, win.y, win.w, win.h); ctx.clip();
    const f = flashLevel(st.boss);
    if (f > 0.02) {
      ctx.fillStyle = rgba('#c8b0ff', f * 0.6); ctx.fillRect(win.x, win.y, win.w, win.h);
      bolt(ctx, win.x + win.w * st.boss.boltX, win.y, win.h * 0.6, makeRng(st.boss.boltSeed), 2 * S, '#efe6ff', f);
    }
    // street lamp halo
    if (st.streetLamp) glow(ctx, st.streetLamp[0], st.streetLamp[1], 70 * S, g.boss ? '#ff5a3a' : '#ffd890', 0.7 + 0.1 * Math.sin(t * 3));
    // pedestrians walking by (silhouettes, some with umbrellas)
    for (const p of st.people) {
      const span = win.w + 80 * S;
      const x = win.x - 40 * S + ((p.x * span + t * p.v * 30 * S * p.dir + span * 10) % span);
      const y = win.y + win.h * 0.97;
      const step = Math.sin(t * p.v * 6 + p.ph);
      const s = 1.15 * S * p.s;
      ctx.fillStyle = g.boss ? '#050208' : '#141420';
      // legs
      ctx.save(); ctx.translate(x, y);
      ctx.fillRect(-5 * s + step * 4 * s, -40 * s, 5 * s, 40 * s);
      ctx.fillRect(1 * s - step * 4 * s, -40 * s, 5 * s, 40 * s);
      // coat
      ctx.beginPath(); ctx.moveTo(-11 * s, -36 * s); ctx.lineTo(11 * s, -36 * s); ctx.lineTo(8 * s, -82 * s); ctx.lineTo(-8 * s, -82 * s); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -90 * s, 8 * s, 0, TAU); ctx.fill();
      if (p.umb) {
        ctx.fillStyle = g.boss ? '#1a0408' : p.umbCol;
        ctx.beginPath(); ctx.moveTo(-30 * s, -100 * s); ctx.quadraticCurveTo(0, -140 * s, 30 * s, -100 * s); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5 * s; ctx.beginPath(); ctx.moveTo(0, -120 * s); ctx.lineTo(0, -70 * s); ctx.stroke();
      } else {
        ctx.fillStyle = g.boss ? '#050208' : '#2a1a2a'; // woolly hat
        ctx.beginPath(); ctx.arc(0, -94 * s, 8.5 * s, Math.PI, 0); ctx.fill();
      }
      ctx.restore();
    }
    // snow (or rain in boss mode)
    if (g.boss) {
      ctx.strokeStyle = rgba('#b0a8d0', 0.4); ctx.lineWidth = 1 * S;
      ctx.beginPath();
      for (const fl of st.snow) { const y = win.y + ((fl.y + t * 0.9 * fl.v) % 1) * win.h, x = win.x + fl.x * win.w; ctx.moveTo(x, y); ctx.lineTo(x - 3 * S, y + 16 * S); }
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (const fl of st.snow) {
        const y = win.y + ((fl.y + t * 0.05 * fl.v) % 1) * win.h;
        const x = win.x + ((fl.x + Math.sin(t * 0.8 + fl.ph) * 0.01) % 1) * win.w;
        ctx.beginPath(); ctx.arc(x, y, fl.r * S, 0, TAU); ctx.fill();
      }
    }
    // condensation at the bottom of the glass
    ctx.fillStyle = lin(ctx, 0, win.y + win.h * 0.75, 0, win.y + win.h, [rgba('#ffffff', 0), rgba('#ffffff', 0.18)]);
    ctx.fillRect(win.x, win.y + win.h * 0.75, win.w, win.h * 0.25);
    // glass reflection
    ctx.fillStyle = lin(ctx, win.x, win.y, win.x + win.w, win.y + win.h, [rgba('#fff', 0.08), rgba('#fff', 0), rgba('#fff', 0.05), rgba('#fff', 0)]);
    ctx.fillRect(win.x, win.y, win.w, win.h);
    ctx.restore();
  }
  // advent candles
  for (const [x, y] of st.arch || []) glow(ctx, x, y, 14 * S, g.boss ? '#ff5a3a' : '#ffd890', 0.7 + 0.2 * noise1(t * 6 + x, 1));
  // clock hands
  if (st.clock) {
    const [cx, cy, r] = st.clock;
    const secs = t + 14 * 3600 + 20 * 60;
    const hand = (a, len, wd, col) => { ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(a) * len, cy - Math.cos(a) * len); ctx.stroke(); };
    const k = g.boss ? 30 : 1; // boss: time races
    hand((secs * k / 43200) * TAU, r * 0.5, 3 * S, '#222');
    hand((secs * k / 3600) * TAU, r * 0.75, 2 * S, '#222');
    hand((Math.floor(secs * k) / 60) * TAU, r * 0.82, 1 * S, '#b02020');
    ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(cx, cy, 2.5 * S, 0, TAU); ctx.fill();
  }
}

// ---------------------------------------------------------- lamps (mid)

function animLamps(ctx, g, t, st) {
  const { w, h, S } = g;
  const c = P(g);
  const wEnd = st.win ? st.win.x + st.win.w : w * 0.33;
  const xs = [[(wEnd + Math.max(wEnd + 40 * S, w * 0.4)) / 2, 0.15], [w * 0.8, 0.09]];
  xs.forEach(([x0, L], i) => {
    const len = h * L;
    const a = Math.sin(t * 0.6 + i * 1.9) * 0.015;
    const x = x0 + Math.sin(a) * len, y = -g.my + Math.cos(a) * (len + g.my);
    ctx.strokeStyle = '#1a1410'; ctx.lineWidth = 1.5 * S;
    ctx.beginPath(); ctx.moveTo(x0, -g.my); ctx.lineTo(x, y); ctx.stroke();
    const flick = g.boss ? (noise1(t * 9, i) > 0.55 ? 0.25 : 1) : 1;
    // light pool
    lightCone(ctx, x, y + 26 * S, 50 * S, 360 * S, h * 0.6, 0, c.lamp, 0.12 * flick);
    glow(ctx, x, y + 34 * S, 180 * S, c.lamp, 0.32 * flick);
    // shade (enamel dome)
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = lin(ctx, -40 * S, 0, 40 * S, 0, g.boss ? ['#1a1a1a', '#4a3030', '#1a1a1a'] : ['#2a5a48', '#5a9a80', '#2a5a48']);
    ctx.beginPath(); ctx.moveTo(-6 * S, 0); ctx.lineTo(6 * S, 0); ctx.bezierCurveTo(20 * S, 4 * S, 40 * S, 18 * S, 42 * S, 30 * S); ctx.lineTo(-42 * S, 30 * S); ctx.bezierCurveTo(-40 * S, 18 * S, -20 * S, 4 * S, -6 * S, 0); ctx.fill();
    ctx.fillStyle = rgba('#fff', 0.25); ctx.beginPath(); ctx.ellipse(-14 * S, 12 * S, 10 * S, 4 * S, -0.4, 0, TAU); ctx.fill();
    ctx.fillStyle = lin(ctx, 0, 28 * S, 0, 34 * S, ['#ffffff', c.lamp]);
    ellipse(ctx, 0, 30 * S, 41 * S, 5 * S); ctx.fill();
    glow(ctx, 0, 32 * S, 40 * S, '#fff4d0', 0.8 * flick);
    ctx.restore();
  });
}

// ---------------------------------------------------------- counter (near-mid)

function cake(ctx, kind, x, y, S, rng) {
  if (kind === 'prinsess') {
    ctx.fillStyle = '#f4e8c8'; ctx.fillRect(x - 26 * S, y - 6 * S, 52 * S, 6 * S);
    ctx.fillStyle = rad(ctx, x - 10 * S, y - 30 * S, 2 * S, x, y - 10 * S, 34 * S, ['#d8f0b8', '#8ac070', '#4a8a40']);
    ctx.beginPath(); ctx.ellipse(x, y - 6 * S, 26 * S, 26 * S, 0, Math.PI, 0); ctx.fill();
    // powdered sugar
    ctx.fillStyle = rgba('#ffffff', 0.35); ctx.beginPath(); ctx.ellipse(x - 4 * S, y - 22 * S, 14 * S, 8 * S, 0, 0, TAU); ctx.fill();
    // marzipan rose
    ctx.fillStyle = '#e86a8a'; ctx.beginPath(); ctx.arc(x, y - 32 * S, 5 * S, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#b03a5a'; ctx.lineWidth = 1 * S; ctx.beginPath(); ctx.arc(x, y - 32 * S, 3 * S, 0, 5); ctx.stroke();
    ctx.fillStyle = '#4a8a3a'; ellipse(ctx, x + 6 * S, y - 29 * S, 4 * S, 2 * S, 0.5); ctx.fill();
  } else if (kind === 'bulle') {
    for (let i = 0; i < 3; i++) {
      const bx = x + (i - 1) * 18 * S, by = y - 7 * S - (i === 1 ? 5 * S : 0);
      ctx.fillStyle = rad(ctx, bx - 3 * S, by - 4 * S, 1, bx, by, 11 * S, ['#e8a858', '#b8642a', '#7a3a14']);
      ctx.beginPath(); ctx.arc(bx, by, 10 * S, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba('#4a2008', 0.7); ctx.lineWidth = 1.5 * S;
      ctx.beginPath(); for (let a = 0; a < 10; a += 0.3) { const r = a * 0.9 * S; ctx.lineTo(bx + Math.cos(a) * r, by + Math.sin(a) * r * 0.8); } ctx.stroke();
      ctx.fillStyle = '#ffffff'; for (let k = 0; k < 6; k++) ctx.fillRect(bx + (rng() - 0.5) * 12 * S, by + (rng() - 0.7) * 10 * S, 2 * S, 1.5 * S); // pearl sugar
    }
  } else if (kind === 'semla') {
    for (let i = 0; i < 2; i++) {
      const bx = x + (i - 0.5) * 26 * S, by = y;
      ctx.fillStyle = rad(ctx, bx, by - 8 * S, 1, bx, by - 6 * S, 13 * S, ['#e8b878', '#b87a3a']);
      ctx.beginPath(); ctx.ellipse(bx, by - 6 * S, 12 * S, 7 * S, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fffaf0';
      for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.arc(bx + (k - 3) * 3 * S, by - 14 * S - Math.sin(k) * 2 * S, 5 * S, 0, TAU); ctx.fill(); }
      ctx.fillStyle = rad(ctx, bx, by - 24 * S, 1, bx, by - 20 * S, 11 * S, ['#f4c888', '#c88a48']);
      ctx.beginPath(); ctx.ellipse(bx, by - 21 * S, 10 * S, 6 * S, -0.1, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#ffffff', 0.8); ctx.beginPath(); ctx.ellipse(bx, by - 24 * S, 7 * S, 3 * S, 0, 0, TAU); ctx.fill();
    }
  } else { // chokladbollar
    for (let i = 0; i < 4; i++) {
      const bx = x + (i - 1.5) * 13 * S, by = y - 6 * S - (i % 2) * 8 * S;
      ctx.fillStyle = rad(ctx, bx - 2 * S, by - 2 * S, 1, bx, by, 7 * S, ['#8a5a3a', '#4a2414', '#2a1008']);
      ctx.beginPath(); ctx.arc(bx, by, 6.5 * S, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; for (let k = 0; k < 10; k++) ctx.fillRect(bx + (rng() - 0.5) * 11 * S, by + (rng() - 0.5) * 11 * S, 1.2 * S, 1.2 * S);
    }
  }
}

function buildCounter(ctx, g) {
  const { w, h, S, mx, rng } = g;
  const c = P(g);
  const x0 = Math.max(w * 0.66, w - 520 * S), x1 = w + mx;
  const top = h * 0.5;
  // espresso machine on the back counter
  const ex = x0 + (x1 - x0) * 0.62, ey = top - 4 * S;
  g.st.espresso = [ex, ey];
  ctx.save();
  ctx.translate(ex, ey);
  shadowBlob(ctx, 0, 0, 110 * S, 10 * S, 0.5);
  ctx.fillStyle = lin(ctx, -90 * S, 0, 90 * S, 0, ['#6a6a6a', '#f4f4f4', '#9a9a9a', '#ffffff', '#5a5a5a']);
  rr(ctx, -90 * S, -110 * S, 180 * S, 110 * S, 8 * S); ctx.fill();
  ctx.fillStyle = g.boss ? '#5a0a0a' : '#b8201a';
  rr(ctx, -84 * S, -96 * S, 168 * S, 40 * S, 5 * S); ctx.fill();
  ctx.fillStyle = rgba('#fff', 0.35); ctx.fillRect(-80 * S, -94 * S, 160 * S, 6 * S);
  ctx.fillStyle = '#f4e8c8'; ctx.font = `italic bold ${Math.round(14 * S)}px Georgia`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('Espresso', 0, -76 * S);
  // pressure gauges
  for (const gx of [-50 * S, 50 * S]) {
    ctx.fillStyle = lin(ctx, gx - 12 * S, 0, gx + 12 * S, 0, ['#888', '#fff', '#888']);
    ctx.beginPath(); ctx.arc(gx, -122 * S, 13 * S, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fffdf0'; ctx.beginPath(); ctx.arc(gx, -122 * S, 10 * S, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#b01a1a'; ctx.lineWidth = 1.5 * S; ctx.beginPath(); ctx.moveTo(gx, -122 * S); ctx.lineTo(gx + 6 * S, -127 * S); ctx.stroke();
  }
  // cup warmer top with cups
  ctx.fillStyle = '#888'; ctx.fillRect(-90 * S, -114 * S, 180 * S, 4 * S);
  for (let i = 0; i < 4; i++) {
    const cx = -30 * S + i * 20 * S;
    ctx.fillStyle = lin(ctx, cx - 8 * S, 0, cx + 8 * S, 0, ['#d8d0c0', '#ffffff', '#c8c0b0']);
    ctx.beginPath(); ctx.moveTo(cx - 8 * S, -114 * S); ctx.lineTo(cx + 8 * S, -114 * S); ctx.lineTo(cx + 6 * S, -126 * S); ctx.lineTo(cx - 6 * S, -126 * S); ctx.fill();
  }
  // group heads + portafilters
  for (const gx of [-45 * S, 45 * S]) {
    ctx.fillStyle = lin(ctx, gx - 14 * S, 0, gx + 14 * S, 0, ['#777', '#eee', '#777']);
    ctx.fillRect(gx - 12 * S, -56 * S, 24 * S, 14 * S);
    ctx.fillStyle = '#1a1a1a'; rr(ctx, gx - 4 * S, -44 * S, 46 * S * Math.sign(gx), 7 * S, 3 * S); ctx.fill();
    ctx.fillStyle = lin(ctx, 0, -40 * S, 0, -12 * S, ['#ffffff', '#d8d0c0']);
    ctx.beginPath(); ctx.moveTo(gx - 9 * S, -30 * S); ctx.lineTo(gx + 9 * S, -30 * S); ctx.lineTo(gx + 7 * S, -14 * S); ctx.lineTo(gx - 7 * S, -14 * S); ctx.fill();
  }
  // steam wand
  ctx.strokeStyle = lin(ctx, 0, -60 * S, 0, 0, ['#ddd', '#888']); ctx.lineWidth = 4 * S;
  ctx.beginPath(); ctx.moveTo(84 * S, -60 * S); ctx.quadraticCurveTo(104 * S, -50 * S, 100 * S, -16 * S); ctx.stroke();
  g.st.wand = [ex + 100 * S, ey - 14 * S];
  ctx.restore();
  // grinder
  const gx = x0 + (x1 - x0) * 0.2;
  ctx.fillStyle = '#2a2a2a'; rr(ctx, gx - 22 * S, top - 80 * S, 44 * S, 76 * S, 6 * S); ctx.fill();
  ctx.fillStyle = rgba('#5a3010', 0.7); ctx.beginPath(); ctx.moveTo(gx - 26 * S, top - 80 * S); ctx.lineTo(gx + 26 * S, top - 80 * S); ctx.lineTo(gx + 18 * S, top - 130 * S); ctx.lineTo(gx - 18 * S, top - 130 * S); ctx.fill();
  ctx.fillStyle = rgba('#fff', 0.25); ctx.fillRect(gx - 14 * S, top - 125 * S, 5 * S, 40 * S);
  // counter top + glass display case
  ctx.fillStyle = lin(ctx, 0, top - 6 * S, 0, top + 8 * S, ['#f8f4ec', '#c8c0b4']);
  ctx.fillRect(x0 - 20 * S, top - 6 * S, x1 - x0 + 20 * S, 12 * S);
  const caseTop = top + 6 * S, caseH = h * 0.22;
  ctx.fillStyle = lin(ctx, 0, caseTop, 0, caseTop + caseH, [c.woodHi, c.wood, shade(c.wood, -0.4)]);
  ctx.fillRect(x0 - 20 * S, caseTop, x1 - x0 + 20 * S, caseH + 200 * S);
  // display window in the front panel
  const dx0 = x0, dy0 = caseTop + 8 * S, dh = caseH * 0.62;
  ctx.fillStyle = lin(ctx, 0, dy0, 0, dy0 + dh, g.boss ? ['#3a2a2a', '#1a0e0e'] : ['#fff6e4', '#e8d4b0']);
  ctx.fillRect(dx0, dy0, x1 - dx0, dh);
  glowEllipse(ctx, dx0 + (x1 - dx0) / 2, dy0, (x1 - dx0) * 0.6, dh * 0.5, '#fff0d0', 0.6, 'source-over');
  // two glass shelves of pastries
  const kinds = ['prinsess', 'bulle', 'semla', 'boll'];
  for (const [row, sy] of [[0, dy0 + dh * 0.48], [1, dy0 + dh * 0.95]]) {
    ctx.fillStyle = rgba('#ffffff', 0.5); ctx.fillRect(dx0, sy, x1 - dx0, 2 * S);
    let k = row * 2;
    for (let x = dx0 + 40 * S; x < x1 - 30 * S; x += 78 * S) {
      // plate
      ctx.fillStyle = '#ffffff'; ellipse(ctx, x, sy - 1 * S, 32 * S, 5 * S); ctx.fill();
      cake(ctx, kinds[k++ % 4], x, sy - 2 * S, S * 0.95, rng);
    }
  }
  // glass reflections
  ctx.fillStyle = lin(ctx, dx0, dy0, dx0 + (x1 - dx0), dy0 + dh, [rgba('#ffffff', 0.25), rgba('#ffffff', 0), rgba('#ffffff', 0.12), rgba('#ffffff', 0)]);
  ctx.fillRect(dx0, dy0, x1 - dx0, dh);
  ctx.strokeStyle = lin(ctx, 0, dy0, 0, dy0 + dh, ['#ddd', '#888']); ctx.lineWidth = 3 * S; ctx.strokeRect(dx0, dy0, x1 - dx0 + 20 * S, dh);
  // panel shading
  for (let x = x0 - 20 * S; x < x1; x += 90 * S) bevel(ctx, x + 6 * S, dy0 + dh + 10 * S, 78 * S, caseH * 0.3, c.woodHi, 3 * S, 2 * S);

  // cake stand with a glass dome on the left back counter
  const kx = Math.min(w * 0.36, x0 - 160 * S), ky = h * 0.5;
  if (kx > w * 0.3) {
    ctx.fillStyle = '#f4f0e8'; ctx.fillRect(kx - 3 * S, ky - 20 * S, 6 * S, 20 * S); ellipse(ctx, kx, ky, 22 * S, 5 * S); ctx.fill();
    ellipse(ctx, kx, ky - 20 * S, 40 * S, 6 * S); ctx.fill();
    cake(ctx, 'prinsess', kx, ky - 22 * S, S * 1.05, rng);
    ctx.fillStyle = rgba('#d8eaff', 0.18); ctx.beginPath(); ctx.ellipse(kx, ky - 22 * S, 38 * S, 52 * S, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = rgba('#ffffff', 0.5); ctx.lineWidth = 1.5 * S; ctx.stroke();
    ctx.fillStyle = rgba('#ffffff', 0.4); ellipse(ctx, kx - 18 * S, ky - 50 * S, 5 * S, 14 * S, 0.4); ctx.fill();
  }
}

function animCounter(ctx, g, t, st) {
  const { S } = g;
  if (st.wand) {
    // steam from the wand + cups
    for (let i = 0; i < 6; i++) {
      const life = (t * (g.boss ? 0.6 : 0.35) + i / 6) % 1;
      const [x, y] = st.wand;
      drawSmoke(ctx, x + Math.sin(life * 5 + i) * 10 * S + life * 20 * S, y - life * 130 * S, (8 + life * 36) * S, (1 - life) * 0.4, i + 1, '#ffffff');
    }
  }
  if (st.espresso) {
    const [ex, ey] = st.espresso;
    // little coffee drip pulses
    const d = (t * 1.3) % 1;
    ctx.fillStyle = '#3a1a08';
    for (const gx of [-45 * S, 45 * S]) ctx.fillRect(ex + gx - 1 * S, ey - 30 * S + d * 14 * S - 14 * S, 2 * S, 4 * S);
    glow(ctx, ex - 60 * S, ey - 100 * S, 8 * S, '#ffffff', 0.5 + 0.5 * Math.sin(t * 2));
  }
}

// ---------------------------------------------------------- near: table corner with fika

function buildNear(ctx, g) {
  const { w, h, S } = g;
  const c = P(g);
  // little marble cafe table (bottom-left)
  const tx = 110 * S, ty = h * 0.82;
  ctx.fillStyle = '#1a1410'; ctx.fillRect(tx - 5 * S, ty, 10 * S, h);
  ctx.fillStyle = lin(ctx, tx - 120 * S, 0, tx + 120 * S, 0, ['#c8c4bc', '#ffffff', '#d8d4cc']);
  ellipse(ctx, tx, ty, 120 * S, 26 * S); ctx.fill();
  ctx.save(); ellipse(ctx, tx, ty, 120 * S, 26 * S); ctx.clip();
  texture(ctx, tx - 120 * S, ty - 26 * S, 240 * S, 52 * S, { alpha: 0.25, scale: 0.4, seed: 44, op: 'multiply' });
  ctx.restore();
  ctx.fillStyle = '#9a8a70'; ctx.fillRect(tx - 120 * S, ty, 240 * S, 5 * S);
  // saucer + cup
  const cx = tx + 30 * S, cy = ty - 6 * S;
  g.st.cup = [cx, cy - 26 * S];
  ctx.fillStyle = '#ffffff'; ellipse(ctx, cx, cy, 30 * S, 7 * S); ctx.fill();
  ctx.fillStyle = lin(ctx, cx - 18 * S, 0, cx + 18 * S, 0, ['#c8c0b0', '#ffffff', '#d0c8b8']);
  ctx.beginPath(); ctx.moveTo(cx - 18 * S, cy - 26 * S); ctx.lineTo(cx + 18 * S, cy - 26 * S); ctx.quadraticCurveTo(cx + 17 * S, cy - 2 * S, cx, cy - 2 * S); ctx.quadraticCurveTo(cx - 17 * S, cy - 2 * S, cx - 18 * S, cy - 26 * S); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3 * S; ctx.beginPath(); ctx.arc(cx + 20 * S, cy - 17 * S, 6 * S, -1.3, 1.3); ctx.stroke();
  ctx.fillStyle = '#3a1a0a'; ellipse(ctx, cx, cy - 26 * S, 17 * S, 4 * S); ctx.fill();
  ctx.fillStyle = '#c8905a'; ellipse(ctx, cx - 2 * S, cy - 26 * S, 9 * S, 2 * S); ctx.fill();
  // kanelbulle on a small plate
  ctx.fillStyle = '#ffffff'; ellipse(ctx, tx - 50 * S, ty - 4 * S, 34 * S, 8 * S); ctx.fill();
  cake(ctx, 'bulle', tx - 50 * S, ty - 2 * S, S * 0.9, makeRng(3));
  // bentwood chair back (bottom right)
  const bx = w - 90 * S, by = h * 0.78;
  ctx.strokeStyle = g.boss ? '#1a0c08' : '#2a160c'; ctx.lineWidth = 9 * S; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(bx - 60 * S, h); ctx.lineTo(bx - 60 * S, by); ctx.bezierCurveTo(bx - 60 * S, by - 120 * S, bx + 60 * S, by - 120 * S, bx + 60 * S, by); ctx.lineTo(bx + 60 * S, h); ctx.stroke();
  ctx.lineWidth = 5 * S;
  ctx.beginPath(); ctx.ellipse(bx, by - 30 * S, 34 * S, 40 * S, 0, 0, TAU); ctx.stroke();
  ctx.strokeStyle = rgba('#ffcf90', 0.25); ctx.lineWidth = 2 * S;
  ctx.beginPath(); ctx.moveTo(bx - 63 * S, h); ctx.lineTo(bx - 63 * S, by); ctx.bezierCurveTo(bx - 63 * S, by - 124 * S, bx + 57 * S, by - 124 * S, bx + 57 * S, by); ctx.stroke();
  void c;
}

function animNear(ctx, g, t, st) {
  const { S } = g;
  if (!st.cup) return;
  const [x, y] = st.cup;
  for (let i = 0; i < 4; i++) {
    const life = (t * 0.25 + i / 4) % 1;
    drawSmoke(ctx, x + Math.sin(life * 6 + i * 2) * 8 * S, y - life * 90 * S, (6 + life * 24) * S, Math.sin(life * Math.PI) * 0.35, i + 4, '#ffffff');
  }
}

function front(ctx, g, t, st) {
  const { w, h, S } = g;
  // warm floating motes near the lamps
  for (const m of st.motes) {
    const x = m.x * w + Math.sin(t * 0.4 + m.ph) * 30 * S;
    const y = (((m.y - t * 0.008 * m.v) % 1) + 1) % 1 * h * 0.55;
    glow(ctx, x, y, 3 * S * m.s, g.boss ? '#ff7050' : '#ffe0a0', 0.3 * (0.5 + 0.5 * Math.sin(t * 2 + m.ph)));
  }
}

export default {
  id: 'cafe',
  base: '#2a1a10',
  palette: { felt: '#7a3a2a', rail: '#5a3420', accent: '#e8a0b0', light: '#ffe4b8', text: '#fff4e4' },
  bossPalette: { felt: '#3a1424', rail: '#24100c', accent: '#ff4a6a', light: '#ff9a8a', text: '#ffe0e4' },
  vignette: 0.5,
  vignetteCol: '#1a0800',
  bossFx: { fogCol: '#2a1028', emberCol: '#ff5a5a', indoor: true },
  init(rng) {
    return {
      snow: Array.from({ length: 90 }, () => ({ x: rng(), y: rng(), v: 0.5 + rng(), r: 0.8 + rng() * 1.8, ph: rng() * TAU })),
      people: Array.from({ length: 3 }, (_, i) => ({ x: rng(), v: 0.6 + rng() * 0.5, dir: i % 2 ? -1 : 1, ph: rng() * TAU, s: 0.85 + rng() * 0.3, umb: rng() < 0.6, umbCol: rng.pick(['#b02a2a', '#2a4a8a', '#e8c040']) })),
      motes: Array.from({ length: 24 }, () => ({ x: rng(), y: rng(), v: 0.5 + rng(), s: 0.5 + rng(), ph: rng() * TAU })),
    };
  },
  layers: [
    { depth: 0.1, build: buildBack, anim: animBack },
    { depth: 0.3, anim: animLamps },
    { depth: 0.5, build: buildCounter, anim: animCounter, bossTint: 0.38 },
    { depth: 0.85, build: buildNear, anim: animNear, bossTint: 0.2 },
  ],
  front,
};
void makeCanvas;
