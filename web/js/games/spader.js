// Spader / Spades – partnership bidding game, spades always trump.
import { newDeck, shuffle, nextSeat, clone, blunder, rand } from '../core/cards.js';
import {
  mergeRules, num, bool, followCards, winnerOf, rv, handZones, trickZone, wonZone, isBoss,
  scoreTable, teamCols, sampleDeal, heuristicCard, mcChoose, noteVoid, unseenFor, pickRandom, rollout,
} from './lib/trick.js';

const game = {
  id: 'spader',
  family: 'trick',
  players: { min: 4, max: 4, def: 4 },
  teams: true,
  variants: [
    { id: 'classic', opts: { target: 500, blindNil: false, nil: true } },
    { id: 'blind', opts: { target: 500, blindNil: true, nil: true } },
    { id: 'short', opts: { target: 250, blindNil: false, nil: true } },
  ],
  options: [
    { id: 'target', type: 'select', values: [250, 500], def: 500 },
    { id: 'blindNil', type: 'bool', def: false },
  ],

  setup({ players = 4, variant = 'classic', opts = {}, seed = 1, dealer = 0 } = {}) {
    if (players !== 4) throw new Error('spader needs 4 players');
    const { variant: vid, rules } = mergeRules(game, variant, opts);
    rules.target = num(rules.target, 500);
    rules.blindNil = bool(rules.blindNil);
    const st = {
      game: 'spader', variant: vid, rules, players: 4, rng: (seed | 0) || 1, dealer: dealer % 4,
      hand: 0, team: [0, 0], bags: [0, 0], history: [], over: false, phase: 'bid',
    };
    startHand(st, []);
    return st;
  },

  turn(st) {
    return st.phase === 'bid' || st.phase === 'play' ? st.turnSeat : null;
  },

  actions(st, seat) {
    if (st.turnSeat !== seat) return [];
    if (st.phase === 'bid') {
      if (canBlind(st, seat) && !st.looked[seat]) return [
        { type: 'bid', value: 'blind', key: 'g.bidBlind' },
        { type: 'look', key: 'g.look' },
      ];
      const partner = st.bids[(seat + 2) % 4];
      const max = 13 - (typeof partner === 'number' ? partner : 0);
      const out = [];
      for (let k = 0; k <= max; k++) {
        if (k === 0 && !st.rules.nil) continue;
        out.push({ type: 'bid', value: k, key: k === 0 ? 'g.bidNil' : 'g.bidN', params: { n: k } });
      }
      return out;
    }
    if (st.phase !== 'play') return [];
    return legalCards(st, seat).map((card) => ({ type: 'play', card }));
  },

  apply(st0, seat, act) {
    const legal = game.actions(st0, seat);
    if (!legal.some((a) => a.type === act.type && a.card === act.card && a.value === act.value)) throw new Error('illegal action');
    const st = clone(st0);
    const ev = [];
    if (act.type === 'look') {
      st.looked[seat] = true;
      return { state: st, events: [{ type: 'msg', key: 'g.msgLook', params: { player: seat } }] };
    }
    if (act.type === 'bid') {
      st.bids[seat] = act.value === 'blind' ? 0 : act.value;
      st.blind[seat] = act.value === 'blind';
      st.looked[seat] = true;
      ev.push({ type: 'bid', seat, value: act.value });
      ev.push({ type: 'msg', key: act.value === 'blind' ? 'g.msgBlind' : act.value === 0 ? 'g.msgNil' : 'g.msgBid', params: { player: seat, n: act.value } });
      if (act.value === 'blind' || act.value === 0) ev.push({ type: 'mood', seat, mood: act.value === 'blind' ? 'smug' : 'thinking' });
      if (st.bids.every((b) => b !== null)) {
        st.phase = 'play';
        st.turnSeat = nextSeat(st.dealer, 4);
      } else st.turnSeat = nextSeat(seat, 4);
      return { state: st, events: ev };
    }
    playCard(st, seat, act.card, ev);
    return { state: st, events: ev };
  },

  view(st, viewer) {
    const zones = handZones(st.hands, viewer, 'S');
    if (viewer >= 0 && st.phase === 'bid' && canBlind(st, viewer) && !st.looked[viewer]) zones[viewer].cards = st.hands[viewer].map(() => null);
    zones.push(trickZone(st.trick));
    for (let s = 0; s < 4; s++) zones.push(wonZone(s, st.tricks[s]));
    const seats = Array.from({ length: 4 }, (_, s) => ({
      score: st.team[s % 2], team: s % 2, active: st.turnSeat === s, dealer: s === st.dealer,
      label: st.bids[s] === null ? { key: 'g.lblNoBid', params: { n: st.tricks[s] } }
        : st.blind[s] ? { key: 'g.lblBlind', params: { n: st.tricks[s] } }
          : st.bids[s] === 0 ? { key: 'g.lblNil', params: { n: st.tricks[s] } }
            : { key: 'g.lblBid', params: { b: st.bids[s], n: st.tricks[s] } },
    }));
    const info = [
      { key: 'g.infoTarget', params: { n: st.rules.target } },
      { key: 'g.infoTrump' },
      { key: st.broken ? 'g.infoBroken' : 'g.infoNotBroken' },
      { key: 'g.infoBags', params: { a: st.bags[0], b: st.bags[1] } },
    ];
    if (st.bids.every((b) => b !== null)) info.push({ key: 'g.infoContracts', params: { a: contract(st, 0), b: contract(st, 1) } });
    let prompt;
    if (st.over) prompt = { key: 'g.promptOver' };
    else if (st.phase === 'roundEnd') prompt = { key: 'g.promptRoundEnd' };
    else if (viewer === st.turnSeat) {
      if (st.phase === 'bid') prompt = { key: canBlind(st, viewer) && !st.looked[viewer] ? 'g.promptBlind' : 'g.promptBid' };
      else prompt = { key: st.trick.length ? 'g.promptFollow' : 'g.promptLead' };
    }
    return { seats, zones, trump: 'S', info, prompt, table: scoreTable(teamCols(), st.history, st.team) };
  },

  ai(st, seat, skill = 2) {
    if (st.phase === 'bid') return bidAI(st, seat, skill);
    const legal = legalCards(st, seat);
    if (legal.length === 1) return { type: 'play', card: legal[0] };
    if (blunder(st, skill)) return { type: 'play', card: pickRandom(st, legal) };
    if (skill >= 4) return { type: 'play', card: mcPlay(st, seat, legal, skill === 5 ? 32 : 14) };
    return { type: 'play', card: heuristicPlay(st, seat, legal, skill) };
  },

  status(st) {
    const scores = [0, 1, 2, 3].map((s) => st.team[s % 2]);
    const ranking = [0, 1, 2, 3].sort((a, b) => scores[b] - scores[a] || (a % 2) - (b % 2) || a - b);
    return {
      over: st.over, roundOver: st.phase === 'roundEnd' && !st.over,
      winners: st.over ? [0, 1, 2, 3].filter((s) => s % 2 === st.winTeam) : [],
      scores, ranking,
    };
  },

  nextRound(st0) {
    const st = clone(st0);
    if (st.phase !== 'roundEnd' || st.over) return st;
    st.hand++;
    st.dealer = nextSeat(st.dealer, 4);
    startHand(st, []);
    return st;
  },
};

