// Head painter: skull, ears, eyes, brows, nose, mouth, facial hair, hair
// styles, hats and glasses. All coordinates are in head-local units
// (origin = centre of the face, rx ≈ 14, ry ≈ 17.5, +y down, light from the
// upper left). Static layers (hair, hats, beards) are drawn into cached
// sprites by paint.js; the face features are drawn live every frame.

import { mix, shade, rgba, prng, clamp, lerp } from './util.js';

const TAU = Math.PI * 2;

// ───────────────────────────────────────────── helpers
function vgrad(c, y0, y1, stops) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  return g;
}
function rgrad(c, x, y, r0, r1, stops) {
  const g = c.createRadialGradient(x, y, r0, x, y, r1);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  return g;
}
function softSpot(c, x, y, r, col, a) {
  c.fillStyle = rgrad(c, x, y, 0, r, [[0, rgba(col, a)], [1, rgba(col, 0)]]);
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
}

export function headPath(c, L) {
  const { rx, ry, jaw, chin } = L;
  c.beginPath();
  c.moveTo(0, -ry);
  c.bezierCurveTo(rx * 0.62, -ry, rx, -ry * 0.62, rx, -ry * 0.08);
  c.bezierCurveTo(rx, ry * 0.32, rx * jaw, ry * 0.62, rx * chin * 0.46, ry * 0.9);
  c.quadraticCurveTo(0, ry * 1.05, -rx * chin * 0.46, ry * 0.9);
  c.bezierCurveTo(-rx * jaw, ry * 0.62, -rx, ry * 0.32, -rx, -ry * 0.08);
  c.bezierCurveTo(-rx, -ry * 0.62, -rx * 0.62, -ry, 0, -ry);
  c.closePath();
}

// ───────────────────────────────────────────── skull / skin
export function drawEars(c, L, T) {
  const { rx, ry } = L;
  for (const side of [-1, 1]) {
    const wf = clamp(1 - side * T * 0.9, 0, 1.4);
    if (wf < 0.08) continue;
    c.save();
    c.translate(side * (rx - 0.8) - T * rx * 0.1, ry * 0.06);
    c.scale(side * wf, 1);
    c.beginPath();
    c.moveTo(-1.2, -6.2);
    c.bezierCurveTo(3.4, -8.6, 5.3, -3.2, 4.0, 1.4);
    c.bezierCurveTo(3.2, 5.2, 1.2, 6.8, -1.4, 5.6);
    c.closePath();
    c.fillStyle = vgrad(c, -7, 6, [[0, L.skin], [1, L.skinD]]);
    c.fill();
    c.strokeStyle = rgba(L.skinDD, 0.35); c.lineWidth = 0.35; c.stroke();
    c.beginPath();
    c.moveTo(0.4, -4.6);
    c.bezierCurveTo(3.0, -5.6, 3.6, -1.6, 2.3, 1.2);
    c.bezierCurveTo(1.8, 2.6, 1.0, 3.0, 0.6, 2.2);
    c.strokeStyle = rgba(L.skinDD, 0.5); c.lineWidth = 0.6; c.stroke();
    softSpot(c, 1.6, -1.0, 2.4, L.blushCol, 0.25);
    c.restore();
  }
}

export function drawSkull(c, L, T, P) {
  const { rx, ry } = L;
  headPath(c, L);
  c.fillStyle = rgrad(c, -rx * 0.28 + T * rx * 0.25, -ry * 0.3, 1, ry * 1.35,
    [[0, L.skinL], [0.5, L.skin], [0.86, L.skinD], [1, L.skinDD]]);
  c.fill();
  c.save();
  headPath(c, L);
  c.clip();
  // shadow side + jaw shadow
  c.fillStyle = rgrad(c, rx * 1.15 + T * rx * 0.4, ry * 0.15, 2, rx * 1.05, [[0, rgba(L.skinDD, 0.42)], [1, rgba(L.skinDD, 0)]]);
  c.fillRect(-rx * 2, -ry * 2, rx * 4, ry * 4);
  c.fillStyle = vgrad(c, ry * 0.55, ry * 1.05, [[0, rgba(L.skinDD, 0)], [1, rgba(L.skinDD, 0.32)]]);
  c.fillRect(-rx * 2, ry * 0.5, rx * 4, ry);
  // hairline shadow
  if (L.hairStyle !== 'bald' && L.hairStyle !== 'balding') {
    c.fillStyle = vgrad(c, -ry, -ry * 0.25, [[0, rgba(L.hairD, 0.35)], [1, rgba(L.hairD, 0)]]);
    c.fillRect(-rx * 2, -ry * 1.2, rx * 4, ry);
  }
  // cheeks
  const fx = T * rx * 0.28;
  const blush = 0.12 + P.blush * 0.32 + (L.age === 0 ? 0.12 : 0);
  for (const s of [-1, 1]) softSpot(c, s * rx * 0.56 + fx * 0.9, ry * 0.3, 6.2, P.angerFlush ? '#e04030' : L.blushCol, blush * (s * T > 0.3 ? 0.5 : 1));
  // forehead highlight
  softSpot(c, -rx * 0.25 + fx * 0.6, -ry * 0.45, 7, '#ffffff', 0.13);
  c.restore();
}

// ───────────────────────────────────────────── eyes
function eyeShape(c, xo, xi, y, hU, hL) {
  const dx = xi - xo;
  c.beginPath();
  c.moveTo(xo, y - 0.25);
  c.bezierCurveTo(xo + dx * 0.22, y - hU * 1.28, xo + dx * 0.68, y - hU * 1.22, xi, y + 0.15);
  c.bezierCurveTo(xi - dx * 0.3, y + hL * 1.05, xo + dx * 0.25, y + hL * 0.95, xo, y - 0.25);
  c.closePath();
}

export function drawEye(c, L, P, x, y, w, side, squash) {
  // side: -1 = screen-left eye, +1 = screen-right eye. Outer corner is away from the nose.
  const half = (w / 2) * squash;
  const xo = x + side * half, xi = x - side * half;
  const open = clamp(P.eyeOpen * (1 - P.blink) + (side > 0 ? P.eyeAsym : -P.eyeAsym) * 0.25, 0, 1.4);
  const hL = 1.55 * (L.age === 0 ? 1.15 : 1);
  const hU = lerp(-hL * 0.82, 3.0 * (L.age === 0 ? 1.15 : 1), open);
  // socket / eyeshadow
  softSpot(c, x, y - 1.2, w * 0.95, L.makeup || L.skinDD, L.makeup ? 0.4 : 0.16);
  if (open < 0.1) {
    // closed lid
    c.beginPath();
    c.moveTo(xo, y);
    c.quadraticCurveTo(x, y + 1.4, xi, y + 0.2);
    c.strokeStyle = '#3a2018'; c.lineWidth = 0.6; c.lineCap = 'round'; c.stroke();
    if (L.lashes) lashes(c, xo, y, side, 0.7);
    return;
  }
  eyeShape(c, xo, xi, y, hU, hL);
  c.save();
  c.clip();
  c.fillStyle = rgrad(c, x, y + 0.3, 0.3, half * 1.2, [[0, '#fffdf9'], [0.7, '#f1e9e2'], [1, '#cdbbb0']]);
  c.fillRect(x - w, y - 5, w * 2, 10);
  // iris
  const ri = L.irisR;
  const ix = x + P.gx * half * 0.55, iy = y - 0.1 + P.gy * 0.9;
  const ec = L.eyeC;
  c.fillStyle = rgrad(c, ix, iy, 0, ri, [[0, shade(ec, 0.35)], [0.45, ec], [0.82, shade(ec, -0.35)], [1, shade(ec, -0.65)]]);
  c.beginPath(); c.arc(ix, iy, ri, 0, TAU); c.fill();
  c.strokeStyle = rgba(shade(ec, 0.5), 0.35); c.lineWidth = 0.12;
  c.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU;
    c.moveTo(ix + Math.cos(a) * ri * 0.4, iy + Math.sin(a) * ri * 0.4);
    c.lineTo(ix + Math.cos(a) * ri * 0.85, iy + Math.sin(a) * ri * 0.85);
  }
  c.stroke();
  c.fillStyle = '#100a08';
  c.beginPath(); c.arc(ix, iy, ri * 0.44 * P.pupil, 0, TAU); c.fill();
  if (L.glowEyes && P.glow > 0) {
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = rgrad(c, ix, iy, 0, ri * 1.6, [[0, rgba(L.glowEyes, 0.9 * P.glow)], [1, rgba(L.glowEyes, 0)]]);
    c.beginPath(); c.arc(ix, iy, ri * 1.6, 0, TAU); c.fill();
    c.globalCompositeOperation = 'source-over';
  }
  // highlights
  c.fillStyle = 'rgba(255,255,255,0.95)';
  c.beginPath(); c.arc(ix - ri * 0.35, iy - ri * 0.4, ri * 0.28, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.6)';
  c.beginPath(); c.arc(ix + ri * 0.38, iy + ri * 0.32, ri * 0.13, 0, TAU); c.fill();
  // lid shadow
  c.fillStyle = vgrad(c, y - hU * 1.2, y - hU * 1.2 + 2.4, [[0, 'rgba(70,30,20,0.45)'], [1, 'rgba(70,30,20,0)']]);
  c.fillRect(x - w, y - 6, w * 2, 8);
  c.restore();
  // lash line
  const dx = xi - xo;
  c.beginPath();
  c.moveTo(xo - side * 0.2, y - 0.1);
  c.bezierCurveTo(xo + dx * 0.22, y - hU * 1.28, xo + dx * 0.68, y - hU * 1.22, xi, y + 0.15);
  c.strokeStyle = '#2a1610'; c.lineWidth = L.lashes ? 0.85 : 0.6; c.lineCap = 'round'; c.stroke();
  if (L.lashes) lashes(c, xo, y - hU * 0.55, side, 1);
  // lower lid
  c.beginPath();
  c.moveTo(xi, y + 0.2);
  c.bezierCurveTo(xi - dx * 0.3, y + hL * 1.05, xo + dx * 0.25, y + hL * 0.95, xo, y - 0.2);
  c.strokeStyle = rgba(L.skinDD, 0.45); c.lineWidth = 0.32; c.stroke();
  // crease
  c.beginPath();
  c.moveTo(xo + dx * 0.12, y - hU * 0.9 - 1.0);
  c.bezierCurveTo(xo + dx * 0.3, y - Math.max(hU, 1) * 1.3 - 1.4, xo + dx * 0.7, y - Math.max(hU, 1) * 1.25 - 1.2, xi - dx * 0.05, y - 0.8);
  c.strokeStyle = rgba(L.skinDD, 0.32); c.lineWidth = 0.35; c.stroke();
  if (L.age >= 3) {
    c.beginPath();
    c.moveTo(xo + dx * 0.15, y + hL + 0.9);
    c.quadraticCurveTo(x, y + hL + 1.9, xi - dx * 0.15, y + hL + 0.6);
    c.strokeStyle = rgba(L.skinDD, 0.22); c.lineWidth = 0.35; c.stroke();
    // crow's feet
    c.beginPath();
    for (let k = -1; k <= 1; k++) { c.moveTo(xo + side * 0.8, y + k * 0.9); c.lineTo(xo + side * 2.4, y + k * 1.5); }
    c.strokeStyle = rgba(L.skinDD, 0.2); c.stroke();
  }
}
function lashes(c, xo, y, side, a) {
  c.strokeStyle = `rgba(30,16,12,${a})`; c.lineWidth = 0.35;
  c.beginPath();
  for (let k = 0; k < 4; k++) {
    const bx = xo - side * k * 0.75, by = y - 0.3 - k * 0.35;
    c.moveTo(bx, by);
    c.quadraticCurveTo(bx + side * 0.9, by - 0.6, bx + side * 1.3 - side * k * 0.15, by - 1.4 + k * 0.1);
  }
  c.stroke();
}

