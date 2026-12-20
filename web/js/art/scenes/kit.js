// Shared drawing kit and scene engine for Kortbordet's animated backdrops.
//
// A scene definition (one file per scene) is a plain object:
//
//   {
//     id, palette, bossPalette,
//     init(rng, boss) -> st            // animated state (positions, timers)
//     update(st, dt, boss)              // optional per-frame simulation
//     layers: [{ depth, build(ctx, g), anim(ctx, g, t, st) }]
//     front(ctx, g, t, st)              // optional foreground (above the table)
//   }
//
// Static layer content (build) is rendered once per size into offscreen
// canvases that include a parallax margin; anim() draws the moving parts on
// top every frame in the same (parallax shifted) coordinate space. The
// engine never touches the DOM at import time, so index.js can be imported
// in Node for tests.

// ---------------------------------------------------------------- random

/** Seeded PRNG (mulberry32) with a few helpers attached. */
export function makeRng(seed = 1) {
  let s = (seed >>> 0) || 0x1234567;
  const r = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.sign = () => (r() < 0.5 ? -1 : 1);
  return r;
}

/** Smooth 1D value noise in [-1,1] (deterministic, cheap). */
export function noise1(x, seed = 0) {
  const i = Math.floor(x), f = x - i;
  const h = (n) => {
    let v = Math.imul((n + seed * 374761393) | 0, 668265263);
    v = Math.imul(v ^ (v >>> 13), 1274126177);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296 * 2 - 1;
  };
  const u = f * f * (3 - 2 * f);
  return h(i) * (1 - u) + h(i + 1) * u;
}

export const fbm1 = (x, seed = 0, oct = 4) => {
  let v = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { v += a * noise1(x * f, seed + i * 17); f *= 2.03; a *= 0.5; }
  return v;
};

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
export const TAU = Math.PI * 2;

// ---------------------------------------------------------------- colour

const hexCache = new Map();
/** '#rrggbb' | '#rgb' -> [r,g,b] */
export function rgbOf(c) {
  if (Array.isArray(c)) return c;
  let v = hexCache.get(c);
  if (v) return v;
  let h = c.replace('#', '');
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  const n = parseInt(h, 16);
  v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  hexCache.set(c, v);
  return v;
}
const hx = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
export const toHex = ([r, g, b]) => '#' + hx(r) + hx(g) + hx(b);
/** Mix two colours (hex) -> hex. */
export function mix(a, b, t) {
  const A = rgbOf(a), B = rgbOf(b);
  return toHex([lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)]);
}
/** Lighten (amt>0) or darken (amt<0) a colour by mixing with white/black. */
export const shade = (c, amt) => (amt >= 0 ? mix(c, '#ffffff', amt) : mix(c, '#000000', -amt));
/** hex + alpha -> rgba() string */
export function rgba(c, a) {
  const [r, g, b] = rgbOf(c);
  return `rgba(${r},${g},${b},${a})`;
}

// ---------------------------------------------------------------- canvases

export function makeCanvas(w, h) {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  throw new Error('no canvas available');
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// ---------------------------------------------------------------- paths & fills

export function lin(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  addStops(g, stops);
  return g;
}
export function rad(ctx, x0, y0, r0, x1, y1, r1, stops) {
  const g = ctx.createRadialGradient(x0, y0, Math.max(0, r0), x1, y1, Math.max(0.01, r1));
  addStops(g, stops);
  return g;
}
function addStops(g, stops) {
  const n = stops.length;
  stops.forEach((s, i) => {
    if (Array.isArray(s)) g.addColorStop(s[0], s[1]);
    else g.addColorStop(n === 1 ? 0 : i / (n - 1), s);
  });
}

export function rr(ctx, x, y, w, h, r) {
  if (w < 0) { x += w; w = -w; }
  if (h < 0) { y += h; h = -h; }
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function ellipse(ctx, x, y, rx, ry, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU);
}

/** Soft elliptical contact shadow. */
export function shadowBlob(ctx, x, y, rx, ry, a = 0.4, col = '#000000') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  ctx.fillStyle = rad(ctx, 0, 0, 0, 0, 0, rx, [[0, rgba(col, a)], [0.55, rgba(col, a * 0.55)], [1, rgba(col, 0)]]);
  ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
  ctx.restore();
}

