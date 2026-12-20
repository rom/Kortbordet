import test from 'node:test';
import assert from 'node:assert/strict';
import game from './whist.js';
import { playAll } from './lib/trickcheck.js';

const cards = (st) => [...st.hands.flat(), ...st.trick.map((p) => p.card), ...st.won.flat(), ...(st.stock || [])];
const base = { cards, deck: (st) => st.deck, hidden: (st) => st.hands, exposed: (st) => st.known.flat() };

for (const v of game.variants) for (let n = v.players.min; n <= v.players.max; n++) {
  test(`whist ${v.id} ${n}p full games`, () => {
    for (const seed of [1, 2, 3]) {
      const skills = Array.from({ length: n }, (_, i) => ((i + seed) % 2 ? 5 : 0));
      const r = playAll(game, { ...base, players: n, variant: v.id, seed, skills, maxSteps: 8000 });
      assert.ok(r.status.over);
      assert.ok(r.status.winners.length >= 1);
      if (n === 4) assert.equal(r.status.winners.length, 2);
    }
  });
}

function rig(variant, hands, opts = {}) {
  const st = game.setup({ players: hands.length, variant, seed: 1, dealer: hands.length - 1, opts });
  st.hands = hands.map((h) => h.slice());
  st.phase = 'play';
  st.turnSeat = 0;
  return st;
}

test('whist: must follow suit and trump wins', () => {
  let st = rig('english', [['2H', '5C'], ['9H', 'AS'], ['3C', 'KD'], ['4D', 'TS']]);
  st.trump = 'C';
  st = game.apply(st, 0, { type: 'play', card: '2H' }).state;
  assert.deepEqual(game.actions(st, 1).map((a) => a.card), ['9H']);
  assert.equal(game.actions(st, 2).length, 0);
  st = game.apply(st, 1, { type: 'play', card: '9H' }).state;
  assert.equal(game.actions(st, 2).length, 2); // void in hearts: anything
  st = game.apply(st, 2, { type: 'play', card: '3C' }).state;
  st = game.apply(st, 3, { type: 'play', card: '4D' }).state;
  assert.equal(st.turnSeat, 2, 'small trump wins the trick');
  assert.equal(st.tricks[2], 1);
});

test('whist: english trump is the dealer\'s last card', () => {
  const st = game.setup({ players: 4, variant: 'english', seed: 42, dealer: 1 });
  assert.ok(st.hands[1].includes(st.turned));
  assert.equal(st.trump, st.turned[1]);
  assert.equal(st.turnSeat, 2);
  const v = game.view(st, 0);
  assert.equal(v.trump, st.trump);
});

test('whist: english scoring – tricks over six and honours', () => {
  let st = game.setup({ players: 4, variant: 'english', seed: 5, dealer: 3 });
  st.hands = [['AS'], ['2S'], ['3S'], ['4S']];
  st.tricks = [5, 2, 3, 2];
  st.honours = [4, 0];
  st.turnSeat = 0;
  st.played = [];
  for (const [s, c] of [[0, 'AS'], [1, '2S'], [2, '3S'], [3, '4S']]) st = game.apply(st, s, { type: 'play', card: c }).state;
  // team 0+2 has 9 tricks -> 3, + 4 honours
  assert.deepEqual(st.history.at(-1), [7, 0]);
  assert.ok(game.status(st).over);
  assert.deepEqual(game.status(st).winners, [0, 2]);
});

test('whist: swedish nolo game scores tricks under seven', () => {
  let st = game.setup({ players: 4, variant: 'swedish', seed: 8, dealer: 3 });
  assert.equal(st.phase, 'bid');
  assert.equal(st.trump, null);
  for (const s of [0, 1, 2, 3]) st = game.apply(st, s, { type: 'bid', value: 'nolo' }).state;
  assert.equal(st.mode, 'nolo');
  assert.equal(st.turnSeat, 0);
  st.hands = [['AS'], ['2S'], ['3S'], ['4S']];
  st.tricks = [6, 2, 2, 2];
  for (const [s, c] of [[0, 'AS'], [1, '2S'], [2, '3S'], [3, '4S']]) st = game.apply(st, s, { type: 'play', card: c }).state;
  // team 0+2: 9 tricks, team 1+3: 4 -> 3 points
  assert.deepEqual(st.history.at(-1), [0, 3]);
});

test('whist: swedish grand – left of first grand bidder leads', () => {
  let st = game.setup({ players: 4, variant: 'swedish', seed: 8, dealer: 3 });
  st = game.apply(st, 0, { type: 'bid', value: 'nolo' }).state;
  st = game.apply(st, 1, { type: 'bid', value: 'grand' }).state;
  st = game.apply(st, 2, { type: 'bid', value: 'grand' }).state;
  st = game.apply(st, 3, { type: 'bid', value: 'nolo' }).state;
  assert.equal(st.mode, 'grand');
  assert.equal(st.turnSeat, 2);
});

test('whist: german – winner takes the face-up card', () => {
  let st = game.setup({ players: 2, variant: 'german', seed: 3, dealer: 1 });
  assert.equal(st.stock.length, 26);
  assert.equal(st.hands[0].length, 13);
  const up = st.stock[25];
  assert.equal(st.trump, up[1]);
  const lead = st.hands[0].slice().sort()[0];
  st = game.apply(st, 0, { type: 'play', card: lead }).state;
  const reply = game.actions(st, 1)[0].card;
  st = game.apply(st, 1, { type: 'play', card: reply }).state;
  const w = st.turnSeat;
  assert.ok(st.hands[w].includes(up));
  assert.equal(st.hands[0].length, 13);
  assert.equal(st.hands[1].length, 13);
  assert.deepEqual(st.tricks, [0, 0], 'first-half tricks do not count');
  const v = game.view(st, 1 - w);
  assert.ok(v.zones.find((z) => z.id === 'hand' + w).cards.every((c) => c === null));
});

test('whist: player count picks the right game', () => {
  assert.equal(game.setup({ players: 2, variant: 'english', seed: 1 }).variant, 'german');
  assert.equal(game.setup({ players: 4, variant: 'german', seed: 1 }).variant, 'english');
  const st = game.setup({ players: 3, variant: 'english', seed: 1, dealer: 2 });
  assert.ok(st.hands.every((h) => h.length === 17));
  assert.ok(st.hands[2].includes(st.turned));
  assert.equal(st.team.length, 3);
});

test('whist: text is complete in English and Swedish', async () => {
  const { readFile } = await import('node:fs/promises');
  const { checkText } = await import('./lib/trickcheck.js');
  checkText(game, await readFile(new URL('./whist.js', import.meta.url), 'utf8'));
});
