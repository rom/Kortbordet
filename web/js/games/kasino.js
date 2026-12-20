// Kasino – the classic Swedish fishing game (and English/American Casino).
// 2–4 players; with 4 players partners sit opposite (0+2 vs 1+3).
// Four cards each and four on the table; later deals give four more each
// until the deck is gone. Capture table cards by matching value or by
// sums, build to capture later, clear the table for a sweep ("tabbe").
//
// swedish: every card is numeric. In the hand: ace 14 (or 1), 2♠ "lilla
//          kasino" 15 (or 2), 10♦ "stora kasino" 16 (or 10); on the table an
//          ace counts 1 or 14, knekt 11, dam 12, kung 13. Points: most cards
//          1, most spades 2, each ace 1, 10♦ 2, 2♠ 1, each sweep 1.
// classic: ace 1, picture cards may only pair (capture one of the same
//          rank). Points: most cards 3, most spades 1, aces 1, big casino
//          2, little casino 1, sweeps 1.

import { newDeck, shuffle, clone, sortHand, removeCards, nextSeat, rand, randInt, blunder } from '../core/cards.js';

const VARIANTS = [
  { id: 'swedish', opts: { rules: 'swedish' } },
  { id: 'classic', opts: { rules: 'classic' } },
];

function optsOf(variant, opts) {
  const v = VARIANTS.find((x) => x.id === variant) || VARIANTS[0];
  const o = { ...v.opts, ...(opts || {}) };
  o.target = Number(o.target) || 21;
  o.lastSweep = o.lastSweep === true || o.lastSweep === 'true';
  return o;
}

const PIP = { A: 1, T: 10, J: 11, Q: 12, K: 13 };
const num = (c) => PIP[c[0]] || Number(c[0]);
const isFace = (c) => c[0] === 'J' || c[0] === 'Q' || c[0] === 'K';
const swedish = (s) => s.opts.rules === 'swedish';

/** Values a card may take when lying on the table (null: pairs only). */
function tableVals(s, c) {
  if (swedish(s)) return c[0] === 'A' ? [1, 14] : [num(c)];
  return isFace(c) ? null : [num(c)];
}
/** Values a card may take when played from the hand. */
function handVals(s, c) {
  if (swedish(s)) {
    if (c[0] === 'A') return [14, 1];
    if (c === '2S') return [15, 2];
    if (c === 'TD') return [16, 10];
    return [num(c)];
  }
  return isFace(c) ? null : [num(c)];
}

const sideOf = (s, seat) => (s.players === 4 ? seat % 2 : seat);
const sides = (s) => (s.players === 4 ? 2 : s.players);

function dealRound(s, ev) {
  for (let k = 0; k < 4; k++) for (let i = 0; i < s.players; i++) s.hands[nextSeat(s.dealer, s.players, i + 1)].push(s.deck.pop());
  for (let i = 0; i < s.players; i++) ev && ev.push({ type: 'deal', seat: i, count: 4 });
}

function deal(s) {
  s.deck = shuffle(newDeck(), s);
  s.hands = [];
  s.won = [];
  for (let i = 0; i < s.players; i++) { s.hands.push([]); s.won.push([]); }
  s.sweeps = new Array(s.players).fill(0);
  s.table = [];
  dealRound(s);
  for (let k = 0; k < 4; k++) s.table.push({ cards: [s.deck.pop()], build: null, owner: null });
  s.cur = nextSeat(s.dealer, s.players);
  s.phase = 'play';
  s.lastCapturer = null;
  s.result = null;
}

function setup({ players = 2, variant = 'swedish', opts = {}, seed = 1, dealer = 0 } = {}) {
  if (players < 2 || players > 4) throw new Error('kasino: 2–4 players');
  const s = {
    game: 'kasino', players, rng: seed | 0, variant, opts: optsOf(variant, opts),
    dealer: dealer % players, round: 1, scores: new Array(players === 4 ? 2 : players).fill(0), history: [],
  };
  deal(s);
  return s;
}

const turn = (s) => (s.phase === 'play' ? s.cur : null);

// ------------------------------------------------------------ move generation

/** Possible sums of a list of value-arrays (bounded). */
function sums(list, cap = 16) {
  let set = new Set([0]);
  for (const vals of list) {
    const nx = new Set();
    for (const a of set) for (const v of vals) if (a + v <= cap) nx.add(a + v);
    set = nx;
    if (!set.size) break;
  }
  return set;
}

