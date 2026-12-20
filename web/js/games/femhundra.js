// Fem hundra (500 Rum) – 2–6 players. The discard pile is spread so every
// card is visible; you may take any card from it together with all cards
// above it, but must then meld (or lay off) the deepest card taken at once.
// Melded and laid-off cards score for the player who put them down, cards
// left in hand count against you when someone goes out. First to 500.
//
// variants: classic, partnership (4 players, 0+2 vs 1+3, scores combined),
//           short (play to 250).

import { newDeck, shuffle, clone, sortHand, removeCards, nextSeat, rand, randInt, blunder } from '../core/cards.js';
import { meldKind, sortMeld, runOrder, canLayoff, bestArrangement, layoffSubsets, candidateMelds, holds, potential } from './lib/rummy.js';

const ACE = 'both';

const VARIANTS = [
  { id: 'classic', opts: { target: 500, partnership: false } },
  { id: 'partnership', opts: { target: 500, partnership: true } },
  { id: 'short', opts: { target: 250, partnership: false } },
];

function optsOf(variant, opts, players) {
  const v = VARIANTS.find((x) => x.id === variant) || VARIANTS[0];
  const o = { ...v.opts, ...(opts || {}) };
  o.target = Number(o.target) || 500;
  o.lowAce = o.lowAce === undefined ? 1 : Number(o.lowAce);
  if (![1, 5, 15].includes(o.lowAce)) o.lowAce = 1;
  if (o.pips !== 'face') o.pips = 'five';
  o.partnership = !!o.partnership && o.partnership !== 'false' && players === 4;
  return o;
}

/** Value of a card in hand (penalty) or in a set / high run. */
function baseValue(o, c) {
  const r = c[0];
  if (r === 'A') return 15;
  if (r === 'T' || r === 'J' || r === 'Q' || r === 'K') return 10;
  return o.pips === 'face' ? Number(r) : 5;
}
/** Point values of the cards of a meld (aces low in A-2-3… runs). */
function meldValues(o, cards) {
  const run = meldKind(cards, ACE) === 'run' ? runOrder(cards, ACE) : null;
  const lowAce = run && run[0][0] === 'A';
  return cards.map((c) => (c[0] === 'A' && lowAce ? o.lowAce : baseValue(o, c)));
}
const meldPoints = (o, cards) => meldValues(o, cards).reduce((a, b) => a + b, 0);
/** Points a set of cards scores when added to `meld`. */
function layPoints(o, meld, add) {
  const all = [...meld, ...add];
  const vals = meldValues(o, all);
  return vals.slice(meld.length).reduce((a, b) => a + b, 0);
}

function deal(s) {
  const deck = shuffle(newDeck(), s);
  const n = s.players === 2 ? 13 : 7;
  s.hands = [];
  for (let i = 0; i < s.players; i++) s.hands.push([]);
  for (let k = 0; k < n; k++) for (let i = 0; i < s.players; i++) s.hands[nextSeat(s.dealer, s.players, i + 1)].push(deck.pop());
  s.discard = [deck.pop()];
  s.stock = deck;
  s.melds = [];
  s.points = new Array(s.players).fill(0);
  s.cur = nextSeat(s.dealer, s.players);
  s.phase = 'draw';
  s.mustUse = null;
  s.took = [];
  s.result = null;
  s.turns = 0;
}

function setup({ players = 2, variant = 'classic', opts = {}, seed = 1, dealer = 0 } = {}) {
  if (players < 2 || players > 6) throw new Error('femhundra: 2–6 players');
  const s = {
    game: 'femhundra', players, rng: seed | 0, variant, opts: optsOf(variant, opts, players),
    dealer: dealer % players, round: 1, scores: new Array(players).fill(0), history: [],
  };
  deal(s);
  return s;
}

const turn = (s) => (s.phase === 'draw' || s.phase === 'play' ? s.cur : null);

/** Can `card` be used at once (in a new meld with `hand`, or as a lay-off)? */
function usable(s, hand, card) {
  if (s.melds.some((m) => canLayoff(m.cards, card, ACE))) return true;
  return candidateMelds(hand, ACE).some((m) => m.includes(card));
}

