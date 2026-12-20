// Cinematic toolkit: typography, letterbox, light, particles, cards, table.

import { clamp, lerp, easeOut, easeInOut, rgba, shade, mix, rrect, makeCanvas, prng } from '../characters/util.js';
import { paintCardBack } from '../characters/body.js';

const TAU = Math.PI * 2;
export const SERIF = 'Georgia, "Palatino Linotype", "Book Antiqua", "Times New Roman", serif';
export const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

// ───────────────────────────────────── frame helpers
export function letterbox(c, w, h, a) {
  if (a <= 0) return;
  const bh = Math.round(h * 0.11 * easeInOut(a));
  c.fillStyle = '#000';
  c.fillRect(0, 0, w, bh);
  c.fillRect(0, h - bh, w, bh);
}
export function fade(c, w, h, a, col = '#000') {
  if (a <= 0) return;
  c.globalAlpha = clamp(a, 0, 1);
  c.fillStyle = col; c.fillRect(0, 0, w, h);
  c.globalAlpha = 1;
}
export function vignette(c, w, h, a = 0.55, col = '#000') {
  const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.hypot(w, h) * 0.6);
  g.addColorStop(0, rgba(col, 0)); g.addColorStop(1, rgba(col, a));
  c.fillStyle = g; c.fillRect(0, 0, w, h);
}
export function spotlight(c, x, y, r, col, a) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a)); g.addColorStop(0.5, rgba(col, a * 0.35)); g.addColorStop(1, rgba(col, 0));
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  c.restore();
}
/** A light cone from (x, top) widening down to y. */
export function lightCone(c, x, top, y, w0, w1, col, a) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  const g = c.createLinearGradient(0, top, 0, y);
  g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, a * 0.15));
  c.fillStyle = g;
  c.beginPath(); c.moveTo(x - w0, top); c.lineTo(x + w0, top); c.lineTo(x + w1, y); c.lineTo(x - w1, y); c.closePath(); c.fill();
  c.restore();
}
export function rays(c, x, y, r, n, t, col, a) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.translate(x, y); c.rotate(t);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
  c.fillStyle = g;
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * TAU, a1 = a0 + TAU / n * 0.45;
    c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r, a0, a1); c.closePath(); c.fill();
  }
  c.restore();
}
export function shake(t, amp) { return [Math.sin(t * 91) * amp, Math.cos(t * 77) * amp]; }

// ───────────────────────────────────── typography
/**
 * Big title with per-letter drop-in, gold gradient, glow and a moving shine.
 * k: 0..1 reveal progress; shine: 0..1 sweep position (or <0 for none).
 */
