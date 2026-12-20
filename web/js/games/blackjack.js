// Blackjack (Tjugoett) – 1 to 6 seats against the house dealer.
// Pure rules engine, see docs/INTERFACES.md §2.
//
// The dealer is not a seat: its cards are the `dealer` groups zone (at:'top').
// Dealer play happens inside apply() once the last seat has finished; every
// dealer card produces a { type:'flip', card, zone:'dealer' } event (the hole
// card first arrives as { type:'deal', seat:-1, zone:'dealer', count:1 }).
// Each seat's hands are a `groups` zone `hands<seat>` (all player cards are
// dealt face up, so they are public).
import { newDeck, shuffle, clone, pipValue, blunder, randInt } from '../core/cards.js';
import { mergeOpts, requireAction, bestSeats, rankSeats, scoreTable, msg, mood } from './lib/shedlib.js';

const CHIPS = [10, 25, 50, 100];
const MIN_BET = 10;
const MAX_BET = 500;

/** Best total of a hand: { t, soft } (soft = an ace counted as 11). */
export function handValue(cards) {
  let t = 0, ace = false;
  for (const c of cards) {
    t += pipValue(c);
    if (c[0] === 'A') ace = true;
  }
  if (ace && t + 10 <= 21) return { t: t + 10, soft: true };
  return { t, soft: false };
}
/** Hi-Lo card counting tag. */
export const hiLo = (c) => ('23456'.includes(c[0]) ? 1 : 'TJQKA'.includes(c[0]) ? -1 : 0);
const isNatural = (h) => !h.split && h.cards.length === 2 && handValue(h.cards).t === 21;

