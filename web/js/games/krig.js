// Krig / War – flip cards, the highest takes them all; ties mean war.
import { newDeck, shuffle, clone, rankValue } from '../core/cards.js';
import { mergeRules, num, rankSeats } from './lib/trick.js';

const game = {
  id: 'krig',
  family: 'war',
  players: { min: 2, max: 4, def: 2 },
  teams: false,
  variants: [
    { id: 'classic', opts: { low: false, maxRounds: 200, warDown: 3 } },
    { id: 'peace', opts: { low: true, maxRounds: 200, warDown: 3 } },
  ],
  options: [
    { id: 'maxRounds', type: 'select', values: [200, 500], def: 200 },
    { id: 'warDown', type: 'select', values: [1, 3], def: 3 },
  ],

  setup({ players = 2, variant = 'classic', opts = {}, seed = 1, dealer = 0 } = {}) {
    const { variant: vid, rules } = mergeRules(game, variant, opts);
    rules.maxRounds = num(rules.maxRounds, 200);
    rules.warDown = num(rules.warDown, 3);
    const st = {
      game: 'krig', variant: vid, rules, players, rng: (seed | 0) || 1, dealer: dealer % players,
      round: 0, over: false, deck: newDeck(),
    };
    const cards = shuffle(st.deck.slice(), st);
    st.decks = Array.from({ length: players }, () => []);
    cards.forEach((c, i) => st.decks[(st.dealer + 1 + i) % players].push(c));
    st.battle = Array.from({ length: players }, () => []); // [{card, up}]
    st.pot = null; // { winner, cards } – last battle, collected at the next flip
    st.war = 0;
    startBattle(st, null);
    return st;
  },

  turn(st) {
    if (st.over) return null;
    const t = st.need.map((x, s) => (x ? s : -1)).filter((s) => s >= 0);
    return t.length ? t : null;
  },

  actions(st, seat) {
    if (st.over || !st.need[seat]) return [];
    return [{ type: 'flip', zone: 'deck' + seat, key: st.war ? 'g.flipWar' : 'g.flip' }];
  },

  apply(st0, seat, act) {
    if (act.type !== 'flip' || !game.actions(st0, seat).length) throw new Error('illegal action');
    const st = clone(st0);
    const ev = [];
    collectPot(st, ev);
    const d = st.decks[seat];
    if (st.war) {
      const down = Math.min(st.rules.warDown, Math.max(0, d.length - 1));
      for (let i = 0; i < down; i++) st.battle[seat].push({ card: d.shift(), up: false });
      if (down) ev.push({ type: 'deal', seat, count: down });
    }
    const c = d.shift();
    st.battle[seat].push({ card: c, up: true });
    ev.push({ type: 'flip', card: c, zone: 'deck' + seat });
    st.need[seat] = false;
    if (!st.need.some(Boolean)) resolve(st, ev);
    return { state: st, events: ev };
  },

  view(st, viewer) {
    const n = st.players;
    const zones = [];
    const counts = cardCounts(st);
    for (let s = 0; s < n; s++) {
      const groups = [{ cards: Array(Math.min(st.decks[s].length, 20)).fill(null), fan: 'stack', label: { key: 'g.cardsN', params: { n: st.decks[s].length } } }];
      const b = st.battle[s];
      if (b.length) groups.push({ cards: b.map((x) => (x.up ? x.card : null)), fan: 'row' });
      zones.push({ id: 'deck' + s, kind: 'groups', seat: s, groups });
    }
    const seats = counts.map((score, s) => ({
      score, active: !!st.need[s], out: (score === 0 && st.round > 0) || undefined,
      label: { key: 'g.lblCards', params: { n: score } },
      badge: st.pot && st.pot.winner === s ? { key: 'g.badgeWins' } : undefined,
    }));
    const info = [
      { key: st.rules.low ? 'g.infoLow' : 'g.infoHigh' },
      { key: 'g.infoRound', params: { r: st.round, of: st.rules.maxRounds } },
    ];
    if (st.war) info.push({ key: 'g.infoWar', params: { n: st.war } });
    let prompt;
    if (st.over) prompt = { key: 'g.promptOver' };
    else if (viewer >= 0 && st.need[viewer]) prompt = { key: st.war ? 'g.promptWar' : 'g.promptFlip' };
    else if (viewer >= 0) prompt = { key: 'g.promptWait' };
    return {
      seats, zones, trump: null, info, prompt,
      table: { cols: [{ key: 'g.colStat' }, ...counts.map((_, s) => ({ key: 'g.colSeat', params: { seat: s } }))], rows: [[{ key: 'g.rowCards' }, ...counts], [{ key: 'g.rowWon' }, ...st.wins]] },
    };
  },

  ai(st, seat) {
    return { type: 'flip', zone: 'deck' + seat };
  },

  status(st) {
    const scores = cardCounts(st);
    const best = Math.max(...scores);
    return {
      over: st.over, roundOver: false,
      winners: st.over ? scores.map((v, s) => (v === best ? s : -1)).filter((s) => s >= 0) : [],
      scores, ranking: rankSeats(scores),
    };
  },
};

