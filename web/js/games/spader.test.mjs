import test from 'node:test';
import assert from 'node:assert/strict';
import game, { handScore } from './spader.js';
import { playAll } from './lib/trickcheck.js';

const cards = (st) => [...st.hands.flat(), ...st.trick.map((p) => p.card), ...st.won.flat()];
const base = { cards, deck: (st) => st.deck, hidden: (st) => st.hands };

for (const v of game.variants) {
  test(`spader ${v.id} full games`, () => {
    for (const seed of [1, 2, 3]) {
      const skills = [0, 1, 2, 3].map((i) => ((i + seed) % 2 ? 5 : 0));
      const r = playAll(game, { ...base, players: 4, variant: v.id, seed, skills, maxSteps: 12000, opts: { target: 250 } });
      assert.ok(r.status.over);
      assert.equal(r.status.winners.length, 2);
    }
  });
}

test('spader: scoring with nil, bags and failed contracts', () => {
  // team 0: bids 4 + nil (made), takes 5 -> 40 + 1 bag + 100
  // team 1: bids 3 + 3, takes 8? no: 13 - 5 = 8 -> made 6 with 2 bags = 62
  let r = handScore([4, 3, 0, 3], [false, false, false, false], [5, 4, 0, 4]);
  assert.deepEqual(r.delta, [141, 62]);
  assert.deepEqual(r.bags, [1, 2]);
  // nil broken: its tricks are bags, not counted towards partner's bid
  r = handScore([4, 3, 0, 3], [false, false, false, false], [3, 4, 2, 4]);
  assert.deepEqual(r.delta, [-40 - 100, 62]);
  assert.deepEqual(r.bags[0], 2);
  // blind nil made
  r = handScore([5, 2, 0, 2], [false, false, true, false], [6, 3, 0, 4]);
  assert.equal(r.delta[0], 50 + 1 + 200);
});

test('spader: ten bags cost 100', () => {
  let st = game.setup({ players: 4, seed: 4 });
  for (const s of [1, 2, 3, 0]) st = game.apply(st, s, { type: 'bid', value: 1 }).state;
  st.bags = [9, 0];
  st.hands = [['AS'], ['2H'], ['3H'], ['4H']];
  st.tricks = [5, 3, 1, 3];
  st.turnSeat = 0;
  st.broken = true;
  for (const [s, c] of [[0, 'AS'], [1, '2H'], [2, '3H'], [3, '4H']]) st = game.apply(st, s, { type: 'play', card: c }).state;
  // team 0: contract 2, took 7 -> 20 + 5, bags 9+5 = 14 -> -100, 4 left
  assert.deepEqual(st.history.at(-1), [25 - 100, 20 + 4]);
  assert.equal(st.bags[0], 4);
});

test('spader: spades cannot be led before broken; follow suit', () => {
  let st = game.setup({ players: 4, seed: 6, dealer: 3 });
  for (const s of [0, 1, 2, 3]) st = game.apply(st, s, { type: 'bid', value: 3 }).state;
  st.hands[0] = ['AS', 'KS', '2D'];
  assert.deepEqual(game.actions(st, 0).map((a) => a.card), ['2D']);
  st.hands[0] = ['AS', 'KS'];
  assert.equal(game.actions(st, 0).length, 2);
  st = game.apply(st, 0, { type: 'play', card: 'AS' }).state;
  assert.ok(st.broken);
  st.hands[1] = ['3S', '4H'];
  assert.deepEqual(game.actions(st, 1).map((a) => a.card), ['3S']);
});

test('spader: blind nil offered only when behind by 100', () => {
  let st = game.setup({ players: 4, variant: 'blind', seed: 6, dealer: 3 });
  assert.ok(!game.actions(st, 0).some((a) => a.value === 'blind'));
  st.team = [0, 150];
  const acts = game.actions(st, 0);
  assert.deepEqual(acts.map((a) => a.type), ['bid', 'look']);
  const v = game.view(st, 0);
  assert.ok(v.zones.find((z) => z.id === 'hand0').cards.every((c) => c === null));
  st = game.apply(st, 0, { type: 'bid', value: 'blind' }).state;
  assert.equal(st.bids[0], 0);
  assert.ok(st.blind[0]);
});

test('spader: text is complete in English and Swedish', async () => {
  const { readFile } = await import('node:fs/promises');
  const { checkText } = await import('./lib/trickcheck.js');
  checkText(game, await readFile(new URL('./spader.js', import.meta.url), 'utf8'));
});