const G = {
  id: 'blackjack',
  family: 'banking',
  players: { min: 1, max: 6, def: 3 },
  teams: false,
  variants: [
    { id: 'vegas', opts: { decks: 6, pen: 0.75, hole: true, doubleOn: 'any', das: true, splits: 3, surrender: false, insurance: true } },
    { id: 'european', opts: { decks: 6, pen: 0.75, hole: false, doubleOn: '9-11', das: false, splits: 3, surrender: false, insurance: false } },
    { id: 'atlantic', opts: { decks: 8, pen: 0.8, hole: true, doubleOn: 'any', das: true, splits: 3, surrender: true, insurance: true } },
    { id: 'simple', opts: { decks: 1, pen: 0.6, hole: true, doubleOn: 'any', das: false, splits: 0, surrender: false, insurance: false } },
  ],
  options: [
    { id: 'startChips', type: 'select', values: [500, 1000, 2000], def: 1000 },
    { id: 'hands', type: 'select', values: [10, 20, 30], def: 10 },
    { id: 'soft17', type: 'select', values: ['stand', 'hit'], def: 'stand' },
    { id: 'bjPays', type: 'select', values: ['3:2', '6:5'], def: '3:2' },
    { id: 'surrender', type: 'bool', def: false },
    { id: 'insurance', type: 'bool', def: true },
  ],
  text: {
    en: {
      name: 'Blackjack',
      short: 'Beat the dealer without going over 21',
      rules: [
        '## Goal',
        'Beat the **dealer**: finish closer to 21 than the dealer without going over. Every seat plays against the dealer, not against each other. After the chosen number of hands the seat with the most chips wins; a seat that cannot cover the minimum bet is out.',
        '## Card values',
        'Two to ten count their pip value, jack, queen and king count **10**, an ace counts **1 or 11**. A hand with an ace counted as 11 is **soft**.',
        '## A hand',
        '- Place your bet with the chip buttons (10–500) and press **Deal**.',
        '- Everyone gets two cards face up; the dealer gets one up and one face down (the **hole card**). In European rules the dealer takes the second card only after all players have acted.',
        '- An ace and a ten-card in the first two cards is a **blackjack** and pays 3:2 (6:5 with that option).',
        '- **Hit** takes a card, **stand** keeps your total. **Double** doubles the bet for exactly one more card (European: only on 9, 10 or 11). **Split** turns a pair into two hands with a bet each (up to three splits; split aces get one card each).',
        '- **Surrender** (where allowed) gives up the hand and returns half the bet. **Insurance** is offered when the dealer shows an ace: half your bet, paying 2:1 if the dealer has blackjack.',
        '## The dealer',
        'The dealer has no choices: they draw to 16 and stand on 17 (on soft 17 they stand, or hit with that option). Going over 21 is a **bust** – a busted player always loses, even if the dealer busts too.',
        '## Variants',
        '- **Las Vegas**: 6 decks, peek for blackjack, double on any two cards, double after split.',
        '- **European**: no hole card, double on 9–11 only; a dealer blackjack also takes doubles and splits.',
        '- **Atlantic City**: 8 decks, late surrender, double after split.',
        '- **Simple**: one deck, no splits or insurance – good for beginners.',
        '## Basic strategy in short',
        'Stand on hard 17+. Stand on 13–16 against a dealer 2–6, hit against 7–ace. Double 11 always and 10 against 2–9. Always split aces and eights, never tens or fives.',
      ],
      variants: {
        vegas: { name: 'Las Vegas', desc: 'Six decks, dealer peeks and stands on soft 17, double after split.' },
        european: { name: 'European', desc: 'No hole card; double on 9–11 only.' },
        atlantic: { name: 'Atlantic City', desc: 'Eight decks, late surrender, double after split.' },
        simple: { name: 'Simple', desc: 'One deck, no splits or insurance – kid friendly.' },
      },
      options: {
        startChips: { name: 'Starting chips', values: { 500: '500 chips', 1000: '1000 chips', 2000: '2000 chips' } },
        hands: { name: 'Hands in the match', values: { 10: '10 hands', 20: '20 hands', 30: '30 hands' } },
        soft17: { name: 'Dealer on soft 17', values: { stand: 'Stands', hit: 'Hits' } },
        bjPays: { name: 'Blackjack pays', values: { '3:2': '3 to 2', '6:5': '6 to 5' } },
        surrender: { name: 'Late surrender' },
        insurance: { name: 'Insurance' },
      },
      colRound: '#', colSeat: '{seat}',
      bet: 'Bet {n}', clearBet: 'Clear bet', deal: 'Deal', insure: 'Insure ({n})', noInsure: 'No insurance', surrender: 'Surrender',
      chipsLabel: '{chips} chips · bet {bet}', outLabel: 'Out of chips', dealerTotal: 'Dealer: {n}', handTotal: '{n} · bet {bet}',
      shoe: 'Shoe', usedPile: 'Discards',
      handNo: 'Hand {n} of {of}', infoDecks: '{n} decks', infoDeck1: 'Single deck', infoS17: 'Dealer stands on soft 17', infoH17: 'Dealer hits soft 17',
      infoPays: 'Blackjack pays {p}', infoNoHole: 'No hole card', limits: 'Bets {min}–{max}',
      promptBet: 'Place your bet and press Deal', promptIns: 'The dealer shows an ace – insurance?', promptPlay: 'Your hand: {n} – hit or stand?',
      waiting: 'Waiting for {player}', roundOver: 'Hand over',
      resBJ: '{player}: Blackjack!', resWin: '{player} wins {n}', resLose: '{player} loses', resPush: '{player}: push',
      resBust: '{player} busts', resSurrender: '{player} surrenders', dealerBJ: 'The dealer has blackjack', dealerBust: 'The dealer busts with {n}',
      dealerStands: 'The dealer stands on {n}', insPays: '{player}\'s insurance pays {n}', bets: '{player} bets {n}', split: '{player} splits',
      doubles: '{player} doubles', outOfChips: '{player} is out of chips', shuffled: 'The shoe is reshuffled', wins: '{player} wins the match',
    },
    sv: {
      name: 'Blackjack',
      short: 'Slå given utan att gå över 21',
      rules: [
        '## Mål',
        'Slå **dealern**: kom närmare 21 än dealern utan att gå över. Varje plats spelar mot dealern, inte mot varandra. Efter valt antal givar vinner platsen med flest marker; den som inte kan satsa minsta insatsen är ute.',
        '## Kortens värde',
        'Två till tio räknas efter valör, knekt, dam och kung är **10**, ess är **1 eller 11**. En hand där esset räknas som 11 är **mjuk**.',
        '## En giv',
        '- Lägg din insats med markknapparna (10–500) och tryck **Dela ut**.',
        '- Alla får två kort med framsidan upp; dealern får ett uppvänt och ett nedvänt (**hålkortet**). Med europeiska regler tar dealern sitt andra kort först när alla spelare är klara.',
        '- Ess och ett tiokort som de två första korten är **blackjack** och ger 3:2 (6:5 med den regeln).',
        '- **Kort** ger ett kort till, **stanna** behåller summan. **Dubbla** dubblar insatsen för exakt ett kort till (europeiskt: bara på 9, 10 eller 11). **Dela** gör ett par till två händer med var sin insats (upp till tre delningar; delade ess får ett kort var).',
        '- **Ge upp** (där det är tillåtet) lämnar handen och ger tillbaka halva insatsen. **Försäkring** erbjuds när dealern visar ess: halva insatsen, som ger 2:1 om dealern har blackjack.',
        '## Dealern',
        'Dealern har inga val: drar till 16 och stannar på 17 (stannar på mjuk 17, eller drar med den regeln). Över 21 är **tjock** – en spelare som blir tjock förlorar alltid, även om dealern också blir tjock.',
        '## Varianter',
        '- **Las Vegas**: 6 kortlekar, dealern tittar efter blackjack, dubbla på alla två kort, dubbla efter delning.',
        '- **Europeisk**: inget hålkort, dubbla bara på 9–11; dealerns blackjack tar även dubblingar och delningar.',
        '- **Atlantic City**: 8 kortlekar, sen kapitulation (ge upp), dubbla efter delning.',
        '- **Enkel**: en kortlek, ingen delning eller försäkring – bra för nybörjare.',
        '## Grundstrategi i korthet',
        'Stanna på hård 17+. Stanna på 13–16 mot dealerns 2–6, ta kort mot 7–ess. Dubbla alltid 11 och 10 mot 2–9. Dela alltid ess och åttor, aldrig tior eller femmor.',
      ],
      variants: {
        vegas: { name: 'Las Vegas', desc: 'Sex kortlekar, dealern tittar och stannar på mjuk 17, dubbla efter delning.' },
        european: { name: 'Europeisk', desc: 'Inget hålkort; dubbla bara på 9–11.' },
        atlantic: { name: 'Atlantic City', desc: 'Åtta kortlekar, ge upp tillåtet, dubbla efter delning.' },
        simple: { name: 'Enkel', desc: 'En kortlek, ingen delning eller försäkring – barnvänlig.' },
      },
      options: {
        startChips: { name: 'Marker från start', values: { 500: '500 marker', 1000: '1000 marker', 2000: '2000 marker' } },
        hands: { name: 'Givar i matchen', values: { 10: '10 givar', 20: '20 givar', 30: '30 givar' } },
        soft17: { name: 'Dealern på mjuk 17', values: { stand: 'Stannar', hit: 'Drar' } },
        bjPays: { name: 'Blackjack ger', values: { '3:2': '3 mot 2', '6:5': '6 mot 5' } },
        surrender: { name: 'Ge upp (sen kapitulation)' },
        insurance: { name: 'Försäkring' },
      },
      colRound: '#', colSeat: '{seat}',
      bet: 'Satsa {n}', clearBet: 'Ta tillbaka insatsen', deal: 'Dela ut', insure: 'Försäkra ({n})', noInsure: 'Ingen försäkring', surrender: 'Ge upp',
      chipsLabel: '{chips} marker · insats {bet}', outLabel: 'Slut på marker', dealerTotal: 'Dealern: {n}', handTotal: '{n} · insats {bet}',
      shoe: 'Kortsko', usedPile: 'Använda kort',
      handNo: 'Giv {n} av {of}', infoDecks: '{n} kortlekar', infoDeck1: 'En kortlek', infoS17: 'Dealern stannar på mjuk 17', infoH17: 'Dealern drar på mjuk 17',
      infoPays: 'Blackjack ger {p}', infoNoHole: 'Inget hålkort', limits: 'Insats {min}–{max}',
      promptBet: 'Lägg din insats och tryck Dela ut', promptIns: 'Dealern visar ess – försäkring?', promptPlay: 'Din hand: {n} – kort eller stanna?',
      waiting: 'Väntar på {player}', roundOver: 'Given är slut',
      resBJ: '{player}: Blackjack!', resWin: '{player} vinner {n}', resLose: '{player} förlorar', resPush: '{player}: oavgjort',
      resBust: '{player} blir tjock', resSurrender: '{player} ger upp', dealerBJ: 'Dealern har blackjack', dealerBust: 'Dealern blir tjock på {n}',
      dealerStands: 'Dealern stannar på {n}', insPays: 'Försäkringen ger {player} {n}', bets: '{player} satsar {n}', split: '{player} delar',
      doubles: '{player} dubblar', outOfChips: '{player} har slut på marker', shuffled: 'Kortskon blandas om', wins: '{player} vinner matchen',
    },
  },

  setup({ players, variant, opts, seed, dealer }) {
    const { variant: vid, o } = mergeOpts(G, variant, opts);
    o.startChips = Number(o.startChips);
    o.hands = Number(o.hands);
    o.s17 = o.soft17 !== 'hit';
    o.mult = o.bjPays === '6:5' ? 1.2 : 1.5;
    const s = {
      players, rng: (seed | 0) || 1, variant: vid, o, dealer: dealer ?? 0, handNo: 0, history: [],
      chips: Array(players).fill(o.startChips), out: Array(players).fill(false),
      shoe: [], used: [], running: 0, over: false,
    };
    s.shoe = shuffle(newDeck({ decks: o.decks }), s);
    resetHand(s);
    return s;
  },

  turn(s) {
    if (s.roundOver || s.over) return null;
    const n = s.players;
    for (let i = 0; i < n; i++) {
      if (s.phase === 'bet' && !s.out[i] && !s.ready[i]) return i;
      if (s.phase === 'ins' && s.hands[i].length && !s.insDone[i]) return i;
      if (s.phase === 'play' && s.hands[i].some((h) => !h.done)) return i;
    }
    return null;
  },

  actions(s, seat) {
    if (G.turn(s) !== seat) return [];
    if (s.phase === 'bet') {
      const acts = [];
      const cap = Math.min(MAX_BET, s.chips[seat]);
      for (const v of CHIPS) if (s.bets[seat] + v <= cap) acts.push({ type: 'bet', value: v, key: 'g.bet', params: { n: v } });
      if (s.bets[seat] > 0) acts.push({ type: 'clear', key: 'g.clearBet' });
      if (s.bets[seat] >= MIN_BET) acts.push({ type: 'ready', key: 'g.deal' });
      return acts;
    }
    if (s.phase === 'ins') {
      const cost = Math.floor(s.hands[seat][0].bet / 2);
      const acts = [];
      if (cost > 0 && s.chips[seat] >= cost) acts.push({ type: 'insure', key: 'g.insure', params: { n: cost } });
      acts.push({ type: 'noinsure', key: 'g.noInsure' });
      return acts;
    }
    const hs = s.hands[seat];
    const h = hs.find((x) => !x.done);
    const acts = [{ type: 'hit', key: 'act.hit' }, { type: 'stand', key: 'act.stand' }];
    if (h.cards.length === 2) {
      const o = s.o;
      const t = handValue(h.cards).t;
      if (s.chips[seat] >= h.bet && (!h.split || o.das) && (o.doubleOn === 'any' || (t >= 9 && t <= 11))) acts.push({ type: 'double', key: 'act.double' });
      if (o.splits > 0 && hs.length <= o.splits && pipValue(h.cards[0]) === pipValue(h.cards[1]) && s.chips[seat] >= h.bet) acts.push({ type: 'split', key: 'act.split' });
      if (o.surrender && hs.length === 1 && !h.split) acts.push({ type: 'surrender', key: 'g.surrender' });
    }
    return acts;
  },

  apply(state, seat, act) {
    const a = requireAction(G.actions(state, seat), act, seat);
    const s = clone(state);
    const ev = [];
    if (s.phase === 'bet') {
      if (a.type === 'bet') (s.bets[seat] += a.value), ev.push({ type: 'bid', seat, value: s.bets[seat] });
      else if (a.type === 'clear') s.bets[seat] = 0;
      else {
        s.ready[seat] = true;
        ev.push(msg('g.bets', { player: seat, n: s.bets[seat] }));
        if (G.turn(s) === null) startHand(s, ev);
      }
      return { state: s, events: ev };
    }
    if (s.phase === 'ins') {
      if (a.type === 'insure') {
        const cost = Math.floor(s.hands[seat][0].bet / 2);
        s.chips[seat] -= cost;
        s.insured[seat] = cost;
      }
      s.insDone[seat] = true;
      if (G.turn(s) === null) afterInsurance(s, ev);
      return { state: s, events: ev };
    }
    const hs = s.hands[seat];
    const idx = hs.findIndex((x) => !x.done);
    const h = hs[idx];
    const zone = 'hands' + seat;
    if (a.type === 'hit') {
      h.cards.push(draw(s, ev));
      ev.push({ type: 'deal', seat, count: 1, card: h.cards.at(-1), zone });
      check21(s, seat, h, ev);
    } else if (a.type === 'stand') {
      h.done = true;
    } else if (a.type === 'double') {
      s.chips[seat] -= h.bet;
      h.bet *= 2;
      h.doubled = true;
      ev.push(msg('g.doubles', { player: seat }));
      h.cards.push(draw(s, ev));
      ev.push({ type: 'deal', seat, count: 1, card: h.cards.at(-1), zone });
      h.done = true;
      check21(s, seat, h, ev);
    } else if (a.type === 'split') {
      s.chips[seat] -= h.bet;
      const aces = h.cards[0][0] === 'A';
      const nh = { cards: [h.cards.pop()], bet: h.bet, split: true, done: false };
      h.split = true;
      hs.splice(idx + 1, 0, nh);
      ev.push(msg('g.split', { player: seat }));
      for (const x of [h, nh]) {
        x.cards.push(draw(s, ev));
        ev.push({ type: 'deal', seat, count: 1, card: x.cards.at(-1), zone });
        if (aces) (x.done = true), (x.splitAces = true);
        check21(s, seat, x, ev);
      }
    } else if (a.type === 'surrender') {
      h.surrendered = true;
      h.done = true;
      ev.push(msg('g.resSurrender', { player: seat }), mood(seat, 'sad'));
    }
    if (G.turn(s) === null) dealerTurn(s, ev);
    return { state: s, events: ev };
  },

  view(s, v) {
    const n = s.players;
    const reveal = s.roundOver || s.over;
    const dcards = s.dealer.map((c, i) => (i === 1 && s.holeHidden ? null : c));
    const dvis = dcards.filter(Boolean);
    const zones = [
      { id: 'dealer', kind: 'groups', at: 'top', groups: [{ cards: dcards, fan: 'row', label: dvis.length ? { key: 'g.dealerTotal', params: { n: handValue(dvis).t } } : undefined }] },
      { id: 'shoe', kind: 'pile', at: 'right', count: s.shoe.length, top: null, label: { key: 'g.shoe' } },
      { id: 'used', kind: 'pile', at: 'left', count: s.used.length, top: null, label: { key: 'g.usedPile' } },
    ];
    for (let i = 0; i < n; i++) {
      zones.push({
        id: 'hands' + i, kind: 'groups', seat: i,
        groups: s.hands[i].map((h) => ({ cards: h.cards.slice(), fan: 'row', label: { key: h.result ? h.result : 'g.handTotal', params: { player: i, n: h.result === 'g.resWin' ? h.won : handValue(h.cards).t, bet: h.bet } } })),
      });
    }
    const staked = (i) => (s.phase === 'bet' ? s.bets[i] : s.hands[i].reduce((m, h) => m + h.bet, 0));
    const o = s.o;
    const info = [
      { key: 'g.handNo', params: { n: s.handNo + 1, of: o.hands } },
      o.decks === 1 ? { key: 'g.infoDeck1' } : { key: 'g.infoDecks', params: { n: o.decks } },
      { key: o.s17 ? 'g.infoS17' : 'g.infoH17' },
      { key: 'g.infoPays', params: { p: o.bjPays } },
      { key: 'g.limits', params: { min: MIN_BET, max: MAX_BET } },
    ];
    if (!o.hole) info.push({ key: 'g.infoNoHole' });
    const t = G.turn(s);
    let prompt;
    if (reveal) prompt = { key: 'g.roundOver' };
    else if (t !== v) prompt = { key: 'g.waiting', params: { player: t } };
    else if (s.phase === 'bet') prompt = { key: 'g.promptBet' };
    else if (s.phase === 'ins') prompt = { key: 'g.promptIns' };
    else prompt = { key: 'g.promptPlay', params: { n: handValue(s.hands[v].find((h) => !h.done).cards).t } };
    return {
      seats: s.chips.map((c, i) => ({
        score: c,
        label: s.out[i] ? { key: 'g.outLabel' } : { key: 'g.chipsLabel', params: { chips: c, bet: staked(i) } },
        active: !reveal && t === i,
        out: s.out[i],
      })),
      zones,
      trump: null,
      info,
      prompt,
      table: scoreTable(s.chips, s.history),
    };
  },

  ai(s, seat, skill) {
    const acts = G.actions(s, seat);
    const has = (type) => acts.find((a) => a.type === type);
    if (s.phase === 'bet') {
      const bet = s.bets[seat];
      const c = s.chips[seat];
      if (skill < 3) {
        if (bet === 0) {
          const chips = acts.filter((a) => a.type === 'bet');
          return chips[randInt(s, Math.min(chips.length, skill + 2))];
        }
        return has('ready');
      }
      let desired;
      if (skill >= 5) {
        const unit = MIN_BET * Math.max(1, Math.floor(c / 1000));
        desired = unit * Math.max(1, Math.min(8, Math.floor(trueCount(s))));
      } else desired = MIN_BET * Math.max(1, Math.floor(c / 400));
      desired = Math.min(desired, c, MAX_BET);
      const chip = acts.filter((a) => a.type === 'bet' && a.value <= desired - bet).sort((x, y) => y.value - x.value)[0];
      if (chip) return chip;
      return has('ready') || acts.find((a) => a.type === 'bet');
    }
    if (s.phase === 'ins') {
      if (skill >= 5 && trueCount(s) >= 3 && has('insure')) return has('insure');
      if (skill <= 1 && blunder(s, skill)) return acts[randInt(s, acts.length)];
      return has('noinsure');
    }
    if (blunder(s, skill)) return acts[randInt(s, acts.length)];
    const h = s.hands[seat].find((x) => !x.done);
    const want = strategy(h, s.dealer[0], acts.map((a) => a.type), s.o, skill, trueCount(s));
    return has(want) || has('hit');
  },

  status(s) {
    const ranking = rankSeats(s.chips, false);
    let winners = [];
    if (s.over) winners = bestSeats(s.chips, false);
    else if (s.roundOver) winners = s.chips.map((_, i) => i).filter((i) => s.roundDelta[i] > 0);
    return { over: !!s.over, roundOver: !!s.roundOver, winners, scores: s.chips.slice(), ranking };
  },

  nextRound(state) {
    const s = clone(state);
    if (s.over) return s;
    s.handNo++;
    for (const h of s.hands.flat()) s.used.push(...h.cards);
    s.used.push(...s.dealer);
    resetHand(s);
    return s;
  },
};

