// Plump (Oh Hell) – bid exactly the number of tricks you will take.
import { newDeck, shuffle, nextSeat, clone, blunder, rand } from '../core/cards.js';
import {
  mergeRules, bool, followCards, winnerOf, rv, handZones, trickZone, wonZone, isBoss,
  scoreTable, seatCols, rankSeats, sampleDeal, heuristicCard, mcChoose, noteVoid, unseenFor, pickRandom, rollout,
} from './lib/trick.js';

const game = {
  id: 'plump',
  family: 'trick',
  players: { min: 3, max: 7, def: 4 },
  teams: false,
  variants: [
    { id: 'classic', opts: { sequence: 'downup', trump: 'turned', plump: true, hook: false } },
    { id: 'notrump', opts: { sequence: 'downup', trump: 'none', plump: true, hook: false } },
    { id: 'ohhell', opts: { sequence: 'down', trump: 'turned', plump: false, hook: true } },
  ],
  options: [
    { id: 'sequence', type: 'select', values: ['down', 'downup', 'up'], def: 'downup' },
    { id: 'trump', type: 'select', values: ['turned', 'none'], def: 'turned' },
    { id: 'plump', type: 'bool', def: true },
    { id: 'hook', type: 'bool', def: false },
  ],

  setup({ players = 4, variant = 'classic', opts = {}, seed = 1, dealer = 0 } = {}) {
    const { variant: vid, rules } = mergeRules(game, variant, opts);
    rules.plump = bool(rules.plump);
    rules.hook = bool(rules.hook);
    if (!['down', 'downup', 'up'].includes(rules.sequence)) rules.sequence = 'downup';
    if (rules.trump !== 'none') rules.trump = 'turned';
    const max = Math.min(10, Math.floor(51 / players));
    const down = Array.from({ length: max }, (_, i) => max - i);
    const seq = rules.sequence === 'down' ? down : rules.sequence === 'up' ? down.slice().reverse() : [...down, ...down.slice(0, -1).reverse()];
    const st = {
      game: 'plump', variant: vid, rules, players, rng: (seed | 0) || 1, dealer: dealer % players,
      seq, round: 0, scores: Array(players).fill(0), history: [], over: false, phase: 'bid',
    };
    startHand(st, []);
    return st;
  },

  turn(st) {
    return st.phase === 'bid' || st.phase === 'play' ? st.turnSeat : null;
  },

  actions(st, seat) {
    if (st.turnSeat !== seat) return [];
    if (st.phase === 'bid') return bidValues(st, seat).map((k) => ({ type: 'bid', value: k, key: 'g.bidN', params: { n: k } }));
    if (st.phase !== 'play') return [];
    return followCards(st.hands[seat], st.trick).map((card) => ({ type: 'play', card }));
  },

  apply(st0, seat, act) {
    if (!game.actions(st0, seat).some((a) => a.type === act.type && a.card === act.card && a.value === act.value)) throw new Error('illegal action');
    const st = clone(st0);
    const ev = [];
    if (act.type === 'bid') {
      st.bids[seat] = act.value;
      ev.push({ type: 'bid', seat, value: act.value });
      ev.push({ type: 'msg', key: 'g.msgBid', params: { player: seat, n: act.value } });
      if (st.bids.every((b) => b !== null)) {
        const tot = st.bids.reduce((a, b) => a + b, 0);
        ev.push({ type: 'msg', key: tot > st.cards ? 'g.msgOver' : tot < st.cards ? 'g.msgUnder' : 'g.msgEven', params: { n: tot, m: st.cards } });
        st.phase = 'play';
        st.turnSeat = nextSeat(st.dealer, st.players);
      } else st.turnSeat = nextSeat(seat, st.players);
      return { state: st, events: ev };
    }
    playCard(st, seat, act.card, ev);
    return { state: st, events: ev };
  },

  view(st, viewer) {
    const n = st.players;
    const zones = handZones(st.hands, viewer, st.trump);
    zones.push({ id: 'stock', kind: 'pile', at: 'left', count: st.stock.length, top: st.rules.trump === 'turned' ? st.stock[0] : null, label: { key: 'g.stockLbl' } });
    zones.push(trickZone(st.trick));
    for (let s = 0; s < n; s++) zones.push(wonZone(s, st.tricks[s]));
    const seats = st.scores.map((score, s) => ({
      score, active: st.turnSeat === s, dealer: s === st.dealer,
      label: st.bids[s] === null ? { key: 'g.lblWon', params: { n: st.tricks[s] } } : { key: 'g.lblBid', params: { b: st.bids[s], n: st.tricks[s] } },
      badge: st.bids[s] !== null && st.tricks[s] === st.bids[s] && st.phase === 'play' ? { key: 'g.badgeExact' } : undefined,
    }));
    const bidSum = st.bids.reduce((a, b) => a + (b || 0), 0);
    const info = [
      { key: 'g.infoRound', params: { r: st.round + 1, of: st.seq.length, n: st.cards } },
      st.trump ? { key: 'g.infoTrump', params: { suit: st.trump } } : { key: 'g.infoNoTrump' },
      { key: 'g.infoBids', params: { n: bidSum, m: st.cards } },
    ];
    if (st.rules.hook) info.push({ key: 'g.infoHook' });
    let prompt;
    if (st.over) prompt = { key: 'g.promptOver' };
    else if (st.phase === 'roundEnd') prompt = { key: 'g.promptRoundEnd' };
    else if (viewer === st.turnSeat) {
      if (st.phase === 'bid') prompt = { key: viewer === st.dealer && st.rules.hook ? 'g.promptBidHook' : 'g.promptBid', params: { n: st.cards, m: st.cards - bidSum } };
      else prompt = { key: st.trick.length ? 'g.promptFollow' : 'g.promptLead' };
    }
    return { seats, zones, trump: st.trump, info, prompt, table: scoreTable(seatCols(n), st.history, st.scores, 5) };
  },

  ai(st, seat, skill = 2) {
    if (st.phase === 'bid') return bidAI(st, seat, skill);
    const legal = followCards(st.hands[seat], st.trick);
    if (legal.length === 1) return { type: 'play', card: legal[0] };
    if (blunder(st, skill)) return { type: 'play', card: pickRandom(st, legal) };
    if (skill >= 4) return { type: 'play', card: mcPlay(st, seat, legal, skill === 5 ? 32 : 14) };
    return { type: 'play', card: heuristicPlay(st, seat, legal, skill) };
  },

  status(st) {
    const best = Math.max(...st.scores);
    return {
      over: st.over, roundOver: st.phase === 'roundEnd' && !st.over,
      winners: st.over ? st.scores.map((s, i) => (s === best ? i : -1)).filter((i) => i >= 0) : [],
      scores: st.scores.slice(), ranking: rankSeats(st.scores),
    };
  },

  nextRound(st0) {
    const st = clone(st0);
    if (st.phase !== 'roundEnd' || st.over) return st;
    st.round++;
    st.dealer = nextSeat(st.dealer, st.players);
    startHand(st, []);
    return st;
  },
};