function cardCounts(st) {
  // while a won pot is still on display, its cards (in st.battle) belong to the winner
  if (st.pot) return st.decks.map((d, s) => d.length + (st.pot.winner === s ? st.pot.cards.length : 0));
  return st.decks.map((d, s) => d.length + st.battle[s].length);
}

function startBattle(st) {
  if (!st.wins) st.wins = Array(st.players).fill(0);
  st.need = st.decks.map((d) => d.length > 0);
  st.contenders = st.need.map((x, s) => (x ? s : -1)).filter((s) => s >= 0);
}

function collectPot(st, ev) {
  if (!st.pot) return;
  const { winner, cards } = st.pot;
  st.decks[winner].push(...cards);
  st.pot = null;
  for (let s = 0; s < st.players; s++) st.battle[s] = [];
  void ev;
}

function resolve(st, ev) {
  const low = st.rules.low;
  const up = (s) => st.battle[s][st.battle[s].length - 1].card;
  const val = (s) => rankValue(up(s));
  const live = st.contenders.filter((s) => st.battle[s].length && st.battle[s][st.battle[s].length - 1].up);
  const best = low ? Math.min(...live.map(val)) : Math.max(...live.map(val));
  let tied = live.filter((s) => val(s) === best);
  if (tied.length > 1) {
    // war among the tied players who still have cards
    const can = tied.filter((s) => st.decks[s].length > 0);
    if (can.length >= 2) {
      st.war++;
      ev.push({ type: 'msg', key: 'g.msgWar', params: { cards: tied.map(up) } });
      for (const s of tied) ev.push({ type: 'mood', seat: s, mood: 'surprised' });
      st.need = st.battle.map((_, s) => can.includes(s));
      st.contenders = can;
      return;
    }
    tied = can.length ? can : [tied[0]];
  }
  const w = tied[0];
  const cards = [];
  for (let s = 0; s < st.players; s++) for (const b of st.battle[s]) cards.push(b.card);
  shuffle(cards, st); // random order under the deck keeps games from looping
  st.battle = st.battle.map((b) => b.map((x) => ({ ...x, up: true }))); // show everything that was won
  st.pot = { winner: w, cards };
  st.wins[w]++;
  st.round++;
  ev.push({ type: 'take', seat: w, cards, from: 'battle' });
  ev.push({ type: 'msg', key: st.war ? 'g.msgWinsWar' : 'g.msgTakes', params: { player: w, n: cards.length } });
  ev.push({ type: 'mood', seat: w, mood: st.war ? 'smug' : 'happy' });
  if (st.war) for (const s of st.contenders) if (s !== w) ev.push({ type: 'mood', seat: s, mood: 'sad' });
  st.war = 0;
  const counts = cardCounts(st);
  for (let s = 0; s < st.players; s++) {
    if (counts[s] === 0 && !st.outs?.includes(s)) {
      st.outs = [...(st.outs || []), s];
      ev.push({ type: 'out', seat: s });
      ev.push({ type: 'msg', key: 'g.msgOut', params: { player: s } });
      ev.push({ type: 'mood', seat: s, mood: 'angry' });
    }
  }
  const alive = counts.filter((c) => c > 0).length;
  if (alive <= 1 || st.round >= st.rules.maxRounds) {
    collectPot(st, ev);
    st.over = true;
    st.need = st.need.map(() => false);
    const fin = cardCounts(st);
    const top = Math.max(...fin);
    const seats = fin.map((v, s) => (v === top ? s : -1)).filter((s) => s >= 0);
    ev.push({ type: 'win', seats });
    ev.push({ type: 'msg', key: alive <= 1 ? 'g.msgAllCards' : 'g.msgTimeUp', params: { player: seats[0] } });
    return;
  }
  // next battle: everyone with cards in their deck, or who will get the pot
  st.need = st.decks.map((d, s) => d.length > 0 || w === s);
  st.contenders = st.need.map((x, s) => (x ? s : -1)).filter((s) => s >= 0);
}

// A player whose deck is empty but who is about to collect the pot still has to
// flip: collectPot runs first in apply(), so the deck is refilled before the flip.

