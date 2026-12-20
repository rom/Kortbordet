// The Game Room – retro arcade den: glowing cabinets with live attract
// screens, neon signs, posters, dartboard, pinball machine with chasing lights.

import {
  TAU, lin, rad, rr, ellipse, rgba, mix, shade, texture, glow, glowEllipse, lightCone, makeRng,
  noise1, shadowBlob, flashLevel,
} from './kit.js';

const N = { wall: '#1c1638', wall2: '#2a2050', floor: '#120c22', neonA: '#ff3fa8', neonB: '#3ff0ff', neonC: '#ffe14a', neonD: '#8a5aff' };
const B = { wall: '#1a060c', wall2: '#2e0a14', floor: '#0e0408', neonA: '#ff2a2a', neonB: '#ff7a2a', neonC: '#ff4a6a', neonD: '#c01a4a' };
const P = (g) => (g.boss ? B : N);

// ---------------------------------------------------------------- neon helpers

function neonPath(ctx, draw, col, S, a = 1, width = 4) {
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  for (const [lw, al] of [[width * 5, 0.08], [width * 2.6, 0.18], [width * 1.4, 0.5]]) {
    ctx.strokeStyle = rgba(col, al * a); ctx.lineWidth = lw * S;
    draw(); ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = rgba(mix(col, '#ffffff', 0.75), Math.min(1, a * 1.1)); ctx.lineWidth = width * 0.55 * S;
  draw(); ctx.stroke();
  ctx.restore();
}

function neonText(ctx, text, x, y, size, col, a, font = 'bold') {
  ctx.save();
  ctx.font = `${font} ${Math.round(size)}px "Trebuchet MS", "Segoe UI", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round';
  for (const [lw, al] of [[size * 0.32, 0.08], [size * 0.16, 0.2], [size * 0.08, 0.5]]) {
    ctx.strokeStyle = rgba(col, al * a); ctx.lineWidth = lw;
    ctx.strokeText(text, x, y);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = rgba(mix(col, '#ffffff', 0.7), a); ctx.lineWidth = size * 0.035;
  ctx.strokeText(text, x, y);
  ctx.restore();
}

// ---------------------------------------------------------------- back wall

function poster(ctx, g, x, y, w, h, kind) {
  const { S, rng } = g;
  ctx.save();
  ctx.fillStyle = rgba('#000', 0.5); ctx.fillRect(x + 5 * S, y + 7 * S, w, h);
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (kind === 0) { // synthwave sunset
    ctx.fillStyle = lin(ctx, 0, y, 0, y + h, ['#1a0a3a', '#7a1a7a', '#ff6a5a']); ctx.fillRect(x, y, w, h);
    const sx = x + w / 2, sy = y + h * 0.6;
    ctx.fillStyle = lin(ctx, 0, sy - w * 0.3, 0, sy, ['#ffe14a', '#ff3fa8']);
    ctx.beginPath(); ctx.arc(sx, sy, w * 0.3, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#1a0a3a';
    for (let i = 0; i < 5; i++) ctx.fillRect(x, sy - w * 0.04 * (i + 1) * 1.3, w, 2 * S + i * 0.6 * S);
    ctx.fillStyle = '#12062a'; ctx.fillRect(x, sy, w, h);
    ctx.strokeStyle = '#ff3fa8'; ctx.lineWidth = 1.2 * S;
    for (let i = -8; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(sx + i * 4 * S, sy); ctx.lineTo(sx + i * w * 0.18, y + h); ctx.stroke(); }
    for (let k = 1; k < 7; k++) { const yy = sy + (h - (sy - y)) * Math.pow(k / 7, 1.8); ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke(); }
    ctx.fillStyle = '#3ff0ff'; ctx.font = `bold italic ${Math.round(w * 0.14)}px "Trebuchet MS", sans-serif`; ctx.textAlign = 'center';
    ctx.fillText('NEON', sx, y + h * 0.2); ctx.fillText('RUN', sx, y + h * 0.34);
  } else if (kind === 1) { // space invader
    ctx.fillStyle = '#0a0a1a'; ctx.fillRect(x, y, w, h);
    for (let i = 0; i < 40; i++) { ctx.fillStyle = rgba('#fff', rng()); ctx.fillRect(x + rng() * w, y + rng() * h, 1.5 * S, 1.5 * S); }
    const inv = ['00100000100', '00010001000', '00111111100', '01101110110', '11111111111', '10111111101', '10100000101', '00011011000'];
    const px = w / 14;
    ctx.fillStyle = '#5aff6a';
    inv.forEach((row, r) => [...row].forEach((v, c2) => { if (v === '1') ctx.fillRect(x + px * 1.5 + c2 * px, y + h * 0.25 + r * px, px * 0.95, px * 0.95); }));
    ctx.fillStyle = '#ffe14a'; ctx.font = `bold ${Math.round(w * 0.13)}px "Courier New", monospace`; ctx.textAlign = 'center';
    ctx.fillText('INSERT', x + w / 2, y + h * 0.78); ctx.fillText('COIN', x + w / 2, y + h * 0.9);
  } else { // card king
    ctx.fillStyle = lin(ctx, x, y, x + w, y + h, ['#ffe14a', '#ff8a2a']); ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#fff8e8'; rr(ctx, x + w * 0.2, y + h * 0.12, w * 0.6, h * 0.58, 6 * S); ctx.fill();
    ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 2 * S; ctx.stroke();
    ctx.fillStyle = '#c81a2a'; ctx.font = `bold ${Math.round(w * 0.3)}px Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('K♥', x + w / 2, y + h * 0.42);
    ctx.fillStyle = '#1a1a3a'; ctx.font = `bold ${Math.round(w * 0.12)}px "Trebuchet MS", sans-serif`;
    ctx.fillText('KORT', x + w / 2, y + h * 0.8); ctx.fillText('KUNG', x + w / 2, y + h * 0.91);
  }
  ctx.restore();
  // paper wear + tape
  texture(ctx, x, y, w, h, { alpha: 0.25, scale: 0.6, seed: 70 + kind });
  ctx.fillStyle = rgba('#f4f0d0', 0.55);
  for (const [tx, ty] of [[x - 6 * S, y - 4 * S], [x + w - 18 * S, y - 4 * S]]) { ctx.save(); ctx.translate(tx + 12 * S, ty + 4 * S); ctx.rotate(tx < x ? -0.6 : 0.6); ctx.fillRect(-12 * S, -4 * S, 24 * S, 8 * S); ctx.restore(); }
}

