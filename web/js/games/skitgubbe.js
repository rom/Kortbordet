// Skitgubbe – the classic Swedish two-phase game. Don't be the last one
// holding cards!
//
// Phase 1 ("dragningen"): everyone holds 3 cards, the rest is the stock and
// its bottom card is shown face up: its suit will be trump. Two players duel:
// the leader plays a card, the challenger plays one; the higher rank takes
// both (suits do not matter), equal ranks bounce (stöt) and both play again.
// The winner keeps the cards face down for phase 2. Both draw back up to 3.
// The challenger then leads the next duel against the next player.
// When the stock is empty, everyone picks up the cards they won.
//
// Phase 2 ("slutspelet"): the leader plays a card; each next player must beat
// the top card (higher in the same suit, or any trump on a non-trump) or pick
// up the bottom card of the pile (option: the whole pile). When play comes
// back to a player who already has a card in the pile, the pile is discarded
// and the last player to play leads. Players who run out of cards are out;
// the last one with cards is the Skitgubbe.
import { newDeck, shuffle, nextSeat, clone, blunder, rankValue } from '../core/cards.js';
import { mergeRules, num, bool, rv, rankSeats, pickRandom } from './lib/trick.js';
import { sortHand } from '../core/cards.js';

const MAX_MOVES = 900;

