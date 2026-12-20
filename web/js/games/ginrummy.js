// Gin Rummy – two players, ten cards each. Form sets and runs (ace low),
// knock with 10 or fewer points of deadwood or go gin with none. The
// defender may lay off on the knocker's melds; an equal or lower defender
// count is an undercut. Game to 100 with box (line) and game bonuses.
//
// variants: standard (knock ≤ 10), oklahoma (the first upcard sets the knock
// limit, ace = gin only, a spade upcard doubles the hand), straight (gin only).

import { newDeck, shuffle, clone, sortHand, removeCards, rand, randInt, blunder } from '../core/cards.js';
import { canLayoff, sortMeld, bestArrangement, layoffSubsets, potential, deadwood, candidateMelds } from './lib/rummy.js';

const ACE = 'low';

const VARIANTS = [
  { id: 'standard', opts: { mode: 'standard' } },
  { id: 'oklahoma', opts: { mode: 'oklahoma' } },
  { id: 'straight', opts: { mode: 'straight' } },
];

function optsOf(variant, opts) {
  const v = VARIANTS.find((x) => x.id === variant) || VARIANTS[0];
  const o = { ...v.opts, ...(opts || {}) };
  o.target = Number(o.target) || 100;
  o.ginBonus = Number(o.ginBonus) || 25;
  o.undercutBonus = Number(o.undercutBonus) || 25;
  o.boxBonus = o.boxBonus === undefined ? 25 : Number(o.boxBonus);
  o.gameBonus = o.gameBonus === undefined ? 100 : Number(o.gameBonus);
  o.shutout = o.shutout !== false && o.shutout !== 'false';
  return o;
}

function deal(s) {
  const deck = shuffle(newDeck(), s);
  s.hands = [[], []];
  for (let k = 0; k < 10; k++) for (const i of [1 - s.dealer, s.dealer]) s.hands[i].push(deck.pop());
  s.discard = [deck.pop()];
  s.stock = deck;
  const up = s.discard[0];
  s.limit = s.opts.mode === 'straight' ? 0 : s.opts.mode === 'oklahoma' ? (up[0] === 'A' ? 0 : deadwood(up)) : 10;
  s.double = s.opts.mode === 'oklahoma' && up[1] === 'S';
  s.cur = 1 - s.dealer;
  s.phase = 'offer';
  s.offerStage = 0;
  s.stockOnly = false;
  s.took = null;
  s.knock = null;
  s.result = null;
  s.turns = 0;
  s.pickedUp = [[], []];
  s.discarded = [[], []];
}

function setup({ players = 2, variant = 'standard', opts = {}, seed = 1, dealer = 0 } = {}) {
  if (players !== 2) throw new Error('ginrummy: exactly 2 players');
  const s = {
    game: 'ginrummy', players: 2, rng: seed | 0, variant, opts: optsOf(variant, opts),
    dealer: dealer % 2, hand: 1, scores: [0, 0], boxes: [0, 0], history: [], final: null,
  };
  deal(s);
  return s;
}

const turn = (s) => (['offer', 'draw', 'discard', 'layoff'].includes(s.phase) ? s.cur : null);
const arrange = (hand, extra) => bestArrangement(hand, { aceMode: ACE, extra });

function knockActs(s, hand) {
  const out = [];
  for (const c of hand) {
    if (c === s.took) continue;
    const dw = arrange(hand.filter((x) => x !== c)).dw;
    if (dw <= s.limit) out.push({ type: 'knock', card: c, key: dw === 0 ? 'g.ginWith' : 'g.knockWith', params: { card: c, n: dw } });
  }
  return out;
}

function defLays(s, hand) {
  const extra = [];
  s.knock.melds.forEach((m, i) => { for (const sub of layoffSubsets(hand, m, ACE, 20)) extra.push({ cards: sub, target: i }); });
  return extra;
}