// ---------------------------------------------------------------- rules

const canBlind = (st, seat) => st.rules.blindNil && st.rules.nil && st.team[1 - (seat % 2)] - st.team[seat % 2] >= 100 && st.bids[(seat + 2) % 4] !== 0;

function startHand(st, ev) {
  st.deck = newDeck();
  const cards = shuffle(st.deck.slice(), st);
  st.hands = [[], [], [], []];
  cards.forEach((c, i) => st.hands[(st.dealer + 1 + i) % 4].push(c));
  st.trick = [];
  st.played = [];
  st.won = [[], [], [], []];
  st.tricks = [0, 0, 0, 0];
  st.voids = [{}, {}, {}, {}];
  st.bids = [null, null, null, null];
  st.blind = [false, false, false, false];
  st.looked = [false, false, false, false];
  st.broken = false;
  st.phase = 'bid';
  st.turnSeat = nextSeat(st.dealer, 4);
  ev.push({ type: 'shuffle' });
}

function legalCards(st, seat) {
  const hand = st.hands[seat];
  if (!st.trick.length) {
    if (!st.broken) {
      const ns = hand.filter((c) => c[1] !== 'S');
      if (ns.length) return ns;
    }
    return hand.slice();
  }
  return followCards(hand, st.trick);
}

function contract(st, t) {
  return [t, t + 2].reduce((a, s) => a + (st.bids[s] > 0 ? st.bids[s] : 0), 0);
}

