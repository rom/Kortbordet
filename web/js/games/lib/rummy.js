// Shared helpers for the rummy family (rummy, ginrummy, femhundra).
//
// Melds are plain arrays of card strings. A set is 3–4 cards of one rank, a
// run 3+ cards of one suit in sequence. `aceMode` decides where the ace may
// sit in a run: 'low' (A-2-3), 'high' (Q-K-A) or 'both' (either end, never
// around the corner K-A-2).

import { pipValue } from '../../core/cards.js';

const LOW = { A: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, T: 10, J: 11, Q: 12, K: 13 };
export const lowRank = (c) => LOW[c[0]];

/** Deadwood / penalty value: A=1, 2–9 pips, T J Q K = 10. */
export const deadwood = (c) => pipValue(c);
export const sumBy = (cards, f) => cards.reduce((n, c) => n + f(c), 0);

function tryRun(cards, high) {
  const v = cards.map((c) => (c[0] === 'A' && high ? 14 : LOW[c[0]]));
  const order = cards.map((c, i) => i).sort((a, b) => v[a] - v[b]);
  for (let i = 1; i < order.length; i++) if (v[order[i]] !== v[order[i - 1]] + 1) return null;
  return order.map((i) => cards[i]);
}

/** Cards of a valid run in ascending order, or null. */
export function runOrder(cards, aceMode = 'low') {
  if (!cards || cards.length < 3) return null;
  const s = cards[0][1];
  if (cards.some((c) => c[1] !== s)) return null;
  if (new Set(cards).size !== cards.length) return null;
  const hasAce = cards.some((c) => c[0] === 'A');
  if (!hasAce || aceMode !== 'high') {
    const r = tryRun(cards, false);
    if (r) return r;
  }
  if (hasAce && aceMode !== 'low') return tryRun(cards, true);
  return null;
}

export function isSet(cards) {
  if (!cards || cards.length < 3 || cards.length > 4) return false;
  if (new Set(cards).size !== cards.length) return false;
  return cards.every((c) => c[0] === cards[0][0]);
}

/** 'set' | 'run' | null */
export function meldKind(cards, aceMode = 'low') {
  if (isSet(cards)) return 'set';
  if (runOrder(cards, aceMode)) return 'run';
  return null;
}

/** Display order of a meld (runs ascending, sets by suit). */
export function sortMeld(cards, aceMode = 'low') {
  const r = runOrder(cards, aceMode);
  if (r) return r;
  const so = { S: 0, H: 1, C: 2, D: 3 };
  return [...cards].sort((a, b) => so[a[1]] - so[b[1]]);
}

/** Can `card` be added to `meld` (keeping its kind)? */
export function canLayoff(meld, card, aceMode = 'low') {
  if (meld.includes(card)) return false;
  const k = meldKind(meld, aceMode);
  return !!k && meldKind([...meld, card], aceMode) === k;
}

/** Every meld (set of 3/4, run of 3+) that can be formed from `hand`. */
export function candidateMelds(hand, aceMode = 'low') {
  const out = [];
  const byRank = {};
  for (const c of hand) (byRank[c[0]] = byRank[c[0]] || []).push(c);
  for (const r in byRank) {
    const g = byRank[r];
    if (g.length === 3) out.push(g);
    if (g.length >= 4) {
      out.push(g.slice(0, 4));
      for (let i = 0; i < 4; i++) out.push(g.slice(0, 4).filter((_, j) => j !== i));
    }
  }
  const bySuit = {};
  for (const c of hand) (bySuit[c[1]] = bySuit[c[1]] || {})[LOW[c[0]]] = c;
  for (const s in bySuit) {
    const pos = bySuit[s];
    const at = (p) => (p === 14 ? pos[1] : p === 1 ? (aceMode === 'high' ? undefined : pos[1]) : pos[p]);
    const maxP = aceMode === 'low' ? 13 : 14;
    for (let start = 1; start <= maxP - 2; start++) {
      if (!at(start)) continue;
      const run = [];
      for (let p = start; p <= maxP && at(p); p++) {
        if (start === 1 && p === 14) break;
        run.push(at(p));
        if (run.length >= 3) out.push([...run]);
      }
    }
  }
  return out;
}

/**
 * Subsets of `hand` that can be laid off on `meld` (all at once). Used for
 * gin defenders and planning. Returns arrays of hand cards.
 */
export function layoffSubsets(hand, meld, aceMode = 'low', limit = 40) {
  const kind = meldKind(meld, aceMode);
  if (!kind) return [];
  const seen = new Set();
  const out = [];
  let frontier = [[]];
  while (frontier.length && out.length < limit) {
    const next = [];
    for (const sub of frontier) {
      for (const c of hand) {
        if (sub.includes(c) || meld.includes(c)) continue;
        const cand = [...sub, c];
        const key = [...cand].sort().join();
        if (seen.has(key)) continue;
        if (meldKind([...meld, ...cand], aceMode) !== kind) continue;
        seen.add(key);
        out.push(cand);
        next.push(cand);
      }
    }
    frontier = next;
  }
  return out;
}

/**
 * Optimal arrangement of a hand into disjoint melds (and optional extra
 * groups such as lay-offs), maximising  Σ gain(group) − Σ cost(unused card).
 * With the defaults (gain = Σ cost) this is exactly deadwood minimisation.
 *
 * opts: { aceMode, cost(card), gain(cards, kind), extra: [{ cards, kind, target, gain? }],
 *         melds: false to skip own melds (layoff only) }
 * → { melds: [cards[]], lays: [{ cards, target }], deadwood: cards[], dw, score }
 */