function actions(s, seat) {
  if (turn(s) !== seat) return [];
  const hand = s.hands[seat];
  const top = s.discard[s.discard.length - 1];
  if (s.phase === 'offer') return [
    { type: 'draw', zone: 'discard', key: 'g.takeUpcard', params: { card: top } },
    { type: 'pass', key: 'g.passUpcard' },
  ];
  if (s.phase === 'draw') {
    const out = [{ type: 'draw', zone: 'stock', key: 'act.draw' }];
    if (!s.stockOnly && top) out.push({ type: 'draw', zone: 'discard', key: 'g.takeDiscard', params: { card: top } });
    return out;
  }
  if (s.phase === 'discard') {
    const out = [];
    for (const c of hand) if (c !== s.took) out.push({ type: 'discard', card: c, key: 'act.discard' });
    return out.concat(knockActs(s, hand));
  }
  // layoff by the defender
  const out = [];
  s.knock.melds.forEach((m, i) => {
    for (const c of hand) if (canLayoff(m, c, ACE)) out.push({ type: 'layoff', card: c, value: i, key: 'g.layoffOn', params: { card: c, cards: m } });
  });
  if (out.length) out.push({ type: 'auto', key: 'g.autoLayoff' });
  out.push({ type: 'done', key: 'act.done' });
  return out;
}

const msg = (key, params) => ({ type: 'msg', key, params });

function score(s, ev) {
  const k = s.knock.seat, d = 1 - k;
  const K = s.knock.dw;
  const defAr = arrange(s.hands[d]);
  s.knock.defMelds = defAr.melds;
  s.knock.defDead = defAr.deadwood;
  const D = defAr.dw;
  const mult = s.double ? 2 : 1;
  let winner, pts, kind;
  if (s.knock.gin) { winner = k; pts = D + s.opts.ginBonus; kind = 'gin'; }
  else if (D <= K) { winner = d; pts = K - D + s.opts.undercutBonus; kind = 'undercut'; }
  else { winner = k; pts = D - K; kind = 'knock'; }
  pts *= mult;
  s.scores[winner] += pts;
  s.boxes[winner]++;
  const row = [0, 0];
  row[winner] = pts;
  s.history.push(row);
  s.result = { why: kind, winner, pts, K, D };
  ev.push({ type: 'score', seat: winner, delta: pts });
  if (kind === 'gin') ev.push(msg('g.logGin', { player: k, n: pts }), { type: 'mood', seat: k, mood: 'smug' }, { type: 'mood', seat: d, mood: 'sad' });
  else if (kind === 'undercut') ev.push(msg('g.logUndercut', { player: d, n: pts }), { type: 'mood', seat: k, mood: 'surprised' }, { type: 'mood', seat: d, mood: 'smug' });
  else ev.push(msg('g.logKnockWin', { player: k, n: pts }), { type: 'mood', seat: k, mood: 'happy' }, { type: 'mood', seat: d, mood: 'sad' });
  ev.push({ type: 'round', scores: [...s.scores] });
  if (s.scores[winner] >= s.opts.target) {
    const fin = [0, 1].map((i) => s.scores[i] + s.boxes[i] * s.opts.boxBonus);
    const shut = s.opts.shutout && s.boxes[1 - winner] === 0;
    fin[winner] += s.opts.gameBonus * (shut ? 2 : 1);
    s.final = fin;
    s.gameWinner = winner;
    s.phase = 'over';
    ev.push({ type: 'win', seats: [winner] }, msg(shut ? 'g.logShutout' : 'g.logGame', { player: winner, n: fin[winner] }), { type: 'mood', seat: winner, mood: 'happy' });
  } else s.phase = 'roundOver';
}