function dartboard(ctx, x, y, r, S) {
  ctx.fillStyle = rgba('#000', 0.45); ctx.beginPath(); ctx.arc(x + 4 * S, y + 6 * S, r * 1.12, 0, TAU); ctx.fill();
  ctx.fillStyle = '#1a1a1a'; ctx.beginPath(); ctx.arc(x, y, r * 1.12, 0, TAU); ctx.fill();
  for (let i = 0; i < 20; i++) {
    const a0 = (i - 0.5) / 20 * TAU - Math.PI / 2, a1 = a0 + TAU / 20;
    for (const [r0, r1, cA, cB] of [[0.1, 0.58, '#f0e6c8', '#141414'], [0.58, 0.65, '#1a8a3a', '#c81a1a'], [0.65, 0.92, '#f0e6c8', '#141414'], [0.92, 1, '#1a8a3a', '#c81a1a']]) {
      ctx.fillStyle = i % 2 ? cA : cB;
      ctx.beginPath(); ctx.arc(x, y, r * r1, a0, a1); ctx.arc(x, y, r * r0, a1, a0, true); ctx.fill();
    }
  }
  ctx.fillStyle = '#1a8a3a'; ctx.beginPath(); ctx.arc(x, y, r * 0.1, 0, TAU); ctx.fill();
  ctx.fillStyle = '#c81a1a'; ctx.beginPath(); ctx.arc(x, y, r * 0.045, 0, TAU); ctx.fill();
  ctx.strokeStyle = rgba('#c8c8c8', 0.6); ctx.lineWidth = 0.8 * S;
  for (const rr2 of [0.1, 0.58, 0.65, 0.92, 1]) { ctx.beginPath(); ctx.arc(x, y, r * rr2, 0, TAU); ctx.stroke(); }
  ctx.fillStyle = '#f4f0e0'; ctx.font = `${Math.round(r * 0.11)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5].forEach((n, i) => { const a = i / 20 * TAU - Math.PI / 2; ctx.fillText(n, x + Math.cos(a) * r * 1.06, y + Math.sin(a) * r * 1.06); });
  // darts
  for (const [dx, dy, a] of [[0.05, -0.3, -0.5], [-0.2, 0.1, -0.7], [0.02, 0.02, -0.6]]) {
    const px = x + dx * r, py = y + dy * r;
    ctx.save(); ctx.translate(px, py); ctx.rotate(a);
    ctx.fillStyle = '#c0c0c0'; ctx.fillRect(0, -1.5 * S, r * 0.35, 3 * S);
    ctx.fillStyle = '#3a6aff'; ctx.beginPath(); ctx.moveTo(r * 0.3, 0); ctx.lineTo(r * 0.5, -8 * S); ctx.lineTo(r * 0.52, 0); ctx.lineTo(r * 0.5, 8 * S); ctx.fill();
    ctx.restore();
  }
}

function buildBack(ctx, g) {
  const { w, h, S, mx, my, rng } = g;
  const c = P(g);
  const X0 = -mx, X1 = w + mx, Y0 = -my, Y1 = h + my;
  const floor = h * 0.66;
  // brick-ish wall
  ctx.fillStyle = lin(ctx, 0, Y0, 0, floor, [shade(c.wall, -0.4), c.wall, c.wall2]);
  ctx.fillRect(X0, Y0, X1 - X0, floor - Y0);
  const bh = 22 * S, bw = 56 * S;
  ctx.strokeStyle = rgba('#000', 0.35); ctx.lineWidth = 2 * S;
  for (let y = Y0, row = 0; y < floor; y += bh, row++) {
    ctx.beginPath(); ctx.moveTo(X0, y); ctx.lineTo(X1, y); ctx.stroke();
    for (let x = X0 + (row % 2) * bw / 2; x < X1; x += bw) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + bh); ctx.stroke(); }
  }
  ctx.fillStyle = rgba('#ffffff', 0.025);
  for (let y = Y0, row = 0; y < floor; y += bh, row++) for (let x = X0 + (row % 2) * bw / 2; x < X1; x += bw) if (rng() < 0.4) ctx.fillRect(x + 2 * S, y + 2 * S, bw - 4 * S, bh - 4 * S);
  texture(ctx, X0, Y0, X1 - X0, floor - Y0, { alpha: 0.4, scale: 1, seed: 19 });
  // carpet with cosmic pattern
  ctx.fillStyle = lin(ctx, 0, floor, 0, Y1, [c.floor, shade(c.floor, -0.3)]);
  ctx.fillRect(X0, floor, X1 - X0, Y1 - floor);
  for (let i = 0; i < 260; i++) {
    const x = X0 + rng() * (X1 - X0), y = floor + Math.pow(rng(), 0.8) * (Y1 - floor);
    const sc = 0.4 + (y - floor) / (Y1 - floor);
    ctx.strokeStyle = rgba(rng.pick([c.neonA, c.neonB, c.neonC, c.neonD]), 0.35);
    ctx.lineWidth = 2 * S * sc;
    const k = rng.int(0, 2);
    ctx.beginPath();
    if (k === 0) { ctx.arc(x, y, 8 * S * sc, 0, TAU); }
    else if (k === 1) { ctx.moveTo(x - 10 * S * sc, y); ctx.lineTo(x - 3 * S * sc, y - 6 * S * sc); ctx.lineTo(x + 4 * S * sc, y + 2 * S * sc); ctx.lineTo(x + 11 * S * sc, y - 5 * S * sc); }
    else { ctx.moveTo(x, y - 5 * S * sc); ctx.lineTo(x + 5 * S * sc, y + 4 * S * sc); ctx.lineTo(x - 5 * S * sc, y + 4 * S * sc); ctx.closePath(); }
    ctx.stroke();
  }
  ctx.fillStyle = lin(ctx, 0, floor, 0, floor + 40 * S, [rgba('#000', 0.6), rgba('#000', 0)]); ctx.fillRect(X0, floor, X1 - X0, 40 * S);
  // skirting
  ctx.fillStyle = '#0a0612'; ctx.fillRect(X0, floor - 10 * S, X1 - X0, 10 * S);

  // posters flanking the dartboard
  const pw = 92 * S, ph = 130 * S;
  poster(ctx, g, w * 0.5 - 250 * S - pw / 2, h * 0.34, pw, ph, 0);
  poster(ctx, g, w * 0.5 + 250 * S - pw / 2, h * 0.34, pw, ph, 2);
  if (w > 1300 * S) { poster(ctx, g, w * 0.5 - 130 * S - pw * 0.4, h * 0.38, pw * 0.8, ph * 0.8, 1); }
  dartboard(ctx, w * 0.5 + (w > 1300 * S ? 40 * S : 0), h * 0.43, 46 * S, S);
  // a little shelf of trophies right of the dartboard
  const sx = w * 0.5 + 110 * S, sy = h * 0.36, sw = 90 * S;
  ctx.fillStyle = rgba('#000', 0.4); ctx.fillRect(sx, sy + 8 * S, sw, 10 * S);
  ctx.fillStyle = lin(ctx, 0, sy, 0, sy + 10 * S, ['#5a3a2a', '#2a1a10']); ctx.fillRect(sx, sy, sw, 10 * S);
  for (let i = 0; i < 3; i++) {
    const tx = sx + sw * (0.18 + i * 0.32), th = (28 + (i % 2) * 12) * S;
    ctx.fillStyle = lin(ctx, tx - 10 * S, 0, tx + 10 * S, 0, ['#8a6a1a', '#ffe08a', '#b08a2a']);
    ctx.fillRect(tx - 8 * S, sy - 8 * S, 16 * S, 8 * S);
    ctx.fillRect(tx - 2 * S, sy - th + 10 * S, 4 * S, th - 16 * S);
    ctx.beginPath(); ctx.moveTo(tx - 11 * S, sy - th); ctx.lineTo(tx + 11 * S, sy - th); ctx.quadraticCurveTo(tx + 9 * S, sy - th + 16 * S, tx, sy - th + 18 * S); ctx.quadraticCurveTo(tx - 9 * S, sy - th + 16 * S, tx - 11 * S, sy - th); ctx.fill();
  }
  // neon sign mounting boards (the tubes are animated)
  g.st.neon = { cx: w * 0.5, y: h * 0.15, S, k: Math.min(1, (w * 0.62) / (620 * S)) };
}

function animBack(ctx, g, t, st) {
  const { w, h, S } = g;
  const c = P(g);
  const n = st.neon;
  if (!n) return;
  const S2 = S * n.k;
  // flicker model: mostly on, occasional stutters
  const fl = (seed) => {
    const v = noise1(t * 2.5, seed);
    if (g.boss) return v > 0.25 ? 0.25 + 0.2 * Math.random() : 1;
    return v > 0.62 ? (Math.sin(t * 60) > 0 ? 1 : 0.35) : 1;
  };
  const a1 = fl(1), a2 = fl(7), a3 = fl(13);
  // main sign
  neonText(ctx, g.boss ? 'GAME OVER' : 'GAME ON', n.cx, n.y, 64 * S2, c.neonA, a1, 'italic bold');
  glowEllipse(ctx, n.cx, n.y, 260 * S2, 90 * S2, c.neonA, 0.22 * a1);
  // spade + heart icons
  const icon = (x, y, s, col, a, heart) => {
    neonPath(ctx, () => {
      ctx.beginPath();
      if (heart) {
        ctx.moveTo(x, y + s * 0.9);
        ctx.bezierCurveTo(x - s * 1.2, y + s * 0.1, x - s * 0.8, y - s * 0.9, x, y - s * 0.3);
        ctx.bezierCurveTo(x + s * 0.8, y - s * 0.9, x + s * 1.2, y + s * 0.1, x, y + s * 0.9);
      } else {
        ctx.moveTo(x, y - s);
        ctx.bezierCurveTo(x + s * 1.2, y - s * 0.1, x + s * 0.9, y + s * 0.8, x, y + s * 0.35);
        ctx.bezierCurveTo(x - s * 0.9, y + s * 0.8, x - s * 1.2, y - s * 0.1, x, y - s);
        ctx.moveTo(x, y + s * 0.3); ctx.lineTo(x - s * 0.35, y + s * 0.95); ctx.lineTo(x + s * 0.35, y + s * 0.95); ctx.closePath();
      }
    }, col, S2, a, 3.2);
    glow(ctx, x, y, s * 3, col, 0.25 * a);
  };
  icon(n.cx - 230 * S2, n.y + 4 * S2, 26 * S2, c.neonB, a2, false);
  icon(n.cx + 230 * S2, n.y + 4 * S2, 26 * S2, c.neonA, a3, true);
  // ARCADE arrow sign over the right
  neonText(ctx, 'ARCADE', n.cx, n.y + 64 * S2, 26 * S2, c.neonC, fl(21), 'bold');
  // chasing bulbs around the main sign
  const bx0 = n.cx - 300 * S2, bx1 = n.cx + 300 * S2, by0 = n.y - 50 * S2, by1 = n.y + 90 * S2;
  const per = 2 * ((bx1 - bx0) + (by1 - by0));
  const nb = 44;
  for (let i = 0; i < nb; i++) {
    let d = i / nb * per, x, y;
    if (d < bx1 - bx0) { x = bx0 + d; y = by0; } else if ((d -= bx1 - bx0) < by1 - by0) { x = bx1; y = by0 + d; } else if ((d -= by1 - by0) < bx1 - bx0) { x = bx1 - d; y = by1; } else { d -= bx1 - bx0; x = bx0; y = by1 - d; }
    const on = ((i + Math.floor(t * 8)) % 4) === 0;
    ctx.fillStyle = on ? '#fff8d0' : '#5a4a2a';
    ctx.beginPath(); ctx.arc(x, y, 3 * S2, 0, TAU); ctx.fill();
    if (on) glow(ctx, x, y, 12 * S2, c.neonC, 0.6);
  }
  // wash of neon light on the wall below
  glowEllipse(ctx, n.cx, h * 0.45, 500 * S, 160 * S, c.neonD, 0.12);
  const f = flashLevel(st.boss);
  if (f > 0.02) { ctx.fillStyle = rgba('#ff3030', f * 0.25); ctx.fillRect(-g.mx, -g.my, w + 2 * g.mx, h + 2 * g.my); }
}

// ---------------------------------------------------------------- cabinets

function cabinet(ctx, g, x, base, cw, chh, col, title, face) {
  const { S } = g;
  // body seen slightly from the side: side panel + front
  const side = cw * 0.28 * face;
  shadowBlob(ctx, x + cw / 2, base, cw * 0.9, 16 * S, 0.6);
  // side panel with art
  ctx.save();
  ctx.beginPath();
  const sx = face > 0 ? x : x + cw;
  ctx.moveTo(sx, base); ctx.lineTo(sx, base - chh);
  ctx.lineTo(sx - side, base - chh + 14 * S); ctx.lineTo(sx - side, base - chh * 0.55); ctx.lineTo(sx - side * 1.2, base - chh * 0.45); ctx.lineTo(sx - side * 1.2, base); ctx.closePath();
  ctx.fillStyle = lin(ctx, sx - side, 0, sx, 0, [shade(col, -0.55), shade(col, -0.25)]);
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = rgba(mix(col, '#ffffff', 0.5), 0.35); ctx.lineWidth = 6 * S;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(sx - side * 1.3, base - chh * (0.2 + i * 0.15)); ctx.lineTo(sx, base - chh * (0.35 + i * 0.15)); ctx.stroke(); }
  ctx.restore();
  // front
  const fx = x, fw = cw;
  ctx.fillStyle = lin(ctx, fx, 0, fx + fw, 0, [shade(col, -0.35), col, shade(col, -0.2)]);
  ctx.fillRect(fx, base - chh, fw, chh);
  // marquee
  const my = base - chh, mh = chh * 0.12;
  ctx.fillStyle = '#0a0a12'; ctx.fillRect(fx + 6 * S, my + 6 * S, fw - 12 * S, mh);
  // bezel + screen (screen content animated)
  const sy = my + mh + 16 * S, sh = chh * 0.3;
  ctx.fillStyle = '#050508'; rr(ctx, fx + 8 * S, sy - 6 * S, fw - 16 * S, sh + 12 * S, 6 * S); ctx.fill();
  // control panel (angled)
  const cpY = sy + sh + 14 * S;
  ctx.fillStyle = lin(ctx, 0, cpY, 0, cpY + 40 * S, [shade(col, 0.2), shade(col, -0.3)]);
  ctx.beginPath(); ctx.moveTo(fx - 6 * S, cpY + 34 * S); ctx.lineTo(fx + 4 * S, cpY); ctx.lineTo(fx + fw - 4 * S, cpY); ctx.lineTo(fx + fw + 6 * S, cpY + 34 * S); ctx.fill();
  // joystick + buttons
  ctx.fillStyle = '#111'; ctx.fillRect(fx + fw * 0.25 - 2 * S, cpY - 10 * S, 4 * S, 22 * S);
  ctx.fillStyle = rad(ctx, fx + fw * 0.25 - 3 * S, cpY - 13 * S, 1, fx + fw * 0.25, cpY - 10 * S, 9 * S, ['#ff8a8a', '#c81a1a', '#5a0a0a']);
  ctx.beginPath(); ctx.arc(fx + fw * 0.25, cpY - 10 * S, 8 * S, 0, TAU); ctx.fill();
  ['#ffe14a', '#3ff0ff', '#ff3fa8'].forEach((bc, i) => {
    ctx.fillStyle = rad(ctx, fx + fw * (0.55 + i * 0.12) - 1 * S, cpY + 14 * S, 1, fx + fw * (0.55 + i * 0.12), cpY + 16 * S, 6 * S, [mix(bc, '#ffffff', 0.5), bc, shade(bc, -0.5)]);
    ellipse(ctx, fx + fw * (0.55 + i * 0.12), cpY + 16 * S, 6 * S, 4 * S); ctx.fill();
  });
  // coin door
  const cdY = cpY + 70 * S;
  ctx.fillStyle = '#1a1a1a'; rr(ctx, fx + fw * 0.3, cdY, fw * 0.4, 50 * S, 3 * S); ctx.fill();
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = '#ff3020'; ctx.fillRect(fx + fw * (0.37 + i * 0.16), cdY + 10 * S, 8 * S, 14 * S);
  }
  // T-molding edge glow line
  ctx.strokeStyle = rgba(mix(col, '#ffffff', 0.6), 0.5); ctx.lineWidth = 2 * S;
  ctx.strokeRect(fx, base - chh, fw, chh);
  texture(ctx, fx, base - chh, fw, chh, { alpha: 0.2, scale: 0.5, seed: 61 });
  return { mx: fx + 6 * S, my: my + 6 * S, mw: fw - 12 * S, mh, sx: fx + 14 * S, sy, sw: fw - 28 * S, sh, cdY, title };
}

function buildCabs(ctx, g) {
  const { w, h, S } = g;
  const base = h * 0.8;
  const cw = 120 * S, chh = 400 * S;
  const cabs = [];
  const left = [w * 0.02, w * 0.02 + cw * 0.62];
  const right = [w * 0.98 - cw, w * 0.98 - cw - cw * 0.52];
  const cols = g.boss ? ['#3a0a14', '#2a0a1a', '#3a1a0a', '#1a0a2a'] : ['#2a3aa0', '#a02a6a', '#1a7a5a', '#6a2aa0'];
  const titles = ['GALAXA', 'PAC-KORT', 'STAR RUN', 'PONG'];
  // back row is smaller (further)
  cabs.push(cabinet(ctx, g, left[1], base - 70 * S, cw * 0.9, chh * 0.88, cols[1], titles[1], 1));
  cabs.push(cabinet(ctx, g, right[1], base - 70 * S, cw * 0.9, chh * 0.88, cols[2], titles[2], -1));
  cabs.push(cabinet(ctx, g, left[0], base, cw, chh, cols[0], titles[0], 1));
  cabs.push(cabinet(ctx, g, right[0], base, cw, chh, cols[3], titles[3], -1));
  cabs.forEach((cb, i) => { cb.kind = [1, 2, 0, 3][i]; });
  g.st.cabs = cabs;
}

function screen(ctx, cb, t, S, boss, seed) {
  const { sx, sy, sw, sh } = cb;
  ctx.save();
  ctx.beginPath(); rr(ctx, sx, sy, sw, sh, 8 * S); ctx.clip();
  ctx.fillStyle = '#04040c'; ctx.fillRect(sx, sy, sw, sh);
  if (boss) {
    ctx.fillStyle = (Math.floor(t * 2 + seed) % 2) ? '#ff2a2a' : '#7a0a0a';
    ctx.font = `bold ${Math.round(sw * 0.17)}px "Courier New", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('GAME', sx + sw / 2, sy + sh * 0.38); ctx.fillText('OVER', sx + sw / 2, sy + sh * 0.62);
    // glitch bars
    for (let i = 0; i < 3; i++) { ctx.fillStyle = rgba('#ff3a3a', 0.2); ctx.fillRect(sx, sy + ((t * 0.7 + i * 0.37 + seed) % 1) * sh, sw, 3 * S); }
  } else if (cb.kind === 0) { // invaders
    const cols = 6, rows = 4, cell = sw / 9;
    const ox = sx + cell + Math.sin(t * 0.8 + seed) * cell, oy = sy + cell * 0.6 + ((t * 2) % 8) * 1 * S;
    const frame = Math.floor(t * 2) % 2;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      ctx.fillStyle = ['#ff5aff', '#5affff', '#5aff6a', '#ffe14a'][r];
      const x = ox + c * cell, y = oy + r * cell * 0.8;
      ctx.fillRect(x, y, cell * 0.6, cell * 0.35);
      ctx.fillRect(x + (frame ? -cell * 0.1 : cell * 0.05), y + cell * 0.35, cell * 0.15, cell * 0.15);
      ctx.fillRect(x + cell * (frame ? 0.55 : 0.4), y + cell * 0.35, cell * 0.15, cell * 0.15);
    }
    ctx.fillStyle = '#5aff6a';
    const px = sx + sw / 2 + Math.sin(t * 1.7) * sw * 0.35;
    ctx.fillRect(px - cell * 0.4, sy + sh - cell * 0.6, cell * 0.8, cell * 0.3);
    ctx.fillRect(px - 1 * S, sy + sh - cell * 0.6 - ((t * 3) % 1) * sh * 0.7, 2 * S, cell * 0.3);
  } else if (cb.kind === 1) { // maze chase
    ctx.strokeStyle = '#2a4aff'; ctx.lineWidth = 2 * S;
    for (let i = 0; i < 4; i++) ctx.strokeRect(sx + 6 * S + i * sw * 0.12, sy + 6 * S + i * sh * 0.12, sw - 12 * S - i * sw * 0.24, sh - 12 * S - i * sh * 0.24);
    const u = (t * 0.25 + seed) % 1;
    const per = (q) => { // position along outer rect
      const W = sw - 20 * S, H = sh - 20 * S, L = 2 * (W + H); let d = q * L;
      if (d < W) return [sx + 10 * S + d, sy + 10 * S]; d -= W; if (d < H) return [sx + 10 * S + W, sy + 10 * S + d]; d -= H; if (d < W) return [sx + 10 * S + W - d, sy + 10 * S + H]; d -= W; return [sx + 10 * S, sy + 10 * S + H - d];
    };
    for (let k = 0; k < 16; k++) { const [dx, dy] = per((k / 16 + 0.001) % 1); if (((k / 16 - u + 1) % 1) > 0.05) { ctx.fillStyle = '#ffd0a0'; ctx.fillRect(dx - 1.5 * S, dy - 1.5 * S, 3 * S, 3 * S); } }
    const [px, py] = per(u);
    const m = Math.abs(Math.sin(t * 10)) * 0.7;
    ctx.fillStyle = '#ffe14a'; ctx.beginPath(); ctx.moveTo(px, py); ctx.arc(px, py, 7 * S, m * 0.5, TAU - m * 0.5); ctx.fill();
    for (const [k, col] of [[0.12, '#ff3030'], [0.2, '#ff9ad0']]) {
      const [gx, gy] = per((u - k + 1) % 1);
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(gx, gy, 7 * S, Math.PI, 0); ctx.lineTo(gx + 7 * S, gy + 7 * S); ctx.lineTo(gx - 7 * S, gy + 7 * S); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(gx - 4 * S, gy - 2 * S, 3 * S, 3 * S); ctx.fillRect(gx + 1 * S, gy - 2 * S, 3 * S, 3 * S);
    }
  } else if (cb.kind === 2) { // starfield
    for (let i = 0; i < 40; i++) {
      const a = i * 2.4, sp = ((t * 0.4 + i * 0.13) % 1);
      const d = sp * sp * sw * 0.8;
      const x = sx + sw / 2 + Math.cos(a) * d, y = sy + sh / 2 + Math.sin(a) * d;
      ctx.fillStyle = rgba('#ffffff', sp); ctx.fillRect(x, y, 1 + sp * 3 * S, 1 + sp * 3 * S);
    }
    ctx.fillStyle = '#3ff0ff';
    const shipX = sx + sw / 2 + Math.sin(t * 1.3) * sw * 0.2;
    ctx.beginPath(); ctx.moveTo(shipX, sy + sh * 0.66); ctx.lineTo(shipX + 10 * S, sy + sh * 0.82); ctx.lineTo(shipX - 10 * S, sy + sh * 0.82); ctx.fill();
  } else { // pong
    const bx = sx + sw / 2 + Math.sin(t * 2.1) * sw * 0.4, by = sy + sh / 2 + Math.asin(Math.sin(t * 3.1)) / (Math.PI / 2) * sh * 0.4;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx + 8 * S, by - 12 * S + Math.sin(t * 2) * 4 * S, 4 * S, 24 * S);
    ctx.fillRect(sx + sw - 12 * S, by - 12 * S - Math.sin(t * 2.4) * 4 * S, 4 * S, 24 * S);
    ctx.fillRect(bx - 3 * S, by - 3 * S, 6 * S, 6 * S);
    for (let y = sy; y < sy + sh; y += 10 * S) ctx.fillRect(sx + sw / 2 - 1 * S, y, 2 * S, 5 * S);
    ctx.font = `bold ${Math.round(sw * 0.14)}px "Courier New", monospace`; ctx.textAlign = 'center';
    ctx.fillText(String(Math.floor(t / 7) % 10), sx + sw * 0.3, sy + sh * 0.2); ctx.fillText(String(Math.floor(t / 9) % 10), sx + sw * 0.7, sy + sh * 0.2);
  }
  // scanlines + curvature vignette
  ctx.fillStyle = rgba('#000', 0.25);
  for (let y = sy; y < sy + sh; y += 3 * S) ctx.fillRect(sx, y, sw, 1.2 * S);
  ctx.fillStyle = rad(ctx, sx + sw / 2, sy + sh / 2, sw * 0.2, sx + sw / 2, sy + sh / 2, sw * 0.8, [rgba('#000', 0), rgba('#000', 0.6)]);
  ctx.fillRect(sx, sy, sw, sh);
  ctx.fillStyle = rgba('#ffffff', 0.06); ellipse(ctx, sx + sw * 0.3, sy + sh * 0.25, sw * 0.3, sh * 0.12, -0.3); ctx.fill();
  ctx.restore();
}