/** Lit bevelled panel (frames, cabinets, mouldings). */
export function bevel(ctx, x, y, w, h, base, depth = 4, r = 0) {
  ctx.save();
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = lin(ctx, x, y, x, y + h, [shade(base, 0.12), base, shade(base, -0.18)]);
  ctx.fill();
  ctx.lineWidth = depth;
  ctx.strokeStyle = rgba('#ffffff', 0.12);
  ctx.beginPath(); ctx.moveTo(x + depth / 2, y + h - depth / 2); ctx.lineTo(x + depth / 2, y + depth / 2); ctx.lineTo(x + w - depth / 2, y + depth / 2); ctx.stroke();
  ctx.strokeStyle = rgba('#000000', 0.3);
  ctx.beginPath(); ctx.moveTo(x + w - depth / 2, y + depth / 2); ctx.lineTo(x + w - depth / 2, y + h - depth / 2); ctx.lineTo(x + depth / 2, y + h - depth / 2); ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- noise textures

const noiseTiles = new Map();
/** Tileable fractal value noise tile (grey, opaque) – cached by key. */
export function noiseTile(size = 256, seed = 7, oct = 5, base = 4) {
  const key = size + ':' + seed + ':' + oct + ':' + base;
  let c = noiseTiles.get(key);
  if (c) return c;
  c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rng = makeRng(seed);
  const grids = [];
  for (let o = 0; o < oct; o++) {
    const n = base << o;
    const g = new Float32Array(n * n);
    for (let i = 0; i < g.length; i++) g[i] = rng();
    grids.push({ n, g });
  }
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 0, amp = 0.5, tot = 0;
      for (const { n, g } of grids) {
        const fx = (x / size) * n, fy = (y / size) * n;
        const ix = Math.floor(fx), iy = Math.floor(fy);
        const tx = smooth(fx - ix), ty = smooth(fy - iy);
        const x1 = (ix + 1) % n, y1 = (iy + 1) % n;
        const a = g[iy * n + ix], b = g[iy * n + x1], cc = g[y1 * n + ix], dd = g[y1 * n + x1];
        v += amp * lerp(lerp(a, b, tx), lerp(cc, dd, tx), ty);
        tot += amp; amp *= 0.55;
      }
      v /= tot;
      const k = (y * size + x) * 4;
      const q = clamp((v - 0.5) * 1.8 + 0.5, 0, 1) * 255;
      d[k] = d[k + 1] = d[k + 2] = q; d[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  noiseTiles.set(key, c);
  return c;
}

/** Fine per-pixel grain tile (film grain / fabric). */
export function grainTile(size = 128, seed = 3) {
  const key = 'grain:' + size + ':' + seed;
  let c = noiseTiles.get(key);
  if (c) return c;
  c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rng = makeRng(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (rng() - 0.5) * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  noiseTiles.set(key, c);
  return c;
}

/**
 * Overlay a noise texture onto the current path/rect region.
 * Draws with the given blend op; clip first if you need a shape.
 */
export function texture(ctx, x, y, w, h, { alpha = 0.15, scale = 1, op = 'overlay', seed = 7, grain = false, sx = 1, sy = 1 } = {}) {
  const tile = grain ? grainTile(128, seed) : noiseTile(256, seed);
  const p = ctx.createPattern(tile, 'repeat');
  if (p.setTransform && typeof DOMMatrix !== 'undefined') p.setTransform(new DOMMatrix().scale(scale * sx, scale * sy));
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.globalCompositeOperation = op;
  ctx.fillStyle = p;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

// ---------------------------------------------------------------- glow sprites

const glowCache = new Map();
/** Pre-rendered soft radial glow sprite for a colour. */
export function glowSprite(color, hard = 0) {
  const key = color + ':' + hard;
  let c = glowCache.get(key);
  if (c) return c;
  const S = 128;
  c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  const [r, g, b] = rgbOf(color);
  const grd = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = hard ? Math.pow(1 - t, 1.2 + hard * 2) : Math.pow(1 - t, 2.2);
    grd.addColorStop(t, `rgba(${r},${g},${b},${a})`);
  }
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, S, S);
  glowCache.set(key, c);
  return c;
}

/** Draw a soft glow (default additive). */
export function glow(ctx, x, y, r, color, a = 1, op = 'lighter', hard = 0) {
  if (a <= 0.003 || r <= 0) return;
  const prevA = ctx.globalAlpha, prevOp = ctx.globalCompositeOperation;
  ctx.globalAlpha = prevA * Math.min(1, a);
  ctx.globalCompositeOperation = op;
  ctx.drawImage(glowSprite(color, hard), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = prevA;
  ctx.globalCompositeOperation = prevOp;
}

/** Elliptical glow (stretched sprite). */
export function glowEllipse(ctx, x, y, rx, ry, color, a = 1, op = 'lighter') {
  if (a <= 0.003) return;
  const prevA = ctx.globalAlpha, prevOp = ctx.globalCompositeOperation;
  ctx.globalAlpha = prevA * Math.min(1, a);
  ctx.globalCompositeOperation = op;
  ctx.drawImage(glowSprite(color), x - rx, y - ry, rx * 2, ry * 2);
  ctx.globalAlpha = prevA;
  ctx.globalCompositeOperation = prevOp;
}

const coneCache = new Map();
function coneSprite(color, ratio) {
  const key = color + ':' + ratio;
  let c = coneCache.get(key);
  if (c) return c;
  const W = 128, H = 192;
  c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const [r, g, b] = rgbOf(color);
  for (let y = 0; y < H; y++) {
    const u = y / (H - 1);
    const ww = W * lerp(ratio, 1, u);
    const a = Math.pow(1 - u, 1.6) * Math.min(1, u * 12 + 0.3);
    const gr = x.createLinearGradient(W / 2 - ww / 2, 0, W / 2 + ww / 2, 0);
    gr.addColorStop(0, `rgba(${r},${g},${b},0)`);
    gr.addColorStop(0.3, `rgba(${r},${g},${b},${a * 0.8})`);
    gr.addColorStop(0.5, `rgba(${r},${g},${b},${a})`);
    gr.addColorStop(0.7, `rgba(${r},${g},${b},${a * 0.8})`);
    gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = gr;
    x.fillRect(W / 2 - ww / 2, y, ww, 1);
  }
  coneCache.set(key, c);
  return c;
}

/** Light cone / god ray: a soft trapezoid (w0 at the source, w1 at len) fading along its length. */
export function lightCone(ctx, x, y, w0, w1, len, angle, color, a = 0.25, op = 'lighter') {
  if (a <= 0.003) return;
  const ratio = Math.round(clamp(w0 / Math.max(1e-3, w1), 0, 1) * 10) / 10;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalCompositeOperation = op;
  ctx.globalAlpha *= Math.min(1, a);
  ctx.drawImage(coneSprite(color, ratio), -w1 / 2, 0, w1, len);
  ctx.restore();
}

// ---------------------------------------------------------------- nature

/** Many-leaf foliage cluster with top-left light. */
export function foliage(ctx, cx, cy, rx, ry, { colors, rng, n = 220, leaf = 1, light = [-0.6, -0.8], alpha = 1, shape = 'leaf' }) {
  const [dark, mid, lite, hi] = colors;
  // soft base mass so no holes show
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = rad(ctx, cx + rx * light[0] * 0.3, cy + ry * light[1] * 0.3, 0, cx, cy, Math.max(rx, ry), [[0, mid], [0.75, dark], [1, rgba(dark, 0)]]);
  ellipse(ctx, cx, cy, rx * 0.92, ry * 0.9); ctx.fill();
  const L = Math.hypot(light[0], light[1]);
  for (let i = 0; i < n; i++) {
    const a = rng() * TAU, d = Math.sqrt(rng());
    const x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d;
    const lit = ((x - cx) / rx * light[0] + (y - cy) / ry * light[1]) / L; // -1..1
    const t = clamp(lit * 0.5 + 0.5 + (rng() - 0.5) * 0.35, 0, 1);
    let col = t < 0.4 ? mix(dark, mid, t / 0.4) : t < 0.85 ? mix(mid, lite, (t - 0.4) / 0.45) : mix(lite, hi || lite, (t - 0.85) / 0.15);
    // deeper inside -> darker (ambient occlusion)
    col = mix(col, dark, (1 - d) * 0.35 * (1 - t));
    ctx.fillStyle = col;
    const s = (rx + ry) * 0.06 * leaf * (0.6 + rng() * 0.7);
    const rot = rng() * TAU;
    if (shape === 'needle') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
      ctx.fillRect(-s, -s * 0.08, s * 2, s * 0.16);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.ellipse(x, y, s, s * 0.55, rot, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Palm-style frond: a curved rachis with tapered leaflets on both sides.
 * angle: direction from the base (radians), droop: how much it bends down (0..1).
 */
export function frond(ctx, x, y, angle, len, { droop = 0.4, colors = ['#1d3a16', '#3f6e2a', '#7aa84a'], rng, n = 22, leaf = 0.32, width = 1, stem = '#3a4a20' }) {
  const ex = x + Math.cos(angle) * len, ey = y + Math.sin(angle) * len + droop * len * 0.9;
  const qx = x + Math.cos(angle) * len * 0.55, qy = y + Math.sin(angle) * len * 0.55 - droop * len * 0.15;
  const P = (u) => {
    const a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
    return [a * x + b * qx + c * ex, a * y + b * qy + c * ey];
  };
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 1; i <= n; i++) {
    const u = i / (n + 1);
    const [px, py] = P(u);
    const [nx, ny] = P(Math.min(1, u + 0.02));
    const dir = Math.atan2(ny - py, nx - px);
    const L = len * leaf * Math.sin(Math.PI * (0.15 + u * 0.85)) * (0.8 + rng() * 0.3);
    for (const side of [-1, 1]) {
      const la = dir + side * (0.9 - u * 0.3) + 0.35 * droop * (side > 0 ? 0.6 : -0.2) + (rng() - 0.5) * 0.2;
      const lx = px + Math.cos(la) * L, ly = py + Math.sin(la) * L + L * 0.35 * droop;
      const mx2 = (px + lx) / 2 + Math.cos(la + Math.PI / 2) * L * 0.08, my2 = (py + ly) / 2 + Math.sin(la + Math.PI / 2) * L * 0.08 + L * 0.12;
      const wd = L * 0.09 * width;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(mx2 + Math.cos(la + Math.PI / 2) * wd, my2 + Math.sin(la + Math.PI / 2) * wd, lx, ly);
      ctx.quadraticCurveTo(mx2 - Math.cos(la + Math.PI / 2) * wd, my2 - Math.sin(la + Math.PI / 2) * wd, px, py);
      const k = side < 0 ? 2 : 1;
      ctx.fillStyle = mix(colors[k - 1], colors[k], rng() * 0.8);
      ctx.fill();
    }
  }
  ctx.strokeStyle = stem;
  ctx.lineWidth = Math.max(1, len * 0.012);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(qx, qy, ex, ey); ctx.stroke();
  ctx.restore();
}

/** Nordic spruce silhouette with tiers of drooping, needle-fringed branches. */
export function spruce(ctx, x, y, h, { dark, mid, lite, rng, trunk = '#3a2a1e', fog = null, fogA = 0, w = 0.36, snow = false }) {
  const W = h * w;
  ctx.save();
  ctx.fillStyle = trunk;
  ctx.fillRect(x - h * 0.012, y - h * 0.25, h * 0.024, h * 0.25);
  const tiers = clamp(Math.round(h / 10), 6, 26);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1); // 0 top .. 1 bottom
    const ty = y - h + h * 0.03 + t * h * 0.87;
    const tw = W * (0.06 + 0.94 * Math.pow(t, 0.85)) * (0.8 + rng() * 0.4);
    const droop = h * 0.045 * (0.4 + t);
    for (const side of [-1, 1]) {
      const sw = tw * (0.85 + rng() * 0.3);
      const ex = x + side * sw * 0.5, ey = ty + droop;
      ctx.beginPath();
      ctx.moveTo(x, ty - h * 0.025);
      ctx.quadraticCurveTo(x + side * sw * 0.28, ty - h * 0.012, ex, ey);
      // ragged needle fringe along the underside
      const steps = 6 + Math.round(sw / Math.max(1, h * 0.02));
      for (let k = 1; k <= steps; k++) {
        const u = k / steps;
        const px = ex + (x - ex) * u + (rng() - 0.5) * h * 0.008;
        const sag = Math.sin(u * Math.PI) * h * 0.018;
        const py = ey + (ty + h * 0.035 - ey) * u + sag + (k % 2 ? h * 0.014 : -h * 0.004) * (0.6 + rng() * 0.8);
        ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = lin(ctx, x, ty, ex, ey, side < 0 ? [mid, lite, mid] : [mid, dark, dark]);
      ctx.fill();
      if (snow) {
        ctx.strokeStyle = 'rgba(240,245,255,0.8)';
        ctx.lineWidth = h * 0.006;
        ctx.beginPath(); ctx.moveTo(x, ty - h * 0.025); ctx.quadraticCurveTo(x + side * sw * 0.28, ty - h * 0.012, ex, ey); ctx.stroke();
      }
    }
    // shadowed core near the trunk
    ctx.fillStyle = rgba(dark, 0.5);
    ctx.beginPath(); ctx.moveTo(x - tw * 0.08, ty); ctx.lineTo(x + tw * 0.08, ty); ctx.lineTo(x, ty + h * 0.05); ctx.fill();
  }
  if (fog && fogA > 0) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = rgba(fog, fogA);
    ctx.fillRect(x - W, y - h * 1.1, W * 2, h * 1.2);
  }
  ctx.restore();
}

/** Ridge / hill silhouette using fbm. */
export function ridge(ctx, x0, x1, baseY, amp, { seed = 1, freq = 0.004, fill, bottom, oct = 5, sharp = 0 }) {
  ctx.beginPath();
  ctx.moveTo(x0, bottom);
  const step = Math.max(2, (x1 - x0) / 300);
  for (let x = x0; x <= x1 + step; x += step) {
    let n = fbm1(x * freq, seed, oct);
    if (sharp) n = lerp(n, 1 - Math.abs(n) * 2, sharp);
    ctx.lineTo(x, baseY - n * amp);
  }
  ctx.lineTo(x1, bottom);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Grass tufts along a line (static). */
export function grassTufts(ctx, x0, x1, y, h, { rng, colors, density = 1, lean = 0 }) {
  const n = Math.round((x1 - x0) / (h * 0.05) * density);
  for (let i = 0; i < n; i++) {
    const x = x0 + rng() * (x1 - x0);
    const bh = h * (0.4 + rng() * 0.6);
    const l = (rng() - 0.5) * h * 0.5 + lean * h;
    ctx.strokeStyle = rng.pick(colors);
    ctx.lineWidth = Math.max(1, h * 0.03 * (0.6 + rng()));
    ctx.beginPath();
    ctx.moveTo(x, y + rng() * h * 0.2);
    ctx.quadraticCurveTo(x + l * 0.3, y - bh * 0.6, x + l, y - bh);
    ctx.stroke();
  }
}

/** Starfield. */
export function stars(ctx, x, y, w, h, n, rng, col = '#ffffff') {
  for (let i = 0; i < n; i++) {
    const s = Math.pow(rng(), 3) * 1.8 + 0.3;
    ctx.globalAlpha = 0.3 + rng() * 0.7;
    ctx.fillStyle = col;
    ctx.fillRect(x + rng() * w, y + Math.pow(rng(), 1.3) * h, s, s);
  }
  ctx.globalAlpha = 1;
}

/** Puffy cumulus: many soft puffs, shaded top->bottom, flattened base. */
export function cloud(ctx, x, y, s, { top = '#ffffff', bottom = '#c9d3e2', rng, n = 9, flat = 0.55, alpha = 1 }) {
  // draw into a scratch canvas so shading can use source-atop safely
  const W = Math.ceil(s * 3.4), H = Math.ceil(s * 2.2);
  const c = makeCanvas(W, H);
  const k = c.getContext('2d');
  const cx = W / 2, cy = H * 0.68;
  const puffs = [];
  const N = n * 3;
  for (let i = 0; i < N; i++) {
    const u = rng() * 2 - 1;
    const dome = Math.sqrt(1 - u * u);
    const r = s * (0.16 + dome * 0.26) * (0.7 + rng() * 0.6);
    puffs.push([cx + u * s * 1.05, cy - dome * s * 0.45 * rng() - r * 0.2, r]);
  }
  for (const [px, py, r] of puffs) k.drawImage(glowSprite('#ffffff', 2), px - r * 1.25, py - r * 1.25, r * 2.5, r * 2.5);
  for (const [px, py, r] of puffs) k.drawImage(glowSprite('#ffffff', 2), px - r, py - r, r * 2, r * 2);
  k.globalCompositeOperation = 'source-atop';
  k.fillStyle = k.createLinearGradient(0, cy - s * 0.9, 0, cy + s * 0.25);
  k.fillStyle.addColorStop(0, top); k.fillStyle.addColorStop(0.55, mix(top, bottom, 0.35)); k.fillStyle.addColorStop(1, bottom);
  k.fillRect(0, 0, W, H);
  // inner self-shadow on puff undersides
  for (const [px, py, r] of puffs) {
    k.globalAlpha = 0.12;
    k.drawImage(glowSprite(bottom), px - r * 0.8, py, r * 1.6, r * 1.2);
  }
  k.globalAlpha = 1;
  k.globalCompositeOperation = 'destination-out';
  const fb = k.createLinearGradient(0, cy + s * 0.02, 0, cy + s * flat * 0.7);
  fb.addColorStop(0, 'rgba(0,0,0,0)'); fb.addColorStop(1, 'rgba(0,0,0,1)');
  k.fillStyle = fb; k.fillRect(0, cy, W, H);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.drawImage(c, x - cx, y - cy);
  ctx.restore();
}

const cloudCache = new Map();
/** Cached cloud sprite (for drifting clouds). */
export function cloudSprite(seed, s, opts) {
  const key = seed + ':' + Math.round(s) + ':' + opts.top + opts.bottom;
  let c = cloudCache.get(key);
  if (c) return c;
  c = makeCanvas(s * 3.4, s * 2.2);
  const ctx = c.getContext('2d');
  cloud(ctx, s * 1.7, s * 2.2 * 0.68, s, { ...opts, rng: makeRng(seed) });
  if (cloudCache.size > 60) cloudCache.clear();
  cloudCache.set(key, c);
  return c;
}

// ---------------------------------------------------------------- wood

/** Wooden planks with grain. vertical=true for wall panelling. */
export function wood(ctx, x, y, w, h, { base = '#6b4126', rng, plank = 60, vertical = false, grain = 0.25, seam = 0.45, vary = 0.12 }) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = base; ctx.fillRect(x, y, w, h);
  const along = vertical ? h : w, across = vertical ? w : h;
  const n = Math.ceil(across / plank);
  for (let i = 0; i < n; i++) {
    const p0 = i * plank;
    const c = shade(base, (rng() - 0.5) * vary * 2);
    const bx = vertical ? x + p0 : x, by = vertical ? y : y + p0;
    const bw = vertical ? plank : w, bh = vertical ? h : plank;
    ctx.fillStyle = vertical ? lin(ctx, bx, 0, bx + plank, 0, [shade(c, 0.06), c, shade(c, -0.1)]) : lin(ctx, 0, by, 0, by + plank, [shade(c, 0.06), c, shade(c, -0.1)]);
    ctx.fillRect(bx, by, bw, bh);
    // grain lines
    const lines = Math.round(plank / 5);
    for (let k = 0; k < lines; k++) {
      const off = rng() * plank;
      ctx.strokeStyle = rgba(rng() < 0.5 ? '#000000' : '#ffffff', grain * (0.15 + rng() * 0.35));
      ctx.lineWidth = 0.6 + rng() * 1.2;
      ctx.beginPath();
      const segs = 8;
      const ph = rng() * 10, amp = plank * 0.05 * (0.5 + rng());
      for (let s = 0; s <= segs; s++) {
        const u = s / segs * along;
        const v = off + Math.sin(u / along * 6 + ph) * amp;
        if (vertical) (s ? ctx.lineTo(bx + v, y + u) : ctx.moveTo(bx + v, y + u));
        else (s ? ctx.lineTo(x + u, by + v) : ctx.moveTo(x + u, by + v));
      }
      ctx.stroke();
    }
    // knot
    if (rng() < 0.25) {
      const kx = vertical ? bx + plank * (0.3 + rng() * 0.4) : x + rng() * w;
      const ky = vertical ? y + rng() * h : by + plank * (0.3 + rng() * 0.4);
      ctx.fillStyle = rgba('#000000', 0.18 * grain * 3);
      ellipse(ctx, kx, ky, vertical ? plank * 0.08 : plank * 0.25, vertical ? plank * 0.25 : plank * 0.08); ctx.fill();
    }
    // seam
    ctx.fillStyle = rgba('#000000', seam);
    if (vertical) ctx.fillRect(bx, y, Math.max(1, plank * 0.03), h);
    else ctx.fillRect(x, by, w, Math.max(1, plank * 0.03));
    // butt joints on floors
    if (!vertical) {
      let px = x - rng() * w * 0.4;
      while (px < x + w) {
        px += plank * (4 + rng() * 6);
        ctx.fillRect(px, by, Math.max(1, plank * 0.03), plank);
      }
    }
  }
  texture(ctx, x, y, w, h, { alpha: 0.18, scale: Math.max(0.5, plank / 40), sx: vertical ? 0.15 : 3, sy: vertical ? 3 : 0.15, seed: 11, op: 'overlay' });
  ctx.restore();
}

// ---------------------------------------------------------------- atmosphere

/** Full-frame vignette. */
export function vignette(ctx, w, h, a = 0.55, col = '#000000', inner = 0.45) {
  const r = Math.hypot(w, h) / 2;
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(1, h / w * 1.25);
  const rr2 = r * (w / Math.hypot(w, h)) * 1.15;
  ctx.fillStyle = rad(ctx, 0, 0, rr2 * inner, 0, 0, rr2 * 1.05, [[0, rgba(col, 0)], [0.6, rgba(col, a * 0.45)], [1, rgba(col, a)]]);
  ctx.fillRect(-w, -w * 2, w * 2, w * 4);
  ctx.restore();
}

/** Horizontal haze band. */
export function hazeBand(ctx, x, y, w, h, col, a) {
  ctx.fillStyle = lin(ctx, 0, y - h / 2, 0, y + h / 2, [[0, rgba(col, 0)], [0.5, rgba(col, a)], [1, rgba(col, 0)]]);
  ctx.fillRect(x, y - h / 2, w, h);
}

const smokeCache = new Map();
/** Soft irregular smoke/fog puff sprite (cached). */
export function smokeSprite(seed = 1, col = '#ffffff') {
  const key = seed + col;
  let c = smokeCache.get(key);
  if (c) return c;
  const S = 192;
  c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  const rng = makeRng(seed * 31 + 5);
  for (let i = 0; i < 14; i++) {
    const a = rng() * TAU, d = rng() * S * 0.22;
    const r = S * (0.12 + rng() * 0.18);
    ctx.drawImage(glowSprite(col), S / 2 + Math.cos(a) * d - r, S / 2 + Math.sin(a) * d - r, r * 2, r * 2);
  }
  // erode with noise for wispy texture
  ctx.globalCompositeOperation = 'destination-in';
  const p = ctx.createPattern(noiseTile(256, 40 + seed, 5, 3), 'repeat');
  ctx.globalAlpha = 1;
  ctx.fillStyle = p;
  ctx.fillRect(0, 0, S, S);
  // keep the edge soft
  ctx.globalCompositeOperation = 'destination-in';
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.7, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  smokeCache.set(key, c);
  return c;
}

export function drawSmoke(ctx, x, y, r, a, seed = 1, col = '#ffffff', rot = 0, op = 'source-over') {
  if (a <= 0.003) return;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, a);
  ctx.globalCompositeOperation = op;
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.drawImage(smokeSprite(seed, col), -r, -r, r * 2, r * 2);
  ctx.restore();
}

/** Procedural flame tongue (used by fireplace, campfire, candles). */
export function flame(ctx, x, y, w, h, t, seed = 0, { core = '#fff3b0', mid = '#ffb02e', outer = '#e2431b', a = 1 } = {}) {
  const sway = noise1(t * 3 + seed, seed) * w * 0.35;
  const flick = 0.85 + 0.15 * noise1(t * 7 + seed * 3, seed + 9);
  const H = h * flick;
  const layer = (sc, col, alpha) => {
    ctx.beginPath();
    ctx.moveTo(x - w * 0.5 * sc, y);
    ctx.bezierCurveTo(x - w * 0.6 * sc, y - H * 0.35 * sc, x - w * 0.15 * sc + sway * 0.5, y - H * 0.6 * sc, x + sway, y - H * sc);
    ctx.bezierCurveTo(x + w * 0.2 * sc + sway * 0.5, y - H * 0.6 * sc, x + w * 0.6 * sc, y - H * 0.35 * sc, x + w * 0.5 * sc, y);
    ctx.closePath();
    ctx.globalAlpha = alpha * a;
    ctx.fillStyle = col;
    ctx.fill();
  };
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  layer(1, rgba(outer, 1), 0.55);
  layer(0.72, rgba(mid, 1), 0.7);
  layer(0.42, rgba(core, 1), 0.85);
  ctx.restore();
}

let fireBuf = null;
/**
 * Soft fire: several flame tongues rendered at low resolution then upscaled
 * additively (the upscale gives a natural glow/blur). x,y = base centre.
 */
export function fire(ctx, x, y, w, h, t, { n = 7, seed = 0, q = 0.33, a = 1, cols = {} } = {}) {
  const bw = Math.ceil(w * 1.5 * q) + 4, bh = Math.ceil(h * 1.35 * q) + 4;
  if (!fireBuf) fireBuf = makeCanvas(256, 256);
  if (fireBuf.width < bw || fireBuf.height < bh) { fireBuf.width = Math.max(fireBuf.width, bw); fireBuf.height = Math.max(fireBuf.height, bh); }
  const b = fireBuf.getContext('2d');
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.clearRect(0, 0, bw, bh);
  b.scale(q, q);
  const cx = w * 0.75, by = h * 1.3;
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0 : i / (n - 1) - 0.5;
    const hh = h * (1 - Math.abs(u) * 1.1) * (0.75 + 0.35 * (0.5 + 0.5 * noise1(t * 2.3 + i * 5.1, seed + i)));
    flame(b, cx + u * w * 0.9, by, w * 0.34 * (1 - Math.abs(u) * 0.6), hh, t, seed * 13 + i * 2.7, cols);
  }
  // glowing bed
  b.globalCompositeOperation = 'lighter';
  const g = b.createRadialGradient(cx, by, 0, cx, by, w * 0.6);
  g.addColorStop(0, rgba(cols.mid || '#ffb02e', 0.9)); g.addColorStop(1, rgba(cols.outer || '#e2431b', 0));
  b.fillStyle = g; b.fillRect(cx - w * 0.6, by - w * 0.3, w * 1.2, w * 0.3);
  b.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(fireBuf, 0, 0, bw, bh, x - cx, y - by, bw / q, bh / q);
  ctx.restore();
}

// ---------------------------------------------------------------- boss fx

/** Jagged lightning bolt path from (x,y) downward. */
export function bolt(ctx, x, y, len, rng, width = 3, col = '#e8d8ff', a = 1) {
  const pts = [[x, y]];
  let px = x, py = y;
  const steps = 14;
  for (let i = 0; i < steps; i++) {
    px += (rng() - 0.5) * len * 0.18;
    py += len / steps;
    pts.push([px, py]);
  }
  const branchAt = 3 + Math.floor(rng() * 6);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [lw, al] of [[width * 6, 0.12], [width * 2.5, 0.3], [width, 1]]) {
    ctx.strokeStyle = rgba(col, al * a);
    ctx.lineWidth = lw;
    ctx.beginPath();
    pts.forEach(([X, Y], i) => (i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y)));
    ctx.stroke();
    // branch
    ctx.beginPath();
    let [bx, by] = pts[branchAt];
    ctx.moveTo(bx, by);
    const dir = rng() < 0.5 ? -1 : 1;
    for (let i = 0; i < 6; i++) { bx += dir * len * 0.05 * (0.5 + rng()); by += len * 0.05; ctx.lineTo(bx, by); }
    ctx.lineWidth = lw * 0.6;
    ctx.stroke();
  }
  ctx.restore();
}

