import test from 'node:test';
import assert from 'node:assert/strict';
import K from './kasino.js';
import { playGame } from './lib/rummytest.js';

const allCards = (s) => [...s.deck, ...s.hands.flat(), ...s.table.flatMap((t) => t.cards), ...s.won.flat()];
const hidden = (s, v) => {
  const out = [...s.deck];
  s.hands.forEach((h, i) => { if (i !== v) out.push(...h); });
  if (!(s.phase === 'roundOver' || s.phase === 'over')) {
    // captured piles are face down, only counts are public (except tops at round end)
  }
  return out;
};

for (const variant of ['swedish', 'classic']) {
  for (let players = 2; players <= 4; players++) {
    test(`kasino ${variant} ${players}p full AI games`, () => {
      for (const seed of [1, 4, 17]) {
        const r = playGame(K, { players, variant, seed, skills: [seed % 6, 5, 2, 3], hooks: { allCards, hidden } });
        assert.ok(r.status.over);
        assert.ok(Math.max(...r.status.scores) >= 21);
        if (players === 4) {
          assert.equal(r.status.scores[0], r.status.scores[2]);
          assert.equal(r.status.scores[1], r.status.scores[3]);
        }
      }
    });
  }
}

function fixed(variant, hand, table, other = ['3C', '4C', '5C', '6C']) {
  const s = K.setup({ players: 2, variant, seed: 3, dealer: 1 });
  s.hands[0] = hand;
  s.hands[1] = other;
  s.table = table.map((c) => ({ cards: [c], build: null, owner: null }));
  s.cur = 0;
  return s;
}
const caps = (s, card) => K.actions(s, 0).filter((a) => a.type === 'capture' && a.card === card).map((a) => [...a.cards].sort().join(' '));

test('swedish capture by sums, multiple groups at once', () => {
  const s = fixed('swedish', ['9H', 'KD'], ['5S', '4D', '6C', '3H', '9C', '7S']);
  const c9 = caps(s, '9H');
  // 9 can take 9C, 5S+4D, 6C+3H together (maximal)
  assert.ok(c9.includes(['9C', '5S', '4D', '6C', '3H'].sort().join(' ')));
  // king (13) takes 6C+7S or 9C+4D or …, every option is a disjoint sum of 13s
  for (const opt of caps(s, 'KD')) {
    const cards = opt.split(' ');
    const total = cards.reduce((a, c) => a + ({ T: 10, J: 11, Q: 12, K: 13 }[c[0]] || Number(c[0])), 0);
    assert.equal(total % 13, 0);
  }
});

test('swedish special values: ace 14/1, 2♠ 15, 10♦ 16', () => {
  let s = fixed('swedish', ['AH'], ['9C', '5D', 'AS']);
  // ace 14 = 9+5 ; ace 1 = A♠ ; or 14 with A♠ counted 14 alone
  const opts = caps(s, 'AH');
  assert.ok(opts.some((o) => o === ['9C', '5D'].sort().join(' ') || o.includes('9C')));
  assert.ok(opts.some((o) => o.includes('AS')));
  s = fixed('swedish', ['2S'], ['8C', '7D', '2H']);
  assert.ok(caps(s, '2S').some((o) => o === ['7D', '8C'].sort().join(' ')), '2♠ takes 15');
  assert.ok(caps(s, '2S').some((o) => o === '2H'), '2♠ also takes a 2');
  s = fixed('swedish', ['TD'], ['9C', '7D', 'TH']);
  assert.ok(caps(s, 'TD').some((o) => o === ['7D', '9C'].sort().join(' ')), '10♦ takes 16');
  // knekt 11 on the table: 5 + 6 = J? J in hand takes 5+6
  s = fixed('swedish', ['JH'], ['5C', '6D']);
  assert.deepEqual(caps(s, 'JH'), [['5C', '6D'].sort().join(' ')]);
});

