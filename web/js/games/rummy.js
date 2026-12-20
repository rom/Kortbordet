// Rummy – the classic draw-and-discard game as played in Sweden, plus Knock
// Rummy. 2–6 players, one 52-card deck, no jokers.
//
// basic: draw from the stock or take the top discard, meld sets and runs,
//        lay off on any meld, discard to end the turn. First player out wins
//        the round; the others pay the value of the cards left in hand.
// knock: no melding during play. After drawing you may knock (with your
//        discard); every hand is arranged optimally and each player pays
//        their deadwood. A knocker who is not strictly lowest pays +10.
// Penalty points accumulate; when someone reaches the target the player
// with the lowest total wins.

import { newDeck, shuffle, clone, sortHand, removeCards, nextSeat, rand, randInt, blunder } from '../core/cards.js';
import { meldKind, sortMeld, canLayoff, bestArrangement, layoffSubsets, potential, deadwood, sumBy, holds, candidateMelds } from './lib/rummy.js';

const DEAL = [0, 0, 10, 7, 7, 6, 6];
const MAX_RESHUFFLES = 2;
const MAX_TURNS = 60; // per player – a round that drags on this long is blocked

function optsOf(variant, opts) {
  const v = VARIANTS.find((x) => x.id === variant) || VARIANTS[0];
  const o = { ...v.opts, ...(opts || {}) };
  o.target = Number(o.target) || 100;
  if (!['low', 'high', 'both'].includes(o.aces)) o.aces = 'both';
  o.rummyDouble = o.rummyDouble !== false && o.rummyDouble !== 'false';
  return o;
}

const VARIANTS = [
  { id: 'basic', opts: { mode: 'basic' } },
  { id: 'knock', opts: { mode: 'knock' } },
];

function deal(s) {
  const deck = shuffle(newDeck(), s);
  const n = DEAL[s.players];
  s.hands = [];
  for (let i = 0; i < s.players; i++) s.hands.push([]);
  for (let k = 0; k < n; k++) for (let i = 0; i < s.players; i++) s.hands[nextSeat(s.dealer, s.players, i + 1)].push(deck.pop());
  s.discard = [deck.pop()];
  s.stock = deck;
  s.melds = [];
  s.cur = nextSeat(s.dealer, s.players);
  s.phase = 'draw';
  s.took = null;
  s.hasMelded = s.hands.map(() => false);
  s.meldedThisTurn = false;
  s.reshuffles = 0;
  s.turns = 0;
  s.pickedUp = s.hands.map(() => []); // cards each seat took from the discard pile (public)
  s.result = null;
}

function setup({ players = 2, variant = 'basic', opts = {}, seed = 1, dealer = 0 } = {}) {
  if (players < 2 || players > 6) throw new Error('rummy: 2–6 players');
  const s = {
    game: 'rummy', players, rng: seed | 0, variant, opts: optsOf(variant, opts),
    dealer: dealer % players, round: 1, scores: new Array(players).fill(0), history: [],
  };
  deal(s);
  return s;
}

const turn = (s) => (s.phase === 'draw' || s.phase === 'play' ? s.cur : null);
const isKnock = (s) => s.opts.mode === 'knock';

function arrangement(s, hand, withLays = true) {
  const extra = [];
  if (withLays && !isKnock(s)) s.melds.forEach((m, i) => { for (const sub of layoffSubsets(hand, m.cards, s.opts.aces, 12)) extra.push({ cards: sub, target: i }); });
  return bestArrangement(hand, { aceMode: s.opts.aces, extra });
}