export function title(c, text, x, y, size, k, o = {}) {
  const font = `${o.weight || 'bold'} ${o.italic ? 'italic ' : ''}${size}px ${o.font || SERIF}`;
  c.save();
  c.font = font; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  const chars = [...text];
  const widths = chars.map((ch) => c.measureText(ch).width);
  const sp = (o.spacing || 0) * size;
  const total = widths.reduce((a, b) => a + b, 0) + sp * (chars.length - 1);
  let px = x - total / 2;
  const cols = o.colors || ['#fff6d0', '#f0c050', '#a86a10'];
  const n = chars.length;
  const stagger = o.stagger ?? 0.6;
  for (let i = 0; i < n; i++) {
    const li = clamp((k * (1 + stagger) - (i / Math.max(1, n - 1)) * stagger), 0, 1);
    const e = easeOut(li);
    if (li <= 0) { px += widths[i] + sp; continue; }
    const ch = chars[i];
    const cx = px + widths[i] / 2;
    const drop = (1 - e) * size * (o.drop ?? -0.7);
    const sc = 1 + (1 - e) * 0.6;
    c.save();
    c.globalAlpha = li < 1 ? li : 1;
    c.translate(cx, y + drop);
    c.scale(sc, sc);
    c.rotate((1 - e) * (i % 2 ? 0.25 : -0.25));
    // glow
    if (o.glow) { c.shadowColor = o.glow; c.shadowBlur = size * 0.35; }
    // extrusion / depth
    c.fillStyle = o.depthColor || '#3a1e04';
    for (let d = Math.max(1, size * 0.05); d > 0; d -= Math.max(1, size * 0.012)) c.fillText(ch, -widths[i] / 2 + d * 0.4, d);
    c.shadowColor = 'transparent';
    const g = c.createLinearGradient(0, -size * 0.8, 0, size * 0.1);
    cols.forEach((col, j) => g.addColorStop(j / (cols.length - 1), col));
    c.fillStyle = g;
    c.fillText(ch, -widths[i] / 2, 0);
    if (o.stroke) { c.strokeStyle = o.stroke; c.lineWidth = Math.max(1, size * 0.02); c.strokeText(ch, -widths[i] / 2, 0); }
    if (o.shine != null && o.shine >= 0) {
      const sx = lerp(x - total / 2 - size, x + total / 2 + size, o.shine) - cx;
      const sg = c.createLinearGradient(sx - size * 0.6, -size, sx + size * 0.6, size * 0.2);
      sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,0.85)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = sg; c.fillText(ch, -widths[i] / 2, 0);
    }
    c.restore();
    px += widths[i] + sp;
  }
  c.restore();
  return total;
}
/** Plain line with fade/slide and soft shadow. */
export function line(c, text, x, y, size, a, o = {}) {
  if (a <= 0) return;
  c.save();
  c.globalAlpha = clamp(a, 0, 1);
  c.font = `${o.weight || 600} ${o.italic ? 'italic ' : ''}${size}px ${o.font || SANS}`;
  c.textAlign = o.align || 'center'; c.textBaseline = 'middle';
  if (o.spacing) c.letterSpacing = o.spacing + 'px';
  c.shadowColor = o.shadow || 'rgba(0,0,0,0.75)'; c.shadowBlur = size * 0.4; c.shadowOffsetY = size * 0.06;
  c.fillStyle = o.color || '#fff';
  c.fillText(text, x + (1 - clamp(a, 0, 1)) * (o.slide || 0), y);
  c.restore();
}
export function fitSize(c, text, size, maxW, font = SERIF, weight = 'bold') {
  c.save(); c.font = `${weight} ${size}px ${font}`;
  const w = c.measureText(text).width; c.restore();
  return w > maxW ? size * maxW / w : size;
}
/** Ornamental ribbon banner behind a text line. */
export function ribbon(c, x, y, w, h, col, a = 1) {
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  const d = shade(col, -0.45);
  for (const s of [-1, 1]) {
    c.fillStyle = d;
    c.beginPath(); c.moveTo(x + s * w / 2, y - h * 0.3); c.lineTo(x + s * (w / 2 + h * 0.9), y - h * 0.3); c.lineTo(x + s * (w / 2 + h * 0.55), y + h * 0.2); c.lineTo(x + s * (w / 2 + h * 0.9), y + h * 0.7); c.lineTo(x + s * (w / 2), y + h * 0.7); c.closePath(); c.fill();
  }
  const g = c.createLinearGradient(0, y - h / 2, 0, y + h / 2);
  g.addColorStop(0, shade(col, 0.25)); g.addColorStop(0.5, col); g.addColorStop(1, shade(col, -0.3));
  c.fillStyle = g;
  c.beginPath(); c.moveTo(x - w / 2, y - h / 2); c.quadraticCurveTo(x, y - h * 0.7, x + w / 2, y - h / 2); c.lineTo(x + w / 2, y + h / 2); c.quadraticCurveTo(x, y + h * 0.3, x - w / 2, y + h / 2); c.closePath(); c.fill();
  c.strokeStyle = rgba('#ffe8a0', 0.7); c.lineWidth = Math.max(1, h * 0.04); c.stroke();
  c.restore();
}