function takeOptions(s, seat) {
  const hand = s.hands[seat];
  const out = [];
  const top = s.discard.length - 1;
  for (let i = 0; i <= top; i++) {
    const taken = s.discard.slice(i);
    const free = i === top && s.stock.length > 0;
    if (free || usable(s, [...hand, ...taken], s.discard[i])) out.push(i);
  }
  return out;
}

function actions(s, seat) {
  if (turn(s) !== seat) return [];
  const hand = s.hands[seat];
  const out = [];
  if (s.phase === 'draw') {
    if (s.stock.length) out.push({ type: 'draw', zone: 'stock', key: 'act.draw' });
    for (const i of takeOptions(s, seat)) out.push({ type: 'take', value: i, zone: 'discard', key: 'g.takeFrom', params: { card: s.discard[i], n: s.discard.length - i } });
    if (!s.stock.length) out.push({ type: 'end', key: 'g.endRound' });
    return out;
  }
  const must = s.mustUse;
  if (!must) {
    for (const c of hand) if (!(s.took.length === 1 && c === s.took[0] && hand.length > 1)) out.push({ type: 'discard', card: c, key: 'act.discard' });
  }
  if (hand.length >= 3) {
    out.push({ type: 'meld', pick: { min: 3, max: hand.length }, key: 'act.meld' });
    const seen = new Set();
    const cands = candidateMelds(hand, ACE).filter((m) => !must || m.includes(must)).sort((a, b) => meldPoints(s.opts, b) - meldPoints(s.opts, a));
    for (const m of cands) {
      const key = [...m].sort().join();
      if (seen.has(key)) continue;
      seen.add(key);
      const cards = sortMeld(m, ACE);
      out.push({ type: 'meld', cards, key: 'g.meldThis', params: { cards, n: meldPoints(s.opts, cards) } });
      if (seen.size >= 5) break;
    }
  }
  s.melds.forEach((m, i) => {
    for (const c of hand) {
      if (must && c !== must) continue;
      if (canLayoff(m.cards, c, ACE)) out.push({ type: 'layoff', card: c, value: i, key: 'g.layoffOn', params: { card: c, player: m.owner, n: layPoints(s.opts, m.cards, [c]) } });
    }
  });
  return out;
}

function check(s, seat, act) {
  if (turn(s) !== seat || s.phase !== 'play' || act.type !== 'meld') return false;
  const c = act.cards;
  if (!Array.isArray(c) || new Set(c).size !== c.length) return false;
  if (!holds(s.hands[seat], c) || !meldKind(c, ACE)) return false;
  if (s.mustUse && !c.includes(s.mustUse)) return false;
  return true;
}

const msg = (key, params) => ({ type: 'msg', key, params });
const teamOf = (s, i) => (s.opts.partnership ? i % 2 : i);

function teamTotals(s) {
  if (!s.opts.partnership) return [...s.scores];
  return s.scores.map((_, i) => s.scores[i % 2] + s.scores[(i % 2) + 2]);
}

function endRound(s, ev, why, seat) {
  const n = s.players;
  const delta = [];
  for (let i = 0; i < n; i++) {
    const pen = s.hands[i].reduce((a, c) => a + baseValue(s.opts, c), 0);
    delta.push(s.points[i] - pen);
  }
  for (let i = 0; i < n; i++) {
    s.scores[i] += delta[i];
    if (delta[i]) ev.push({ type: 'score', seat: i, delta: delta[i] });
  }
  s.history.push(delta);
  s.result = { why, seat: seat ?? null, delta };
  if (why === 'out') ev.push(msg('g.logOut', { player: seat }), { type: 'out', seat }, { type: 'mood', seat, mood: 'happy' });
  else ev.push(msg('g.logEnd', {}));
  for (let i = 0; i < n; i++) if (delta[i] < -40) ev.push({ type: 'mood', seat: i, mood: 'sad' });
  ev.push({ type: 'round', scores: teamTotals(s) });
  const tot = teamTotals(s);
  const max = Math.max(...tot);
  const leaders = tot.map((_, i) => i).filter((i) => tot[i] === max);
  const leaderTeams = new Set(leaders.map((i) => teamOf(s, i)));
  if (max >= s.opts.target && leaderTeams.size === 1) {
    s.phase = 'over';
    ev.push({ type: 'win', seats: leaders }, msg('g.logMatch', { player: leaders[0], n: max }));
    for (const w of leaders) ev.push({ type: 'mood', seat: w, mood: 'happy' });
  } else s.phase = 'roundOver';
}

