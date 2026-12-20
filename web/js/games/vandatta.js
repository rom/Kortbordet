// Vändåtta – the Swedish Crazy Eights (plus American Crazy Eights and an
// "action" house-rule variant). Pure rules engine, see docs/INTERFACES.md §2.
import { SUITS, newDeck, shuffle, nextSeat, clone, sortHand, pipValue, blunder, randInt, rand, countSuit } from '../core/cards.js';
import { mergeOpts, requireAction, bestSeats, rankSeats, scoreTable, msg, mood } from './lib/shedlib.js';

/** Penalty / scoring value of a card: 8 = 50, court cards and ten 10, ace 1, others pip. */
export const cardPoints = (c) => (c[0] === '8' ? 50 : pipValue(c));
const handPoints = (h) => h.reduce((n, c) => n + cardPoints(c), 0);

const G = {
  id: 'vandatta',
  family: 'shedding',
  players: { min: 2, max: 6, def: 4 },
  teams: false,
  variants: [
    { id: 'swedish', opts: { scoring: 'penalty', target: 100, drawLimit: 3, bigHandUpTo: 4, specials: false } },
    { id: 'crazy8', opts: { scoring: 'winner', target: 200, drawLimit: 0, bigHandUpTo: 2, specials: false } },
    { id: 'action', opts: { scoring: 'penalty', target: 100, drawLimit: 3, bigHandUpTo: 4, specials: true } },
  ],
  options: [
    { id: 'target', type: 'select', values: [50, 100, 200, 500], def: 100 },
    { id: 'drawLimit', type: 'select', values: [1, 3, 0], def: 3 },
    { id: 'lastCard', type: 'bool', def: true },
  ],
  text: {
    en: {
      name: 'Crazy Eights (Vändåtta)',
      short: 'Get rid of your cards – eights are wild',
      rules: [
        '## Goal',
        'Be the first to get rid of all your cards. Cards left in the other hands count as points.',
        '## Deal',
        'Each player gets 7 cards (5 with more than four players; American Crazy Eights: 7 with two players, otherwise 5). The rest is the **stock** (talong); its top card is turned up to start the **discard pile**. An eight turned up is buried in the stock.',
        '## Play',
        'In turn, play one card on the discard pile that matches its **suit** or its **rank**.',
        '- An **eight** is wild and may be played at any time. You then name the suit the next player must follow.',
        '- If you cannot play you must draw from the stock – up to three cards in Swedish rules (configurable) – and then pass. In American Crazy Eights you draw until you can play.',
        '- When the stock runs out the discard pile (except its top card) is shuffled into a new stock.',
        '- With one card left the player announces "last card!" (automatic).',
        '## Action rules',
        'In the action variant: a **2** makes the next player draw two cards unless they put another 2 on top (the penalty stacks); a **jack** skips the next player; an **ace** reverses the direction of play (with three or more players).',
        '## Scoring',
        'Cards left: **eight 50**, ten and court cards **10**, **ace 1**, others their pip value.',
        '- Swedish and action: everybody else scores their cards as **penalty points**. When somebody reaches the target the match ends and the **lowest** score wins.',
        '- Crazy Eights: the winner of the round **collects** the points of all other hands. First to the target wins.',
        '## Tips',
        'Save your eights for when you are stuck, and when you name a suit pick one you hold many of – or one the next player has shown they lack.',
      ],
      variants: {
        swedish: { name: 'Swedish Vändåtta', desc: 'Draw at most three cards, then pass. Penalty points, lowest total wins.' },
        crazy8: { name: 'Crazy Eights', desc: 'American rules: draw until you can play; the winner collects points, first to the target wins.' },
        action: { name: 'Action Vändåtta', desc: 'House rules: 2 = draw two (stacks), jack = skip, ace = reverse, eight wild.' },
      },
      options: {
        target: { name: 'Target score', values: { 50: '50 points', 100: '100 points', 200: '200 points', 500: '500 points' } },
        drawLimit: { name: 'Draw limit', values: { 1: '1 card', 3: '3 cards', 0: 'Until you can play' } },
        lastCard: { name: 'Announce "last card"' },
      },
      colRound: '#', colSeat: '{seat}',
      cardsLeft: '{n} cards', stock: 'Stock', discardPile: 'Discard pile',
      suitIs: 'Suit to follow: {suit}', namedSuit: 'Eight played – {suit} named', target: 'Target: {n} points',
      pending: 'Draw penalty: {n} cards', dirCw: 'Direction: clockwise', dirCcw: 'Direction: counter-clockwise',
      takeN: 'Take {n} cards',
      promptSuit: 'Name the next suit', promptStack: 'Play a 2 or take {n} cards', promptPlay: 'Play a card matching suit or rank',
      promptDraw: 'You cannot play – draw a card', promptPass: 'No play possible – pass', waiting: 'Waiting for {player}',
      roundOver: 'Round over', names: '{player} names {suit}', lastCard: '{player}: "Last card!"', skip: '{player} is skipped',
      reverse: 'Direction reversed', drewN: '{player} takes {n} cards', drew: '{player} draws', passes: '{player} passes',
      wonRound: '{player} is out and wins the round', blocked: 'Nobody can play – the round is blocked', wins: '{player} wins the match',
      stacked: 'Penalty grows to {n} cards',
    },
    sv: {
      name: 'Vändåtta',
      short: 'Bli av med korten – åttorna är joker',
      rules: [
        '## Mål',
        'Bli först av med alla dina kort. Kort som blir kvar hos de andra ger poäng.',
        '## Given',
        'Varje spelare får 7 kort (5 om ni är fler än fyra; amerikansk Crazy Eights: 7 vid två spelare, annars 5). Resten blir **talongen**, och översta kortet vänds upp och börjar **skräphögen**. Vänds en åtta upp stoppas den tillbaka i talongen.',
        '## Spelet',
        'Lägg i tur och ordning ett kort på skräphögen i samma **färg** eller av samma **valör** som det översta kortet.',
        '- En **åtta** får läggas när som helst. Den som lägger den bestämmer vilken färg nästa spelare ska följa.',
        '- Kan du inte lägga måste du dra från talongen – högst tre kort med svenska regler (går att ändra) – och sedan passa. I Crazy Eights drar man tills man kan lägga.',
        '- När talongen tar slut blandas skräphögen (utom översta kortet) till en ny talong.',
        '- Har man ett kort kvar säger man "sista kortet!" (sker automatiskt).',
        '## Actionregler',
        'I actionvarianten: en **tvåa** tvingar nästa spelare att dra två kort om hen inte lägger en egen tvåa ovanpå (straffet växer); en **knekt** gör att nästa spelare hoppas över; ett **ess** vänder spelriktningen (vid tre eller fler spelare).',
        '## Poäng',
        'Kort kvar på handen: **åtta 50**, tia och klädda kort **10**, **ess 1**, övriga sitt valörvärde.',
        '- Svensk och action: alla andra får sina kort som **minuspoäng**. När någon når målet är matchen slut och **lägst** poäng vinner.',
        '- Crazy Eights: vinnaren av given **tar hem** poängen från alla andras händer. Först till målet vinner.',
        '## Tips',
        'Spara åttorna tills du sitter fast, och välj en färg du har många av – eller en som nästa spelare har visat att hen saknar.',
      ],
      variants: {
        swedish: { name: 'Svensk vändåtta', desc: 'Dra högst tre kort, sedan pass. Minuspoäng, lägst summa vinner.' },
        crazy8: { name: 'Crazy Eights', desc: 'Amerikanska regler: dra tills du kan lägga; vinnaren tar poängen, först till målet vinner.' },
        action: { name: 'Action-vändåtta', desc: 'Husregler: tvåa = dra två (kan staplas), knekt = hoppa över, ess = byt riktning, åtta joker.' },
      },
      options: {
        target: { name: 'Målpoäng', values: { 50: '50 poäng', 100: '100 poäng', 200: '200 poäng', 500: '500 poäng' } },
        drawLimit: { name: 'Antal kort att dra', values: { 1: '1 kort', 3: '3 kort', 0: 'Tills man kan lägga' } },
        lastCard: { name: 'Säg "sista kortet"' },
      },
      colRound: '#', colSeat: '{seat}',
      cardsLeft: '{n} kort', stock: 'Talong', discardPile: 'Skräphög',
      suitIs: 'Färg att följa: {suit}', namedSuit: 'Åtta lagd – {suit} vald', target: 'Mål: {n} poäng',
      pending: 'Straff: dra {n} kort', dirCw: 'Riktning: medsols', dirCcw: 'Riktning: motsols',
      takeN: 'Ta {n} kort',
      promptSuit: 'Välj nästa färg', promptStack: 'Lägg en tvåa eller ta {n} kort', promptPlay: 'Lägg ett kort i samma färg eller valör',
      promptDraw: 'Du kan inte lägga – dra ett kort', promptPass: 'Inget att lägga – passa', waiting: 'Väntar på {player}',
      roundOver: 'Given är slut', names: '{player} väljer {suit}', lastCard: '{player}: "Sista kortet!"', skip: '{player} hoppas över',
      reverse: 'Spelriktningen vänds', drewN: '{player} tar {n} kort', drew: '{player} drar', passes: '{player} passar',
      wonRound: '{player} gick ut och vinner given', blocked: 'Ingen kan lägga – given är låst', wins: '{player} vinner matchen',
      stacked: 'Straffet växer till {n} kort',
    },
  },

  setup({ players, variant, opts, seed, dealer }) {
    const { variant: vid, o } = mergeOpts(G, variant, opts);
    o.target = Number(o.target);
    o.drawLimit = Number(o.drawLimit);
    const s = { players, rng: (seed | 0) || 1, variant: vid, o, dealer: dealer ?? 0, round: 0, history: [], scores: Array(players).fill(0), over: false };
    return deal(s);
  },

  turn(s) {
    return s.roundOver || s.over ? null : s.turn;
  },

  actions(s, seat) {
    if (s.roundOver || s.over || seat !== s.turn) return [];
    if (s.phase === 'suit') return SUITS.map((x) => ({ type: 'suit', value: x, key: 'act.suit.' + x }));
    const hand = s.hands[seat];
    if (s.pending > 0) {
      const acts = hand.filter((c) => c[0] === '2').map((c) => ({ type: 'play', card: c }));
      acts.push({ type: 'draw', zone: 'stock', key: 'g.takeN', params: { n: s.pending } });
      return acts;
    }
    const plays = hand.filter((c) => canPlay(s, c)).map((c) => ({ type: 'play', card: c }));
    if (plays.length) return plays;
    if (canDraw(s)) return [{ type: 'draw', zone: 'stock', key: 'act.draw' }];
    return [{ type: 'pass', key: 'act.pass' }];
  },

  apply(state, seat, act) {
    const a = requireAction(G.actions(state, seat), act, seat);
    const s = clone(state);
    const ev = [];
    const n = s.players;
    if (a.type === 'play') {
      const c = a.card;
      s.hands[seat].splice(s.hands[seat].indexOf(c), 1);
      s.discard.push(c);
      s.passes = 0;
      delete s.lacks[seat][c[1]];
      ev.push({ type: 'play', seat, card: c, to: 'discard' });
      if (!s.hands[seat].length) return endRound(s, seat, ev);
      if (c[0] === '8') {
        s.phase = 'suit';
        ev.push(mood(seat, 'smug'));
        return { state: s, events: ev };
      }
      s.suit = c[1];
      announce(s, seat, ev);
      let step = 1;
      if (s.o.specials) {
        if (c[0] === '2') {
          s.pending += 2;
          if (s.pending > 2) ev.push(msg('g.stacked', { n: s.pending }));
          ev.push(mood(nextSeat(seat, n, s.dir), 'surprised'));
        } else if (c[0] === 'J') {
          const victim = nextSeat(seat, n, s.dir);
          ev.push(msg('g.skip', { player: victim }), mood(victim, 'angry'));
          step = 2;
        } else if (c[0] === 'A' && n > 2) {
          s.dir = -s.dir;
          ev.push(msg('g.reverse'));
        }
      }
      advance(s, step);
    } else if (a.type === 'suit') {
      s.suit = a.value;
      s.phase = 'play';
      ev.push({ type: 'suit', seat, suit: a.value }, msg('g.names', { player: seat, suit: a.value }));
      announce(s, seat, ev);
      advance(s, 1);
    } else if (a.type === 'draw') {
      if (s.pending > 0) {
        let got = 0;
        for (let i = 0; i < s.pending; i++) if (drawOne(s, seat, ev)) got++;
        ev.push(msg('g.drewN', { player: seat, n: got }), mood(seat, 'sad'));
        s.pending = 0;
        s.passes = 0;
        advance(s, 1);
      } else {
        s.lacks[seat][s.suit] = true;
        drawOne(s, seat, ev);
        s.drawn++;
        s.passes = 0;
        ev.push(msg('g.drew', { player: seat }));
      }
    } else if (a.type === 'pass') {
      s.passes++;
      ev.push({ type: 'pass', seat }, msg('g.passes', { player: seat }));
      if (s.passes >= n) return endRound(s, null, ev);
      advance(s, 1);
    }
    return { state: s, events: ev };
  },

  view(s, v) {
    const n = s.players;
    const reveal = s.roundOver || s.over;
    const top = s.discard[s.discard.length - 1];
    const zones = [];
    for (let i = 0; i < n; i++) {
      const h = s.hands[i];
      zones.push({ id: 'hand' + i, kind: 'hand', seat: i, cards: i === v || reveal ? sortHand(h) : h.map(() => null) });
    }
    zones.push({ id: 'stock', kind: 'pile', at: 'center', count: s.stock.length, top: null, label: { key: 'g.stock' } });
    zones.push({ id: 'discard', kind: 'pile', at: 'center', count: s.discard.length, top: top || null, label: { key: 'g.discardPile' } });
    const info = [];
    if (top && top[0] === '8' && s.phase !== 'suit') info.push({ key: 'g.namedSuit', params: { suit: s.suit } });
    else info.push({ key: 'g.suitIs', params: { suit: s.suit } });
    if (s.pending) info.push({ key: 'g.pending', params: { n: s.pending } });
    if (s.o.specials && n > 2) info.push({ key: s.dir > 0 ? 'g.dirCw' : 'g.dirCcw' });
    info.push({ key: 'g.target', params: { n: s.o.target } });
    let prompt;
    if (reveal) prompt = { key: 'g.roundOver' };
    else if (v !== s.turn) prompt = { key: 'g.waiting', params: { player: s.turn } };
    else {
      const acts = G.actions(s, v);
      if (s.phase === 'suit') prompt = { key: 'g.promptSuit' };
      else if (s.pending) prompt = { key: 'g.promptStack', params: { n: s.pending } };
      else if (acts[0].type === 'play') prompt = { key: 'g.promptPlay' };
      else if (acts[0].type === 'draw') prompt = { key: 'g.promptDraw' };
      else prompt = { key: 'g.promptPass' };
    }
    return {
      seats: s.scores.map((sc, i) => ({
        score: sc,
        label: { key: 'g.cardsLeft', params: { n: s.hands[i].length } },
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
    const n = s.players;
    const next = nextSeat(seat, n, s.dir);
    const others = hand.filter((c) => c[0] !== '8');
    if (s.phase === 'suit') {
      let best = acts[0], bs = -1e9;
      for (const a of acts) {
        let sc = countSuit(others, a.value) * 10 + others.filter((c) => c[1] === a.value).reduce((m, c) => m + cardPoints(c), 0) / 10;
        if (skill >= 3 && s.lacks[next][a.value]) sc += 6;
        if (sc > bs) (bs = sc), (best = a);
      }
      return best;
    }
    if (s.pending > 0) {
      const two = acts.find((a) => a.type === 'play');
      return two && skill >= 1 ? two : acts.find((a) => a.type === 'draw');
    }
    const plays = acts.filter((a) => a.type === 'play');
    const danger = Math.min(...s.hands.map((h, i) => (i === seat ? 99 : h.length)));
    let best = plays[0], bs = -1e9;
    for (const a of plays) {
      const c = a.card;
      let sc;
      if (c[0] === '8') {
        // Save eights (skill >= 2) unless an opponent is about to go out.
        sc = skill >= 2 ? (danger <= 1 ? 5 : -100) : 0;
        if (plays.length === hand.filter((x) => x[0] === '8').length) sc = 10; // only eights left to play
      } else {
        const rest = others.filter((x) => x !== c);
        sc = countSuit(rest, c[1]) * 3 + cardPoints(c) / 10;
        if (skill >= 3 && s.lacks[next][c[1]]) sc += 4;
        if (s.o.specials) {
          const nextLen = s.hands[next].length;
          if (c[0] === '2' || c[0] === 'J') sc += nextLen <= 2 ? 8 : skill >= 4 ? -1 : 0;
        }
        // with 2 cards left, keep a card that can follow anything
        if (hand.length === 2 && skill >= 4) sc += 1;
      }
      sc += rand(s) * 0.01;
      if (sc > bs) (bs = sc), (best = a);
    }
    return best;
  },

  status(s) {
    const low = s.o.scoring === 'penalty';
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

function deal(s) {
  const n = s.players;
  const deck = shuffle(newDeck(), s);
  const size = n > s.o.bigHandUpTo ? 5 : 7;
  s.hands = Array.from({ length: n }, () => deck.splice(0, size));
  let top = deck.pop();
  while (top[0] === '8') {
    deck.splice(randInt(s, deck.length), 0, top);
    top = deck.pop();
  }
  s.stock = deck;
  s.discard = [top];
  s.suit = top[1];
  s.turn = nextSeat(s.dealer, n);
  s.dir = 1;
  s.pending = 0;
  s.drawn = 0;
  s.passes = 0;
  s.phase = 'play';
  s.lacks = Array.from({ length: n }, () => ({}));
  s.roundOver = false;
  s.winner = null;
  return s;
}

function canPlay(s, c) {
  const top = s.discard[s.discard.length - 1];
  return c[0] === '8' || c[1] === s.suit || c[0] === top[0];
}

function canDraw(s) {
  const avail = s.stock.length + s.discard.length - 1;
  return avail > 0 && (s.o.drawLimit === 0 || s.drawn < s.o.drawLimit);
}

function drawOne(s, seat, ev) {
  if (!s.stock.length) {
    if (s.discard.length <= 1) return false;
    const top = s.discard.pop();
    s.stock = shuffle(s.discard, s);
    s.discard = [top];
    ev.push({ type: 'shuffle' });
  }
  s.hands[seat].push(s.stock.pop());
  ev.push({ type: 'draw', seat, from: 'stock' });
  return true;
}

function advance(s, k) {
  s.turn = nextSeat(s.turn, s.players, k * s.dir);
  s.drawn = 0;
}

function announce(s, seat, ev) {
  if (s.o.lastCard && s.hands[seat].length === 1) ev.push(msg('g.lastCard', { player: seat }), mood(seat, 'smug'));
}

function endRound(s, winner, ev) {
  const n = s.players;
  const pts = s.hands.map(handPoints);
  if (winner == null) {
    ev.push(msg('g.blocked'));
    if (s.o.scoring === 'winner') {
      winner = pts.indexOf(Math.min(...pts));
    }
  }
  const deltas = Array(n).fill(0);
  if (s.o.scoring === 'penalty') {
    for (let i = 0; i < n; i++) if (i !== winner) deltas[i] = pts[i];
  } else {
    deltas[winner] = pts.reduce((m, p, i) => (i === winner ? m : m + p), 0);
  }
  for (let i = 0; i < n; i++) {
    s.scores[i] += deltas[i];
    if (deltas[i]) ev.push({ type: 'score', seat: i, delta: deltas[i] });
  }
  s.history.push(deltas);
  s.roundOver = true;
  s.winner = winner;
  s.phase = 'play';
  if (winner != null) {
    ev.push({ type: 'out', seat: winner }, msg('g.wonRound', { player: winner }), mood(winner, 'happy'));
    for (let i = 0; i < n; i++) if (i !== winner) ev.push(mood(i, pts[i] >= 50 ? 'angry' : 'sad'));
  }
  ev.push({ type: 'round', scores: s.scores.slice() });
  if (Math.max(...s.scores) >= s.o.target) {
    s.over = true;
    const w = bestSeats(s.scores, s.o.scoring === 'penalty');
    ev.push({ type: 'win', seats: w }, ...w.map((x) => msg('g.wins', { player: x })));
  }
  return { state: s, events: ev };
}

export default G;