function apply(state, seat, act) {
  if (turn(state) !== seat) throw new Error('ginrummy: not your turn');
  const s = clone(state);
  const ev = [];
  const hand = s.hands[seat];
  const legal = actions(state, seat);
  if (s.phase === 'offer') {
    if (act.type === 'pass') {
      ev.push(msg('g.logPass', { player: seat }), { type: 'pass', seat });
      if (s.offerStage === 0) { s.offerStage = 1; s.cur = 1 - seat; }
      else { s.phase = 'draw'; s.stockOnly = true; s.cur = 1 - seat; }
      return { state: s, events: ev };
    }
    if (act.type !== 'draw') throw new Error('ginrummy: take or pass');
    const c = s.discard.pop();
    hand.push(c);
    s.took = c;
    s.pickedUp[seat].push(c);
    s.phase = 'discard';
    ev.push({ type: 'draw', seat, from: 'discard', card: c }, msg('g.logTake', { player: seat, card: c }));
    return { state: s, events: ev };
  }
  if (s.phase === 'draw') {
    if (act.type !== 'draw') throw new Error('ginrummy: draw first');
    if (act.zone === 'discard') {
      if (s.stockOnly || !s.discard.length) throw new Error('ginrummy: may not take the discard');
      const c = s.discard.pop();
      hand.push(c);
      s.took = c;
      s.pickedUp[seat].push(c);
      ev.push({ type: 'draw', seat, from: 'discard', card: c }, msg('g.logTake', { player: seat, card: c }));
    } else {
      hand.push(s.stock.pop());
      s.took = null;
      ev.push({ type: 'draw', seat, from: 'stock' });
    }
    s.stockOnly = false;
    s.phase = 'discard';
    return { state: s, events: ev };
  }
  if (s.phase === 'discard') {
    if (!legal.some((a) => a.type === act.type && a.card === act.card)) throw new Error('ginrummy: illegal ' + act.type);
    removeCards(hand, [act.card]);
    s.discard.push(act.card);
    s.discarded[seat].push(act.card);
    ev.push({ type: 'discard', seat, card: act.card });
    s.took = null;
    if (act.type === 'knock') {
      const ar = arrange(hand);
      s.knock = { seat, melds: ar.melds.map((m) => [...m]), dead: ar.deadwood, dw: ar.dw, gin: ar.dw === 0, lays: [] };
      ev.push(msg(ar.dw === 0 ? 'g.logGinCall' : 'g.logKnock', { player: seat, n: ar.dw }));
      for (const m of ar.melds) ev.push({ type: 'meld', seat, cards: [...m] });
      if (ar.dw === 0) score(s, ev);
      else { s.phase = 'layoff'; s.cur = 1 - seat; }
      return { state: s, events: ev };
    }
    s.turns++;
    if (s.stock.length <= 2 || s.turns >= 120) {
      s.phase = 'roundOver';
      s.result = { why: 'dead' };
      s.history.push([0, 0]);
      ev.push(msg('g.logDead', {}), { type: 'round', scores: [...s.scores] });
      return { state: s, events: ev };
    }
    s.cur = 1 - seat;
    s.phase = 'draw';
    return { state: s, events: ev };
  }
  // layoff
  if (act.type === 'auto') {
    const ar = arrange(hand, defLays(s, hand));
    for (const l of ar.lays) {
      // lay the cards one by one in an order that keeps the meld valid
      let left = [...l.cards];
      while (left.length) {
        const c = left.find((x) => canLayoff(s.knock.melds[l.target], x, ACE));
        if (!c) break;
        left = left.filter((x) => x !== c);
        removeCards(hand, [c]);
        s.knock.melds[l.target] = sortMeld([...s.knock.melds[l.target], c], ACE);
        s.knock.lays.push(c);
        ev.push({ type: 'meld', seat, cards: [c] }, msg('g.logLayoff', { player: seat, card: c }));
      }
    }
    score(s, ev);
    return { state: s, events: ev };
  }
  if (act.type === 'layoff') {
    const m = s.knock.melds[act.value];
    if (!m || !hand.includes(act.card) || !canLayoff(m, act.card, ACE)) throw new Error('ginrummy: invalid layoff');
    removeCards(hand, [act.card]);
    s.knock.melds[act.value] = sortMeld([...m, act.card], ACE);
    s.knock.lays.push(act.card);
    ev.push({ type: 'meld', seat, cards: [act.card] }, msg('g.logLayoff', { player: seat, card: act.card }));
    return { state: s, events: ev };
  }
  if (act.type === 'done') { score(s, ev); return { state: s, events: ev }; }
  throw new Error('ginrummy: unknown action ' + act.type);
}

function nextRound(state) {
  const s = clone(state);
  if (s.phase !== 'roundOver') return s;
  if (s.result && s.result.why !== 'dead') s.dealer = s.result.winner;
  s.hand++;
  deal(s);
  return s;
}

