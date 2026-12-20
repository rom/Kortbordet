// Hearts / Hjärter – avoid hearts and the queen of spades.
import { newDeck, shuffle, nextSeat, clone, blunder, rand } from '../core/cards.js';
import {
  mergeRules, num, bool, followCards, winnerOf, lowest, highest, rv, handZones, trickZone, wonZone,
  scoreTable, seatCols, rankSeats, sampleDeal, heuristicCard, mcChoose, noteVoid, unseenFor, pickRandom,
} from './lib/trick.js';

const REMOVE = ['2D', '2C', '3D', '2S', '3C', '3S'];
const MOODS_BAD = ['sad', 'angry'];

const game = {
  id: 'hearts',
  family: 'trick',
  players: { min: 3, max: 6, def: 4 },
  teams: false,
  variants: [
    { id: 'classic', opts: { target: 100, passing: true, cycle: 'standard', moon: 'others', queenBreaks: false, jd: false, maria: false, firstLead: 'club', firstTrickPoints: false } },
    { id: 'omnibus', opts: { target: 100, passing: true, cycle: 'standard', moon: 'others', queenBreaks: false, jd: true, maria: false, firstLead: 'club', firstTrickPoints: false } },
    { id: 'blackmaria', opts: { target: 100, passing: true, cycle: 'right', moon: 'others', queenBreaks: false, jd: false, maria: true, firstLead: 'club', firstTrickPoints: false } },
    { id: 'swedish', opts: { target: 50, passing: false, cycle: 'standard', moon: 'others', queenBreaks: false, jd: false, maria: false, firstLead: 'left', firstTrickPoints: true } },
  ],
  options: [
    { id: 'target', type: 'select', values: [50, 100, 150], def: 100 },
    { id: 'passing', type: 'bool', def: true },
    { id: 'moon', type: 'select', values: ['others', 'self'], def: 'others' },
    { id: 'queenBreaks', type: 'bool', def: false },
  ],

  setup({ players = 4, variant = 'classic', opts = {}, seed = 1, dealer = 0 } = {}) {
    const { variant: vid, rules } = mergeRules(game, variant, opts);
    rules.target = num(rules.target, 100);
    rules.passing = bool(rules.passing);
    rules.queenBreaks = bool(rules.queenBreaks);
    const st = {
      game: 'hearts', variant: vid, rules, players, rng: (seed | 0) || 1, dealer: dealer % players,
      hand: 0, scores: Array(players).fill(0), history: [], phase: 'play', over: false,
    };
    startHand(st, []);
    return st;
  },

  turn(st) {
    if (st.phase === 'pass') return st.pending.map((p, s) => (p ? null : s)).filter((s) => s !== null);
    if (st.phase === 'play') return st.turnSeat;
    return null;
  },

  actions(st, seat) {
    if (st.phase === 'pass') return st.pending[seat] ? [] : [{ type: 'pass', pick: { min: 3, max: 3 }, key: 'g.passCards_' + dirKey(st) }];
    if (st.phase !== 'play' || st.turnSeat !== seat) return [];
    return legalCards(st, seat).map((card) => ({ type: 'play', card }));
  },

  check(st, seat, act) {
    if (st.phase !== 'pass' || st.pending[seat] || act.type !== 'pass' || !Array.isArray(act.cards)) return false;
    if (act.cards.length !== 3 || new Set(act.cards).size !== 3) return false;
    return act.cards.every((c) => st.hands[seat].includes(c));
  },

  apply(st0, seat, act) {
    const st = clone(st0);
    const ev = [];
    if (st.phase === 'pass') {
      if (!game.check(st0, seat, act)) throw new Error('illegal pass');
      for (const c of act.cards) st.hands[seat].splice(st.hands[seat].indexOf(c), 1);
      st.pending[seat] = act.cards.slice();
      ev.push({ type: 'pass', seat });
      if (st.pending.every(Boolean)) finishPass(st, ev);
      return { state: st, events: ev };
    }
    if (st.phase !== 'play' || st.turnSeat !== seat || act.type !== 'play' || !legalCards(st, seat).includes(act.card)) throw new Error('illegal action');
    playCard(st, seat, act.card, ev);
    return { state: st, events: ev };
  },

  view(st, viewer) {
    const n = st.players;
    const r = st.rules;
    const zones = handZones(st.hands, viewer, null);
    if (st.phase === 'pass' && viewer >= 0 && st.pending[viewer]) zones.push({ id: 'passed', kind: 'groups', seat: viewer, groups: [{ cards: st.pending[viewer].slice(), fan: 'row', label: { key: 'g.passedLbl' } }] });
    zones.push(trickZone(st.trick));
    for (let s = 0; s < n; s++) {
      const pen = st.won[s].filter((c) => penalty(r, c) !== 0);
      zones.push(wonZone(s, st.tricks[s], pen));
    }
    const turn = game.turn(st);
    const active = (s) => (Array.isArray(turn) ? turn.includes(s) : turn === s);
    const seats = st.scores.map((score, s) => ({
      score, active: active(s), dealer: s === st.dealer,
      label: { key: 'g.lblHand', params: { n: handPoints(st, s) } },
    }));
    const info = [{ key: 'g.infoTarget', params: { n: r.target } }];
    if (r.passing && r.cycle !== 'none') info.push({ key: 'g.infoPass_' + dirKey(st) });
    info.push({ key: st.broken ? 'g.infoBroken' : 'g.infoNotBroken' });
    if (r.jd) info.push({ key: 'g.infoJD' });
    let prompt;
    if (st.over) prompt = { key: 'g.promptOver' };
    else if (st.phase === 'pass' && viewer >= 0) prompt = st.pending[viewer] ? { key: 'g.promptWaitPass' } : { key: 'g.promptPass_' + dirKey(st) };
    else if (st.phase === 'play' && viewer === st.turnSeat) prompt = { key: st.trick.length ? 'g.promptFollow' : 'g.promptLead' };
    else if (st.phase === 'roundEnd') prompt = { key: 'g.promptRoundEnd' };
    return { seats, zones, trump: null, info, prompt, table: scoreTable(seatCols(n), st.history, st.scores) };
  },

  ai(st, seat, skill = 2) {
    if (st.phase === 'pass') return { type: 'pass', cards: choosePass(st, seat, skill) };
    const legal = legalCards(st, seat);
    if (legal.length === 1) return { type: 'play', card: legal[0] };
    if (blunder(st, skill)) return { type: 'play', card: pickRandom(st, legal) };
    if (skill >= 4) return { type: 'play', card: mcPlay(st, seat, legal, skill === 5 ? 40 : 18) };
    return { type: 'play', card: heuristicPlay(st, seat, legal, skill) };
  },

  status(st) {
    const ranking = rankSeats(st.scores, true);
    const best = Math.min(...st.scores);
    return {
      over: st.over, roundOver: st.phase === 'roundEnd' && !st.over,
      winners: st.over ? st.scores.map((s, i) => (s === best ? i : -1)).filter((i) => i >= 0) : [],
      scores: st.scores.slice(), ranking,
    };
  },

  nextRound(st0) {
    const st = clone(st0);
    if (st.phase !== 'roundEnd' || st.over) return st;
    st.hand++;
    st.dealer = nextSeat(st.dealer, st.players);
    startHand(st, []);
    return st;
  },
};

