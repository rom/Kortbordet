import test from 'node:test';
import assert from 'node:assert/strict';
import game, { _penalty } from './hearts.js';
import { playAll } from './lib/trickcheck.js';

const cards = (st) => [
  ...st.hands.flat(), ...(st.pending || []).filter(Boolean).flat(), ...st.trick.map((p) => p.card), ...st.won.flat(),
];
const base = { cards, deck: (st) => st.deck, hidden: (st) => st.hands };

for (const v of game.variants) {
  for (let n = game.players.min; n <= game.players.max; n++) {
    test(`hearts ${v.id} ${n}p full games`, () => {
      for (const seed of [1, 7]) {
        const skills = Array.from({ length: n }, (_, i) => ((i + seed) % 2 ? 5 : 0));
        const r = playAll(game, { ...base, players: n, variant: v.id, seed, skills, maxSteps: 6000, opts: n > 4 ? { target: 50 } : {} });
        assert.ok(r.status.over);
        assert.ok(r.status.winners.length >= 1);
        const best = Math.min(...r.status.scores);
        assert.equal(r.status.scores[r.status.ranking[0]], best);
      }
    });
  }
}

test('hearts: 2♣ leads, must follow suit, no points on first trick', () => {
  let st = game.setup({ players: 4, variant: 'classic', opts: { passing: false }, seed: 3, dealer: 0 });
  assert.equal(st.phase, 'play');
  const leader = st.turnSeat;
  assert.ok(st.hands[leader].includes('2C'));
  assert.deepEqual(game.actions(st, leader).map((a) => a.card), ['2C']);
  st = game.apply(st, leader, { type: 'play', card: '2C' }).state;
  const s = st.turnSeat;
  const legal = game.actions(st, s).map((a) => a.card);
  const clubs = st.hands[s].filter((c) => c[1] === 'C');
  if (clubs.length) assert.deepEqual(legal.sort(), clubs.sort());
  else assert.ok(legal.every((c) => c[1] !== 'H' && c !== 'QS') || st.hands[s].every((c) => c[1] === 'H' || c === 'QS'));
  assert.throws(() => game.apply(st, (s + 1) % 4, { type: 'play', card: st.hands[(s + 1) % 4][0] }));
});

test('hearts: hearts cannot be led until broken', () => {
  const st = game.setup({ players: 4, variant: 'classic', opts: { passing: false }, seed: 5 });
  st.trickNo = 3;
  st.trick = [];
  st.turnSeat = 0;
  st.hands[0] = ['2H', '5H', '9C'];
  assert.deepEqual(game.actions(st, 0).map((a) => a.card), ['9C']);
  st.hands[0] = ['2H', '5H'];
  assert.deepEqual(game.actions(st, 0).map((a) => a.card), ['2H', '5H']);
  st.hands[0] = ['2H', '5H', '9C'];
  st.broken = true;
  assert.equal(game.actions(st, 0).length, 3);
});

function rigLastTrick(variant, opts, wonBy) {
  const st = game.setup({ players: 4, variant, opts: { passing: false, ...opts }, seed: 9 });
  // all 52 cards: seat wonBy has won everything except the last trick
  st.hands = [['2C'], ['3C'], ['4C'], ['AC']];
  const rest = st.deck.filter((c) => !['2C', '3C', '4C', 'AC'].includes(c));
  st.won = [[], [], [], []];
  st.won[wonBy] = rest;
  st.tricks = [0, 0, 0, 0];
  st.tricks[wonBy] = 12;
  st.trickNo = 12;
  st.trick = [];
  st.turnSeat = 0;
  st.played = rest.slice();
  return st;
}

test('hearts: shoot the moon adds 26 to the others', () => {
  let st = rigLastTrick('classic', {}, 3);
  for (const [s, c] of [[0, '2C'], [1, '3C'], [2, '4C'], [3, 'AC']]) st = game.apply(st, s, { type: 'play', card: c }).state;
  assert.deepEqual(st.history.at(-1), [26, 26, 26, 0]);
  assert.equal(game.status(st).roundOver, true);
});

test('hearts: shoot the moon subtract rule, omnibus J♦', () => {
  let st = rigLastTrick('omnibus', { moon: 'self' }, 3);
  for (const [s, c] of [[0, '2C'], [1, '3C'], [2, '4C'], [3, 'AC']]) st = game.apply(st, s, { type: 'play', card: c }).state;
  assert.deepEqual(st.history.at(-1), [0, 0, 0, -36]);
});

test('hearts: black maria values and deck sizes', () => {
  const r = { maria: true };
  assert.equal(_penalty(r, 'QS') + _penalty(r, 'KS') + _penalty(r, 'AS'), 30);
  for (let n = 3; n <= 6; n++) {
    const st = game.setup({ players: n, seed: 2 });
    const sizes = st.hands.map((h) => h.length);
    assert.ok(sizes.every((x) => x === sizes[0]), 'equal hands for ' + n);
  }
  const st5 = game.setup({ players: 5, opts: { passing: false }, seed: 2 });
  assert.ok(st5.hands[st5.turnSeat].includes('3C'));
});

test('hearts: passing gives three cards to the left', () => {
  let st = game.setup({ players: 4, variant: 'classic', seed: 4 });
  assert.equal(st.phase, 'pass');
  assert.deepEqual(game.turn(st), [0, 1, 2, 3]);
  const passed = st.hands.map((h) => h.slice(0, 3));
  for (let s = 0; s < 4; s++) st = game.apply(st, s, { type: 'pass', cards: passed[s] }).state;
  assert.equal(st.phase, 'play');
  for (let s = 0; s < 4; s++) for (const c of passed[s]) assert.ok(st.hands[(s + 1) % 4].includes(c));
  assert.ok(st.hands.every((h) => h.length === 13));
});

test('hearts: AI is fast enough', () => {
  const st = game.setup({ players: 4, opts: { passing: false }, seed: 11 });
  const t0 = performance.now();
  for (let i = 0; i < 5; i++) game.ai(structuredClone(st), st.turnSeat, 5);
  let s2 = game.apply(st, st.turnSeat, { type: 'play', card: '2C' }).state;
  const t1 = performance.now();
  game.ai(structuredClone(s2), s2.turnSeat, 5);
  assert.ok(performance.now() - t1 < 200, 'ai too slow');
  assert.ok(t1 - t0 < 1000);
});

test('hearts: text is complete in English and Swedish', async () => {
  const { readFile } = await import('node:fs/promises');
  const { checkText } = await import('./lib/trickcheck.js');
  checkText(game, await readFile(new URL('./hearts.js', import.meta.url), 'utf8'));
});