const game = {
  id: 'skitgubbe',
  family: 'shedding',
  players: { min: 2, max: 6, def: 4 },
  teams: false,
  variants: [
    { id: 'classic', opts: { phase1: true, multi: false, pickup: 'bottom', rounds: 3 } },
    { id: 'simple', opts: { phase1: false, multi: false, pickup: 'bottom', rounds: 3 } },
  ],
  options: [
    { id: 'multi', type: 'bool', def: false },
    { id: 'pickup', type: 'select', values: ['bottom', 'all'], def: 'bottom' },
    { id: 'rounds', type: 'select', values: [1, 3, 5], def: 3 },
  ],

  setup({ players = 4, variant = 'classic', opts = {}, seed = 1, dealer = 0 } = {}) {
    const { variant: vid, rules } = mergeRules(game, variant, opts);
    rules.phase1 = bool(rules.phase1);
    rules.multi = bool(rules.multi);
    rules.rounds = num(rules.rounds, 3);
    if (rules.pickup !== 'all') rules.pickup = 'bottom';
    const st = {
      game: 'skitgubbe', variant: vid, rules, players, rng: (seed | 0) || 1, dealer: dealer % players,
      round: 0, scores: Array(players).fill(0), history: [], over: false,
    };
    startRound(st, []);
    return st;
  },

  turn(st) {
    return st.phase === 'duel' || st.phase === 'shed' ? st.turnSeat : null;
  },

  actions(st, seat) {
    if (st.turnSeat !== seat) return [];
    const hand = st.hands[seat];
    if (st.phase === 'duel') return hand.map((card) => ({ type: 'play', card }));
    if (st.phase !== 'shed') return [];
    if (!st.pile.length) {
      const out = hand.map((card) => ({ type: 'play', card }));
      if (st.rules.multi) {
        const by = {};
        for (const c of hand) (by[c[0]] = by[c[0]] || []).push(c);
        for (const r of Object.keys(by)) if (by[r].length > 1) {
          const cards = sortSet(by[r], st.trump);
          out.push({ type: 'play', cards, key: 'g.playSet', params: { cards } });
        }
      }
      return out;
    }
    const top = topCard(st);
    const out = hand.filter((c) => beatsTop(c, top, st.trump)).map((card) => ({ type: 'play', card }));
    if (pileCount(st) >= 2) out.push({ type: 'take', key: st.rules.pickup === 'all' ? 'g.pickAll' : 'g.pickBottom' });
    else out.push({ type: 'pass', key: 'act.pass' });
    return out;
  },

  apply(st0, seat, act) {
    const legal = game.actions(st0, seat);
    const ok = legal.some((a) => a.type === act.type && a.card === act.card &&
      JSON.stringify(a.cards || null) === JSON.stringify(act.cards || null));
    if (!ok) throw new Error('illegal action');
    const st = clone(st0);
    const ev = [];
    st.moves++;
    if (st.phase === 'duel') duelPlay(st, seat, act.card, ev);
    else if (act.type === 'take') pickUp(st, seat, ev);
    else if (act.type === 'pass') passTurn(st, seat, ev);
    else shedPlay(st, seat, act.cards || [act.card], ev);
    return { state: st, events: ev };
  },

  view(st, viewer) {
    const n = st.players;
    const order = { S: 0, H: 1, C: 2, D: 3 };
    if (st.trump) order[st.trump] = 4;
    const zones = st.hands.map((h, s) => ({
      id: 'hand' + s, kind: 'hand', seat: s,
      cards: s === viewer ? sortHand(h, { suitOrder: order }) : h.map(() => null),
    }));
    if (st.phase === 'duel' || (st.stock && st.stock.length)) {
      zones.push({ id: 'stock', kind: 'pile', at: 'left', count: st.stock.length, top: null, label: { key: 'g.stockLbl' } });
      if (st.stock.length && st.trumpCard === st.stock[0]) zones.push({ id: 'trumpcard', kind: 'pile', at: 'left', count: 1, top: st.trumpCard, label: { key: 'g.trumpLbl' } });
    }
    if (st.phase === 'duel') {
      zones.push({ id: 'trick', kind: 'trick', played: st.duel.cards.map((p) => ({ seat: p.seat, card: p.card })) });
      for (let s = 0; s < n; s++) {
        if (st.won[s].length) zones.push({ id: 'won' + s, kind: 'groups', seat: s, groups: [{ cards: Array(Math.min(st.won[s].length, 16)).fill(null), fan: 'stack', label: { key: 'g.wonN', params: { n: st.won[s].length } } }] });
      }
    } else {
      const played = [];
      for (const p of st.pile || []) for (const c of p.cards) played.push({ seat: p.seat, card: c });
      zones.push({ id: 'trick', kind: 'trick', played });
      zones.push({ id: 'discard', kind: 'pile', at: 'right', count: st.discards.length, top: null, label: { key: 'g.discardLbl' } });
    }
    const pos = (s) => st.finished.indexOf(s);
    const seats = st.hands.map((h, s) => ({
      score: st.scores[s], active: st.turnSeat === s && (st.phase === 'duel' || st.phase === 'shed'), dealer: s === st.dealer,
      out: pos(s) >= 0 || undefined,
      label: { key: st.phase === 'duel' ? 'g.lblDuel' : 'g.lblCards', params: { n: h.length, w: st.won[s].length } },
      badge: st.loser === s ? { key: 'g.badgeLoser' } : pos(s) >= 0 ? { key: 'g.badgeOut', params: { n: pos(s) + 1 } } : undefined,
    }));
    const info = [{ key: st.phase === 'duel' ? 'g.infoPhase1' : 'g.infoPhase2' }];
    if (st.trump) info.push({ key: 'g.infoTrump', params: { suit: st.trump } });
    info.push({ key: 'g.infoRound', params: { r: st.round + 1, of: st.rules.rounds } });
    if (st.phase === 'duel') info.push({ key: 'g.infoDuel', params: { player: st.duel.a, seat: st.duel.b } });
    let prompt;
    if (st.over) prompt = { key: 'g.promptOver' };
    else if (st.phase === 'roundEnd') prompt = { key: 'g.promptRoundEnd' };
    else if (viewer === st.turnSeat) {
      if (st.phase === 'duel') prompt = { key: st.duel.cards.length % 2 ? 'g.promptBeatDuel' : st.duel.cards.length ? 'g.promptBounce' : 'g.promptLeadDuel' };
      else prompt = { key: st.pile.length ? 'g.promptBeat' : 'g.promptLead' };
    }
    const cols = Array.from({ length: n }, (_, s) => ({ key: 'g.colSeat', params: { seat: s } }));
    const rows = st.history.slice(-6).map((h, i) => [st.history.length - Math.min(6, st.history.length) + i + 1, ...h]);
    rows.push(['Σ', ...st.scores]);
    return { seats, zones, trump: st.trump, info, prompt, table: { cols: [{ key: 'g.colRound' }, ...cols], rows } };
  },

  ai(st, seat, skill = 2) {
    const acts = game.actions(st, seat);
    if (acts.length === 1) return strip(acts[0]);
    if (blunder(st, skill)) {
      // a careless player plays a random card, but does not pick up voluntarily
      const plays = acts.filter((a) => a.type === 'play');
      return strip(pickRandom(st, plays.length ? plays : acts));
    }
    if (st.phase === 'duel') return { type: 'play', card: duelAI(st, seat, skill) };
    return strip(shedAI(st, seat, skill, acts));
  },

  status(st) {
    return {
      over: st.over, roundOver: st.phase === 'roundEnd' && !st.over,
      winners: st.over ? st.scores.map((v, i) => (v === Math.max(...st.scores) ? i : -1)).filter((i) => i >= 0) : [],
      scores: st.scores.slice(), ranking: rankSeats(st.scores),
    };
  },

  nextRound(st0) {
    const st = clone(st0);
    if (st.phase !== 'roundEnd' || st.over) return st;
    st.round++;
    st.dealer = nextSeat(st.dealer, st.players);
    startRound(st, []);
    return st;
  },
};