// ---------------------------------------------------------------- rules

function deckFor(n) {
  const rm = new Set(REMOVE.slice(0, 52 % n));
  return newDeck().filter((c) => !rm.has(c));
}

function penalty(r, c) {
  if (c[1] === 'H') return 1;
  if (c === 'QS') return 13;
  if (r.maria && c === 'KS') return 10;
  if (r.maria && c === 'AS') return 7;
  if (r.jd && c === 'JD') return -10;
  return 0;
}
const totalPositive = (r) => 13 + 13 + (r.maria ? 17 : 0);

function passDir(st) {
  const r = st.rules;
  if (!r.passing) return 'hold';
  if (r.cycle === 'right') return 'right';
  const cyc = st.players === 4 ? ['left', 'right', 'across', 'hold'] : ['left', 'right', 'hold'];
  return cyc[st.hand % cyc.length];
}
const dirKey = (st) => passDir(st);
function passTarget(st, seat) {
  const d = passDir(st);
  const n = st.players;
  return d === 'left' ? nextSeat(seat, n, 1) : d === 'right' ? nextSeat(seat, n, -1) : nextSeat(seat, n, 2);
}

function startHand(st, ev) {
  const n = st.players;
  st.deck = deckFor(n);
  const cards = shuffle(st.deck.slice(), st);
  st.hands = Array.from({ length: n }, () => []);
  cards.forEach((c, i) => st.hands[(st.dealer + 1 + i) % n].push(c));
  st.trick = [];
  st.played = [];
  st.won = Array.from({ length: n }, () => []);
  st.tricks = Array(n).fill(0);
  st.voids = Array.from({ length: n }, () => ({}));
  st.broken = false;
  st.trickNo = 0;
  st.passInfo = null;
  st.lastTrick = null;
  ev.push({ type: 'shuffle' });
  for (let s = 0; s < n; s++) ev.push({ type: 'deal', seat: s, count: st.hands[s].length });
  if (passDir(st) !== 'hold') {
    st.phase = 'pass';
    st.pending = Array(n).fill(null);
    st.turnSeat = null;
  } else beginPlay(st);
}

