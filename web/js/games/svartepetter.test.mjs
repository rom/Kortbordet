import test from 'node:test';
import assert from 'node:assert/strict';
import G from './svartepetter.js';
import { newDeck } from '../core/cards.js';
import { playMatch, assertSameCards, assertTexts } from './lib/shedtesting.js';

const conserveFor = (removed) => {
  const deck = newDeck().filter((c) => c !== removed);
  return (s) => assertSameCards([...s.hands.flat(), ...s.pairs.flat()], deck);
};

test('svartepetter: texts complete', () => assertTexts(G));

for (const v of G.variants) {
  for (let p = G.players.min; p <= G.players.max; p++) {
    test(`svartepetter ${v.id} ${p}p full AI matches`, () => {
      const keys = new Set();
      for (const seed of [1, 7, 42]) {
        const r = playMatch(G, {
          players: p, variant: v.id, seed, conserve: conserveFor(v.opts.removed), keys,
          check: (s) => {
            if (s.roundOver && s.loser != null) assert.deepEqual(s.hands[s.loser], [v.opts.odd]);
          },
        });
        assert.ok(r.events.some((e) => e.key === 'g.loser'));
      }
      for (const k of keys) assert.ok(G.text.en[k] !== undefined && G.text.sv[k] !== undefined, 'text key ' + k);
    });
  }
}

test('svartepetter: colour pairs option', () => {
  playMatch(G, { players: 4, variant: 'svartepetter', seed: 4, opts: { colourPairs: true, rounds: 5 }, conserve: conserveFor('JC') });
  const s = G.setup({ players: 3, variant: 'svartepetter', seed: 9, opts: { colourPairs: true } });
  for (let i = 0; i < 3; i++) for (let k = 0; k < s.pairs[i].length; k += 2) {
    const [a, b] = [s.pairs[i][k], s.pairs[i][k + 1]];
    assert.equal(a[0], b[0]);
    assert.equal('HD'.includes(a[1]), 'HD'.includes(b[1]));
  }
});

test('svartepetter: J♣ removed, no pairs left in hands after the deal', () => {
  const s = G.setup({ players: 4, variant: 'svartepetter', seed: 5 });
  assert.ok(!s.hands.flat().includes('JC') && !s.pairs.flat().includes('JC'));
  for (const h of s.hands) assert.equal(new Set(h.map((c) => c[0])).size, h.length);
  assert.ok(s.hands.flat().includes('JS'));
});

test('svartepetter: draw by index from the next hand, pair discarded', () => {
  const s = G.setup({ players: 3, variant: 'svartepetter', seed: 5 });
  s.turn = 0;
  s.target = 1;
  s.hands = [['5H', '9C'], ['5S', 'KD'], ['JS', '2C', '2H'].slice(0, 1)];
  const acts = G.actions(s, 0);
  assert.equal(acts.length, 2);
  assert.ok(acts.every((a) => a.zone === 'hand1' && a.target === 1 && typeof a.value === 'number'));
  // seat 0 view: target hand face down but countable
  const v = G.view(s, 0);
  assert.deepEqual(v.zones.find((z) => z.id === 'hand1').cards, [null, null]);
  const r = G.apply(s, 0, { type: 'draw', target: 1, value: 0 });
  assert.deepEqual(r.state.hands[0], ['9C']);
  assert.deepEqual(r.state.pairs[0].slice(-2), ['5H', '5S']);
  assert.ok(r.events.some((e) => e.type === 'meld'));
  assert.equal(r.state.turn, 1);
  assert.equal(r.state.target, 2);
});

test('svartepetter: whoever keeps J♠ loses', () => {
  const s = G.setup({ players: 3, variant: 'svartepetter', seed: 5, opts: { rounds: 1 } });
  s.turn = 0;
  s.target = 1;
  s.hands = [['4C'], ['4D', 'JS'], []];
  s.safe = [false, false, true];
  const idx = s.hands[1].indexOf('4D');
  const r = G.apply(s, 0, { type: 'draw', target: 1, value: idx });
  const st = G.status(r.state);
  assert.ok(st.over);
  assert.deepEqual(r.state.losses, [0, 1, 0]);
  assert.deepEqual(st.winners.sort(), [0, 2]);
  assert.ok(r.events.some((e) => e.key === 'g.loser' && e.params.player === 1));
});

test('svartepetter: taking J♠ shows surprise but leaks no card in the log', () => {
  const s = G.setup({ players: 3, variant: 'svartepetter', seed: 5 });
  s.turn = 0;
  s.target = 1;
  s.hands = [['4C', '7H'], ['JS', '9D'], ['KS']];
  const r = G.apply(s, 0, { type: 'draw', target: 1, value: 0 });
  assert.ok(r.events.some((e) => e.type === 'mood' && e.seat === 0 && e.mood === 'surprised'));
  assert.ok(!JSON.stringify(r.events).includes('JS'));
});
