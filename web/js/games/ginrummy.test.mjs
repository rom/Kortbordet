import test from 'node:test';
import assert from 'node:assert/strict';
import G from './ginrummy.js';
import { playGame } from './lib/rummytest.js';
import { bestArrangement, layoffSubsets } from './lib/rummy.js';

const allCards = (s) => [...s.stock, ...s.discard, ...s.hands.flat(), ...(s.knock ? s.knock.lays : [])];
const hidden = (s, v) => {
  const out = [...s.stock];
  if (s.phase === 'roundOver' || s.phase === 'over') return out;
  for (let i = 0; i < 2; i++) {
    if (i === v) continue;
    if (s.knock && (s.phase === 'layoff') && s.knock.seat === i) continue; // knocker's hand is spread
    out.push(...s.hands[i]);
  }
  return out;
};

for (const variant of ['standard', 'oklahoma', 'straight']) {
  test(`gin ${variant} full AI games`, () => {
    for (const seed of [1, 2, 3, 11]) {
      const r = playGame(G, {
        players: 2, variant, seed, skills: [[0, 5], [3, 3], [5, 2], [1, 4]][seed % 4], stepCap: 40000,
        hooks: { allCards, hidden },
      });
      assert.ok(r.status.over);
      assert.equal(r.status.winners.length, 1);
      assert.ok(r.state.scores[r.status.winners[0]] >= 100);
    }
  });
}

test('deadwood minimisation: overlapping sets and runs', () => {
  // 7♠ in a set of sevens or in the run 5-6-7-8♠: the run plus the other sevens is worse
  const a = bestArrangement(['5S', '6S', '7S', '8S', '7H', '7D', 'KC', 'QC', '2D', '3H'], { aceMode: 'low' });
  // explicit: best is 5-6 run? no: run 5S-8S (dw 7H 7D KC QC 2D 3H = 39) vs set 777 (dw 5S 6S 8S KC QC 2D 3H = 44)
  assert.equal(a.dw, 39);
  // classic trick: 4♥5♥6♥ + 6♣6♦ → use 6♥ in the set? 4♥5♥6♥ run & 6♣6♦ dead = 12; set 6♥6♣6♦ & 4♥5♥ dead = 9
  const b = bestArrangement(['4H', '5H', '6H', '6C', '6D'], { aceMode: 'low' });
  assert.equal(b.dw, 9);
  // a 4-card set shared with two runs: 3♠4♠5♠ 5♥ 5♦ 5♣ 6♣ 7♣ → 345♠ + 5♥5♦... best: 3-4-5♠, 5-6-7♣, 5♥5♦ dead = 10 vs 555(5♥5♦5♣)... compute
  const c = bestArrangement(['3S', '4S', '5S', '5H', '5D', '5C', '6C', '7C'], { aceMode: 'low' });
  // options: 345S + 567C + dead 5H 5D =10 ; 5S5H5D(5C) set + 3S4S + 6C7C dead=20 ; 5S5H5D + 345? no
  // 345S, 5H5D5C, dead 6C 7C = 13 → minimum 10
  // but best: 5♠5♥5♦ set + 5-6-7♣ run, dead 3♠ 4♠ = 7
  assert.equal(c.dw, 7);
  // ace is low only in gin: Q-K-A is not a run
  assert.equal(bestArrangement(['QH', 'KH', 'AH'], { aceMode: 'low' }).dw, 21);
  assert.equal(bestArrangement(['AH', '2H', '3H'], { aceMode: 'low' }).dw, 0);
  // all-gin with 4-set split: 7777 + 789♠? 7♠ needed in both
  const d = bestArrangement(['7S', '7H', '7D', '7C', '8S', '9S', 'TS', '2C', '3C', '4C'], { aceMode: 'low' });
  assert.equal(d.dw, 0);
});

function fixed(knocker, kh, dh, discardTop = '2C', variant = 'standard') {
  const s = G.setup({ players: 2, variant, seed: 4 });
  s.phase = 'discard';
  s.cur = knocker;
  s.hands[knocker] = kh;
  s.hands[1 - knocker] = dh;
  s.discard = [discardTop];
  s.limit = variant === 'straight' ? 0 : 10;
  s.double = false;
  return s;
}