function resetHand(s) {
  const n = s.players;
  s.phase = 'bet';
  s.bets = Array(n).fill(0);
  s.ready = Array(n).fill(false);
  s.insDone = Array(n).fill(false);
  s.insured = Array(n).fill(0);
  s.hands = Array.from({ length: n }, () => []);
  s.dealer = [];
  s.holeHidden = false;
  s.roundOver = false;
  s.roundDelta = Array(n).fill(0);
}

function trueCount(s) {
  return s.running / Math.max(0.5, s.shoe.length / 52);
}

function draw(s, ev, visible = true) {
  if (!s.shoe.length) {
    s.shoe = shuffle(s.used, s);
    s.used = [];
    s.running = 0;
    ev.push({ type: 'shuffle' }, msg('g.shuffled'));
  }
  const c = s.shoe.pop();
  if (visible) s.running += hiLo(c);
  return c;
}

function startHand(s, ev) {
  const n = s.players;
  const total = s.o.decks * 52;
  if (s.shoe.length < total * (1 - s.o.pen)) {
    s.shoe = shuffle([...s.shoe, ...s.used], s);
    s.used = [];
    s.running = 0;
    ev.push({ type: 'shuffle' }, msg('g.shuffled'));
  }
  const seats = [];
  for (let i = 0; i < n; i++) {
    if (s.out[i]) continue;
    s.chips[i] -= s.bets[i];
    s.hands[i] = [{ cards: [], bet: s.bets[i], split: false, done: false }];
    seats.push(i);
  }
  for (let round = 0; round < 2; round++) {
    for (const i of seats) {
      const c = draw(s, ev);
      s.hands[i][0].cards.push(c);
      ev.push({ type: 'deal', seat: i, count: 1, card: c, zone: 'hands' + i });
    }
    if (round === 0) {
      s.dealer.push(draw(s, ev));
      ev.push({ type: 'flip', card: s.dealer[0], zone: 'dealer' });
    } else if (s.o.hole) {
      s.dealer.push(draw(s, ev, false));
      s.holeHidden = true;
      ev.push({ type: 'deal', seat: -1, zone: 'dealer', count: 1 });
    }
  }
  if (s.o.insurance && s.o.hole && s.dealer[0][0] === 'A') {
    s.phase = 'ins';
    return;
  }
  afterInsurance(s, ev);
}

