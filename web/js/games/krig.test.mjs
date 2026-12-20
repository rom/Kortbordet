import test from 'node:test';
import assert from 'node:assert/strict';
import game from './krig.js';
import { playAll } from './lib/trickcheck.js';

const cards = (st) => [...st.decks.flat(), ...st.battle.flat().map((b) => b.card)];
const base = { cards, deck: (st) => st.deck, hidden: (st) => st.decks.map(() => []) };

for (const v of game.variants) {
  for (let n = game.players.min; n <= game.players.max; n++) {
    test(`krig ${v.id} ${n}p full games`, () => {
      for (const seed of [1, 2, 3, 4]) {
        const r = playAll(game, { ...base, players: n, variant: v.id, seed, skills: Array(n).fill(0), maxSteps: 6000, viewEvery: 11 });
        assert.ok(r.status.over);
        assert.equal(r.status.scores.reduce((a, b) => a + b, 0), 52);
        assert.ok(r.state.round <= 200);
      }
    });
  }
}

test('krig: hidden decks are never shown', () => {
  const st = game.setup({ players: 2, seed: 3 });
  const v = game.view(st, 0);
  for (const z of v.zones) for (const g of z.groups) assert.ok(g.cards.every((c) => c === null));
  assert.deepEqual(game.turn(st), [0, 1]);
});

test('krig: highest card takes, ties mean war', () => {
  let st = game.setup({ players: 2, seed: 3 });
  st.decks = [['KH', '2C', '3C', '4C', 'AS', '9D'], ['KD', '5C', '6C', '7C', '2S', '8D']];
  st = game.apply(st, 0, { type: 'flip', zone: 'deck0' }).state;
  st = game.apply(st, 1, { type: 'flip', zone: 'deck1' }).state;
  assert.equal(st.war, 1, 'K vs K is war');
  assert.deepEqual(game.turn(st), [0, 1]);
  st = game.apply(st, 0, { type: 'flip', zone: 'deck0' }).state;
  st = game.apply(st, 1, { type: 'flip', zone: 'deck1' }).state;
  // A♠ beats 2♠: seat 0 wins all 10 cards
  assert.equal(st.pot.winner, 0);
  assert.equal(st.pot.cards.length, 10);
  assert.deepEqual(game.status(st).scores, [11, 1]);
});

test('krig: peace – lowest card wins', () => {
  let st = game.setup({ players: 2, variant: 'peace', seed: 3 });
  st.decks = [['KH', '2C'], ['3D', '5C']];
  st = game.apply(st, 0, { type: 'flip', zone: 'deck0' }).state;
  st = game.apply(st, 1, { type: 'flip', zone: 'deck1' }).state;
  assert.equal(st.pot.winner, 1);
});

test('krig: text is complete in English and Swedish', async () => {
  const { readFile } = await import('node:fs/promises');
  const { checkText } = await import('./lib/trickcheck.js');
  checkText(game, await readFile(new URL('./krig.js', import.meta.url), 'utf8'));
});
