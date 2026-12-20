// Test kit shared by the rummy-family and kasino engine tests (Node only).
import { clone } from '../../core/cards.js';

const sameMulti = (a, b) => {
  if (!a && !b) return true;
  if (!a || !b || a.length !== b.length) return false;
  const x = [...a].sort(), y = [...b].sort();
  return x.every((c, i) => c === y[i]);
};

/** Is the concrete action `a` one of `acts` (or accepted by a pick template)? */
export function isLegal(engine, state, seat, a, acts) {
  for (const b of acts) {
    if (b.type !== a.type) continue;
    if (b.pick) {
      if (a.cards && engine.check && engine.check(state, seat, { type: a.type, cards: a.cards })) return true;
      continue;
    }
    if ((b.card ?? null) !== (a.card ?? null)) continue;
    if ((b.zone ?? null) !== (a.zone ?? null) && a.zone !== undefined) continue;
    if ((b.value ?? null) !== (a.value ?? null)) continue;
    if ((b.cards || a.cards) && !sameMulti(b.cards, a.cards)) continue;
    return true;
  }
  return false;
}

/** All card strings mentioned in a JSON value. */
export function cardsIn(json) {
  const out = [];
  const s = JSON.stringify(json);
  const re = /"([2-9TJQKA][SHDC])"/g;
  let m;
  while ((m = re.exec(s))) out.push(m[1]);
  return out;
}

/**
 * Plays a full all-AI game. hooks:
 *  allCards(state) → every physical card (multiset) – checked to stay constant
 *  hidden(state, viewer) → cards `viewer` must not see
 *  onStep(state, events)
 */
export function playGame(engine, { players, variant, opts, seed = 1, skills, stepCap = 20000, hooks = {} }) {
  let state = engine.setup({ players, variant, opts, seed, dealer: seed % players });
  const deckRef = hooks.allCards ? [...hooks.allCards(state)].sort() : null;
  let steps = 0, rounds = 0;
  const checkState = (st) => {
    if (deckRef) {
      const now = [...hooks.allCards(st)].sort();
      if (now.length !== deckRef.length || now.some((c, i) => c !== deckRef[i])) throw new Error('card conservation broken at step ' + steps);
    }
    for (let v = -1; v < players; v++) {
      const zc = cardsIn(engine.view(st, v).zones);
      if (new Set(zc).size !== zc.length) throw new Error(`a card is shown twice to seat ${v} at step ${steps}`);
    }
    if (hooks.hidden) {
      for (let v = -1; v < players; v++) {
        const vis = new Set(cardsIn(engine.view(st, v)));
        for (const c of hooks.hidden(st, v)) if (vis.has(c)) throw new Error(`hidden card ${c} visible to seat ${v} at step ${steps}`);
      }
    }
  };
  checkState(state);
  while (steps++ < stepCap) {
    const st = engine.status(state);
    if (st.over) return { state, steps, rounds, status: st };
    if (st.roundOver) {
      rounds++;
      state = engine.nextRound(state);
      checkState(state);
      continue;
    }
    let seat = engine.turn(state);
    if (Array.isArray(seat)) seat = seat[0];
    if (seat === null || seat === undefined) throw new Error('no turn but not over');
    const acts = engine.actions(state, seat);
    if (!acts.length) throw new Error('no actions for seat ' + seat);
    const skill = skills ? skills[seat % skills.length] : 3;
    const t0 = Date.now();
    const a = engine.ai(clone(state), seat, skill);
    const dt = Date.now() - t0;
    if (dt > 250) throw new Error('ai too slow: ' + dt + 'ms');
    if (!isLegal(engine, state, seat, a, acts)) throw new Error('illegal ai action ' + JSON.stringify(a) + ' legal: ' + JSON.stringify(acts.slice(0, 30)));
    const frozen = JSON.stringify(state);
    const res = engine.apply(state, seat, a);
    if (JSON.stringify(state) !== frozen) throw new Error('apply mutated its input');
    state = res.state;
    JSON.parse(JSON.stringify(state));
    if (hooks.onStep) hooks.onStep(state, res.events, a, seat);
    checkState(state);
  }
  throw new Error('step cap reached');
}