/** Loose table items with numeric values: [{ i, vals }]. */
function looseItems(s) {
  const out = [];
  s.table.forEach((it, i) => { if (it.build === null && tableVals(s, it.cards[0])) out.push({ i, vals: tableVals(s, it.cards[0]) }); });
  return out;
}

/** Subsets (arrays of table indices) of loose items that can sum to v. */
function sumSubsets(loose, v, limit = 300) {
  const out = [];
  const pick = [];
  const rec = (k, partial) => {
    if (out.length >= limit) return;
    if (partial.has(v) && pick.length) out.push([...pick]);
    if (k >= loose.length) return;
    for (let j = k; j < loose.length && out.length < limit; j++) {
      const nx = new Set();
      for (const a of partial) for (const x of loose[j].vals) if (a + x <= v) nx.add(a + x);
      if (!nx.size) continue;
      pick.push(loose[j].i);
      rec(j + 1, nx);
      pick.pop();
    }
  };
  rec(0, new Set([0]));
  return out;
}

/**
 * Legal captures for hand card `h`: arrays of table item indices. Every
 * option is maximal (no further group could be added); at most 20, the
 * biggest first. quick: just one greedy option per value (AI look-ahead).
 */
function captureSets(s, h, quick = false) {
  const items = s.table;
  const hv = handVals(s, h);
  if (!hv) {
    // classic picture card: pair with one card of the same rank
    return items.map((it, i) => (it.build === null && it.cards[0][0] === h[0] ? [i] : null)).filter(Boolean);
  }
  const loose = looseItems(s);
  const packs = new Map();
  for (const v of hv) {
    const Q = sumSubsets(loose, v, quick ? 40 : 300);
    items.forEach((it, i) => { if (it.build === v) Q.push([i]); });
    if (!Q.length) continue;
    // greedy completion prefers few-card groups so that more groups fit
    const order = [...Q].sort((a, b) => a.length - b.length);
    const starts = quick ? [order[0]] : Q;
    for (const q0 of starts) {
      const used = new Set(q0);
      for (const q of order) if (!q.some((i) => used.has(i))) for (const i of q) used.add(i);
      const key = [...used].sort((a, b) => a - b);
      packs.set(key.join(), key);
      if (packs.size >= 60) break;
    }
  }
  const all = [...packs.values()];
  const sets = all.map((u) => new Set(u));
  const maximal = all.filter((u, a) => !all.some((w, b) => b !== a && w.length > u.length && u.every((i) => sets[b].has(i))));
  maximal.sort((a, b) => b.length - a.length);
  return maximal.slice(0, 20);
}

/** Legal builds for hand card `h`: [{ idx: [loose item indices], value }]. */
function buildOptions(s, seat, h) {
  const hv = tableVals(s, h);
  if (!hv) return [];
  const hand = s.hands[seat];
  const holdVals = new Set();
  let skipped = false;
  for (const c of hand) {
    if (c === h && !skipped) { skipped = true; continue; }
    for (const v of handVals(s, c) || []) holdVals.add(v);
  }
  const loose = looseItems(s);
  const cap = swedish(s) ? 16 : 10;
  const out = [];
  const seen = new Set();
  const consider = (idx, vals) => {
    for (const n of sums([hv, ...vals], cap)) {
      if (n < 2 || !holdVals.has(n)) continue;
      const key = idx.join() + ':' + n;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ idx, value: n });
    }
  };
  const L = loose.length;
  for (let a = 0; a < L && out.length < 8; a++) {
    consider([loose[a].i], [loose[a].vals]);
    for (let b = a + 1; b < L && out.length < 8; b++) {
      consider([loose[a].i, loose[b].i], [loose[a].vals, loose[b].vals]);
      for (let c = b + 1; c < L && out.length < 8; c++) consider([loose[a].i, loose[b].i, loose[c].i], [loose[a].vals, loose[b].vals, loose[c].vals]);
    }
  }
  return out.slice(0, 8);
}

function ownBuilds(s, seat) { return s.table.filter((it) => it.build !== null && it.owner === seat); }

/** Would playing `h` (not capturing `capIdx`) strand one of our builds? */
function strands(s, seat, h, capIdx = []) {
  for (const b of ownBuilds(s, seat)) {
    const bi = s.table.indexOf(b);
    if (capIdx.includes(bi)) continue;
    const holders = s.hands[seat].filter((c) => (handVals(s, c) || []).includes(b.build));
    if (holders.length === 1 && holders[0] === h) return true;
  }
  return false;
}