function actions(s, seat) {
  if (turn(s) !== seat) return [];
  const hand = s.hands[seat];
  const out = [];
  if (s.phase === 'draw') {
    out.push({ type: 'draw', zone: 'stock', key: 'act.draw' });
    if (s.discard.length) out.push({ type: 'draw', zone: 'discard', key: 'g.takeDiscard', params: { card: s.discard[s.discard.length - 1] } });
    return out;
  }
  const canDrop = (c) => c !== s.took || hand.length === 1;
  if (isKnock(s)) {
    for (const c of hand) if (canDrop(c)) out.push({ type: 'discard', card: c, key: 'act.discard' });
    for (const c of hand) if (canDrop(c)) out.push({ type: 'knock', card: c, key: 'g.knockWith', params: { card: c } });
    return out;
  }
  for (const c of hand) if (canDrop(c)) out.push({ type: 'discard', card: c, key: 'act.discard' });
  if (hand.length >= 3) {
    out.push({ type: 'meld', pick: { min: 3, max: hand.length }, key: 'act.meld' });
    const ar = arrangement(s, hand, false);
    const seen = new Set();
    for (const m of [...ar.melds, ...candidateMelds(hand, s.opts.aces)]) {
      const key = [...m].sort().join();
      if (seen.has(key) || !okMeld(s, seat, m)) continue;
      seen.add(key);
      out.push({ type: 'meld', cards: sortMeld(m, s.opts.aces), key: 'g.meldThis', params: { cards: sortMeld(m, s.opts.aces) } });
      if (seen.size >= 5) break;
    }
  }
  s.melds.forEach((m, i) => {
    for (const c of hand) if (canLayoff(m.cards, c, s.opts.aces) && okRest(s, seat, [c])) out.push({ type: 'layoff', card: c, value: i, key: 'g.layoffOn', params: { card: c, player: m.owner, cards: m.cards } });
  });
  return out;
}

// A meld / layoff may not leave you holding only the card you just took
// from the discard pile when you still have other cards (you could not
// discard it) – except that going out by melding everything is fine.
function okRest(s, seat, cards) {
  const rest = s.hands[seat].length - cards.length;
  if (rest < 0) return false;
  return true;
}
function okMeld(s, seat, cards) {
  return holds(s.hands[seat], cards) && !!meldKind(cards, s.opts.aces) && okRest(s, seat, cards);
}

function check(s, seat, act) {
  if (turn(s) !== seat || s.phase !== 'play' || isKnock(s)) return false;
  if (act.type === 'meld') return Array.isArray(act.cards) && new Set(act.cards).size === act.cards.length && okMeld(s, seat, act.cards);
  return false;
}

function msg(key, params) { return { type: 'msg', key, params }; }

function reshuffleIfNeeded(s, ev) {
  if (s.stock.length) return true;
  if (s.reshuffles >= MAX_RESHUFFLES || s.discard.length < 2) return false;
  const top = s.discard.pop();
  s.stock = shuffle(s.discard, s);
  s.discard = [top];
  s.reshuffles++;
  ev.push({ type: 'shuffle' }, msg('g.logReshuffle', {}));
  return true;
}