// ---------------------------------------------------------------- rules

function startHand(st, ev) {
  const n = st.players;
  st.cards = st.seq[st.round];
  st.deck = newDeck();
  const cards = shuffle(st.deck.slice(), st);
  st.hands = Array.from({ length: n }, () => []);
  for (let i = 0; i < st.cards * n; i++) st.hands[(st.dealer + 1 + i) % n].push(cards[i]);
  st.stock = cards.slice(st.cards * n);
  st.trump = st.rules.trump === 'turned' ? st.stock[0][1] : null;
  st.trick = [];
  st.played = [];
  st.won = Array.from({ length: n }, () => []);
  st.tricks = Array(n).fill(0);
  st.voids = Array.from({ length: n }, () => ({}));
  st.bids = Array(n).fill(null);
  st.phase = 'bid';
  st.turnSeat = nextSeat(st.dealer, n);
  ev.push({ type: 'shuffle' });
  if (st.trump) ev.push({ type: 'flip', card: st.stock[0], zone: 'stock' });
}

function bidValues(st, seat) {
  const out = [];
  const sum = st.bids.reduce((a, b) => a + (b || 0), 0);
  for (let k = 0; k <= st.cards; k++) {
    if (st.rules.hook && seat === st.dealer && sum + k === st.cards) continue;
    out.push(k);
  }
  return out;
}

