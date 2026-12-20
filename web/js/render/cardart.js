// Procedural card art: faces, backs and table cloths drawn on canvas.
//
//   cardImage(card, { deck, w, indices, back })  → HTMLCanvasElement (w × 1.4w)
//   backImage(back, { w })                       → HTMLCanvasElement
//   feltImage(felt, w, h, opts?)                 → HTMLCanvasElement
//   DECKS, BACKS, FELTS                          → [{ id, name: { en, sv } … }]
//
// Everything is drawn in a 250 × 350 unit card and cached per
// (card, deck, back, pixel width). Widths are quantised to keep the cache
// small; callers draw the canvas scaled to the exact size they need.

import { makeCanvas, roundRect, grain, lighten, darken } from './cardart/util.js';
import { drawPip, drawAcePip } from './cardart/suits.js';
import { drawCourt } from './cardart/courts.js';
import { drawBack, BACKS } from './cardart/backs.js';
import { FELTS, renderFelt, feltBase } from './cardart/felts.js';

export { BACKS, FELTS, feltBase };

export const CARD_W = 250;
export const CARD_H = 350;
export const CARD_ASPECT = CARD_H / CARD_W; // 1.4 (2.5 : 3.5)

export const DECKS = [
  { id: 'classic', name: { en: 'Classic', sv: 'Klassisk' }, desc: { en: 'Traditional French-suited deck', sv: 'Traditionell fransk kortlek' } },
  { id: 'fourcolor', name: { en: 'Four colour', sv: 'Fyrfärgad' }, desc: { en: 'Blue diamonds, green clubs', sv: 'Blå ruter, gröna klöver' } },
  { id: 'large', name: { en: 'Large index', sv: 'Stora index' }, desc: { en: 'Big corner indices for small screens', sv: 'Stora hörnindex för små skärmar' } },
  { id: 'nordic', name: { en: 'Nordic', sv: 'Nordisk' }, desc: { en: 'Scandinavian folk-art courts', sv: 'Klädda kort i nordisk folkkonst' } },
  { id: 'modern', name: { en: 'Modern', sv: 'Modern' }, desc: { en: 'Clean flat design', sv: 'Ren, platt design' } },
];

const SERIF = 'Georgia, "Bitstream Charter", "Liberation Serif", "DejaVu Serif", serif';
const SANS = 'Inter, "Liberation Sans", Arial, "DejaVu Sans", sans-serif';

const CFG = {
  classic: {
    court: 'classic', colors: { S: '#16161b', C: '#16161b', H: '#c41e2a', D: '#c41e2a' },
    pip: 'classic', font: SERIF, bg: ['#fffefa', '#f6f1e4'], edge: '#d3cbb8',
  },
  fourcolor: {
    court: 'classic', colors: { S: '#16161b', C: '#16803a', H: '#c41e2a', D: '#1d5fc4' },
    pip: 'classic', font: SERIF, bg: ['#fffefa', '#f6f1e4'], edge: '#d3cbb8',
  },
  large: {
    court: 'classic', colors: { S: '#111114', C: '#111114', H: '#d01c28', D: '#d01c28' },
    pip: 'classic', font: SANS, bg: ['#ffffff', '#f4f1ea'], edge: '#cfc8b8', large: true,
  },
  nordic: {
    court: 'nordic', colors: { S: '#1f2a33', C: '#2c4a3b', H: '#a9342a', D: '#a9342a' },
    pip: 'nordic', font: SERIF, bg: ['#fbf3e1', '#f1e3c4'], edge: '#cdb98f', frame: ['#a9342a', '#1f3d66'],
  },
  modern: {
    court: 'modern', colors: { S: '#24304a', C: '#2a6f5f', H: '#e63946', D: '#f07b3f' },
    pip: 'flat', font: SANS, bg: ['#ffffff', '#ffffff'], edge: '#dcdcdc', radius: 18,
  },
};

const LABEL = {
  en: { T: '10', J: 'J', Q: 'Q', K: 'K', A: 'A' },
  sv: { T: '10', J: 'Kn', Q: 'D', K: 'K', A: 'E' },
};