function endRound(s, ev, why, seat) {
  const n = s.players;
  const pen = new Array(n).fill(0);
  const dws = s.hands.map((h) => (isKnock(s) || why === 'blocked' ? arrangement(s, h, false).dw : sumBy(h, deadwood)));
  let rummy = false;
  if (why === 'out') {
    rummy = s.opts.rummyDouble && !s.hasMelded[seat];
    for (let i = 0; i < n; i++) if (i !== seat) pen[i] = sumBy(s.hands[i], deadwood) * (rummy ? 2 : 1);
    ev.push(msg(rummy ? 'g.logRummy' : 'g.logOut', { player: seat }), { type: 'out', seat }, { type: 'mood', seat, mood: rummy ? 'smug' : 'happy' });
  } else if (why === 'knock') {
    const k = dws[seat];
    const others = dws.filter((_, i) => i !== seat);
    const lowest = k < Math.min(...others);
    rummy = k === 0 && s.opts.rummyDouble;
    for (let i = 0; i < n; i++) pen[i] = i === seat ? (lowest ? 0 : k + 10) : dws[i] * (rummy ? 2 : 1);
    ev.push(msg(lowest ? 'g.logKnockWin' : 'g.logKnockFail', { player: seat, n: k }), { type: 'mood', seat, mood: lowest ? (k === 0 ? 'smug' : 'happy') : 'surprised' });
    if (!lowest) {
      const best = dws.indexOf(Math.min(...others));
      ev.push({ type: 'mood', seat: best, mood: 'smug' });
    }
  } else {
    for (let i = 0; i < n; i++) pen[i] = dws[i];
    ev.push(msg('g.logBlocked', {}));
  }
  for (let i = 0; i < n; i++) {
    s.scores[i] += pen[i];
    if (pen[i]) ev.push({ type: 'score', seat: i, delta: pen[i] });
  }
  s.history.push(pen);
  s.result = { why, seat: seat ?? null, pen, dws, rummy };
  ev.push({ type: 'round', scores: [...s.scores] });
  if (s.scores.some((x) => x >= s.opts.target)) {
    s.phase = 'over';
    const st = status(s);
    ev.push({ type: 'win', seats: st.winners }, msg('g.logMatch', { player: st.winners[0] }));
    for (const w of st.winners) ev.push({ type: 'mood', seat: w, mood: 'happy' });
  } else s.phase = 'roundOver';
}

function apply(state, seat, act) {
  const s = clone(state);
  const ev = [];
  if (turn(s) !== seat) throw new Error('rummy: not your turn');
  const hand = s.hands[seat];
  if (s.phase === 'draw') {
    if (act.type !== 'draw') throw new Error('rummy: draw first');
    if (act.zone === 'discard') {
      if (!s.discard.length) throw new Error('rummy: discard pile empty');
      const c = s.discard.pop();
      hand.push(c);
      s.took = c;
      s.pickedUp[seat].push(c);
      ev.push({ type: 'draw', seat, from: 'discard', card: c }, msg('g.logTake', { player: seat, card: c }));
    } else {
      if (!reshuffleIfNeeded(s, ev)) throw new Error('rummy: stock empty');
      hand.push(s.stock.pop());
      s.took = null;
      ev.push({ type: 'draw', seat, from: 'stock' });
    }
    s.phase = 'play';
    s.meldedThisTurn = false;
    return { state: s, events: ev };
  }
  // play phase
  const legal = actions(state, seat);
  if (act.type === 'meld') {
    if (isKnock(s) || !okMeld(s, seat, act.cards || [])) throw new Error('rummy: invalid meld');
    removeCards(hand, act.cards);
    s.melds.push({ owner: seat, cards: sortMeld(act.cards, s.opts.aces) });
    s.meldedThisTurn = true;
    ev.push({ type: 'meld', seat, cards: [...act.cards] }, msg('g.logMeld', { player: seat, cards: act.cards }));
    if (!hand.length) { endRound(s, ev, 'out', seat); return { state: s, events: ev }; }
    return { state: s, events: ev };
  }
  if (act.type === 'layoff') {
    const m = s.melds[act.value];
    if (isKnock(s) || !m || !hand.includes(act.card) || !canLayoff(m.cards, act.card, s.opts.aces)) throw new Error('rummy: invalid layoff');
    removeCards(hand, [act.card]);
    m.cards = sortMeld([...m.cards, act.card], s.opts.aces);
    s.meldedThisTurn = true;
    ev.push({ type: 'meld', seat, cards: [act.card] }, msg('g.logLayoff', { player: seat, card: act.card, seat: m.owner }));
    if (!hand.length) { endRound(s, ev, 'out', seat); return { state: s, events: ev }; }
    return { state: s, events: ev };
  }
  if (act.type === 'discard' || act.type === 'knock') {
    if (!legal.some((a) => a.type === act.type && a.card === act.card)) throw new Error('rummy: illegal ' + act.type);
    removeCards(hand, [act.card]);
    s.discard.push(act.card);
    ev.push({ type: 'discard', seat, card: act.card });
    if (act.type === 'knock') {
      ev.push({ type: 'msg', key: 'g.logKnock', params: { player: seat } });
      endRound(s, ev, 'knock', seat);
      return { state: s, events: ev };
    }
    if (!hand.length) { endRound(s, ev, 'out', seat); return { state: s, events: ev }; }
    if (s.meldedThisTurn) s.hasMelded[seat] = true;
    s.turns++;
    s.cur = nextSeat(seat, s.players);
    s.phase = 'draw';
    s.took = null;
    if (s.turns >= MAX_TURNS * s.players || !reshuffleIfNeeded(s, ev)) endRound(s, ev, 'blocked');
    return { state: s, events: ev };
  }
  throw new Error('rummy: unknown action ' + act.type);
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
  const ranking = s.scores.map((_, i) => i).sort((a, b) => s.scores[a] - s.scores[b] || a - b);
  const low = Math.min(...s.scores);
  return {
    over, roundOver: s.phase === 'roundOver' || over,
    winners: over ? ranking.filter((i) => s.scores[i] === low) : [],
    scores: [...s.scores], ranking,
  };
}

