// Whist – English (trump turned up), Swedish (grand/nolo) and German (2 players).
import { newDeck, shuffle, nextSeat, clone, blunder, rand } from '../core/cards.js';
import {
  mergeRules, num, bool, followCards, winnerOf, rv, handZones, trickZone, wonZone, isBoss,
  scoreTable, teamCols, seatCols, sampleDeal, heuristicCard, mcChoose, noteVoid, unseenFor, pickRandom,
} from './lib/trick.js';

const game = {
  id: 'whist',
  family: 'trick',
  players: { min: 2, max: 4, def: 4 },
  teams: true,
  variants: [
    { id: 'english', players: { min: 3, max: 4 }, opts: { target: 5, honours: true } },
    { id: 'swedish', players: { min: 3, max: 4 }, opts: { target: 13, honours: false } },
    { id: 'german', players: { min: 2, max: 2 }, opts: { target: 5, honours: false } },
  ],
  options: [
    { id: 'target', type: 'select', values: [5, 7, 10, 13], def: 5 },
    { id: 'honours', type: 'bool', def: true },
  ],

  setup({ players = 4, variant = 'english', opts = {}, seed = 1, dealer = 0 } = {}) {
    // German whist is the two-player game; with 3 players everyone plays for
    // themselves with 17 cards (the 2♣ is removed) and the book is 5 tricks.
    if (players === 2) variant = 'german';
    else if (variant === 'german') variant = 'english';
    const { variant: vid, rules } = mergeRules(game, variant, opts);
    rules.target = num(rules.target, 5);
    rules.honours = vid === 'english' && bool(rules.honours);
    const st = {
      game: 'whist', variant: vid, rules, players, rng: (seed | 0) || 1, dealer: dealer % players,
      hand: 0, team: Array(players === 4 ? 2 : players).fill(0), history: [], over: false, phase: 'play',
    };
    startHand(st, []);
    return st;
  },

  turn(st) {
    return st.phase === 'play' || st.phase === 'bid' ? st.turnSeat : null;
  },

  actions(st, seat) {
    if (st.turnSeat !== seat) return [];
    if (st.phase === 'bid') return [
      { type: 'bid', value: 'grand', key: 'g.bidGrand' },
      { type: 'bid', value: 'nolo', key: 'g.bidNolo' },
    ];
    if (st.phase !== 'play') return [];
    return followCards(st.hands[seat], st.trick).map((card) => ({ type: 'play', card }));
  },

  apply(st0, seat, act) {
    if (!game.actions(st0, seat).some((a) => a.type === act.type && a.card === act.card && a.value === act.value)) throw new Error('illegal action');
    const st = clone(st0);
    const ev = [];
    if (st.phase === 'bid') {
      st.bids[seat] = act.value;
      ev.push({ type: 'bid', seat, value: act.value });
      ev.push({ type: 'msg', key: act.value === 'grand' ? 'g.msgGrand' : 'g.msgNolo', params: { player: seat } });
      if (st.bids.every(Boolean)) {
        const first = firstGrand(st);
        st.mode = first >= 0 ? 'grand' : 'nolo';
        st.phase = 'play';
        st.turnSeat = first >= 0 ? nextSeat(first, st.players) : nextSeat(st.dealer, st.players);
        ev.push({ type: 'msg', key: st.mode === 'grand' ? 'g.msgGrandGame' : 'g.msgNoloGame' });
      } else st.turnSeat = nextSeat(seat, st.players);
      return { state: st, events: ev };
    }
    playCard(st, seat, act.card, ev);
    return { state: st, events: ev };
  },

  view(st, viewer) {
    const n = st.players;
    const zones = handZones(st.hands, viewer, st.trump);
    if (st.variant === 'german') {
      zones.push({ id: 'stock', kind: 'pile', at: 'left', count: st.stock.length, top: st.stock.length ? st.stock[st.stock.length - 1] : null, label: { key: 'g.stockLbl' } });
    }
    zones.push(trickZone(st.trick));
    for (let s = 0; s < n; s++) zones.push(wonZone(s, st.tricks[s]));
    const seats = Array.from({ length: n }, (_, s) => ({
      score: st.team[tm(st, s)], team: n === 4 ? s % 2 : undefined, active: st.turnSeat === s && (st.phase === 'play' || st.phase === 'bid'),
      dealer: s === st.dealer,
      label: st.variant === 'swedish' && st.bids[s] && (st.phase === 'play' || st.bids.every(Boolean))
        ? { key: st.bids[s] === 'grand' ? 'g.lblGrand' : 'g.lblNolo', params: { n: st.tricks[s] } }
        : { key: 'g.lblTricks', params: { n: st.tricks[s] } },
    }));
    const info = [{ key: 'g.infoTarget', params: { n: st.rules.target } }];
    if (st.trump) info.push({ key: 'g.infoTrump', params: { suit: st.trump } });
    else if (st.variant === 'swedish') info.push({ key: 'g.infoNoTrump' });
    if (st.variant === 'english' && st.turned) info.push({ key: 'g.infoTurned', params: { card: st.turned, player: st.dealer } });
    if (st.mode) info.push({ key: st.mode === 'grand' ? 'g.infoGrand' : 'g.infoNolo' });
    if (st.variant === 'german') info.push({ key: st.stock.length ? 'g.infoHalf1' : 'g.infoHalf2' });
    if (n === 4) info.push({ key: 'g.infoTeamTricks', params: { a: st.tricks[0] + st.tricks[2], b: st.tricks[1] + st.tricks[3] } });
    let prompt;
    if (st.over) prompt = { key: 'g.promptOver' };
    else if (st.phase === 'roundEnd') prompt = { key: 'g.promptRoundEnd' };
    else if (viewer === st.turnSeat) {
      if (st.phase === 'bid') prompt = { key: 'g.promptBid' };
      else if (st.variant === 'german' && st.stock.length) prompt = { key: 'g.promptGerman', params: { card: st.stock[st.stock.length - 1] } };
      else prompt = { key: st.trick.length ? 'g.promptFollow' : 'g.promptLead' };
    }
    const table = n === 4 ? scoreTable(teamCols(), st.history, st.team) : scoreTable(seatCols(n), st.history, st.team);
    return { seats, zones, trump: st.trump, info, prompt, table };
  },

  ai(st, seat, skill = 2) {
    const acts = game.actions(st, seat);
    if (st.phase === 'bid') return bidAI(st, seat, skill);
    const legal = acts.map((a) => a.card);
    if (legal.length === 1) return { type: 'play', card: legal[0] };
    if (blunder(st, skill)) return { type: 'play', card: pickRandom(st, legal) };
    const phase2 = !(st.variant === 'german' && st.stock.length);
    if (skill >= 4 && phase2) return { type: 'play', card: mcPlay(st, seat, legal, skill === 5 ? 36 : 16) };
    return { type: 'play', card: heuristicPlay(st, seat, legal, skill) };
  },

  status(st) {
    const scores = Array.from({ length: st.players }, (_, s) => st.team[tm(st, s)]);
    const ranking = Array.from({ length: st.players }, (_, s) => s).sort((a, b) => scores[b] - scores[a] || tm(st, a) - tm(st, b) || a - b);
    const best = Math.max(...st.team);
    return {
      over: st.over, roundOver: st.phase === 'roundEnd' && !st.over,
      winners: st.over ? scores.map((v, s) => (v === best ? s : -1)).filter((s) => s >= 0) : [],
      scores, ranking,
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

function startHand(st, ev) {
  const n = st.players;
  st.deck = n === 3 ? newDeck().filter((c) => c !== '2C') : newDeck();
  const cards = shuffle(st.deck.slice(), st);
  st.hands = Array.from({ length: n }, () => []);
  st.trick = [];
  st.played = [];
  st.won = Array.from({ length: n }, () => []);
  st.tricks = Array(n).fill(0);
  st.voids = Array.from({ length: n }, () => ({}));
  st.trickNo = 0;
  st.known = Array.from({ length: n }, () => []);
  st.mode = null;
  st.turned = null;
  st.bids = null;
  ev.push({ type: 'shuffle' });
  if (st.variant === 'german') {
    for (let i = 0; i < 26; i++) st.hands[(st.dealer + 1 + i) % 2].push(cards[i]);
    st.stock = cards.slice(26);
    st.trump = st.stock[st.stock.length - 1][1];
    ev.push({ type: 'flip', card: st.stock[st.stock.length - 1], zone: 'stock' });
  } else {
    cards.forEach((c, i) => st.hands[(st.dealer + 1 + i) % n].push(c));
    if (st.variant === 'english') {
      st.turned = cards[cards.length - 1]; // last card, dealt to the dealer
      st.trump = st.turned[1];
      st.known[st.dealer] = [st.turned];
      ev.push({ type: 'flip', card: st.turned, zone: 'hand' + st.dealer });
      const hon = ['A', 'K', 'Q', 'J'].map((r) => r + st.trump);
      st.honours = n === 4 ? [0, 1].map((t) => hon.filter((c) => st.hands[t].includes(c) || st.hands[t + 2].includes(c)).length) : null;
    } else {
      st.trump = null;
      st.bids = Array(n).fill(null);
    }
  }
  for (let s = 0; s < n; s++) ev.push({ type: 'deal', seat: s, count: st.hands[s].length });
  st.phase = st.variant === 'swedish' ? 'bid' : 'play';
  st.turnSeat = nextSeat(st.dealer, n);
}

const tm = (st, s) => (st.players === 4 ? s % 2 : s);

const firstGrand = (st) => {
  for (let i = 1; i <= st.players; i++) {
    const s = nextSeat(st.dealer, st.players, i);
    if (st.bids[s] === 'grand') return s;
  }
  return -1;
};

function playCard(st, seat, card, ev) {
  const n = st.players;
  noteVoid(st.voids, seat, st.trick, card);
  st.hands[seat].splice(st.hands[seat].indexOf(card), 1);
  st.known[seat] = st.known[seat].filter((c) => c !== card);
  if (card === st.turned) st.turned = null;
  st.trick.push({ seat, card });
  st.played.push(card);
  ev.push({ type: 'play', seat, card, to: 'trick' });
  if (st.trick.length < n) {
    st.turnSeat = nextSeat(seat, n);
    return;
  }
  const win = st.trick[winnerOf(st.trick, st.trump)].seat;
  const cards = st.trick.map((p) => p.card);
  st.won[win].push(...cards);
  st.trick = [];
  st.trickNo++;
  if (st.trickNo === 1 && st.turned) st.turned = null; // dealer has picked the turned card up
  ev.push({ type: 'trick', winner: win, cards });
  ev.push({ type: 'take', seat: win, cards, from: 'trick' });
  ev.push({ type: 'msg', key: 'g.msgTakes', params: { player: win } });
  st.turnSeat = win;
  if (st.variant === 'german' && st.stock.length) {
    // the winner takes the face-up card, the loser the next (hidden) one
    const lose = 1 - win;
    const up = st.stock.pop();
    st.hands[win].push(up);
    st.known[win].push(up);
    ev.push({ type: 'draw', seat: win, from: 'stock', card: up });
    const hidden = st.stock.pop();
    st.hands[lose].push(hidden);
    ev.push({ type: 'draw', seat: lose, from: 'stock' });
    if (rv(up) >= 12 || up[1] === st.trump) ev.push({ type: 'mood', seat: win, mood: 'happy' });
    if (st.stock.length) ev.push({ type: 'flip', card: st.stock[st.stock.length - 1], zone: 'stock' });
    else ev.push({ type: 'msg', key: 'g.msgHalf2' });
    return;
  }
  st.tricks[win]++;
  if (st.hands.every((h) => h.length === 0)) scoreHand(st, ev);
}

function scoreHand(st, ev) {
  const r = st.rules;
  const n = st.players;
  const T = st.team.length;
  const tt = Array(T).fill(0);
  for (let s = 0; s < n; s++) tt[tm(st, s)] += st.tricks[s];
  const book = n === 3 ? 5 : 6;
  const delta = Array(T).fill(0);
  for (let t = 0; t < T; t++) {
    if (st.mode === 'nolo') delta[t] = tt[t] <= book ? book + 1 - tt[t] : 0;
    else delta[t] = tt[t] > book ? tt[t] - book : 0;
  }
  if (r.honours && st.honours) {
    for (let t = 0; t < 2; t++) {
      const h = st.honours[t] === 4 ? 4 : st.honours[t] === 3 ? 2 : 0;
      // honours do not count for a side standing one point from game
      if (h && st.team[t] < r.target - 1) {
        delta[t] += h;
        ev.push({ type: 'msg', key: 'g.msgHonours', params: { player: t, seat: t + 2, n: h } });
      }
    }
  }
  for (let t = 0; t < T; t++) st.team[t] += delta[t];
  st.history.push(delta.slice());
  const top = Math.max(...delta);
  for (let s = 0; s < n; s++) ev.push({ type: 'score', seat: s, delta: delta[tm(st, s)] });
  ev.push({ type: 'round', scores: Array.from({ length: n }, (_, s) => st.team[tm(st, s)]) });
  for (let s = 0; s < n; s++) ev.push({ type: 'mood', seat: s, mood: delta[tm(st, s)] === top && top > 0 ? 'happy' : 'sad' });
  st.phase = 'roundEnd';
  st.turnSeat = null;
  const best = Math.max(...st.team);
  if (best >= r.target && st.team.filter((v) => v === best).length === 1) {
    const w = st.team.indexOf(best);
    st.over = true;
    st.phase = 'over';
    const seats = Array.from({ length: n }, (_, s) => s).filter((s) => tm(st, s) === w);
    ev.push({ type: 'win', seats });
    ev.push({ type: 'msg', key: 'g.msgWins', params: { player: seats[0] } });
  }
}

// ---------------------------------------------------------------- AI

function strength(hand, trump) {
  let e = 0;
  for (const c of hand) {
    const v = rv(c);
    const len = hand.filter((x) => x[1] === c[1]).length;
    if (v === 14) e += 1;
    else if (v === 13) e += len >= 2 ? 0.75 : 0.3;
    else if (v === 12) e += len >= 3 ? 0.4 : 0.1;
    else if (v === 11) e += len >= 4 ? 0.2 : 0;
    if (trump && c[1] === trump) e += 0.4;
  }
  return e;
}

function bidAI(st, seat, skill) {
  if (blunder(st, skill)) return { type: 'bid', value: rand(st) < 0.5 ? 'grand' : 'nolo' };
  const e = strength(st.hands[seat], null);
  const lows = st.hands[seat].filter((c) => rv(c) <= 7).length;
  const grand = skill >= 3 ? e >= 3.2 || (e >= 2.6 && lows < 5) : e >= 3;
  return { type: 'bid', value: grand ? 'grand' : 'nolo' };
}

function wantsFor(st) {
  return st.mode === 'nolo' ? () => false : () => true;
}

function heuristicPlay(st, seat, legal, skill) {
  const n = st.players;
  const partner = n === 4 ? (seat + 2) % 4 : -1;
  let want = st.mode !== 'nolo';
  if (st.variant === 'german' && st.stock.length) {
    const up = st.stock[st.stock.length - 1];
    want = up[1] === st.trump || rv(up) >= 11;
    if (!want && skill >= 2) {
      // cheap losing play, keep strength for later
      const c = heuristicCard(legal, { trick: st.trick, seat, n, trump: st.trump, want: false, partner: -1 });
      return c;
    }
  }
  const playedSet = new Set(st.played);
  const boss = skill >= 3 ? (c) => isBoss(c, playedSet, st.hands[seat]) : null;
  return heuristicCard(legal, { trick: st.trick, seat, n, trump: st.trump, want, partner, boss, pts: () => 0 });
}

function mcPlay(st, seat, legal, samples) {
  const n = st.players;
  const fixed = {};
  const known = [];
  for (let s = 0; s < n; s++) if (s !== seat && st.known[s].length) { fixed[s] = st.known[s].slice(); known.push(...st.known[s]); }
  const unseen = unseenFor(st.deck, st.hands[seat], st.played, known);
  const sizes = st.hands.map((h) => h.length);
  const team = (s) => tm(st, s);
  const base = { n, trump: st.trump, broken: true, turn: seat, trick: st.trick.slice(), tricks: st.tricks.slice(), pts: Array(n).fill(0) };
  const ctx = { wants: wantsFor(st), partner: (s) => (n === 4 ? (s + 2) % 4 : -1) };
  const sign = st.mode === 'nolo' ? -1 : 1;
  const evaluate = (w) => {
    let me = 0, them = 0;
    for (let s = 0; s < n; s++) (team(s) === team(seat) ? (me += w.tricks[s]) : (them += w.tricks[s]));
    return sign * (me - them);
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

const EN = {
  name: 'Whist',
  short: 'The classic partnership trick-taking game',
  rules: [
    '## Goal',
    'Whist is played by four players in two fixed partnerships: you and the player opposite against the other two. Win tricks – each trick over six (the "book") scores one point for your side. The first side to reach the target wins.',
    '## Play',
    '- All 52 cards are dealt, 13 each. Ace is high.',
    '- The player to the dealer\'s left leads to the first trick; the winner of a trick leads to the next.',
    '- You must **follow suit** if you can. If you cannot, you may play a trump or discard any card.',
    '- A trick is won by the highest trump, or if no trump was played, by the highest card of the suit led.',
    'With **three players** everyone plays for themselves: the 2♣ is removed, everybody gets 17 cards and each trick over five scores a point.',
    '## English whist',
    'The last card dealt (the dealer\'s) is turned face up and its suit is **trump** for the hand. The dealer picks it up when playing to the first trick. Short whist is played to 5 points, long whist to 7 or more.',
    '**Honours** (optional): the ace, king, queen and jack of trumps. A side holding all four between them scores 4 extra points, three of the four scores 2. A side standing one point from game cannot score honours.',
    '## Swedish whist',
    'No trumps. Before play each player in turn says **grand** (play to win tricks) or **nolo** (play to lose tricks). If anyone says grand, the hand is a grand game: the side taking more than six tricks scores one point per trick over six; the player to the left of the first grand bidder leads. If everybody says nolo, the hand is a nolo game: the side taking fewer than seven tricks scores one point per trick under seven.',
    '## German whist (two players)',
    'Each player gets 13 cards; the rest form a stock with its top card turned face up. The suit of the first turned card is trump. In the **first half** you play tricks for the face-up card: the winner of each trick takes the face-up card, the loser takes the next card face down, and a new card is turned. Tricks in the first half do not count. When the stock is empty, the **second half** is played with the 13 cards in hand, and the player winning seven or more of these tricks scores one point for each trick over six.',
    '## Tips',
    '- Lead from your strongest suit and draw trumps when you hold many.',
    '- Do not overtake a trick your partner is already winning.',
    '- Keep track of which high cards have been played.',
  ],
  variants: {
    english: { name: 'English whist', desc: 'Partnerships, trump turned up by the dealer, tricks over six score. Optional honours.' },
    swedish: { name: 'Swedish whist', desc: 'No trumps. Everyone bids grand or nolo; play to win or to lose tricks.' },
    german: { name: 'German whist', desc: 'Two players: first win cards from the stock, then play for tricks.' },
  },
  options: {
    target: { name: 'Game to', values: { 5: '5 points', 7: '7 points', 10: '10 points', 13: '13 points' } },
    honours: { name: 'Honours (English)', values: { true: 'Count honours', false: 'No honours' } },
  },
  bidGrand: 'Grand', bidNolo: 'Nolo',
  lblTricks: '{n} tricks', lblGrand: 'Grand · {n} tricks', lblNolo: 'Nolo · {n} tricks',
  tricksN: '{n} tricks',
  stockLbl: 'Stock',
  infoTarget: 'Game to {n} points',
  infoTrump: 'Trump: {suit}',
  infoNoTrump: 'No trumps',
  infoTurned: 'Turned card: {card} ({player})',
  infoGrand: 'Grand game – win tricks',
  infoNolo: 'Nolo game – lose tricks',
  infoHalf1: 'First half – win the face-up card',
  infoHalf2: 'Second half – tricks count',
  infoTeamTricks: 'Tricks: {a} – {b}',
  promptBid: 'Bid grand or nolo',
  promptLead: 'Your lead – play a card',
  promptFollow: 'Your turn – follow suit if you can',
  promptGerman: 'Win this trick to take the {card}',
  promptRoundEnd: 'The hand is over',
  promptOver: 'Game over',
  colRound: '#', colSeat: '{seat}', colTeam: '{seat} & {player}',
  msgTakes: '{player} takes the trick',
  msgGrand: '{player} says grand', msgNolo: '{player} says nolo',
  msgGrandGame: 'Grand game – play for tricks', msgNoloGame: 'Nolo game – avoid tricks',
  msgHonours: '{player} & {seat} score {n} for honours',
  msgHalf2: 'The stock is empty – now the tricks count!',
  msgWins: '{player} wins the game',
};

const SV = {
  name: 'Whist',
  short: 'Det klassiska stickspelet för två par',
  rules: [
    '## Mål',
    'Whist spelas av fyra spelare i två fasta par: du och den mitt emot mot de andra två. Ta stick – varje stick över sex ger ett poäng till ert par. Det par som först når målpoängen vinner.',
    '## Spelet',
    '- Alla 52 kort delas ut, 13 var. Ess är högst.',
    '- Spelaren till vänster om given spelar ut till första sticket; den som tar ett stick spelar ut till nästa.',
    '- Du måste **bekänna färg** om du kan. Kan du inte får du trumfa eller saka valfritt kort.',
    '- Sticket tas av högsta trumf, eller om ingen trumf lagts, av högsta kortet i utspelad färg.',
    'Med **tre spelare** spelar alla för sig själva: klöver 2 tas bort, alla får 17 kort och varje stick över fem ger ett poäng.',
    '## Engelsk whist',
    'Det sista kortet i given (givarens) vänds upp och dess färg är **trumf** under given. Givaren tar upp kortet när han lägger till första sticket. Kort whist spelas till 5 poäng, lång whist till 7 eller mer.',
    '**Honnörer** (valfritt): ess, kung, dam och knekt i trumf. Ett par som tillsammans har alla fyra får 4 extra poäng, tre av fyra ger 2. Ett par som står på ett poäng från vinst får inte räkna honnörer.',
    '## Svensk whist',
    'Ingen trumf. Före spelet säger varje spelare i tur och ordning **grand** (spela för att ta stick) eller **nolo** (spela för att undvika stick). Säger någon grand blir det grandspel: det par som tar fler än sex stick får ett poäng per stick över sex; spelaren till vänster om den första som sa grand spelar ut. Säger alla nolo blir det nolospel: det par som tar färre än sju stick får ett poäng per stick under sju.',
    '## Tysk whist (två spelare)',
    'Varje spelare får 13 kort; resten blir en talong med översta kortet uppvänt. Färgen på det första uppvända kortet är trumf. I **första halvan** spelar man om det uppvända kortet: den som tar sticket får det uppvända kortet, den andra tar nästa kort dolt, och ett nytt kort vänds upp. Stick i första halvan räknas inte. När talongen är slut spelas **andra halvan** med de 13 korten på handen, och den som tar sju eller fler av dessa stick får ett poäng per stick över sex.',
    '## Tips',
    '- Spela ut från din starkaste färg och dra trumf när du har många.',
    '- Stick inte över ett stick som din partner redan vinner.',
    '- Håll reda på vilka höga kort som är spelade.',
  ],
  variants: {
    english: { name: 'Engelsk whist', desc: 'Par, givaren vänder upp trumf, stick över sex ger poäng. Honnörer kan räknas.' },
    swedish: { name: 'Svensk whist', desc: 'Ingen trumf. Alla säger grand eller nolo; spela för att ta eller undvika stick.' },
    german: { name: 'Tysk whist', desc: 'Två spelare: vinn först kort från talongen, spela sedan om sticken.' },
  },
  options: {
    target: { name: 'Spel till', values: { 5: '5 poäng', 7: '7 poäng', 10: '10 poäng', 13: '13 poäng' } },
    honours: { name: 'Honnörer (engelsk)', values: { true: 'Räkna honnörer', false: 'Inga honnörer' } },
  },
  bidGrand: 'Grand', bidNolo: 'Nolo',
  lblTricks: '{n} stick', lblGrand: 'Grand · {n} stick', lblNolo: 'Nolo · {n} stick',
  tricksN: '{n} stick',
  stockLbl: 'Talong',
  infoTarget: 'Spel till {n} poäng',
  infoTrump: 'Trumf: {suit}',
  infoNoTrump: 'Ingen trumf',
  infoTurned: 'Uppvänt kort: {card} ({player})',
  infoGrand: 'Grandspel – ta stick',
  infoNolo: 'Nolospel – undvik stick',
  infoHalf1: 'Första halvan – vinn det uppvända kortet',
  infoHalf2: 'Andra halvan – sticken räknas',
  infoTeamTricks: 'Stick: {a} – {b}',
  promptBid: 'Säg grand eller nolo',
  promptLead: 'Din tur att spela ut',
  promptFollow: 'Din tur – bekänn färg om du kan',
  promptGerman: 'Ta sticket för att få {card}',
  promptRoundEnd: 'Given är slut',
  promptOver: 'Spelet är slut',
  colRound: '#', colSeat: '{seat}', colTeam: '{seat} & {player}',
  msgTakes: '{player} tar sticket',
  msgGrand: '{player} säger grand', msgNolo: '{player} säger nolo',
  msgGrandGame: 'Grandspel – spela om sticken', msgNoloGame: 'Nolospel – undvik stick',
  msgHonours: '{player} & {seat} får {n} för honnörer',
  msgHalf2: 'Talongen är slut – nu räknas sticken!',
  msgWins: '{player} vinner spelet',
};

game.text = { en: EN, sv: SV };
export default game;
