import test from 'node:test';
import assert from 'node:assert/strict';
import F from './femhundra.js';
import { playGame } from './lib/rummytest.js';

const allCards = (s) => [...s.stock, ...s.discard, ...s.hands.flat(), ...s.melds.flatMap((m) => m.cards)];
const hidden = (s, v) => {
  const out = [...s.stock];
  if (s.phase === 'roundOver' || s.phase === 'over') return out;
  s.hands.forEach((h, i) => { if (i !== v) out.push(...h); });
  return out;
};

const runs = [];
for (const variant of ['classic', 'short']) for (let p = 2; p <= 6; p++) runs.push([variant, p]);
runs.push(['partnership', 4]);

for (const [variant, players] of runs) {
  test(`femhundra ${variant} ${players}p full AI games`, () => {
    for (const seed of [1, 5, 23]) {
      const r = playGame(F, {
        players, variant, seed, skills: [seed % 6, 4, 2, 5, 1, 3], stepCap: 40000,
        hooks: { allCards, hidden },
      });
      assert.ok(r.status.over);
      assert.ok(Math.max(...r.status.scores) >= (variant === 'short' ? 250 : 500));
      if (variant === 'partnership') {
        assert.equal(r.status.scores[0], r.status.scores[2]);
        assert.equal(r.status.scores[1], r.status.scores[3]);
      }
    }
  });
}

function fixed(hand, discard, melds = []) {
  const s = F.setup({ players: 3, seed: 2 });
  const me = s.cur;
  s.hands[me] = hand;
  s.discard = discard;
  s.melds = melds;
  return { s, me };
}

test('deep take must meld the deepest card', () => {
  const { s, me } = fixed(['7H', '8H', 'KS', '2C'], ['5D', '9H', 'QD', '3S', 'JC']);
  const takes = F.actions(s, me).filter((a) => a.type === 'take');
  // 9H (index 1) can be used with 7H 8H → legal; 5D (index 0) can't; QD can't; 3S can't; JC (top) is free
  assert.deepEqual(takes.map((a) => a.value), [1, 4]);
  assert.equal(takes[0].zone, 'discard');
  assert.equal(takes[0].key, 'g.takeFrom');
  assert.throws(() => F.apply(s, me, { type: 'take', value: 0, zone: 'discard' }));
  let st = F.apply(s, me, takes[0]).state;
  assert.equal(st.mustUse, '9H');
  assert.deepEqual(st.discard, ['5D']);
  const acts = F.actions(st, me);
  assert.ok(!acts.some((a) => a.type === 'discard'), 'no discard until the deepest card is used');
  assert.ok(!F.check(st, me, { type: 'meld', cards: ['QD', 'JC', 'KS'] }));
  assert.ok(F.check(st, me, { type: 'meld', cards: ['7H', '8H', '9H'] }));
  assert.throws(() => F.apply(st, me, { type: 'discard', card: 'KS' }));
  st = F.apply(st, me, { type: 'meld', cards: ['7H', '8H', '9H'] }).state;
  assert.equal(st.mustUse, null);
  assert.equal(st.points[me], 15);
  assert.ok(F.actions(st, me).some((a) => a.type === 'discard'));
});

test('deep take may be used as a lay-off on an opponent meld', () => {
  const { s, me } = fixed(['2C'], ['TS', '4D', '6C'], [{ owner: (0), cards: ['JS', 'QS', 'KS'], by: [0, 0, 0] }]);
  const takes = F.actions(s, me).filter((a) => a.type === 'take');
  assert.deepEqual(takes.map((a) => a.value), [0, 2]);
  let st = F.apply(s, me, takes[0]).state;
  const lay = F.actions(st, me).filter((a) => a.type === 'layoff');
  assert.deepEqual(lay.map((a) => a.card), ['TS']);
  st = F.apply(st, me, lay[0]).state;
  assert.equal(st.points[me], 10);
  assert.deepEqual(st.melds[0].cards, ['TS', 'JS', 'QS', 'KS']);
});

test('500 card values: ace 15, low ace 1, pictures 10, pips 5', () => {
  const o = { lowAce: 1, pips: 'five' };
  assert.equal(F._meldPoints(o, ['AH', '2H', '3H']), 1 + 5 + 5);
  assert.equal(F._meldPoints(o, ['QH', 'KH', 'AH']), 10 + 10 + 15);
  assert.equal(F._meldPoints(o, ['AH', 'AS', 'AD']), 45);
  assert.equal(F._meldPoints({ lowAce: 5, pips: 'face' }, ['AH', '2H', '3H']), 5 + 2 + 3);
});

test('going out scores melds minus hands', () => {
  const s = F.setup({ players: 2, seed: 3 });
  const me = s.cur, op = 1 - me;
  s.hands[me] = ['7H', '8H', '9H'];
  s.hands[op] = ['AS', '2D'];
  s.points = [0, 0];
  s.discard = ['3C'];
  s.stock.push('4S');
  let st = F.apply(s, me, { type: 'draw', zone: 'stock' }).state;
  st = F.apply(st, me, { type: 'meld', cards: ['7H', '8H', '9H'] }).state;
  st = F.apply(st, me, { type: 'discard', card: '4S' }).state;
  assert.equal(st.phase, 'roundOver');
  assert.equal(st.scores[me], 15);
  assert.equal(st.scores[op], -20);
});

test('empty stock: take must be used, otherwise end round', () => {
  const { s, me } = fixed(['7H', '8H', 'KS'], ['9H', 'JC']);
  s.stock = [];
  const acts = F.actions(s, me);
  assert.ok(acts.some((a) => a.type === 'end'));
  assert.ok(!acts.some((a) => a.type === 'take' && a.value === 1), 'top card is not free when the stock is empty');
  assert.ok(acts.some((a) => a.type === 'take' && a.value === 0));
});

test('view: discard pile is a spread groups zone', () => {
  const s = F.setup({ players: 3, seed: 9 });
  const v = F.view(s, 0);
  const z = v.zones.find((x) => x.id === 'discard');
  assert.equal(z.kind, 'groups');
  assert.equal(z.at, 'center');
  assert.equal(z.groups[0].fan, 'row');
  assert.deepEqual(z.groups[0].cards, s.discard);
});