function playCard(st, seat, card, ev) {
  noteVoid(st.voids, seat, st.trick, card);
  st.hands[seat].splice(st.hands[seat].indexOf(card), 1);
  st.trick.push({ seat, card });
  st.played.push(card);
  ev.push({ type: 'play', seat, card, to: 'trick' });
  if (card[1] === 'S' && !st.broken) {
    st.broken = true;
    ev.push({ type: 'msg', key: 'g.msgBroken' });
  }
  if (st.trick.length < 4) {
    st.turnSeat = nextSeat(seat, 4);
    return;
  }
  const win = st.trick[winnerOf(st.trick, 'S')].seat;
  const cards = st.trick.map((p) => p.card);
  st.won[win].push(...cards);
  st.tricks[win]++;
  st.trick = [];
  ev.push({ type: 'trick', winner: win, cards });
  ev.push({ type: 'take', seat: win, cards, from: 'trick' });
  ev.push({ type: 'msg', key: 'g.msgTakes', params: { player: win } });
  if (st.bids[win] === 0 && st.tricks[win] === 1) {
    ev.push({ type: 'msg', key: 'g.msgNilBroken', params: { player: win } });
    ev.push({ type: 'mood', seat: win, mood: 'angry' });
  }
  st.turnSeat = win;
  if (st.hands.every((h) => h.length === 0)) scoreHand(st, ev);
}

/** Hand score for both teams: { delta: [a,b], bags: [a,b] } (bags this hand). */
export function handScore(bids, blind, tricks) {
  const delta = [0, 0];
  const bags = [0, 0];
  for (let t = 0; t < 2; t++) {
    let c = 0, got = 0;
    for (const s of [t, t + 2]) {
      if (bids[s] === 0) {
        const v = blind[s] ? 200 : 100;
        delta[t] += tricks[s] === 0 ? v : -v;
        bags[t] += tricks[s];
      } else {
        c += bids[s];
        got += tricks[s];
      }
    }
    if (c > 0) {
      if (got >= c) {
        delta[t] += 10 * c + (got - c);
        bags[t] += got - c;
      } else delta[t] -= 10 * c;
    }
  }
  return { delta, bags };
}

function scoreHand(st, ev) {
  const { delta, bags } = handScore(st.bids, st.blind, st.tricks);
  for (let t = 0; t < 2; t++) {
    st.bags[t] += bags[t];
    if (st.bags[t] >= 10) {
      st.bags[t] -= 10;
      delta[t] -= 100;
      ev.push({ type: 'msg', key: 'g.msgBagPenalty', params: { player: t, seat: t + 2 } });
    }
    st.team[t] += delta[t];
  }
  st.history.push(delta.slice());
  for (let s = 0; s < 4; s++) ev.push({ type: 'score', seat: s, delta: delta[s % 2] });
  for (let s = 0; s < 4; s++) ev.push({ type: 'mood', seat: s, mood: delta[s % 2] > delta[1 - (s % 2)] ? 'happy' : 'sad' });
  ev.push({ type: 'round', scores: [0, 1, 2, 3].map((s) => st.team[s % 2]) });
  st.phase = 'roundEnd';
  st.turnSeat = null;
  const t = st.rules.target;
  let w = -1;
  if (Math.max(...st.team) >= t && st.team[0] !== st.team[1]) w = st.team[0] > st.team[1] ? 0 : 1;
  else if (Math.min(...st.team) <= -t) w = st.team[0] > st.team[1] ? 0 : 1; // mercy rule
  if (w >= 0) {
    st.over = true;
    st.winTeam = w;
    st.phase = 'over';
    ev.push({ type: 'win', seats: [w, w + 2] });
    ev.push({ type: 'msg', key: 'g.msgWins', params: { player: w, seat: w + 2 } });
  }
}

// ---------------------------------------------------------------- AI

export function estimateTricks(hand) {
  const by = { S: [], H: [], D: [], C: [] };
  for (const c of hand) by[c[1]].push(rv(c));
  let e = 0;
  const sp = by.S.length;
  for (const s of ['H', 'D', 'C']) {
    const r = by[s];
    const len = r.length;
    if (r.includes(14)) e += len <= 6 ? 1 : 0.5;
    if (r.includes(13)) e += len >= 2 && len <= 5 ? 0.8 : len === 1 ? 0.2 : 0.4;
    if (r.includes(12) && len >= 3 && len <= 4) e += 0.3;
    if (len === 0 && sp >= 3) e += 0.9;
    if (len === 1 && sp >= 3) e += 0.5;
  }
  for (const v of by.S) {
    if (v === 14) e += 1;
    else if (v === 13) e += sp >= 2 ? 1 : 0.4;
    else if (v === 12) e += sp >= 3 ? 0.7 : 0.2;
  }
  if (sp > 3) e += sp - 3;
  return e;
}