test('classic: picture cards only pair one card; ace is 1', () => {
  let s = fixed('classic', ['QH', 'AH'], ['QS', 'QC', '5D', '6D']);
  assert.deepEqual(caps(s, 'QH').sort(), ['QC', 'QS']);
  assert.deepEqual(caps(s, 'AH'), []);
  s = fixed('classic', ['JH'], ['5C', '6D']);
  assert.deepEqual(caps(s, 'JH'), []);
});

test('builds: must hold the value, then capture; may not trail while owning a build', () => {
  let s = fixed('swedish', ['3H', '8C', 'KD'], ['5S', 'QD']);
  const b = K.actions(s, 0).find((a) => a.type === 'build' && a.card === '3H' && a.value === 8);
  assert.ok(b);
  assert.ok(!K.actions(s, 0).some((a) => a.type === 'build' && a.value === 9), 'no card for 9');
  s = K.apply(s, 0, b).state;
  assert.equal(s.table.find((t) => t.build === 8).owner, 0);
  s.cur = 0; // pretend the opponent passed
  const acts = K.actions(s, 0);
  assert.ok(!acts.some((a) => a.type === 'trail'));
  assert.ok(!acts.some((a) => a.card === '8C' && a.type !== 'capture'));
  const cap = acts.find((a) => a.type === 'capture' && a.card === '8C');
  assert.deepEqual([...cap.cards].sort(), ['3H', '5S']);
});

test('sweeps count, except on the last play', () => {
  let s = fixed('swedish', ['9H', '2C'], ['5S', '4D']);
  let r = K.apply(s, 0, { type: 'capture', card: '9H', cards: ['5S', '4D'] });
  assert.equal(r.state.sweeps[0], 1);
  assert.ok(r.events.some((e) => e.type === 'msg' && e.key === 'g.logSweep'));
  s = fixed('swedish', ['9H'], ['5S', '4D'], []);
  s.deck = [];
  s.won[1] = [];
  r = K.apply(s, 0, { type: 'capture', card: '9H', cards: ['5S', '4D'] });
  assert.equal(r.state.phase === 'roundOver' || r.state.phase === 'over', true);
  assert.equal(r.state.result.rows.sweeps[0], 0);
});

test('swedish round scoring', () => {
  const s = fixed('swedish', ['9H'], ['5S', '4D'], []);
  s.deck = [];
  s.won[0] = ['AS', 'AH', 'TD', '2S', '3S', '4S', '5H', '6H'];
  s.won[1] = ['AD', '7S', 'KH', 'KC', 'QC', 'JC', 'JD', 'TC', '9D', '8D'];
  s.sweeps = [2, 0];
  const st = K.apply(s, 0, { type: 'capture', card: '9H', cards: ['5S', '4D'] }).state;
  // seat0 cards: 8 + 3 = 11, spades AS 2S 3S 4S 5S = 5 ; seat1: 10 cards, 1 spade
  // seat0: most cards 1 + spades 2 + aces 2 + 10♦ 2 + 2♠ 1 + sweeps 2 = 10 ; seat1: ace 1
  assert.deepEqual(st.result.pts, [10, 1]);
});

test('classic round scoring', () => {
  const s = fixed('classic', ['9H'], ['5S', '4D'], []);
  s.deck = [];
  s.won[0] = ['AS', 'TD', '2S'];
  s.won[1] = ['AD', '7S', 'KH', 'KC', 'QC', 'JC', 'JD', 'TC', '9D', '8D', '8S', '9S', '6S'];
  s.sweeps = [1, 0];
  const st = K.apply(s, 0, { type: 'capture', card: '9H', cards: ['5S', '4D'] }).state;
  // seat0: 6 cards, spades AS 2S 5S = 3 ; seat1: 13 cards, spades 7S 8S 9S 6S = 4
  // seat0: ace 1 + big 2 + little 1 + sweep 1 = 5 ; seat1: cards 3 + spades 1 + ace 1 = 5
  assert.deepEqual(st.result.pts, [5, 5]);
});