export function roundScore(bid, tricks, plump) {
  if (bid !== tricks) return 0;
  return bid === 0 ? (plump ? 5 : 10) : 10 + bid;
}

function playCard(st, seat, card, ev) {
  const n = st.players;
  noteVoid(st.voids, seat, st.trick, card);
  st.hands[seat].splice(st.hands[seat].indexOf(card), 1);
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
  st.tricks[win]++;
  st.trick = [];
  ev.push({ type: 'trick', winner: win, cards });
  ev.push({ type: 'take', seat: win, cards, from: 'trick' });
  ev.push({ type: 'msg', key: 'g.msgTakes', params: { player: win } });
  if (st.tricks[win] === st.bids[win] + 1) {
    ev.push({ type: 'msg', key: 'g.msgBust', params: { player: win } });
    ev.push({ type: 'mood', seat: win, mood: 'angry' });
  } else if (st.tricks[win] === st.bids[win]) ev.push({ type: 'mood', seat: win, mood: 'happy' });
  st.turnSeat = win;
  if (st.hands.every((h) => h.length === 0)) scoreHand(st, ev);
}

function scoreHand(st, ev) {
  const n = st.players;
  const delta = st.bids.map((b, s) => roundScore(b, st.tricks[s], st.rules.plump));
  for (let s = 0; s < n; s++) {
    st.scores[s] += delta[s];
    ev.push({ type: 'score', seat: s, delta: delta[s] });
    if (!delta[s]) ev.push({ type: 'msg', key: 'g.msgPlump', params: { player: s } });
    ev.push({ type: 'mood', seat: s, mood: delta[s] ? (delta[s] >= 13 ? 'smug' : 'happy') : 'sad' });
  }
  st.history.push(delta);
  ev.push({ type: 'round', scores: st.scores.slice() });
  st.phase = 'roundEnd';
  st.turnSeat = null;
  if (st.round === st.seq.length - 1) {
    st.over = true;
    st.phase = 'over';
    const best = Math.max(...st.scores);
    const seats = st.scores.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0);
    ev.push({ type: 'win', seats });
    ev.push({ type: 'msg', key: 'g.msgWins', params: { player: seats[0] } });
  }
}

// ---------------------------------------------------------------- AI

function estimate(hand, trump, n, cards) {
  let e = 0;
  for (const c of hand) {
    const x = (rv(c) - 1) / 13;
    if (trump && c[1] === trump) e += Math.min(1, Math.pow(x, (n - 1) / 2.5) + 0.15);
    else {
      const len = hand.filter((y) => y[1] === c[1]).length;
      let p = Math.pow(x, n - 1);
      if (trump && cards >= 5) p *= len >= 4 ? 0.55 : 0.85;
      e += p;
    }
  }
  return e;
}

function mcEstimate(st, seat, samples) {
  const unseen = unseenFor(st.deck, st.hands[seat], [], st.rules.trump === 'turned' ? [st.stock[0]] : []);
  const n = st.players;
  const sizes = Array(n).fill(st.cards);
  sizes.push(unseen.length - st.cards * (n - 1)); // pseudo seat: undealt stock
  let tot = 0;
  for (let i = 0; i < samples; i++) {
    const hands = sampleDeal(st, { seat, sizes, unseen }).slice(0, n);
    hands[seat] = st.hands[seat].slice();
    const w = { n, trump: st.trump, broken: true, turn: nextSeat(st.dealer, n), trick: [], hands, tricks: Array(n).fill(0), pts: Array(n).fill(0) };
    rollout(w, { wants: () => true });
    tot += w.tricks[seat];
  }
  return tot / samples;
}