// ───────────────────────────────────── particles
export class Particles {
  constructor(seed = 7) { this.p = []; this.r = prng(seed); }
  confetti(n, w, h) {
    const r = this.r, cols = ['#ff4a6a', '#ffd040', '#40c0ff', '#60e080', '#c070ff', '#ffffff', '#ff9a30'];
    for (let i = 0; i < n; i++) this.p.push({ k: 'conf', x: r() * w, y: -r() * h * 0.6 - 20, vx: (r() - 0.5) * 60, vy: 80 + r() * 120, rot: r() * TAU, vr: (r() - 0.5) * 8, s: 6 + r() * 8, col: cols[Math.floor(r() * cols.length)], life: 0, max: 6 + r() * 3, ph: r() * TAU });
  }
  firework(x, y, col, n = 70, speed = 260) {
    const r = this.r;
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, v = speed * (0.35 + r() * 0.65);
      this.p.push({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, col, life: 0, max: 1.2 + r() * 0.8, s: 2 + r() * 2, g: 140 });
    }
    this.p.push({ k: 'flash', x, y, col, life: 0, max: 0.35, s: speed * 0.8 });
  }
  sparkle(x, y, w, h, n, col = '#fff0b0') {
    const r = this.r;
    for (let i = 0; i < n; i++) this.p.push({ k: 'star', x: x + (r() - 0.5) * w, y: y + (r() - 0.5) * h, vx: (r() - 0.5) * 20, vy: -10 - r() * 30, col, life: 0, max: 0.8 + r() * 1.4, s: 2 + r() * 5 });
  }
  rain(n, w, h) {
    const r = this.r;
    for (let i = 0; i < n; i++) this.p.push({ k: 'rain', x: r() * w * 1.2 - w * 0.1, y: r() * h, vx: -60, vy: 900 + r() * 400, life: 0, max: 99, s: 12 + r() * 18, wrap: h });
  }
  embers(n, w, h, col) {
    const r = this.r;
    for (let i = 0; i < n; i++) this.p.push({ k: 'ember', x: r() * w, y: h + r() * 40, vx: (r() - 0.5) * 30, vy: -40 - r() * 80, col, life: 0, max: 3 + r() * 3, s: 1.5 + r() * 2.5, ph: r() * TAU });
  }
  update(dt) {
    const ps = this.p;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life += dt;
      if (p.life >= p.max) { ps.splice(i, 1); continue; }
      if (p.k === 'conf') { p.vx += Math.sin(p.life * 3 + p.ph) * 40 * dt; p.vy = Math.min(p.vy + 60 * dt, 160); p.rot += p.vr * dt; }
      if (p.k === 'spark') { p.vy += p.g * dt; p.vx *= 1 - dt * 1.4; p.vy *= 1 - dt * 1.4; }
      if (p.k === 'ember') p.vx += Math.sin(p.life * 2 + p.ph) * 20 * dt;
      p.x += (p.vx || 0) * dt; p.y += (p.vy || 0) * dt;
      if (p.k === 'rain' && p.y > p.wrap) p.y -= p.wrap + 40;
    }
  }
  draw(c) {
    for (const p of this.p) {
      const a = 1 - p.life / p.max;
      if (p.k === 'conf') {
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, Math.sin(p.life * 6 + p.ph));
        c.fillStyle = p.col; c.fillRect(-p.s / 2, -p.s * 0.3, p.s, p.s * 0.6); c.restore();
      } else if (p.k === 'spark') {
        c.save(); c.globalCompositeOperation = 'lighter';
        c.strokeStyle = rgba(p.col, a); c.lineWidth = p.s; c.lineCap = 'round';
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); c.stroke();
        c.fillStyle = rgba('#ffffff', a * 0.8); c.beginPath(); c.arc(p.x, p.y, p.s * 0.5, 0, TAU); c.fill();
        c.restore();
      } else if (p.k === 'flash') {
        spotlight(c, p.x, p.y, p.s * (0.5 + p.life * 2), p.col, a * 0.6);
      } else if (p.k === 'star') {
        c.save(); c.globalCompositeOperation = 'lighter';
        const s = p.s * Math.sin(Math.PI * p.life / p.max);
        c.fillStyle = rgba(p.col, 0.9);
        c.beginPath();
        for (let k = 0; k < 8; k++) { const an = k / 8 * TAU, rr = k % 2 ? s * 0.25 : s; c.lineTo(p.x + Math.cos(an) * rr, p.y + Math.sin(an) * rr); }
        c.fill(); c.restore();
      } else if (p.k === 'rain') {
        c.strokeStyle = 'rgba(170,190,230,0.35)'; c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + p.vx * 0.015, p.y - p.s); c.stroke();
      } else if (p.k === 'ember') {
        c.save(); c.globalCompositeOperation = 'lighter';
        const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.s * 3);
        g.addColorStop(0, rgba(p.col, a)); g.addColorStop(1, rgba(p.col, 0));
        c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.s * 3, 0, TAU); c.fill(); c.restore();
      }
    }
  }
}