const EN = {
  name: 'War',
  short: 'Flip your top card – the highest card takes them all',
  rules: [
    '## Goal',
    'War (Krig) is the simplest of all card games and a favourite with children. Win all the cards – or have the most cards when time runs out.',
    '## Play',
    '- The whole deck is dealt out face down. Nobody looks at their cards.',
    '- Every player flips the top card of their pile at the same time. The **highest card** takes all the flipped cards and puts them under their pile. Suits do not matter; ace is high.',
    '- If two or more players tie for the highest card, there is **war**: each of them puts three cards face down and one face up. The highest face-up card wins everything on the table. If that is a tie too, the war continues.',
    '- A player who runs out of cards is out. A player who runs out during a war plays their last card face up.',
    '## End',
    'The game ends when one player has all the cards, or after the maximum number of battles – then the player with the most cards wins.',
    '## Variants',
    '- **Classic**: highest card wins.',
    '- **Peace** (Fred): the **lowest** card wins, and ties lead to "peace" with the same rules as war.',
  ],
  variants: {
    classic: { name: 'Classic War', desc: 'The highest card wins; ties mean war.' },
    peace: { name: 'Peace', desc: 'Everything upside down: the lowest card wins.' },
  },
  options: {
    maxRounds: { name: 'Maximum battles', values: { 200: '200 battles', 500: '500 battles' } },
    warDown: { name: 'Cards face down in a war', values: { 1: 'One card', 3: 'Three cards' } },
  },
  flip: 'Flip', flipWar: 'War! Flip',
  cardsN: '{n} cards',
  lblCards: '{n} cards', badgeWins: 'Wins!',
  infoHigh: 'Highest card wins', infoLow: 'Lowest card wins',
  infoRound: 'Battle {r} of {of}',
  infoWar: 'War! (×{n})',
  promptFlip: 'Click your pile to flip a card',
  promptWar: 'War! Click your pile',
  promptWait: 'Waiting for the others…',
  promptOver: 'Game over',
  colStat: ' ', colSeat: '{seat}', rowCards: 'Cards', rowWon: 'Battles won',
  msgWar: 'War! {cards}',
  msgTakes: '{player} takes {n} cards',
  msgWinsWar: '{player} wins the war and takes {n} cards!',
  msgOut: '{player} is out of cards',
  msgAllCards: '{player} has won all the cards!',
  msgTimeUp: 'Time is up – {player} has the most cards',
};

const SV = {
  name: 'Krig',
  short: 'Vänd ditt översta kort – högst kort tar alla',
  rules: [
    '## Mål',
    'Krig är det enklaste av alla kortspel och en favorit bland barn. Vinn alla kort – eller ha flest kort när tiden är slut.',
    '## Spelet',
    '- Hela leken delas ut med baksidan upp. Ingen tittar på sina kort.',
    '- Alla vänder samtidigt det översta kortet i sin hög. **Högst kort** tar alla vända kort och lägger dem underst i sin hög. Färgen spelar ingen roll; ess är högst.',
    '- Om två eller fler har lika högt kort blir det **krig**: var och en lägger tre kort med baksidan upp och ett med framsidan upp. Högsta uppvända kortet vinner allt på bordet. Blir det lika igen fortsätter kriget.',
    '- Den som får slut på kort är ute. Den som får slut på kort under ett krig lägger sitt sista kort uppvänt.',
    '## Slut',
    'Spelet slutar när en spelare har alla kort, eller efter det högsta antalet slag – då vinner den som har flest kort.',
    '## Varianter',
    '- **Klassiskt krig**: högst kort vinner.',
    '- **Fred**: **lägst** kort vinner, och lika kort ger "fred" med samma regler som krig.',
  ],
  variants: {
    classic: { name: 'Klassiskt krig', desc: 'Högst kort vinner; lika blir krig.' },
    peace: { name: 'Fred', desc: 'Allt är omvänt: lägst kort vinner.' },
  },
  options: {
    maxRounds: { name: 'Högsta antal slag', values: { 200: '200 slag', 500: '500 slag' } },
    warDown: { name: 'Dolda kort i krig', values: { 1: 'Ett kort', 3: 'Tre kort' } },
  },
  flip: 'Vänd', flipWar: 'Krig! Vänd',
  cardsN: '{n} kort',
  lblCards: '{n} kort', badgeWins: 'Vinner!',
  infoHigh: 'Högst kort vinner', infoLow: 'Lägst kort vinner',
  infoRound: 'Slag {r} av {of}',
  infoWar: 'Krig! (×{n})',
  promptFlip: 'Klicka på din hög för att vända ett kort',
  promptWar: 'Krig! Klicka på din hög',
  promptWait: 'Väntar på de andra…',
  promptOver: 'Spelet är slut',
  colStat: ' ', colSeat: '{seat}', rowCards: 'Kort', rowWon: 'Vunna slag',
  msgWar: 'Krig! {cards}',
  msgTakes: '{player} tar {n} kort',
  msgWinsWar: '{player} vinner kriget och tar {n} kort!',
  msgOut: '{player} har slut på kort',
  msgAllCards: '{player} har vunnit alla kort!',
  msgTimeUp: 'Tiden är slut – {player} har flest kort',
};

game.text = { en: EN, sv: SV };
export default game;