function status(s) {
  const over = s.phase === 'over';
  const scores = over ? [...s.final] : [...s.scores];
  let ranking = [0, 1].sort((a, b) => scores[b] - scores[a] || a - b);
  if (over) ranking = [s.gameWinner, 1 - s.gameWinner];
  return { over, roundOver: s.phase === 'roundOver' || over, winners: over ? [s.gameWinner] : [], scores, ranking };
}

function view(s, seat) {
  const done = s.phase === 'roundOver' || s.phase === 'over';
  const zones = [];
  const k = s.knock && (s.phase === 'layoff' || done) ? s.knock.seat : -1;
  for (let i = 0; i < 2; i++) {
    let cards;
    if (i === k) cards = [];
    else if (done && k >= 0) cards = [];
    else if (i === seat || done) cards = sortHand(s.hands[i], { aceLow: true });
    else cards = s.hands[i].map(() => null);
    zones.push({ id: 'hand' + i, kind: 'hand', seat: i, cards });
  }
  zones.push({ id: 'stock', kind: 'pile', count: s.stock.length, top: null, label: { key: 'g.stock' } });
  zones.push({ id: 'discard', kind: 'pile', count: s.discard.length, top: s.discard.length ? s.discard[s.discard.length - 1] : null, label: { key: 'g.discardPile' } });
  for (let i = 0; i < 2; i++) {
    const groups = [];
    if (i === k) {
      for (const m of s.knock.melds) groups.push({ cards: [...m], fan: 'row' });
      if (s.knock.dead.length) groups.push({ cards: sortHand(s.knock.dead, { aceLow: true }), fan: 'row', label: { key: 'g.deadwoodN', params: { n: s.knock.dw } } });
    } else if (k >= 0 && done && s.knock.defMelds) {
      for (const m of s.knock.defMelds) groups.push({ cards: [...m], fan: 'row' });
      if (s.knock.defDead.length) groups.push({ cards: sortHand(s.knock.defDead, { aceLow: true }), fan: 'row', label: { key: 'g.deadwoodN', params: { n: s.result.D } } });
    }
    zones.push({ id: 'melds' + i, kind: 'groups', seat: i, groups });
  }
  const seats = [0, 1].map((i) => {
    let label;
    if (i === seat || (done && !(k >= 0))) label = { key: 'g.deadwoodN', params: { n: arrange(s.hands[i]).dw } };
    else if (i === k) label = { key: s.knock.gin ? 'g.ginLabel' : 'g.knockLabel', params: { n: s.knock.dw } };
    else label = { key: 'g.cardsN', params: { n: s.hands[i].length } };
    return { score: s.scores[i], label, active: !done && s.cur === i, dealer: s.dealer === i, badge: s.boxes[i] ? { key: 'g.boxesN', params: { n: s.boxes[i] } } : undefined };
  });
  const info = [
    { key: 'g.infoHand', params: { n: s.hand } },
    { key: 'g.infoTarget', params: { n: s.opts.target } },
    { key: s.limit === 0 ? 'g.infoGinOnly' : 'g.infoLimit', params: { n: s.limit } },
  ];
  if (s.double) info.push({ key: 'g.infoDouble' });
  let prompt;
  if (s.phase === 'over') prompt = { key: 'g.pOver', params: { player: s.gameWinner } };
  else if (s.phase === 'roundOver') prompt = { key: s.result.why === 'dead' ? 'g.pDead' : 'g.pRoundOver' };
  else if (s.cur !== seat) prompt = { key: 'g.pWait', params: { player: s.cur } };
  else prompt = { key: { offer: 'g.pOffer', draw: 'g.pDraw', discard: 'g.pDiscard', layoff: 'g.pLayoff' }[s.phase] };
  const rows = s.history.map((r, i) => [i + 1, ...r]);
  rows.push([{ key: 'g.boxes' }, s.boxes[0], s.boxes[1]]);
  rows.push([{ key: 'g.total' }, s.scores[0], s.scores[1]]);
  if (s.final) rows.push([{ key: 'g.final' }, s.final[0], s.final[1]]);
  return {
    seats, zones, info, prompt,
    table: { cols: [{ key: 'g.colHand' }, { key: 'g.colSeat', params: { player: 0 } }, { key: 'g.colSeat', params: { player: 1 } }], rows },
  };
}