export function drawBrow(c, L, P, x, y, w, side) {
  const raise = P.browRaise + (side > 0 ? P.browAsym : -P.browAsym);
  const ang = P.browAngle;
  const xi = x - side * w * 0.55, xo = x + side * w * 0.72;
  const yi = y - raise * 1.7 - ang * 1.5 + 0.2;
  const ym = y - raise * 1.9 - 1.1 - ang * 0.3;
  const yo = y - raise * 1.3 + ang * 0.55 + 0.3;
  const th = L.browTh;
  c.beginPath();
  c.moveTo(xi, yi + th * 0.5);
  c.quadraticCurveTo(xi, yi - th * 0.5, xi + side * 0.8, yi - th * 0.5);
  c.quadraticCurveTo((xi + xo) / 2 + side * 0.6, ym - th * 0.6, xo, yo);
  c.quadraticCurveTo((xi + xo) / 2 + side * 0.6, ym + th * 0.55, xi, yi + th * 0.5);
  c.closePath();
  c.fillStyle = L.browC; c.fill();
  c.strokeStyle = rgba(shade(L.browC, 0.35), 0.5); c.lineWidth = 0.18;
  c.beginPath();
  for (let k = 0; k < 6; k++) {
    const t = k / 6;
    const px = lerp(xi, xo, t), py = lerp(yi, yo, t) - Math.sin(t * Math.PI) * 1.0;
    c.moveTo(px, py + th * 0.3); c.lineTo(px + side * 1.1, py - th * 0.3);
  }
  c.stroke();
}

// ───────────────────────────────────────────── nose & mouth
export function drawNose(c, L, nx, T) {
  const { ry } = L;
  const n = L.noseK;
  const tipY = ry * 0.2 * n.len;
  const wf = n.w;
  // bridge shadow
  c.lineCap = 'round';
  c.strokeStyle = rgba(L.skinDD, 0.18); c.lineWidth = 1.5;
  c.beginPath();
  const sx = nx + (T >= 0 ? 1.7 : -1.7) * wf;
  c.moveTo(sx * 0.7 + nx * 0.3, -ry * 0.1);
  if (n.hook) c.bezierCurveTo(sx + 0.9, -ry * 0.02, sx + 0.2, tipY - 2.4, sx + (T >= 0 ? 0.5 : -0.5), tipY - 0.4);
  else c.quadraticCurveTo(sx, tipY * 0.4, sx + (T >= 0 ? 0.5 : -0.5), tipY - 0.6);
  c.stroke();
  // under-nose shadow
  c.fillStyle = rgba(L.skinDD, 0.16);
  c.beginPath(); c.ellipse(nx, tipY + 1.9, 2.6 * wf, 0.8, 0, 0, TAU); c.fill();
  // wings
  c.strokeStyle = rgba(L.skinDD, 0.32); c.lineWidth = 0.45;
  for (const s of [-1, 1]) {
    c.beginPath();
    const cx = nx + s * 1.95 * wf;
    c.arc(cx, tipY + 0.45, 1.15 * wf, s > 0 ? -0.6 : Math.PI + 0.6, s > 0 ? 1.5 : Math.PI - 1.5, s < 0);
    c.stroke();
  }
  // nostrils
  c.fillStyle = 'rgba(90,35,30,0.4)';
  for (const s of [-1, 1]) {
    c.beginPath(); c.ellipse(nx + s * 1.05 * wf, tipY + 1.15, 0.62 * wf, 0.3, s * 0.3, 0, TAU); c.fill();
  }
  // tip highlight
  softSpot(c, nx - 0.5, tipY - 0.6, 1.7 * wf * (n.button ? 1.2 : 1), '#ffffff', 0.38);
  softSpot(c, nx - 0.6, -ry * 0.05, 1.2, '#ffffff', 0.18);
}

export function drawMouth(c, L, P, mx, my) {
  const M = P.mouth;
  const sm = M.smile, rd = M.round;
  const w = L.mouthW * M.width * (1 - rd * 0.4);
  const oh = M.open * 4.6 * (1 + rd * 0.2);
  const lx = mx - w, rxp = mx + w;
  const ly = my - sm * 1.5 - M.asym * 0.7, ryy = my - sm * 1.5 + M.asym * 0.7 - Math.max(0, M.asym) * 0.8;
  const midY = my + sm * 0.9;
  const lip = L.lipC, lipD = shade(lip, -0.25), lipL = shade(lip, 0.25);
  c.lineCap = 'round'; c.lineJoin = 'round';
  // smile lines
  const sl = clamp(sm, 0, 1) * 0.35 + (L.age >= 2 ? 0.12 : 0);
  if (sl > 0.05) {
    c.strokeStyle = rgba(L.skinDD, sl); c.lineWidth = 0.45;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(mx + s * (L.noseK.w * 2.6), my - 3.8);
      c.quadraticCurveTo(mx + s * (w + 2.0), my - 1.8, mx + s * (w + 1.2), (s < 0 ? ly : ryy) + 1.6);
      c.stroke();
    }
  }
  if (oh < 0.35) {
    // upper lip
    c.beginPath();
    c.moveTo(lx, ly);
    c.bezierCurveTo(lx + w * 0.3, my - 1.0 - sm * 0.6, mx - 1.6, my - 1.6, mx - 0.9, my - 1.45);
    c.quadraticCurveTo(mx, my - 1.0, mx + 0.9, my - 1.45);
    c.bezierCurveTo(mx + 1.6, my - 1.6, rxp - w * 0.3, my - 1.0 - sm * 0.6, rxp, ryy);
    c.quadraticCurveTo(mx, midY + 0.3, lx, ly);
    c.closePath();
    c.fillStyle = vgrad(c, my - 1.6, midY, [[0, lipD], [1, shade(lip, -0.1)]]);
    c.fill();
    // lower lip
    c.beginPath();
    c.moveTo(lx, ly);
    c.quadraticCurveTo(mx, midY + 0.3, rxp, ryy);
    c.bezierCurveTo(rxp - w * 0.35, my + 2.5 + sm * 0.2, lx + w * 0.35, my + 2.5 + sm * 0.2, lx, ly);
    c.closePath();
    c.fillStyle = vgrad(c, midY, my + 2.6, [[0, lip], [1, lipD]]);
    c.fill();
    softSpot(c, mx - 0.6, my + 1.3 + sm * 0.3, 1.5, '#ffffff', 0.32);
    c.beginPath();
    c.moveTo(lx - 0.2, ly);
    c.quadraticCurveTo(mx, midY + 0.3, rxp + 0.2, ryy);
    c.strokeStyle = 'rgba(80,30,28,0.85)'; c.lineWidth = 0.5; c.stroke();
    if (sm > 0.5) {
      c.fillStyle = rgba(L.skinDD, 0.35);
      c.beginPath(); c.arc(lx - 0.6, ly + 0.2, 0.45, 0, TAU); c.arc(rxp + 0.6, ryy + 0.2, 0.45, 0, TAU); c.fill();
    }
  } else {
    const topY = midY - oh * 0.42 - sm * 0.3;
    const botY = midY + oh * 0.75;
    c.beginPath();
    c.moveTo(lx, ly);
    c.bezierCurveTo(lx + w * 0.3, topY, rxp - w * 0.3, topY, rxp, ryy);
    c.bezierCurveTo(rxp - w * 0.25, botY + 0.4, lx + w * 0.25, botY + 0.4, lx, ly);
    c.closePath();
    c.fillStyle = '#3a1014'; c.fill();
    c.save(); c.clip();
    // teeth
    c.fillStyle = vgrad(c, topY - 1, topY + 2, [[0, '#ffffff'], [1, '#e4dcd0']]);
    c.beginPath(); c.ellipse(mx, topY + 0.2, w * 0.82, 1.35, 0, 0, TAU); c.fill();
    if (L.goldTooth) { c.fillStyle = '#e8c040'; c.fillRect(mx + w * 0.3, topY - 0.5, 1.0, 1.7); }
    c.strokeStyle = 'rgba(160,140,130,0.5)'; c.lineWidth = 0.12;
    c.beginPath(); for (let k = -2; k <= 2; k++) { c.moveTo(mx + k * 1.15, topY - 1); c.lineTo(mx + k * 1.15, topY + 1.4); } c.stroke();
    if (sm > 0.6 && oh > 1.5) { c.fillStyle = '#efe7dc'; c.beginPath(); c.ellipse(mx, botY - 0.2, w * 0.6, 0.9, 0, 0, TAU); c.fill(); }
    c.fillStyle = '#c4505a';
    c.beginPath(); c.ellipse(mx, botY + 0.2, w * 0.55, Math.max(0.6, oh * 0.32), 0, 0, TAU); c.fill();
    c.restore();
    // lips around the opening
    c.strokeStyle = shade(lip, -0.08); c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(lx, ly); c.bezierCurveTo(lx + w * 0.3, topY - 0.4, rxp - w * 0.3, topY - 0.4, rxp, ryy); c.stroke();
    c.strokeStyle = lip; c.lineWidth = 1.55;
    c.beginPath(); c.moveTo(rxp, ryy); c.bezierCurveTo(rxp - w * 0.25, botY + 0.9, lx + w * 0.25, botY + 0.9, lx, ly); c.stroke();
    softSpot(c, mx - 0.5, botY + 1.0, 1.2, lipL, 0.5);
  }
}

// ───────────────────────────────────────────── wrinkles, freckles
export function drawSkinDetail(c, L, P, fx) {
  const { rx, ry } = L;
  if (L.age >= 3 || P.browRaise > 0.7) {
    const a = (L.age >= 3 ? 0.17 : 0) + clamp(P.browRaise - 0.5, 0, 1) * 0.15;
    c.strokeStyle = rgba(L.skinDD, a); c.lineWidth = 0.35;
    for (let k = 0; k < 3; k++) {
      const y = -ry * (0.48 + k * 0.1);
      c.beginPath(); c.moveTo(-rx * 0.45 + fx * 0.5, y + 0.4); c.quadraticCurveTo(fx * 0.5, y - 0.8, rx * 0.45 + fx * 0.5, y + 0.4); c.stroke();
    }
  }
  if (P.browAngle < -0.4) {
    c.strokeStyle = rgba(L.skinDD, 0.3); c.lineWidth = 0.4;
    c.beginPath(); c.moveTo(fx - 0.7, -ry * 0.3); c.lineTo(fx - 0.4, -ry * 0.15); c.moveTo(fx + 0.7, -ry * 0.3); c.lineTo(fx + 0.4, -ry * 0.15); c.stroke();
  }
  if (L.freckles) {
    c.fillStyle = rgba(shade(L.skin, -0.35), 0.5);
    for (const [x, y, r] of L.freckleDots) { c.beginPath(); c.arc(x + fx * 0.9, y, r, 0, TAU); c.fill(); }
  }
  if (L.scar) {
    c.strokeStyle = rgba(shade(L.skin, -0.3), 0.7); c.lineWidth = 0.5;
    c.beginPath(); c.moveTo(rx * 0.25 + fx, -ry * 0.42); c.lineTo(rx * 0.62 + fx, ry * 0.05); c.stroke();
    c.strokeStyle = rgba('#ffffff', 0.25); c.lineWidth = 0.25;
    c.beginPath(); c.moveTo(rx * 0.27 + fx, -ry * 0.42); c.lineTo(rx * 0.64 + fx, ry * 0.05); c.stroke();
  }
}

// ───────────────────────────────────────────── facial hair (cached)
export function facialBounds(L) { return [-L.rx - 4, -2, L.rx + 4, L.ry * 1.9]; }