function actions(s, seat) {
  if (turn(s) !== seat) return [];
  const hand = s.hands[seat];
  const out = [];
  for (const h of hand) {
    for (const idx of captureSets(s, h)) {
      if (strands(s, seat, h, idx)) continue;
      const cards = idx.flatMap((i) => s.table[i].cards);
      const sweep = idx.length === s.table.length;
      out.push({ type: 'capture', card: h, cards, key: sweep ? 'g.captureSweep' : 'g.capture', params: { cards } });
    }
    for (const b of buildOptions(s, seat, h)) {
      if (strands(s, seat, h)) continue;
      const cards = b.idx.flatMap((i) => s.table[i].cards);
      out.push({ type: 'build', card: h, cards, value: b.value, key: 'g.build', params: { n: b.value, cards } });
    }
  }
  const mustCapture = ownBuilds(s, seat).length > 0;
  for (const h of hand) if (!strands(s, seat, h) && (!mustCapture || !out.length)) out.push({ type: 'trail', card: h, key: 'g.trail' });
  if (!out.length) for (const h of hand) out.push({ type: 'trail', card: h, key: 'g.trail' });
  return out;
}

const sameMulti = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
const msg = (key, params) => ({ type: 'msg', key, params });

// ------------------------------------------------------------ scoring

function scoreRound(s) {
  const n = sides(s);
  const pile = new Array(n).fill(null).map(() => []);
  const sw = new Array(n).fill(0);
  for (let i = 0; i < s.players; i++) { pile[sideOf(s, i)].push(...s.won[i]); sw[sideOf(s, i)] += s.sweeps[i]; }
  const sv = swedish(s);
  const W = sv ? { cards: 1, spades: 2 } : { cards: 3, spades: 1 };
  const pts = new Array(n).fill(0);
  const rows = { cards: new Array(n).fill(0), spades: new Array(n).fill(0), aces: new Array(n).fill(0), big: new Array(n).fill(0), little: new Array(n).fill(0), sweeps: sw };
  const most = (f, key, w) => {
    const c = pile.map(f);
    const max = Math.max(...c);
    const who = c.map((x, i) => i).filter((i) => c[i] === max);
    if (who.length === 1) rows[key][who[0]] = w;
  };
  most((p) => p.length, 'cards', W.cards);
  most((p) => p.filter((c) => c[1] === 'S').length, 'spades', W.spades);
  for (let i = 0; i < n; i++) {
    rows.aces[i] = pile[i].filter((c) => c[0] === 'A').length;
    rows.big[i] = pile[i].includes('TD') ? 2 : 0;
    rows.little[i] = pile[i].includes('2S') ? 1 : 0;
    pts[i] = rows.cards[i] + rows.spades[i] + rows.aces[i] + rows.big[i] + rows.little[i] + sw[i];
  }
  return { pts, rows, counts: pile.map((p) => p.length), spades: pile.map((p) => p.filter((c) => c[1] === 'S').length) };
}

function endRound(s, ev) {
  if (s.table.length) {
    const cards = s.table.flatMap((it) => it.cards);
    const who = s.lastCapturer ?? s.dealer;
    s.won[who].push(...cards);
    s.table = [];
    ev.push({ type: 'take', seat: who, cards, from: 'table' }, msg('g.logRest', { player: who, cards }));
  }
  const r = scoreRound(s);
  for (let i = 0; i < r.pts.length; i++) s.scores[i] += r.pts[i];
  s.history.push(r.pts);
  s.result = r;
  for (let i = 0; i < s.players; i++) if (r.pts[sideOf(s, i)]) ev.push({ type: 'score', seat: i, delta: r.pts[sideOf(s, i)] });
  ev.push({ type: 'round', scores: seatScores(s) });
  const max = Math.max(...s.scores);
  const lead = s.scores.map((_, i) => i).filter((i) => s.scores[i] === max);
  if (max >= s.opts.target && lead.length === 1) {
    s.phase = 'over';
    const seats = [];
    for (let i = 0; i < s.players; i++) if (sideOf(s, i) === lead[0]) seats.push(i);
    ev.push({ type: 'win', seats }, msg('g.logMatch', { player: seats[0], n: max }));
    for (const w of seats) ev.push({ type: 'mood', seat: w, mood: 'happy' });
  } else s.phase = 'roundOver';
}

const seatScores = (s) => Array.from({ length: s.players }, (_, i) => s.scores[sideOf(s, i)]);