// ---------------------------------------------------------------- AI

function evalHand(hand, skill, dead) {
  const ar = arrange(hand);
  return ar.dw - (skill >= 2 ? potential(ar.deadwood, ACE, dead) * (skill >= 4 ? 2 : 1.4) : 0);
}

function danger(s, seat, c, skill) {
  if (skill < 3) return 0;
  const op = 1 - seat;
  let d = 0;
  const idx = (x) => 'A23456789TJQK'.indexOf(x[0]);
  for (const p of s.pickedUp[op]) {
    if (p[0] === c[0]) d += 4;
    else if (p[1] === c[1] && Math.abs(idx(p) - idx(c)) <= 2) d += 3;
  }
  for (const p of s.discarded[op]) {
    if (p[0] === c[0]) d -= 1.5;
    else if (p[1] === c[1] && Math.abs(idx(p) - idx(c)) === 1) d -= 1;
  }
  if (skill >= 5) {
    const h = s.hands[op];
    if (candidateMelds([...h, c], ACE).some((m) => m.includes(c))) d += 9;
  }
  return d;
}

function ai(state, seat, skill = 2) {
  const s = state;
  const acts = actions(s, seat);
  if (!acts.length) return null;
  const hand = s.hands[seat];
  const dead = new Set([...s.discard, ...s.discarded[0], ...s.discarded[1]]);
  if (s.phase === 'layoff') {
    if (skill === 0 && rand(s) < 0.4) return { type: 'done' };
    const ar = arrange(hand, defLays(s, hand));
    for (const l of ar.lays) {
      const c = l.cards.find((x) => canLayoff(s.knock.melds[l.target], x, ACE));
      if (c) return { type: 'layoff', card: c, value: l.target };
    }
    return { type: 'done' };
  }
  if (blunder(s, skill)) {
    const pool = acts.filter((a) => a.type !== 'knock' || rand(s) < 0.5);
    return pool[randInt(s, pool.length)] || acts[0];
  }
  if (s.phase === 'offer' || s.phase === 'draw') {
    const top = s.discard[s.discard.length - 1];
    const takeAct = acts.find((a) => a.zone === 'discard');
    const other = acts.find((a) => a !== takeAct);
    if (!takeAct) return other;
    const base = evalHand(hand, skill, dead);
    let best = Infinity, bestAr = null;
    for (const d of hand) {
      const h = [...hand.filter((c) => c !== d), top];
      const v = evalHand(h, skill, dead);
      if (v < best) { best = v; bestAr = arrange(h); }
    }
    const inMeld = bestAr && !bestAr.deadwood.includes(top);
    const gain = base - best;
    const take = skill >= 2 ? (inMeld && gain > 0) || gain > 7 || (bestAr.dw <= s.limit && s.limit > 0 && gain > 0) : gain > 4;
    return take ? takeAct : other;
  }
  // discard phase
  const opp = 1 - seat;
  const kn = acts.filter((a) => a.type === 'knock');
  if (kn.length) {
    let bk = kn[0], bdw = Infinity;
    for (const a of kn) {
      const dw = a.params.n;
      if (dw < bdw || (dw === bdw && deadwood(a.card) > deadwood(bk.card))) { bdw = dw; bk = a; }
    }
    if (bdw === 0) return { type: 'knock', card: bk.card };
    let go = true;
    if (skill >= 5) {
      // perfect information: knock only when the defender cannot undercut
      const melds = arrange(hand.filter((c) => c !== bk.card)).melds;
      const tmp = { knock: { melds } };
      const oh = s.hands[opp];
      const extra = [];
      melds.forEach((m, i) => { for (const sub of layoffSubsets(oh, m, ACE, 20)) extra.push({ cards: sub, target: i }); });
      const od = arrange(oh, extra).dw;
      void tmp;
      go = od > bdw;
    } else if (skill >= 3) {
      go = bdw <= 4 || s.stock.length < 22 || s.turns > 10 || (skill === 3 && bdw <= 7);
    }
    if (go) return { type: 'knock', card: bk.card };
  }
  let best = null, bestV = Infinity;
  for (const a of acts) {
    if (a.type !== 'discard') continue;
    const rest = hand.filter((x) => x !== a.card);
    const v = evalHand(rest, skill, dead) + danger(s, seat, a.card, skill) - deadwood(a.card) * 0.05;
    if (v < bestV) { bestV = v; best = a; }
  }
  return { type: 'discard', card: best.card };
}