/** Boss state: lightning timer & embers. */
export function bossInit(rng) {
  return {
    rng,
    next: 2 + rng() * 3,
    flash: 0,
    boltSeed: 1,
    boltX: 0.5,
    embers: Array.from({ length: 46 }, () => ({ x: rng(), y: rng(), v: 0.02 + rng() * 0.05, s: 0.5 + rng(), ph: rng() * TAU })),
  };
}

export function bossUpdate(b, dt) {
  b.next -= dt;
  b.flash = Math.max(0, b.flash - dt * 2.6);
  if (b.next <= 0) {
    b.flash = 1;
    b.boltSeed = Math.floor(b.rng() * 1e6);
    b.boltX = 0.15 + b.rng() * 0.7;
    b.next = b.rng() < 0.3 ? 0.18 : 3.5 + b.rng() * 6; // sometimes a double strike
  }
  for (const e of b.embers) {
    e.y -= e.v * dt;
    if (e.y < -0.05) { e.y = 1.05; e.x = b.rng(); }
  }
}

/** Flash intensity with a little flicker. */
export const flashLevel = (b) => (b ? b.flash * b.flash * (0.75 + 0.25 * Math.sin(b.flash * 40)) : 0);

/** Embers + fog + flash; called by the engine after the scene in boss mode. */
export function bossOverlay(ctx, w, h, t, b, S, { fogCol = '#2a0f2e', emberCol = '#ff5a1f', flashCol = '#b9a2ff', indoor = false } = {}) {
  // creeping ground fog
  for (let i = 0; i < 7; i++) {
    const x = ((i * 0.19 + t * 0.012 * (1 + (i % 3) * 0.4)) % 1.4 - 0.2) * w;
    const y = h * (0.62 + (i % 4) * 0.1);
    drawSmoke(ctx, x, y, S * 380 * (0.8 + (i % 3) * 0.25), 0.22, i + 3, fogCol);
  }
  // flash
  const f = flashLevel(b);
  if (f > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = rgba(flashCol, f * (indoor ? 0.12 : 0.22));
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

/** Rising embers (front layer, mostly at the edges). */
export function bossEmbers(ctx, w, h, t, b, S, col = '#ff6a2a') {
  for (const e of b.embers) {
    // push towards edges so the centre stays readable
    const ex = e.x < 0.5 ? e.x * 0.6 : 0.4 + e.x * 0.6;
    const x = ex * w + Math.sin(t * 1.3 + e.ph) * S * 18;
    const y = e.y * h;
    const tw = 0.55 + 0.45 * Math.sin(t * 6 + e.ph * 3);
    glow(ctx, x, y, S * 9 * e.s, col, 0.55 * tw);
    ctx.fillStyle = rgba('#ffd9a0', 0.8 * tw);
    ctx.fillRect(x - 1, y - 1, 2 * e.s, 2 * e.s);
  }
}

// ---------------------------------------------------------------- engine

const MAX_CACHE_PX = 2400; // longest side of a cached layer (4K: soft upscale = depth of field)

/** Unit size for a frame: ~1 at 1000px wide landscape, never tiny in portrait. */
export const unitOf = (w, h) => Math.max(Math.min(w, h * 1.7), h * 0.8) / 1000;

export function makeScene(def, { boss = false, seed = 1 } = {}) {
  seed = (seed >>> 0) || 1;
  const pal = boss ? { ...def.palette, ...(def.bossPalette || {}) } : { ...def.palette };
  const st = def.init ? def.init(makeRng(seed ^ 0x9e3779b9), boss) || {} : {};
  st.boss = boss ? bossInit(makeRng(seed * 7 + 3)) : null;
  st.time = 0;
  let cache = null;
  let pending = null;

  function geom(w, h) {
    const S = unitOf(w, h);
    return { w, h, S, mx: Math.ceil(w * 0.06), my: Math.ceil(h * 0.045), boss, seed, st, pal };
  }

  function build(w, h, pr) {
    const g = geom(w, h);
    const scale = Math.min(pr, MAX_CACHE_PX / Math.max(w + 2 * g.mx, h + 2 * g.my));
    const layers = def.layers.map((L, i) => {
      if (!L.build) return null;
      const c = makeCanvas((w + 2 * g.mx) * scale, (h + 2 * g.my) * scale);
      const ctx = c.getContext('2d');
      ctx.scale(scale, scale);
      ctx.translate(g.mx, g.my);
      L.build(ctx, { ...g, rng: makeRng(seed * 131 + i * 7919 + 1) });
      if (boss && L.bossTint !== 0) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = 'source-atop';
        const tintA = L.bossTint ?? 0.28;
        ctx.fillStyle = lin(ctx, 0, 0, 0, c.height, [rgba('#1a0420', tintA * 1.3), rgba('#3a0818', tintA)]);
        ctx.fillRect(0, 0, c.width, c.height);
      }
      return c;
    });
    // screen-space overlay (vignette, grade) baked once
    const ov = makeCanvas(w * scale, h * scale);
    const octx = ov.getContext('2d');
    octx.scale(scale, scale);
    vignette(octx, w, h, boss ? 0.78 : (def.vignette ?? 0.5), boss ? '#0a0010' : (def.vignetteCol || '#000000'));
    if (def.overlay) def.overlay(octx, g);
    return { w, h, g, layers, ov, time: now() };
  }

  function ensure(ctx, w, h) {
    let pr = 1;
    try { const m = ctx.getTransform(); pr = Math.max(0.5, Math.hypot(m.a, m.b)); } catch (e) { /* old browsers */ }
    if (!cache) { cache = build(w, h, pr); return; }
    if (cache.w === w && cache.h === h) return;
    // debounce rapid resizes: stretch the old cache for a moment
    if (now() - cache.time > 250) cache = build(w, h, pr);
    else if (!pending) pending = setTimeout(() => { pending = null; cache.time = 0; }, 260);
  }

  function frame(ctx, w, h, cam, depth, fn) {
    const c = cache;
    const mx = c.g.mx * (w / c.w), my = c.g.my * (h / c.h);
    const ox = -clamp(cam.x || 0, -1, 1) * depth * mx * 0.95;
    const oy = -clamp(cam.y || 0, -1, 1) * depth * my * 0.95;
    const z = Math.max(0.93, 1 + ((cam.zoom || 1) - 1) * (0.35 + 0.65 * depth));
    ctx.save();
    ctx.translate(w / 2 + ox, h / 2 + oy);
    ctx.scale(z, z);
    ctx.translate(-w / 2, -h / 2);
    fn(mx, my);
    ctx.restore();
  }

  return {
    id: def.id,
    boss,
    palette: pal,
    update(dt) {
      dt = clamp(dt || 0, 0, 0.1);
      st.time += dt;
      if (def.update) def.update(st, dt, boss);
      if (st.boss) bossUpdate(st.boss, dt);
    },
    draw(ctx, w, h, t, cam = { x: 0, y: 0, zoom: 1 }) {
      if (t == null) t = st.time;
      cam = cam || { x: 0, y: 0, zoom: 1 };
      ensure(ctx, w, h);
      const sx = w / cache.w, sy = h / cache.h;
      const g = { ...cache.g, w: cache.w, h: cache.h };
      ctx.save();
      ctx.fillStyle = def.base || '#000000';
      ctx.fillRect(0, 0, w, h);
      def.layers.forEach((L, i) => {
        frame(ctx, w, h, cam, L.depth, (mx, my) => {
          const c = cache.layers[i];
          if (c) ctx.drawImage(c, -mx, -my, w + 2 * mx, h + 2 * my);
          if (L.anim) {
            ctx.save();
            ctx.scale(sx, sy);
            L.anim(ctx, g, t, st);
            ctx.restore();
          }
        });
      });
      ctx.drawImage(cache.ov, 0, 0, w, h);
      if (st.boss) {
        ctx.save(); ctx.scale(sx, sy);
        bossOverlay(ctx, g.w, g.h, t, st.boss, g.S, def.bossFx || {});
        ctx.restore();
      }
      ctx.restore();
    },
    drawFront(ctx, w, h, t, cam = { x: 0, y: 0, zoom: 1 }) {
      if (t == null) t = st.time;
      cam = cam || { x: 0, y: 0, zoom: 1 };
      if (!cache) ensure(ctx, w, h);
      const sx = w / cache.w, sy = h / cache.h;
      const g = { ...cache.g, w: cache.w, h: cache.h };
      frame(ctx, w, h, cam, 1, () => {
        ctx.scale(sx, sy);
        if (def.front) def.front(ctx, g, t, st);
        if (st.boss) bossEmbers(ctx, g.w, g.h, t, st.boss, g.S, (def.bossFx && def.bossFx.emberCol) || '#ff6a2a');
      });
    },
    /** For tests / thumbnails: force a rebuild at the next draw. */
    invalidate() { cache = null; },
    state: st,
  };
}