function bidAI(st, seat, skill) {
  const values = bidValues(st, seat);
  if (blunder(st, skill)) return { type: 'bid', value: pickRandom(st, values) };
  let e = estimate(st.hands[seat], st.trump, st.players, st.cards);
  if (skill >= 4) e = 0.5 * e + 0.5 * mcEstimate(st, seat, skill === 5 ? 20 : 8);
  if (skill <= 1) e += rand(st) * 1.6 - 0.8;
  // later bidders: if the table already over-bids, tricks will be scarcer
  if (skill >= 3) {
    const sum = st.bids.reduce((a, b) => a + (b || 0), 0);
    const left = st.bids.filter((b) => b === null).length;
    if (sum > st.cards) e -= 0.2;
    if (left === 1 && sum + Math.round(e) === st.cards) e += 0; // even bid is fine for us
  }
  let b = Math.max(0, Math.min(st.cards, Math.round(e - 0.1)));
  if (!values.includes(b)) b = values.reduce((a, v) => (Math.abs(v - e) < Math.abs(a - e) ? v : a));
  return { type: 'bid', value: b };
}

function heuristicPlay(st, seat, legal, skill) {
  const want = st.tricks[seat] < st.bids[seat];
  const playedSet = new Set(st.played);
  const boss = skill >= 3 ? (c) => isBoss(c, playedSet, st.hands[seat]) : null;
  return heuristicCard(legal, { trick: st.trick, seat, n: st.players, trump: st.trump, want, partner: -1, boss });
}

function mcPlay(st, seat, legal, samples) {
  const n = st.players;
  const known = st.rules.trump === 'turned' ? [st.stock[0]] : [];
  const unseen = unseenFor(st.deck, st.hands[seat], st.played, known);
  const sizes = st.hands.map((h) => h.length);
  const hiddenStock = unseen.length - sizes.reduce((a, b, s) => a + (s === seat ? 0 : b), 0);
  sizes.push(hiddenStock);
  const base = { n, trump: st.trump, broken: true, turn: seat, trick: st.trick.slice(), tricks: st.tricks.slice(), pts: Array(n).fill(0) };
  const ctx = { wants: (s, w) => w.tricks[s] < st.bids[s] };
  const val = (s, w) => (w.tricks[s] === st.bids[s] ? roundScore(st.bids[s], st.bids[s], st.rules.plump) : -Math.abs(w.tricks[s] - st.bids[s]));
  const evaluate = (w) => {
    let o = 0;
    for (let s = 0; s < n; s++) if (s !== seat) o += val(s, w);
    return val(seat, w) - (0.3 * o) / (n - 1);
  };
  return mcChoose({
    legal, samples, ctx, evaluate,
    makeWorld: () => {
      const hands = sampleDeal(st, { seat, sizes, unseen, voids: st.voids }).slice(0, n);
      hands[seat] = st.hands[seat].slice();
      return { ...base, hands };
    },
  });
}

// ---------------------------------------------------------------- text