function apply(state, seat, act) {
  if (turn(state) !== seat) throw new Error('kasino: not your turn');
  const legal = actions(state, seat);
  const match = legal.find((a) => a.type === act.type && a.card === act.card &&
    (act.type === 'trail' || sameMulti(a.cards, act.cards || [])) && (act.type !== 'build' || a.value === act.value));
  if (!match) throw new Error('kasino: illegal action ' + JSON.stringify(act));
  const s = clone(state);
  const ev = [];
  const hand = s.hands[seat];
  removeCards(hand, [act.card]);
  const idxOf = (cards) => s.table.map((it, i) => (it.cards.every((c) => cards.includes(c)) ? i : -1)).filter((i) => i >= 0);
  if (act.type === 'capture') {
    const idx = idxOf(match.cards);
    const got = idx.flatMap((i) => s.table[i].cards);
    s.table = s.table.filter((_, i) => !idx.includes(i));
    s.won[seat].push(act.card, ...got);
    s.lastCapturer = seat;
    ev.push({ type: 'play', seat, card: act.card, to: 'table' }, { type: 'take', seat, cards: [act.card, ...got], from: 'table' }, msg('g.logCapture', { player: seat, card: act.card, cards: got }));
    const lastPlay = !s.deck.length && s.hands.every((h) => !h.length);
    if (!s.table.length && (!lastPlay || s.opts.lastSweep)) {
      s.sweeps[seat]++;
      ev.push(msg('g.logSweep', { player: seat }), { type: 'mood', seat, mood: 'smug' });
    } else if (got.some((c) => c === 'TD' || c === '2S' || c[0] === 'A') || act.card === 'TD' || act.card === '2S') ev.push({ type: 'mood', seat, mood: 'happy' });
  } else if (act.type === 'build') {
    const idx = idxOf(match.cards);
    const cards = [...idx.flatMap((i) => s.table[i].cards), act.card];
    s.table = s.table.filter((_, i) => !idx.includes(i));
    s.table.push({ cards, build: act.value, owner: seat });
    ev.push({ type: 'play', seat, card: act.card, to: 'table' }, msg('g.logBuild', { player: seat, n: act.value, cards }));
  } else {
    s.table.push({ cards: [act.card], build: null, owner: null });
    ev.push({ type: 'play', seat, card: act.card, to: 'table' }, msg('g.logTrail', { player: seat, card: act.card }));
  }
  // next player / next deal / end of round
  if (s.hands.every((h) => !h.length)) {
    if (s.deck.length) { dealRound(s, ev); ev.push(msg('g.logDeal', { n: Math.ceil(s.deck.length / (4 * s.players)) })); }
    else { endRound(s, ev); return { state: s, events: ev }; }
  }
  s.cur = nextSeat(seat, s.players);
  return { state: s, events: ev };
}

function nextRound(state) {
  const s = clone(state);
  if (s.phase !== 'roundOver') return s;
  s.round++;
  s.dealer = nextSeat(s.dealer, s.players);
  deal(s);
  return s;
}

function status(s) {
  const over = s.phase === 'over';
  const scores = seatScores(s);
  const ranking = scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a] || a - b);
  const max = Math.max(...scores);
  return { over, roundOver: s.phase === 'roundOver' || over, winners: over ? ranking.filter((i) => scores[i] === max) : [], scores, ranking };
}

