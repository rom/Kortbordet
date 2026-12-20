// Svarte Petter (Old Maid) – pair off your cards and avoid being left with
// the odd jack (or queen). Pure rules engine, see docs/INTERFACES.md §2.
//
// UI note: drawing is done from the face-down hand of the next player. Each
// legal action is { type:'draw', target, value:index, zone:'hand'+target }:
// the renderer makes every face-down card of zone `hand<target>` clickable and
// sends the action whose `value` equals the clicked card's index. The hand is
// shuffled by the engine every time it becomes the target, so indexes carry
// no information.
import { newDeck, shuffle, nextSeat, clone, sortHand, isRed, randInt } from '../core/cards.js';
import { mergeOpts, requireAction, bestSeats, rankSeats, scoreTable, msg, mood } from './lib/shedlib.js';

const G = {
  id: 'svartepetter',
  family: 'matching',
  players: { min: 2, max: 6, def: 4 },
  teams: false,
  variants: [
    { id: 'svartepetter', opts: { removed: 'JC', odd: 'JS' } },
    { id: 'oldmaid', opts: { removed: 'QC', odd: 'QS' } },
  ],
  options: [
    { id: 'colourPairs', type: 'bool', def: false },
    { id: 'rounds', type: 'select', values: [1, 3, 5], def: 3 },
  ],
  text: {
    en: {
      name: 'Old Maid (Svarte Petter)',
      short: 'Pair your cards – do not get stuck with the black jack',
      rules: [
        '## Goal',
        'Get rid of all your cards by making pairs. Whoever is left holding the odd card – **Svarte Petter**, the jack of spades (or the old maid, the queen of spades) – loses the round.',
        '## Preparation',
        'One card is removed from the deck: the **jack of clubs** in Svarte Petter (the **queen of clubs** in Old Maid). The jack of spades never makes a pair (the two red jacks pair with each other). All cards are dealt out; some players may get one more.',
        '## Pairs',
        'Two cards of the same rank make a pair (with the "same colour" option they must also be the same colour, e.g. both red). Everybody first lays down all the pairs they hold.',
        '## Play',
        'In turn, draw one **face-down** card from the hand of the next player (click one of their cards). If it pairs with one of yours, lay the pair down. Then the next player draws from the player after them.',
        '- A player whose hand is empty is safe and out of the round.',
        '- Keep a straight face when somebody takes Svarte Petter from you!',
        '## End',
        'When all pairs are down, the last player – holding Svarte Petter – loses the round and gets a loss. After the chosen number of rounds the player with the **fewest losses** wins.',
      ],
      variants: {
        svartepetter: { name: 'Svarte Petter', desc: 'Jack of clubs removed; the jack of spades is Svarte Petter.' },
        oldmaid: { name: 'Old Maid', desc: 'Queen of clubs removed; the queen of spades is the old maid.' },
      },
      options: {
        colourPairs: { name: 'Pairs must have the same colour' },
        rounds: { name: 'Rounds', values: { 1: '1 round', 3: '3 rounds', 5: '5 rounds' } },
      },
      colRound: '#', colSeat: '{seat}',
      drawCard: 'Take card {n} from {player}', cardsLeft: '{n} cards', pairsLabel: '{n} pairs', petterIs: 'The odd card: {card}',
      roundOf: 'Round {n} of {of}', promptDraw: 'Take a card from {player}', waiting: 'Waiting for {player}', roundOver: 'Round over',
      pair: '{player} lays down a pair', takes: '{player} takes a card from {target}', safe: '{player} is out of cards – safe!',
      loser: '{player} is left with {card}!', wins: '{player} wins the match',
    },
    sv: {
      name: 'Svarte Petter',
      short: 'Para ihop korten – bli inte sittande med spaderknekten',
      rules: [
        '## Mål',
        'Bli av med alla kort genom att bilda par. Den som till slut sitter kvar med udda kortet – **Svarte Petter**, spaderknekten (eller spaderdamen i Old Maid) – förlorar given.',
        '## Förberedelser',
        'Ett kort tas bort ur leken: **klöverknekten** i Svarte Petter (**klöverdamen** i Old Maid). Spaderknekten kan aldrig bilda par (de två röda knektarna är ett par). Alla kort delas ut; några spelare kan få ett kort mer.',
        '## Par',
        'Två kort av samma valör är ett par (med regeln "samma färg" måste de också ha samma färg, t.ex. båda röda). Alla lägger först ner de par de har.',
        '## Spelet',
        'I tur och ordning drar man ett kort **med baksidan upp** från nästa spelares hand (klicka på ett av korten). Blir det par med ett av dina kort lägger du ner paret. Sedan drar nästa spelare från spelaren efter.',
        '- Den som får tom hand är räddad och klar för given.',
        '- Håll masken när någon drar Svarte Petter från dig!',
        '## Slut',
        'När alla par är lagda förlorar den som sitter kvar med Svarte Petter och får en förlust. Efter valt antal givar vinner den med **minst antal förluster**.',
      ],
      variants: {
        svartepetter: { name: 'Svarte Petter', desc: 'Klöverknekten tas bort; spaderknekten är Svarte Petter.' },
        oldmaid: { name: 'Old Maid', desc: 'Klöverdamen tas bort; spaderdamen är "the old maid".' },
      },
      options: {
        colourPairs: { name: 'Par måste ha samma färg' },
        rounds: { name: 'Givar', values: { 1: '1 giv', 3: '3 givar', 5: '5 givar' } },
      },
      colRound: '#', colSeat: '{seat}',
      drawCard: 'Ta kort {n} från {player}', cardsLeft: '{n} kort', pairsLabel: '{n} par', petterIs: 'Udda kortet: {card}',
      roundOf: 'Giv {n} av {of}', promptDraw: 'Ta ett kort från {player}', waiting: 'Väntar på {player}', roundOver: 'Given är slut',
      pair: '{player} lägger ner ett par', takes: '{player} tar ett kort från {target}', safe: '{player} har inga kort kvar – räddad!',
      loser: '{player} sitter kvar med {card}!', wins: '{player} vinner matchen',
    },
  },

  setup({ players, variant, opts, seed, dealer }) {
    const { variant: vid, o } = mergeOpts(G, variant, opts);
    o.rounds = Number(o.rounds);
    const s = { players, rng: (seed | 0) || 1, variant: vid, o, dealer: dealer ?? 0, round: 0, history: [], losses: Array(players).fill(0), over: false };
    return deal(s);
  },

  turn(s) {
    return s.roundOver || s.over ? null : s.turn;
  },

  actions(s, seat) {
    if (s.roundOver || s.over || seat !== s.turn) return [];
    const t = s.target;
    return s.hands[t].map((_, i) => ({ type: 'draw', target: t, value: i, zone: 'hand' + t, key: 'g.drawCard', params: { player: t, n: i + 1 } }));
  },

  apply(state, seat, act) {
    const a = requireAction(G.actions(state, seat), act, seat);
    const s = clone(state);
    const ev = [];
    const t = a.target;
    const [card] = s.hands[t].splice(a.value, 1);
    s.hands[seat].push(card);
    ev.push({ type: 'draw', seat, from: 'hand' + t, fromSeat: t, index: a.value }, msg('g.takes', { player: seat, target: t }));
    // Who knows where the odd card is: the giver and the taker.
    if (card === s.o.odd) {
      s.memo[seat] = seat;
      s.memo[t] = seat;
      ev.push(mood(seat, 'surprised'), mood(t, 'smug'));
    }
    const mate = s.hands[seat].find((c) => c !== card && pairs(s, c, card));
    if (mate) {
      s.hands[seat] = s.hands[seat].filter((c) => c !== card && c !== mate);
      s.pairs[seat].push(mate, card);
      ev.push({ type: 'meld', seat, cards: [mate, card] }, msg('g.pair', { player: seat }));
    }
    for (const p of [t, seat]) {
      if (!s.hands[p].length && !s.safe[p]) {
        s.safe[p] = true;
        ev.push({ type: 'out', seat: p }, msg('g.safe', { player: p }), mood(p, 'happy'));
      }
    }
    s.turn = seat;
    advance(s, ev);
    return { state: s, events: ev };
  },

  view(s, v) {
    const n = s.players;
    const reveal = s.roundOver || s.over;
    const zones = [];
    for (let i = 0; i < n; i++) {
      const h = s.hands[i];
      zones.push({ id: 'hand' + i, kind: 'hand', seat: i, cards: i === v || reveal ? sortHand(h, { byRank: true }) : h.map(() => null) });
    }
    for (let i = 0; i < n; i++) {
      zones.push({
        id: 'pairs' + i, kind: 'groups', seat: i,
        groups: s.pairs[i].length ? [{ cards: s.pairs[i].slice(), fan: 'stack', label: { key: 'g.pairsLabel', params: { n: s.pairs[i].length / 2 } } }] : [],
      });
    }
    let prompt;
    if (reveal) prompt = { key: 'g.roundOver' };
    else if (v === s.turn) prompt = { key: 'g.promptDraw', params: { player: s.target } };
    else prompt = { key: 'g.waiting', params: { player: s.turn } };
    return {
      seats: s.hands.map((h, i) => ({
        score: s.losses[i],
        label: { key: 'g.cardsLeft', params: { n: h.length } },
        active: !reveal && i === s.turn,
        dealer: i === s.dealer,
        out: !reveal && !!s.safe[i],
      })),
      zones,
      trump: null,
      info: [{ key: 'g.petterIs', params: { card: s.o.odd } }, { key: 'g.roundOf', params: { n: s.round + 1, of: s.o.rounds } }],
      prompt,
      table: scoreTable(s.losses, s.history),
    };
  },

  // Every face-down index is equally likely to be the odd card (the hand is
  // shuffled before each draw), so even the best player picks at random. The
  // strong AI still tracks where the odd card went (s.memo) and uses it to
  // prefer the ends of the hand when it knows the target holds it – purely
  // cosmetic, but it mirrors how people play.
  ai(s, seat, skill) {
    const acts = G.actions(s, seat);
    if (skill >= 4 && s.memo[seat] === s.target && acts.length > 2) return rand2(s) ? acts[0] : acts[acts.length - 1];
    return acts[randInt(s, acts.length)];
  },

  status(s) {
    const ranking = rankSeats(s.losses, true);
    let winners = [];
    if (s.over) winners = bestSeats(s.losses, true);
    else if (s.roundOver) winners = s.hands.map((_, i) => i).filter((i) => i !== s.loser);
    return { over: !!s.over, roundOver: !!s.roundOver, winners, scores: s.losses.slice(), ranking };
  },

  nextRound(state) {
    const s = clone(state);
    if (s.over) return s;
    s.round++;
    s.dealer = nextSeat(s.dealer, s.players);
    return deal(s);
  },
};

