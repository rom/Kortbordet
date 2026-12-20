import test from 'node:test';
import assert from 'node:assert/strict';
import R from './rummy.js';
import { playGame } from './lib/rummytest.js';
import { meldKind, bestArrangement, runOrder } from './lib/rummy.js';

const allCards = (s) => [...s.stock, ...s.discard, ...s.hands.flat(), ...s.melds.flatMap((m) => m.cards)];
const hidden = (s, v) => {
  if (s.phase === 'roundOver' || s.phase === 'over') return [...s.stock];
  const out = [...s.stock];
  s.hands.forEach((h, i) => { if (i !== v) out.push(...h); });
  return out;
};

for (const variant of ['basic', 'knock']) {
  for (let players = 2; players <= 6; players++) {
    test(`rummy ${variant} ${players}p full AI games`, () => {
      for (const seed of [1, 7, 42]) {
        const r = playGame(R, {
          players, variant, seed, skills: [seed % 6, 5, 2, 4, 0, 3], hooks: {
            allCards, hidden,
            onStep(s, ev) { for (const e of ev) if (e.type === 'draw' && e.from === 'stock') assert.equal(e.card, undefined); },
          },
        });
        assert.ok(r.status.over);
        assert.ok(r.status.scores.some((x) => x >= 100));
        assert.equal(r.status.ranking.length, players);
        assert.ok(r.status.winners.includes(r.status.ranking[0]));
      }
    });
  }
}

test('rummy meld validity with ace modes', () => {
  assert.equal(meldKind(['AH', '2H', '3H'], 'low'), 'run');
  assert.equal(meldKind(['AH', '2H', '3H'], 'high'), null);
  assert.equal(meldKind(['QH', 'KH', 'AH'], 'high'), 'run');
  assert.equal(meldKind(['QH', 'KH', 'AH'], 'low'), null);
  assert.equal(meldKind(['QH', 'KH', 'AH'], 'both'), 'run');
  assert.equal(meldKind(['KH', 'AH', '2H'], 'both'), null);
  assert.equal(meldKind(['7H', '7S', '7D', '7C'], 'both'), 'set');
  assert.equal(meldKind(['7H', '7S'], 'both'), null);
  assert.equal(meldKind(['7H', '8S', '9H'], 'both'), null);
  assert.deepEqual(runOrder(['KD', 'AD', 'QD', 'JD'], 'both'), ['JD', 'QD', 'KD', 'AD']);
});

test('rummy apply: draw, meld via pick, layoff, discard restrictions', () => {
  let s = R.setup({ players: 2, variant: 'basic', seed: 3 });
  s.hands[s.cur] = ['5H', '6H', '7H', '9C', '9D', '9S', 'KS', '2D', '3C', 'JD'];
  s.discard = ['8H'];
  const me = s.cur;
  s = R.apply(s, me, { type: 'draw', zone: 'discard' }).state;
  assert.ok(!R.actions(s, me).some((a) => a.type === 'discard' && a.card === '8H'), 'cannot discard the taken card');
  assert.ok(R.check(s, me, { type: 'meld', cards: ['5H', '6H', '7H', '8H'] }));
  assert.ok(!R.check(s, me, { type: 'meld', cards: ['5H', '6H', '9C'] }));
  assert.throws(() => R.apply(s, me, { type: 'meld', cards: ['5H', '6H', '9C'] }));
  s = R.apply(s, me, { type: 'meld', cards: ['5H', '6H', '7H'] }).state;
  const lay = R.actions(s, me).find((a) => a.type === 'layoff' && a.card === '8H');
  assert.ok(lay);
  s = R.apply(s, me, lay).state;
  assert.deepEqual(s.melds[0].cards, ['5H', '6H', '7H', '8H']);
  s = R.apply(s, me, { type: 'discard', card: 'KS' }).state;
  assert.equal(s.cur, 1 - me);
  assert.equal(s.phase, 'draw');
});

test('rummy going out scores penalties and rummy doubles', () => {
  let s = R.setup({ players: 2, variant: 'basic', seed: 5 });
  const me = s.cur, op = 1 - me;
  s.hands[me] = ['5H', '6H', '7H'];
  s.hands[op] = ['KS', 'AD', '4C'];
  s.stock.push('9D');
  s = R.apply(s, me, { type: 'draw', zone: 'stock' }).state;
  s = R.apply(s, me, { type: 'meld', cards: ['5H', '6H', '7H'] }).state;
  const res = R.apply(s, me, { type: 'discard', card: '9D' });
  assert.ok(res.state.phase === 'roundOver');
  // went out in one turn: rummy, double (10+1+4)*2
  assert.equal(res.state.scores[op], 30);
  assert.equal(res.state.scores[me], 0);
});

test('rummy knock scoring', () => {
  let s = R.setup({ players: 2, variant: 'knock', seed: 9 });
  const me = s.cur, op = 1 - me;
  s.hands[me] = ['5H', '6H', '7H', '9C', '9D', '9S', 'KS', 'KH', 'KD', '2C'];
  s.hands[op] = ['AS', '2S', '3S', 'QD', 'QC', 'JD', 'TD', '4C', '8C', '8D'];
  s.stock.push('3D');
  s = R.apply(s, me, { type: 'draw', zone: 'stock' }).state;
  const r = R.apply(s, me, { type: 'knock', card: '3D' }).state;
  // me deadwood 2, opp: A23 run, QD JD TD run? (TD JD QD) → deadwood QC 10 + 4 + 8 + 8 = 30
  assert.equal(r.scores[me], 0);
  assert.equal(r.scores[op], 30);
  assert.equal(bestArrangement(r.hands[op], { aceMode: 'both' }).dw, 30);
});