test('gin scoring: gin bonus, no layoffs', () => {
  const s = fixed(0, ['AS', '2S', '3S', '4H', '4D', '4C', '9H', 'TH', 'JH', 'QH', 'KD'], ['5S', '6S', 'KH', 'QD', 'JD', '2H', '3D', '8C', '8S', 'AH']);
  const acts = G.actions(s, 0);
  const gin = acts.find((a) => a.type === 'knock' && a.card === 'KD');
  assert.equal(gin.key, 'g.ginWith');
  const { state, events } = G.apply(s, 0, gin);
  assert.equal(state.phase, 'roundOver');
  // defender: QD JD (no KD) → no meld; 8C 8S no; deadwood = 5+6+10+10+10+2+3+8+8+1 = 63
  assert.equal(state.scores[0], 63 + 25);
  assert.ok(events.some((e) => e.type === 'mood' && e.seat === 0 && e.mood === 'smug'));
});

test('knock, defender lays off, undercut', () => {
  // knocker: A23♠ 444 789♥, deadwood K♣? discard K♣ → deadwood 0? use 9♣ as deadwood
  const s = fixed(0, ['AS', '2S', '3S', '4H', '4D', '4C', '7H', '8H', '9H', '9C', 'KC'], ['4S', '5S', 'TH', '6H', '2D', '2C', '2H', 'QC', 'QS', 'QD']);
  const k = G.actions(s, 0).find((a) => a.type === 'knock' && a.card === 'KC');
  assert.equal(k.params.n, 9);
  let st = G.apply(s, 0, k).state;
  assert.equal(st.phase, 'layoff');
  assert.equal(G.turn(st), 1);
  // defender lays off 4♠ 5♠ on A-2-3♠ and 6♥ (and T♥) on 7-8-9♥
  const r = G.apply(st, 1, { type: 'auto' });
  st = r.state;
  // defender left: 222, QQQ → 0 deadwood ≤ 9: undercut = 9 + 25
  assert.equal(st.scores[1], 34);
  assert.ok(r.events.some((e) => e.type === 'mood' && e.seat === 0 && e.mood === 'surprised'));
});

test('knock beats defender after manual layoff', () => {
  const s = fixed(1, ['AS', '2S', '3S', '4H', '4D', '4C', '7H', '8H', '9H', '3C', 'KC'], ['4S', 'JH', 'TH', '6D', '2D', 'KD', '5H', 'QC', 'QS', 'JD']);
  let st = G.apply(s, 1, { type: 'knock', card: 'KC' }).state;
  const lays = G.actions(st, 0).filter((a) => a.type === 'layoff');
  assert.ok(lays.some((a) => a.card === '4S'));
  assert.ok(!lays.some((a) => a.card === 'JH'), 'J♥ does not fit 7-8-9♥ directly');
  st = G.apply(st, 0, lays.find((a) => a.card === '4S')).state;
  st = G.apply(st, 0, { type: 'done' }).state;
  // defender deadwood: JH TH 6D 2D KD 5H QC QS JD = 10+10+6+2+10+5+10+10+10 = 73; knocker 3
  assert.equal(st.scores[1], 70);
});

test('straight gin: knocking not allowed', () => {
  const s = fixed(0, ['AS', '2S', '3S', '4H', '4D', '4C', '7H', '8H', '9H', '2C', 'KC'], ['4S', '5S', 'TH', '6H', '2D', '3C', '2H', 'QC', 'QS', 'QD'], '5C', 'straight');
  assert.ok(!G.actions(s, 0).some((a) => a.type === 'knock'));
});

test('layoffSubsets on runs extend both ways', () => {
  const subs = layoffSubsets(['4H', '8H', '9H', '2C'], ['5H', '6H', '7H'], 'low');
  assert.ok(subs.some((x) => x.length === 3));
});

test('upcard offer flow', () => {
  let s = G.setup({ players: 2, seed: 8, dealer: 0 });
  assert.equal(G.turn(s), 1);
  s = G.apply(s, 1, { type: 'pass' }).state;
  assert.equal(G.turn(s), 0);
  s = G.apply(s, 0, { type: 'pass' }).state;
  assert.equal(G.turn(s), 1);
  assert.deepEqual(G.actions(s, 1).map((a) => a.zone), ['stock']);
});