// standard pip positions: [column -1|0|1, row 0..1]
const LAYOUT = {
  2: [[0, 0], [0, 1]],
  3: [[0, 0], [0, 0.5], [0, 1]],
  4: [[-1, 0], [1, 0], [-1, 1], [1, 1]],
  5: [[-1, 0], [1, 0], [0, 0.5], [-1, 1], [1, 1]],
  6: [[-1, 0], [1, 0], [-1, 0.5], [1, 0.5], [-1, 1], [1, 1]],
  7: [[-1, 0], [1, 0], [0, 0.25], [-1, 0.5], [1, 0.5], [-1, 1], [1, 1]],
  8: [[-1, 0], [1, 0], [0, 0.25], [-1, 0.5], [1, 0.5], [0, 0.75], [-1, 1], [1, 1]],
  9: [[-1, 0], [1, 0], [-1, 1 / 3], [1, 1 / 3], [0, 0.5], [-1, 2 / 3], [1, 2 / 3], [-1, 1], [1, 1]],
  10: [[-1, 0], [1, 0], [0, 1 / 6], [-1, 1 / 3], [1, 1 / 3], [-1, 2 / 3], [1, 2 / 3], [0, 5 / 6], [-1, 1], [1, 1]],
};

export function deckConfig(deck) {
  return CFG[deck] || CFG.classic;
}

/** Colour used for a suit in a deck (handy for UI text like "♦ trumf"). */
export function suitColor(suit, deck = 'classic') {
  return deckConfig(deck).colors[suit];
}

// ------------------------------------------------------------------ cache
const cache = new Map();
const MAX_CACHE = 500;
function cached(key, make) {
  let c = cache.get(key);
  if (c) {
    cache.delete(key);
    cache.set(key, c);
    return c;
  }
  c = make();
  cache.set(key, c);
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
  return c;
}
export function clearCache() {
  cache.clear();
}

/** Quantise a pixel width so nearby sizes share a cached canvas. */
export function quantize(w) {
  w = Math.max(16, Math.ceil(w));
  if (w <= 64) return Math.ceil(w / 4) * 4;
  if (w <= 256) return Math.ceil(w / 16) * 16;
  return Math.min(1024, Math.ceil(w / 64) * 64);
}

// --------------------------------------------------------------- drawing

function cardShape(ctx, cfg) {
  roundRect(ctx, 0.5, 0.5, CARD_W - 1, CARD_H - 1, cfg.radius || 14);
}

function faceBackground(ctx, cfg) {
  cardShape(ctx, cfg);
  const g = ctx.createLinearGradient(0, 0, CARD_W * 0.4, CARD_H);
  g.addColorStop(0, cfg.bg[0]);
  g.addColorStop(1, cfg.bg[1]);
  ctx.fillStyle = g;
  ctx.fill();
}

function finishEdges(ctx, cfg, w) {
  ctx.save();
  cardShape(ctx, cfg);
  ctx.clip();
  grain(ctx, CARD_W, CARD_H, { alpha: cfg.pip === 'flat' ? 0.02 : 0.04, mode: 'multiply', size: 128, scale: Math.max(0.5, 250 / w) });
  // edge shading: slightly darker rim, lighter centre
  const v = ctx.createRadialGradient(CARD_W / 2, CARD_H / 2, CARD_W * 0.45, CARD_W / 2, CARD_H / 2, CARD_H * 0.68);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(60,45,20,0.10)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.restore();
  cardShape(ctx, cfg);
  ctx.lineWidth = Math.max(1.2, 250 / w);
  ctx.strokeStyle = cfg.edge;
  ctx.stroke();
}

function drawIndex(ctx, label, suit, color, cfg) {
  const big = !!cfg.large;
  const cx = big ? 34 : 23;
  const fs = big ? 62 : 40;
  ctx.save();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `${cfg.pip === 'flat' ? 700 : 'bold'} ${fs}px ${cfg.font}`;
  const m = ctx.measureText(label);
  const maxW = big ? 58 : 34;
  const sx = m.width > maxW ? maxW / m.width : 1;
  ctx.save();
  ctx.translate(cx, big ? 64 : 46);
  ctx.scale(sx, 1);
  ctx.fillText(label, 0, 0);
  ctx.restore();
  drawPip(ctx, suit, cx, big ? 98 : 67, big ? 40 : 25, color, { style: cfg.pip, detail: true });
  ctx.restore();
}

function drawIndices(ctx, label, suit, color, cfg, tabs) {
  for (let i = 0; i < 2; i++) {
    ctx.save();
    if (i) {
      ctx.translate(CARD_W / 2, CARD_H / 2);
      ctx.rotate(Math.PI);
      ctx.translate(-CARD_W / 2, -CARD_H / 2);
    }
    if (tabs) {
      roundRect(ctx, 4, 4, 64, 120, 10);
      ctx.fillStyle = cfg.bg[0];
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = cfg.edge;
      ctx.stroke();
    }
    drawIndex(ctx, label, suit, color, cfg);
    ctx.restore();
  }
}