export function drawFacialHair(c, L, part) {
  const f = L.facial;
  if (!f || f === 'none') return;
  const { rx, ry } = L;
  const my = L.mouthY;
  const col = L.facialC, colD = shade(col, -0.35), colL = shade(col, 0.3);
  const r = prng(L.seed + 77);
  const strands = (n, x0, x1, y0, y1, len, a) => {
    c.lineWidth = 0.25; c.lineCap = 'round';
    for (let k = 0; k < n; k++) {
      const x = lerp(x0, x1, r()), y = lerp(y0, y1, r());
      c.strokeStyle = rgba(r() < 0.5 ? colD : colL, a);
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + (r() - 0.5) * 0.8, y + len * 0.5, x + (x > 0 ? -1 : 1) * r() * 0.6, y + len); c.stroke();
    }
  };
  if (part === 'beard') {
    if (f === 'stubble' || f === 'beard' || f === 'chinstrap') {
      c.save(); headPath(c, L); c.clip();
      const a = f === 'stubble' ? 0.3 : 0.75;
      c.fillStyle = rgba(col, a * 0.6);
      c.beginPath();
      c.moveTo(-rx * 1.05, -ry * 0.05);
      c.quadraticCurveTo(-rx * 0.8, ry * 0.4, -rx * 0.42, my - 2.5);
      c.quadraticCurveTo(0, my - 4.2, rx * 0.42, my - 2.5);
      c.quadraticCurveTo(rx * 0.8, ry * 0.4, rx * 1.05, -ry * 0.05);
      c.lineTo(rx * 1.1, ry * 1.2); c.lineTo(-rx * 1.1, ry * 1.2); c.closePath();
      if (f === 'chinstrap') { c.save(); c.clip(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.ellipse(0, ry * 0.42, rx * 0.8, ry * 0.42, 0, 0, TAU); c.fill(); c.restore(); }
      else c.fill();
      c.fillStyle = rgba(colD, a);
      for (let k = 0; k < 260; k++) {
        const x = (r() - 0.5) * rx * 2.1, y = lerp(ry * 0.1, ry * 1.05, r());
        if (y < my - 3 && Math.abs(x) < rx * 0.55) continue;
        if (Math.abs(y - my) < 1.6 && Math.abs(x) < L.mouthW + 0.6) continue;
        c.beginPath(); c.arc(x, y, 0.16, 0, TAU); c.fill();
      }
      if (f === 'beard') strands(90, -rx * 0.9, rx * 0.9, ry * 0.45, ry * 0.95, 1.2, 0.55);
      c.restore();
    }
    if (f === 'fullbeard') {
      const bump = (x, y, rr) => { c.moveTo(x + rr, y); c.arc(x, y, rr, 0, TAU); };
      c.beginPath();
      c.moveTo(-rx * 1.02, -ry * 0.1);
      c.bezierCurveTo(-rx * 1.1, ry * 0.7, -rx * 0.7, ry * 1.55, 0, ry * 1.72);
      c.bezierCurveTo(rx * 0.7, ry * 1.55, rx * 1.1, ry * 0.7, rx * 1.02, -ry * 0.1);
      c.lineTo(rx * 0.85, ry * 0.2);
      c.quadraticCurveTo(rx * 0.6, my - 3.6, 0, my - 3.4);
      c.quadraticCurveTo(-rx * 0.6, my - 3.6, -rx * 0.85, ry * 0.2);
      c.closePath();
      const bf = rgrad(c, -rx * 0.3, ry * 0.5, 1, ry * 1.4, [[0, colL], [0.5, col], [1, colD]]);
      c.fillStyle = bf; c.fill();
      c.beginPath();
      for (let k = 0; k < 14; k++) { const a = Math.PI * (0.08 + 0.84 * k / 13); bump(Math.cos(a) * rx * 0.88, ry * 0.42 + Math.sin(a) * ry * 1.12, 2.4 + r() * 1.2); }
      c.fill();
      strands(240, -rx * 0.95, rx * 0.95, ry * 0.2, ry * 1.55, 1.8, 0.5);
      c.fillStyle = rgba(colD, 0.35);
      c.beginPath(); c.ellipse(0, my + 2.4, L.mouthW * 1.2, 1.8, 0, 0, TAU); c.fill();
    }
    if (f === 'goatee') {
      c.beginPath();
      c.moveTo(-3.2, my + 2.4);
      c.quadraticCurveTo(-3.4, ry * 1.05, 0, ry * 1.22);
      c.quadraticCurveTo(3.4, ry * 1.05, 3.2, my + 2.4);
      c.quadraticCurveTo(0, my + 3.6, -3.2, my + 2.4);
      c.fillStyle = rgrad(c, 0, ry * 0.95, 0.5, 5, [[0, colL], [1, colD]]); c.fill();
      strands(40, -3, 3, my + 2.6, ry * 1.05, 1.3, 0.6);
    }
  } else {
    // mustache on top of the mouth
    if (f === 'mustache' || f === 'fullbeard' || f === 'goatee' || f === 'handlebar' || f === 'beard') {
      const big = f === 'fullbeard' ? 1.25 : f === 'goatee' ? 0.8 : f === 'beard' ? 0.95 : 1.05;
      const w = (L.mouthW + 1.6) * big;
      c.beginPath();
      c.moveTo(0, my - 3.6);
      c.bezierCurveTo(-w * 0.45, my - 4.6, -w * 0.95, my - 2.6, -w, my + 0.4 * big);
      c.bezierCurveTo(-w * 0.75, my - 0.4, -w * 0.35, my - 1.1, 0, my - 1.4);
      c.bezierCurveTo(w * 0.35, my - 1.1, w * 0.75, my - 0.4, w, my + 0.4 * big);
      c.bezierCurveTo(w * 0.95, my - 2.6, w * 0.45, my - 4.6, 0, my - 3.6);
      c.closePath();
      c.fillStyle = vgrad(c, my - 4.5, my + 0.5, [[0, colL], [0.6, col], [1, colD]]);
      c.fill();
      c.lineWidth = 0.22;
      for (let k = 0; k < 40; k++) {
        const t = r() * 2 - 1, x = t * w * 0.9, y = my - 3 + Math.abs(t) * 1.8;
        c.strokeStyle = rgba(r() < 0.5 ? colD : colL, 0.6);
        c.beginPath(); c.moveTo(x * 0.6, y - 0.8); c.lineTo(x, y + 0.9); c.stroke();
      }
    }
    if (f === 'handlebar') {
      c.strokeStyle = col; c.lineWidth = 1.1; c.lineCap = 'round';
      for (const s of [-1, 1]) {
        const w = L.mouthW + 1.6;
        c.beginPath(); c.moveTo(s * w * 0.9, my + 0.1);
        c.bezierCurveTo(s * (w + 2.5), my + 1.2, s * (w + 4.2), my - 1.5, s * (w + 2.6), my - 3.2);
        c.quadraticCurveTo(s * (w + 1.6), my - 3.6, s * (w + 1.9), my - 2.4);
        c.stroke();
      }
    }
    if (f === 'pencil') {
      c.strokeStyle = col; c.lineWidth = 0.7; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-L.mouthW - 0.4, my - 1.4); c.quadraticCurveTo(0, my - 3.0, L.mouthW + 0.4, my - 1.4); c.stroke();
    }
  }
}

// ───────────────────────────────────────────── hair
export function hairBounds(L) { return [-L.rx - 16, -L.ry - 34, L.rx + 16, L.ry * 3.4]; }

function hairFill(c, L, y0, y1) {
  return vgrad(c, y0, y1, [[0, L.hairL], [0.35, L.hair], [1, L.hairD]]);
}
function sheen(c, L, cx, cy, rX, rY, a0 = -2.6, a1 = -0.6) {
  c.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    c.strokeStyle = rgba(L.hairL, 0.06 + k * 0.03);
    c.lineWidth = 3.0 - k * 0.65;
    c.beginPath(); c.ellipse(cx, cy, rX, rY, 0, a0, a1); c.stroke();
  }
}
/** Strands flowing from an origin toward a list of target points (clip first). */
function flow(c, L, r, ox, oy, targets, bend = 1.5, n = 2) {
  c.lineCap = 'round';
  for (const [tx, ty] of targets) {
    for (let k = 0; k < n; k++) {
      const jx = (r() - 0.5) * 2.4, jy = (r() - 0.5) * 1.4;
      const sx = ox + (r() - 0.5) * 3, sy = oy + (r() - 0.5) * 1.5;
      const mx = (sx + tx) / 2 + (r() - 0.5) * bend * 2 + (tx - sx) * 0.1, my = (sy + ty) / 2 - bend;
      c.strokeStyle = rgba(r() < 0.55 ? L.hairD : L.hairL, 0.25 + r() * 0.3);
      c.lineWidth = 0.18 + r() * 0.3;
      c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(mx, my, tx + jx, ty + jy); c.stroke();
    }
  }
}
function arcPts(n, x0, y0, x1, y1, sag) {
  const out = [];
  for (let k = 0; k <= n; k++) { const t = k / n; out.push([lerp(x0, x1, t), lerp(y0, y1, t) + Math.sin(t * Math.PI) * sag]); }
  return out;
}

function capPath(c, L, hairline = 0.6, part = 0, extra = 2.6) {
  const { rx, ry } = L;
  c.beginPath();
  c.moveTo(-rx - 1.0, ry * 0.08);
  c.bezierCurveTo(-rx - 1.8, -ry * 0.72, -rx * 0.62, -ry - extra, 0, -ry - extra);
  c.bezierCurveTo(rx * 0.62, -ry - extra, rx + 1.8, -ry * 0.72, rx + 1.0, ry * 0.08);
  c.lineTo(rx * 0.93, ry * 0.08);
  c.lineTo(rx * 0.9, -ry * 0.15);
  c.quadraticCurveTo(rx * 0.86, -ry * 0.42, rx * 0.66, -ry * 0.46);
  c.bezierCurveTo(rx * 0.4, -ry * (hairline + 0.02) + part, -rx * 0.4, -ry * (hairline + 0.02) - part, -rx * 0.66, -ry * 0.46);
  c.quadraticCurveTo(-rx * 0.86, -ry * 0.42, -rx * 0.9, -ry * 0.15);
  c.lineTo(-rx * 0.93, ry * 0.08);
  c.closePath();
}

function longBack(c, L, len, wave, vol) {
  const { rx, ry } = L;
  const W = rx + vol;
  c.beginPath();
  c.moveTo(0, -ry - 3);
  c.bezierCurveTo(rx * 0.9, -ry - 3, W + 1, -ry * 0.6, W, ry * 0.2);
  const steps = 8;
  for (let k = 1; k <= steps; k++) {
    const t = k / steps;
    const y = lerp(ry * 0.2, len, t);
    const x = W + 2 + t * 3 + Math.sin(t * 9) * wave;
    c.lineTo(x, y);
  }
  c.quadraticCurveTo(W * 0.5, len + 3, 0, len - 1);
  c.quadraticCurveTo(-W * 0.5, len + 3, -W - 5, len);
  for (let k = steps; k >= 1; k--) {
    const t = k / steps;
    const y = lerp(ry * 0.2, len, t);
    c.lineTo(-(W + 2 + t * 3 + Math.sin(t * 9 + 1) * wave), y);
  }
  c.lineTo(-W, ry * 0.2);
  c.bezierCurveTo(-W - 1, -ry * 0.6, -rx * 0.9, -ry - 3, 0, -ry - 3);
  c.closePath();
}
function curtain(c, L, s, len, wave, vol) {
  const { rx, ry } = L;
  // a lock of hair framing the face on side s, from the part to below the shoulder
  c.beginPath();
  c.moveTo(s * 0.5, -ry - 2.6);
  c.bezierCurveTo(s * rx * 0.75, -ry - 2.2, s * (rx + 2.2), -ry * 0.6, s * (rx + 1.8), -ry * 0.05);
  const steps = 7;
  for (let k = 1; k <= steps; k++) {
    const t = k / steps;
    c.lineTo(s * (rx + 2 + vol * 0.4 + t * 3 + Math.sin(t * 8) * wave), lerp(-ry * 0.05, len, t));
  }
  c.quadraticCurveTo(s * (rx + 2), len + 1, s * (rx - 1.5), len - 2);
  for (let k = steps; k >= 1; k--) {
    const t = k / steps;
    c.lineTo(s * (rx - 1.2 + t * 2.4 + Math.sin(t * 8 + 0.7) * wave * 0.8), lerp(ry * 0.35, len - 2, t));
  }
  c.bezierCurveTo(s * rx * 0.95, ry * 0.1, s * rx * 0.85, -ry * 0.35, s * rx * 0.55, -ry * 0.62);
  c.quadraticCurveTo(s * rx * 0.25, -ry * 0.85, s * 0.5, -ry * 0.88);
  c.closePath();
}