const EN = {
  name: 'Plump',
  short: 'Bid exactly how many tricks you will take',
  rules: [
    '## Goal',
    'Plump (known in English as Oh Hell) is one of the most popular card games in Sweden. Every player plays for themselves. Before each hand you bid **exactly** how many tricks you will take – no more, no less. Only exact bids score.',
    '## Rounds',
    'The number of cards changes every hand. In the classic Swedish version the first hand has 10 cards each, then 9, 8 … down to 1 and back up to 10. With 6 players the maximum is 8 cards and with 7 players 7 cards. The dealer passes to the left each hand.',
    '## Trump',
    'After the deal the next card of the deck is turned face up and its suit is **trump** for the hand. In the no-trump version there are no trumps.',
    '## Bidding',
    '- Starting left of the dealer, each player bids a number from 0 up to the number of cards in hand. Everyone sees the bids.',
    '- **The hook** (optional): the dealer, who bids last, may not bid a number that makes the total of the bids equal to the number of tricks. Then at least one player will fail.',
    '## Play',
    '- The player to the dealer\'s left leads. You must **follow suit** if you can; otherwise play any card (a trump wins).',
    '- The highest trump, or the highest card of the suit led, wins the trick.',
    '## Scoring',
    '- Exactly the bid: **10 points plus the bid** (bid 3, take 3 = 13 points).',
    '- A zero bid that is made scores **5 points** with the plump rule (10 without it).',
    '- Missing the bid scores nothing – you are "plumped".',
    'After the last hand the highest total wins.',
    '## Tips',
    '- Count your sure tricks: aces and high trumps. Low cards almost never win in a big field.',
    '- When you have your tricks, get rid of high cards early.',
    '- Watch the other bids: if the table has bid too few, tricks will fall to you.',
  ],
  variants: {
    classic: { name: 'Swedish Plump', desc: '10 cards down to 1 and back up, turned trump, a made zero bid scores 5.' },
    notrump: { name: 'Plump without trump', desc: 'As Swedish Plump but without any trump suit.' },
    ohhell: { name: 'Oh Hell', desc: 'Down only, turned trump, zero bid scores 10, the dealer is hooked.' },
  },
  options: {
    sequence: { name: 'Hand sizes', values: { down: 'Down only (10 → 1)', downup: 'Down and up (10 → 1 → 10)', up: 'Up only (1 → 10)' } },
    trump: { name: 'Trump', values: { turned: 'Turned card', none: 'No trump' } },
    plump: { name: 'Zero bid', values: { true: 'Scores 5', false: 'Scores 10' } },
    hook: { name: 'Hook (dealer restriction)', values: { true: 'On', false: 'Off' } },
  },
  bidN: 'Bid {n}',
  lblWon: 'Won {n}', lblBid: 'Bid {b} · Won {n}', badgeExact: 'Exact!',
  tricksN: '{n} tricks',
  stockLbl: 'Deck',
  infoRound: 'Hand {r} of {of} – {n} cards',
  infoTrump: 'Trump: {suit}', infoNoTrump: 'No trump',
  infoBids: 'Bids: {n} of {m} tricks',
  infoHook: 'Hook: the dealer may not make the bids even',
  promptBid: 'How many tricks will you take? ({n} cards)',
  promptBidHook: 'You are the dealer: the total may not be {n}',
  promptLead: 'Your lead – play a card',
  promptFollow: 'Your turn – follow suit if you can',
  promptRoundEnd: 'The hand is over',
  promptOver: 'Game over',
  colRound: '#', colSeat: '{seat}',
  msgBid: '{player} bids {n}',
  msgOver: 'Overbid: {n} bid for {m} tricks', msgUnder: 'Underbid: {n} bid for {m} tricks', msgEven: 'The bids are even: {n}',
  msgTakes: '{player} takes the trick',
  msgBust: '{player} has taken too many tricks!',
  msgPlump: '{player} is plumped',
  msgWins: '{player} wins the game',
};