// ───────────────────────────────────── cards
const SUIT_SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
const RANK_TXT = { T: '10', J: 'J', Q: 'Q', K: 'K', A: 'A' };
const spriteCache = new Map();
export function cardFace(card) {
  let cv = spriteCache.get(card);
  if (cv) return cv;
  const w = 120, h = 168;
  cv = makeCanvas(w, h);
  const c = cv.getContext('2d');
  rrect(c, 1, 1, w - 2, h - 2, 10);
  const g = c.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ece6da');
  c.fillStyle = g; c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 2; c.stroke();
  const r = card[0], s = card[1];
  const red = s === 'H' || s === 'D';
  const col = red ? '#c4102a' : '#16161c';
  c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle';
  const rt = RANK_TXT[r] || r;
  for (const flip of [1, -1]) {
    c.save(); if (flip < 0) { c.translate(w, h); c.rotate(Math.PI); }
    c.font = `bold 26px ${SERIF}`; c.fillText(rt, 17, 20);
    c.font = `22px ${SERIF}`; c.fillText(SUIT_SYM[s], 17, 42);
    c.restore();
  }
  if ('JQK'.includes(r)) {
    rrect(c, 28, 30, w - 56, h - 60, 6);
    const fg = c.createLinearGradient(0, 30, 0, h - 30);
    fg.addColorStop(0, red ? '#fbe2c0' : '#dfe6f8'); fg.addColorStop(1, red ? '#f0b890' : '#a8b8e0');
    c.fillStyle = fg; c.fill(); c.strokeStyle = '#c8a040'; c.lineWidth = 2; c.stroke();
    c.fillStyle = col; c.font = `bold 52px ${SERIF}`; c.fillText(r, w / 2, h / 2 - 8);
    c.font = `30px ${SERIF}`; c.fillText(SUIT_SYM[s], w / 2, h / 2 + 34);
    // little crown
    c.fillStyle = '#e0b030';
    c.beginPath(); c.moveTo(w / 2 - 14, 52); c.lineTo(w / 2 - 14, 40); c.lineTo(w / 2 - 7, 47); c.lineTo(w / 2, 36); c.lineTo(w / 2 + 7, 47); c.lineTo(w / 2 + 14, 40); c.lineTo(w / 2 + 14, 52); c.closePath(); c.fill();
  } else {
    c.font = `${r === 'A' ? 70 : 54}px ${SERIF}`; c.fillText(SUIT_SYM[s], w / 2, h / 2 + 4);
  }
  spriteCache.set(card, cv);
  return cv;
}
export function cardBack(col = '#8a1a2a', accent = '#f0c050') {
  const key = 'back' + col + accent;
  let cv = spriteCache.get(key);
  if (!cv) { cv = makeCanvas(120, 168); paintCardBack(cv.getContext('2d'), 120, 168, col, accent); spriteCache.set(key, cv); }
  return cv;
}
/** Draw a card with a 3D-ish flip (flip angle in radians: 0 = face up). */
export function drawCard(c, card, x, y, w, rot, flip, back) {
  const cos = Math.cos(flip);
  c.save();
  c.translate(x, y); c.rotate(rot);
  c.scale(Math.max(0.02, Math.abs(cos)), 1);
  c.shadowColor = 'rgba(0,0,0,0.35)'; c.shadowBlur = w * 0.12; c.shadowOffsetY = w * 0.06;
  c.drawImage(cos >= 0 && card ? cardFace(card) : back || cardBack(), -w / 2, -w * 0.7, w, w * 1.4);
  c.restore();
}