const strip = (a) => (a.cards ? { type: a.type, cards: a.cards } : a.card ? { type: a.type, card: a.card } : { type: a.type });

// ---------------------------------------------------------------- rules

const sortSet = (cards, trump) => cards.slice().sort((a, b) => (a[1] === trump) - (b[1] === trump) || a.localeCompare(b));

function startRound(st, ev) {
  const n = st.players;
  st.deck = newDeck();
  const cards = shuffle(st.deck.slice(), st);
  st.hands = Array.from({ length: n }, () => []);
  st.won = Array.from({ length: n }, () => []);
  st.finished = [];
  st.loser = null;
  st.pile = [];
  st.discards = [];
  st.moves = 0;
  st.noPlay = 0;
  st.exposed = [];
  ev.push({ type: 'shuffle' });
  if (st.rules.phase1) {
    for (let i = 0; i < 3 * n; i++) st.hands[(st.dealer + 1 + i) % n].push(cards[i]);
    st.stock = cards.slice(3 * n); // stock[0] is the bottom card, shown face up
    st.trumpCard = st.stock[0];
    st.trump = null;
    st.phase = 'duel';
    const a = nextSeat(st.dealer, n);
    st.duel = { a, b: nextSeat(a, n), cards: [] };
    st.turnSeat = a;
    st.lastWinner = a;
    ev.push({ type: 'flip', card: st.trumpCard, zone: 'trumpcard' });
  } else {
    cards.forEach((c, i) => st.hands[(st.dealer + 1 + i) % n].push(c));
    st.stock = [];
    st.trumpCard = cards[cards.length - 1];
    st.trump = st.trumpCard[1];
    st.exposed = [st.trumpCard];
    ev.push({ type: 'flip', card: st.trumpCard, zone: 'hand' + ((st.dealer + cards.length) % n) });
    st.duel = null;
    beginShed(st, nextSeat(st.dealer, n), ev);
  }
  for (let s = 0; s < n; s++) ev.push({ type: 'deal', seat: s, count: st.hands[s].length });
}

function draw(st, seat, ev) {
  while (st.hands[seat].length < 3 && st.stock.length) {
    const c = st.stock.pop();
    st.hands[seat].push(c);
    ev.push({ type: 'draw', seat, from: 'stock', ...(c === st.trumpCard ? { card: c } : {}) });
  }
}

function duelPlay(st, seat, card, ev) {
  const d = st.duel;
  st.hands[seat].splice(st.hands[seat].indexOf(card), 1);
  d.cards.push({ seat, card });
  ev.push({ type: 'play', seat, card, to: 'trick' });
  if (d.cards.length % 2 === 1) {
    st.turnSeat = d.b;
    if (!st.hands[d.b].length) draw1(st, d.b, ev);
    if (!st.hands[d.b].length) return endDuel(st, seat, ev);
    return;
  }
  const x = d.cards[d.cards.length - 2].card;
  const y = card;
  if (rankValue(y) === rankValue(x)) {
    ev.push({ type: 'msg', key: 'g.msgBounce' });
    ev.push({ type: 'mood', seat: d.a, mood: 'surprised' });
    st.turnSeat = d.a;
    if (!st.hands[d.a].length) draw1(st, d.a, ev);
    if (!st.hands[d.a].length) return endDuel(st, seat, ev);
    return;
  }
  endDuel(st, rankValue(y) > rankValue(x) ? d.b : d.a, ev);
}

