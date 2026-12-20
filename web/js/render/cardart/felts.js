// Table cloth textures: woven baize with nap, grain and a soft vignette.

import { makeCanvas, lighten, darken, rgba, grain, rng } from './util.js';

export const FELTS = [
  { id: 'green', base: '#1e6a42', name: { en: 'Casino green', sv: 'Kasinogrön' } },
  { id: 'blue', base: '#1d4c82', name: { en: 'Royal blue', sv: 'Kungsblå' } },
  { id: 'red', base: '#9a2a2b', name: { en: 'Red', sv: 'Röd' } },
  { id: 'burgundy', base: '#5c1b2a', name: { en: 'Burgundy', sv: 'Vinröd' } },
  { id: 'teal', base: '#15686c', name: { en: 'Teal', sv: 'Petrol' } },
  { id: 'purple', base: '#4a2a6a', name: { en: 'Purple', sv: 'Lila' } },
  { id: 'black', base: '#1c1e23', name: { en: 'Black', sv: 'Svart' } },
  { id: 'sand', base: '#a88d5f', name: { en: 'Sand', sv: 'Sand' } },
];

export function feltBase(felt) {
  if (typeof felt === 'string' && felt.startsWith('#')) return felt;
  return (FELTS.find((f) => f.id === felt) || FELTS[0]).base;
}

const weaveCache = new Map();
function weaveTile(base, px) {
  const key = base + px;
  if (weaveCache.has(key)) return weaveCache.get(key);
  const n = 64;
  const c = makeCanvas(n, n);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, n, n);
  const r = rng(3);
  // twill weave: diagonal ribs + crossing threads with jitter
  const hi = lighten(base, 0.12), lo = darken(base, 0.18);
  for (let y = 0; y < n; y += px) {
    for (let x = 0; x < n; x += px) {
      const on = ((x / px + y / px) % 4) < 2;
      ctx.fillStyle = on ? rgba(hi, 0.35 + r() * 0.25) : rgba(lo, 0.3 + r() * 0.25);
      ctx.fillRect(x, y, px, px * 0.9);
    }
  }
  weaveCache.set(key, c);
  return c;
}

/**
 * A w × h canvas of table cloth. opts: { vignette = 0.55, light = true, seed }
 */
export function renderFelt(felt, w, h, opts = {}) {
  const base = feltBase(felt);
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  // weave
  const px = Math.max(1, Math.round(Math.min(w, h) / 500));
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = ctx.createPattern(weaveTile(base, px), 'repeat');
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  // nap: blotchy value noise (stretched cloth grain)
  grain(ctx, w, h, { alpha: 0.22, mode: 'soft-light', size: 256, kind: 'cloth', seed: opts.seed || 21, scale: Math.max(1, w / 900) });
  grain(ctx, w, h, { alpha: 0.12, mode: 'overlay', size: 128, kind: 'cloth', seed: 5 });
  // fine fibres
  const r = rng(opts.seed || 9);
  ctx.save();
  ctx.lineWidth = Math.max(0.5, px * 0.6);
  for (let i = 0; i < (w * h) / 3000; i++) {
    const x = r() * w, y = r() * h, a = r() * Math.PI * 2, l = 2 + r() * 6 * px;
    ctx.strokeStyle = r() < 0.5 ? rgba(lighten(base, 0.35), 0.18) : rgba(darken(base, 0.4), 0.18);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  ctx.restore();
  // light pool + vignette
  if (opts.light !== false) {
    const lg = ctx.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.45, Math.max(w, h) * 0.55);
    lg.addColorStop(0, 'rgba(255,240,210,0.16)');
    lg.addColorStop(1, 'rgba(255,240,210,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, w, h);
  }
  const v = opts.vignette ?? 0.55;
  if (v > 0) {
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.55);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, `rgba(0,0,0,${v})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }
  return c;
}
