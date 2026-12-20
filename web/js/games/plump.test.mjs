import test from 'node:test';
import assert from 'node:assert/strict';
import game, { roundScore } from './plump.js';
import { playAll } from './lib/trickcheck.js';

const cards = (st) => [...st.hands.flat(), ...st.trick.map((p) => p.card), ...st.won.flat(), ...st.stock];
const base = { cards, deck: (st) => st.deck, hidden: (st) => st.hands };

for (const v of game.variants) {
  for (let n = game.players.min; n <= game.players.max; n++) {
    test(`plump ${v.id} ${n}p full games`, () => {
      for (const seed of [1, 4]) {
        const skills = Array.from({ length: n }, (_, i) => ((i + seed) % 2 ? 5 : 0));
        const r = playAll(game, { ...base, players: n, variant: v.id, seed, skills, maxSteps: 20000, viewEvery: 7 });
        assert.ok(r.status.over);
        assert.equal(r.rounds, r.state.seq.length - 1);
      }
    });
  }
}

test('plump: exact bid scoring', () => {
  assert.equal(roundScore(3, 3, true), 13);
  assert.equal(roundScore(3, 2, true), 0);
  assert.equal(roundScore(0, 0, true), 5);
  assert.equal(roundScore(0, 0, false), 10);
  assert.equal(roundScore(0, 1, true), 0);
});

test('plump: hand sizes and sequences', () => {
  assert.deepEqual(game.setup({ players: 4, seed: 1 }).seq, [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(game.setup({ players: 6, opts: { sequence: 'down' }, seed: 1 }).seq, [8, 7, 6, 5, 4, 3, 2, 1]);
  assert.deepEqual(game.setup({ players: 7, opts: { sequence: 'up' }, seed: 1 }).seq, [1, 2, 3, 4, 5, 6, 7]);
  const st = game.setup({ players: 5, seed: 3 });
  assert.ok(st.hands.every((h) => h.length === 10));
  assert.equal(st.trump, st.stock[0][1]);
  assert.equal(game.setup({ players: 4, variant: 'notrump', seed: 3 }).trump, null);
});

test('plump: the hook forbids an even total for the dealer', () => {
  let st = game.setup({ players: 3, variant: 'ohhell', seed: 2, dealer: 2 });
  st = game.apply(st, 0, { type: 'bid', value: 3 }).state;
  st = game.apply(st, 1, { type: 'bid', value: 4 }).state;
  const vals = game.actions(st, 2).map((a) => a.value);
  assert.ok(!vals.includes(3));
  assert.ok(vals.includes(2) && vals.includes(4));
  assert.throws(() => game.apply(st, 2, { type: 'bid', value: 3 }));
});

test('plump: round scored after the last trick', () => {
  let st = game.setup({ players: 3, seed: 2, dealer: 2, opts: { sequence: 'up' } });
  assert.equal(st.cards, 1);
  st.hands = [['AH'], ['2H'], ['3C']];
  st.trump = 'C';
  st = game.apply(st, 0, { type: 'bid', value: 1 }).state;
  st = game.apply(st, 1, { type: 'bid', value: 0 }).state;
  st = game.apply(st, 2, { type: 'bid', value: 0 }).state;
  assert.equal(st.phase, 'play');
  for (const [s, c] of [[0, 'AH'], [1, '2H'], [2, '3C']]) st = game.apply(st, s, { type: 'play', card: c }).state;
  // the trump 3♣ wins: seat 2 bid 0 and took 1
  assert.deepEqual(st.history[0], [0, 5, 0]);
  assert.ok(game.status(st).roundOver);
});

test('plump: text is complete in English and Swedish', async () => {
  const { readFile } = await import('node:fs/promises');
  const { checkText } = await import('./lib/trickcheck.js');
  checkText(game, await readFile(new URL('./plump.js', import.meta.url), 'utf8'));
});