export function drawHairBack(c, L) {
  const { rx, ry } = L;
  const r = prng(L.seed + 11);
  const st = L.hairStyle;
  c.save();
  if (L.hat === 'hood') hatBack(c, L);
  if (L.hat === 'sunhat' || L.hat === 'fedora' || L.hat === 'safari') hatBack(c, L);
  if (st === 'long' || st === 'wavy') {
    const len = ry * 3.1, wave = st === 'wavy' ? 1.6 : 0.4, vol = st === 'wavy' ? 6 : 3;
    longBack(c, L, len, wave, vol);
    c.fillStyle = hairFill(c, L, -ry, len); c.fill();
    c.save(); c.clip();
    c.fillStyle = rgba(L.hairD, 0.4); c.fillRect(-rx * 3, -ry, rx * 6, len * 2);
    flow(c, L, r, 0, -ry, arcPts(16, -rx - vol - 3, len, rx + vol + 3, len, 2), 3, 3);
    c.restore();
  } else if (st === 'bob') {
    c.beginPath();
    c.moveTo(0, -ry - 3.2);
    c.bezierCurveTo(rx + 3, -ry - 3, rx + 4.5, -ry * 0.2, rx + 3.6, ry * 0.75);
    c.quadraticCurveTo(rx * 0.5, ry * 1.05, 0, ry * 0.95);
    c.quadraticCurveTo(-rx * 0.5, ry * 1.05, -rx - 3.6, ry * 0.75);
    c.bezierCurveTo(-rx - 4.5, -ry * 0.2, -rx - 3, -ry - 3, 0, -ry - 3.2);
    c.fillStyle = shade(L.hairD, -0.1); c.fill();
  } else if (st === 'bun') {
    const by = -ry - 4.5;
    c.beginPath(); c.arc(0, by, 6.8, 0, TAU);
    c.fillStyle = rgrad(c, -2, by - 2.5, 0.5, 7.5, [[0, L.hairL], [0.6, L.hair], [1, L.hairD]]); c.fill();
    c.strokeStyle = rgba(L.hairD, 0.55); c.lineWidth = 0.3;
    for (let k = 0; k < 7; k++) { c.beginPath(); c.arc(0, by, 1.5 + k * 0.75, k * 0.9, k * 0.9 + 3.6); c.stroke(); }
    c.strokeStyle = rgba(L.hairL, 0.5);
    for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(-0.5, by - 0.5, 2.2 + k * 1.1, 3.6 + k, 5.4 + k); c.stroke(); }
  } else if (st === 'ponytail') {
    c.beginPath();
    c.moveTo(rx * 0.3, -ry * 0.9);
    c.bezierCurveTo(rx + 9, -ry * 0.9, rx + 8, ry * 0.6, rx + 5, ry * 1.6);
    c.quadraticCurveTo(rx + 3.5, ry * 2.4, rx + 1.2, ry * 2.6);
    c.quadraticCurveTo(rx + 2.5, ry * 1.4, rx + 1, ry * 0.4);
    c.quadraticCurveTo(rx * 0.7, -ry * 0.3, rx * 0.2, -ry * 0.55);
    c.closePath();
    c.fillStyle = hairFill(c, L, -ry, ry * 2.6); c.fill();
    c.save(); c.clip();
    flow(c, L, r, rx * 0.9, -ry * 0.8, arcPts(10, rx + 1, ry * 2.4, rx + 7, ry * 1.2, 0), 2, 3);
    c.restore();
  } else if (st === 'braids') {
    c.beginPath();
    c.ellipse(0, -ry * 0.25, rx + 2.2, ry * 0.95, 0, 0, TAU);
    c.fillStyle = L.hairD; c.fill();
  } else if (st === 'curly') {
    const pts = L.curls.back;
    for (const [x, y, rr] of pts) curl(c, L, x, y, rr, r);
  } else if (st === 'hijab') {
    c.beginPath();
    c.moveTo(0, -ry - 4);
    c.bezierCurveTo(rx + 5, -ry - 4, rx + 6, -ry * 0.2, rx + 6, ry * 0.8);
    c.bezierCurveTo(rx + 7, ry * 1.4, rx + 10, ry * 1.8, rx + 11, ry * 2.35);
    c.lineTo(-rx - 11, ry * 2.35);
    c.bezierCurveTo(-rx - 10, ry * 1.8, -rx - 7, ry * 1.4, -rx - 6, ry * 0.8);
    c.bezierCurveTo(-rx - 6, -ry * 0.2, -rx - 5, -ry - 4, 0, -ry - 4);
    c.fillStyle = shade(L.hijabC, -0.3); c.fill();
  } else if (st === 'headwrap') {
    // a little hair at the nape
    c.beginPath(); c.ellipse(0, -ry * 0.2, rx + 1.5, ry * 0.9, 0, 0, TAU); c.fillStyle = L.hairD; c.fill();
  } else if (st === 'balding' || st === 'short' || st === 'side' || st === 'slick' || st === 'spiky' || st === 'pixie') {
    if (st !== 'balding') {
      c.beginPath(); c.ellipse(0, -ry * 0.25, rx + 1.4, ry * 0.95, 0, 0, TAU);
      c.fillStyle = shade(L.hairD, -0.1); c.fill();
    }
  }
  c.restore();
}

function curl(c, L, x, y, rr, r) {
  c.fillStyle = rgrad(c, x - rr * 0.35, y - rr * 0.4, rr * 0.1, rr * 1.1, [[0, L.hairL], [0.55, L.hair], [1, L.hairD]]);
  c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill();
  c.strokeStyle = rgba(L.hairD, 0.6); c.lineWidth = 0.28;
  c.beginPath(); c.arc(x + 0.2, y + 0.2, rr * 0.55, 0.4 + r() * 2, 3.6 + r() * 2); c.stroke();
  c.strokeStyle = rgba('#ffffff', 0.22); c.lineWidth = 0.35;
  c.beginPath(); c.arc(x, y, rr * 0.7, 3.6, 4.8); c.stroke();
}