function draw1(st, seat, ev) {
  if (st.stock.length) {
    const c = st.stock.pop();
    st.hands[seat].push(c);
    ev.push({ type: 'draw', seat, from: 'stock', ...(c === st.trumpCard ? { card: c } : {}) });
  }
}

function endDuel(st, win, ev) {
  const d = st.duel;
  const cards = d.cards.map((p) => p.card);
  st.won[win].push(...cards);
  ev.push({ type: 'take', seat: win, cards, from: 'trick' });
  ev.push({ type: 'msg', key: 'g.msgDuelWin', params: { player: win } });
  if (cards.some((c) => rv(c) >= 13 || c[1] === st.trumpCard[1])) ev.push({ type: 'mood', seat: win, mood: 'happy' });
  st.lastWinner = win;
  const lose = win === d.a ? d.b : d.a;
  draw(st, win, ev);
  draw(st, lose, ev);
  if (!st.stock.length) return beginPhase2(st, ev);
  const a = d.b;
  st.duel = { a, b: nextSeat(a, st.players), cards: [] };
  for (const s of [st.duel.a, st.duel.b]) draw(st, s, ev);
  st.turnSeat = a;
}

function beginPhase2(st, ev) {
  st.trump = st.trumpCard[1];
  for (let s = 0; s < st.players; s++) {
    st.hands[s].push(...st.won[s]);
    st.won[s] = [];
  }
  st.duel = null;
  ev.push({ type: 'msg', key: 'g.msgPhase2', params: { suit: st.trump } });
  beginShed(st, st.lastWinner, ev);
}

function beginShed(st, leader, ev) {
  st.phase = 'shed';
  st.pile = [];
  // players without cards are out at once
  for (let i = 0; i < st.players; i++) {
    const s = nextSeat(leader, st.players, i);
    if (!st.hands[s].length && !st.finished.includes(s)) goOut(st, s, ev);
  }
  if (checkEnd(st, ev)) return;
  st.turnSeat = st.hands[leader].length ? leader : nextActive(st, leader);
}

const isActive = (st, s) => st.hands[s].length > 0 && !st.finished.includes(s);
const active = (st) => st.hands.map((h, s) => (isActive(st, s) ? s : -1)).filter((s) => s >= 0);
function nextActive(st, seat) {
  for (let i = 1; i <= st.players; i++) {
    const s = nextSeat(seat, st.players, i);
    if (isActive(st, s)) return s;
  }
  return seat;
}

const pileCount = (st) => st.pile.reduce((a, p) => a + p.cards.length, 0);
const topCard = (st) => {
  const p = st.pile[st.pile.length - 1];
  return p.cards[p.cards.length - 1];
};

export function beatsTop(c, top, trump) {
  if (c[1] === top[1]) return rv(c) > rv(top);
  return c[1] === trump && top[1] !== trump;
}

function goOut(st, s, ev) {
  st.finished.push(s);
  ev.push({ type: 'out', seat: s });
  ev.push({ type: 'msg', key: 'g.msgOut', params: { player: s } });
  ev.push({ type: 'mood', seat: s, mood: 'happy' });
}

function shedPlay(st, seat, cards, ev) {
  for (const c of cards) {
    st.hands[seat].splice(st.hands[seat].indexOf(c), 1);
    ev.push({ type: 'play', seat, card: c, to: 'trick' });
  }
  st.exposed = st.exposed.filter((c) => !cards.includes(c));
  st.pile.push({ seat, cards: cards.slice() });
  st.noPlay = 0;
  if (!st.hands[seat].length) goOut(st, seat, ev);
  if (checkEnd(st, ev)) return;
  const nxt = nextActive(st, seat);
  if (st.pile.length > 1 && st.pile.some((p) => p.seat === nxt)) {
    // the pile has gone round: discard it, last player leads
    const all = st.pile.flatMap((p) => p.cards);
    st.discards.push(...all);
    st.pile = [];
    ev.push({ type: 'discard', seat, card: all[all.length - 1] });
    ev.push({ type: 'msg', key: 'g.msgCleared', params: { player: seat } });
    st.turnSeat = st.hands[seat].length ? seat : nxt;
  } else st.turnSeat = nxt;
  capMoves(st, ev);
}

