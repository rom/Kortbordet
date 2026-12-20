// Sjuan (Sevens / Fan Tan) – build the four suits up and down from the sevens.
// Pure rules engine, see docs/INTERFACES.md §2.
import { newDeck, shuffle, nextSeat, clone, sortHand, rankValue, blunder, randInt, rand } from '../core/cards.js';
import { mergeOpts, requireAction, bestSeats, rankSeats, scoreTable, msg, mood } from './lib/shedlib.js';

const G = {
  id: 'sjuan',
  family: 'shedding',
  players: { min: 3, max: 6, def: 4 },
  teams: false,
  variants: [
    { id: 'classic', opts: { scoring: 'chips' } },
    { id: 'points', opts: { scoring: 'points' } },
  ],
  options: [
    { id: 'ace', type: 'select', values: ['low', 'high', 'either'], def: 'low' },
    { id: 'chips', type: 'select', values: [10, 20, 50], def: 20 },
    { id: 'rounds', type: 'select', values: [3, 5, 10], def: 5 },
    { id: 'target', type: 'select', values: [25, 50, 100], def: 50 },
  ],
  text: {
    en: {
      name: 'Sevens (Sjuan)',
      short: 'Build the suits from the sevens – block your opponents',
      rules: [
        '## Goal',
        'Be the first to play all your cards onto the table.',
        '## Deal',
        'All 52 cards are dealt out; some players may get one card more. In the chips game everybody first puts one chip in the **pot**.',
        '## Play',
        'The player holding the **seven of hearts** starts by playing it. Then, in turn, play one card:',
        '- any **seven** starts a new row for its suit, or',
        '- a card **next in sequence** on a row: the eight on the seven, the nine on the eight… up to the king, and the six below the seven, then five… down to the ace.',
        '- With the "ace high" option the ace goes above the king instead; with "either end" it may go on whichever end is reached first.',
        '- If you can play you **must**. If you cannot, you pass – in the chips game you pay one chip to the pot.',
        '## End of the round',
        'The first player out of cards wins the round. **Chips**: the winner takes the pot; after the chosen number of rounds the most chips wins. **Points**: everybody else scores one penalty point per card left; when somebody reaches the target the lowest total wins.',
        '## Tips',
        'Hold on to sixes and eights (and other "gate" cards) when you have nothing behind them – they block the others. Play cards that open the way for your own long suits.',
      ],
      variants: {
        classic: { name: 'Sjuan with chips', desc: 'Ante one chip, pay a chip for every pass; the first one out wins the pot.' },
        points: { name: 'Sjuan with points', desc: 'Cards left are penalty points; lowest total when someone reaches the target wins.' },
      },
      options: {
        ace: { name: 'Ace', values: { low: 'Low (below the two)', high: 'High (above the king)', either: 'Either end' } },
        chips: { name: 'Starting chips', values: { 10: '10 chips', 20: '20 chips', 50: '50 chips' } },
        rounds: { name: 'Rounds (chips game)', values: { 3: '3 rounds', 5: '5 rounds', 10: '10 rounds' } },
        target: { name: 'Target (points game)', values: { 25: '25 points', 50: '50 points', 100: '100 points' } },
      },
      colRound: '#', colSeat: '{seat}',
      cardsLeft: '{n} cards', chipsLabel: '{n} cards · {c} chips', rowEmpty: 'Seven of {suit}?', rowsLabel: 'Rows',
      pot: 'Pot: {n} chips', roundOf: 'Round {n} of {of}', target: 'Target: {n} points',
      promptStart: 'Start with the seven of hearts', promptPlay: 'Play a seven or a card next to a row', promptPass: 'You cannot play – pass',
      waiting: 'Waiting for {player}', roundOver: 'Round over',
      passes: '{player} passes', passPay: '{player} passes and pays a chip', ante: 'Everybody antes one chip',
      wonRound: '{player} is out and wins the round', winsPot: '{player} takes the pot of {n} chips', wins: '{player} wins the match',
    },
    sv: {
      name: 'Sjuan',
      short: 'Bygg färgerna från sjuorna – blockera motståndarna',
      rules: [
        '## Mål',
        'Bli först av med alla dina kort ut på bordet.',
        '## Given',
        'Alla 52 korten delas ut; några spelare kan få ett kort mer. I markspelet lägger alla först en mark i **potten**.',
        '## Spelet',
        'Den som har **hjärter sju** börjar med att lägga ut den. Sedan lägger man i tur och ordning ett kort:',
        '- en **sjua** påbörjar en ny rad för sin färg, eller',
        '- ett kort **i ordningsföljd** på en rad: åttan på sjuan, nian på åttan … upp till kungen, och sexan under sjuan, sedan femman … ner till esset.',
        '- Med regeln "ess högt" läggs esset över kungen i stället; med "valfri ände" får det läggas i den ände som nås först.',
        '- Kan du lägga **måste** du. Kan du inte passar du – i markspelet betalar du en mark till potten.',
        '## Givens slut',
        'Den som först blir av med korten vinner given. **Marker**: vinnaren tar potten; efter valt antal givar vinner den med flest marker. **Poäng**: alla andra får en minuspoäng per kort kvar; när någon når målet vinner den med lägst summa.',
        '## Tips',
        'Håll inne sexor och åttor (och andra "grindkort") när du inte har något bakom dem – de stoppar de andra. Lägg kort som öppnar vägen för dina egna långa färger.',
      ],
      variants: {
        classic: { name: 'Sjuan med marker', desc: 'En mark i potten per giv, en mark för varje pass; den som går ut först tar potten.' },
        points: { name: 'Sjuan med poäng', desc: 'Kort kvar ger minuspoäng; lägst summa när någon nått målet vinner.' },
      },
      options: {
        ace: { name: 'Ess', values: { low: 'Lågt (under tvåan)', high: 'Högt (över kungen)', either: 'Valfri ände' } },
        chips: { name: 'Marker från start', values: { 10: '10 marker', 20: '20 marker', 50: '50 marker' } },
        rounds: { name: 'Givar (markspel)', values: { 3: '3 givar', 5: '5 givar', 10: '10 givar' } },
        target: { name: 'Mål (poängspel)', values: { 25: '25 poäng', 50: '50 poäng', 100: '100 poäng' } },
      },
      colRound: '#', colSeat: '{seat}',
      cardsLeft: '{n} kort', chipsLabel: '{n} kort · {c} marker', rowEmpty: '{suit} sju?', rowsLabel: 'Rader',
      pot: 'Potten: {n} marker', roundOf: 'Giv {n} av {of}', target: 'Mål: {n} poäng',
      promptStart: 'Börja med hjärter sju', promptPlay: 'Lägg en sjua eller ett kort intill en rad', promptPass: 'Du kan inte lägga – passa',
      waiting: 'Väntar på {player}', roundOver: 'Given är slut',
      passes: '{player} passar', passPay: '{player} passar och betalar en mark', ante: 'Alla lägger en mark i potten',
      wonRound: '{player} gick ut och vinner given', winsPot: '{player} tar potten på {n} marker', wins: '{player} vinner matchen',
    },
  },

  setup({ players, variant, opts, seed, dealer }) {
    const { variant: vid, o } = mergeOpts(G, variant, opts);
    for (const k of ['chips', 'rounds', 'target']) o[k] = Number(o[k]);
    const chips = o.scoring === 'chips';
    const s = {
      players, rng: (seed | 0) || 1, variant: vid, o, dealer: dealer ?? 0, round: 0, history: [],
      scores: Array(players).fill(chips ? o.chips : 0), pot: 0, over: false,
    };
    return deal(s);
  },

  turn(s) {
    return s.roundOver || s.over ? null : s.turn;
  },

  actions(s, seat) {
    if (s.roundOver || s.over || seat !== s.turn) return [];
    const plays = s.hands[seat].filter((c) => playable(s, c)).map((c) => ({ type: 'play', card: c }));
    return plays.length ? plays : [{ type: 'pass', key: 'act.pass' }];
  },

  apply(state, seat, act) {
    const a = requireAction(G.actions(state, seat), act, seat);
    const s = clone(state);
    const ev = [];
    if (a.type === 'play') {
      const c = a.card;
      s.hands[seat].splice(s.hands[seat].indexOf(c), 1);
      place(s, c);
      s.first = false;
      s.passes = 0;
      ev.push({ type: 'play', seat, card: c, to: 'table' });
      if (!s.hands[seat].length) return endRound(s, seat, ev);
    } else {
      s.passes++;
      ev.push({ type: 'pass', seat });
      if (s.o.scoring === 'chips' && s.scores[seat] > 0) {
        s.scores[seat]--;
        s.pot++;
        ev.push({ type: 'score', seat, delta: -1 }, msg('g.passPay', { player: seat }));
      } else ev.push(msg('g.passes', { player: seat }));
      if (s.passes >= 3) ev.push(mood(seat, 'angry'));
    }
    s.turn = nextSeat(seat, s.players);
    return { state: s, events: ev };
  },

  view(s, v) {
    const n = s.players;
    const reveal = s.roundOver || s.over;
    const chips = s.o.scoring === 'chips';
    const zones = [];
    for (let i = 0; i < n; i++) {
      const h = s.hands[i];
      zones.push({ id: 'hand' + i, kind: 'hand', seat: i, cards: i === v || reveal ? sortHand(h, { aceLow: s.o.ace === 'low' }) : h.map(() => null) });
    }
    zones.push({
      id: 'table', kind: 'groups', at: 'center',
      groups: ['S', 'H', 'D', 'C'].map((x) => ({ cards: rowCards(s, x), fan: 'row', label: s.rows[x] ? undefined : { key: 'g.rowEmpty', params: { suit: x } } })),
    });
    const info = [];
    if (chips) info.push({ key: 'g.pot', params: { n: s.pot } }, { key: 'g.roundOf', params: { n: s.round + 1, of: s.o.rounds } });
    else info.push({ key: 'g.target', params: { n: s.o.target } });
    let prompt;
    if (reveal) prompt = { key: 'g.roundOver' };
    else if (v !== s.turn) prompt = { key: 'g.waiting', params: { player: s.turn } };
    else if (s.first) prompt = { key: 'g.promptStart' };
    else prompt = G.actions(s, v)[0].type === 'pass' ? { key: 'g.promptPass' } : { key: 'g.promptPlay' };
    return {
      seats: s.hands.map((h, i) => ({
        score: s.scores[i],
        label: chips ? { key: 'g.chipsLabel', params: { n: h.length, c: s.scores[i] } } : { key: 'g.cardsLeft', params: { n: h.length } },
        active: !reveal && i === s.turn,
        dealer: i === s.dealer,
      })),
      zones,
      trump: null,
      info,
      prompt,
      table: scoreTable(s.scores, s.history),
    };
  },

  ai(s, seat, skill) {
    const acts = G.actions(s, seat);
    if (acts.length === 1) return acts[0];
    if (blunder(s, skill)) return acts[randInt(s, acts.length)];
    const hand = s.hands[seat];
    const mineSet = new Set(hand);
    let best = acts[0], bs = -1e9;
    for (const a of acts) {
      const c = a.card;
      const beyond = beyondCards(s, c);
      const mine = beyond.filter((x) => mineSet.has(x)).length;
      const others = beyond.length - mine;
      let sc = mine * 3 - others * (skill >= 3 ? 1 : 0.3);
      if (skill >= 2 && mine === 0 && others > 0) sc -= 6; // a gate card: hold it to block
      // Close to going out: just play.
      if (hand.length <= 2) sc += 10;
      sc += rand(s) * 0.1;
      if (sc > bs) (bs = sc), (best = a);
    }
    return best;
  },

  status(s) {
    const low = s.o.scoring !== 'chips';
    const ranking = rankSeats(s.scores, low);
    let winners = [];
    if (s.over) winners = bestSeats(s.scores, low);
    else if (s.roundOver && s.winner != null) winners = [s.winner];
    return { over: !!s.over, roundOver: !!s.roundOver, winners, scores: s.scores.slice(), ranking };
  },

  nextRound(state) {
    const s = clone(state);
    if (s.over) return s;
    s.round++;
    s.dealer = nextSeat(s.dealer, s.players);
    return deal(s);
  },
};