function view(s, seat) {
  const done = s.phase === 'roundOver' || s.phase === 'over';
  const zones = [];
  for (let i = 0; i < s.players; i++) zones.push({ id: 'hand' + i, kind: 'hand', seat: i, cards: i === seat ? sortHand(s.hands[i]) : s.hands[i].map(() => null) });
  zones.push({ id: 'stock', kind: 'pile', at: 'left', count: s.deck.length, top: null, label: { key: 'g.deck' } });
  zones.push({
    id: 'table', kind: 'groups', at: 'center',
    groups: s.table.map((it) => (it.build !== null
      ? { cards: [...it.cards], fan: 'row', label: { key: 'g.buildLabel', params: { n: it.build, player: it.owner } } }
      : { cards: [...it.cards] })),
  });
  for (let i = 0; i < s.players; i++) zones.push({ id: 'won' + i, kind: 'pile', seat: i, count: s.won[i].length, top: done && s.won[i].length ? s.won[i][s.won[i].length - 1] : null, label: { key: 'g.wonLabel', params: { n: s.won[i].length, s: s.sweeps[i] } } });
  const sc = seatScores(s);
  const seats = [];
  for (let i = 0; i < s.players; i++) {
    const v = { score: sc[i], label: { key: 'g.seatLabel', params: { n: s.won[i].length, s: s.sweeps[i] } }, active: !done && s.cur === i, dealer: s.dealer === i };
    if (s.players === 4) v.team = i % 2;
    if (s.sweeps[i]) v.badge = { key: 'g.sweepsN', params: { n: s.sweeps[i] } };
    seats.push(v);
  }
  const info = [
    { key: 'g.infoRound', params: { n: s.round } },
    { key: 'g.infoTarget', params: { n: s.opts.target } },
    { key: swedish(s) ? 'g.infoSwedish' : 'g.infoClassic' },
    { key: 'g.infoDeals', params: { n: Math.ceil(s.deck.length / (4 * s.players)) } },
  ];
  if (s.players === 4) info.push({ key: 'g.infoTeams' });
  let prompt;
  if (s.phase === 'over') prompt = { key: 'g.pOver', params: { player: status(s).winners[0] } };
  else if (s.phase === 'roundOver') prompt = { key: 'g.pRoundOver' };
  else if (s.cur !== seat) prompt = { key: 'g.pWait', params: { player: s.cur } };
  else prompt = { key: ownBuilds(s, seat).length ? 'g.pPlayBuild' : 'g.pPlay' };
  const n = sides(s);
  const cols = [{ key: 'g.colRound' }];
  for (let i = 0; i < n; i++) cols.push(s.players === 4 ? { key: 'g.colTeam', params: { player: i, p2: i + 2 } } : { key: 'g.colSeat', params: { player: i } });
  const rows = s.history.map((r, k) => [k + 1, ...r]);
  if (done && s.result) {
    const r = s.result.rows;
    rows.push([{ key: 'g.rowCards' }, ...s.result.counts.map((c, i) => `${c} → ${r.cards[i]}`)]);
    rows.push([{ key: 'g.rowSpades' }, ...s.result.spades.map((c, i) => `${c} → ${r.spades[i]}`)]);
    rows.push([{ key: 'g.rowAces' }, ...r.aces]);
    rows.push([{ key: 'g.rowBig' }, ...r.big]);
    rows.push([{ key: 'g.rowLittle' }, ...r.little]);
    rows.push([{ key: 'g.rowSweeps' }, ...r.sweeps]);
  }
  rows.push([{ key: 'g.total' }, ...s.scores]);
  return { seats, zones, info, prompt, table: { cols, rows } };
}

// ------------------------------------------------------------ AI

function cardWorth(s, c) {
  const sv = swedish(s);
  let v = sv ? 0.09 : 0.2;
  if (c[1] === 'S') v += sv ? 0.16 : 0.08;
  if (c[0] === 'A') v += 1;
  if (c === 'TD') v += 2;
  if (c === '2S') v += 1;
  return v;
}

/** Best capture value available to the hand `cards` on `table` (for risk). */
function bestCaptureFor(s, cards, table) {
  const t = { ...s, table, hands: [] };
  let best = 0;
  for (const h of cards) {
    for (const idx of captureSets(t, h, true)) {
      let v = cardWorth(s, h);
      for (const i of idx) for (const c of table[i].cards) v += cardWorth(s, c);
      if (idx.length === table.length) v += 1;
      best = Math.max(best, v);
    }
  }
  return best;
}

/** Rough chance that an unknown opponent hand captures the table / items. */
function exposure(s, table, unseen) {
  if (!table.length) return 0;
  let risk = 0;
  const loose = table.filter((it) => it.build === null);
  const tvals = (c) => tableVals(s, c) || [];
  // sweep risk: whole table summing to one value
  const allVals = table.map((it) => (it.build !== null ? [it.build] : tvals(it.cards[0])));
  const total = sums(allVals, 16);
  let sweepable = 0;
  for (const v of total) if (v >= 1 && unseen.some((c) => (handVals(s, c) || []).includes(v))) sweepable = 1;
  if (table.length === 1 && loose.length === 1 && !tableVals(s, loose[0].cards[0])) sweepable = unseen.some((c) => c[0] === loose[0].cards[0][0]) ? 1 : 0;
  risk += sweepable * (table.length === 1 ? 0.9 : 0.55);
  // valuable cards exposed
  for (const it of table) for (const c of it.cards) risk += (cardWorth(s, c) - 0.1) * 0.35;
  return risk;
}