function pickUp(st, seat, ev) {
  let taken;
  if (st.rules.pickup === 'all') {
    taken = st.pile.flatMap((p) => p.cards);
    st.pile = [];
  } else {
    const bottom = st.pile[0];
    taken = [bottom.cards.shift()];
    if (!bottom.cards.length) st.pile.shift();
  }
  st.hands[seat].push(...taken);
  ev.push({ type: 'take', seat, cards: taken, from: 'trick' });
  ev.push({ type: 'msg', key: 'g.msgPickUp', params: { player: seat, n: taken.length } });
  if (taken.length >= 3) ev.push({ type: 'mood', seat, mood: 'angry' });
  afterNoPlay(st, seat, ev);
}

function passTurn(st, seat, ev) {
  ev.push({ type: 'pass', seat });
  afterNoPlay(st, seat, ev);
}

// after a pass or a pickup: if play has come round to a player who already
// has cards in the pile, nobody else could beat it – clear the pile and let
// the player of the top card lead again.
function afterNoPlay(st, seat, ev) {
  const nxt = nextActive(st, seat);
  st.noPlay = (st.noPlay || 0) + 1;
  const top = st.pile.length ? st.pile[st.pile.length - 1].seat : -1;
  const others = active(st).filter((s) => s !== top).length;
  if (st.pile.length && (st.pile.some((p) => p.seat === nxt) || st.noPlay >= others)) {
    const all = st.pile.flatMap((p) => p.cards);
    st.discards.push(...all);
    st.pile = [];
    st.noPlay = 0;
    ev.push({ type: 'discard', seat: top, card: all[all.length - 1] });
    const lead = isActive(st, top) ? top : nxt;
    ev.push({ type: 'msg', key: 'g.msgCleared', params: { player: lead } });
    st.turnSeat = lead;
  } else st.turnSeat = nxt;
  capMoves(st, ev);
}

function capMoves(st, ev) {
  if (st.phase !== 'shed' || st.moves < MAX_MOVES) return;
  // safety valve: rank the remaining players by cards held
  const rest = active(st).sort((a, b) => st.hands[a].length - st.hands[b].length || a - b);
  for (const s of rest.slice(0, -1)) goOut(st, s, ev);
  checkEnd(st, ev);
}

function checkEnd(st, ev) {
  const act = active(st);
  if (act.length > 1) return false;
  const n = st.players;
  const loser = act.length ? act[0] : st.finished[st.finished.length - 1];
  if (act.length) st.finished.push(loser);
  st.loser = loser;
  // points: first out n-1 … skitgubbe 0
  const delta = Array(n).fill(0);
  st.finished.forEach((s, i) => (delta[s] = n - 1 - i));
  delta[loser] = 0;
  for (let s = 0; s < n; s++) {
    st.scores[s] += delta[s];
    ev.push({ type: 'score', seat: s, delta: delta[s] });
  }
  st.history.push(delta);
  ev.push({ type: 'msg', key: 'g.msgLoser', params: { player: loser } });
  ev.push({ type: 'mood', seat: loser, mood: 'angry' });
  ev.push({ type: 'round', scores: st.scores.slice() });
  st.phase = 'roundEnd';
  st.turnSeat = null;
  if (st.round + 1 >= st.rules.rounds) {
    const best = Math.max(...st.scores);
    const seats = st.scores.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0);
    st.over = true;
    st.phase = 'over';
    ev.push({ type: 'win', seats });
    ev.push({ type: 'msg', key: 'g.msgWins', params: { player: seats[0] } });
  }
  return true;
}

// ---------------------------------------------------------------- AI