function lowClub(st) {
  for (const r of '23456789TJQKA') if (st.deck.includes(r + 'C')) return r + 'C';
  return null;
}

function beginPlay(st) {
  st.phase = 'play';
  st.pending = null;
  if (st.rules.firstLead === 'club') {
    const lc = lowClub(st);
    st.turnSeat = st.hands.findIndex((h) => h.includes(lc));
  } else st.turnSeat = nextSeat(st.dealer, st.players);
  st.leader = st.turnSeat;
}

function finishPass(st, ev) {
  const n = st.players;
  st.passInfo = [];
  for (let s = 0; s < n; s++) {
    const to = passTarget(st, s);
    st.hands[to].push(...st.pending[s]);
    st.passInfo[s] = { to, cards: st.pending[s] };
    ev.push({ type: 'take', seat: to, cards: st.pending[s].map(() => null), from: 'hand' + s });
  }
  ev.push({ type: 'msg', key: 'g.msgPassed_' + dirKey(st) });
  beginPlay(st);
}

function legalCards(st, seat) {
  const r = st.rules;
  const hand = st.hands[seat];
  const first = st.trickNo === 0;
  if (!st.trick.length) {
    if (first && r.firstLead === 'club') {
      const lc = lowClub(st);
      if (hand.includes(lc)) return [lc];
    }
    if (!st.broken) {
      const nh = hand.filter((c) => c[1] !== 'H');
      if (nh.length) return nh;
    }
    return hand.slice();
  }
  let f = followCards(hand, st.trick);
  if (first && !r.firstTrickPoints) {
    const clean = f.filter((c) => penalty(r, c) <= 0);
    if (clean.length) f = clean;
  }
  return f;
}

function playCard(st, seat, card, ev) {
  const r = st.rules;
  noteVoid(st.voids, seat, st.trick, card);
  st.hands[seat].splice(st.hands[seat].indexOf(card), 1);
  st.trick.push({ seat, card });
  st.played.push(card);
  ev.push({ type: 'play', seat, card, to: 'trick' });
  if (!st.broken && (card[1] === 'H' || (r.queenBreaks && card === 'QS'))) {
    st.broken = true;
    ev.push({ type: 'msg', key: 'g.msgBroken' });
  }
  if (st.trick.length < st.players) {
    st.turnSeat = nextSeat(seat, st.players);
    return;
  }
  const win = st.trick[winnerOf(st.trick, null)].seat;
  const cards = st.trick.map((p) => p.card);
  st.won[win].push(...cards);
  st.tricks[win]++;
  st.lastTrick = st.trick;
  st.trick = [];
  st.trickNo++;
  ev.push({ type: 'trick', winner: win, cards });
  ev.push({ type: 'take', seat: win, cards, from: 'trick' });
  ev.push({ type: 'msg', key: 'g.msgTakes', params: { player: win } });
  if (cards.includes('QS')) {
    ev.push({ type: 'msg', key: 'g.msgQueen', params: { player: win } });
    ev.push({ type: 'mood', seat: win, mood: MOODS_BAD[st.hand % 2] });
    const giver = st.lastTrick.find((p) => p.card === 'QS').seat;
    if (giver !== win) ev.push({ type: 'mood', seat: giver, mood: 'smug' });
  } else if (r.jd && cards.includes('JD')) ev.push({ type: 'mood', seat: win, mood: 'happy' });
  else if (cards.filter((c) => c[1] === 'H').length >= 3) ev.push({ type: 'mood', seat: win, mood: 'sad' });
  st.turnSeat = win;
  if (st.hands.every((h) => h.length === 0)) scoreHand(st, ev);
}

