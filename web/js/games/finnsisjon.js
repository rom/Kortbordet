// Finns i sjön (Go Fish) – ask for ranks, collect books of four (or pairs).
// Pure rules engine, see docs/INTERFACES.md §2.
import { newDeck, shuffle, nextSeat, clone, sortHand, blunder, randInt, rand, RANKS } from '../core/cards.js';
import { mergeOpts, requireAction, bestSeats, rankSeats, scoreTable, msg, mood } from './lib/shedlib.js';

const G = {
  id: 'finnsisjon',
  family: 'fishing',
  players: { min: 2, max: 6, def: 3 },
  teams: false,
  variants: [
    { id: 'quartets', opts: { book: 4 } },
    { id: 'pairs', opts: { book: 2 } },
  ],
  options: [
    { id: 'luckyAgain', type: 'bool', def: true },
    { id: 'deal', type: 'select', values: ['auto', 5, 7], def: 'auto' },
    { id: 'rounds', type: 'select', values: [1, 3, 5], def: 3 },
  ],
  text: {
    en: {
      name: 'Go Fish (Finns i sjön)',
      short: 'Ask for cards and collect books',
      rules: [
        '## Goal',
        'Collect the most **books** – four cards of the same rank (two in the pairs variant).',
        '## Deal',
        'Each player gets 7 cards with two or three players, otherwise 5 (configurable). The rest is spread out as the **pond**.',
        '## Play',
        'On your turn ask one other player for a rank **you already hold**, e.g. "Do you have any queens?"',
        '- If they have that rank they must give you **all** of those cards, and you ask again.',
        '- If not, they say **"Go fish!"** (Finns i sjön!) and you draw a card from the pond. If you fish the rank you asked for you show it and **go again** (optional rule); otherwise the turn passes to the left.',
        '- Whenever you complete a book you lay it down in front of you.',
        '- If your hand becomes empty you draw a card from the pond; when the pond is empty too you are out of the round.',
        '## End',
        'The round ends when all books are made. Books are added to your match score; after the chosen number of rounds the most books wins.',
        '## Pairs variant',
        'A simpler game for children: books are pairs, laid down as soon as you get them, so you never hold two cards of a rank.',
        '## Tips',
        'Remember what others ask for – a player who asked for sevens still holds a seven. Players who just said "go fish" do not have that rank.',
      ],
      variants: {
        quartets: { name: 'Quartets (books of four)', desc: 'Classic Go Fish: collect all four cards of a rank.' },
        pairs: { name: 'Pairs', desc: 'Books of two – quick and easy, good for children.' },
      },
      options: {
        luckyAgain: { name: 'Go again on a lucky fish' },
        deal: { name: 'Cards dealt', values: { auto: 'Standard (7 or 5)', 5: '5 cards', 7: '7 cards' } },
        rounds: { name: 'Rounds', values: { 1: '1 round', 3: '3 rounds', 5: '5 rounds' } },
      },
      colRound: '#', colSeat: '{seat}',
      ask: 'Ask {player} for {rank}s', fish: 'Fish from the pond', pond: 'Pond',
      seatLabel: '{n} cards · {b} books', booksLeft: 'Books left: {n}', roundOf: 'Round {n} of {of}',
      asks: '{player} asks {target}: "Any {rank}s?"', gives: '{player} hands over {n} × {rank}',
      goFish: '{player}: "Go fish!"', lucky: '{player} fished the {card} – lucky, go again!', book: '{player} lays down a book of {rank}s',
      emptyDraw: '{player} has no cards and draws from the pond', outOfCards: '{player} has no cards left',
      promptAsk: 'Click a card, then choose whom to ask', promptFish: 'Nobody to ask – fish from the pond', waiting: 'Waiting for {player}',
      roundOver: 'All books are made', wonRound: '{player} wins the round', wins: '{player} wins the match',
    },
    sv: {
      name: 'Finns i sjön',
      short: 'Fråga efter kort och samla kvartetter',
      rules: [
        '## Mål',
        'Samla flest **kvartetter** – fyra kort av samma valör (två i parvarianten).',
        '## Given',
        'Varje spelare får 7 kort om ni är två eller tre, annars 5 (går att ändra). Resten sprids ut som **sjön**.',
        '## Spelet',
        'När det är din tur frågar du en annan spelare efter en valör **som du själv har**, till exempel "Har du några damer?"',
        '- Har hen den valören måste hen ge dig **alla** sådana kort, och du får fråga igen.',
        '- Annars säger hen **"Finns i sjön!"** och du drar ett kort ur sjön. Får du upp den valör du frågade efter visar du kortet och **får fortsätta** (valfri regel); annars går turen vidare åt vänster.',
        '- Så fort du har en hel kvartett lägger du ner den framför dig.',
        '- Blir handen tom drar du ett kort ur sjön; är sjön också tom är du klar för given.',
        '## Slut',
        'Given är slut när alla kvartetter är lagda. Kvartetterna räknas ihop över matchen; efter valt antal givar vinner den med flest.',
        '## Parvarianten',
        'Ett enklare spel för barn: man samlar par, som läggs ner direkt, så man har aldrig två kort av samma valör på handen.',
        '## Tips',
        'Kom ihåg vad de andra frågar efter – den som frågade efter sjuor har fortfarande en sjua. Den som nyss sa "finns i sjön" saknar den valören.',
      ],
      variants: {
        quartets: { name: 'Kvartetter', desc: 'Klassiskt Finns i sjön: samla alla fyra korten av en valör.' },
        pairs: { name: 'Par', desc: 'Samla par – snabbt och enkelt, bra för barn.' },
      },
      options: {
        luckyAgain: { name: 'Fortsätt vid lyckat fiske' },
        deal: { name: 'Antal kort i given', values: { auto: 'Standard (7 eller 5)', 5: '5 kort', 7: '7 kort' } },
        rounds: { name: 'Givar', values: { 1: '1 giv', 3: '3 givar', 5: '5 givar' } },
      },
      colRound: '#', colSeat: '{seat}',
      ask: 'Fråga {player} efter {rank}', fish: 'Fiska i sjön', pond: 'Sjön',
      seatLabel: '{n} kort · {b} kvartetter', booksLeft: 'Kvartetter kvar: {n}', roundOf: 'Giv {n} av {of}',
      asks: '{player} frågar {target}: "Har du någon {rank}?"', gives: '{player} lämnar över {n} × {rank}',
      goFish: '{player}: "Finns i sjön!"', lucky: '{player} fiskade upp {card} – tur, fortsätt!', book: '{player} lägger ner en kvartett: {rank}',
      emptyDraw: '{player} har inga kort och drar ur sjön', outOfCards: '{player} har inga kort kvar',
      promptAsk: 'Klicka på ett kort och välj vem du ska fråga', promptFish: 'Ingen att fråga – fiska i sjön', waiting: 'Väntar på {player}',
      roundOver: 'Alla kvartetter är lagda', wonRound: '{player} vinner given', wins: '{player} vinner matchen',
    },
  },

  setup({ players, variant, opts, seed, dealer }) {
    const { variant: vid, o } = mergeOpts(G, variant, opts);
    o.rounds = Number(o.rounds);
    const s = { players, rng: (seed | 0) || 1, variant: vid, o, dealer: dealer ?? 0, round: 0, history: [], scores: Array(players).fill(0), over: false };
    return deal(s);
  },

  turn(s) {
    return s.roundOver || s.over ? null : s.turn;
  },

  actions(s, seat) {
    if (s.roundOver || s.over || seat !== s.turn) return [];
    const hand = s.hands[seat];
    const targets = [];
    for (let k = 1; k < s.players; k++) {
      const t = nextSeat(seat, s.players, k);
      if (s.hands[t].length) targets.push(t);
    }
    if (!targets.length || !hand.length) return s.pond.length ? [{ type: 'draw', zone: 'pond', key: 'g.fish' }] : [];
    const acts = [];
    const seen = new Set();
    for (const c of sortHand(hand, { byRank: true })) {
      if (seen.has(c[0])) continue;
      seen.add(c[0]);
      for (const t of targets) acts.push({ type: 'ask', target: t, value: c[0], card: c, key: 'g.ask', params: { player: t, rank: c[0] } });
    }
    return acts;
  },

  apply(state, seat, act) {
    const a = requireAction(G.actions(state, seat), act, seat);
    const s = clone(state);
    rand(s); // keep the generator moving so AI choices vary between turns
    const ev = [];
    if (a.type === 'ask') {
      const t = a.target, r = a.value;
      s.known[seat][r] = true;
      ev.push(msg('g.asks', { player: seat, target: t, rank: r }));
      const got = s.hands[t].filter((c) => c[0] === r);
      if (got.length) {
        s.hands[t] = s.hands[t].filter((c) => c[0] !== r);
        s.hands[seat].push(...got);
        delete s.known[t][r];
        s.lacks[t][r] = true;
        ev.push({ type: 'take', seat, cards: got, from: 'hand' + t }, msg('g.gives', { player: t, n: got.length, rank: r }));
        ev.push(mood(t, 'sad'), mood(seat, 'happy'));
        books(s, seat, ev);
      } else {
        s.lacks[t][r] = true;
        ev.push(msg('g.goFish', { player: t }), mood(t, 'smug'));
        if (s.pond.length) {
          const c = s.pond.pop();
          s.hands[seat].push(c);
          s.lacks[seat] = {};
          ev.push({ type: 'draw', seat, from: 'pond' });
          if (c[0] === r && s.o.luckyAgain) {
            ev.push({ type: 'flip', card: c, zone: 'hand' + seat }, msg('g.lucky', { player: seat, card: c }), mood(seat, 'happy'));
          } else {
            ev.push(mood(seat, 'sad'));
            s.turn = nextSeat(seat, s.players);
          }
          books(s, seat, ev);
        } else s.turn = nextSeat(seat, s.players);
      }
    } else if (a.type === 'draw') {
      s.hands[seat].push(s.pond.pop());
      s.lacks[seat] = {};
      ev.push({ type: 'draw', seat, from: 'pond' });
      books(s, seat, ev);
      s.turn = nextSeat(seat, s.players);
    }
    normalize(s, ev);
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
    zones.push({ id: 'pond', kind: 'pile', at: 'center', count: s.pond.length, top: null, label: { key: 'g.pond' } });
    for (let i = 0; i < n; i++) zones.push({ id: 'books' + i, kind: 'groups', seat: i, groups: s.books[i].map((cards) => ({ cards, fan: 'stack' })) });
    const total = 52 / s.o.book;
    const made = s.books.reduce((m, b) => m + b.length, 0);
    let prompt;
    if (reveal) prompt = { key: 'g.roundOver' };
    else if (v !== s.turn) prompt = { key: 'g.waiting', params: { player: s.turn } };
    else prompt = G.actions(s, v)[0]?.type === 'draw' ? { key: 'g.promptFish' } : { key: 'g.promptAsk' };
    return {
      seats: s.books.map((b, i) => ({
        score: s.scores[i] + b.length,
        label: { key: 'g.seatLabel', params: { n: s.hands[i].length, b: b.length } },
        active: !reveal && i === s.turn,
        dealer: i === s.dealer,
        out: !reveal && !s.hands[i].length && !s.pond.length,
      })),
      zones,
      trump: null,
      info: [{ key: 'g.booksLeft', params: { n: total - made } }, { key: 'g.roundOf', params: { n: s.round + 1, of: s.o.rounds } }],
      prompt,
      table: scoreTable(s.books.map((b, i) => s.scores[i] + b.length), s.history),
    };
  },

  ai(s, seat, skill) {
    const acts = G.actions(s, seat);
    if (acts.length === 1) return acts[0];
    if (blunder(s, skill)) return acts[randInt(s, acts.length)];
    const hand = s.hands[seat];
    const memory = [0.1, 0.35, 0.6, 0.85, 0.97, 1][skill] ?? 1;
    let best = acts[0], bs = -1e9;
    for (const a of acts) {
      const mine = hand.filter((c) => c[0] === a.value).length;
      let sc = mine * 4 + s.hands[a.target].length * 0.5;
      if (s.known[a.target][a.value] && rand(s) < memory) sc += 100;
      else if (s.lacks[a.target][a.value] && rand(s) < memory) sc -= 50;
      // insane: prefer ranks where the rest of the book is all still in play (count cards)
      if (skill >= 5) {
        const gone = s.books.flat().flat().filter((c) => c[0] === a.value).length;
        sc -= gone;
      }
      sc += rand(s) * 0.5;
      if (sc > bs) (bs = sc), (best = a);
    }
    return best;
  },

  status(s) {
    const tot = s.books.map((b, i) => s.scores[i] + b.length);
    const ranking = rankSeats(tot, false);
    let winners = [];
    if (s.over) winners = bestSeats(tot, false);
    else if (s.roundOver) winners = bestSeats(s.books.map((b) => b.length), false);
    return { over: !!s.over, roundOver: !!s.roundOver, winners, scores: tot, ranking };
  },

  nextRound(state) {
    const s = clone(state);
    if (s.over) return s;
    s.books.forEach((b, i) => (s.scores[i] += b.length));
    s.round++;
    s.dealer = nextSeat(s.dealer, s.players);
    return deal(s);
  },
};

