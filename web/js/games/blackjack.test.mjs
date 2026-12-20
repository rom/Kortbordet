import test from 'node:test';
import assert from 'node:assert/strict';
import G, { handValue, strategy } from './blackjack.js';
import { newDeck } from '../core/cards.js';
import { playMatch, assertSameCards, assertTexts } from './lib/shedtesting.js';

const conserveFor = (decks) => {
  const all = newDeck({ decks });
  return (s) => assertSameCards([...s.shoe, ...s.used, ...s.dealer, ...s.hands.flat().flatMap((h) => h.cards)], all);
};
const noHoleLeak = (s) => {
  for (let v = -1; v < s.players; v++) {
    const d = G.view(s, v).zones.find((z) => z.id === 'dealer').groups[0].cards;
    if (s.holeHidden) assert.equal(d[1], null, 'hole card leaked');
    const sh = G.view(s, v).zones.find((z) => z.id === 'shoe');
    assert.equal(sh.top, null);
  }
};

test('blackjack: texts complete', () => assertTexts(G));

for (const v of G.variants) {
  for (let p = G.players.min; p <= G.players.max; p++) {
    test(`blackjack ${v.id} ${p}p full AI matches`, () => {
      const keys = new Set();
      for (const seed of [1, 7, 42]) {
        playMatch(G, { players: p, variant: v.id, seed, conserve: conserveFor(v.opts.decks), check: noHoleLeak, keys });
      }
      for (const k of keys) assert.ok(G.text.en[k] !== undefined && G.text.sv[k] !== undefined, 'text key ' + k);
    });
  }
}

test('blackjack: long matches with options, card counter at skill 5', () => {
  playMatch(G, { players: 6, variant: 'vegas', seed: 11, opts: { hands: 30, soft17: 'hit', bjPays: '6:5', surrender: true }, conserve: conserveFor(6), check: noHoleLeak });
  playMatch(G, { players: 2, variant: 'simple', seed: 12, opts: { hands: 30, startChips: 500 }, skills: [5, 0], conserve: conserveFor(1), check: noHoleLeak });
  playMatch(G, { players: 1, variant: 'atlantic', seed: 13, opts: { hands: 30 }, skills: [5], conserve: conserveFor(8) });
});

test('blackjack: hand values', () => {
  assert.deepEqual(handValue(['AS', 'KD']), { t: 21, soft: true });
  assert.deepEqual(handValue(['AS', '6D']), { t: 17, soft: true });
  assert.deepEqual(handValue(['AS', '6D', 'TC']), { t: 17, soft: false });
  assert.deepEqual(handValue(['AS', 'AD', '9C']), { t: 21, soft: true });
});

/** A state ready to deal with a stacked shoe (cards are popped from the end). */
function stacked(variant, players, cards, opts = {}) {
  let s = G.setup({ players, variant, seed: 1, opts });
  const all = newDeck({ decks: s.o.decks });
  // put the wanted cards at the end of the shoe in draw order
  const rest = [...all];
  for (const c of cards) rest.splice(rest.indexOf(c), 1);
  s.shoe = [...rest, ...[...cards].reverse()];
  for (let i = 0; i < players; i++) {
    s = G.apply(s, i, { type: 'bet', value: 100 }).state;
    s = G.apply(s, i, { type: 'ready' }).state;
  }
  return s;
}

test('blackjack: natural pays 3:2', () => {
  // seat0: A, K ; dealer: 9, 7
  const s = stacked('vegas', 1, ['AS', '9H', 'KD', '7C']);
  assert.ok(G.status(s).roundOver, 'natural ends the hand at once');
  assert.equal(s.chips[0], 1000 + 150);
  assert.equal(s.hands[0][0].result, 'g.resBJ');
  const t = stacked('vegas', 1, ['AS', '9H', 'KD', '7C'], { bjPays: '6:5' });
  assert.equal(t.chips[0], 1000 + 120);
});

test('blackjack: dealer stands on soft 17, hits with the option', () => {
  // seat0: T, 8 (18) ; dealer: A, 6 (soft 17) ; next card 4
  let s = stacked('vegas', 1, ['TS', 'AH', '8D', '6C', '4S']);
  assert.equal(s.phase, 'ins');
  s = G.apply(s, 0, { type: 'noinsure' }).state;
  s = G.apply(s, 0, { type: 'stand' }).state;
  assert.deepEqual(s.dealer, ['AH', '6C']);
  assert.equal(s.chips[0], 1100);
  let h = stacked('vegas', 1, ['TS', 'AH', '8D', '6C', '4S'], { soft17: 'hit' });
  h = G.apply(h, 0, { type: 'noinsure' }).state;
  const r = G.apply(h, 0, { type: 'stand' });
  assert.deepEqual(r.state.dealer, ['AH', '6C', '4S']);
  assert.equal(r.state.chips[0], 900, 'dealer 21 beats 18');
  assert.ok(r.events.filter((e) => e.type === 'flip' && e.zone === 'dealer').length >= 2);
});