function addMeld(s, seat, cards, ev) {
  const sorted = sortMeld(cards, ACE);
  const pts = meldPoints(s.opts, sorted);
  s.melds.push({ owner: seat, cards: sorted, by: sorted.map(() => seat) });
  s.points[seat] += pts;
  ev.push({ type: 'meld', seat, cards: [...cards] }, msg('g.logMeld', { player: seat, cards, n: pts }));
}

function apply(state, seat, act) {
  if (turn(state) !== seat) throw new Error('femhundra: not your turn');
  const s = clone(state);
  const ev = [];
  const hand = s.hands[seat];
  if (s.phase === 'draw') {
    if (act.type === 'draw') {
      if (!s.stock.length) throw new Error('femhundra: stock empty');
      hand.push(s.stock.pop());
      s.took = [];
      s.mustUse = null;
      ev.push({ type: 'draw', seat, from: 'stock' });
    } else if (act.type === 'take') {
      const i = act.value;
      if (!takeOptions(s, seat).includes(i)) throw new Error('femhundra: cannot take from there');
      const taken = s.discard.splice(i);
      hand.push(...taken);
      s.took = taken;
      const free = taken.length === 1 && s.stock.length > 0;
      s.mustUse = free ? null : taken[0];
      ev.push({ type: 'take', seat, cards: [...taken], from: 'discard' }, msg('g.logTake', { player: seat, cards: taken }));
    } else if (act.type === 'end') {
      if (s.stock.length) throw new Error('femhundra: stock not empty');
      endRound(s, ev, 'end');
      return { state: s, events: ev };
    } else throw new Error('femhundra: draw first');
    s.phase = 'play';
    return { state: s, events: ev };
  }
  if (act.type === 'meld') {
    if (!check(s, seat, act)) throw new Error('femhundra: invalid meld');
    removeCards(hand, act.cards);
    addMeld(s, seat, act.cards, ev);
    if (s.mustUse && act.cards.includes(s.mustUse)) s.mustUse = null;
  } else if (act.type === 'layoff') {
    const m = s.melds[act.value];
    if (!m || !hand.includes(act.card) || !canLayoff(m.cards, act.card, ACE)) throw new Error('femhundra: invalid layoff');
    if (s.mustUse && act.card !== s.mustUse) throw new Error('femhundra: must use the deepest taken card first');
    const pts = layPoints(s.opts, m.cards, [act.card]);
    removeCards(hand, [act.card]);
    const by = {};
    m.cards.forEach((c, k) => { by[c] = m.by[k]; });
    by[act.card] = seat;
    m.cards = sortMeld([...m.cards, act.card], ACE);
    m.by = m.cards.map((c) => by[c]);
    s.points[seat] += pts;
    if (s.mustUse === act.card) s.mustUse = null;
    ev.push({ type: 'meld', seat, cards: [act.card] }, msg('g.logLayoff', { player: seat, card: act.card, n: pts }));
  } else if (act.type === 'discard') {
    if (s.mustUse) throw new Error('femhundra: must use the deepest taken card first');
    if (!actions(state, seat).some((a) => a.type === 'discard' && a.card === act.card)) throw new Error('femhundra: illegal discard');
    removeCards(hand, [act.card]);
    s.discard.push(act.card);
    ev.push({ type: 'discard', seat, card: act.card });
    if (!hand.length) { endRound(s, ev, 'out', seat); return { state: s, events: ev }; }
    s.turns++;
    if (s.turns >= 50 * s.players) { endRound(s, ev, 'end'); return { state: s, events: ev }; }
    s.took = [];
    s.cur = nextSeat(seat, s.players);
    s.phase = 'draw';
    return { state: s, events: ev };
  } else throw new Error('femhundra: unknown action ' + act.type);
  if (!hand.length) endRound(s, ev, 'out', seat);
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
  const scores = teamTotals(s);
  const ranking = scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a] || a - b);
  const max = Math.max(...scores);
  return { over, roundOver: s.phase === 'roundOver' || over, winners: over ? ranking.filter((i) => scores[i] === max) : [], scores, ranking };
}