function deal(s) {
  const n = s.players;
  const deck = shuffle(newDeck(), s);
  const size = s.o.deal === 'auto' ? (n <= 3 ? 7 : 5) : Number(s.o.deal);
  s.hands = Array.from({ length: n }, () => deck.splice(0, size));
  s.pond = deck;
  s.books = Array.from({ length: n }, () => []);
  s.known = Array.from({ length: n }, () => ({}));
  s.lacks = Array.from({ length: n }, () => ({}));
  s.roundOver = false;
  s.turn = nextSeat(s.dealer, n);
  for (let i = 0; i < n; i++) books(s, i, []);
  normalize(s, []);
  return s;
}

function books(s, seat, ev) {
  const size = s.o.book;
  for (const r of RANKS) {
    for (;;) {
      const cards = s.hands[seat].filter((c) => c[0] === r);
      if (cards.length < size) break;
      const take = cards.slice(0, size);
      s.hands[seat] = s.hands[seat].filter((c) => !take.includes(c));
      s.books[seat].push(take);
      for (let i = 0; i < s.players; i++) (delete s.known[i][r], delete s.lacks[i][r]);
      ev.push({ type: 'meld', seat, cards: take }, msg('g.book', { player: seat, rank: r }), mood(seat, 'happy'));
    }
  }
}