function view(s, seat) {
  const done = s.phase === 'roundOver' || s.phase === 'over';
  const n = s.players;
  const zones = [];
  for (let i = 0; i < n; i++) {
    const show = i === seat || done;
    // knock / blocked round: the hand is spread as melds + deadwood instead
    const spread = done && s.result && (isKnock(s) || s.result.why === 'blocked');
    zones.push({ id: 'hand' + i, kind: 'hand', seat: i, cards: spread ? [] : show ? sortHand(s.hands[i], { aceLow: s.opts.aces === 'low' }) : s.hands[i].map(() => null) });
  }
  zones.push({ id: 'stock', kind: 'pile', count: s.stock.length, top: null, label: { key: 'g.stock' } });
  zones.push({ id: 'discard', kind: 'pile', count: s.discard.length, top: s.discard.length ? s.discard[s.discard.length - 1] : null, label: { key: 'g.discardPile' } });
  for (let i = 0; i < n; i++) {
    const groups = s.melds.filter((m) => m.owner === i).map((m) => ({ cards: [...m.cards], fan: 'row' }));
    if (done && s.result && (isKnock(s) || s.result.why === 'blocked') && s.hands[i].length) {
      const ar = arrangement(s, s.hands[i], false);
      for (const m of ar.melds) groups.push({ cards: m, fan: 'row' });
      if (ar.deadwood.length) groups.push({ cards: sortHand(ar.deadwood), fan: 'row', label: { key: 'g.deadwoodN', params: { n: ar.dw } } });
    }
    zones.push({ id: 'melds' + i, kind: 'groups', seat: i, groups });
  }
  const seats = [];
  for (let i = 0; i < n; i++) {
    let label;
    if (done && s.result) label = { key: 'g.penaltyN', params: { n: s.result.pen[i] } };
    else if (i === seat) label = { key: 'g.deadwoodN', params: { n: isKnock(s) ? arrangement(s, s.hands[i], false).dw : sumBy(s.hands[i], deadwood) } };
    else label = { key: 'g.cardsN', params: { n: s.hands[i].length } };
    seats.push({ score: s.scores[i], label, active: !done && s.cur === i, dealer: s.dealer === i });
  }
  const info = [
    { key: 'g.infoRound', params: { n: s.round } },
    { key: 'g.infoTarget', params: { n: s.opts.target } },
    { key: 'g.infoAces.' + s.opts.aces },
  ];
  let prompt;
  if (s.phase === 'over') prompt = { key: 'g.pOver', params: { player: status(s).winners[0] } };
  else if (s.phase === 'roundOver') prompt = { key: 'g.pRoundOver' };
  else if (s.cur !== seat) prompt = { key: 'g.pWait', params: { player: s.cur } };
  else if (s.phase === 'draw') prompt = { key: 'g.pDraw' };
  else prompt = { key: isKnock(s) ? 'g.pPlayKnock' : 'g.pPlay' };
  const cols = [{ key: 'g.colRound' }];
  for (let i = 0; i < n; i++) cols.push({ key: 'g.colSeat', params: { player: i } });
  const rows = s.history.map((r, k) => [k + 1, ...r]);
  rows.push([{ key: 'g.total' }, ...s.scores]);
  return { seats, zones, info, prompt, table: { cols, rows } };
}