function view(s, seat) {
  const done = s.phase === 'roundOver' || s.phase === 'over';
  const n = s.players;
  const zones = [];
  for (let i = 0; i < n; i++) {
    const show = i === seat || done;
    zones.push({ id: 'hand' + i, kind: 'hand', seat: i, cards: show ? sortHand(s.hands[i]) : s.hands[i].map(() => null) });
  }
  zones.push({ id: 'stock', kind: 'pile', count: s.stock.length, top: null, label: { key: 'g.stock' } });
  zones.push({ id: 'discard', kind: 'groups', at: 'center', groups: [{ cards: [...s.discard], fan: 'row', label: { key: 'g.discardPile' } }] });
  for (let i = 0; i < n; i++) {
    const groups = s.melds.filter((m) => m.owner === i).map((m) => ({ cards: [...m.cards], fan: 'row', label: { key: 'g.pointsN', params: { n: meldPoints(s.opts, m.cards) } } }));
    zones.push({ id: 'melds' + i, kind: 'groups', seat: i, groups });
  }
  const tot = teamTotals(s);
  const seats = [];
  for (let i = 0; i < n; i++) {
    const label = done && s.result ? { key: 'g.roundDelta', params: { n: s.result.delta[i] } } : { key: 'g.roundPts', params: { n: s.points[i], c: s.hands[i].length } };
    const seatV = { score: tot[i], label, active: !done && s.cur === i, dealer: s.dealer === i };
    if (s.opts.partnership) seatV.team = i % 2;
    seats.push(seatV);
  }
  const info = [
    { key: 'g.infoRound', params: { n: s.round } },
    { key: 'g.infoTarget', params: { n: s.opts.target } },
    { key: 'g.infoValues', params: { a: s.opts.lowAce, p: s.opts.pips === 'face' ? 'face' : 5 } },
  ];
  if (s.opts.partnership) info.push({ key: 'g.infoTeams' });
  if (s.mustUse && s.cur === seat) info.push({ key: 'g.infoMustUse', params: { card: s.mustUse } });
  let prompt;
  if (s.phase === 'over') prompt = { key: 'g.pOver', params: { player: status(s).winners[0] } };
  else if (s.phase === 'roundOver') prompt = { key: 'g.pRoundOver' };
  else if (s.cur !== seat) prompt = { key: 'g.pWait', params: { player: s.cur } };
  else if (s.phase === 'draw') prompt = { key: s.stock.length ? 'g.pDraw' : 'g.pDrawEmpty' };
  else if (s.mustUse) prompt = { key: 'g.pMustUse', params: { card: s.mustUse } };
  else prompt = { key: 'g.pPlay' };
  const cols = [{ key: 'g.colRound' }];
  for (let i = 0; i < n; i++) cols.push({ key: 'g.colSeat', params: { player: i } });
  const rows = s.history.map((r, k) => [k + 1, ...r]);
  rows.push([{ key: 'g.total' }, ...tot]);
  return { seats, zones, info, prompt, table: { cols, rows } };
}

// ---------------------------------------------------------------- AI

function arrangement(s, hand) {
  const o = s.opts;
  const extra = [];
  s.melds.forEach((m, i) => {
    for (const sub of layoffSubsets(hand, m.cards, ACE, 12)) extra.push({ cards: sub, target: i, gain: layPoints(o, m.cards, sub) });
  });
  return bestArrangement(hand, { aceMode: ACE, cost: (c) => baseValue(o, c), gain: (cs) => meldPoints(o, cs), extra });
}

function handScore(s, hand, skill, risk) {
  const ar = arrangement(s, hand);
  const pot = skill >= 2 ? potential(ar.deadwood, ACE) * 3 : 0;
  // deadwood only hurts if someone goes out: weight by risk
  const dead = ar.deadwood.reduce((a, c) => a + baseValue(s.opts, c), 0);
  return ar.score + dead * (1 - risk) + pot;
}