// ---------------------------------------------------------------- text

const en = {
  name: 'Gin Rummy',
  short: 'Two-player rummy: knock or go gin',
  rules: [
    '## Goal',
    'Arrange your ten cards into **melds** – sets of 3–4 cards of the same rank and runs of 3+ cards of the same suit in sequence – and reduce your **deadwood** (unmatched cards). The first player to reach the target score (usually 100) wins the game.',
    '## Card values',
    'Ace counts 1, 2–10 face value, picture cards 10. The ace is always low: A-2-3 is a run, Q-K-A is not.',
    '## The deal and the upcard',
    'Each player gets 10 cards; the next card is turned up to start the discard pile. The non-dealer may take this **upcard**; if they pass, the dealer may take it. If both pass, the non-dealer draws from the stock and play continues normally.',
    '## Your turn',
    '- Draw the top card of the stock or of the discard pile.',
    '- Discard one card (not the card you just took from the discard pile).',
    '- Instead of a plain discard you may **knock** if your deadwood after the discard is 10 or less, or go **gin** with no deadwood at all.',
    'If only two cards remain in the stock after a discard (or after 120 turns), the hand is dead and is redealt with no score.',
    '## Knocking and lay-offs',
    'The knocker spreads melds and deadwood. If the knocker did not go gin, the **defender** may **lay off** cards on the knocker\'s melds, and then spreads their own melds. The arrangement that gives the least deadwood is always used.',
    '## Scoring',
    '- **Knock**: the knocker scores the difference between the two deadwood counts.',
    '- **Undercut**: if the defender\'s deadwood is equal to or lower than the knocker\'s, the defender scores the difference plus an undercut bonus of 25.',
    '- **Gin**: the knocker scores the defender\'s deadwood (no lay-offs allowed) plus a gin bonus of 25 (or 20).',
    '- At the end each player gets a **box** (line) bonus of 25 per hand won; the game winner gets a game bonus of 100, doubled for a **shutout** (the loser won no hands).',
    '## Variants',
    '- **Oklahoma Gin**: the first upcard sets the maximum deadwood for knocking (picture cards 10). An ace means gin only. If the upcard is a spade, the hand counts double.',
    '- **Straight Gin**: no knocking – you can only end the hand by going gin.',
    '## Tips',
    '- Discard high deadwood early and keep cards that combine in several ways.',
    '- Remember what your opponent picks up, and avoid feeding those suits and ranks.',
  ],
  variants: {
    standard: { name: 'Gin Rummy', desc: 'Knock with 10 or less, gin bonus, undercuts.' },
    oklahoma: { name: 'Oklahoma Gin', desc: 'The upcard sets the knock limit; a spade upcard doubles the hand.' },
    straight: { name: 'Straight Gin', desc: 'No knocking – only gin ends a hand.' },
  },
  options: {
    target: { name: 'Game to', values: { 100: '100 points', 150: '150 points', 250: '250 points' } },
    ginBonus: { name: 'Gin bonus', values: { 20: '20 points', 25: '25 points' } },
    undercutBonus: { name: 'Undercut bonus', values: { 10: '10 points', 20: '20 points', 25: '25 points' } },
    boxBonus: { name: 'Box bonus per hand won', values: { 0: 'None', 20: '20 points', 25: '25 points' } },
    shutout: { name: 'Shutout doubles the game bonus', values: { true: 'Yes', false: 'No' } },
  },
  takeUpcard: 'Take the upcard {card}',
  passUpcard: 'Pass the upcard',
  takeDiscard: 'Take {card}',
  knockWith: 'Knock ({n}), discarding {card}',
  ginWith: 'Gin! Discard {card}',
  layoffOn: 'Lay off {card}',
  autoLayoff: 'Lay off everything possible',
  stock: 'Stock',
  discardPile: 'Discard pile',
  deadwoodN: 'Deadwood {n}',
  ginLabel: 'Gin!',
  knockLabel: 'Knocked with {n}',
  cardsN: '{n} cards',
  boxesN: '{n} boxes',
  boxes: 'Boxes',
  total: 'Total',
  final: 'Final score',
  colHand: 'Hand',
  colSeat: '{player}',
  infoHand: 'Hand {n}',
  infoTarget: 'Game to {n}',
  infoLimit: 'Knock with {n} or less',
  infoGinOnly: 'Gin only – no knocking',
  infoDouble: 'Spade upcard: this hand counts double',
  pOffer: 'Take the upcard or pass',
  pDraw: 'Draw from the stock or take the discard',
  pDiscard: 'Discard a card – or knock',
  pLayoff: 'Lay off cards on the knocker\'s melds, then press Done',
  pWait: 'Waiting for {player}',
  pRoundOver: 'Hand over',
  pDead: 'Dead hand – no score',
  pOver: '{player} wins the game!',
  logPass: '{player} passes',
  logTake: '{player} takes {card}',
  logKnock: '{player} knocks with {n}',
  logGinCall: '{player} goes gin!',
  logLayoff: '{player} lays off {card}',
  logGin: 'Gin! {player} scores {n}',
  logUndercut: 'Undercut! {player} scores {n}',
  logKnockWin: '{player} scores {n}',
  logDead: 'Only two cards left in the stock – dead hand',
  logGame: '{player} wins the game with {n} points',
  logShutout: 'Shutout! {player} wins the game with {n} points',
};