// ---------------------------------------------------------------- AI

function knownDead(s) {
  const d = new Set();
  for (const m of s.melds) for (const c of m.cards) d.add(c);
  for (const c of s.discard) d.add(c);
  return d;
}

function evalHand(s, hand, skill, dead) {
  const ar = arrangement(s, hand, !isKnock(s));
  return ar.dw - (skill >= 2 ? potential(ar.deadwood, s.opts.aces, dead) * (skill >= 4 ? 2.2 : 1.5) : 0);
}

function danger(s, seat, card, skill) {
  if (skill < 3) return 0;
  const nx = nextSeat(seat, s.players);
  let d = 0;
  if (!isKnock(s) && s.melds.some((m) => canLayoff(m.cards, card, s.opts.aces))) d += 3;
  for (const p of s.pickedUp[nx]) {
    if (p[0] === card[0]) d += 3;
    else if (p[1] === card[1] && Math.abs('A23456789TJQK'.indexOf(p[0]) - 'A23456789TJQK'.indexOf(card[0])) <= 2) d += 2;
  }
  if (skill >= 5) {
    const h = s.hands[nx];
    if (candidateMelds([...h, card], s.opts.aces).some((m) => m.includes(card))) d += 8;
  }
  return d;
}

function ai(state, seat, skill = 2) {
  const s = state;
  const acts = actions(s, seat);
  if (!acts.length) return null;
  const concrete = acts.filter((a) => !a.pick);
  if (blunder(s, skill)) {
    // a careless move – but never a meld template
    const pool = concrete.filter((a) => a.type !== 'knock' || skill > 0);
    return pool[randInt(s, pool.length)];
  }
  const hand = s.hands[seat];
  const dead = knownDead(s);
  if (s.phase === 'draw') {
    const top = s.discard[s.discard.length - 1];
    if (!top) return acts[0];
    const base = evalHand(s, hand, skill, dead);
    let best = Infinity, bestH = null;
    for (const d of hand) {
      const h = [...hand.filter((c) => c !== d), top];
      const v = evalHand(s, h, skill, dead);
      if (v < best) { best = v; bestH = h; }
    }
    const gain = base - best;
    const used = bestH && !arrangement(s, bestH, !isKnock(s)).deadwood.includes(top);
    const take = skill >= 2 ? (used && gain > 0) || gain > 7 : gain > 4;
    return take ? acts.find((a) => a.zone === 'discard') : acts[0];
  }
  const canDrop = (c) => c !== s.took || hand.length === 1;
  if (!isKnock(s)) {
    const ar = arrangement(s, hand, true);
    // Meld and lay off everything the best arrangement offers.
    // (A weak player sometimes forgets to meld.)
    const remaining = ar.deadwood;
    const goingOut = remaining.length === 0 || (remaining.length === 1 && canDrop(remaining[0]));
    if (goingOut || skill >= 1 || rand(s) < 0.6) {
      for (const m of ar.melds) {
        // keep one card to discard unless all go out
        return { type: 'meld', cards: m };
      }
      for (const l of ar.lays) {
        const c = l.cards[0];
        if (canLayoff(s.melds[l.target].cards, c, s.opts.aces)) return { type: 'layoff', card: c, value: l.target };
      }
    }
  }
  // choose a discard (or knock)
  let best = null, bestV = Infinity;
  for (const c of hand) {
    if (!canDrop(c)) continue;
    const rest = hand.filter((x) => x !== c);
    const v = evalHand(s, rest, skill, dead) + danger(s, seat, c, skill) - deadwood(c) * 0.05;
    if (v < bestV) { bestV = v; best = c; }
  }
  if (isKnock(s)) {
    const rest = hand.filter((x) => x !== best);
    let bc = best, bdw = arrangement(s, rest, false).dw;
    for (const c of hand) {
      if (!canDrop(c)) continue;
      const dw = arrangement(s, hand.filter((x) => x !== c), false).dw;
      if (dw < bdw) { bdw = dw; bc = c; }
    }
    const late = s.stock.length < 15 || s.turns > 6 * s.players;
    if (skill >= 5) {
      // perfect information: knock when nobody can match our deadwood
      const others = s.hands.map((h, i) => (i === seat ? Infinity : arrangement(s, h, false).dw));
      if (bdw < Math.min(...others) && (bdw <= 4 || late || Math.min(...others) > bdw + 8)) return { type: 'knock', card: bc };
    } else {
      const thr = skill <= 1 ? 10 : skill === 2 ? 3 : (late ? 9 : 6) - (s.players - 2);
      if (bdw <= Math.max(0, thr)) return { type: 'knock', card: bc };
    }
  }
  return { type: 'discard', card: best };
}