export function drawHairFront(c, L) {
  const { rx, ry } = L;
  const r = prng(L.seed + 23);
  const st = L.hairStyle;
  c.save();
  c.lineJoin = 'round';
  const hairline = (L.age >= 3 && st !== 'bun') ? 0.66 : 0.6;
  switch (st) {
    case 'short': case 'spiky': case 'slick': case 'side': case 'pixie': case 'ponytail': case 'braids': case 'bun': {
      const hl = st === 'slick' ? 0.68 : st === 'ponytail' || st === 'braids' || st === 'bun' ? 0.62 : hairline;
      capPath(c, L, hl, 0, st === 'slick' ? 2.0 : 2.6);
      c.fillStyle = hairFill(c, L, -ry - 3, ry * 0.1); c.fill();
      c.save(); c.clip();
      if (st === 'slick') {
        // comb lines running back from the hairline
        c.lineCap = 'round';
        for (let k = 0; k < 34; k++) {
          const t = k / 33;
          const x0 = lerp(-rx * 0.9, rx * 0.9, t);
          c.strokeStyle = rgba(k % 3 ? L.hairD : L.hairL, 0.45); c.lineWidth = 0.3;
          c.beginPath(); c.moveTo(x0, -ry * 0.55); c.quadraticCurveTo(x0 * 1.05, -ry * 0.95, x0 * 0.5, -ry - 3); c.stroke();
        }
        sheen(c, L, -1, -ry * 0.62, rx * 0.8, ry * 0.42, -2.9, -0.4);
      } else if (st === 'ponytail' || st === 'braids' || st === 'bun') {
        flow(c, L, r, 0, -ry - 2, [...arcPts(9, -rx - 1, -ry * 0.05, -rx * 0.3, -ry * 0.62, -3), ...arcPts(9, rx * 0.3, -ry * 0.62, rx + 1, -ry * 0.05, -3)], 1.5, 3);
        c.strokeStyle = rgba(L.hairD, 0.7); c.lineWidth = 0.4;
        c.beginPath(); c.moveTo(0, -ry - 3); c.lineTo(0, -ry * 0.62); c.stroke();
        sheen(c, L, 0, -ry * 0.55, rx * 0.85, ry * 0.42);
      } else {
        flow(c, L, r, -rx * 0.2, -ry - 1.5, arcPts(16, -rx - 1, ry * 0.05, rx + 1, ry * 0.05, -ry * 0.62), 2, 2);
        sheen(c, L, 0, -ry * 0.5, rx * 0.8, ry * 0.45);
      }
      c.restore();
      if (st === 'side' || st === 'pixie') {
        // side-swept fringe
        c.beginPath();
        c.moveTo(-rx * 0.45, -ry - 2);
        c.bezierCurveTo(rx * 0.1, -ry * 0.95, rx * 0.6, -ry * 0.75, rx * 0.92, -ry * (st === 'pixie' ? 0.25 : 0.4));
        c.bezierCurveTo(rx * 0.55, -ry * 0.55, rx * 0.1, -ry * 0.5, -rx * 0.35, -ry * 0.62);
        c.quadraticCurveTo(-rx * 0.7, -ry * 0.62, -rx * 0.85, -ry * 0.35);
        c.quadraticCurveTo(-rx * 0.9, -ry * 0.85, -rx * 0.45, -ry - 2);
        c.fillStyle = hairFill(c, L, -ry - 2, -ry * 0.3); c.fill();
        c.save(); c.clip();
        flow(c, L, r, -rx * 0.45, -ry - 1.5, arcPts(12, -rx * 0.4, -ry * 0.55, rx * 0.95, -ry * 0.35, 1), 1.2, 3);
        sheen(c, L, rx * 0.1, -ry * 0.55, rx * 0.6, ry * 0.25, -2.6, -1.0);
        c.restore();
        c.strokeStyle = rgba(L.hairD, 0.8); c.lineWidth = 0.4;
        c.beginPath(); c.moveTo(-rx * 0.45, -ry - 2.2); c.quadraticCurveTo(-rx * 0.5, -ry * 0.9, -rx * 0.62, -ry * 0.75); c.stroke();
        if (st === 'pixie') {
          c.fillStyle = L.hair;
          for (const s of [-1, 1]) {
            c.beginPath(); c.moveTo(s * rx * 0.88, -ry * 0.3); c.quadraticCurveTo(s * (rx + 1.6), ry * 0.1, s * rx * 0.95, ry * 0.35);
            c.quadraticCurveTo(s * rx * 0.9, ry * 0.05, s * rx * 0.8, -ry * 0.2); c.fill();
          }
        }
      }
      if (st === 'spiky') {
        const spike = (bx, by, tx, ty, w) => {
          const dx = tx - bx, dy = ty - by, l = Math.hypot(dx, dy), nx = -dy / l * w, ny = dx / l * w;
          c.beginPath();
          c.moveTo(bx + nx, by + ny);
          c.quadraticCurveTo((bx + tx) / 2 + nx * 0.5 + dx * 0.1, (by + ty) / 2 + ny * 0.5, tx, ty);
          c.quadraticCurveTo((bx + tx) / 2 - nx * 0.3, (by + ty) / 2 - ny * 0.3, bx - nx, by - ny);
          c.closePath();
          c.fillStyle = hairFill(c, L, Math.min(by, ty), Math.max(by, ty) + 2); c.fill();
          c.strokeStyle = rgba(L.hairL, 0.45); c.lineWidth = 0.35;
          c.beginPath(); c.moveTo(bx + nx * 0.3, by + ny * 0.3); c.quadraticCurveTo((bx + tx) / 2, (by + ty) / 2, tx, ty); c.stroke();
        };
        for (let k = 0; k < 9; k++) {
          const a = lerp(-2.75, -0.4, k / 8) + (r() - 0.5) * 0.1;
          const bx = Math.cos(a) * (rx - 1), by = Math.sin(a) * (ry - 1) - 2;
          const len = 5 + r() * 3;
          spike(bx, by, Math.cos(a - 0.25) * (rx + len), Math.sin(a - 0.25) * (ry + len) - 2, 3.6);
        }
        // fringe spikes over the forehead
        for (let k = 0; k < 6; k++) {
          const x = lerp(-rx * 0.75, rx * 0.65, k / 5) + (r() - 0.5);
          spike(x - 1, -ry * 0.78, x + 2 + r() * 1.5, -ry * (0.34 + r() * 0.12), 2.4);
        }
      }
      if (st === 'braids') {
        for (const s of [-1, 1]) {
          for (let k = 0; k < 11; k++) {
            const y = ry * 0.2 + k * 3.4, x = s * (rx + 1.5 + k * 0.45);
            c.save(); c.translate(x, y); c.rotate(s * (k % 2 ? 0.35 : -0.35));
            c.beginPath(); c.ellipse(0, 0, 2.6 - k * 0.06, 2.1, 0, 0, TAU);
            c.fillStyle = rgrad(c, -0.8, -0.8, 0.2, 3, [[0, L.hairL], [0.6, L.hair], [1, L.hairD]]); c.fill();
            c.strokeStyle = rgba(L.hairD, 0.6); c.lineWidth = 0.3; c.beginPath(); c.arc(0, 0.5, 1.6, 3.6, 5.8); c.stroke();
            c.restore();
          }
          c.fillStyle = L.accent2 || '#e0c060';
          c.beginPath(); c.ellipse(s * (rx + 6.5), ry * 0.2 + 11 * 3.4 - 0.6, 1.6, 1, 0, 0, TAU); c.fill();
          c.fillStyle = L.hair;
          c.beginPath(); c.moveTo(s * (rx + 5.2), ry * 0.2 + 11 * 3.4); c.lineTo(s * (rx + 8), ry * 0.2 + 11 * 3.4 + 4); c.lineTo(s * (rx + 4.8), ry * 0.2 + 11 * 3.4 + 4.2); c.fill();
        }
      }
      if (st === 'bun' || st === 'ponytail') {
        // wisps
        c.strokeStyle = rgba(L.hair, 0.8); c.lineWidth = 0.3;
        for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * rx * 0.75, -ry * 0.48); c.quadraticCurveTo(s * (rx + 0.5), -ry * 0.1, s * rx * 0.88, ry * 0.25); c.stroke(); }
      }
      if (st !== 'pixie' && st !== 'braids') {
        // sideburns
        c.fillStyle = L.hairD;
        for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * rx * 0.9, -ry * 0.2); c.lineTo(s * (rx * 0.97), ry * (L.female ? 0.02 : 0.16)); c.lineTo(s * rx * 0.86, ry * (L.female ? 0.0 : 0.12)); c.closePath(); c.fill(); }
      }
      break;
    }
    case 'bob': {
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(s * 0.5, -ry - 3);
        c.bezierCurveTo(s * (rx + 2.5), -ry - 2.8, s * (rx + 4), -ry * 0.2, s * (rx + 3.2), ry * 0.78);
        c.quadraticCurveTo(s * (rx * 0.8), ry * 0.92, s * rx * 0.7, ry * 0.7);
        c.bezierCurveTo(s * rx * 0.95, ry * 0.2, s * rx * 0.92, -ry * 0.3, s * rx * 0.7, -ry * 0.42);
        c.lineTo(s * 0.5, -ry * 0.42);
        c.closePath();
        c.fillStyle = hairFill(c, L, -ry - 3, ry * 0.8); c.fill();
        c.save(); c.clip();
        flow(c, L, r, s * rx * 0.2, -ry - 2.5, arcPts(9, s * rx * 0.1, -ry * 0.42, s * (rx + 3.5), ry * 0.78, 1), 2, 3);
        c.restore();
      }
      // straight bangs
      c.beginPath();
      c.moveTo(-rx * 0.78, -ry * 0.45);
      for (let k = 0; k <= 8; k++) c.lineTo(lerp(-rx * 0.78, rx * 0.78, k / 8), -ry * 0.42 + (k % 2) * 0.7);
      c.lineTo(rx * 0.78, -ry * 0.75); c.quadraticCurveTo(0, -ry - 2.6, -rx * 0.78, -ry * 0.75); c.closePath();
      c.fillStyle = hairFill(c, L, -ry - 2.6, -ry * 0.4); c.fill();
      c.save(); c.clip();
      flow(c, L, r, 0, -ry - 2.6, arcPts(14, -rx * 0.8, -ry * 0.4, rx * 0.8, -ry * 0.4, 0), 1, 2);
      c.restore();
      sheen(c, L, 0, -ry * 0.48, rx * 0.95, ry * 0.5, -2.7, -0.5);
      break;
    }
    case 'long': case 'wavy': {
      const len = ry * 2.85, wave = st === 'wavy' ? 1.6 : 0.35, vol = st === 'wavy' ? 6 : 3;
      for (const s of [-1, 1]) {
        curtain(c, L, s, len - s * 2, wave, vol);
        c.fillStyle = hairFill(c, L, -ry - 3, len); c.fill();
        c.save(); c.clip();
        flow(c, L, r, s * 1.5, -ry - 2.6, arcPts(10, s * (rx - 1), len, s * (rx + vol + 4), len, 0), 3, 3);
        flow(c, L, r, s * 1, -ry - 2.6, arcPts(6, s * rx * 0.4, -ry * 0.7, s * (rx + 2), ry * 0.2, 0), 1, 2);
        c.restore();
      }
      sheen(c, L, 0, -ry * 0.45, rx * 0.95, ry * 0.55, -2.6, -0.55);
      c.strokeStyle = rgba(L.hairD, 0.8); c.lineWidth = 0.45;
      c.beginPath(); c.moveTo(0, -ry - 2.7); c.lineTo(0.3, -ry * 0.8); c.stroke();
      break;
    }
    case 'curly': {
      for (const [x, y, rr] of L.curls.front) curl(c, L, x, y, rr, r);
      break;
    }
    case 'balding': {
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(s * rx * 0.72, -ry * 0.58);
        c.bezierCurveTo(s * (rx + 2.8), -ry * 0.55, s * (rx + 2.6), ry * 0.0, s * (rx + 0.8), ry * 0.22);
        c.quadraticCurveTo(s * rx * 0.9, ry * 0.05, s * rx * 0.92, -ry * 0.15);
        c.quadraticCurveTo(s * rx * 0.86, -ry * 0.42, s * rx * 0.72, -ry * 0.58);
        c.fillStyle = hairFill(c, L, -ry * 0.6, ry * 0.2); c.fill();
        c.save(); c.clip();
        flow(c, L, r, s * rx * 0.7, -ry * 0.6, arcPts(6, s * (rx + 2), -ry * 0.2, s * rx, ry * 0.2, 0), 1, 3);
        c.restore();
      }
      softSpot(c, -rx * 0.25, -ry * 0.72, 5.5, '#ffffff', 0.35);
      break;
    }
    case 'bald':
      softSpot(c, -rx * 0.25, -ry * 0.72, 5.5, '#ffffff', 0.38);
      break;
    case 'headwrap': {
      const c1 = L.hairC0, c2 = L.wrapC2;
      c.beginPath();
      c.moveTo(-rx - 1.6, -ry * 0.25);
      c.bezierCurveTo(-rx - 4, -ry - 6, -rx * 0.6, -ry - 15, rx * 0.2, -ry - 15);
      c.bezierCurveTo(rx + 6, -ry - 14, rx + 4, -ry * 0.6, rx + 1.6, -ry * 0.25);
      c.quadraticCurveTo(0, -ry * 0.72, -rx - 1.6, -ry * 0.25);
      c.fillStyle = vgrad(c, -ry - 15, -ry * 0.3, [[0, shade(c1, 0.2)], [0.6, c1], [1, shade(c1, -0.3)]]); c.fill();
      c.save(); c.clip();
      // wrapped bands of patterned fabric
      for (let k = 0; k < 7; k++) {
        const y0 = -ry * 0.42 - k * 3.4, bend = 3 + k * 0.6;
        c.beginPath();
        c.moveTo(-rx - 6, y0 + 4); c.quadraticCurveTo(0, y0 - bend, rx + 6, y0 - 2 - k * 0.8);
        c.lineTo(rx + 6, y0 - 5.2 - k * 0.8); c.quadraticCurveTo(0, y0 - bend - 3.4, -rx - 6, y0 + 0.6);
        c.closePath();
        c.fillStyle = k % 2 ? shade(c1, -0.12) : shade(c1, 0.05); c.fill();
        c.strokeStyle = rgba(shade(c1, -0.5), 0.5); c.lineWidth = 0.5; c.stroke();
        // motif along the band
        for (let j = 0; j < 9; j++) {
          const t = j / 8, x = lerp(-rx - 3, rx + 3, t);
          const y = lerp(y0 + 2.3, y0 - 3.6 - k * 0.8, t) - Math.sin(t * Math.PI) * bend * 0.55;
          if (k % 2) { c.fillStyle = c2; c.beginPath(); c.moveTo(x, y - 1.1); c.lineTo(x + 0.9, y); c.lineTo(x, y + 1.1); c.lineTo(x - 0.9, y); c.closePath(); c.fill(); }
          else { c.fillStyle = rgba('#fff4d8', 0.85); c.beginPath(); c.arc(x, y, 0.45, 0, TAU); c.fill(); }
        }
      }
      c.fillStyle = vgrad(c, -ry - 15, -ry * 0.3, [[0, 'rgba(255,255,255,0.18)'], [0.5, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,0.25)']]);
      c.fillRect(-rx * 2, -ry * 2.2, rx * 4, ry * 2);
      c.restore();
      // knot
      c.beginPath(); c.ellipse(rx * 0.35, -ry - 11, 4.5, 3.2, 0.5, 0, TAU);
      c.fillStyle = rgrad(c, rx * 0.2, -ry - 12, 0.5, 5, [[0, shade(c1, 0.3)], [1, shade(c1, -0.25)]]); c.fill();
      c.strokeStyle = rgba(shade(c1, -0.5), 0.5); c.lineWidth = 0.5; c.stroke();
      break;
    }
    case 'hijab': {
      const hc = L.hijabC;
      c.beginPath();
      c.moveTo(0, -ry - 4);
      c.bezierCurveTo(rx + 5, -ry - 4, rx + 6, -ry * 0.2, rx + 5.5, ry * 0.8);
      c.bezierCurveTo(rx + 6.5, ry * 1.35, rx + 9, ry * 1.75, rx + 10, ry * 2.3);
      c.quadraticCurveTo(0, ry * 2.55, -rx - 10, ry * 2.3);
      c.bezierCurveTo(-rx - 9, ry * 1.75, -rx - 6.5, ry * 1.35, -rx - 5.5, ry * 0.8);
      c.bezierCurveTo(-rx - 6, -ry * 0.2, -rx - 5, -ry - 4, 0, -ry - 4);
      c.closePath();
      // face opening (counter-clockwise for even-odd)
      c.moveTo(0, -ry * 0.62);
      c.bezierCurveTo(-rx * 0.7, -ry * 0.64, -rx * 0.98, -ry * 0.25, -rx * 0.97, ry * 0.2);
      c.bezierCurveTo(-rx * 0.95, ry * 0.75, -rx * 0.5, ry * 1.12, 0, ry * 1.12);
      c.bezierCurveTo(rx * 0.5, ry * 1.12, rx * 0.95, ry * 0.75, rx * 0.97, ry * 0.2);
      c.bezierCurveTo(rx * 0.98, -ry * 0.25, rx * 0.7, -ry * 0.64, 0, -ry * 0.62);
      c.closePath();
      c.fillStyle = rgrad(c, -rx * 0.5, -ry * 0.6, 2, ry * 3, [[0, shade(hc, 0.25)], [0.5, hc], [1, shade(hc, -0.35)]]);
      c.fill('evenodd');
      c.save(); c.clip('evenodd');
      c.lineCap = 'round';
      for (let k = 0; k < 7; k++) {
        c.strokeStyle = rgba(shade(hc, -0.5), 0.3); c.lineWidth = 0.9;
        const s = k % 2 ? 1 : -1;
        c.beginPath(); c.moveTo(s * (rx * 0.9 + k * 0.6), ry * (0.2 + k * 0.12)); c.quadraticCurveTo(s * (rx + 4 + k), ry * (1.1 + k * 0.1), s * (rx * 0.3 + k * 1.5), ry * (1.6 + k * 0.18)); c.stroke();
      }
      c.strokeStyle = rgba('#ffffff', 0.18); c.lineWidth = 1.6;
      c.beginPath(); c.ellipse(0, -ry * 0.2, rx + 2, ry + 1.5, 0, 3.4, 4.6); c.stroke();
      c.restore();
      // inner edge band
      c.strokeStyle = shade(hc, -0.2); c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(-rx * 0.97, ry * 0.2); c.bezierCurveTo(-rx * 0.98, -ry * 0.25, -rx * 0.7, -ry * 0.64, 0, -ry * 0.62);
      c.bezierCurveTo(rx * 0.7, -ry * 0.64, rx * 0.98, -ry * 0.25, rx * 0.97, ry * 0.2); c.stroke();
      // brooch
      c.fillStyle = rgrad(c, rx * 0.55, ry * 1.25, 0.2, 1.6, [[0, '#fff8d0'], [1, '#c8a040']]);
      c.beginPath(); c.arc(rx * 0.6, ry * 1.3, 1.3, 0, TAU); c.fill();
      break;
    }
  }
  c.restore();
  drawHat(c, L, r);
}