function afterInsurance(s, ev) {
  if (s.o.hole && pipValue(s.dealer[0]) >= 10 || (s.o.hole && s.dealer[0][0] === 'A')) {
    if (handValue(s.dealer).t === 21) {
      revealHole(s, ev);
      ev.push(msg('g.dealerBJ'));
      return settle(s, ev);
    }
  }
  s.phase = 'play';
  for (let i = 0; i < s.players; i++) {
    const h = s.hands[i][0];
    if (h && isNatural(h)) {
      h.done = true;
      ev.push(msg('g.resBJ', { player: i }), mood(i, 'happy'));
    }
  }
  if (G.turn(s) === null) dealerTurn(s, ev);
}

function revealHole(s, ev) {
  if (!s.holeHidden) return;
  s.holeHidden = false;
  s.running += hiLo(s.dealer[1]);
  ev.push({ type: 'flip', card: s.dealer[1], zone: 'dealer' });
}

function check21(s, seat, h, ev) {
  const v = handValue(h.cards);
  if (v.t > 21) {
    h.done = true;
    h.busted = true;
    ev.push(msg('g.resBust', { player: seat }), mood(seat, 'sad'));
  } else if (v.t === 21) h.done = true;
}

function dealerTurn(s, ev) {
  if (s.o.hole) revealHole(s, ev);
  else {
    s.dealer.push(draw(s, ev));
    ev.push({ type: 'flip', card: s.dealer[1], zone: 'dealer' });
  }
  const all = s.hands.flat();
  const dealerBJ = handValue(s.dealer).t === 21 && s.dealer.length === 2;
  const live = all.some((h) => !h.busted && !h.surrendered && !isNatural(h));
  if (dealerBJ) ev.push(msg('g.dealerBJ'));
  else if (live) {
    for (;;) {
      const v = handValue(s.dealer);
      if (v.t > 17 || (v.t === 17 && (!v.soft || s.o.s17))) break;
      s.dealer.push(draw(s, ev));
      ev.push({ type: 'flip', card: s.dealer.at(-1), zone: 'dealer' });
    }
    const t = handValue(s.dealer).t;
    ev.push(t > 21 ? msg('g.dealerBust', { n: t }) : msg('g.dealerStands', { n: t }));
  }
  settle(s, ev);
}