export function bestArrangement(hand, opts = {}) {
  const aceMode = opts.aceMode || 'low';
  const cost = opts.cost || deadwood;
  const gainF = opts.gain || ((cs) => sumBy(cs, cost));
  const groups = [];
  if (opts.melds !== false) for (const m of candidateMelds(hand, aceMode)) groups.push({ cards: m, kind: 'meld', gain: gainF(m, 'meld') });
  for (const e of opts.extra || []) groups.push({ cards: e.cards, kind: e.kind || 'lay', target: e.target, gain: e.gain ?? gainF(e.cards, 'lay') });

  // Only cards that occur in some group take part in the search.
  const used = new Set();
  for (const g of groups) for (const c of g.cards) used.add(c);
  const live = hand.filter((c) => used.has(c));
  const fixedDead = hand.filter((c) => !used.has(c));
  const n = live.length;
  const big = n > 30;
  const Z = big ? 0n : 0;
  const bit = big ? (i) => 1n << BigInt(i) : (i) => 1 << i;
  const index = new Map(live.map((c, i) => [c, i]));
  const byCard = live.map(() => []);
  for (const g of groups) {
    let m = Z;
    for (const c of g.cards) m |= bit(index.get(c));
    g.mask = m;
    byCard[index.get(g.cards[0])].push(g);
  }
  // Each group is indexed under every one of its cards so that the search on
  // the lowest free card finds all groups that contain it.
  for (const g of groups) for (const c of g.cards.slice(1)) byCard[index.get(c)].push(g);

  if (n > 22 && !opts.exact) return greedyArrangement(hand, groups, cost, aceMode, fixedDead);
  const memo = new Map();
  const f = (mask) => {
    if (mask === Z) return 0;
    const hit = memo.get(mask);
    if (hit !== undefined) return hit.v;
    let i = 0;
    while ((mask & bit(i)) === Z) i++;
    const b = bit(i);
    let best = -cost(live[i]) + f(mask & ~b);
    let choice = null;
    for (const g of byCard[i]) {
      if ((g.mask & mask) !== g.mask) continue;
      const v = g.gain + f(mask & ~g.mask);
      if (v > best) { best = v; choice = g; }
    }
    memo.set(mask, { v: best, choice });
    return best;
  };
  let all = Z;
  for (let i = 0; i < n; i++) all |= bit(i);
  const score = f(all) - sumBy(fixedDead, cost);
  const res = { melds: [], lays: [], deadwood: [...fixedDead], dw: 0, score };
  let mask = all;
  while (mask !== Z) {
    let i = 0;
    while ((mask & bit(i)) === Z) i++;
    const ch = memo.get(mask).choice;
    if (!ch) { res.deadwood.push(live[i]); mask &= ~bit(i); continue; }
    if (ch.kind === 'meld') res.melds.push(sortMeld(ch.cards, aceMode));
    else res.lays.push({ cards: ch.cards, target: ch.target });
    mask &= ~ch.mask;
  }
  res.dw = sumBy(res.deadwood, cost);
  return res;
}

// Huge hands (only reachable in Fem hundra after deep takes): a fast greedy
// approximation – best gain per card first. Exact search is used up to 22
// cards that take part in some meld (or always with opts.exact).
function greedyArrangement(hand, groups, cost, aceMode, fixedDead) {
  const used = new Set();
  const res = { melds: [], lays: [], deadwood: [...fixedDead], dw: 0, score: 0 };
  const net = (g) => g.gain + sumBy(g.cards, cost);
  const order = [...groups].sort((a, b) => net(b) / b.cards.length - net(a) / a.cards.length || b.cards.length - a.cards.length);
  for (const g of order) {
    if (net(g) <= 0 || g.cards.some((c) => used.has(c))) continue;
    for (const c of g.cards) used.add(c);
    if (g.kind === 'meld') res.melds.push(sortMeld(g.cards, aceMode));
    else res.lays.push({ cards: g.cards, target: g.target });
    res.score += g.gain;
  }
  for (const c of hand) if (!used.has(c) && !fixedDead.includes(c)) res.deadwood.push(c);
  res.dw = sumBy(res.deadwood, cost);
  res.score -= res.dw;
  return res;
}

/** Deadwood after the best arrangement. */
export const minDeadwood = (hand, aceMode = 'low', cost = deadwood) => bestArrangement(hand, { aceMode, cost }).dw;

/**
 * Heuristic "potential" of unmelded cards: pairs and two-card run pieces
 * that still have live cards. `dead` is a set of cards known to be gone.
 */
export function potential(cards, aceMode = 'low', dead = new Set()) {
  let p = 0;
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      const a = cards[i], b = cards[j];
      if (a[0] === b[0]) {
        let live = 0;
        for (const s of 'SHDC') if (s !== a[1] && s !== b[1] && !dead.has(a[0] + s)) live++;
        p += live * 0.5;
      } else if (a[1] === b[1]) {
        const d = Math.abs(LOW[a[0]] - LOW[b[0]]);
        const dh = aceMode !== 'low' && (a[0] === 'A' || b[0] === 'A') ? Math.abs((a[0] === 'A' ? 14 : LOW[a[0]]) - (b[0] === 'A' ? 14 : LOW[b[0]])) : 99;
        if (Math.min(d, dh) <= 2) p += Math.min(d, dh) === 1 ? 0.7 : 0.4;
      }
    }
  }
  return p;
}

/** Multiset equality helper for tests and validation. */
export function sameCards(a, b) {
  if (a.length !== b.length) return false;
  const x = [...a].sort(), y = [...b].sort();
  return x.every((c, i) => c === y[i]);
}

/** Is `sub` (multiset) contained in `arr`? */
export function holds(arr, sub) {
  const pool = [...arr];
  for (const c of sub) {
    const i = pool.indexOf(c);
    if (i < 0) return false;
    pool.splice(i, 1);
  }
  return true;
}