function ai(state, seat, skill = 2) {
  const s = state;
  const acts = actions(s, seat);
  if (!acts.length) return null;
  const hand = s.hands[seat];
  const minOpp = Math.min(...s.hands.filter((_, i) => i !== seat).map((h) => h.length));
  const risk = Math.min(1, 0.25 + s.turns / (s.players * 14) + (minOpp <= 3 ? 0.4 : 0) + (s.stock.length < 8 ? 0.3 : 0));
  if (s.phase === 'draw') {
    if (!s.stock.length) {
      // only "must-use" takes are possible; take if it is worth it
      let best = null, bestV = handScore(s, hand, skill, 1) + 2;
      for (const a of acts.filter((x) => x.type === 'take')) {
        const v = handScore(s, [...hand, ...s.discard.slice(a.value)], skill, 1);
        if (v > bestV) { bestV = v; best = a; }
      }
      return best || acts.find((a) => a.type === 'end');
    }
    if (blunder(s, skill)) return acts[randInt(s, acts.length)];
    const base = handScore(s, hand, skill, risk);
    let best = acts[0], bestV = base + 2;
    // weaker players only look at the top few cards of the pile
    const depth = skill <= 1 ? 1 : skill === 2 ? 3 : 99;
    const takes = acts.filter((x) => x.type === 'take' && s.discard.length - x.value <= depth);
    // evaluate the deepest options last but at most 14 of them
    for (const a of takes.slice(-14)) {
      const taken = s.discard.slice(a.value);
      const v = handScore(s, [...hand, ...taken], skill, risk);
      if (v > bestV) { bestV = v; best = a; }
    }
    return best;
  }
  // play phase
  if (s.mustUse) {
    const m = s.mustUse;
    const ar = arrangement(s, hand);
    const meld = ar.melds.find((x) => x.includes(m));
    if (meld) return { type: 'meld', cards: meld };
    const lay = ar.lays.find((l) => l.cards.includes(m) && canLayoff(s.melds[l.target].cards, m, ACE));
    if (lay) return { type: 'layoff', card: m, value: lay.target };
    const opts = acts.filter((a) => (a.type === 'meld' && a.cards) || a.type === 'layoff');
    return opts[0];
  }
  if (blunder(s, skill)) {
    const pool = acts.filter((a) => !a.pick);
    return pool[randInt(s, pool.length)];
  }
  const ar = arrangement(s, hand);
  const keepOne = (cards) => hand.length - cards.length !== 1 || !(s.took.length === 1 && hand.find((c) => !cards.includes(c)) === s.took[0]);
  for (const m of ar.melds) if (keepOne(m)) return { type: 'meld', cards: m };
  for (const l of ar.lays) {
    const c = l.cards.find((x) => canLayoff(s.melds[l.target].cards, x, ACE));
    if (c && keepOne([c])) return { type: 'layoff', card: c, value: l.target };
  }
  let best = null, bestV = -Infinity;
  const nx = nextSeat(seat, s.players);
  // with a big hand only the unmatched cards are worth considering
  const pool = hand.length > 12 && ar.deadwood.length ? new Set(ar.deadwood) : null;
  for (const a of acts) {
    if (a.type !== 'discard' || (pool && !pool.has(a.card))) continue;
    const rest = hand.filter((x) => x !== a.card);
    let v = handScore(s, rest, skill, risk) + baseValue(s.opts, a.card) * 0.3;
    if (skill >= 3 && s.melds.some((m) => canLayoff(m.cards, a.card, ACE))) v -= 4;
    if (skill >= 5 && candidateMelds([...s.hands[nx], a.card], ACE).some((m) => m.includes(a.card))) v -= 10;
    if (v > bestV) { bestV = v; best = a; }
  }
  if (best) return { type: 'discard', card: best.card };
  return acts.find((a) => !a.pick) || acts[0];
}

// ---------------------------------------------------------------- text