function ai(state, seat, skill = 2) {
  const s = state;
  const acts = actions(s, seat);
  if (!acts.length) return null;
  if (blunder(s, skill)) return acts[randInt(s, acts.length)];
  const hand = s.hands[seat];
  // unseen cards: not in my hand, not on the table, not captured
  const seen = new Set([...hand, ...s.table.flatMap((t) => t.cards), ...s.won.flat()]);
  const unseen = [];
  for (const su of 'SHDC') for (const r of '23456789TJQKA') if (!seen.has(r + su)) unseen.push(r + su);
  const nx = nextSeat(seat, s.players);
  const partner = s.players === 4 ? nextSeat(seat, 4, 2) : -1;
  const lastPlay = !s.deck.length && hand.length === 1 && s.hands.every((h, i) => i === seat || h.length === 0);
  let best = acts[0], bestV = -Infinity;
  for (const a of acts) {
    if (a.type === 'build' && skill <= 1) continue; // beginners do not plan builds
    let v = 0;
    let table;
    if (a.type === 'capture') {
      table = s.table.filter((it) => !it.cards.every((c) => a.cards.includes(c)));
      v += cardWorth(s, a.card);
      for (const c of a.cards) v += cardWorth(s, c);
      if (!table.length && (!lastPlay || s.opts.lastSweep)) v += 1;
      v += 0.3; // capturing keeps the initiative
    } else if (a.type === 'build') {
      table = s.table.filter((it) => !it.cards.every((c) => a.cards.includes(c)));
      table.push({ cards: [...a.cards, a.card], build: a.value, owner: seat });
      // expected value of taking the build later with a held card
      let later = cardWorth(s, a.card);
      for (const c of a.cards) later += cardWorth(s, c);
      const taker = hand.find((c) => c !== a.card && (handVals(s, c) || []).includes(a.value));
      later += taker ? cardWorth(s, taker) : 0;
      v += later * (skill >= 3 ? 0.75 : 0.6);
      if (skill >= 5 && s.hands[nx].some((c) => (handVals(s, c) || []).includes(a.value))) v -= later * 0.7;
    } else {
      table = [...s.table, { cards: [a.card], build: null, owner: null }];
      v -= cardWorth(s, a.card) * 0.8;
      // keep ranks we can pair with later
      if (hand.filter((c) => c[0] === a.card[0]).length > 1) v += 0.15;
      // trailing a high card is safer than a low one (harder to sum)
      v += (handVals(s, a.card) || [10])[0] * 0.005;
    }
    if (skill >= 2 && !lastPlay) {
      let risk;
      if (skill >= 5 && nx !== partner) risk = bestCaptureFor(s, s.hands[nx], table) * 0.9;
      else risk = exposure(s, table, unseen) * (skill >= 3 ? 1 : 0.6);
      v -= risk;
    }
    if (v > bestV) { bestV = v; best = a; }
  }
  if (skill <= 0 && rand(s) < 0.3) return acts[randInt(s, acts.length)];
  return best;
}

// ------------------------------------------------------------ text

