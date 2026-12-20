// Test-only helpers for the shed* engines (imported by *.test.mjs, never by the app).
import assert from 'node:assert/strict';
import { clone } from '../../core/cards.js';
import { findAction } from './shedlib.js';

/** Every hidden-hand zone of another seat must be all nulls while a round is in progress. */
export function assertNoLeaks(engine, state) {
  const st = engine.status(state);
  if (st.roundOver || st.over) return;
  for (let v = -1; v < state.players; v++) {
    const view = engine.view(state, v);
    assert.equal(view.seats.length, state.players);
    for (const z of view.zones) {
      if (z.kind === 'hand' && z.seat !== v) assert.ok(z.cards.every((c) => c === null), `leak of hand${z.seat} to ${v}`);
      if (z.kind === 'pile' && z.id === 'stock') assert.equal(z.top ?? null, null, 'stock top leaked');
    }
  }
}

/**
 * Plays a whole match with AIs. opts: { players, variant, seed, opts, skills, cap, conserve(state), check(state, ev) }
 * Returns { state, steps, events }.
 */
export function playMatch(engine, { players, variant, seed = 1, opts = {}, skills, cap = 20000, conserve, check, leaks = true, keys } = {}) {
  let s = engine.setup({ players, variant, opts, seed, dealer: 0 });
  const sk = skills || Array.from({ length: players }, (_, i) => i % 6);
  let steps = 0;
  const all = [];
  for (;;) {
    assert.ok(steps++ < cap, `step cap reached (${engine.id} ${variant} ${players}p seed ${seed})`);
    const st = engine.status(s);
    if (st.over) break;
    if (st.roundOver) {
      assert.equal(engine.turn(s), null);
      s = engine.nextRound(s);
      if (conserve) conserve(s);
      continue;
    }
    const t = engine.turn(s);
    assert.ok(t !== null && t !== undefined, 'no turn but not over');
    const seat = Array.isArray(t) ? t[0] : t;
    const legal = engine.actions(s, seat);
    assert.ok(legal.length > 0, 'no legal actions for seat to move');
    for (let o = 0; o < players; o++) if (o !== seat && !(Array.isArray(t) && t.includes(o))) assert.equal(engine.actions(s, o).length, 0);
    const a = engine.ai(clone(s), seat, sk[seat]);
    assert.ok(findAction(legal, a), `AI chose illegal ${JSON.stringify(a)}`);
    const before = JSON.stringify(s);
    const r = engine.apply(s, seat, a);
    assert.equal(JSON.stringify(s), before, 'apply mutated input');
    assert.ok(Array.isArray(r.events));
    s = r.state;
    all.push(...r.events);
    if (conserve) conserve(s);
    if (check) check(s, r.events);
    if (leaks) assertNoLeaks(engine, s);
    if (keys) { collectKeys(legal, keys); collectKeys(r.events, keys); collectKeys(engine.view(s, seat), keys); collectKeys(engine.view(s, -1), keys); }
  }
  const st = engine.status(s);
  assert.ok(st.over);
  assert.ok(st.winners.length >= 1);
  assert.equal(st.ranking.length, players);
  assert.equal(st.scores.length, players);
  return { state: s, steps, events: all };
}

/** Assert a multiset of cards equals the expected deck. */
export function assertSameCards(cards, expected, what = '') {
  assert.deepEqual([...cards].sort(), [...expected].sort(), 'card conservation ' + what);
}

/** Check the text tables are complete for both languages. */
export function assertTexts(engine, extraKeys = []) {
  for (const lang of ['en', 'sv']) {
    const t = engine.text[lang];
    assert.ok(t.name && t.short && Array.isArray(t.rules) && t.rules.length > 3, lang + ' basics');
    for (const v of engine.variants) assert.ok(t.variants[v.id]?.name && t.variants[v.id]?.desc, `${lang} variant ${v.id}`);
    for (const o of engine.options) {
      assert.ok(t.options[o.id]?.name, `${lang} option ${o.id}`);
      if (o.type === 'select') for (const val of o.values) assert.ok(t.options[o.id].values?.[val] !== undefined, `${lang} option ${o.id}=${val}`);
    }
    for (const k of extraKeys) assert.ok(t[k] !== undefined, `${lang} missing key ${k}`);
  }
}

/** Collect every g.* key referenced by actions, events and views during a match. */
export function collectKeys(obj, set = new Set()) {
  if (Array.isArray(obj)) obj.forEach((x) => collectKeys(x, set));
  else if (obj && typeof obj === 'object') {
    if (typeof obj.key === 'string' && obj.key.startsWith('g.')) set.add(obj.key.slice(2));
    Object.values(obj).forEach((x) => collectKeys(x, set));
  }
  return set;
}
