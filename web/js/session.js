// A game session: owns the engine state, runs the computer players, paces
// the game for animation and drives the UI through callbacks. The same class
// serves single player, demo mode and the host of an online table (remote
// seats get their own views through `net`). Online guests use GuestSession,
// which only renders what the host sends.

import { clone } from './core/cards.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Session {
  /**
   * @param o.game     engine module (default export)
   * @param o.variant  variant id
   * @param o.opts     rule overrides (merged over the variant's opts)
   * @param o.players  [{type:'human'|'ai'|'remote', name, characterId, skill}]
   * @param o.viewer   seat shown at the bottom (-1 = demo: follow seat 0 with cards visible)
   * @param o.ui       { render(snap), events(evts, snap), roundOver(status, snap) → Promise, over(status, snap), say(seat, text), turn(seat) }
   * @param o.speed    animation speed factor (1 = normal, 0.5 = fast, 2 = slow)
   * @param o.net      online host link: { send(seat, msg) }
   */
  constructor(o) {
    this.o = o;
    this.game = o.game;
    this.players = o.players;
    this.viewer = o.viewer ?? 0;
    this.speed = o.speed ?? 1;
    this.alive = true;
    this.busy = false;
    this.queue = Promise.resolve();
    this.history = [];
    const variant = this.game.variants.find((v) => v.id === o.variant) || this.game.variants[0];
    this.variant = variant.id;
    // engines merge option defaults < variant opts < these overrides themselves,
    // so only the values the player (or campaign) chose are passed
    const opts = { ...(o.opts || {}) };
    this.opts = opts;
    this.state = this.game.setup({ players: this.players.length, variant: this.variant, opts, seed: o.seed ?? (Math.random() * 2 ** 31) | 0, dealer: o.dealer ?? 0 });
    this.pendingRemote = new Map();
  }

  /** seat whose cards are shown (demo shows seat 0's hand) */
  get viewSeat() { return this.viewer < 0 ? 0 : this.viewer; }

  snapshot(events = []) {
    const seat = this.viewSeat;
    const view = this.game.view(this.state, seat);
    const humanTurn = this.viewer >= 0 && this.isTurn(this.viewer) && this.players[this.viewer].type === 'human';
    return { view, actions: humanTurn ? this.game.actions(this.state, this.viewer) : [], viewer: seat, events, status: this.game.status(this.state) };
  }

  isTurn(seat) {
    const tu = this.game.turn(this.state);
    return Array.isArray(tu) ? tu.includes(seat) : tu === seat;
  }

  start() {
    const snap = this.snapshot([{ type: 'shuffle' }]);
    this.o.ui.render(snap, { deal: true });
    this.o.ui.events(snap.events, snap);
    this.broadcast(snap.events);
    this.schedule();
  }

  destroy() { this.alive = false; }

  /** A human (local) or remote seat acts. Returns false when refused. */
  act(seat, action) {
    if (!this.alive || this.busy) return false;
    if (!this.isTurn(seat)) return false;
    const legal = this.game.actions(this.state, seat);
    if (!isLegal(this.game, this.state, seat, legal, action)) return false;
    this.busy = true;
    this.queue = this.queue.then(() => this.step(seat, action)).finally(() => { this.busy = false; this.schedule(); });
    return true;
  }

  async step(seat, action) {
    if (!this.alive) return;
    const prevView = this.game.view(this.state, this.viewSeat);
    let res;
    try {
      res = this.game.apply(this.state, seat, action);
    } catch (e) {
      console.error('illegal action', action, e);
      return;
    }
    this.history.push({ seat, action });
    this.state = res.state;
    const events = res.events || [];
    const snap = this.snapshot(events);
    // a completed trick: show it a moment before it is gathered
    const tr = events.find((e) => e.type === 'trick');
    if (tr) {
      const hold = holdTrick(prevView, snap.view, events, seat);
      if (hold) {
        this.o.ui.render({ ...snap, view: hold, actions: [] }, {});
        this.o.ui.events(events.filter((e) => e.type !== 'trick'), snap);
        this.broadcast(events, hold);
        await sleep(1100 * this.speed);
        if (!this.alive) return;
        this.o.ui.render(snap, { exitSeat: tr.winner });
        this.o.ui.events(events.filter((e) => e.type === 'trick'), snap);
        this.broadcast([], null, tr.winner);
      } else {
        this.o.ui.render(snap, { exitSeat: tr.winner });
        this.o.ui.events(events, snap);
        this.broadcast(events, null, tr.winner);
      }
    } else {
      const take = events.find((e) => e.type === 'take');
      this.o.ui.render(snap, { exitSeat: take ? take.seat : undefined });
      this.o.ui.events(events, snap);
      this.broadcast(events, null, take ? take.seat : undefined);
    }
    const st = snap.status;
    if (st.over) {
      await sleep(900 * this.speed);
      if (this.alive) this.o.ui.over(st, snap);
      this.broadcastStatus('over', st);
      return;
    }
    if (st.roundOver) {
      await sleep(600 * this.speed);
      this.broadcastStatus('round', st);
      await this.o.ui.roundOver(st, snap);
      if (!this.alive) return;
      if (this.game.nextRound) {
        this.state = this.game.nextRound(this.state);
        const s2 = this.snapshot([{ type: 'shuffle' }]);
        this.o.ui.render(s2, { deal: true });
        this.o.ui.events(s2.events, s2);
        this.broadcast(s2.events);
      }
    }
  }

  /** Let computer players act when it is their turn. */
  schedule() {
    if (!this.alive || this.busy) return;
    const tu = this.game.turn(this.state);
    if (tu === null || tu === undefined) return;
    const seats = Array.isArray(tu) ? tu : [tu];
    this.o.ui.turn?.(seats);
    const ai = seats.find((s) => this.players[s].type === 'ai' || (this.viewer < 0 && this.players[s].type === 'human'));
    if (ai === undefined) {
      for (const s of seats) if (this.players[s].type === 'remote') this.sendTurn(s);
      return;
    }
    this.busy = true;
    const p = this.players[ai];
    const delay = (450 + Math.random() * 650) * this.speed * (p.think ?? 1);
    this.queue = this.queue
      .then(() => sleep(delay))
      .then(() => {
        if (!this.alive) return;
        const action = this.game.ai(clone(this.state), ai, p.skill ?? 2);
        return this.step(ai, action);
      })
      .finally(() => { this.busy = false; this.schedule(); });
  }

  /** Best move for a seat (for hints). */
  hint(seat = this.viewer) {
    if (!this.isTurn(seat)) return null;
    try { return this.game.ai(clone(this.state), seat, 5); } catch { return null; }
  }

  // ---- online host ---------------------------------------------------
  broadcast(events, holdView, exitSeat) {
    if (!this.o.net) return;
    this.players.forEach((p, seat) => {
      if (p.type !== 'remote') return;
      const actions = this.isTurn(seat) ? this.game.actions(this.state, seat) : [];
      this.o.net.send(seat, { t: 'view', view: this.game.view(this.state, seat), actions, events, exitSeat, status: this.game.status(this.state) });
    });
  }
  sendTurn(seat) {
    if (!this.o.net) return;
    this.o.net.send(seat, { t: 'view', view: this.game.view(this.state, seat), actions: this.game.actions(this.state, seat), events: [], status: this.game.status(this.state) });
  }
  broadcastStatus(kind, status) {
    if (!this.o.net) return;
    this.players.forEach((p, seat) => { if (p.type === 'remote') this.o.net.send(seat, { t: kind, status }); });
  }
}