const rand2 = (s) => randInt(s, 2) === 0;

function pairs(s, a, b) {
  if (a === s.o.odd || b === s.o.odd) return false; // Svarte Petter never pairs
  return a[0] === b[0] && (!s.o.colourPairs || isRed(a) === isRed(b));
}

function deal(s) {
  const n = s.players;
  const deck = shuffle(newDeck().filter((c) => c !== s.o.removed), s);
  s.hands = Array.from({ length: n }, () => []);
  let seat = nextSeat(s.dealer, n);
  for (const c of deck) (s.hands[seat].push(c), (seat = nextSeat(seat, n)));
  s.pairs = Array.from({ length: n }, () => []);
  s.safe = Array(n).fill(false);
  s.memo = Array(n).fill(null);
  s.roundOver = false;
  s.loser = null;
  for (let i = 0; i < n; i++) {
    const h = s.hands[i];
    const keep = [];
    for (const c of h) {
      const j = keep.findIndex((k) => pairs(s, k, c));
      if (j >= 0) s.pairs[i].push(keep.splice(j, 1)[0], c);
      else keep.push(c);
    }
    s.hands[i] = keep;
    if (keep.includes(s.o.odd)) s.memo[i] = i;
    if (!keep.length) s.safe[i] = true;
  }
  s.turn = s.dealer;
  advance(s, []);
  return s;
}