const sv = {
  name: 'Gin rummy',
  short: 'Rummy för två: knacka eller gå gin',
  rules: [
    '## Mål',
    'Ordna dina tio kort i **kombinationer** – tretal (3–4 kort av samma valör) och stegar (minst 3 kort i följd i samma färg) – och minska dina **dödkort** (kort utanför kombinationer). Den som först når målpoängen (oftast 100) vinner.',
    '## Kortens värde',
    'Ess räknas 1, 2–10 valörens värde, klädda kort 10. Esset är alltid lågt: E-2-3 är en stege, D-K-E är det inte.',
    '## Given och uppvänt kort',
    'Var och en får 10 kort; nästa kort vänds upp och blir början på skräphögen. Spelaren som inte gav får ta det **uppvända kortet**; passar hen får given ta det. Passar båda drar icke-givaren från talongen och spelet fortsätter som vanligt.',
    '## Din tur',
    '- Dra översta kortet från talongen eller från skräphögen.',
    '- Kasta ett kort (inte kortet du nyss tog från skräphögen).',
    '- I stället för ett vanligt kast får du **knacka** om dina dödkort efter kastet är värda högst 10, eller gå **gin** utan några dödkort alls.',
    'Om bara två kort återstår i talongen efter ett kast (eller efter 120 turer) är given död och delas om utan poäng.',
    '## Knacka och lägga till',
    'Den som knackar lägger upp kombinationer och dödkort. Om det inte var gin får **försvararen** **lägga till** kort på knackarens kombinationer och lägger sedan upp sina egna. Uppläggningen med minst dödkort används alltid.',
    '## Poäng',
    '- **Knack**: knackaren får skillnaden mellan dödkortens värden.',
    '- **Underknack**: har försvararen lika mycket eller mindre dödkort får försvararen skillnaden plus en bonus på 25.',
    '- **Gin**: knackaren får försvararens dödkort (inga tillägg tillåtna) plus en ginbonus på 25 (eller 20).',
    '- Vid spelets slut får man en **ruta** (linjebonus) på 25 per vunnen giv; vinnaren får en spelbonus på 100, dubblad vid **utskåpning** (förloraren vann ingen giv).',
    '## Varianter',
    '- **Oklahoma gin**: det första uppvända kortet bestämmer hur mycket dödkort man högst får knacka med (klädda kort 10). Ett ess betyder bara gin. Är kortet en spader räknas given dubbelt.',
    '- **Ren gin**: ingen knackning – given kan bara avslutas med gin.',
    '## Tips',
    '- Kasta höga dödkort tidigt och behåll kort som kan kombineras på flera sätt.',
    '- Kom ihåg vad motståndaren plockar upp och undvik att mata de färgerna och valörerna.',
  ],
  variants: {
    standard: { name: 'Gin rummy', desc: 'Knacka med högst 10, ginbonus och underknack.' },
    oklahoma: { name: 'Oklahoma gin', desc: 'Uppvänt kort bestämmer knackgränsen; spader ger dubbelt.' },
    straight: { name: 'Ren gin', desc: 'Ingen knackning – bara gin avslutar en giv.' },
  },
  options: {
    target: { name: 'Spela till', values: { 100: '100 poäng', 150: '150 poäng', 250: '250 poäng' } },
    ginBonus: { name: 'Ginbonus', values: { 20: '20 poäng', 25: '25 poäng' } },
    undercutBonus: { name: 'Underknacksbonus', values: { 10: '10 poäng', 20: '20 poäng', 25: '25 poäng' } },
    boxBonus: { name: 'Rutbonus per vunnen giv', values: { 0: 'Ingen', 20: '20 poäng', 25: '25 poäng' } },
    shutout: { name: 'Utskåpning dubblar spelbonusen', values: { true: 'Ja', false: 'Nej' } },
  },
  takeUpcard: 'Ta det uppvända kortet {card}',
  passUpcard: 'Passa',
  takeDiscard: 'Ta {card}',
  knockWith: 'Knacka ({n}) och kasta {card}',
  ginWith: 'Gin! Kasta {card}',
  layoffOn: 'Lägg till {card}',
  autoLayoff: 'Lägg till allt som går',
  stock: 'Talong',
  discardPile: 'Skräphög',
  deadwoodN: 'Dödkort {n}',
  ginLabel: 'Gin!',
  knockLabel: 'Knackade med {n}',
  cardsN: '{n} kort',
  boxesN: '{n} rutor',
  boxes: 'Rutor',
  total: 'Summa',
  final: 'Slutpoäng',
  colHand: 'Giv',
  colSeat: '{player}',
  infoHand: 'Giv {n}',
  infoTarget: 'Spela till {n}',
  infoLimit: 'Knacka med högst {n}',
  infoGinOnly: 'Bara gin – ingen knackning',
  infoDouble: 'Uppvänd spader: given räknas dubbelt',
  pOffer: 'Ta det uppvända kortet eller passa',
  pDraw: 'Dra från talongen eller ta från skräphögen',
  pDiscard: 'Kasta ett kort – eller knacka',
  pLayoff: 'Lägg till kort på knackarens kombinationer och tryck sedan Klar',
  pWait: 'Väntar på {player}',
  pRoundOver: 'Given är slut',
  pDead: 'Död giv – inga poäng',
  pOver: '{player} vinner spelet!',
  logPass: '{player} passar',
  logTake: '{player} tar {card}',
  logKnock: '{player} knackar med {n}',
  logGinCall: '{player} går gin!',
  logLayoff: '{player} lägger till {card}',
  logGin: 'Gin! {player} får {n}',
  logUndercut: 'Underknack! {player} får {n}',
  logKnockWin: '{player} får {n}',
  logDead: 'Bara två kort kvar i talongen – död giv',
  logGame: '{player} vinner spelet med {n} poäng',
  logShutout: 'Utskåpning! {player} vinner spelet med {n} poäng',
};

export default {
  id: 'ginrummy',
  family: 'rummy',
  players: { min: 2, max: 2, def: 2 },
  teams: false,
  variants: VARIANTS,
  options: [
    { id: 'target', type: 'select', values: [100, 150, 250], def: 100 },
    { id: 'ginBonus', type: 'select', values: [20, 25], def: 25 },
    { id: 'undercutBonus', type: 'select', values: [10, 20, 25], def: 25 },
    { id: 'boxBonus', type: 'select', values: [0, 20, 25], def: 25 },
    { id: 'shutout', type: 'bool', def: true },
  ],
  text: { en, sv },
  setup, turn, actions, apply, view, ai, status, nextRound,
};
