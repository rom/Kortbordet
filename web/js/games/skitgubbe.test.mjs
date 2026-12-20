import test from 'node:test';
import assert from 'node:assert/strict';
import game, { beatsTop } from './skitgubbe.js';
import { playAll } from './lib/trickcheck.js';

const cards = (st) => [
  ...st.hands.flat(), ...st.stock, ...st.won.flat(), ...(st.duel ? st.duel.cards.map((p) => p.card) : []),
  ...st.pile.flatMap((p) => p.cards), ...st.discards,
];
const base = { cards, deck: (st) => st.deck, hidden: (st) => st.hands, exposed: (st) => st.exposed };

for (const v of game.variants) {
  for (let n = game.players.min; n <= game.players.max; n++) {
    for (const opts of [{}, { multi: true, pickup: 'all' }]) {
      test(`skitgubbe ${v.id} ${n}p ${JSON.stringify(opts)} full games`, () => {
        for (const seed of [1, 2, 3]) {
          const skills = Array.from({ length: n }, (_, i) => ((i + seed) % 2 ? 5 : 0));
          const r = playAll(game, { ...base, players: n, variant: v.id, opts, seed, skills, maxSteps: 4000 });
          assert.ok(r.status.over);
          assert.equal(r.state.history.length, 3);
          assert.ok(r.state.moves < 900, 'move cap used');
          for (const h of r.state.history) assert.equal(h.filter((x) => x === 0).length >= 1, true);
        }
      });
    }
  }
}

test('skitgubbe: beating rules in phase 2', () => {
  assert.ok(beatsTop('9H', '5H', 'S'));
  assert.ok(!beatsTop('4H', '5H', 'S'));
  assert.ok(beatsTop('2S', 'AH', 'S'));
  assert.ok(!beatsTop('AH', '2S', 'S'));
  assert.ok(beatsTop('3S', '2S', 'S'));
  assert.ok(!beatsTop('KD', '5H', 'S'));
});

test('skitgubbe: duel – higher rank takes, equal ranks bounce', () => {
  let st = game.setup({ players: 3, seed: 5, dealer: 2 });
  assert.equal(st.phase, 'duel');
  assert.equal(st.trumpCard, st.stock[0]);
  st.hands[0] = ['5H', '9C', '2D'];
  st.hands[1] = ['5S', 'KD', '3C'];
  st = game.apply(st, 0, { type: 'play', card: '5H' }).state;
  assert.equal(st.turnSeat, 1);
  st = game.apply(st, 1, { type: 'play', card: '5S' }).state; // bounce
  assert.equal(st.turnSeat, 0);
  st = game.apply(st, 0, { type: 'play', card: '9C' }).state;
  st = game.apply(st, 1, { type: 'play', card: 'KD' }).state;
  assert.deepEqual(st.won[1].sort(), ['5H', '5S', '9C', 'KD'].sort());
  assert.equal(st.hands[0].length, 3);
  assert.equal(st.hands[1].length, 3);
  // next duel: seat 1 leads against seat 2
  assert.deepEqual([st.duel.a, st.duel.b, st.turnSeat], [1, 2, 1]);
});

test('skitgubbe: must beat or pick up the bottom card', () => {
  let st = game.setup({ players: 3, variant: 'simple', seed: 5, dealer: 2 });
  assert.equal(st.phase, 'shed');
  st.trump = 'S';
  st.hands = [['5H', '2C'], ['4H', '9H', '3S'], ['AD', 'KD']];
  st.turnSeat = 0;
  st = game.apply(st, 0, { type: 'play', card: '5H' }).state;
  const acts = game.actions(st, 1);
  assert.deepEqual(acts.filter((a) => a.card).map((a) => a.card).sort(), ['3S', '9H']);
  st = game.apply(st, 1, { type: 'play', card: '9H' }).state;
  // seat 2 cannot beat 9H: only pick up
  assert.deepEqual(game.actions(st, 2).map((a) => a.type), ['take']);
  st = game.apply(st, 2, { type: 'take' }).state;
  assert.ok(st.hands[2].includes('5H'));
  assert.equal(st.turnSeat, 0);
  assert.equal(st.pile.length, 1);
});

test('skitgubbe: pile cleared when it goes round; last with cards loses', () => {
  let st = game.setup({ players: 2, variant: 'simple', seed: 5, dealer: 1, opts: { rounds: 1 } });
  st.trump = 'S';
  st.hands = [['5H', '2C'], ['9H']];
  st.turnSeat = 0;
  st = game.apply(st, 0, { type: 'play', card: '5H' }).state;
  st = game.apply(st, 1, { type: 'play', card: '9H' }).state;
  // seat 1 is out -> seat 0 is the skitgubbe
  assert.equal(st.loser, 0);
  assert.ok(game.status(st).over);
  assert.deepEqual(game.status(st).winners, [1]);
});

test('skitgubbe: text is complete in English and Swedish', async () => {
  const { readFile } = await import('node:fs/promises');
  const { checkText } = await import('./lib/trickcheck.js');
  checkText(game, await readFile(new URL('./skitgubbe.js', import.meta.url), 'utf8'));
});