const SV = {
  name: 'Plump',
  short: 'Bjud exakt hur många stick du tar',
  rules: [
    '## Mål',
    'Plump är ett av Sveriges populäraste kortspel. Alla spelar för sig själva. Före varje giv bjuder du **exakt** hur många stick du ska ta – inte fler, inte färre. Bara exakta bud ger poäng.',
    '## Givar',
    'Antalet kort ändras varje giv. I den klassiska svenska versionen får alla 10 kort i första given, sedan 9, 8 … ner till 1 och sedan upp till 10 igen. Med 6 spelare är högsta antalet 8 kort och med 7 spelare 7 kort. Given går vidare åt vänster.',
    '## Trumf',
    'Efter given vänds nästa kort i leken upp och dess färg är **trumf** under given. I varianten utan trumf finns ingen trumf.',
    '## Budgivning',
    '- Med början till vänster om given bjuder varje spelare ett tal från 0 upp till antalet kort på handen. Alla ser buden.',
    '- **Kroken** (valfritt): given, som bjuder sist, får inte bjuda så att summan av buden blir lika med antalet stick. Då måste minst en spelare misslyckas.',
    '## Spelet',
    '- Spelaren till vänster om given spelar ut. Du måste **bekänna färg** om du kan, annars får du lägga vad du vill (en trumf vinner).',
    '- Högsta trumf, eller högsta kortet i utspelad färg, tar sticket.',
    '## Poäng',
    '- Exakt bud: **10 poäng plus budet** (bjud 3, ta 3 = 13 poäng).',
    '- Ett klarat nollbud ger **5 poäng** med plumpregeln (annars 10).',
    '- Missat bud ger inget – du har "plumpat".',
    'Efter sista given vinner den som har högst summa.',
    '## Tips',
    '- Räkna dina säkra stick: ess och höga trumf. Låga kort vinner nästan aldrig när många spelar.',
    '- När du har dina stick, gör dig av med höga kort tidigt.',
    '- Titta på de andras bud: har bordet bjudit för lite kommer sticken att hamna hos dig.',
  ],
  variants: {
    classic: { name: 'Svensk plump', desc: '10 kort ner till 1 och upp igen, uppvänd trumf, klarat nollbud ger 5.' },
    notrump: { name: 'Plump utan trumf', desc: 'Som svensk plump men utan trumf.' },
    ohhell: { name: 'Oh Hell', desc: 'Bara nedåt, uppvänd trumf, nollbud ger 10, given har kroken.' },
  },
  options: {
    sequence: { name: 'Antal kort', values: { down: 'Bara nedåt (10 → 1)', downup: 'Ner och upp (10 → 1 → 10)', up: 'Bara uppåt (1 → 10)' } },
    trump: { name: 'Trumf', values: { turned: 'Uppvänt kort', none: 'Ingen trumf' } },
    plump: { name: 'Nollbud', values: { true: 'Ger 5', false: 'Ger 10' } },
    hook: { name: 'Kroken (begränsning för given)', values: { true: 'På', false: 'Av' } },
  },
  bidN: 'Bjud {n}',
  lblWon: 'Tagit {n}', lblBid: 'Bud {b} · Tagit {n}', badgeExact: 'Exakt!',
  tricksN: '{n} stick',
  stockLbl: 'Lek',
  infoRound: 'Giv {r} av {of} – {n} kort',
  infoTrump: 'Trumf: {suit}', infoNoTrump: 'Ingen trumf',
  infoBids: 'Bud: {n} av {m} stick',
  infoHook: 'Kroken: given får inte göra buden jämna',
  promptBid: 'Hur många stick tar du? ({n} kort)',
  promptBidHook: 'Du är giv: summan får inte bli {n}',
  promptLead: 'Din tur att spela ut',
  promptFollow: 'Din tur – bekänn färg om du kan',
  promptRoundEnd: 'Given är slut',
  promptOver: 'Spelet är slut',
  colRound: '#', colSeat: '{seat}',
  msgBid: '{player} bjuder {n}',
  msgOver: 'Överbjudet: {n} bjudna för {m} stick', msgUnder: 'Underbjudet: {n} bjudna för {m} stick', msgEven: 'Buden går jämnt ut: {n}',
  msgTakes: '{player} tar sticket',
  msgBust: '{player} har tagit för många stick!',
  msgPlump: '{player} plumpade',
  msgWins: '{player} vinner spelet',
};

game.text = { en: EN, sv: SV };
export default game;