/** Move the turn to the next seat holding cards; pick and shuffle its target; detect the end. */
function advance(s, ev) {
  const n = s.players;
  const live = s.hands.map((h, i) => i).filter((i) => s.hands[i].length);
  if (live.length <= 1) return endRound(s, live[0] ?? null, ev);
  let cur = nextSeat(s.turn, n);
  while (!s.hands[cur].length) cur = nextSeat(cur, n);
  let t = nextSeat(cur, n);
  while (!s.hands[t].length) t = nextSeat(t, n);
  s.turn = cur;
  s.target = t;
  shuffle(s.hands[t], s);
}

function endRound(s, loser, ev) {
  s.roundOver = true;
  s.loser = loser;
  if (loser != null) {
    s.losses[loser]++;
    ev.push({ type: 'score', seat: loser, delta: 1 }, msg('g.loser', { player: loser, card: s.o.odd }), mood(loser, 'angry'));
    for (let i = 0; i < s.players; i++) if (i !== loser) ev.push(mood(i, 'happy'));
  }
  s.history.push(s.losses.map((_, i) => (i === loser ? 1 : 0)));
  ev.push({ type: 'round', scores: s.losses.slice() });
  if (s.round + 1 >= s.o.rounds) {
    s.over = true;
    const w = bestSeats(s.losses, true);
    ev.push({ type: 'win', seats: w }, ...w.map((x) => msg('g.wins', { player: x })));
  }
}

export default G;