const en = {
  name: 'Five Hundred Rum',
  short: 'Rummy where every melded card scores – first to 500',
  rules: [
    '## Goal',
    'Score points by melding **sets** (3–4 of a rank) and **runs** (3+ in sequence in one suit) and by laying off cards on any meld. Cards left in your hand when someone goes out count against you. The first player (or partnership) to reach **500** wins.',
    '## Deal',
    'Each player gets 7 cards (13 with two players). One card is turned up to start the discard pile.',
    '## The spread discard pile',
    'The discard pile is spread out so every card is visible. On your turn you either draw the top card of the stock, or take **any** card from the discard pile together with **all cards above it**. If you take more than just the top card, you must **immediately meld or lay off the deepest card** you took. The top card alone can be taken freely.',
    '## Your turn',
    '- Draw from the stock or take from the discard pile.',
    '- Meld new sets and runs and lay off cards on any meld on the table – yours or anyone else\'s. Laid-off cards score for **you**.',
    '- Discard one card to end your turn.',
    'You go out when your last card is melded, laid off or discarded. If the stock runs out, the next player must take from the discard pile and use the deepest card at once – or the round ends. A round also ends after 50 turns per player.',
    '## Card values',
    '- Ace: 15 – but only 1 (option: 5 or 15) in a low run A-2-3.',
    '- King, queen, jack and ten: 10.',
    '- 2–9: 5 each (option: face value).',
    '## Scoring',
    'At the end of a round every player scores the value of the cards they melded and laid off, minus the value of the cards still in hand. Scores can go negative. When someone reaches the target the highest total wins.',
    '## Variants',
    '- **Partnership**: four players, partners sitting opposite (1st+3rd vs 2nd+4th) add their scores together.',
    '- **Short game**: play to 250 instead of 500.',
    '## Tips',
    '- A deep take can give you many points – but too many unused cards hurt if someone goes out.',
    '- Aces are worth 15: meld them high (Q-K-A) or in sets.',
  ],
  variants: {
    classic: { name: 'Fem hundra', desc: 'Every player for themselves, first to 500.' },
    partnership: { name: 'Partnership', desc: 'Four players in two partnerships; partners add their scores (with other player counts it plays like the classic game).' },
    short: { name: 'Short game', desc: 'Play to 250 points.' },
  },
  options: {
    target: { name: 'Play to', values: { 250: '250 points', 500: '500 points', 1000: '1000 points' } },
    lowAce: { name: 'Ace in A-2-3', values: { 1: '1 point', 5: '5 points', 15: '15 points' } },
    pips: { name: 'Cards 2–9', values: { five: '5 points each', face: 'Face value' } },
  },
  takeFrom: 'Take {card} and the cards above it ({n})',
  meldThis: 'Meld {cards} ({n} p)',
  layoffOn: 'Lay off {card} on {player}\'s meld ({n} p)',
  endRound: 'End the round',
  stock: 'Stock',
  discardPile: 'Discard pile',
  pointsN: '{n} p',
  roundPts: '{n} p melded',
  roundDelta: 'Round: {n}',
  infoRound: 'Round {n}',
  infoTarget: 'Play to {n}',
  infoValues: 'Ace 15 (in A-2-3: {a}), pictures and tens 10, 2–9: {p}',
  infoTeams: 'Partners: 1st + 3rd against 2nd + 4th',
  infoMustUse: 'You must use {card} now',
  pDraw: 'Draw from the stock or take cards from the discard pile',
  pDrawEmpty: 'The stock is empty – take from the discard pile or end the round',
  pMustUse: 'Meld or lay off {card} now',
  pPlay: 'Meld, lay off – then discard a card',
  pWait: 'Waiting for {player}',
  pRoundOver: 'Round over',
  pOver: '{player} wins the game!',
  colRound: 'Round',
  colSeat: '{player}',
  total: 'Total',
  logTake: '{player} takes {cards}',
  logMeld: '{player} melds {cards} for {n}',
  logLayoff: '{player} lays off {card} for {n}',
  logOut: '{player} goes out!',
  logEnd: 'The stock is empty – the round ends',
  logMatch: '{player} wins with {n} points',
};