function settle(s, ev) {
  const dv = handValue(s.dealer);
  const dBJ = s.dealer.length === 2 && dv.t === 21;
  const dBust = dv.t > 21;
  for (let i = 0; i < s.players; i++) {
    const hs = s.hands[i];
    if (!hs.length) continue;
    let staked = s.insured[i], paid = 0;
    for (const h of hs) {
      staked += h.bet;
      const t = handValue(h.cards).t;
      let pay = 0, res;
      if (h.surrendered) (pay = Math.floor(h.bet / 2)), (res = 'g.resSurrender');
      else if (h.busted) res = 'g.resBust';
      else if (isNatural(h)) {
        if (dBJ) (pay = h.bet), (res = 'g.resPush');
        else (pay = h.bet + Math.floor(h.bet * s.o.mult)), (res = 'g.resBJ');
      } else if (dBJ) res = 'g.resLose';
      else if (dBust || t > dv.t) (pay = 2 * h.bet), (res = 'g.resWin');
      else if (t === dv.t) (pay = h.bet), (res = 'g.resPush');
      else res = 'g.resLose';
      h.result = res;
      h.won = pay - h.bet;
      h.done = true;
      paid += pay;
      if (res === 'g.resWin' || res === 'g.resPush' || res === 'g.resLose') ev.push(msg(res, { player: i, n: pay - h.bet }));
    }
    if (s.insured[i] && dBJ) {
      paid += s.insured[i] * 3;
      ev.push(msg('g.insPays', { player: i, n: s.insured[i] * 2 }));
    }
    s.chips[i] += paid;
    const delta = paid - staked;
    s.roundDelta[i] = delta;
    ev.push({ type: 'score', seat: i, delta }, mood(i, delta > 0 ? 'happy' : delta < 0 ? (delta <= -100 ? 'angry' : 'sad') : 'thinking'));
  }
  s.history.push(s.roundDelta.slice());
  s.phase = 'done';
  s.roundOver = true;
  ev.push({ type: 'round', scores: s.chips.slice() });
  for (let i = 0; i < s.players; i++) {
    if (!s.out[i] && s.chips[i] < MIN_BET) {
      s.out[i] = true;
      ev.push({ type: 'out', seat: i }, msg('g.outOfChips', { player: i }));
    }
  }
  if (s.handNo + 1 >= s.o.hands || s.out.every(Boolean)) {
    s.over = true;
    const w = bestSeats(s.chips, false);
    ev.push({ type: 'win', seats: w }, ...w.map((x) => msg('g.wins', { player: x })));
  }
}