const en = {
  name: 'Casino',
  short: 'Capture cards by pairing, adding and building – Swedish Kasino',
  rules: [
    '## Goal',
    'Capture cards from the table, especially aces, the big and little casino and spades. Points are counted after each round; the first player or partnership to reach **21** (or 11) wins.',
    '## Deal',
    'Each player gets **4 cards** and 4 cards are laid face up on the table. When everyone has played their four cards, four new cards are dealt to each player (none to the table) until the deck is used up. With four players partners sit opposite each other.',
    '## Your turn – play one card',
    '- **Capture (ta in)**: take table cards whose value equals your card, or groups of cards that **add up** to its value. You may take several groups at once, e.g. play a 9 to take 9, 5+4 and 6+3 together.',
    '- **Build (bygga)**: put your card on one or more table cards to form a build with a value you hold another card for – for example put a 3 on a 5 when you hold an 8. On a later turn you capture the build with that card. Others may capture your build if they have the right card. While you have a build on the table you must not just trail.',
    '- **Trail (lägga ut)**: if you cannot or will not capture or build, put the card face up on the table.',
    '- **Sweep (tabbe)**: if your capture clears the table you get a sweep worth 1 point. The final play of a round does not count as a sweep.',
    'When the last cards are played, the remaining table cards go to the player who made the last capture.',
    '## Card values – Swedish Kasino',
    '- Cards 2–10 count their face value, knekt 11, dam 12, kung 13.',
    '- An **ace** counts 14 in the hand and 1 or 14 on the table.',
    '- **Little casino** (spader 2) counts 15 in the hand, 2 on the table.',
    '- **Big casino** (ruter 10) counts 16 in the hand, 10 on the table.',
    '## Scoring – Swedish Kasino',
    '- Most cards: 1 point (no points on a tie).',
    '- Most spades: 2 points (no points on a tie).',
    '- Each ace: 1 point. Big casino (10♦): 2 points. Little casino (2♠): 1 point.',
    '- Each sweep: 1 point.',
    '## Classic Casino',
    'Aces always count 1; picture cards cannot be used in sums or builds and only capture one card of the same rank. Most cards gives 3 points, most spades 1 point, aces 1 each, big casino 2, little casino 1 and sweeps 1.',
    '## Tips',
    '- Don\'t leave a single low card on the table – it invites a sweep.',
    '- Save your aces and casinos for capturing; trail with cards nobody wants.',
  ],
  variants: {
    swedish: { name: 'Swedish Kasino', desc: 'All cards numeric; ace 14, 2♠ 15 and 10♦ 16 in the hand. Most spades 2 points.' },
    classic: { name: 'Classic Casino', desc: 'English/American rules: aces 1, picture cards only pair, most cards 3 points.' },
  },
  options: {
    target: { name: 'Play to', values: { 11: '11 points', 21: '21 points' } },
    lastSweep: { name: 'Sweep on the last play counts', values: { true: 'Yes', false: 'No' } },
  },
  capture: 'Take {cards}',
  captureSweep: 'Sweep! Take {cards}',
  build: 'Build {n} with {cards}',
  trail: 'Trail (put on the table)',
  buildLabel: 'Build {n} ({player})',
  deck: 'Deck',
  wonLabel: '{n} cards, {s} sweeps',
  seatLabel: '{n} cards · {s} sweeps',
  sweepsN: '{n} sweeps',
  infoRound: 'Round {n}',
  infoTarget: 'Play to {n}',
  infoSwedish: 'Ace 14, 2♠ 15, 10♦ 16 in the hand',
  infoClassic: 'Ace 1, picture cards only pair',
  infoDeals: 'Deals left: {n}',
  infoTeams: 'Partners sit opposite each other',
  pPlay: 'Play a card: capture, build or trail',
  pPlayBuild: 'You have a build on the table – capture it or build further',
  pWait: 'Waiting for {player}',
  pRoundOver: 'Round over – counting',
  pOver: '{player} wins the game!',
  colRound: 'Round',
  colSeat: '{player}',
  colTeam: '{player} + {p2}',
  rowCards: 'Most cards',
  rowSpades: 'Most spades',
  rowAces: 'Aces',
  rowBig: 'Big casino',
  rowLittle: 'Little casino',
  rowSweeps: 'Sweeps',
  total: 'Total',
  logCapture: '{player} takes {cards} with {card}',
  logSweep: 'Sweep for {player}!',
  logBuild: '{player} builds {n}',
  logTrail: '{player} trails {card}',
  logRest: '{player} gets the last cards',
  logDeal: 'New cards are dealt',
  logMatch: '{player} wins with {n} points',
};

