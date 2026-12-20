// Shared helpers for the trick-taking engines (hearts, whist, spader, plump)
// and, partly, skitgubbe and krig. Pure functions over plain arrays; no
// state of their own. Everything here runs in browsers and in Node.
//
//  - trick mechanics: followCards, beats, winnerOf
//  - rule merging: mergeRules
//  - view building: handZones, trickZone, wonZone, scoreTable
//  - AI: sampleDeal (determinization), rollout (fast heuristic play-out),
//        heuristicCard (one heuristic decision), mcChoose (Monte-Carlo)

import { rankValue, shuffle, rand, randInt, sortHand, nextSeat } from '../../core/cards.js';

export const rv = (c) => rankValue(c);

/** Merge variant opts with user option overrides (null/undefined are ignored). */
export function mergeRules(game, variantId, opts) {
  const v = game.variants.find((x) => x.id === variantId) || game.variants[0];
  const rules = { ...v.opts };
  for (const [k, val] of Object.entries(opts || {})) if (val !== undefined && val !== null && val !== '') rules[k] = val;
  return { variant: v.id, rules };
}

/** Coerce select values that may arrive as strings ("100") to numbers. */
export const num = (v, d) => (v === undefined || v === null || v === '' || isNaN(Number(v)) ? d : Number(v));
export const bool = (v) => v === true || v === 'true' || v === 1 || v === '1';

/** Cards of hand that may be played to the trick (must follow suit). */
export function followCards(hand, trick) {
  if (!trick.length) return hand.slice();
  const led = trick[0].card[1];
  const f = hand.filter((c) => c[1] === led);
  return f.length ? f : hand.slice();
}

/** Does card a beat the currently winning card b? */
export function beats(a, b, trump) {
  if (a[1] === b[1]) return rv(a) > rv(b);
  return !!trump && a[1] === trump;
}

/** Index (into trick) of the winning play. trick: [{seat, card}] */
export function winnerOf(trick, trump) {
  let best = 0;
  for (let i = 1; i < trick.length; i++) if (beats(trick[i].card, trick[best].card, trump)) best = i;
  return best;
}

export const lowest = (cards) => cards.reduce((a, b) => (rv(b) < rv(a) ? b : a));
export const highest = (cards) => cards.reduce((a, b) => (rv(b) > rv(a) ? b : a));

/** True if every higher card of c's suit is already played or held in hand. */
export function isBoss(c, playedSet, hand, deckRanks) {
  for (let r = rv(c) + 1; r <= 14; r++) {
    const card = 'xx23456789TJQKA'[r] + c[1];
    if (deckRanks && !deckRanks.has(card)) continue;
    if (!playedSet.has(card) && !hand.includes(card)) return false;
  }
  return true;
}

// ---------------------------------------------------------------- views

const TRUMP_ORDER = (trump) => {
  const base = ['S', 'H', 'C', 'D'];
  if (!trump) return { S: 0, H: 1, C: 2, D: 3 };
  const rest = base.filter((s) => s !== trump);
  const o = { [trump]: 4 };
  rest.forEach((s, i) => (o[s] = i));
  return o;
};

export function handZones(hands, viewer, trump) {
  const order = TRUMP_ORDER(trump);
  return hands.map((h, s) => ({
    id: 'hand' + s,
    kind: 'hand',
    seat: s,
    cards: s === viewer ? sortHand(h, { suitOrder: order }) : h.map(() => null),
  }));
}

export const trickZone = (trick) => ({ id: 'trick', kind: 'trick', played: trick.map((p) => ({ seat: p.seat, card: p.card })) });

/** Won tricks shown as a face-down stack (one card per trick) plus optional face-up cards. */
export function wonZone(seat, tricks, faceUp, label) {
  const groups = [];
  if (tricks > 0) groups.push({ cards: Array(Math.min(tricks, 13)).fill(null), fan: 'stack', label: label || { key: 'g.tricksN', params: { n: tricks } } });
  if (faceUp && faceUp.length) groups.push({ cards: faceUp.slice(), fan: 'row' });
  return { id: 'won' + seat, kind: 'groups', seat, groups };
}

/** Compact score sheet: last `keep` rounds and a total row. history: [[delta per col]] */
export function scoreTable(cols, history, totals, keep = 6) {
  const start = Math.max(0, history.length - keep);
  const rows = [];
  for (let i = start; i < history.length; i++) rows.push([i + 1, ...history[i]]);
  rows.push(['Σ', ...totals]);
  return { cols: [{ key: 'g.colRound' }, ...cols], rows };
}