function duelAI(st, seat, skill) {
  const hand = st.hands[seat];
  const trumpS = st.trumpCard[1];
  const val = (c) => rv(c) + (c[1] === trumpS ? 9 : 0);
  const d = st.duel;
  const cheapest = (cs) => cs.reduce((a, b) => (val(b) < val(a) ? b : a));
  if (d.cards.length % 2 === 0) {
    // leading (or bouncing): lead the least valuable card
    return cheapest(hand);
  }
  const x = d.cards[d.cards.length - 1].card;
  const potVal = d.cards.reduce((a, p) => a + val(p.card), 0);
  const beat = hand.filter((c) => rv(c) > rv(x));
  const equal = hand.filter((c) => rv(c) === rv(x));
  if (beat.length) {
    const c = cheapest(beat);
    // worth winning? good pot, or cheap to win
    if (skill < 2 || potVal >= 12 || val(c) <= 10 || val(c) - potVal < 4) return c;
  }
  if (equal.length && skill >= 3 && val(cheapest(equal)) <= 10) return cheapest(equal);
  return cheapest(hand);
}

function shedAI(st, seat, skill, acts) {
  const hand = st.hands[seat];
  const trump = st.trump;
  const val = (c) => rv(c) + (c[1] === trump ? 13 : 0);
  const plays = acts.filter((a) => a.type === 'play');
  if (!st.pile.length) {
    // lead: prefer shedding sets, then the lowest non-trump card of a long suit
    const sets = plays.filter((a) => a.cards);
    if (sets.length && skill >= 2) {
      const best = sets.reduce((a, b) => (val(b.cards[0]) < val(a.cards[0]) ? b : a));
      if (val(best.cards[0]) <= 11) return best;
    }
    const len = (s) => hand.filter((c) => c[1] === s).length;
    return plays.filter((a) => a.card).reduce((a, b) => {
      const va = val(a.card) - (skill >= 3 ? len(a.card[1]) * 0.6 : 0);
      const vb = val(b.card) - (skill >= 3 ? len(b.card[1]) * 0.6 : 0);
      return vb < va ? b : a;
    });
  }
  const noPlay = acts.find((a) => a.type === 'take' || a.type === 'pass');
  if (!plays.length) return noPlay;
  const top = topCard(st);
  const best = plays.reduce((a, b) => (val(b.card) < val(a.card) ? b : a));
  if (skill >= 3 && best.card[1] === trump && top[1] !== trump && rv(best.card) >= 13 && hand.length > 5 && st.pile.length === 1 && rv(top) <= 8) {
    return noPlay;
  }
  return best;
}

// ---------------------------------------------------------------- text