// ---------------------------------------------------------------- text

const en = {
  name: 'Rummy',
  short: 'Meld sets and runs and be the first to go out',
  rules: [
    '## Goal',
    'Get rid of all your cards by melding them in **sets** and **runs**. When a player goes out, everyone else pays penalty points for the cards left in hand. When someone reaches the target score, the player with the **lowest** total wins.',
    '## Cards and deal',
    'One 52-card deck, no jokers. With 2 players each gets 10 cards, with 3–4 players 7 cards and with 5–6 players 6 cards. The rest forms the **stock**; its top card is turned up to start the **discard pile**.',
    '## Melds',
    '- **Set**: 3 or 4 cards of the same rank, e.g. 7♠ 7♥ 7♦.',
    '- **Run**: 3 or more cards of the same suit in sequence, e.g. 4♥ 5♥ 6♥.',
    '- Depending on the rules the ace is low (A-2-3), high (Q-K-A) or either – but a run never goes "around the corner" (K-A-2).',
    '## Your turn (Basic)',
    '- **Draw** the top card of the stock or of the discard pile.',
    '- **Meld** any number of sets and runs and **lay off** single cards on any meld on the table (yours or an opponent\'s).',
    '- **Discard** one card to end your turn. You may not discard the card you just took from the discard pile.',
    'You go out when your last card is melded, laid off or discarded.',
    '## Scoring',
    '- The others pay the value of every card still in hand: ace 1, 2–9 face value, 10 and picture cards 10.',
    '- **Rummy**: if you go out in one turn without having melded before, the penalties are doubled (option).',
    '- If the stock runs out twice (or the round drags on for 60 turns per player) the round is blocked: everyone pays their unmelded deadwood.',
    '## Knock Rummy',
    'No melding during play. After drawing you may **knock** instead of just discarding. All hands are laid down in the best possible way; each player pays their **deadwood** (unmatched cards). A knocker who does not have strictly the lowest deadwood pays a 10-point penalty on top. Knocking with no deadwood is rummy and doubles the others\' penalties (option).',
    '## Tips',
    '- Get rid of high cards early.',
    '- Watch what your left-hand opponent picks up from the discard pile, and don\'t feed them.',
  ],
  variants: {
    basic: { name: 'Rummy', desc: 'Meld and lay off during play; first out wins the round.' },
    knock: { name: 'Knock Rummy', desc: 'No melding during play – knock to end the round, lowest deadwood wins.' },
  },
  options: {
    target: { name: 'Game ends at', values: { 100: '100 points', 200: '200 points', 500: '500 points' } },
    aces: { name: 'Ace in runs', values: { low: 'Low (A-2-3)', high: 'High (Q-K-A)', both: 'Low or high' } },
    rummyDouble: { name: 'Rummy doubles the penalties', values: { true: 'Yes', false: 'No' } },
  },
  takeDiscard: 'Take {card}',
  meldThis: 'Meld {cards}',
  layoffOn: 'Lay off {card} on {player}\'s meld',
  knockWith: 'Knock, discarding {card}',
  stock: 'Stock',
  discardPile: 'Discard pile',
  deadwoodN: 'Deadwood {n}',
  penaltyN: 'Penalty {n}',
  cardsN: '{n} cards',
  infoRound: 'Round {n}',
  infoTarget: 'Game ends at {n} penalty points – lowest total wins',
  'infoAces.low': 'Ace is low in runs (A-2-3)',
  'infoAces.high': 'Ace is high in runs (Q-K-A)',
  'infoAces.both': 'Ace is low or high in runs',
  pDraw: 'Draw from the stock or take the top discard',
  pPlay: 'Meld, lay off or discard a card to end your turn',
  pPlayKnock: 'Discard a card – or knock to end the round',
  pWait: 'Waiting for {player}',
  pRoundOver: 'Round over',
  pOver: '{player} wins the game!',
  colRound: 'Round',
  colSeat: '{player}',
  total: 'Total',
  logTake: '{player} takes {card}',
  logMeld: '{player} melds {cards}',
  logLayoff: '{player} lays off {card}',
  logOut: '{player} goes out!',
  logRummy: '{player} goes rummy – double penalties!',
  logKnock: '{player} knocks',
  logKnockWin: '{player} knocked with {n} and wins the round',
  logKnockFail: '{player} knocked with {n} but was beaten!',
  logBlocked: 'The stock is exhausted – the round is blocked',
  logReshuffle: 'The discard pile is shuffled into a new stock',
  logMatch: '{player} wins the game',
};