function sameAction(a, b) {
  if (a.type !== b.type) return false;
  for (const k of ['card', 'zone', 'value', 'target']) if ((a[k] ?? null) !== (b[k] ?? null) && !(typeof a[k] === 'object' && JSON.stringify(a[k]) === JSON.stringify(b[k]))) return false;
  const ac = a.cards ? [...a.cards].sort().join() : '';
  const bc = b.cards ? [...b.cards].sort().join() : '';
  return ac === bc;
}

/** Is action one of the legal ones (or a valid selection for a pick template)? */
export function isLegal(game, state, seat, legal, action) {
  if (legal.some((l) => !l.pick && sameAction(l, action))) return true;
  const tpl = legal.find((l) => l.pick && l.type === action.type);
  if (!tpl || !Array.isArray(action.cards)) return false;
  if (action.cards.length < (tpl.pick.min ?? 1) || action.cards.length > (tpl.pick.max ?? 99)) return false;
  return game.check ? !!game.check(state, seat, action) : true;
}

/** The view to show while a finished trick is still on the table. */
function holdTrick(prev, next, events) {
  const pz = prev.zones.find((z) => z.kind === 'trick');
  const nz = next.zones.find((z) => z.kind === 'trick');
  if (!pz || !nz) return null;
  const tr = events.find((e) => e.type === 'trick');
  let played = [...(pz.played || [])];
  for (const e of events) {
    if (e.type === 'play' && e.card && !played.some((p) => p.card === e.card && p.seat === e.seat)) played.push({ seat: e.seat, card: e.card });
    if (e === tr) break;
  }
  if (Array.isArray(tr.cards) && tr.cards.length && typeof tr.cards[0] === 'object' && tr.cards[0].card) played = tr.cards;
  if (!played.length) return null;
  const winCard = played.find((p) => p.seat === tr.winner);
  const hold = clone(next);
  const z = hold.zones.find((zz) => zz.kind === 'trick');
  z.played = played.map((p) => ({ ...p, win: winCard && p === winCard }));
  // the hand that just played no longer holds the card (already true in next)
  return hold;
}

/** An online guest: renders the views the host sends. */
export class GuestSession {
  constructor(o) {
    this.o = o; // { game, seat, ui, net }
    this.viewer = o.seat;
    this.players = o.players;
    this.game = o.game;
    this.alive = true;
    this.last = null;
  }
  get viewSeat() { return this.viewer; }
  receive(msg) {
    if (!this.alive) return;
    if (msg.t === 'view') {
      const snap = { view: msg.view, actions: msg.actions || [], viewer: this.viewer, events: msg.events || [], status: msg.status || {} };
      this.last = snap;
      this.o.ui.render(snap, { exitSeat: msg.exitSeat });
      if (snap.events.length) this.o.ui.events(snap.events, snap);
    } else if (msg.t === 'round') {
      this.o.ui.roundOver(msg.status, this.last, { remote: true });
    } else if (msg.t === 'over') {
      this.o.ui.over(msg.status, this.last);
    }
  }
  act(seat, action) {
    if (!this.last || !this.last.actions.length) return false;
    this.o.net.send(0, { t: 'act', action });
    this.last = { ...this.last, actions: [] };
    this.o.ui.render(this.last, {});
    return true;
  }
  hint() { return null; }
  start() {}
  destroy() { this.alive = false; }
}