/**
 * Basic strategy (multi-deck, S17, DAS) with a few count deviations at
 * skill 5, a simple "dealer-weak" rule at skill 2 and a timid style below.
 * Returns the preferred action type; the caller falls back to hit.
 */
export function strategy(h, up, avail, o, skill = 5, tc = 0) {
  const can = (t) => avail.includes(t);
  const v = handValue(h.cards);
  const t = v.t;
  const u = up[0] === 'A' ? 11 : pipValue(up);
  if (skill <= 1) return t < (skill === 0 ? 14 : 16) ? 'hit' : 'stand';
  if (skill === 2) {
    if (can('split') && h.cards[0][0] === h.cards[1]?.[0] && (h.cards[0][0] === 'A' || h.cards[0][0] === '8')) return 'split';
    if ((t === 10 || t === 11) && !v.soft && u <= 9 && can('double')) return 'double';
    if (t >= 17) return 'stand';
    if (t >= 12 && !v.soft && u <= 6) return 'stand';
    if (v.soft && t >= 18) return 'stand';
    return 'hit';
  }
  const pair = h.cards.length === 2 && pipValue(h.cards[0]) === pipValue(h.cards[1]);
  if (can('split') && pair) {
    const p = h.cards[0][0] === 'A' ? 11 : pipValue(h.cards[0]);
    const das = o.das;
    let sp = false;
    if (p === 11 || p === 8) sp = true;
    else if (p === 9) sp = u <= 9 && u !== 7;
    else if (p === 7) sp = u <= 7;
    else if (p === 6) sp = das ? u <= 6 : u >= 3 && u <= 6;
    else if (p === 4) sp = das && (u === 5 || u === 6);
    else if (p === 3 || p === 2) sp = das ? u <= 7 : u >= 4 && u <= 7;
    if (sp) return 'split';
  }
  if (can('surrender') && !v.soft) {
    if ((t === 16 && u >= 9) || (t === 15 && u === 10)) return 'surrender';
  }
  const dbl = (fallback) => (can('double') ? 'double' : fallback);
  if (v.soft) {
    if (t >= 20) return 'stand';
    if (t === 19) return u === 6 ? dbl('stand') : 'stand';
    if (t === 18) return u <= 6 ? dbl('stand') : u <= 8 ? 'stand' : 'hit';
    if (t === 17) return u >= 3 && u <= 6 ? dbl('hit') : 'hit';
    if (t >= 15) return u >= 4 && u <= 6 ? dbl('hit') : 'hit';
    if (t >= 13) return u >= 5 && u <= 6 ? dbl('hit') : 'hit';
    return 'hit';
  }
  const dev = skill >= 5;
  if (t >= 17) return 'stand';
  if (t >= 13) {
    if (u <= 6) return 'stand';
    if (dev && u === 10 && ((t === 16 && tc > 0) || (t === 15 && tc >= 4))) return 'stand';
    return 'hit';
  }
  if (t === 12) {
    if (u >= 4 && u <= 6) return 'stand';
    if (dev && ((u === 3 && tc >= 2) || (u === 2 && tc >= 3))) return 'stand';
    return 'hit';
  }
  if (t === 11) return dbl('hit');
  if (t === 10) return u <= 9 ? dbl('hit') : 'hit';
  if (t === 9) return u >= 3 && u <= 6 ? dbl('hit') : 'hit';
  return 'hit';
}

export default G;