const sv = {
  name: 'Rummy',
  short: 'Lägg ut tretal och stegar och bli först av med korten',
  rules: [
    '## Mål',
    'Bli av med alla kort genom att lägga ut dem i **tretal** (triss) och **stegar**. När någon går ut får de andra straffpoäng för korten de har kvar på handen. När någon når målpoängen vinner den som har **lägst** summa.',
    '## Kort och giv',
    'En kortlek med 52 kort, utan jokrar. Med 2 spelare får var och en 10 kort, med 3–4 spelare 7 kort och med 5–6 spelare 6 kort. Resten blir **talongen**; översta kortet vänds upp och blir början på **skräphögen**.',
    '## Kombinationer',
    '- **Tretal**: 3 eller 4 kort av samma valör, t.ex. 7♠ 7♥ 7♦.',
    '- **Stege**: minst 3 kort i följd i samma färg, t.ex. 4♥ 5♥ 6♥.',
    '- Beroende på regel är esset lågt (E-2-3), högt (D-K-E) eller valfritt – men en stege går aldrig "runt hörnet" (K-E-2).',
    '## Din tur (Rummy)',
    '- **Dra** översta kortet från talongen eller från skräphögen.',
    '- **Lägg ut** valfritt antal tretal och stegar och **lägg till** enstaka kort på vilken kombination som helst på bordet (din egen eller en motståndares).',
    '- **Kasta** ett kort för att avsluta din tur. Du får inte kasta kortet du nyss tog från skräphögen.',
    'Du går ut när ditt sista kort läggs ut, läggs till eller kastas.',
    '## Poäng',
    '- De andra får straffpoäng för varje kort de har kvar: ess 1, 2–9 valörens värde, tior och klädda kort 10.',
    '- **Rummy**: går du ut på en enda tur utan att ha lagt ut något tidigare fördubblas straffpoängen (tillval).',
    '- Tar talongen slut två gånger (eller drar given ut på tiden i 60 turer per spelare) är given låst: alla betalar sina oanvända kort.',
    '## Knack-rummy',
    'Inga kombinationer läggs ut under spelet. Efter att ha dragit får du **knacka** i stället för att bara kasta. Alla händer läggs upp på bästa sätt och var och en betalar för sina **dödkort** (kort utanför kombinationer). Den som knackar utan att ha strikt lägst dödkort får dessutom 10 straffpoäng. Att knacka utan dödkort är rummy och fördubblar de andras straffpoäng (tillval).',
    '## Tips',
    '- Gör dig av med höga kort tidigt.',
    '- Håll koll på vad spelaren till vänster plockar från skräphögen, och mata inte hen.',
  ],
  variants: {
    basic: { name: 'Rummy', desc: 'Lägg ut och lägg till under spelet; först ut vinner given.' },
    knock: { name: 'Knack-rummy', desc: 'Inget läggs ut under spelet – knacka för att avsluta, lägst dödkort vinner.' },
  },
  options: {
    target: { name: 'Spelet slutar vid', values: { 100: '100 poäng', 200: '200 poäng', 500: '500 poäng' } },
    aces: { name: 'Ess i stegar', values: { low: 'Lågt (E-2-3)', high: 'Högt (D-K-E)', both: 'Lågt eller högt' } },
    rummyDouble: { name: 'Rummy fördubblar straffpoängen', values: { true: 'Ja', false: 'Nej' } },
  },
  takeDiscard: 'Ta {card}',
  meldThis: 'Lägg ut {cards}',
  layoffOn: 'Lägg till {card} på {player}s kombination',
  knockWith: 'Knacka och kasta {card}',
  stock: 'Talong',
  discardPile: 'Skräphög',
  deadwoodN: 'Dödkort {n}',
  penaltyN: 'Straff {n}',
  cardsN: '{n} kort',
  infoRound: 'Giv {n}',
  infoTarget: 'Spelet slutar vid {n} straffpoäng – lägst summa vinner',
  'infoAces.low': 'Esset är lågt i stegar (E-2-3)',
  'infoAces.high': 'Esset är högt i stegar (D-K-E)',
  'infoAces.both': 'Esset är lågt eller högt i stegar',
  pDraw: 'Dra från talongen eller ta översta kortet i skräphögen',
  pPlay: 'Lägg ut, lägg till eller kasta ett kort för att avsluta turen',
  pPlayKnock: 'Kasta ett kort – eller knacka för att avsluta given',
  pWait: 'Väntar på {player}',
  pRoundOver: 'Given är slut',
  pOver: '{player} vinner spelet!',
  colRound: 'Giv',
  colSeat: '{player}',
  total: 'Summa',
  logTake: '{player} tar {card}',
  logMeld: '{player} lägger ut {cards}',
  logLayoff: '{player} lägger till {card}',
  logOut: '{player} går ut!',
  logRummy: '{player} går rummy – dubbla straffpoäng!',
  logKnock: '{player} knackar',
  logKnockWin: '{player} knackade med {n} och vinner given',
  logKnockFail: '{player} knackade med {n} men blev slagen!',
  logBlocked: 'Talongen är slut – given är låst',
  logReshuffle: 'Skräphögen blandas till en ny talong',
  logMatch: '{player} vinner spelet',
};

export default {
  id: 'rummy',
  family: 'rummy',
  players: { min: 2, max: 6, def: 3 },
  teams: false,
  variants: VARIANTS,
  options: [
    { id: 'target', type: 'select', values: [100, 200, 500], def: 100 },
    { id: 'aces', type: 'select', values: ['low', 'high', 'both'], def: 'both' },
    { id: 'rummyDouble', type: 'bool', def: true },
  ],
  text: { en, sv },
  setup, turn, actions, check, apply, view, ai, status, nextRound,
};