export const seatCols = (n) => Array.from({ length: n }, (_, s) => ({ key: 'g.colSeat', params: { seat: s } }));
export const teamCols = () => [
  { key: 'g.colTeam', params: { seat: 0, player: 2 } },
  { key: 'g.colTeam', params: { seat: 1, player: 3 } },
];

/** Ranking: seats sorted by score (desc unless low=true), ties keep seat order. */
export function rankSeats(scores, low = false) {
  return scores.map((s, i) => i).sort((a, b) => (low ? scores[a] - scores[b] : scores[b] - scores[a]) || a - b);
}

// ---------------------------------------------------------------- AI

/**
 * Determinization: deal `unseen` cards to the seats other than `seat`,
 * respecting hand sizes, known voids and fixed (known) cards.
 * sizes[i] = number of cards seat i must hold (may include extra pseudo
 * seats, e.g. a stock). fixed[i] = cards known to be held by i (they count
 * towards sizes[i] and must NOT be in unseen). Returns hands (seat's entry
 * is left empty).
 */
export function sampleDeal(rs, { seat, sizes, unseen, voids = [], fixed = {} }) {
  const n = sizes.length;
  for (let attempt = 0; attempt < 24; attempt++) {
    const hands = sizes.map((_, s) => (fixed[s] ? fixed[s].slice() : []));
    const pool = shuffle(unseen.slice(), rs);
    const strict = attempt < 20;
    const can = (s, c) => s !== seat && hands[s].length < sizes[s] && !(strict && voids[s] && voids[s][c[1]]);
    const elig = (c) => {
      let k = 0;
      for (let s = 0; s < n; s++) if (can(s, c)) k++;
      return k;
    };
    pool.sort((a, b) => elig(a) - elig(b));
    let ok = true;
    for (const c of pool) {
      let room = 0;
      for (let s = 0; s < n; s++) if (can(s, c)) room += sizes[s] - hands[s].length;
      if (!room) { ok = false; break; }
      let r = randInt(rs, room);
      for (let s = 0; s < n; s++) {
        if (!can(s, c)) continue;
        r -= sizes[s] - hands[s].length;
        if (r < 0) { hands[s].push(c); break; }
      }
    }
    if (ok) return hands;
  }
  throw new Error('sampleDeal: impossible sizes');
}

/**
 * Heuristic single decision. legal: playable cards; ctx:
 *   trick, seat, n, trump, want (bool: try to win this trick), partner (seat|-1),
 *   pts(card) (penalty points; avoid-players dump high-point cards),
 *   partnerWants (bool), boss(card) optional (is card a sure winner when led)
 */
export function heuristicCard(legal, ctx) {
  const { trick, trump, want } = ctx;
  const pts = ctx.pts || (() => 0);
  if (legal.length === 1) return legal[0];
  const isTrump = (c) => !!trump && c[1] === trump;
  if (!trick.length) {
    if (want) {
      if (ctx.boss) {
        const b = legal.filter((c) => !isTrump(c) && ctx.boss(c));
        if (b.length) return highest(b);
      }
      const nt = legal.filter((c) => !isTrump(c));
      // lead a high card from a long side suit, else low
      if (nt.length) {
        const hi = nt.filter((c) => rv(c) >= 13);
        if (hi.length) return highest(hi);
        return lowest(nt);
      }
      return highest(legal);
    }
    // avoiding: lead the lowest card, prefer cards without points
    const safe = legal.filter((c) => pts(c) <= 0);
    return lowest(safe.length ? safe : legal);
  }
  const wi = winnerOf(trick, trump);
  const win = trick[wi];
  const last = trick.length === ctx.n - 1;
  const winning = legal.filter((c) => beats(c, win.card, trump));
  const losing = legal.filter((c) => !beats(c, win.card, trump));
  const following = legal[0][1] === trick[0].card[1] && legal.every((c) => c[1] === trick[0].card[1]);
  if (want) {
    const partnerWins = ctx.partner >= 0 && win.seat === ctx.partner && ctx.partnerWants !== false;
    if (partnerWins && (last || rv(win.card) >= 13 || isTrump(win.card)) && losing.length) return cheapest(losing, trump, pts);
    if (winning.length) {
      // last to play or second-hand: win as cheaply as possible
      const nt = winning.filter((c) => !isTrump(c));
      return lowest(nt.length ? nt : winning);
    }
    return cheapest(legal, trump, pts);
  }
  // avoid winning
  if (losing.length) {
    if (!following) {
      // void: dump the most dangerous card
      return losing.reduce((a, b) => (pts(b) > pts(a) || (pts(b) === pts(a) && danger(b, trump) > danger(a, trump)) ? b : a));
    }
    return losing.reduce((a, b) => (pts(b) > pts(a) || (pts(b) === pts(a) && rv(b) > rv(a)) ? b : a));
  }
  // must win: if last, win with the highest; else with the highest anyway (will probably win)
  const nopts = winning.filter((c) => pts(c) <= 0);
  return highest(nopts.length ? nopts : winning);
}