// ───────────────────────────────────────────── hats
function hatBack(c, L) {
  const { rx, ry } = L;
  const t = L.hat;
  if (t === 'sunhat' || t === 'fedora' || t === 'safari') {
    const W = t === 'sunhat' ? rx * 2.35 : t === 'fedora' ? rx * 1.6 : rx * 1.55;
    const H = t === 'sunhat' ? 5 : 3.4;
    const y = t === 'sunhat' ? -ry * 0.62 : -ry * 0.6;
    c.beginPath(); c.ellipse(0, y, W, H, 0, Math.PI, TAU);
    c.lineTo(W, y); c.closePath();
    c.fillStyle = shade(L.hatC, -0.3); c.fill();
  }
  if (t === 'hood') {
    c.beginPath();
    c.moveTo(0, -ry - 8);
    c.bezierCurveTo(rx + 9, -ry - 8, rx + 10, -ry * 0.2, rx + 11, ry * 1.2);
    c.quadraticCurveTo(rx + 16, ry * 2.2, rx + 20, ry * 3);
    c.lineTo(-rx - 20, ry * 3);
    c.quadraticCurveTo(-rx - 16, ry * 2.2, -rx - 11, ry * 1.2);
    c.bezierCurveTo(-rx - 10, -ry * 0.2, -rx - 9, -ry - 8, 0, -ry - 8);
    c.fillStyle = shade(L.hatC, -0.45); c.fill();
  }
}