function handPoints(st, s) {
  return st.won[s].reduce((a, c) => a + penalty(st.rules, c), 0);
}

function scoreHand(st, ev) {
  const r = st.rules;
  const n = st.players;
  const pos = st.won.map((w) => w.reduce((a, c) => a + Math.max(0, penalty(r, c)), 0));
  const neg = st.won.map((w) => w.reduce((a, c) => a + Math.min(0, penalty(r, c)), 0));
  const tot = totalPositive(r);
  const shooter = pos.findIndex((p) => p === tot);
  const delta = pos.map((p, s) => p + neg[s]);
  if (shooter >= 0) {
    for (let s = 0; s < n; s++) {
      if (r.moon === 'self') delta[s] = s === shooter ? -tot + neg[s] : neg[s];
      else delta[s] = s === shooter ? neg[s] : tot + neg[s];
    }
    ev.push({ type: 'msg', key: 'g.msgMoon', params: { player: shooter } });
    ev.push({ type: 'mood', seat: shooter, mood: 'smug' });
    for (let s = 0; s < n; s++) if (s !== shooter) ev.push({ type: 'mood', seat: s, mood: 'surprised' });
  }
  for (let s = 0; s < n; s++) {
    st.scores[s] += delta[s];
    ev.push({ type: 'score', seat: s, delta: delta[s] });
  }
  st.history.push(delta);
  ev.push({ type: 'round', scores: st.scores.slice() });
  st.phase = 'roundEnd';
  st.turnSeat = null;
  if (Math.max(...st.scores) >= r.target) {
    const best = Math.min(...st.scores);
    const winners = st.scores.map((s, i) => (s === best ? i : -1)).filter((i) => i >= 0);
    // a tie for the lowest score continues the game
    if (winners.length === 1) {
      st.over = true;
      st.phase = 'over';
      ev.push({ type: 'win', seats: winners });
      ev.push({ type: 'msg', key: 'g.msgWins', params: { player: winners[0] } });
      ev.push({ type: 'mood', seat: winners[0], mood: 'happy' });
    }
  }
}

// ---------------------------------------------------------------- AI

function choosePass(st, seat, skill) {
  const r = st.rules;
  const hand = st.hands[seat];
  if (skill <= 1 && rand(st) < (skill === 0 ? 0.7 : 0.4)) return shuffle(hand.slice(), st).slice(0, 3);
  const cnt = (s) => hand.filter((c) => c[1] === s).length;
  const spades = cnt('S');
  const hasQ = hand.includes('QS');
  const lowSpades = hand.filter((c) => c[1] === 'S' && rv(c) < 12).length;
  const dang = (c) => {
    const v = rv(c);
    if (c === 'QS') return lowSpades >= 4 ? 5 : 100;
    if (c === 'KS' || c === 'AS') return (r.maria ? 60 : 0) + (lowSpades >= 4 ? 4 : hasQ || spades < 4 ? 70 : 20);
    if (r.jd && c === 'JD') return -50;
    if (c[1] === 'S' && v < 12) return -10;
    let d = v * 2;
    if (c[1] === 'H') d += v >= 10 ? 14 : 4;
    const k = cnt(c[1]);
    if (skill >= 2 && k <= 2 && c[1] !== 'S') d += 18 - k * 4; // help voiding short suits
    if (c === '2C') d -= 6;
    return d;
  };
  return hand.slice().sort((a, b) => dang(b) - dang(a)).slice(0, 3);
}