function normalize(s, ev) {
  const total = 52 / s.o.book;
  for (let guard = 0; guard < 2 * s.players + 2; guard++) {
    if (s.books.reduce((m, b) => m + b.length, 0) >= total) return endRound(s, ev);
    const cur = s.turn;
    if (s.hands[cur].length) return;
    if (s.pond.length) {
      s.hands[cur].push(s.pond.pop());
      s.lacks[cur] = {};
      ev.push({ type: 'draw', seat: cur, from: 'pond' }, msg('g.emptyDraw', { player: cur }));
      books(s, cur, ev);
      continue;
    }
    ev.push(msg('g.outOfCards', { player: cur }));
    s.turn = nextSeat(cur, s.players);
  }
  endRound(s, ev);
}

function endRound(s, ev) {
  s.roundOver = true;
  const b = s.books.map((x) => x.length);
  s.history.push(b);
  const w = bestSeats(b, false);
  ev.push({ type: 'round', scores: b.map((x, i) => s.scores[i] + x) });
  for (const x of w) ev.push(msg('g.wonRound', { player: x }), mood(x, 'happy'));
  if (s.round + 1 >= s.o.rounds) {
    s.over = true;
    const tot = b.map((x, i) => s.scores[i] + x);
    const mw = bestSeats(tot, false);
    ev.push({ type: 'win', seats: mw }, ...mw.map((x) => msg('g.wins', { player: x })));
  }
}

export default G;
