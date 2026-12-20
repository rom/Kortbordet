// Shared card helpers used by every rules engine, renderer and AI.
//
// A card is a two-character string: rank + suit.
//   ranks: 2 3 4 5 6 7 8 9 T J Q K A   (T = ten)
//   suits: S (spades) H (hearts) D (diamonds) C (clubs)
// Example: "QS" queen of spades, "TH" ten of hearts. A face-down card in a
// view is null. Nothing else (no jokers) is used.
//
// Engine state must be plain JSON, so randomness lives in the state as an
// integer (state.rng) and is advanced with rand(state). The same seed always
// gives the same game, which makes tests, demos and replays deterministic.

export const SUITS = ['S', 'H', 'D', 'C'];
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
export const RED = { H: true, D: true };
export const SUIT_SYMBOL = { S: '♠', H: '♥', D: '♦', C: '♣' };

export const rank = (c) => c[0];
export const suit = (c) => c[1];
export const isRed = (c) => !!RED[c[1]];

/** 2..14 with ace high (aceLow: ace = 1). */
export function rankValue(c, aceLow = false) {
  const i = RANKS.indexOf(c[0]) + 2;
  return aceLow && i === 14 ? 1 : i;
}

/** Point value for adding games (blackjack, kasino...): A=1, J/Q/K=10 unless faces given. */
export function pipValue(c, faces = 10) {
  const r = c[0];
  if (r === 'A') return 1;
  if (r === 'T') return 10;
  if (r === 'J' || r === 'Q' || r === 'K') return faces;
  return Number(r);
}

/**
 * A new ordered deck. opts.short: 32-card piquet deck (7..A);
 * opts.from: lowest rank to include ('7' etc.); opts.decks: number of decks
 * concatenated (blackjack shoes; duplicates are identical strings).
 */
export function newDeck(opts = {}) {
  let ranks = RANKS;
  if (opts.short) ranks = RANKS.slice(RANKS.indexOf('7'));
  if (opts.from) ranks = RANKS.slice(RANKS.indexOf(opts.from));
  const out = [];
  for (let d = 0; d < (opts.decks || 1); d++) for (const s of SUITS) for (const r of ranks) out.push(r + s);
  return out;
}

/** mulberry32 step on state.rng; returns a float in [0, 1). */
export function rand(state) {
  let t = (state.rng = (state.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const randInt = (state, n) => Math.floor(rand(state) * n);

/** Fisher-Yates in place using the state's generator; returns arr. */
export function shuffle(arr, state) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(state, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** A standalone generator object for code that is not an engine. */
export function makeRng(seed = 1) {
  const s = { rng: seed | 0 };
  const f = () => rand(s);
  f.int = (n) => Math.floor(f() * n);
  f.pick = (a) => a[Math.floor(f() * a.length)];
  return f;
}

export const clone = (o) => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));

/** Sort for display: by suit (S H C D alternating colours) then rank. */
const SUIT_ORDER = { S: 0, H: 1, C: 2, D: 3 };
export function sortHand(cards, { aceLow = false, suitOrder = SUIT_ORDER, byRank = false } = {}) {
  return [...cards].sort((a, b) =>
    byRank
      ? rankValue(a, aceLow) - rankValue(b, aceLow) || suitOrder[a[1]] - suitOrder[b[1]]
      : suitOrder[a[1]] - suitOrder[b[1]] || rankValue(a, aceLow) - rankValue(b, aceLow));
}

/** Remove one copy of each listed card from arr (in place). Throws if missing. */
export function removeCards(arr, cards) {
  for (const c of cards) {
    const i = arr.indexOf(c);
    if (i < 0) throw new Error('card not held: ' + c);
    arr.splice(i, 1);
  }
  return arr;
}

/** Count of cards of a suit. */
export const countSuit = (cards, s) => cards.reduce((n, c) => n + (c[1] === s ? 1 : 0), 0);

/** Next seat clockwise (seats increase clockwise around the table). */
export const nextSeat = (seat, n, step = 1) => (((seat + step) % n) + n) % n;

/** Difficulty ids in order; skill numbers passed to ai() are the index. */
export const DIFFICULTIES = ['super_easy', 'easy', 'normal', 'hard', 'super_hard', 'insane'];

/**
 * Helper for AIs: with weaker skill, sometimes pick a random legal action.
 * blunder chance by skill: 0:55% 1:35% 2:15% 3:6% 4:2% 5:0%.
 */
export function blunder(state, skill) {
  const p = [0.55, 0.35, 0.15, 0.06, 0.02, 0][Math.max(0, Math.min(5, skill))];
  return rand(state) < p;
}