function heuristicPlay(st, seat, legal, skill) {
  const r = st.rules;
  const pts = (c) => penalty(r, c);
  const playedSet = new Set(st.played);
  const qOut = !playedSet.has('QS') && !st.hands[seat].includes('QS');
  if (!st.trick.length && skill >= 2) {
    // smoke out the queen with low spades
    const lowS = legal.filter((c) => c[1] === 'S' && rv(c) < 12);
    if (qOut && lowS.length) return highest(lowS);
    const noHighS = legal.filter((c) => !(c[1] === 'S' && rv(c) >= 12 && qOut));
    const safe = noHighS.filter((c) => pts(c) <= 0);
    if (safe.length) {
      // lead the lowest card of the suit with the lowest card, prefer short suits
      return safe.reduce((a, b) => (rv(b) - shortBonus(st, seat, b) < rv(a) - shortBonus(st, seat, a) ? b : a));
    }
  }
  if (st.trick.length) {
    const lastToPlay = st.trick.length === st.players - 1;
    const trickPts = st.trick.reduce((a, p) => a + pts(p.card), 0);
    const following = legal.every((c) => c[1] === st.trick[0].card[1]);
    if (following && lastToPlay && trickPts <= 0 && skill >= 2) {
      // nothing to lose: take it with the highest safe card
      const safe = legal.filter((c) => pts(c) <= 0 && c !== 'QS');
      if (safe.length) return highest(safe);
    }
    if (following && st.trick[0].card[1] === 'S' && legal.includes('QS')) {
      const wc = st.trick[winnerOf(st.trick, null)].card;
      if (rv(wc) > 12) return 'QS';
    }
  }
  return heuristicCard(legal, { trick: st.trick, seat, n: st.players, trump: null, want: false, partner: -1, pts });
}
const shortBonus = (st, seat, c) => (13 - st.hands[seat].filter((x) => x[1] === c[1]).length) * 0.3;

function mcPlay(st, seat, legal, samples) {
  const r = st.rules;
  const n = st.players;
  const pts = (c) => penalty(r, c);
  const fixed = {};
  const known = [];
  if (st.passInfo && st.passInfo[seat]) {
    const { to, cards } = st.passInfo[seat];
    const still = cards.filter((c) => !st.played.includes(c));
    if (still.length) { fixed[to] = still; known.push(...still); }
  }
  const unseen = unseenFor(st.deck, st.hands[seat], st.played, known);
  const sizes = st.hands.map((h) => h.length);
  const base = {
    n, trump: null, broken: st.broken, turn: seat, trick: st.trick.slice(),
    tricks: st.tricks.slice(), pts: st.won.map((w) => w.reduce((a, c) => a + pts(c), 0)),
    pos: st.won.map((w) => w.reduce((a, c) => a + Math.max(0, pts(c)), 0)),
  };
  const tot = totalPositive(r);
  const ctx = { wants: () => false, pts, noLead: 'H', breaks: (c) => r.queenBreaks && c === 'QS' };
  const evaluate = (w) => {
    const sh = w.pos.findIndex((p) => p === tot);
    const d = w.pts.map((p, s) => {
      if (sh < 0) return p;
      const neg = p - w.pos[s];
      if (r.moon === 'self') return s === sh ? -tot + neg : neg;
      return s === sh ? neg : tot + neg;
    });
    let others = 0;
    for (let s = 0; s < n; s++) if (s !== seat) others += d[s];
    return others / (n - 1) - d[seat];
  };
  return mcChoose({
    legal, samples, ctx, evaluate,
    makeWorld: () => {
      const hands = sampleDeal(st, { seat, sizes, unseen, voids: st.voids, fixed });
      hands[seat] = st.hands[seat].slice();
      return { ...base, hands };
    },
  });
}

// ---------------------------------------------------------------- text

function dirTexts(dirs, tpl) {
  const o = {};
  for (const [k, t] of Object.entries(tpl)) for (const [d, w] of Object.entries(dirs)) o[k + '_' + d] = t.replace('{d}', w);
  return o;
}

