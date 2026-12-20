// Small drawing helpers shared by the card-art modules.

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Deterministic PRNG (mulberry32) returning floats in [0,1). */
export function rng(seed) {
  let s = seed | 0;
  return () => {
    let t = (s = (s + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function parse(hex) {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => parseInt(c + c, 16)) : [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16));
  return v;
}
const toHex = (v) => '#' + v.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');

/** Mix two hex colours (t = 0 → a, 1 → b). */
export function mix(a, b, t) {
  const A = parse(a), B = parse(b);
  return toHex(A.map((x, i) => x + (B[i] - x) * t));
}
export const lighten = (c, t) => mix(c, '#ffffff', t);
export const darken = (c, t) => mix(c, '#000000', t);
export function rgba(hex, a) {
  const [r, g, b] = parse(hex);
  return `rgba(${r},${g},${b},${a})`;
}

const noiseCache = new Map();
/**
 * A tileable grey noise canvas (fibres + speckle) used as a paper / cloth
 * grain overlay. Cached by size and kind.
 */
export function noiseTile(size = 128, kind = 'paper', seed = 7) {
  const key = size + kind + seed;
  if (noiseCache.has(key)) return noiseCache.get(key);
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const r = rng(seed);
  // value noise on a coarse grid, bilinear, tiled + fine speckle
  const g = 16, grid = [];
  for (let i = 0; i < g * g; i++) grid.push(r());
  const at = (x, y) => grid[((y % g) + g) % g * g + (((x % g) + g) % g)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * g, fy = (y / size) * g;
      const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const v = (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
      const n = kind === 'paper' ? v * 0.5 + r() * 0.5 : v * 0.35 + r() * 0.65;
      const i = (y * size + x) * 4;
      const val = Math.round(n * 255);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = val;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  if (kind === 'paper') {
    // a few long fibres
    ctx.lineWidth = 0.6;
    for (let i = 0; i < size / 3; i++) {
      const x = r() * size, y = r() * size, a = r() * Math.PI, l = 4 + r() * 10;
      ctx.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + r() * 2, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.stroke();
    }
  }
  noiseCache.set(key, c);
  return c;
}

/** Overlay a grain pattern with a composite mode, clipped to the current path if clip=true. */
export function grain(ctx, w, h, { alpha = 0.06, mode = 'multiply', size = 128, kind = 'paper', seed = 7, scale = 1 } = {}) {
  const tile = noiseTile(size, kind, seed);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = mode;
  const pat = ctx.createPattern(tile, 'repeat');
  if (scale !== 1 && pat.setTransform && typeof DOMMatrix !== 'undefined') pat.setTransform(new DOMMatrix().scale(scale));
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Run fn mirrored around a vertical axis at x = cx (for symmetric ornaments). */
export function mirrorX(ctx, cx, fn) {
  fn();
  ctx.save();
  ctx.translate(cx * 2, 0);
  ctx.scale(-1, 1);
  fn();
  ctx.restore();
}

/** Draws a symmetric 4-fold motif centered at 0,0 (fn draws one quadrant). */
export function quad(ctx, fn) {
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.scale(i & 1 ? -1 : 1, i & 2 ? -1 : 1);
    fn();
    ctx.restore();
  }
}