function drawHat(c, L, r) {
  const { rx, ry } = L;
  const t = L.hat;
  if (!t) return;
  const C = L.hatC, C2 = L.hatC2;
  c.save();
  c.lineJoin = 'round';
  if (t === 'captain') {
    // crown
    c.beginPath();
    c.moveTo(-rx - 1.2, -ry * 0.55);
    c.lineTo(-rx - 4, -ry - 6);
    c.quadraticCurveTo(0, -ry - 11, rx + 4, -ry - 6);
    c.lineTo(rx + 1.2, -ry * 0.55);
    c.closePath();
    c.fillStyle = vgrad(c, -ry - 10, -ry * 0.55, [[0, '#ffffff'], [0.7, C], [1, shade(C, -0.2)]]); c.fill();
    c.strokeStyle = rgba('#000000', 0.15); c.lineWidth = 0.4; c.stroke();
    // band
    c.beginPath();
    c.moveTo(-rx - 1.3, -ry * 0.55); c.lineTo(-rx - 2.2, -ry * 0.9); c.quadraticCurveTo(0, -ry * 1.02, rx + 2.2, -ry * 0.9); c.lineTo(rx + 1.3, -ry * 0.55);
    c.quadraticCurveTo(0, -ry * 0.62, -rx - 1.3, -ry * 0.55);
    c.fillStyle = vgrad(c, -ry, -ry * 0.55, [[0, shade(C2, 0.15)], [1, shade(C2, -0.3)]]); c.fill();
    // gold cord
    c.strokeStyle = '#e8c050'; c.lineWidth = 0.7;
    c.beginPath(); c.moveTo(-rx - 1.6, -ry * 0.7); c.quadraticCurveTo(0, -ry * 0.8, rx + 1.6, -ry * 0.7); c.stroke();
    // visor
    c.beginPath();
    c.moveTo(-rx - 0.5, -ry * 0.58); c.quadraticCurveTo(0, -ry * 0.66, rx + 0.5, -ry * 0.58);
    c.quadraticCurveTo(rx * 0.6, -ry * 0.3, 0, -ry * 0.28); c.quadraticCurveTo(-rx * 0.6, -ry * 0.3, -rx - 0.5, -ry * 0.58);
    c.fillStyle = vgrad(c, -ry * 0.62, -ry * 0.3, [[0, '#3a3a44'], [1, '#08080c']]); c.fill();
    c.strokeStyle = rgba('#ffffff', 0.35); c.lineWidth = 0.4;
    c.beginPath(); c.moveTo(-rx * 0.6, -ry * 0.52); c.quadraticCurveTo(0, -ry * 0.58, rx * 0.4, -ry * 0.53); c.stroke();
    // badge: anchor in laurels
    badgeAnchor(c, 0, -ry * 1.08);
  } else if (t === 'beanie') {
    c.beginPath();
    c.moveTo(-rx - 2.2, -ry * 0.4);
    c.bezierCurveTo(-rx - 3, -ry - 6, rx + 3, -ry - 6, rx + 2.2, -ry * 0.4);
    c.closePath();
    c.fillStyle = vgrad(c, -ry - 6, -ry * 0.4, [[0, shade(C, 0.2)], [1, shade(C, -0.2)]]); c.fill();
    c.save(); c.clip();
    c.strokeStyle = rgba(shade(C, -0.4), 0.4); c.lineWidth = 0.35;
    for (let y = -ry - 5; y < -ry * 0.6; y += 1.4) {
      c.beginPath();
      for (let x = -rx - 3; x < rx + 3; x += 1.6) { c.moveTo(x, y); c.lineTo(x + 0.8, y + 0.8); c.lineTo(x + 1.6, y); }
      c.stroke();
    }
    c.restore();
    // fold band with ribs
    c.beginPath();
    c.moveTo(-rx - 2.6, -ry * 0.32); c.quadraticCurveTo(0, -ry * 0.48, rx + 2.6, -ry * 0.32);
    c.lineTo(rx + 2.4, -ry * 0.68); c.quadraticCurveTo(0, -ry * 0.86, -rx - 2.4, -ry * 0.68); c.closePath();
    c.fillStyle = vgrad(c, -ry * 0.8, -ry * 0.32, [[0, shade(C2, 0.1)], [1, shade(C2, -0.25)]]); c.fill();
    c.save(); c.clip();
    c.strokeStyle = rgba(shade(C2, -0.5), 0.5); c.lineWidth = 0.5;
    for (let x = -rx - 3; x < rx + 3; x += 1.3) { c.beginPath(); c.moveTo(x, -ry * 0.9); c.lineTo(x, -ry * 0.3); c.stroke(); }
    c.restore();
    // pompom
    c.fillStyle = rgrad(c, -1, -ry - 7, 0.5, 4.5, [[0, shade(C2, 0.35)], [1, shade(C2, -0.2)]]);
    c.beginPath(); c.arc(0, -ry - 6, 3.8, 0, TAU); c.fill();
    c.strokeStyle = rgba(shade(C2, -0.4), 0.5); c.lineWidth = 0.25;
    for (let k = 0; k < 18; k++) { const a = r() * TAU; c.beginPath(); c.moveTo(Math.cos(a) * 2.6, -ry - 6 + Math.sin(a) * 2.6); c.lineTo(Math.cos(a) * 4.1, -ry - 6 + Math.sin(a) * 4.1); c.stroke(); }
  } else if (t === 'sunhat' || t === 'fedora' || t === 'safari') {
    const sun = t === 'sunhat', saf = t === 'safari';
    const W = sun ? rx * 2.35 : t === 'fedora' ? rx * 1.6 : rx * 1.55;
    const H = sun ? 5 : 3.4;
    const by = sun ? -ry * 0.62 : -ry * 0.6;
    // crown
    c.beginPath();
    if (t === 'fedora') {
      c.moveTo(-rx - 1.5, by);
      c.bezierCurveTo(-rx - 2, -ry - 8, -rx * 0.3, -ry - 7, 0, -ry - 5.5);
      c.bezierCurveTo(rx * 0.3, -ry - 7, rx + 2, -ry - 8, rx + 1.5, by);
    } else {
      c.moveTo(-rx - 1.8, by);
      c.bezierCurveTo(-rx - 2.4, -ry - (saf ? 9 : 7), rx + 2.4, -ry - (saf ? 9 : 7), rx + 1.8, by);
    }
    c.closePath();
    c.fillStyle = rgrad(c, -rx * 0.4, -ry - 3, 1, rx * 1.6, [[0, shade(C, 0.25)], [0.6, C], [1, shade(C, -0.3)]]); c.fill();
    if (sun) weave(c, -rx - 3, -ry - 8, rx * 2 + 6, ry * 0.5 + 8, C);
    if (saf) {
      c.strokeStyle = rgba(shade(C, -0.4), 0.5); c.lineWidth = 0.4;
      for (const k of [-0.5, 0, 0.5]) { c.beginPath(); c.moveTo(k * rx * 1.5, by); c.quadraticCurveTo(k * rx * 0.8, -ry - 6, 0, -ry - 7.5); c.stroke(); }
    }
    // band
    c.beginPath();
    c.moveTo(-rx - 1.7, by - 0.2); c.quadraticCurveTo(0, by + 1.2, rx + 1.7, by - 0.2);
    c.lineTo(rx + 1.9, by - 3); c.quadraticCurveTo(0, by - 1.6, -rx - 1.9, by - 3); c.closePath();
    c.fillStyle = vgrad(c, by - 3, by, [[0, shade(C2, 0.15)], [1, shade(C2, -0.25)]]); c.fill();
    // brim (front half)
    c.beginPath();
    c.ellipse(0, by, W, H, 0, 0, Math.PI);
    c.lineTo(-W + 2, by - 0.5);
    c.quadraticCurveTo(0, by + 1.8, W - 2, by - 0.5);
    c.closePath();
    c.fillStyle = vgrad(c, by - 1, by + H, [[0, shade(C, 0.1)], [1, shade(C, -0.35)]]); c.fill();
    if (sun) weave(c, -W, by - 1, W * 2, H + 1, C);
    c.strokeStyle = rgba(shade(C, -0.5), 0.5); c.lineWidth = 0.4;
    c.beginPath(); c.ellipse(0, by, W, H, 0, 0, Math.PI); c.stroke();
    if (sun) {
      // little flower on the band
      flower(c, rx * 0.9, by - 1.6, 2.2, '#f8f0f0', '#f0c030');
    }
  } else if (t === 'beret') {
    c.save(); c.translate(-1.5, -ry * 0.82); c.rotate(-0.16);
    c.beginPath(); c.ellipse(0, -2, rx + 4.5, 6.2, 0, 0, TAU);
    c.fillStyle = rgrad(c, -4, -5, 1, rx + 4, [[0, shade(C, 0.25)], [0.7, C], [1, shade(C, -0.35)]]); c.fill();
    c.strokeStyle = rgba('#ffffff', 0.12); c.lineWidth = 1.5; c.beginPath(); c.ellipse(0, -2.5, rx + 1, 4.2, 0, 3.4, 5.4); c.stroke();
    c.beginPath(); c.moveTo(-rx - 1, 2.2); c.quadraticCurveTo(0, 4.3, rx + 1, 2.2); c.strokeStyle = shade(C, -0.4); c.lineWidth = 1.2; c.stroke();
    c.fillStyle = shade(C, -0.2); c.fillRect(-0.4, -9.8, 0.8, 2);
    c.restore();
  } else if (t === 'cap') {
    c.beginPath();
    c.moveTo(-rx - 1.8, -ry * 0.42);
    c.bezierCurveTo(-rx - 2.6, -ry - 6, rx + 2.6, -ry - 6, rx + 1.8, -ry * 0.42);
    c.quadraticCurveTo(0, -ry * 0.55, -rx - 1.8, -ry * 0.42);
    c.fillStyle = rgrad(c, -rx * 0.4, -ry - 2, 1, rx * 1.7, [[0, shade(C, 0.3)], [0.6, C], [1, shade(C, -0.35)]]); c.fill();
    c.strokeStyle = rgba(shade(C, -0.5), 0.5); c.lineWidth = 0.35;
    for (const k of [-0.55, 0, 0.55]) { c.beginPath(); c.moveTo(k * rx * 1.5, -ry * 0.48); c.quadraticCurveTo(k * rx * 0.6, -ry - 3, 0, -ry - 3.6); c.stroke(); }
    c.fillStyle = shade(C, -0.3); c.beginPath(); c.arc(0, -ry - 3.5, 1, 0, TAU); c.fill();
    // logo
    c.fillStyle = C2; c.beginPath(); c.arc(0, -ry * 0.85, 3.2, 0, TAU); c.fill();
    c.fillStyle = C; c.font = 'bold 4.4px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('B', 0, -ry * 0.83);
    // brim
    c.beginPath();
    c.moveTo(-rx - 1, -ry * 0.44); c.quadraticCurveTo(0, -ry * 0.58, rx + 1, -ry * 0.44);
    c.quadraticCurveTo(rx * 0.9, -ry * 0.18, 0, -ry * 0.12); c.quadraticCurveTo(-rx * 0.9, -ry * 0.18, -rx - 1, -ry * 0.44);
    c.fillStyle = vgrad(c, -ry * 0.5, -ry * 0.12, [[0, shade(C, 0.1)], [1, shade(C, -0.45)]]); c.fill();
  } else if (t === 'tophat') {
    const by = -ry * 0.62, top = -ry - 26;
    c.beginPath();
    c.moveTo(-rx * 0.95, by - 1);
    c.lineTo(-rx * 1.05, top + 1);
    c.quadraticCurveTo(0, top - 2.4, rx * 1.05, top + 1);
    c.lineTo(rx * 0.95, by - 1);
    c.closePath();
    const g = c.createLinearGradient(-rx, 0, rx, 0);
    g.addColorStop(0, shade(C, -0.2)); g.addColorStop(0.25, shade(C, 0.35)); g.addColorStop(0.4, C); g.addColorStop(0.85, shade(C, -0.3)); g.addColorStop(1, shade(C, 0.1));
    c.fillStyle = g; c.fill();
    c.beginPath(); c.ellipse(0, top + 0.6, rx * 1.05, 2.2, 0, 0, TAU); c.fillStyle = shade(C, 0.15); c.fill();
    // band
    c.fillStyle = vgrad(c, by - 6, by - 1, [[0, shade(C2, 0.25)], [1, shade(C2, -0.3)]]);
    c.beginPath(); c.moveTo(-rx * 0.97, by - 6); c.quadraticCurveTo(0, by - 4.6, rx * 0.97, by - 6); c.lineTo(rx * 0.95, by - 1); c.quadraticCurveTo(0, by + 0.4, -rx * 0.95, by - 1); c.fill();
    // card tucked in the band
    c.save(); c.translate(rx * 0.55, by - 7); c.rotate(0.25);
    c.fillStyle = '#fdfaf2'; c.fillRect(-2.2, -3.2, 4.4, 6.2); c.strokeStyle = '#999'; c.lineWidth = 0.2; c.strokeRect(-2.2, -3.2, 4.4, 6.2);
    c.fillStyle = '#c01020'; c.font = 'bold 3.6px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('♥', 0, 0);
    c.restore();
    // brim
    c.beginPath();
    c.moveTo(-rx - 5, by - 2); c.quadraticCurveTo(-rx - 3, by + 1.6, 0, by + 1.4); c.quadraticCurveTo(rx + 3, by + 1.6, rx + 5, by - 2);
    c.quadraticCurveTo(rx + 2, by - 0.8, 0, by - 0.8); c.quadraticCurveTo(-rx - 2, by - 0.8, -rx - 5, by - 2);
    c.fillStyle = shade(C, 0.1); c.fill();
  } else if (t === 'crown') {
    const by = -ry * 0.6;
    // velvet cap
    c.beginPath(); c.moveTo(-rx - 1, by - 3); c.bezierCurveTo(-rx - 1, -ry - 12, rx + 1, -ry - 12, rx + 1, by - 3); c.closePath();
    c.fillStyle = rgrad(c, -3, -ry - 6, 1, rx * 1.4, [[0, shade(C2, 0.25)], [1, shade(C2, -0.4)]]); c.fill();
    // points
    const pts = 5;
    c.beginPath();
    c.moveTo(-rx - 2.2, by);
    for (let k = 0; k <= pts * 2; k++) {
      const t2 = k / (pts * 2);
      const x = lerp(-rx - 2.6, rx + 2.6, t2);
      const up = k % 2 === 0 ? -ry - 9 - (k === pts ? 3 : 0) + Math.abs(t2 - 0.5) * 6 : by - 5;
      c.lineTo(x, up);
    }
    c.lineTo(rx + 2.2, by);
    c.quadraticCurveTo(0, by + 1.6, -rx - 2.2, by);
    c.closePath();
    const g = c.createLinearGradient(-rx, 0, rx, 0);
    g.addColorStop(0, shade(C, -0.25)); g.addColorStop(0.3, shade(C, 0.45)); g.addColorStop(0.55, C); g.addColorStop(1, shade(C, -0.35));
    c.fillStyle = g; c.fill();
    c.strokeStyle = shade(C, -0.5); c.lineWidth = 0.4; c.stroke();
    for (let k = 0; k <= pts * 2; k += 2) {
      const t2 = k / (pts * 2);
      const x = lerp(-rx - 2.6, rx + 2.6, t2), y = -ry - 9 - (k === pts ? 3 : 0) + Math.abs(t2 - 0.5) * 6;
      c.fillStyle = rgrad(c, x - 0.4, y - 0.6, 0.1, 1.5, [[0, '#fffbe0'], [1, shade(C, -0.1)]]);
      c.beginPath(); c.arc(x, y - 0.6, 1.3, 0, TAU); c.fill();
    }
    // band + gems
    c.fillStyle = vgrad(c, by - 4.5, by + 1, [[0, shade(C, 0.3)], [1, shade(C, -0.3)]]);
    c.beginPath(); c.moveTo(-rx - 2.4, by - 4); c.quadraticCurveTo(0, by - 2.6, rx + 2.4, by - 4); c.lineTo(rx + 2.2, by); c.quadraticCurveTo(0, by + 1.6, -rx - 2.2, by); c.fill();
    const gems = ['#e0102a', '#1a60e0', '#10a050', '#1a60e0', '#e0102a'];
    gems.forEach((gc, k) => gem(c, lerp(-rx * 0.85, rx * 0.85, k / 4), by - 1.6, k === 2 ? 1.7 : 1.2, gc));
    gem(c, 0, -ry - 6, 1.8, '#e0102a');
  } else if (t === 'hood') {
    // the hood rim around the face
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(0, -ry - 8);
      c.bezierCurveTo(s * (rx + 9), -ry - 8, s * (rx + 10), -ry * 0.2, s * (rx + 11), ry * 1.2);
      c.quadraticCurveTo(s * (rx + 16), ry * 2.2, s * (rx + 20), ry * 3);
      c.lineTo(s * (rx + 12), ry * 3);
      c.quadraticCurveTo(s * (rx + 6), ry * 1.8, s * (rx + 2.5), ry * 0.6);
      c.bezierCurveTo(s * (rx + 3.5), -ry * 0.5, s * rx * 0.7, -ry - 2.5, 0, -ry - 2.5);
      c.closePath();
      c.fillStyle = rgrad(c, s * rx * 0.3, -ry, 2, ry * 3.5, [[0, shade(C, 0.15)], [0.5, C], [1, shade(C, -0.5)]]); c.fill();
      c.save(); c.clip();
      c.fillStyle = rgba(C2, 0.9);
      for (let k = 0; k < 9; k++) star(c, s * (rx + 2 + r() * 9), -ry + r() * ry * 3.4, 0.5 + r() * 0.6);
      c.restore();
      c.strokeStyle = C2; c.lineWidth = 0.7;
      c.beginPath();
      c.moveTo(s * (rx + 12), ry * 3); c.quadraticCurveTo(s * (rx + 6), ry * 1.8, s * (rx + 2.5), ry * 0.6);
      c.bezierCurveTo(s * (rx + 3.5), -ry * 0.5, s * rx * 0.7, -ry - 2.5, 0, -ry - 2.5);
      c.stroke();
    }
    // circlet with a gem
    c.strokeStyle = '#e8c860'; c.lineWidth = 0.6;
    c.beginPath(); c.moveTo(-rx * 0.9, -ry * 0.62); c.quadraticCurveTo(0, -ry * 0.78, rx * 0.9, -ry * 0.62); c.stroke();
    c.beginPath(); c.moveTo(-1.8, -ry * 0.72); c.lineTo(0, -ry * 0.55); c.lineTo(1.8, -ry * 0.72); c.lineTo(0, -ry * 0.9); c.closePath();
    c.fillStyle = rgrad(c, -0.4, -ry * 0.76, 0.1, 2.2, [[0, '#f8e0ff'], [0.5, '#a040e0'], [1, '#400a60']]); c.fill();
  } else if (t === 'headphones') {
    c.strokeStyle = C2; c.lineWidth = 2.4; c.lineCap = 'round';
    c.beginPath(); c.ellipse(0, -ry * 0.05, rx + 2.4, ry + 2.6, 0, Math.PI * 1.04, Math.PI * 1.96); c.stroke();
    c.strokeStyle = rgba('#ffffff', 0.25); c.lineWidth = 0.6;
    c.beginPath(); c.ellipse(0, -ry * 0.05, rx + 2.2, ry + 2.5, 0, Math.PI * 1.2, Math.PI * 1.5); c.stroke();
    for (const s of [-1, 1]) {
      const x = s * (rx + 1.8);
      c.fillStyle = vgrad(c, -5, 6, [[0, shade(C, 0.25)], [1, shade(C, -0.35)]]);
      c.beginPath(); c.ellipse(x, 1, 3.2, 5.4, 0, 0, TAU); c.fill();
      c.fillStyle = shade(C2, -0.2); c.beginPath(); c.ellipse(x - s * 1.6, 1, 1.4, 4.6, 0, 0, TAU); c.fill();
      c.fillStyle = rgba('#ffffff', 0.35); c.beginPath(); c.ellipse(x - 0.8, -1.6, 0.9, 2.2, 0.3, 0, TAU); c.fill();
      c.fillStyle = '#5af0ff'; c.beginPath(); c.arc(x + s * 0.8, 3, 0.55, 0, TAU); c.fill();
    }
  } else if (t === 'flower') {
    flower(c, -rx * 0.92, -ry * 0.5, 4.4, C, '#f8e050');
    leaf(c, -rx * 0.92 - 4, -ry * 0.5 + 3, 0.6);
  } else if (t === 'flowers') {
    for (let k = 0; k < 9; k++) {
      const a = lerp(-2.95, -0.2, k / 8);
      const x = Math.cos(a) * (rx + 0.8), y = Math.sin(a) * (ry * 0.85) - ry * 0.2;
      if (k % 2) leaf(c, x, y + 1, a + 1.5);
    }
    for (let k = 0; k < 9; k++) {
      const a = lerp(-2.95, -0.2, k / 8);
      const x = Math.cos(a) * (rx + 0.8), y = Math.sin(a) * (ry * 0.85) - ry * 0.2;
      flower(c, x, y, 2.0 + (k % 3) * 0.3, k % 2 ? C2 : C, k % 2 ? '#f8f0a0' : '#e08030');
    }
  }
  c.restore();
}