const CHAIN = {
  down: (ace) => ['6', '5', '4', '3', '2', ...(ace !== 'high' ? ['A'] : [])],
  up: (ace) => ['8', '9', 'T', 'J', 'Q', 'K', ...(ace !== 'low' ? ['A'] : [])],
};

/** Cards that can only be reached after c is played (same suit, further from the seven). */
function beyondCards(s, c) {
  const x = c[1];
  const out = [];
  const add = (chain, from) => chain.slice(from).forEach((r) => out.push(r + x));
  if (c[0] === '7') {
    add(CHAIN.down(s.o.ace), 0);
    add(CHAIN.up(s.o.ace), 0);
  } else if (c[0] === 'A') {
    // nothing beyond an ace
  } else {
    const down = CHAIN.down(s.o.ace), up = CHAIN.up(s.o.ace);
    if (down.includes(c[0])) add(down, down.indexOf(c[0]) + 1);
    else add(up, up.indexOf(c[0]) + 1);
  }
  return [...new Set(out)];
}

export function playable(s, c) {
  if (s.first) return c === '7H';
  if (c[0] === '7') return !s.rows[c[1]];
  const row = s.rows[c[1]];
  if (!row) return false;
  if (c[0] === 'A') {
    if (s.o.ace === 'low') return row.lo === 2;
    if (s.o.ace === 'high') return row.hi === 13;
    return row.lo === 2 || row.hi === 13;
  }
  const v = rankValue(c);
  return v === row.lo - 1 || v === row.hi + 1;
}