const sv = {
  name: 'Fem hundra',
  short: 'Rummy där varje utlagt kort ger poäng – först till 500',
  rules: [
    '## Mål',
    'Samla poäng genom att lägga ut **tretal** (3–4 av samma valör) och **stegar** (minst 3 i följd i samma färg) och genom att lägga till kort på vilken kombination som helst. Kort som finns kvar på handen när någon går ut räknas minus. Den spelare (eller det par) som först når **500** vinner.',
    '## Giv',
    'Var och en får 7 kort (13 vid två spelare). Ett kort vänds upp och blir början på skräphögen.',
    '## Den utbredda skräphögen',
    'Skräphögen ligger utbredd så att alla kort syns. På din tur drar du antingen översta kortet i talongen, eller tar **vilket kort som helst** i skräphögen tillsammans med **alla kort ovanför**. Tar du mer än bara översta kortet måste du **genast lägga ut eller lägga till det understa kortet** du tog. Översta kortet ensamt får tas fritt.',
    '## Din tur',
    '- Dra från talongen eller ta från skräphögen.',
    '- Lägg ut nya tretal och stegar och lägg till kort på vilken kombination som helst på bordet – din egen eller någon annans. Tillagda kort ger poäng åt **dig**.',
    '- Kasta ett kort för att avsluta turen.',
    'Du går ut när ditt sista kort läggs ut, läggs till eller kastas. Tar talongen slut måste nästa spelare ta från skräphögen och använda det understa kortet direkt – annars är given slut. Given tar också slut efter 50 turer per spelare.',
    '## Kortens värde',
    '- Ess: 15 – men bara 1 (tillval: 5 eller 15) i en låg stege E-2-3.',
    '- Kung, dam, knekt och tia: 10.',
    '- 2–9: 5 vardera (tillval: valörens värde).',
    '## Poäng',
    'När given är slut får varje spelare värdet av de kort hen lagt ut och lagt till, minus värdet av korten kvar på handen. Poängen kan bli negativ. När någon når målet vinner den med högst summa.',
    '## Varianter',
    '- **Par**: fyra spelare, partner sitter mittemot (1:a+3:e mot 2:a+4:e) och lägger ihop sina poäng.',
    '- **Kort parti**: spela till 250 i stället för 500.',
    '## Tips',
    '- En djup plockning kan ge många poäng – men för många oanvända kort svider om någon går ut.',
    '- Ess är värda 15: lägg dem högt (D-K-E) eller i tretal.',
  ],
  variants: {
    classic: { name: 'Fem hundra', desc: 'Var och en för sig, först till 500.' },
    partnership: { name: 'Par', desc: 'Fyra spelare i två par; partner lägger ihop poängen (med annat antal spelare spelas vanlig fem hundra).' },
    short: { name: 'Kort parti', desc: 'Spela till 250 poäng.' },
  },
  options: {
    target: { name: 'Spela till', values: { 250: '250 poäng', 500: '500 poäng', 1000: '1000 poäng' } },
    lowAce: { name: 'Ess i E-2-3', values: { 1: '1 poäng', 5: '5 poäng', 15: '15 poäng' } },
    pips: { name: 'Kort 2–9', values: { five: '5 poäng styck', face: 'Valörens värde' } },
  },
  takeFrom: 'Ta {card} och korten ovanför ({n})',
  meldThis: 'Lägg ut {cards} ({n} p)',
  layoffOn: 'Lägg till {card} på {player}s kombination ({n} p)',
  endRound: 'Avsluta given',
  stock: 'Talong',
  discardPile: 'Skräphög',
  pointsN: '{n} p',
  roundPts: '{n} p utlagt',
  roundDelta: 'Given: {n}',
  infoRound: 'Giv {n}',
  infoTarget: 'Spela till {n}',
  infoValues: 'Ess 15 (i E-2-3: {a}), klädda kort och tior 10, 2–9: {p}',
  infoTeams: 'Par: 1:a + 3:e mot 2:a + 4:e',
  infoMustUse: 'Du måste använda {card} nu',
  pDraw: 'Dra från talongen eller ta kort ur skräphögen',
  pDrawEmpty: 'Talongen är slut – ta ur skräphögen eller avsluta given',
  pMustUse: 'Lägg ut eller lägg till {card} nu',
  pPlay: 'Lägg ut, lägg till – och kasta sedan ett kort',
  pWait: 'Väntar på {player}',
  pRoundOver: 'Given är slut',
  pOver: '{player} vinner spelet!',
  colRound: 'Giv',
  colSeat: '{player}',
  total: 'Summa',
  logTake: '{player} tar {cards}',
  logMeld: '{player} lägger ut {cards} för {n}',
  logLayoff: '{player} lägger till {card} för {n}',
  logOut: '{player} går ut!',
  logEnd: 'Talongen är slut – given är över',
  logMatch: '{player} vinner med {n} poäng',
};

export default {
  id: 'femhundra',
  family: 'rummy',
  players: { min: 2, max: 6, def: 3 },
  teams: false,
  variants: VARIANTS,
  options: [
    { id: 'target', type: 'select', values: [250, 500, 1000], def: 500 },
    { id: 'lowAce', type: 'select', values: [1, 5, 15], def: 1 },
    { id: 'pips', type: 'select', values: ['five', 'face'], def: 'five' },
  ],
  text: { en, sv },
  setup, turn, actions, check, apply, view, ai, status, nextRound,
  // exported for tests
  _meldPoints: meldPoints,
};