const danger = (c, trump) => rv(c) + (trump && c[1] === trump ? 20 : 0);
function cheapest(cards, trump, pts) {
  return cards.reduce((a, b) => {
    const va = rv(a) + (trump && a[1] === trump ? 20 : 0) - pts(a) * 0.01;
    const vb = rv(b) + (trump && b[1] === trump ? 20 : 0) - pts(b) * 0.01;
    return vb < va ? b : a;
  });
}

/**
 * Fast play-out of the rest of a hand with the heuristic policy.
 * w = { hands, trick, turn, n, trump, broken, tricks[], pts[], pos[] } (mutated)
 * ctx = { wants(seat, w), partner(seat), pts(card), noLead: suit|null,
 *         breaks(card), mustLead(hand) optional }
 */
export function rollout(w, ctx) {
  const pts = ctx.pts || (() => 0);
  for (;;) {
    if (w.trick.length === w.n) {
      const win = w.trick[winnerOf(w.trick, w.trump)].seat;
      w.tricks[win]++;
      for (const p of w.trick) {
        const v = pts(p.card);
        w.pts[win] += v;
        if (v > 0 && w.pos) w.pos[win] += v;
      }
      w.trick = [];
      w.turn = win;
    }
    const hand = w.hands[w.turn];
    if (!hand.length) break;
    let legal;
    if (!w.trick.length) {
      legal = hand;
      if (ctx.noLead && !w.broken) {
        const ok = hand.filter((c) => c[1] !== ctx.noLead);
        if (ok.length) legal = ok;
      }
    } else legal = followCards(hand, w.trick);
    const seat = w.turn;
    const c = heuristicCard(legal, {
      trick: w.trick, seat, n: w.n, trump: w.trump, want: ctx.wants(seat, w),
      partner: ctx.partner ? ctx.partner(seat) : -1, pts,
      partnerWants: ctx.partner && ctx.partner(seat) >= 0 ? ctx.wants(ctx.partner(seat), w) : true,
    });
    playInWorld(w, c, ctx);
  }
  return w;
}

export function playInWorld(w, c, ctx) {
  const hand = w.hands[w.turn];
  hand.splice(hand.indexOf(c), 1);
  w.trick.push({ seat: w.turn, card: c });
  if (ctx.noLead && (c[1] === ctx.noLead || (ctx.breaks && ctx.breaks(c)))) w.broken = true;
  w.turn = nextSeat(w.turn, w.n);
}

export const copyWorld = (w) => ({
  ...w,
  hands: w.hands.map((h) => h.slice()),
  trick: w.trick.slice(),
  tricks: w.tricks.slice(),
  pts: w.pts.slice(),
  pos: w.pos ? w.pos.slice() : undefined,
});

/**
 * Monte-Carlo determinization: makeWorld() returns a sampled world in which
 * it is `seat`'s turn; every legal card is tried in every world, played out
 * by rollout(), and scored by evaluate(world) (higher = better for seat).
 */
export function mcChoose({ legal, samples, makeWorld, ctx, evaluate }) {
  if (legal.length === 1) return legal[0];
  const score = new Map(legal.map((c) => [c, 0]));
  for (let i = 0; i < samples; i++) {
    const base = makeWorld();
    for (const c of legal) {
      const w = copyWorld(base);
      playInWorld(w, c, ctx);
      rollout(w, ctx);
      score.set(c, score.get(c) + evaluate(w));
    }
  }
  // ties -> lower card
  const sorted = legal.slice().sort((a, b) => rv(a) - rv(b));
  let best = sorted[0];
  for (const c of sorted) if (score.get(c) > score.get(best) + 1e-9) best = c;
  return best;
}

/** Pick a random element using the state's generator. */
export const pickRandom = (st, arr) => arr[Math.floor(rand(st) * arr.length)];

/** Track a void when a player does not follow suit. */
export function noteVoid(voids, seat, trick, card) {
  if (trick.length && card[1] !== trick[0].card[1]) voids[seat][trick[0].card[1]] = true;
}

/** All cards still unseen by seat: deck - own hand - played - extra known. */
export function unseenFor(deck, hand, played, extra = []) {
  const gone = new Set([...hand, ...played, ...extra]);
  return deck.filter((c) => !gone.has(c));
}