// ───────────────────────────────────── table
export function drawTable(c, x, y, rx, ry, felt = '#1f6a3a', rail = '#5a2e14', t = 0) {
  const ap = ry * 0.45;
  c.save();
  // shadow
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.beginPath(); c.ellipse(x, y + ap + ry * 0.35, rx * 1.05, ry * 0.7, 0, 0, TAU); c.fill();
  // apron
  const ag = c.createLinearGradient(0, y, 0, y + ry + ap);
  ag.addColorStop(0, shade(rail, -0.2)); ag.addColorStop(1, shade(rail, -0.6));
  c.fillStyle = ag;
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI); c.lineTo(x - rx, y); c.lineTo(x - rx, y + ap); c.ellipse(x, y + ap, rx, ry, 0, Math.PI, 0, true); c.closePath(); c.fill();
  // rail
  const rg = c.createLinearGradient(0, y - ry, 0, y + ry);
  rg.addColorStop(0, shade(rail, 0.25)); rg.addColorStop(0.5, rail); rg.addColorStop(1, shade(rail, -0.25));
  c.fillStyle = rg; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill();
  c.strokeStyle = rgba('#ffe0b0', 0.35); c.lineWidth = Math.max(1, ry * 0.02);
  c.beginPath(); c.ellipse(x, y - ry * 0.02, rx * 0.995, ry * 0.97, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
  // felt
  const fg = c.createRadialGradient(x - rx * 0.2, y - ry * 0.3, ry * 0.1, x, y, rx * 0.95);
  fg.addColorStop(0, shade(felt, 0.22)); fg.addColorStop(0.6, felt); fg.addColorStop(1, shade(felt, -0.35));
  c.fillStyle = fg; c.beginPath(); c.ellipse(x, y, rx * 0.9, ry * 0.84, 0, 0, TAU); c.fill();
  c.strokeStyle = rgba('#ffe9a0', 0.25); c.lineWidth = Math.max(1, ry * 0.015);
  c.beginPath(); c.ellipse(x, y, rx * 0.8, ry * 0.72, 0, 0, TAU); c.stroke();
  // lamp highlight
  c.globalCompositeOperation = 'lighter';
  const lg = c.createRadialGradient(x, y - ry * 0.2, 0, x, y, rx * 0.7);
  lg.addColorStop(0, 'rgba(255,230,170,0.16)'); lg.addColorStop(1, 'rgba(255,230,170,0)');
  c.fillStyle = lg; c.beginPath(); c.ellipse(x, y, rx * 0.9, ry * 0.84, 0, 0, TAU); c.fill();
  c.restore();
}

/** Simple fallback room when the scenes module is not available. */
export function fallbackRoom(c, w, h, t, pal = {}) {
  const wall = pal.wall || '#3a2a3a', floor = pal.floor || '#2a1a14', accent = pal.accent || '#f0c060';
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, shade(wall, -0.4)); g.addColorStop(0.62, wall); g.addColorStop(0.62, shade(floor, 0.1)); g.addColorStop(1, shade(floor, -0.4));
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = rgba('#ffffff', 0.04);
  for (let x = 0; x < w; x += w / 24) c.fillRect(x, 0, w / 48, h * 0.62);
  for (const fx of [0.2, 0.8]) {
    const wx = w * fx, wy = h * 0.18;
    c.fillStyle = shade(wall, -0.5); c.fillRect(wx - w * 0.07, wy, w * 0.14, h * 0.26);
    const wg = c.createLinearGradient(0, wy, 0, wy + h * 0.26);
    wg.addColorStop(0, '#1a2a4a'); wg.addColorStop(1, '#4a3a5a');
    c.fillStyle = wg; c.fillRect(wx - w * 0.065, wy + h * 0.01, w * 0.13, h * 0.24);
    spotlight(c, wx, wy + h * 0.13, w * 0.12, '#8aa0ff', 0.08);
  }
  spotlight(c, w / 2, h * 0.12, h * 0.6, accent, 0.18 + Math.sin(t * 2) * 0.01);
  vignette(c, w, h, 0.6);
}