const EN = {
  name: 'Hearts',
  short: 'Avoid hearts and the queen of spades',
  rules: [
    '## Goal',
    'Hearts is a trick-taking game where every player plays for themselves. Each heart you take costs **1 point** and the **queen of spades** costs **13 points**. When someone reaches the target score, the player with the **lowest** score wins.',
    '## Cards and deal',
    'A standard 52-card deck, ace high. All cards are dealt. With 3 players the 2♦ is removed, with 5 players 2♦ and 2♣, with 6 players 2♦, 2♣, 3♦ and 2♠, so that everyone gets the same number of cards.',
    '## Passing',
    'Before play each player passes three cards: first to the left, then to the right, then across (4 players), then no passing, and the cycle repeats. With 3, 5 or 6 players the cycle is left, right, hold. Pick three cards in your hand and press the pass button.',
    '## Play',
    '- The player holding the lowest club (normally 2♣) leads it to the first trick.',
    '- You must **follow suit** if you can; otherwise you may play any card.',
    '- The highest card of the suit led wins the trick, and the winner leads next. There are no trumps.',
    '- No hearts and not the queen of spades may be played on the first trick, unless you have nothing else.',
    '- Hearts may not be **led** until a heart has been played on an earlier trick ("hearts are broken"), unless you only hold hearts.',
    '## Shooting the moon',
    'If one player takes **all** the penalty cards (all hearts and the queen of spades), that player scores 0 and every other player gets 26 points instead. With the "subtract" moon rule the shooter instead subtracts 26 from their own score.',
    '## Variants',
    '- **Classic**: the rules above, game to 100.',
    '- **Omnibus**: the jack of diamonds is a bonus card worth −10 points.',
    '- **Black Maria**: the queen of spades costs 13, the king of spades 10 and the ace of spades 7. Always pass three cards to the right.',
    '- **Swedish home rules (Hjärter)**: no passing, the player to the dealer\'s left leads any card, points may be played on the first trick, game to 50.',
    '## Strategy tips',
    '- Pass high spades (A, K, Q) unless you hold many low spades to protect them.',
    '- Try to create a void so you can discard dangerous cards.',
    '- Count the cards: once the queen of spades is gone, high spades are safe.',
  ],
  variants: {
    classic: { name: 'Classic', desc: 'Pass left, right, across, hold. Q♠ = 13, hearts 1 each. Game to 100.' },
    omnibus: { name: 'Omnibus', desc: 'Classic Hearts with the J♦ as a −10 bonus card.' },
    blackmaria: { name: 'Black Maria', desc: 'Q♠ 13, K♠ 10, A♠ 7. Pass three cards to the right.' },
    swedish: { name: 'Swedish home rules', desc: 'No passing, player left of the dealer leads any card, game to 50.' },
  },
  options: {
    target: { name: 'Game ends at', values: { 50: '50 points', 100: '100 points', 150: '150 points' } },
    passing: { name: 'Pass cards', values: { true: 'On', false: 'Off' } },
    moon: { name: 'Shooting the moon', values: { others: 'Add 26 to the others', self: 'Subtract 26 from the shooter' } },
    queenBreaks: { name: 'Queen of spades breaks hearts', values: { true: 'Yes', false: 'No' } },
  },
  ...dirTexts({ left: 'to the left', right: 'to the right', across: 'across', hold: '(no passing)' },
    { passCards: 'Pass 3 cards {d}', promptPass: 'Choose three cards to pass {d}', infoPass: 'Passing {d}', msgPassed: 'Cards passed {d}' }),
  passedLbl: 'Passing',
  promptWaitPass: 'Waiting for the others to pass…',
  promptLead: 'Your lead – play a card',
  promptFollow: 'Your turn – follow suit if you can',
  promptRoundEnd: 'The hand is over',
  promptOver: 'Game over',
  lblHand: '{n} pts this hand',
  tricksN: '{n} tricks',
  infoTarget: 'Game ends at {n} points – lowest score wins',
  infoBroken: 'Hearts are broken',
  infoNotBroken: 'Hearts are not broken yet',
  infoJD: 'J♦ is worth −10',
  colRound: '#',
  colSeat: '{seat}',
  msgBroken: 'Hearts are broken!',
  msgTakes: '{player} takes the trick',
  msgQueen: '{player} got the queen of spades!',
  msgMoon: '{player} shot the moon!',
  msgWins: '{player} wins the game',
};

