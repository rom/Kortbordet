import test from 'node:test';
import assert from 'node:assert/strict';
import G from './sjuan.js';
import { newDeck } from '../core/cards.js';
import { playMatch, assertSameCards, assertTexts } from './lib/shedtesting.js';

const deck = newDeck();
const tableCards = (s) => G.view(s, -1).zones.find((z) => z.id === 'table').groups.flatMap((g) => g.cards);
const conserve = (s) => assertSameCards([...s.hands.flat(), ...tableCards(s)], deck);

test('sjuan: texts complete', () => assertTexts(G));

for (const v of G.variants) {
  for (let p = G.players.min; p <= G.players.max; p++) {
    test(`sjuan ${v.id} ${p}p full AI matches`, () => {
      const keys = new Set();
      for (const seed of [1, 7, 42]) playMatch(G, { players: p, variant: v.id, seed, conserve, keys });
      for (const k of keys) assert.ok(G.text.en[k] !== undefined && G.text.sv[k] !== undefined, 'text key ' + k);
    });
  }
}

test('sjuan: ace options and chip conservation', () => {
  for (const ace of ['low', 'high', 'either']) {
    const r = playMatch(G, { players: 4, variant: 'classic', seed: 3, opts: { ace, rounds: 3 }, conserve, check: (s) => {
      assert.equal(s.scores.reduce((a, b) => a + b, 0) + s.pot, 4 * 20);
    } });
    assert.ok(r.steps > 10);
    playMatch(G, { players: 5, variant: 'points', seed: 3, opts: { ace, target: 25 }, conserve, skills: [5, 5, 5, 5, 5] });
  }
});

test('sjuan: seven of hearts starts', () => {
  const s = G.setup({ players: 4, variant: 'classic', seed: 8 });
  assert.ok(s.hands[s.turn].includes('7H'));
  assert.deepEqual(G.actions(s, s.turn), [{ type: 'play', card: '7H' }]);
  assert.equal(s.pot, 4);
});

function midGame(opts = {}) {
  const s = G.setup({ players: 3, variant: 'classic', seed: 8, opts });
  s.first = false;
  s.turn = 0;
  return s;
}

test('sjuan: rows build up from 7 to K and down to A', () => {
  let s = midGame();
  s.rows = { H: { lo: 7, hi: 7 }, S: null, D: null, C: null };
  s.hands[0] = ['8H', '6H', '9H', '7S', '5D', 'AH'];
  assert.deepEqual(G.actions(s, 0).map((a) => a.card).sort(), ['6H', '7S', '8H']);
  s = G.apply(s, 0, { type: 'play', card: '8H' }).state;
  assert.deepEqual(s.rows.H, { lo: 7, hi: 8 });
  s.turn = 0;
  assert.ok(G.actions(s, 0).some((a) => a.card === '9H'));
  s.rows.H = { lo: 2, hi: 13 };
  assert.ok(G.actions(s, 0).some((a) => a.card === 'AH'));
  s.rows.H = { lo: 3, hi: 13 };
  assert.ok(!G.actions(s, 0).some((a) => a.card === 'AH'), 'ace is low by default');
  s.o.ace = 'high';
  assert.ok(G.actions(s, 0).some((a) => a.card === 'AH'));
});

test('sjuan: must play if able; pass pays a chip', () => {
  const s = midGame();
  s.rows = { H: { lo: 7, hi: 7 }, S: null, D: null, C: null };
  s.hands[0] = ['2C', '3D'];
  assert.deepEqual(G.actions(s, 0).map((a) => a.type), ['pass']);
  const pot = s.pot, chips = s.scores[0];
  const r = G.apply(s, 0, { type: 'pass' });
  assert.equal(r.state.pot, pot + 1);
  assert.equal(r.state.scores[0], chips - 1);
  assert.equal(r.state.turn, 1);
  s.hands[0] = ['8H', '3D'];
  assert.throws(() => G.apply(s, 0, { type: 'pass' }));
});

test('sjuan: first out wins the pot / penalty points', () => {
  let s = midGame();
  s.rows = { H: { lo: 7, hi: 7 }, S: null, D: null, C: null };
  s.hands = [['8H'], ['2C', '3C'], ['4C']];
  const pot = s.pot;
  let r = G.apply(s, 0, { type: 'play', card: '8H' });
  assert.ok(G.status(r.state).roundOver);
  assert.equal(r.state.scores[0], s.scores[0] + pot);
  s = G.setup({ players: 3, variant: 'points', seed: 8 });
  s.first = false;
  s.turn = 0;
  s.rows = { H: { lo: 7, hi: 7 }, S: null, D: null, C: null };
  s.hands = [['8H'], ['2C', '3C'], ['4C']];
  r = G.apply(s, 0, { type: 'play', card: '8H' });
  assert.deepEqual(r.state.scores, [0, 2, 1]);
});

test('sjuan: strong AI holds a blocking 8 when it has nothing above it', () => {
  const s = midGame();
  s.rows = { H: { lo: 7, hi: 7 }, S: { lo: 7, hi: 7 }, D: null, C: null };
  s.hands[0] = ['8H', '6S', '5S', '4S'];
  const a = G.ai(structuredClone(s), 0, 5);
  assert.equal(a.card, '6S');
});