function drawFace(ctx, card, deck, w, indices) {
  const cfg = deckConfig(deck);
  const r = card[0], s = card[1];
  const color = cfg.colors[s];
  const label = (LABEL[indices] || LABEL.en)[r] || r;
  faceBackground(ctx, cfg);
  ctx.save();
  cardShape(ctx, cfg);
  ctx.clip();
  if (cfg.frame && !'JQK'.includes(r)) {
    // nordic: painted double border
    roundRect(ctx, 52, 14, CARD_W - 104, CARD_H - 28, 10);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = cfg.frame[0];
    ctx.stroke();
    roundRect(ctx, 56, 18, CARD_W - 112, CARD_H - 36, 8);
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = cfg.frame[1];
    ctx.stroke();
  }
  if ('JQK'.includes(r)) {
    drawCourt(ctx, card, 44, 22, 162, 306, cfg.court, { suitColor: color });
  } else if (r === 'A') {
    drawAcePip(ctx, s, CARD_W / 2, CARD_H / 2, cfg.pip === 'flat' ? 120 : 100, color, cfg.court);
  } else {
    const n = Number(r === 'T' ? 10 : r);
    const big = !!cfg.large;
    const cols = big ? [96, 125, 154] : [74, 125, 176];
    const top = big ? 70 : 64, bot = big ? 280 : 286;
    const size = big ? 40 : cfg.pip === 'flat' ? 46 : 50;
    for (const [c, row] of LAYOUT[n]) {
      const y = top + row * (bot - top);
      drawPip(ctx, s, cols[c + 1], y, size, color, { style: cfg.pip, flip: row > 0.5, detail: w >= 40 });
    }
  }
  drawIndices(ctx, label, s, color, cfg, cfg.large && ('JQKA'.includes(r)));
  ctx.restore();
  finishEdges(ctx, cfg, w);
}

/**
 * Card face (or back, for card === null) as a canvas of width ≈ opts.w px
 * (quantised up) and height 1.4 × width.
 * opts: { deck='classic', w=120, indices='en'|'sv', back='royal' }
 */
export function cardImage(card, opts = {}) {
  if (!card) return backImage(opts.back || 'royal', opts);
  const deck = CFG[opts.deck] ? opts.deck : 'classic';
  const w = quantize(opts.w || 120);
  const indices = opts.indices === 'sv' ? 'sv' : 'en';
  return cached(`f|${card}|${deck}|${indices}|${w}`, () => {
    const h = Math.round(w * CARD_ASPECT);
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    ctx.scale(w / CARD_W, h / CARD_H);
    drawFace(ctx, card, deck, w, indices);
    return c;
  });
}

/** Card back canvas. */
export function backImage(back = 'royal', opts = {}) {
  const id = BACKS.some((b) => b.id === back) ? back : 'royal';
  const w = quantize(opts.w || 120);
  return cached(`b|${id}|${w}`, () => {
    const h = Math.round(w * CARD_ASPECT);
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    ctx.scale(w / CARD_W, h / CARD_H);
    drawBack(ctx, id);
    finishEdges(ctx, { radius: 14, edge: 'rgba(0,0,0,0.25)', pip: 'flat' }, w);
    return c;
  });
}

/** Table cloth canvas of exactly w × h pixels (cached). */
export function feltImage(felt = 'green', w = 1024, h = 640, opts = {}) {
  w = Math.max(8, Math.round(w));
  h = Math.max(8, Math.round(h));
  const key = `t|${felt}|${w}|${h}|${opts.vignette ?? ''}|${opts.light ?? ''}`;
  return cached(key, () => renderFelt(felt, w, h, opts));
}

/**
 * Convenience for 2D renderers: draw a card (face or back) into a context
 * at x, y (top-left) with width w, crisp for the given device pixel ratio.
 */
export function drawCard(ctx, card, x, y, w, opts = {}) {
  const dpr = opts.dpr || (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
  const img = card ? cardImage(card, { ...opts, w: w * dpr }) : backImage(opts.back, { w: w * dpr });
  ctx.drawImage(img, x, y, w, w * CARD_ASPECT);
}

/** Display name of a deck/back/felt id in a language. */
export function artName(kind, id, lang = 'en') {
  const list = kind === 'deck' ? DECKS : kind === 'back' ? BACKS : FELTS;
  const e = list.find((d) => d.id === id);
  return e ? e.name[lang] || e.name.en : id;
}

export { lighten, darken };