function animCabs(ctx, g, t, st) {
  const { S } = g;
  const c = P(g);
  (st.cabs || []).forEach((cb, i) => {
    // marquee
    const mc = [c.neonB, c.neonA, c.neonC, c.neonD][i];
    ctx.fillStyle = lin(ctx, cb.mx, 0, cb.mx + cb.mw, 0, [shade(mc, -0.4), mc, shade(mc, -0.4)]);
    ctx.fillRect(cb.mx, cb.my, cb.mw, cb.mh);
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let fs = cb.mh * 0.5;
    ctx.font = `bold ${Math.round(fs)}px "Trebuchet MS", sans-serif`;
    const tw = ctx.measureText(cb.title).width;
    if (tw > cb.mw * 0.86) { fs *= cb.mw * 0.86 / tw; ctx.font = `bold ${Math.round(fs)}px "Trebuchet MS", sans-serif`; }
    ctx.fillText(cb.title, cb.mx + cb.mw / 2, cb.my + cb.mh / 2);
    glowEllipse(ctx, cb.mx + cb.mw / 2, cb.my + cb.mh / 2, cb.mw * 0.9, cb.mh * 1.5, mc, 0.35);
    screen(ctx, cb, t, S, g.boss, i * 0.31);
    // screen light spill
    glow(ctx, cb.sx + cb.sw / 2, cb.sy + cb.sh / 2, cb.sw * 1.5, g.boss ? '#ff3030' : '#6a9aff', 0.12 + 0.03 * Math.sin(t * 7 + i));
    // coin lights
    glow(ctx, cb.sx + cb.sw / 2, cb.cdY + 18 * S, 30 * S, '#ff3020', 0.4);
  });
}

