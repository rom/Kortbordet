// Test support for the trick-family engines (used by *.test.mjs only).
// Plays complete all-AI games and checks the engine contract on every step.

import assert from 'node:assert/strict';
import { clone } from '../../core/cards.js';

const KEYS = ['type', 'card', 'zone', 'value', 'cards'];
export function sameAction(a, b) {
  return KEYS.every((k) => JSON.stringify(a[k] ?? null) === JSON.stringify(b[k] ?? null));
}

export function isLegal(game, st, seat, act) {
  const legal = game.actions(st, seat);
  if (legal.some((a) => !a.pick && sameAction(a, act))) return true;
  return legal.some((a) => a.pick && a.type === act.type && Array.isArray(act.cards) &&
    act.cards.length >= a.pick.min && act.cards.length <= a.pick.max && (!game.check || game.check(st, seat, act)));
}

function visibleCards(view) {
  const out = [];
  for (const z of view.zones) {
    if (z.kind === 'hand') out.push(...z.cards.filter(Boolean));
    else if (z.kind === 'pile') { if (z.top) out.push(z.top); }
    else if (z.kind === 'trick') out.push(...z.played.map((p) => p.card).filter(Boolean));
    else if (z.kind === 'groups') for (const g of z.groups) out.push(...g.cards.filter(Boolean));
  }
  return out;
}

/**
 * opts: { players, variant, opts, seed, skills: [..per seat], maxSteps,
 *         cards(state) -> all physical cards, deck(state) -> expected list,
 *         hidden(state) -> [[cards hidden in seat i's hand]], exposed(state) -> cards public }
 */
export function playAll(game, o) {
  let st = game.setup({ players: o.players, variant: o.variant, opts: o.opts || {}, seed: o.seed, dealer: o.seed % o.players });
  const n = o.players;
  assert.equal(st.players, n);
  let steps = 0, rounds = 0;
  const viewCheck = (s) => {
    for (let v = -1; v < n; v++) {
      const view = game.view(s, v);
      assert.equal(view.seats.length, n);
      JSON.stringify(view);
      for (const z of view.zones) if (z.kind === 'hand' && z.seat !== v) assert.ok(z.cards.every((c) => c === null), 'hand leak ' + z.id);
      const hidden = o.hidden(s);
      const exposed = new Set(o.exposed ? o.exposed(s) : []);
      for (const c of visibleCards(view)) {
        for (let j = 0; j < n; j++) {
          if (j === v) continue;
          if (hidden[j].includes(c) && !exposed.has(c)) assert.fail(`view(${v}) shows ${c} hidden in seat ${j}`);
        }
      }
    }
  };
  const conserve = (s) => {
    const have = o.cards(s).slice().sort();
    const want = o.deck(s).slice().sort();
    assert.deepEqual(have, want, 'card conservation');
  };
  conserve(st);
  viewCheck(st);
  for (;;) {
    const status = game.status(st);
    assert.equal(status.ranking.length, n);
    assert.deepEqual(status.ranking.slice().sort(), [...Array(n).keys()]);
    if (status.over) break;
    if (status.roundOver) {
      assert.equal(game.turn(st), null);
      st = game.nextRound(st);
      rounds++;
      conserve(st);
      continue;
    }
    assert.ok(++steps < o.maxSteps, 'step cap reached');
    const t = game.turn(st);
    assert.ok(t !== null && t !== undefined, 'turn null but not over');
    const seats = Array.isArray(t) ? t : [t];
    assert.ok(seats.length > 0);
    for (let s = 0; s < n; s++) {
      const a = game.actions(st, s);
      if (seats.includes(s)) assert.ok(a.length > 0, 'no actions for turn seat ' + s);
      else assert.equal(a.length, 0, 'actions for non-turn seat ' + s);
    }
    const seat = seats[steps % seats.length];
    const skill = o.skills[seat];
    const act = game.ai(clone(st), seat, skill);
    assert.ok(isLegal(game, st, seat, act), `illegal AI action ${JSON.stringify(act)} by ${seat}`);
    const before = JSON.stringify(st);
    const res = game.apply(st, seat, act);
    assert.equal(JSON.stringify(st), before, 'apply mutated input');
    assert.ok(Array.isArray(res.events));
    st = res.state;
    conserve(st);
    if (steps % (o.viewEvery || 3) === 0) viewCheck(st);
  }
  viewCheck(st);
  return { state: st, steps, rounds, status: game.status(st) };
}

/** Apply a list of [seat, action] and return the state. */
export function applyAll(game, st, list) {
  for (const [seat, act] of list) st = game.apply(st, seat, act).state;
  return st;
}

/**
 * i18n completeness: every g.* key in the source exists in en and sv, both
 * languages have the same keys, and all variants/options/values are named.
 */
export function checkText(game, src) {
  const en = game.text.en, sv = game.text.sv;
  assert.deepEqual(Object.keys(sv).sort(), Object.keys(en).sort(), 'en/sv key sets differ');
  for (const lang of [en, sv]) {
    assert.ok(lang.name && lang.short && Array.isArray(lang.rules) && lang.rules.some((l) => l.startsWith('## ')));
    for (const v of game.variants) assert.ok(lang.variants[v.id]?.name && lang.variants[v.id]?.desc, 'variant text ' + v.id);
    for (const o of game.options) {
      assert.ok(lang.options[o.id]?.name, 'option text ' + o.id);
      for (const val of o.values || [true, false]) assert.ok(lang.options[o.id].values?.[String(val)], `option value ${o.id}=${val}`);
    }
  }
  for (const m of src.matchAll(/'g\.([A-Za-z0-9_]+)'/g)) {
    const k = m[1];
    for (const lang of [en, sv]) {
      if (k.endsWith('_')) assert.ok(Object.keys(lang).some((x) => x.startsWith(k)), 'missing text prefix ' + k);
      else assert.ok(typeof lang[k] === 'string', 'missing text ' + k);
    }
  }
}
