// node --test web/js/art/characters/quotes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROSTER, BY_ID, BOSSES, BOSS_LEVEL } from './roster.js';
import { quote, quotes, SITUATIONS } from './quotes.js';

const SCENES = ['club', 'garden', 'cafe', 'gameroom', 'livingroom', 'beach', 'woods', 'jungle', 'lounge'];

test('every roster entry has quotes for every situation in en and sv', () => {
  for (const c of ROSTER) {
    for (const s of SITUATIONS) {
      for (const lang of ['en', 'sv']) {
        const pool = quotes(c.id, s, lang);
        assert.ok(pool.length >= 2, `${c.id} ${s} ${lang}: only ${pool.length} lines`);
        for (const q of pool) {
          assert.equal(typeof q, 'string');
          assert.ok(q.trim().length > 0, `${c.id} ${s} ${lang}: empty line`);
          assert.ok(!q.includes(' | '), `${c.id} ${s} ${lang}: unsplit line "${q}"`);
        }
      }
      // English and Swedish pools are parallel
      assert.equal(quotes(c.id, s, 'en').length, quotes(c.id, s, 'sv').length, `${c.id} ${s}: en/sv count differs`);
    }
  }
});

test('quote() is deterministic with an rng and picks from the pool', () => {
  const rng = () => 0.5;
  for (const c of ROSTER) {
    const q = quote(c.id, 'greet', 'sv', rng);
    assert.ok(quotes(c.id, 'greet', 'sv').includes(q));
    assert.equal(q, quote(c.id, 'greet', 'sv', rng));
  }
  assert.equal(typeof quote('nobody', 'win', 'en'), 'string');
});

test('roster shape: ids, titles, scenes, tiers, bosses', () => {
  const ids = new Set();
  for (const c of ROSTER) {
    assert.ok(!ids.has(c.id), 'duplicate id ' + c.id); ids.add(c.id);
    assert.ok(c.name && c.title?.en && c.title?.sv, c.id + ' needs name and title en/sv');
    assert.ok(SCENES.includes(c.scene), c.id + ' scene ' + c.scene);
    assert.ok(c.tier >= 1 && c.tier <= 4, c.id + ' tier');
    assert.equal(BY_ID[c.id], c);
  }
  const regular = ROSTER.filter((c) => !c.boss);
  assert.ok(regular.length >= 28, 'about 30 opponents');
  for (const s of SCENES) assert.ok(regular.filter((c) => c.scene === s).length >= 3, 'at least 3 in ' + s);
  for (let t = 1; t <= 4; t++) assert.ok(regular.filter((c) => c.tier === t).length >= 5, 'tier ' + t);
  assert.deepEqual(BOSSES.map((b) => b.boss), [1, 2, 3, 4]);
  assert.deepEqual(BOSS_LEVEL, { 1: 10, 2: 20, 3: 30, 4: 40 });
});
