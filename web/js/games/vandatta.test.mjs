import test from 'node:test';
import assert from 'node:assert/strict';
import G, { cardPoints } from './vandatta.js';
import { newDeck } from '../core/cards.js';
import { playMatch, assertSameCards, assertTexts } from './lib/shedtesting.js';

const deck = newDeck();
const conserve = (s) => assertSameCards([...s.hands.flat(), ...s.stock, ...s.discard], deck);

test('vandatta: texts complete', () => assertTexts(G));

for (const v of G.variants) {
  for (let p = G.players.min; p <= G.players.max; p++) {
    test(`vandatta ${v.id} ${p}p full AI matches`, () => {
      const keys = new Set();
      for (const seed of [1, 7, 42]) {
        const r = playMatch(G, { players: p, variant: v.id, seed, conserve, keys });
        assert.ok(r.steps > 5);
      }
      for (const k of keys) assert.ok(G.text.en[k] !== undefined && G.text.sv[k] !== undefined, 'text key ' + k);
    });
  }
}

test('vandatta: options (draw limit 1, low target, insane AIs)', () => {
  playMatch(G, { players: 3, variant: 'swedish', seed: 5, opts: { drawLimit: 1, target: 50 }, skills: [5, 5, 5], conserve });
  playMatch(G, { players: 4, variant: 'action', seed: 9, opts: { drawLimit: 0 }, skills: [0, 0, 0, 0], conserve });
});

function fixed(variant, players = 3) {
  const s = G.setup({ players, variant, seed: 3, dealer: players - 1 });
  return s;
}

test('vandatta: 8 is wild and the player names a suit', () => {
  const s = fixed('swedish');
  s.hands[0] = ['8C', '2D', '3D'];
  s.discard = ['KH'];
  s.suit = 'H';
  s.turn = 0;
  const acts = G.actions(s, 0);
  assert.deepEqual(acts.map((a) => a.card), ['8C']);
  let r = G.apply(s, 0, { type: 'play', card: '8C' });
  assert.equal(r.state.phase, 'suit');
  assert.equal(r.state.turn, 0);
  assert.equal(G.actions(r.state, 0).length, 4);
  r = G.apply(r.state, 0, { type: 'suit', value: 'D' });
  assert.equal(r.state.suit, 'D');
  assert.equal(r.state.turn, 1);
  assert.ok(r.events.some((e) => e.type === 'suit' && e.suit === 'D'));
  assert.ok(r.events.some((e) => e.type === 'msg' && e.key === 'g.names'));
  r.state.hands[1] = ['4D', 'KS'];
  assert.deepEqual(G.actions(r.state, 1).map((a) => a.card), ['4D']);
});

test('vandatta: draw up to three, then pass (swedish)', () => {
  let s = fixed('swedish');
  s.hands[0] = ['2C'];
  s.discard = ['KH'];
  s.suit = 'H';
  s.turn = 0;
  s.stock = ['3S', '4S', '5S', '6S'];
  for (let i = 0; i < 3; i++) {
    const acts = G.actions(s, 0);
    assert.deepEqual(acts.map((a) => a.type), ['draw']);
    s = G.apply(s, 0, acts[0]).state;
  }
  assert.equal(s.hands[0].length, 4);
  assert.deepEqual(G.actions(s, 0).map((a) => a.type), ['pass']);
  s = G.apply(s, 0, { type: 'pass' }).state;
  assert.equal(s.turn, 1);
});

test('vandatta: crazy8 draws until it can play', () => {
  let s = fixed('crazy8');
  s.hands[0] = ['2C'];
  s.discard = ['KH'];
  s.suit = 'H';
  s.turn = 0;
  s.stock = ['5H', '3S', '4S', '5S', '6S'];
  let draws = 0;
  while (G.actions(s, 0)[0].type === 'draw') (s = G.apply(s, 0, { type: 'draw' }).state), draws++;
  assert.equal(draws, 5);
  assert.deepEqual(G.actions(s, 0).map((a) => a.card), ['5H']);
});

test('vandatta: action 2 stacks, jack skips, ace reverses', () => {
  let s = fixed('action', 4);
  s.turn = 0;
  s.discard = ['9C'];
  s.suit = 'C';
  s.hands[0] = ['2C', 'JC', 'AC', '3H'];
  s.hands[1] = ['2H', '4D'];
  s.hands[2] = ['5D', '6D'];
  s.hands[3] = ['7D', 'QD'];
  s = G.apply(s, 0, { type: 'play', card: '2C' }).state;
  assert.equal(s.pending, 2);
  assert.deepEqual(G.actions(s, 1).map((a) => a.type).sort(), ['draw', 'play']);
  s = G.apply(s, 1, { type: 'play', card: '2H' }).state;
  assert.equal(s.pending, 4);
  const before = s.hands[2].length;
  s = G.apply(s, 2, { type: 'draw' }).state;
  assert.equal(s.hands[2].length, before + 4);
  assert.equal(s.pending, 0);
  assert.equal(s.turn, 3);
  // jack skips
  s.turn = 0;
  s.discard.push('9C');
  s.suit = 'C';
  s = G.apply(s, 0, { type: 'play', card: 'JC' }).state;
  assert.equal(s.turn, 2);
  s.turn = 0;
  s = G.apply(s, 0, { type: 'play', card: 'AC' }).state;
  assert.equal(s.dir, -1);
  assert.equal(s.turn, 3);
});

test('vandatta: penalty scoring 8 = 50, court 10, ace 1', () => {
  assert.equal(cardPoints('8S'), 50);
  assert.equal(cardPoints('KD'), 10);
  assert.equal(cardPoints('TD'), 10);
  assert.equal(cardPoints('AH'), 1);
  assert.equal(cardPoints('5C'), 5);
  let s = fixed('swedish');
  s.turn = 0;
  s.discard = ['9C'];
  s.suit = 'C';
  s.hands = [['4C'], ['8S', 'KD'], ['AH', '5C']];
  const r = G.apply(s, 0, { type: 'play', card: '4C' });
  assert.deepEqual(r.state.scores, [0, 60, 6]);
  assert.ok(G.status(r.state).roundOver);
  assert.deepEqual(G.status(r.state).winners, [0]);
  const t = fixed('crazy8');
  t.turn = 0;
  t.discard = ['9C'];
  t.suit = 'C';
  t.hands = [['4C'], ['8S', 'KD'], ['AH', '5C']];
  assert.deepEqual(G.apply(t, 0, { type: 'play', card: '4C' }).state.scores, [66, 0, 0]);
});

test('vandatta: illegal action throws', () => {
  const s = fixed('swedish');
  assert.throws(() => G.apply(s, (s.turn + 1) % 3, { type: 'pass' }));
});