const EN = {
  name: 'Skitgubbe',
  short: 'Collect good cards, then get rid of them – don\'t be the last!',
  rules: [
    '## Goal',
    'Skitgubbe ("dirty old man") is a classic Swedish game in two phases. In the first you collect cards, in the second you try to get rid of all of them. The last player left holding cards is the **Skitgubbe** and loses the round.',
    '## Phase 1 – collecting',
    '- Each player gets 3 cards, the rest is the stock. The bottom card of the stock is shown face up: its **suit becomes trump** in phase 2.',
    '- Two players **duel**: the leader plays a card face up, the challenger (next player) plays a card. The **higher rank** wins both cards – suits do not matter.',
    '- **Equal ranks bounce** (stöt): both play another card, and the winner of the next comparison takes all the cards.',
    '- The winner keeps the won cards face down for phase 2. Both players draw back up to three cards.',
    '- The challenger then leads the next duel against the player on their left.',
    '- When the stock is empty, phase 1 ends and everybody picks up the cards they have won.',
    '## Phase 2 – getting rid of cards',
    '- The winner of the last duel leads any card.',
    '- The next player must **beat** the top card: a higher card of the same suit, or any trump if the top card is not a trump. A trump can only be beaten by a higher trump.',
    '- A player who cannot (or does not want to) beat must **pick up** the bottom card of the pile (or the whole pile, with that option), and the next player continues. If the pile only holds the card that was led, you simply pass.',
    '- If nobody beats the top card during a whole round, the pile is cleared and the player of the top card leads again (the next player, if that player is out).',
    '- When play comes back to a player who already has a card in the pile, the pile is cleared and the last player to play leads again.',
    '- A player with no cards left is out. The last one with cards is the Skitgubbe.',
    '## Variants and options',
    '- **Classic**: both phases as above.',
    '- **Simple**: no phase 1. All cards are dealt and the suit of the last card dealt is trump.',
    '- **Play sets**: when leading you may play several cards of the same rank at once.',
    '## Scoring',
    'Players score by finishing position: the first out gets one point less than the number of players, the next one less, and the Skitgubbe gets nothing. After the chosen number of rounds the highest total wins.',
    '## Tips',
    '- In phase 1 try to win trumps and aces; let the opponent have your low cards.',
    '- In phase 2 save your high trumps for when you really need them.',
  ],
  variants: {
    classic: { name: 'Classic', desc: 'Two phases: collect cards in duels, then shed them. Trump from the bottom of the stock.' },
    simple: { name: 'Simple', desc: 'Only the shedding phase: all cards are dealt, the last card dealt shows trump.' },
  },
  options: {
    multi: { name: 'Play sets', values: { true: 'Lead several cards of a rank', false: 'One card at a time' } },
    pickup: { name: 'When you cannot beat', values: { bottom: 'Pick up the bottom card', all: 'Pick up the whole pile' } },
    rounds: { name: 'Rounds', values: { 1: '1 round', 3: '3 rounds', 5: '5 rounds' } },
  },
  playSet: 'Play {cards}',
  pickBottom: 'Pick up', pickAll: 'Pick up the pile',
  stockLbl: 'Stock', trumpLbl: 'Trump', discardLbl: 'Cleared',
  wonN: '{n} won',
  lblDuel: '{n} in hand · {w} won', lblCards: '{n} cards',
  badgeLoser: 'Skitgubbe!', badgeOut: 'Out #{n}',
  infoPhase1: 'Phase 1 – duels for cards',
  infoPhase2: 'Phase 2 – get rid of your cards',
  infoTrump: 'Trump: {suit}',
  infoRound: 'Round {r} of {of}',
  infoDuel: 'Duel: {player} vs {seat}',
  promptLeadDuel: 'Lead a card to the duel',
  promptBeatDuel: 'Play a higher card to win the duel',
  promptBounce: 'Bounce! Play another card',
  promptLead: 'Your lead – play any card',
  promptBeat: 'Beat the top card or pick up',
  promptRoundEnd: 'The round is over',
  promptOver: 'Game over',
  colRound: '#', colSeat: '{seat}',
  msgBounce: 'Bounce! Play again',
  msgDuelWin: '{player} wins the duel',
  msgPhase2: 'The stock is empty – phase 2 begins. Trump is {suit}',
  msgOut: '{player} is out of cards!',
  msgCleared: 'The pile is cleared – {player} leads',
  msgPickUp: '{player} picks up {n}',
  msgLoser: '{player} is the Skitgubbe!',
  msgWins: '{player} wins the game',
};

