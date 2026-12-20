import test from 'node:test';
import assert from 'node:assert/strict';
import G from './finnsisjon.js';
import { newDeck } from '../core/cards.js';
import { playMatch, assertSameCards, assertTexts } from './lib/shedtesting.js';

const deck = newDeck();
const conserve = (s) => assertSameCards([...s.hands.flat(), ...s.pond, ...s.books.flat(2)], deck);

test('finnsisjon: texts complete', () => assertTexts(G));

for (const v of G.variants) {
  for (let p = G.players.min; p <= G.players.max; p++) {
    test(`finnsisjon ${v.id} ${p}p full AI matches`, () => {
      const keys = new Set();
      for (const seed of [1, 7, 42]) {
        const r = playMatch(G, { players: p, variant: v.id, seed, conserve, keys });
        const books = r.state.books.reduce((m, b) => m + b.length, 0);
        assert.equal(books, 52 / (v.id === 'pairs' ? 2 : 4));
      }
      for (const k of keys) assert.ok(G.text.en[k] !== undefined && G.text.sv[k] !== undefined, 'text key ' + k);
    });
  }
}

test('finnsisjon: options', () => {
  playMatch(G, { players: 4, variant: 'quartets', seed: 3, opts: { deal: 7, luckyAgain: false, rounds: 1 }, skills: [5, 5, 0, 0], conserve });
  playMatch(G, { players: 2, variant: 'pairs', seed: 3, opts: { deal: 5, rounds: 5 }, conserve });
});

function base() {
  const s = G.setup({ players: 3, variant: 'quartets', seed: 2, dealer: 2 });
  s.turn = 0;
  s.books = [[], [], []];
  return s;
}

test('finnsisjon: asked player gives all cards and asker goes again', () => {
  const s = base();
  s.hands = [['QH', '2C'], ['QS', 'QD', '5H'], ['9C']];
  s.pond = ['3D', '4D'];
  const ask = G.actions(s, 0).find((a) => a.target === 1 && a.value === 'Q');
  assert.ok(ask && ask.key === 'g.ask' && ask.params.player === 1 && ask.params.rank === 'Q');
  const r = G.apply(s, 0, ask);
  assert.deepEqual(r.state.hands[1], ['5H']);
  assert.equal(r.state.hands[0].filter((c) => c[0] === 'Q').length, 3);
  assert.equal(r.state.turn, 0);
  assert.ok(r.events.some((e) => e.type === 'mood' && e.seat === 1 && e.mood === 'sad'));
});

test('finnsisjon: go fish, lucky draw goes again, unlucky passes', () => {
  let s = base();
  s.hands = [['QH', '2C'], ['5H'], ['9C']];
  s.pond = ['3D', 'QD'];
  let r = G.apply(s, 0, { type: 'ask', target: 1, value: 'Q' });
  assert.equal(r.state.turn, 0, 'lucky fish keeps the turn');
  assert.ok(r.events.some((e) => e.key === 'g.goFish'));
  assert.ok(r.events.some((e) => e.key === 'g.lucky'));
  r = G.apply(r.state, 0, { type: 'ask', target: 2, value: 'Q' });
  assert.equal(r.state.turn, 1);
  assert.ok(r.state.hands[0].includes('3D'));
  s = base();
  s.o.luckyAgain = false;
  s.hands = [['QH', '2C'], ['5H'], ['9C']];
  s.pond = ['3D', 'QD'];
  assert.equal(G.apply(s, 0, { type: 'ask', target: 1, value: 'Q' }).state.turn, 1);
});

test('finnsisjon: a complete book is laid down; asking needs a held rank', () => {
  const s = base();
  s.hands = [['QH', 'QC', 'QS', '2C'], ['QD', '5H'], ['9C']];
  s.pond = ['3D'];
  assert.ok(!G.actions(s, 0).some((a) => a.value === '5'));
  const r = G.apply(s, 0, { type: 'ask', target: 1, value: 'Q' });
  assert.deepEqual(r.state.books[0], [['QH', 'QC', 'QS', 'QD']]);
  assert.deepEqual(r.state.hands[0], ['2C']);
  assert.ok(r.events.some((e) => e.type === 'meld'));
  assert.throws(() => G.apply(s, 0, { type: 'ask', target: 1, value: '5' }));
});

test('finnsisjon: pairs variant lays pairs at once', () => {
  const s = G.setup({ players: 2, variant: 'pairs', seed: 11 });
  for (const h of s.hands) assert.equal(new Set(h.map((c) => c[0])).size, h.length);
});

test('finnsisjon: insane AI asks a player known to hold the rank', () => {
  const s = base();
  s.hands = [['QH', '7C', '2C', '2D'], ['QD', '5H'], ['9C', '7D']];
  s.pond = ['3D'];
  s.known[2]['7'] = true;
  const a = G.ai(structuredClone(s), 0, 5);
  assert.equal(a.target, 2);
  assert.equal(a.value, '7');
});