test('blackjack: splits, resplit up to 3, split aces get one card', () => {
  // seat0: 8, 8 ; dealer: 6, T ; then 8, 3, 8, 2...
  let s = stacked('vegas', 1, ['8S', '6H', '8D', 'TC', '8C', '3S', '8H', '2D', '9C', '9D']);
  assert.ok(G.actions(s, 0).some((a) => a.type === 'split'));
  s = G.apply(s, 0, { type: 'split' }).state; // hands: [8,8C] [8,3S]
  assert.equal(s.hands[0].length, 2);
  assert.equal(s.chips[0], 800);
  s = G.apply(s, 0, { type: 'split' }).state; // [8,8H] [8,2D] [8,3S]
  s = G.apply(s, 0, { type: 'split' }).state; // 4 hands
  assert.equal(s.hands[0].length, 4);
  assert.ok(!G.actions(s, 0).some((a) => a.type === 'split'), 'max three splits');
  let a = stacked('vegas', 1, ['AS', '6H', 'AD', 'TC', '5C', '7S']);
  a = G.apply(a, 0, { type: 'split' }).state;
  assert.ok(a.hands[0].every((h) => h.cards.length === 2 && h.splitAces));
  assert.ok(G.status(a).roundOver);
  const simple = stacked('simple', 1, ['8S', '6H', '8D', 'TC']);
  assert.ok(!G.actions(simple, 0).some((x) => x.type === 'split'), 'no splits in simple');
});

test('blackjack: european has no hole card and doubles only on 9-11', () => {
  let s = stacked('european', 1, ['5S', '6H', '3D', '9C', 'TD']);
  assert.equal(s.dealer.length, 1);
  assert.ok(!G.actions(s, 0).some((a) => a.type === 'double'), '8 cannot double');
  s = stacked('european', 1, ['5S', '6H', '4D', '9C', 'TD']);
  assert.ok(G.actions(s, 0).some((a) => a.type === 'double'));
  const r = G.apply(s, 0, { type: 'double' });
  assert.equal(r.state.hands[0][0].cards.length, 3);
  assert.ok(r.state.dealer.length >= 2);
});

test('blackjack: surrender and insurance', () => {
  let s = stacked('atlantic', 1, ['TS', '9H', '6D', '8C']);
  s = G.apply(s, 0, { type: 'surrender' }).state;
  assert.equal(s.chips[0], 950);
  // insurance pays when the dealer has blackjack
  s = stacked('vegas', 1, ['TS', 'AH', '9D', 'KC']);
  assert.equal(s.phase, 'ins');
  s = G.apply(s, 0, { type: 'insure' }).state;
  assert.ok(G.status(s).roundOver);
  assert.equal(s.chips[0], 1000 - 100 - 50 + 150);
});

test('blackjack: basic strategy', () => {
  const o = { das: true };
  const all = ['hit', 'stand', 'double', 'split', 'surrender'];
  const h = (cards) => ({ cards });
  assert.equal(strategy(h(['8S', '8D']), 'TC', all, o), 'split');
  assert.equal(strategy(h(['TS', 'TD']), '6C', all, o), 'stand');
  assert.equal(strategy(h(['6S', '5D']), 'TC', all, o), 'double');
  assert.equal(strategy(h(['TS', '6D']), '9C', all, o), 'surrender');
  assert.equal(strategy(h(['TS', '6D']), '9C', ['hit', 'stand'], o), 'hit');
  assert.equal(strategy(h(['TS', '3D']), '4C', all, o), 'stand');
  assert.equal(strategy(h(['AS', '7D']), '9C', all, o), 'hit');
  assert.equal(strategy(h(['AS', '7D']), '7C', all, o), 'stand');
  assert.equal(strategy(h(['TS', '6D']), 'TC', ['hit', 'stand'], o, 5, 1), 'stand', 'count deviation');
});

test('blackjack: hole card hidden in every view until revealed', () => {
  const s = stacked('vegas', 2, ['TS', '9S', '5H', '7D', '8D', 'KC']);
  assert.equal(s.holeHidden, true);
  for (let v = -1; v < 2; v++) assert.deepEqual(G.view(s, v).zones.find((z) => z.id === 'dealer').groups[0].cards, ['5H', null]);
});