const SV = {
  name: 'Skitgubbe',
  short: 'Samla bra kort, gör dig sedan av med dem – bli inte sist!',
  rules: [
    '## Mål',
    'Skitgubbe är ett klassiskt svenskt kortspel i två faser. I den första samlar man kort, i den andra försöker man bli av med alla. Den som sist sitter kvar med kort är **Skitgubbe** och förlorar omgången.',
    '## Fas 1 – dragningen',
    '- Varje spelare får 3 kort, resten är talongen. Talongens understa kort visas uppvänt: dess **färg blir trumf** i fas 2.',
    '- Två spelare **duellerar**: den som spelar ut lägger ett kort, utmanaren (nästa spelare) lägger ett kort. **Högst valör** tar båda korten – färgen spelar ingen roll.',
    '- **Lika valörer stöter**: båda lägger ett nytt kort, och vinnaren av nästa jämförelse tar alla korten.',
    '- Vinnaren lägger de vunna korten med baksidan upp till fas 2. Båda drar upp till tre kort igen.',
    '- Utmanaren spelar sedan ut i nästa duell mot spelaren till vänster.',
    '- När talongen är slut är fas 1 över och alla tar upp korten de vunnit.',
    '## Fas 2 – slutspelet',
    '- Vinnaren av den sista duellen spelar ut valfritt kort.',
    '- Nästa spelare måste **sticka över** det översta kortet: ett högre kort i samma färg, eller valfri trumf om det översta kortet inte är trumf. Trumf kan bara sticks av högre trumf.',
    '- Den som inte kan (eller vill) sticka över måste **ta upp** det understa kortet i högen (eller hela högen, med det tillvalet), och nästa spelare fortsätter. Ligger bara det utspelade kortet i högen står man över.',
    '- Om ingen sticker över det översta kortet under ett helt varv läggs högen undan och den som lade kortet spelar ut igen (nästa spelare, om den har gått ut).',
    '- När turen kommer tillbaka till någon som redan har ett kort i högen läggs högen åt sidan och den som spelade sist spelar ut igen.',
    '- Den som blir av med alla kort går ut. Den sista som har kort kvar är Skitgubbe.',
    '## Varianter och tillval',
    '- **Klassisk**: båda faserna enligt ovan.',
    '- **Enkel**: ingen fas 1. Alla kort delas ut och färgen på det sista utdelade kortet är trumf.',
    '- **Spela flera**: när du spelar ut får du lägga flera kort av samma valör på en gång.',
    '## Poäng',
    'Poäng ges efter placering: den som går ut först får ett poäng mindre än antalet spelare, nästa ett mindre, och Skitgubben får inget. Efter valt antal omgångar vinner den med högst summa.',
    '## Tips',
    '- I fas 1: försök vinna trumf och ess; låt motståndaren få dina låga kort.',
    '- I fas 2: spara dina höga trumf tills du verkligen behöver dem.',
  ],
  variants: {
    classic: { name: 'Klassisk', desc: 'Två faser: samla kort i dueller, gör dig sedan av med dem. Trumf från talongens botten.' },
    simple: { name: 'Enkel', desc: 'Bara slutspelet: alla kort delas ut, det sista utdelade kortet visar trumf.' },
  },
  options: {
    multi: { name: 'Spela flera', values: { true: 'Spela ut flera kort av samma valör', false: 'Ett kort i taget' } },
    pickup: { name: 'När du inte kan sticka över', values: { bottom: 'Ta upp understa kortet', all: 'Ta upp hela högen' } },
    rounds: { name: 'Omgångar', values: { 1: '1 omgång', 3: '3 omgångar', 5: '5 omgångar' } },
  },
  playSet: 'Spela {cards}',
  pickBottom: 'Ta upp', pickAll: 'Ta upp högen',
  stockLbl: 'Talong', trumpLbl: 'Trumf', discardLbl: 'Avlagt',
  wonN: '{n} vunna',
  lblDuel: '{n} på hand · {w} vunna', lblCards: '{n} kort',
  badgeLoser: 'Skitgubbe!', badgeOut: 'Ute #{n}',
  infoPhase1: 'Fas 1 – dueller om korten',
  infoPhase2: 'Fas 2 – bli av med dina kort',
  infoTrump: 'Trumf: {suit}',
  infoRound: 'Omgång {r} av {of}',
  infoDuel: 'Duell: {player} mot {seat}',
  promptLeadDuel: 'Spela ut ett kort till duellen',
  promptBeatDuel: 'Lägg ett högre kort för att vinna duellen',
  promptBounce: 'Stöt! Lägg ett nytt kort',
  promptLead: 'Din tur att spela ut valfritt kort',
  promptBeat: 'Sticka över det översta kortet eller ta upp',
  promptRoundEnd: 'Omgången är slut',
  promptOver: 'Spelet är slut',
  colRound: '#', colSeat: '{seat}',
  msgBounce: 'Stöt! Spela igen',
  msgDuelWin: '{player} vinner duellen',
  msgPhase2: 'Talongen är slut – slutspelet börjar. Trumf är {suit}',
  msgOut: '{player} har gått ut!',
  msgCleared: 'Högen läggs undan – {player} spelar ut',
  msgPickUp: '{player} tar upp {n}',
  msgLoser: '{player} är Skitgubbe!',
  msgWins: '{player} vinner spelet',
};

game.text = { en: EN, sv: SV };
export default game;