function weave(c, x, y, w, h, C) {
  c.save(); c.clip();
  c.strokeStyle = rgba(shade(C, -0.45), 0.35); c.lineWidth = 0.3;
  c.beginPath();
  for (let k = -h; k < w; k += 1.4) { c.moveTo(x + k, y); c.lineTo(x + k + h, y + h); }
  for (let k = 0; k < w + h; k += 1.4) { c.moveTo(x + k, y); c.lineTo(x + k - h, y + h); }
  c.stroke();
  c.restore();
}
export function flower(c, x, y, s, col, mid) {
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU - Math.PI / 2;
    c.fillStyle = rgrad(c, x + Math.cos(a) * s * 0.4, y + Math.sin(a) * s * 0.4, 0.1, s * 0.75, [[0, shade(col, 0.35)], [1, shade(col, -0.2)]]);
    c.beginPath(); c.ellipse(x + Math.cos(a) * s * 0.55, y + Math.sin(a) * s * 0.55, s * 0.55, s * 0.38, a, 0, TAU); c.fill();
  }
  c.fillStyle = rgrad(c, x - s * 0.1, y - s * 0.1, 0.05, s * 0.35, [[0, shade(mid, 0.4)], [1, shade(mid, -0.2)]]);
  c.beginPath(); c.arc(x, y, s * 0.28, 0, TAU); c.fill();
}
function leaf(c, x, y, a) {
  c.save(); c.translate(x, y); c.rotate(a);
  c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(2, -1.6, 4.2, 0); c.quadraticCurveTo(2, 1.6, 0, 0);
  c.fillStyle = '#3a8a3a'; c.fill();
  c.strokeStyle = '#2a6a2a'; c.lineWidth = 0.2; c.beginPath(); c.moveTo(0, 0); c.lineTo(4, 0); c.stroke();
  c.restore();
}
function star(c, x, y, s) {
  c.beginPath();
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU, rr = k % 2 ? s * 0.35 : s; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.closePath(); c.fill();
}
export function gem(c, x, y, s, col) {
  c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s * 0.8, y); c.lineTo(x, y + s); c.lineTo(x - s * 0.8, y); c.closePath();
  c.fillStyle = rgrad(c, x - s * 0.3, y - s * 0.3, 0.05, s * 1.1, [[0, '#ffffff'], [0.3, shade(col, 0.3)], [1, shade(col, -0.45)]]); c.fill();
  c.strokeStyle = rgba('#000000', 0.3); c.lineWidth = 0.15; c.stroke();
}
function badgeAnchor(c, x, y) {
  c.save(); c.translate(x, y);
  c.strokeStyle = '#e8c050'; c.lineWidth = 0.5; c.lineCap = 'round';
  for (const s of [-1, 1]) {
    c.beginPath(); c.arc(s * 0.2, 0.6, 3.4, s > 0 ? -0.9 : Math.PI + 0.9, s > 0 ? 1.0 : Math.PI - 1.0, s < 0); c.stroke();
    for (let k = 0; k < 4; k++) { const a = (s > 0 ? -0.6 : Math.PI + 0.6) + s * k * 0.45; c.beginPath(); c.ellipse(Math.cos(a) * 3.6, 0.6 + Math.sin(a) * 3.6, 0.8, 0.35, a + 1.2, 0, TAU); c.fillStyle = '#e8c050'; c.fill(); }
  }
  c.beginPath(); c.moveTo(0, -2.2); c.lineTo(0, 2.6); c.moveTo(-1.4, -1.2); c.lineTo(1.4, -1.2);
  c.moveTo(-2, 1.4); c.quadraticCurveTo(0, 3.6, 2, 1.4); c.stroke();
  c.beginPath(); c.arc(0, -2.7, 0.6, 0, TAU); c.stroke();
  c.restore();
}

// ───────────────────────────────────────────── glasses (live)
export function drawGlasses(c, L, eL, eR, y, T, P) {
  const g = L.glasses;
  if (!g || g === 'none') return;
  const col = L.glassesC;
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round';
  const lens = (x, sq) => {
    c.beginPath();
    if (g === 'round') c.ellipse(x, y, 3.6 * sq, 3.4, 0, 0, TAU);
    else if (g === 'square') { const w = 4.1 * sq, h = 2.9; c.moveTo(x - w, y - h); c.lineTo(x + w, y - h); c.quadraticCurveTo(x + w + 0.3, y + h, x + w - 1, y + h); c.lineTo(x - w + 1, y + h); c.quadraticCurveTo(x - w - 0.3, y + h, x - w, y - h); c.closePath(); }
    else if (g === 'half') { const w = 3.9 * sq; c.moveTo(x - w, y + 0.3); c.lineTo(x + w, y + 0.3); c.quadraticCurveTo(x + w, y + 3.3, x, y + 3.3); c.quadraticCurveTo(x - w, y + 3.3, x - w, y + 0.3); c.closePath(); }
    else if (g === 'cateye') { const w = 4.1 * sq, o = x < (eL + eR) / 2 ? -1 : 1; c.moveTo(x - o * w * 0.9, y - 2.6); c.quadraticCurveTo(x, y - 3.4, x + o * (w + 1.4), y - 3.8); c.quadraticCurveTo(x + o * w, y + 3.2, x, y + 3); c.quadraticCurveTo(x - o * w, y + 2.8, x - o * w * 0.9, y - 2.6); c.closePath(); }
    else if (g === 'sunglasses') { const w = 4.4 * sq; c.moveTo(x - w, y - 2.6); c.lineTo(x + w, y - 2.6); c.bezierCurveTo(x + w + 0.4, y + 2, x + w * 0.3, y + 3.8, x, y + 3.6); c.bezierCurveTo(x - w * 0.6, y + 3.6, x - w - 0.4, y + 1.6, x - w, y - 2.6); c.closePath(); }
    else if (g === 'monocle') c.ellipse(x, y, 3.8 * sq, 3.8, 0, 0, TAU);
  };
  const sqL = clamp(1 - Math.max(0, T) * 0.3, 0.6, 1), sqR = clamp(1 + Math.min(0, T) * 0.3, 0.6, 1);
  const list = g === 'monocle' ? [[eR, sqR]] : [[eL, sqL], [eR, sqR]];
  for (const [x, sq] of list) {
    lens(x, sq);
    if (g === 'sunglasses') {
      const gg = c.createLinearGradient(x, y - 3, x, y + 4);
      gg.addColorStop(0, shade(col, -0.5)); gg.addColorStop(0.6, col); gg.addColorStop(1, shade(col, -0.6));
      c.fillStyle = gg; c.fill();
      c.save(); c.clip();
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.beginPath(); c.moveTo(x - 3, y + 4); c.lineTo(x - 0.6, y - 3); c.lineTo(x + 0.8, y - 3); c.lineTo(x - 1.6, y + 4); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.18)';
      c.beginPath(); c.moveTo(x + 0.6, y + 4); c.lineTo(x + 2.6, y - 3); c.lineTo(x + 3.2, y - 3); c.lineTo(x + 1.2, y + 4); c.fill();
      c.restore();
    } else {
      c.fillStyle = 'rgba(210,230,255,0.12)'; c.fill();
      c.save(); c.clip();
      c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 0.45;
      c.beginPath(); c.arc(x - 0.5, y - 0.3, 2.4, 3.5, 4.4); c.stroke();
      c.restore();
    }
    lens(x, sq);
    c.strokeStyle = g === 'sunglasses' ? '#1a1a1a' : col;
    c.lineWidth = g === 'square' || g === 'cateye' ? 0.75 : g === 'sunglasses' ? 0.6 : 0.5;
    c.stroke();
  }
  if (g === 'monocle') {
    c.strokeStyle = col; c.lineWidth = 0.25;
    c.beginPath(); c.moveTo(eR + 2.6, y + 2.8); c.bezierCurveTo(eR + 5, y + 12, eR + 3, y + 22, eR + 6, y + 30); c.stroke();
  } else {
    // bridge + temples
    c.strokeStyle = g === 'sunglasses' ? '#1a1a1a' : col; c.lineWidth = 0.6;
    const mid = (eL + eR) / 2;
    c.beginPath(); c.moveTo(eL + 3.4 * sqL, y - (g === 'half' ? -0.5 : 0.6)); c.quadraticCurveTo(mid, y - 1.8, eR - 3.4 * sqR, y - (g === 'half' ? -0.5 : 0.6)); c.stroke();
    c.lineWidth = 0.55;
    if (T < 0.6) { c.beginPath(); c.moveTo(eL - 4 * sqL, y - 0.8); c.lineTo(-L.rx - T * L.rx * 0.1, y - 0.2); c.stroke(); }
    if (T > -0.6) { c.beginPath(); c.moveTo(eR + 4 * sqR, y - 0.8); c.lineTo(L.rx - T * L.rx * 0.1, y - 0.2); c.stroke(); }
  }
  c.restore();
}

// ───────────────────────────────────────────── earrings (live)
export function drawEarrings(c, L, T, t) {
  const e = L.earrings;
  if (!e || e === 'none') return;
  const { rx, ry } = L;
  const col = L.earC;
  for (const s of [-1, 1]) {
    const wf = 1 - s * T * 0.9;
    if (wf < 0.25) continue;
    const x = s * (rx - 0.2) - T * rx * 0.1, y = ry * 0.38;
    const sw = Math.sin(t * 2 + s) * 0.08;
    if (e === 'studs') { gem(c, x, y, 0.8, col); }
    else if (e === 'pearls') {
      c.fillStyle = rgrad(c, x - 0.4, y + 0.6, 0.1, 1.6, [[0, '#ffffff'], [0.7, '#e8e2d8'], [1, '#b8b0a8']]);
      c.beginPath(); c.arc(x, y + 1, 1.25, 0, TAU); c.fill();
    } else if (e === 'hoops') {
      c.save(); c.translate(x, y); c.rotate(sw);
      c.strokeStyle = col; c.lineWidth = 0.55; c.beginPath(); c.ellipse(0, 3.2, 2.4 * Math.max(0.4, wf * 0.7), 3.2, 0, 0, TAU); c.stroke();
      c.strokeStyle = rgba('#ffffff', 0.6); c.lineWidth = 0.2; c.beginPath(); c.ellipse(0, 3.2, 2.4 * Math.max(0.4, wf * 0.7), 3.2, 0, 3.6, 4.6); c.stroke();
      c.restore();
    } else if (e === 'drops') {
      c.save(); c.translate(x, y); c.rotate(sw);
      c.strokeStyle = '#d8d0c0'; c.lineWidth = 0.2; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 2); c.stroke();
      c.beginPath(); c.moveTo(0, 1.6); c.quadraticCurveTo(1.5, 3.8, 0, 5.2); c.quadraticCurveTo(-1.5, 3.8, 0, 1.6);
      c.fillStyle = rgrad(c, -0.4, 3, 0.1, 2.4, [[0, '#ffffff'], [0.4, col], [1, shade(col, -0.5)]]); c.fill();
      c.restore();
    }
  }
}