// ---------------------------------------------------------------- pinball (near)

function buildPinball(ctx, g) {
  const { w, h, S } = g;
  const c = P(g);
  const x = w * 0.79, base = h * 0.98, pw = 170 * S;
  g.st.pin = { x, base, pw };
  shadowBlob(ctx, x + pw / 2, base, pw, 20 * S, 0.6);
  // backbox
  const bbY = base - 420 * S;
  ctx.fillStyle = lin(ctx, x, 0, x + pw, 0, [shade(c.wall2, -0.4), '#2a1a3a', shade(c.wall2, -0.4)]);
  ctx.fillRect(x, bbY, pw, 170 * S);
  ctx.fillStyle = '#0a0612'; ctx.fillRect(x + 10 * S, bbY + 10 * S, pw - 20 * S, 120 * S);
  g.st.pin.glass = [x + 10 * S, bbY + 10 * S, pw - 20 * S, 120 * S];
  ctx.fillStyle = '#ff3020'; ctx.fillRect(x + pw * 0.2, bbY + 138 * S, pw * 0.6, 22 * S); // score display
  g.st.pin.score = [x + pw * 0.2, bbY + 138 * S, pw * 0.6, 22 * S];
  // neck + playfield seen in perspective
  ctx.fillStyle = lin(ctx, 0, bbY + 170 * S, 0, base - 160 * S, ['#2a1a3a', '#4a2a6a']);
  ctx.beginPath(); ctx.moveTo(x - 10 * S, bbY + 170 * S); ctx.lineTo(x + pw + 10 * S, bbY + 170 * S); ctx.lineTo(x + pw + 50 * S, base - 150 * S); ctx.lineTo(x - 50 * S, base - 150 * S); ctx.fill();
  ctx.fillStyle = rgba('#ffffff', 0.08);
  ctx.beginPath(); ctx.moveTo(x - 4 * S, bbY + 176 * S); ctx.lineTo(x + pw * 0.4, bbY + 176 * S); ctx.lineTo(x + pw * 0.1, base - 156 * S); ctx.lineTo(x - 44 * S, base - 156 * S); ctx.fill();
  // legs
  ctx.fillStyle = '#c8c8d0';
  for (const lx of [x - 40 * S, x + pw + 32 * S]) ctx.fillRect(lx, base - 150 * S, 8 * S, 150 * S);
  ctx.fillStyle = lin(ctx, 0, base - 150 * S, 0, base - 100 * S, ['#3a2a5a', '#1a1028']);
  ctx.fillRect(x - 50 * S, base - 150 * S, pw + 100 * S, 50 * S);
}