const SV = {
  name: 'Hjärter',
  short: 'Undvik hjärter och spader dam',
  rules: [
    '## Mål',
    'Hjärter är ett stickspel där alla spelar för sig själva. Varje hjärter du tar kostar **1 poäng** och **spader dam** kostar **13 poäng**. När någon når målpoängen vinner den som har **lägst** poäng.',
    '## Kort och giv',
    'En vanlig kortlek med 52 kort, ess högst. Alla kort delas ut. Med 3 spelare tas ruter 2 bort, med 5 spelare ruter 2 och klöver 2, med 6 spelare ruter 2, klöver 2, ruter 3 och spader 2, så att alla får lika många kort.',
    '## Byte av kort',
    'Före spelet skickar varje spelare tre kort: först till vänster, sedan till höger, sedan rakt över (4 spelare), sedan inget byte, och sedan börjar det om. Med 3, 5 eller 6 spelare är ordningen vänster, höger, inget byte. Välj tre kort och tryck på knappen.',
    '## Spelet',
    '- Den som har den lägsta klövern (oftast klöver 2) spelar ut den i första sticket.',
    '- Du måste **bekänna färg** om du kan, annars får du spela vilket kort som helst.',
    '- Högsta kortet i utspelad färg tar sticket, och den som tar sticket spelar ut nästa. Det finns ingen trumf.',
    '- I första sticket får man inte lägga hjärter eller spader dam, om man inte har något annat.',
    '- Hjärter får inte **spelas ut** förrän hjärter har lagts i ett tidigare stick ("hjärter är brutet"), om man inte bara har hjärter kvar.',
    '## Att ta hem allt (skjuta månen)',
    'Om en spelare tar **alla** straffkort (alla hjärter och spader dam) får den spelaren 0 och alla andra får 26 poäng i stället. Med regeln "dra av" minskar i stället den spelaren sin egen poäng med 26.',
    '## Varianter',
    '- **Klassisk**: reglerna ovan, spel till 100.',
    '- **Omnibus**: ruter knekt är ett bonuskort värt −10 poäng.',
    '- **Svarta Maria**: spader dam kostar 13, spader kung 10 och spader ess 7. Man skickar alltid tre kort till höger.',
    '- **Svenska husregler**: inget byte, spelaren till vänster om given spelar ut valfritt kort, straffkort får läggas i första sticket, spel till 50.',
    '## Tips',
    '- Skicka iväg höga spader (ess, kung, dam) om du inte har många låga spader som skydd.',
    '- Försök bli renons i en färg så att du kan saka farliga kort.',
    '- Räkna korten: när spader dam är spelad är höga spader ofarliga.',
  ],
  variants: {
    classic: { name: 'Klassisk', desc: 'Byt till vänster, höger, över, inget. Spader dam = 13, hjärter 1 var. Spel till 100.' },
    omnibus: { name: 'Omnibus', desc: 'Klassisk hjärter där ruter knekt är värd −10.' },
    blackmaria: { name: 'Svarta Maria', desc: 'Spader dam 13, spader kung 10, spader ess 7. Skicka tre kort till höger.' },
    swedish: { name: 'Svenska husregler', desc: 'Inget byte, spelaren till vänster om given börjar, spel till 50.' },
  },
  options: {
    target: { name: 'Spelet slutar vid', values: { 50: '50 poäng', 100: '100 poäng', 150: '150 poäng' } },
    passing: { name: 'Byt kort', values: { true: 'På', false: 'Av' } },
    moon: { name: 'Ta hem allt', values: { others: 'Övriga får 26', self: 'Dra av 26 för den som tar allt' } },
    queenBreaks: { name: 'Spader dam bryter hjärter', values: { true: 'Ja', false: 'Nej' } },
  },
  ...dirTexts({ left: 'till vänster', right: 'till höger', across: 'rakt över', hold: '(inget byte)' },
    { passCards: 'Skicka 3 kort {d}', promptPass: 'Välj tre kort att skicka {d}', infoPass: 'Byte {d}', msgPassed: 'Korten skickades {d}' }),
  passedLbl: 'Skickas',
  promptWaitPass: 'Väntar på att de andra ska skicka…',
  promptLead: 'Din tur att spela ut',
  promptFollow: 'Din tur – bekänn färg om du kan',
  promptRoundEnd: 'Given är slut',
  promptOver: 'Spelet är slut',
  lblHand: '{n} p denna giv',
  tricksN: '{n} stick',
  infoTarget: 'Spelet slutar vid {n} poäng – lägst vinner',
  infoBroken: 'Hjärter är brutet',
  infoNotBroken: 'Hjärter är inte brutet än',
  infoJD: 'Ruter knekt är värd −10',
  colRound: '#',
  colSeat: '{seat}',
  msgBroken: 'Hjärter är brutet!',
  msgTakes: '{player} tar sticket',
  msgQueen: '{player} fick spader dam!',
  msgMoon: '{player} tog hem allt!',
  msgWins: '{player} vinner spelet',
};

game.text = { en: EN, sv: SV };
export default game;
export { penalty as _penalty, legalCards as _legal };