function nilOk(hand) {
  const sp = hand.filter((c) => c[1] === 'S');
  if (sp.some((c) => rv(c) >= 11) || sp.length > 3) return false;
  const high = hand.filter((c) => rv(c) >= 13).length;
  if (high > 0) return false;
  for (const s of ['H', 'D', 'C']) {
    const r = hand.filter((c) => c[1] === s).map(rv);
    if (r.length && r.length <= 2 && Math.min(...r) >= 10) return false;
  }
  return true;
}

function bidAI(st, seat, skill) {
  const acts = game.actions(st, seat);
  if (acts.some((a) => a.value === 'blind')) {
    const deficit = st.team[1 - (seat % 2)] - st.team[seat % 2];
    const p = deficit >= 200 ? 0.35 : 0.1;
    return rand(st) < p * (skill >= 2 ? 1 : 0.5) ? { type: 'bid', value: 'blind' } : { type: 'look' };
  }
  const values = acts.map((a) => a.value);
  if (blunder(st, skill)) return { type: 'bid', value: pickRandom(st, values) };
  const hand = st.hands[seat];
  let e = estimateTricks(hand);
  if (skill >= 4) e = (e + mcEstimate(st, seat, skill === 5 ? 24 : 10)) / 2;
  if (skill <= 1) e += rand(st) * 2 - 0.8;
  if (skill >= 2 && values.includes(0) && nilOk(hand) && e < 1.6) return { type: 'bid', value: 0 };
  let b = Math.max(1, Math.round(e - (skill >= 3 ? 0.15 : 0)));
  // partner already bid a lot -> be careful with the team total
  const pb = st.bids[(seat + 2) % 4];
  if (skill >= 3 && typeof pb === 'number' && pb + b > 13) b = 13 - pb;
  b = Math.min(b, Math.max(...values));
  if (!values.includes(b)) b = values.find((v) => v > 0) ?? values[0];
  return { type: 'bid', value: b };
}

function mcEstimate(st, seat, samples) {
  const unseen = unseenFor(st.deck, st.hands[seat], []);
  let tot = 0;
  for (let i = 0; i < samples; i++) {
    const hands = sampleDeal(st, { seat, sizes: [13, 13, 13, 13], unseen });
    hands[seat] = st.hands[seat].slice();
    const w = { n: 4, trump: 'S', broken: false, turn: nextSeat(st.dealer, 4), trick: [], hands, tricks: [0, 0, 0, 0], pts: [0, 0, 0, 0] };
    rollout(w, { wants: () => true, partner: (s) => (s + 2) % 4, noLead: 'S' });
    tot += w.tricks[seat];
  }
  return tot / samples;
}

function wantsFn(bids, tricks) {
  return (s, w) => {
    const t = tricks || w.tricks;
    if (bids[s] === 0) return false;
    const p = (s + 2) % 4;
    const c = (bids[s] || 0) + (bids[p] > 0 ? bids[p] : 0);
    const got = t[s] + (bids[p] > 0 ? t[p] : 0);
    return got < c || bids[p] === 0;
  };
}

function heuristicPlay(st, seat, legal, skill) {
  const want = wantsFn(st.bids, st.tricks)(seat);
  const playedSet = new Set(st.played);
  const boss = skill >= 3 ? (c) => isBoss(c, playedSet, st.hands[seat]) : null;
  const partner = (seat + 2) % 4;
  return heuristicCard(legal, {
    trick: st.trick, seat, n: 4, trump: 'S', want, partner, boss,
    partnerWants: st.bids[partner] !== 0,
  });
}