function animPinball(ctx, g, t, st) {
  const { S } = g;
  const c = P(g);
  const p = st.pin;
  if (!p) return;
  const [gx, gy, gw, gh] = p.glass;
  // backglass art: planet + lightning, lights chase
  ctx.save(); ctx.beginPath(); ctx.rect(gx, gy, gw, gh); ctx.clip();
  ctx.fillStyle = lin(ctx, 0, gy, 0, gy + gh, g.boss ? ['#3a0a0a', '#0a0202'] : ['#2a0a5a', '#0a0a2a']); ctx.fillRect(gx, gy, gw, gh);
  ctx.fillStyle = rad(ctx, gx + gw * 0.4, gy + gh * 0.5, 2, gx + gw * 0.5, gy + gh * 0.6, gh * 0.4, [c.neonC, c.neonA, '#2a0a3a']);
  ctx.beginPath(); ctx.arc(gx + gw * 0.5, gy + gh * 0.6, gh * 0.35, 0, TAU); ctx.fill();
  ctx.strokeStyle = c.neonB; ctx.lineWidth = 2 * S; ctx.beginPath(); ctx.ellipse(gx + gw * 0.5, gy + gh * 0.6, gh * 0.6, gh * 0.12, -0.2, 0, TAU); ctx.stroke();
  neonText(ctx, 'KORT-BALL', gx + gw / 2, gy + gh * 0.18, 20 * S, c.neonC, 0.9);
  for (let i = 0; i < 10; i++) {
    const on = (Math.floor(t * 6) + i) % 5 === 0;
    const x = gx + gw * (0.05 + i * 0.1), y = gy + gh * 0.92;
    ctx.fillStyle = on ? '#fff8c0' : '#3a2a1a'; ctx.beginPath(); ctx.arc(x, y, 3 * S, 0, TAU); ctx.fill();
    if (on) glow(ctx, x, y, 14 * S, c.neonC, 0.7);
  }
  ctx.restore();
  // score digits
  const [sx, sy, sw, sh] = p.score;
  ctx.fillStyle = '#1a0402'; ctx.fillRect(sx + 2 * S, sy + 2 * S, sw - 4 * S, sh - 4 * S);
  ctx.fillStyle = '#ff6a2a'; ctx.font = `bold ${Math.round(sh * 0.75)}px "Courier New", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(1000000 + Math.floor(t * 1370) % 8999999).slice(-7), sx + sw / 2, sy + sh / 2 + 1 * S);
  glow(ctx, sx + sw / 2, sy + sh / 2, sw * 0.7, '#ff6a2a', 0.25);
  // playfield: pop bumpers + flippers in perspective
  const py = p.base - 200 * S;
  [[0.3, -40], [0.6, -55], [0.45, -20]].forEach(([u, dy], i) => {
    const bx = p.x + p.pw * u, by = py + dy * S;
    const on = (Math.floor(t * 5) + i) % 3 === 0;
    ctx.fillStyle = on ? '#fff0a0' : (g.boss ? '#5a1010' : '#c83a8a');
    ellipse(ctx, bx, by, 13 * S, 6 * S); ctx.fill();
    ctx.fillStyle = '#ffffff'; ellipse(ctx, bx, by - 3 * S, 8 * S, 3 * S); ctx.fill();
    if (on) glow(ctx, bx, by, 34 * S, c.neonC, 0.6);
  });
  ctx.fillStyle = '#f4f4f4';
  const fa = Math.sin(t * 4) > 0.8 ? -0.5 : 0.2;
  for (const [fx, d] of [[0.32, 1], [0.68, -1]]) { ctx.save(); ctx.translate(p.x + p.pw * fx, py + 30 * S); ctx.rotate(fa * d); ctx.fillRect(0, -2.5 * S, 26 * S * d, 5 * S); ctx.restore(); }
  const ball = (t * 0.7) % 1;
  glow(ctx, p.x + p.pw * (0.2 + 0.6 * Math.abs(Math.sin(ball * 7))), py - 60 * S + ball * 80 * S, 8 * S, '#ffffff', 0.9);
  // playfield light spill
  glowEllipse(ctx, p.x + p.pw / 2, p.base - 200 * S, p.pw, 80 * S, Math.floor(t * 3) % 2 ? c.neonA : c.neonB, 0.25);
}

function front(ctx, g, t, st) {
  const { w, h, S } = g;
  const c = P(g);
  for (const m of st.motes) {
    const x = m.x * w + Math.sin(t * 0.3 + m.ph) * 30 * S;
    const y = (((m.y - t * 0.01 * m.v) % 1) + 1) % 1 * h;
    glow(ctx, x, y, 4 * S * m.s, [c.neonA, c.neonB, c.neonD][m.k], 0.25 * (0.5 + 0.5 * Math.sin(t * 2 + m.ph)));
  }
  // faint CRT haze on the edges
  glowEllipse(ctx, 0, h * 0.5, 160 * S, h * 0.5, c.neonD, 0.06);
  glowEllipse(ctx, w, h * 0.5, 160 * S, h * 0.5, c.neonA, 0.06);
}

export default {
  id: 'gameroom',
  base: '#0a0614',
  palette: { felt: '#2a2a7a', rail: '#1a1030', accent: '#ff3fa8', light: '#3ff0ff', text: '#f0f0ff' },
  bossPalette: { felt: '#4a0a1a', rail: '#140408', accent: '#ff2a2a', light: '#ff7a2a', text: '#ffe0e0' },
  vignette: 0.6,
  vignetteCol: '#04000a',
  bossFx: { fogCol: '#3a0a1a', emberCol: '#ff3a2a', indoor: true },
  init(rng) {
    return {
      motes: Array.from({ length: 30 }, () => { const x = rng(); return { x: x < 0.5 ? x * 0.5 : 0.75 + (x - 0.5) * 0.5, y: rng(), v: 0.5 + rng(), s: 0.5 + rng(), ph: rng() * TAU, k: rng.int(0, 2) }; }),
    };
  },
  layers: [
    { depth: 0.1, build: buildBack, anim: animBack },
    { depth: 0.4, build: buildCabs, anim: animCabs, bossTint: 0.25 },
    { depth: 0.75, build: buildPinball, anim: animPinball, bossTint: 0.25 },
  ],
  front,
};
void lightCone; void makeRng;