function place(s, c) {
  const x = c[1];
  if (c[0] === '7') return (s.rows[x] = { lo: 7, hi: 7 });
  const row = s.rows[x];
  if (c[0] === 'A') {
    if (s.o.ace !== 'high' && row.lo === 2) row.lo = 1;
    else row.hi = 14;
    return row;
  }
  const v = rankValue(c);
  if (v < 7) row.lo = v;
  else row.hi = v;
  return row;
}

const RANK_OF = { 1: 'A', 10: 'T', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
function rowCards(s, x) {
  const row = s.rows[x];
  if (!row) return [];
  const out = [];
  for (let v = row.lo; v <= row.hi; v++) out.push((RANK_OF[v] || String(v)) + x);
  return out;
}

function deal(s) {
  const n = s.players;
  const deck = shuffle(newDeck(), s);
  s.hands = Array.from({ length: n }, () => []);
  let seat = nextSeat(s.dealer, n);
  for (const c of deck) (s.hands[seat].push(c), (seat = nextSeat(seat, n)));
  s.rows = { S: null, H: null, D: null, C: null };
  s.first = true;
  s.passes = 0;
  s.roundOver = false;
  s.winner = null;
  s.turn = s.hands.findIndex((h) => h.includes('7H'));
  s.startScores = s.scores.slice();
  if (s.o.scoring === 'chips') {
    for (let i = 0; i < n; i++) if (s.scores[i] > 0) (s.scores[i]--, s.pot++);
  }
  return s;
}

function endRound(s, winner, ev) {
  const n = s.players;
  s.roundOver = true;
  s.winner = winner;
  ev.push({ type: 'out', seat: winner }, msg('g.wonRound', { player: winner }), mood(winner, 'happy'));
  if (s.o.scoring === 'chips') {
    ev.push({ type: 'score', seat: winner, delta: s.pot }, msg('g.winsPot', { player: winner, n: s.pot }));
    s.scores[winner] += s.pot;
    s.pot = 0;
    for (let i = 0; i < n; i++) if (i !== winner) ev.push(mood(i, 'sad'));
    if (s.round + 1 >= s.o.rounds) s.over = true;
  } else {
    for (let i = 0; i < n; i++) {
      if (i === winner) continue;
      const d = s.hands[i].length;
      s.scores[i] += d;
      ev.push({ type: 'score', seat: i, delta: d }, mood(i, d > 5 ? 'angry' : 'sad'));
    }
    if (Math.max(...s.scores) >= s.o.target) s.over = true;
  }
  s.history.push(s.scores.map((x, i) => x - s.startScores[i]));
  ev.push({ type: 'round', scores: s.scores.slice() });
  if (s.over) {
    const w = bestSeats(s.scores, s.o.scoring !== 'chips');
    ev.push({ type: 'win', seats: w }, ...w.map((x) => msg('g.wins', { player: x })));
  }
  return { state: s, events: ev };
}

export default G;