function mcPlay(st, seat, legal, samples) {
  const unseen = unseenFor(st.deck, st.hands[seat], st.played);
  const sizes = st.hands.map((h) => h.length);
  const base = { n: 4, trump: 'S', broken: st.broken, turn: seat, trick: st.trick.slice(), tricks: st.tricks.slice(), pts: [0, 0, 0, 0] };
  const ctx = { wants: wantsFn(st.bids), partner: (s) => (s + 2) % 4, noLead: 'S' };
  const me = seat % 2;
  const evaluate = (w) => {
    const { delta, bags } = handScore(st.bids, st.blind, w.tricks);
    const v = (t) => delta[t] - (st.bags[t] + bags[t] >= 10 ? 100 : bags[t] * 3);
    return v(me) - v(1 - me);
  };
  return mcChoose({
    legal, samples, ctx, evaluate,
    makeWorld: () => {
      const hands = sampleDeal(st, { seat, sizes, unseen, voids: st.voids });
      hands[seat] = st.hands[seat].slice();
      return { ...base, hands };
    },
  });
}

// ---------------------------------------------------------------- text

const EN = {
  name: 'Spades',
  short: 'Bid your tricks with your partner – spades are always trump',
  rules: [
    '## Goal',
    'Spades is played by four players in two partnerships (you and the player opposite). Each hand the partners bid how many tricks they will take and try to take at least that many. The first side to reach the target score (500) wins.',
    '## Bidding',
    '- All 52 cards are dealt, 13 each. Starting left of the dealer, each player bids a number of tricks from 1 to 13, or **Nil** (zero).',
    '- The two non-nil bids of a partnership are added together: that is the side\'s **contract**.',
    '- **Blind nil** (optional): a player whose side is behind by 100 points or more may bid blind nil before looking at their cards.',
    '## Play',
    '- The player to the dealer\'s left leads to the first trick. You must **follow suit** if you can; otherwise you may play any card.',
    '- **Spades are always trump.** The highest spade wins the trick, otherwise the highest card of the suit led.',
    '- Spades may not be led until a spade has been played on an earlier trick ("spades are broken"), unless you only have spades.',
    '## Scoring',
    '- Making the contract: **10 points per trick bid**, plus **1 point per extra trick** (a "bag").',
    '- Failing the contract: **minus 10 points per trick bid**.',
    '- Nil: **+100** if the nil bidder takes no tricks, **−100** if they take any (their tricks count as bags but not toward the partner\'s bid). Blind nil scores ±200.',
    '- Every time a side collects **10 bags**, it loses 100 points.',
    '- A side that falls to minus the target score loses at once.',
    '## Tips',
    '- Count aces and kings as sure tricks, long spades as extra tricks.',
    '- Protect your partner\'s nil by winning tricks they would otherwise have to take.',
    '- Avoid overtricks when your contract is already made.',
  ],
  variants: {
    classic: { name: 'Classic', desc: 'Partnerships, nil bids, bags, game to 500.' },
    blind: { name: 'With blind nil', desc: 'A side behind by 100 may bid blind nil for ±200.' },
    short: { name: 'Short game', desc: 'Like classic but game to 250.' },
  },
  options: {
    target: { name: 'Game to', values: { 250: '250 points', 500: '500 points' } },
    blindNil: { name: 'Blind nil', values: { true: 'Allowed', false: 'Not allowed' } },
  },
  bidN: 'Bid {n}', bidNil: 'Nil', bidBlind: 'Blind nil', look: 'Look at cards',
  lblNoBid: 'No bid · Won {n}', lblBid: 'Bid {b} · Won {n}', lblNil: 'Nil · Won {n}', lblBlind: 'Blind nil · Won {n}',
  tricksN: '{n} tricks',
  infoTarget: 'Game to {n} points',
  infoTrump: 'Trump: spades',
  infoBroken: 'Spades are broken',
  infoNotBroken: 'Spades are not broken yet',
  infoBags: 'Bags: {a} – {b}',
  infoContracts: 'Contracts: {a} – {b}',
  promptBid: 'How many tricks will you take?',
  promptBlind: 'Bid blind nil, or look at your cards',
  promptLead: 'Your lead – play a card',
  promptFollow: 'Your turn – follow suit if you can',
  promptRoundEnd: 'The hand is over',
  promptOver: 'Game over',
  colRound: '#', colTeam: '{seat} & {player}',
  msgBid: '{player} bids {n}', msgNil: '{player} bids nil!', msgBlind: '{player} bids blind nil!', msgLook: '{player} looks at the cards',
  msgBroken: 'Spades are broken!',
  msgTakes: '{player} takes the trick',
  msgNilBroken: '{player}\'s nil is broken',
  msgBagPenalty: '{player} & {seat} collected 10 bags: −100',
  msgWins: '{player} & {seat} win the game',
};