const sv = {
  name: 'Kasino',
  short: 'Ta in kort genom att para, summera och bygga – svenskt kasino',
  rules: [
    '## Mål',
    'Ta in kort från bordet, särskilt ess, stora och lilla kasino och spader. Poängen räknas efter varje omgång; den spelare eller det par som först når **21** (eller 11) vinner.',
    '## Giv',
    'Var och en får **4 kort** och 4 kort läggs med framsidan upp på bordet. När alla spelat sina fyra kort ges fyra nya kort till varje spelare (inga till bordet) tills leken är slut. Med fyra spelare sitter partner mittemot varandra.',
    '## Din tur – spela ett kort',
    '- **Ta in**: ta bordskort med samma värde som ditt kort, eller grupper av kort som **tillsammans blir** dess värde. Du får ta flera grupper på en gång, t.ex. spela en nia och ta 9, 5+4 och 6+3 samtidigt.',
    '- **Bygga**: lägg ditt kort på ett eller flera bordskort så att de bildar ett bygge med ett värde du har ett annat kort för – t.ex. lägg en trea på en femma när du har en åtta. På en senare tur tar du in bygget med det kortet. Andra får ta ditt bygge om de har rätt kort. Så länge du har ett bygge på bordet får du inte bara lägga ut.',
    '- **Lägga ut**: kan eller vill du inte ta in eller bygga lägger du kortet med framsidan upp på bordet.',
    '- **Tabbe**: om du tar in så att bordet blir tomt får du en tabbe värd 1 poäng. Omgångens sista utspel räknas inte som tabbe.',
    'När de sista korten är spelade får den som tog in sist de kort som ligger kvar på bordet.',
    '## Kortens värde – svenskt kasino',
    '- Korten 2–10 räknas efter valör, knekt 11, dam 12, kung 13.',
    '- **Ess** räknas 14 på handen och 1 eller 14 på bordet.',
    '- **Lilla kasino** (spader 2) räknas 15 på handen, 2 på bordet.',
    '- **Stora kasino** (ruter 10) räknas 16 på handen, 10 på bordet.',
    '## Poäng – svenskt kasino',
    '- Flest kort: 1 poäng (ingen poäng vid lika).',
    '- Flest spader: 2 poäng (ingen poäng vid lika).',
    '- Varje ess: 1 poäng. Stora kasino (ruter 10): 2 poäng. Lilla kasino (spader 2): 1 poäng.',
    '- Varje tabbe: 1 poäng.',
    '## Klassiskt kasino',
    'Ess räknas alltid 1; klädda kort kan inte summeras eller byggas och tar bara ett kort av samma valör. Flest kort ger 3 poäng, flest spader 1 poäng, ess 1 vardera, stora kasino 2, lilla kasino 1 och tabbar 1.',
    '## Tips',
    '- Lämna inte ett ensamt lågt kort på bordet – det bjuder på tabbe.',
    '- Spara ess och kasinon till att ta in med; lägg ut kort som ingen vill ha.',
  ],
  variants: {
    swedish: { name: 'Svenskt kasino', desc: 'Alla kort har värde; ess 14, spader 2 15 och ruter 10 16 på handen. Flest spader 2 poäng.' },
    classic: { name: 'Klassiskt kasino', desc: 'Engelska/amerikanska regler: ess 1, klädda kort bara par, flest kort 3 poäng.' },
  },
  options: {
    target: { name: 'Spela till', values: { 11: '11 poäng', 21: '21 poäng' } },
    lastSweep: { name: 'Tabbe på sista utspelet räknas', values: { true: 'Ja', false: 'Nej' } },
  },
  capture: 'Ta in {cards}',
  captureSweep: 'Tabbe! Ta in {cards}',
  build: 'Bygg {n} med {cards}',
  trail: 'Lägg ut på bordet',
  buildLabel: 'Bygge {n} ({player})',
  deck: 'Lek',
  wonLabel: '{n} kort, {s} tabbar',
  seatLabel: '{n} kort · {s} tabbar',
  sweepsN: '{n} tabbar',
  infoRound: 'Omgång {n}',
  infoTarget: 'Spela till {n}',
  infoSwedish: 'Ess 14, spader 2 15, ruter 10 16 på handen',
  infoClassic: 'Ess 1, klädda kort tar bara par',
  infoDeals: 'Givar kvar: {n}',
  infoTeams: 'Partner sitter mittemot varandra',
  pPlay: 'Spela ett kort: ta in, bygg eller lägg ut',
  pPlayBuild: 'Du har ett bygge på bordet – ta in det eller bygg vidare',
  pWait: 'Väntar på {player}',
  pRoundOver: 'Omgången är slut – poängräkning',
  pOver: '{player} vinner spelet!',
  colRound: 'Omgång',
  colSeat: '{player}',
  colTeam: '{player} + {p2}',
  rowCards: 'Flest kort',
  rowSpades: 'Flest spader',
  rowAces: 'Ess',
  rowBig: 'Stora kasino',
  rowLittle: 'Lilla kasino',
  rowSweeps: 'Tabbar',
  total: 'Summa',
  logCapture: '{player} tar in {cards} med {card}',
  logSweep: 'Tabbe för {player}!',
  logBuild: '{player} bygger {n}',
  logTrail: '{player} lägger ut {card}',
  logRest: '{player} får de sista korten',
  logDeal: 'Nya kort delas ut',
  logMatch: '{player} vinner med {n} poäng',
};

export default {
  id: 'kasino',
  family: 'fishing',
  players: { min: 2, max: 4, def: 2 },
  teams: false,
  variants: VARIANTS,
  options: [
    { id: 'target', type: 'select', values: [11, 21], def: 21 },
    { id: 'lastSweep', type: 'bool', def: false },
  ],
  text: { en, sv },
  setup, turn, actions, apply, view, ai, status, nextRound,
};