const SV = {
  name: 'Spader',
  short: 'Bjud dina stick med din partner – spader är alltid trumf',
  rules: [
    '## Mål',
    'Spader spelas av fyra spelare i två par (du och den mitt emot). I varje giv bjuder spelarna hur många stick de ska ta och försöker ta minst så många. Det par som först når målpoängen (500) vinner.',
    '## Budgivning',
    '- Alla 52 kort delas ut, 13 var. Med början till vänster om given bjuder varje spelare ett antal stick från 1 till 13, eller **noll** (nil).',
    '- Parets två bud som inte är noll läggs ihop: det är parets **kontrakt**.',
    '- **Blind noll** (valfritt): en spelare vars par ligger minst 100 poäng efter får bjuda blind noll innan hon eller han tittar på korten.',
    '## Spelet',
    '- Spelaren till vänster om given spelar ut till första sticket. Du måste **bekänna färg** om du kan, annars får du lägga valfritt kort.',
    '- **Spader är alltid trumf.** Högsta spader tar sticket, annars högsta kortet i utspelad färg.',
    '- Spader får inte spelas ut förrän en spader lagts i ett tidigare stick ("spader är brutet"), om man inte bara har spader.',
    '## Poäng',
    '- Klarat kontrakt: **10 poäng per bjudet stick** plus **1 poäng per övertrick** (ett "övertrick" eller "bag").',
    '- Brustet kontrakt: **minus 10 poäng per bjudet stick**.',
    '- Noll: **+100** om nollbjudaren inte tar något stick, **−100** om hon eller han tar något (de sticken räknas som övertrick men inte till partnerns bud). Blind noll ger ±200.',
    '- Varje gång ett par samlat **10 övertrick** förlorar det 100 poäng.',
    '- Ett par som hamnar på minus målpoängen förlorar direkt.',
    '## Tips',
    '- Räkna ess och kungar som säkra stick och långa spader som extra stick.',
    '- Skydda partnerns nollbud genom att ta de stick som partnern annars måste ta.',
    '- Undvik övertrick när kontraktet redan är klart.',
  ],
  variants: {
    classic: { name: 'Klassisk', desc: 'Par, nollbud, övertrick, spel till 500.' },
    blind: { name: 'Med blind noll', desc: 'Ett par som ligger 100 efter får bjuda blind noll för ±200.' },
    short: { name: 'Kort spel', desc: 'Som klassisk men spel till 250.' },
  },
  options: {
    target: { name: 'Spel till', values: { 250: '250 poäng', 500: '500 poäng' } },
    blindNil: { name: 'Blind noll', values: { true: 'Tillåtet', false: 'Inte tillåtet' } },
  },
  bidN: 'Bjud {n}', bidNil: 'Noll', bidBlind: 'Blind noll', look: 'Titta på korten',
  lblNoBid: 'Inget bud · Tagit {n}', lblBid: 'Bud {b} · Tagit {n}', lblNil: 'Noll · Tagit {n}', lblBlind: 'Blind noll · Tagit {n}',
  tricksN: '{n} stick',
  infoTarget: 'Spel till {n} poäng',
  infoTrump: 'Trumf: spader',
  infoBroken: 'Spader är brutet',
  infoNotBroken: 'Spader är inte brutet än',
  infoBags: 'Övertrick: {a} – {b}',
  infoContracts: 'Kontrakt: {a} – {b}',
  promptBid: 'Hur många stick tar du?',
  promptBlind: 'Bjud blind noll, eller titta på korten',
  promptLead: 'Din tur att spela ut',
  promptFollow: 'Din tur – bekänn färg om du kan',
  promptRoundEnd: 'Given är slut',
  promptOver: 'Spelet är slut',
  colRound: '#', colTeam: '{seat} & {player}',
  msgBid: '{player} bjuder {n}', msgNil: '{player} bjuder noll!', msgBlind: '{player} bjuder blind noll!', msgLook: '{player} tittar på korten',
  msgBroken: 'Spader är brutet!',
  msgTakes: '{player} tar sticket',
  msgNilBroken: '{player}s nollbud sprack',
  msgBagPenalty: '{player} & {seat} har samlat 10 övertrick: −100',
  msgWins: '{player} & {seat} vinner spelet',
};

game.text = { en: EN, sv: SV };
export default game;
