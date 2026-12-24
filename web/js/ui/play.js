// The play screen: renderer (2D or 3D), stage (scene + characters), HUD,
// action buttons, card selection, hints, keyboard control, table log and
// chat. Works for single player, campaign, demo and online tables.

import { h, $, clear, toast, md } from './dom.js';
import { t, tx, getLang, setContext, cardLabel, gameText } from '../i18n.js';
import { layout } from '../render/layout.js';
import { createTable2D } from '../render/table2d.js';
import { createStage } from '../render/stage.js';
import { Session, GuestSession } from '../session.js';
import { settings, saveSettings, SPEEDS } from '../settings.js';
import { sortHand } from '../core/cards.js';

let current = null;
export const currentPlay = () => current;

/**
 * Start a game on screen.
 * @param o { game, variant, opts, players:[{type,name,characterId,skill}], viewer, scene, boss, mode:'quick'|'campaign'|'demo'|'host'|'guest',
 *            seat (guest), onOver(status, info), onExit(), hints, title }
 * @param deps { art, audio, cardart, table3d, net }
 */
export async function startPlay(o, deps) {
  stopPlay();
  const p = new Play(o, deps);
  current = p;
  await p.init();
  return p;
}

export function stopPlay() {
  if (current) { current.destroy(); current = null; }
}

class Play {
  constructor(o, deps) {
    this.o = o;
    this.deps = deps;
    this.selected = new Set();
    this.pickMode = null;
    this.focus = -1;
    this.hintsLeft = o.hints ?? 99;
    this.started = performance.now();
    this.characters = [];
    this.names = o.players.map((p) => p.name);
    this.log = [];
    this.unsub = [];
    this.lastSnap = null;
    this.handOrder = null;
  }

  async init() {
    const { o, deps } = this;
    setContext({ game: o.game, names: this.names });
    document.body.classList.add('playing');
    document.body.classList.toggle('demo', o.mode === 'demo');
    $('#hud').hidden = false;
    // characters
    const chars = deps.art?.characters;
    this.characters = o.players.map((pl, seat) => {
      if (seat === (o.viewer < 0 ? -99 : o.viewer) || !pl.characterId || !chars?.createCharacter) return null;
      try { return chars.createCharacter(pl.characterId); } catch (e) { console.warn(e); return null; }
    });
    // stage + renderer
    const bg = $('#bg'), fg = $('#fg');
    this.stage = deps.stage || createStage(bg, fg, { scenes: deps.art?.scenes });
    deps.stage = this.stage;
    await this.stage.setScene(o.scene, { boss: !!o.boss, seed: o.seed });
    this.stage.setCharacters(this.characters.map((c, seat) => ({ seat, character: c })));
    this.stage.start();
    await this.makeRenderer(settings.view);
    this.buildHud();
    // music
    deps.audio?.music({ kind: o.boss === 4 ? 'mega' : o.boss ? 'boss' : o.mode === 'demo' ? 'demo' : 'level', scene: o.scene, level: o.level || 1, seed: o.seed });
    // session
    const ui = {
      render: (snap, ro) => this.render(snap, ro),
      events: (ev, snap) => this.onEvents(ev, snap),
      roundOver: (st, snap, x) => this.roundOver(st, snap, x),
      over: (st, snap) => this.over(st, snap),
      turn: (seats) => this.onTurn(seats),
    };
    const speed = (SPEEDS[settings.speed] || 1) * (o.mode === 'demo' ? 0.9 : 1) * (settings.reducedMotion ? 0.7 : 1);
    if (o.mode === 'guest') {
      this.session = new GuestSession({ game: o.game, seat: o.seat, players: o.players, ui, net: deps.net });
      this.unsub.push(deps.net.on('relay', (r) => { if (r.from === 0) this.session.receive(r.data); }));
      deps.net.send(0, { t: 'sync' });
    } else {
      this.session = new Session({ game: o.game, variant: o.variant, opts: o.opts, players: o.players, viewer: o.viewer, ui, speed, seed: o.seed,
        net: o.mode === 'host' ? { send: (seat, msg) => deps.net.send(seat, msg) } : null });
      if (o.mode === 'host') {
        this.unsub.push(deps.net.on('relay', (r) => {
          if (this.session.players[r.from]?.type !== 'remote') return;
          if (r.data?.t === 'act') this.session.act(r.from, r.data.action);
          else if (r.data?.t === 'sync') this.session.sendTurn(r.from);
        }));
      }
    }
    if (o.mode === 'host' || o.mode === 'guest') {
      this.unsub.push(deps.net.on('chat', (c) => { if (c.room !== 'lobby') this.addChat(c.system ? null : c.from, c.system ? t(c.key, { name: c.text }) : c.text); }));
      this.unsub.push(deps.net.on('closed', () => { toast(t('online.closed')); this.o.onExit?.(); }));
    }
    this.keyHandler = (e) => this.onKey(e);
    window.addEventListener('keydown', this.keyHandler);
    this.session.start();
    if (o.mode !== 'demo' && o.mode !== 'guest') this.greet();
  }

  async makeRenderer(kind) {
    const el = $('#table');
    this.renderer?.destroy();
    clear(el);
    this.view3d = false;
    if (kind === '3d' && this.deps.loadTable3D) {
      try {
        const mod = await this.deps.loadTable3D();
        this.renderer = mod.createTable3D(el, { cardart: this.deps.cardart, scenes: this.deps.art?.scenes, characters: this.deps.art?.characters });
        this.renderer.setScene?.(this.o.scene, { boss: !!this.o.boss });
        this.renderer.setCharacters?.(this.characters.map((c, seat) => ({ seat, character: c })).filter((x) => x.character));
        this.view3d = true;
      } catch (e) {
        console.warn('3D view not available', e);
        toast(t('ui.no3d'));
      }
    }
    if (!this.view3d) this.renderer = createTable2D(el, { cardart: this.deps.cardart, onHover: () => this.deps.audio?.sfx('hover') });
    this.renderer.setTheme?.({ deck: settings.deck, back: settings.back, felt: this.feltFor() });
    this.stage?.setVisible({ scene: !this.view3d, characters: !this.view3d });
    document.body.classList.toggle('view3d', this.view3d);
    this.renderer.onPick((pk) => this.onPick(pk));
    if (this.lastSnap) this.render(this.lastSnap, { instant: true });
  }

  feltFor() {
    if (settings.felt !== 'auto') return settings.felt;
    const map = { club: 'green', garden: 'green', cafe: 'burgundy', gameroom: 'blue', livingroom: 'teal', beach: 'sand', woods: 'green', jungle: 'teal', lounge: 'purple' };
    return this.o.boss ? 'black' : map[this.o.scene] || 'green';
  }

  async toggleView() {
    const next = this.view3d ? '2d' : '3d';
    saveSettings({ view: next });
    await this.makeRenderer(next);
    toast(t(next === '3d' ? 'ui.view3d' : 'ui.view2d'));
  }

  applyTheme() {
    this.renderer?.setTheme?.({ deck: settings.deck, back: settings.back, felt: this.feltFor() });
  }

  // ---- HUD ----------------------------------------------------------------
  buildHud() {
    const o = this.o;
    const gt = gameText(o.game);
    const vt = gt.variants?.[o.variant]?.name || '';
    $('#hud-title').textContent = (o.title ? o.title + ' · ' : '') + (gt.name || o.game.id) + (vt ? ' — ' + vt : '');
    clear($('#log'));
    clear($('#actions'));
    $('#prompt').textContent = '';
    $('#hint-btn').hidden = o.mode === 'demo' || o.mode === 'guest' || !settings.hints;
    this.updateHintBtn();
    $('#chat-form').hidden = o.mode === 'demo';
  }

  updateHintBtn() {
    const b = $('#hint-btn');
    b.querySelector('span').textContent = this.hintsLeft >= 99 ? '' : String(this.hintsLeft);
    b.disabled = this.hintsLeft <= 0;
  }

  render(snap, ro = {}) {
    this.lastSnap = snap;
    const { view } = snap;
    let actions = snap.actions;
    if (this.o.mode === 'demo') actions = [];
    this.actions = actions;
    // a pick mode ends when its template is no longer offered
    if (this.pickMode && !actions.some((a) => a.pick && a.type === this.pickMode.type)) this.endPick();
    // auto-sort the viewer's hand for display
    const v = settings.autoSort ? sortView(view, snap.viewer) : view;
    const handZone = v.zones.find((z) => z.id === 'hand' + snap.viewer);
    const pickable = this.pickMode ? (handZone?.cards || []).filter(Boolean) : [];
    const lay = layout(v, {
      viewer: snap.viewer, actions: this.pickMode ? [] : actions, selected: this.selected, names: this.names, pickable,
      characters: this.o.players.map((p) => p.characterId), dimUnplayable: settings.dimUnplayable, liftPlayable: true,
      compact: window.innerWidth < 700,
    });
    if (this.pickMode) for (const c of lay.cards) if (c.zone === 'hand' + snap.viewer && c.card) c.playable = true;
    if (this.hintKey) for (const c of lay.cards) if (c.key === this.hintKey) c.highlight = true;
    this.layout = lay;
    const exit = ro.exitSeat != null ? lay.seats[ro.exitSeat] : null;
    this.renderer.update(lay, { exit: exit ? { x: exit.x, y: exit.viewer ? 1100 : exit.y } : null, instant: !!ro.instant });
    if (!this.view3d) this.stage.setSeats(lay.seats, (x, y) => this.renderer.toScreen(x, y));
    // keep the prompt and buttons just above the player's hand
    const bar = $('#actionbar');
    const hasHand = lay.cards.some((c) => c.zone === 'hand' + snap.viewer);
    if (this.renderer.toScreen && hasHand) {
      const top = this.renderer.toScreen(800, 880 - 112).y;
      bar.style.bottom = Math.max(8, window.innerHeight - top) + 'px';
    } else bar.style.bottom = '';
    this.renderHud(snap, lay);
  }

  renderHud(snap, lay) {
    const { view } = snap;
    // scoreboard
    const sb = clear($('#scoreboard'));
    lay.seats.forEach((s) => {
      sb.append(h('div.sb-row' + (s.active ? '.active' : '') + (s.viewer ? '.me' : '') + (s.out ? '.out' : ''),
        h('span.sb-name', s.dealer ? '● ' : '', s.name),
        h('span.sb-label', s.label ? tx(s.label) : ''),
        h('b.sb-score', s.score ?? '')));
    });
    const info = clear($('#info'));
    for (const line of view.info || []) info.append(h('div', tx(line)));
    if (view.table) $('#sheet-btn').hidden = false; else $('#sheet-btn').hidden = true;
    // prompt + buttons
    const myTurn = snap.actions.length > 0 && this.o.mode !== 'demo';
    document.body.classList.toggle('my-turn', myTurn);
    $('#prompt').textContent = this.pickMode ? t('ui.pickCards', { n: pickRange(this.pickMode.pick) }) : myTurn && view.prompt ? tx(view.prompt) : this.waitingText(snap);
    const bar = clear($('#actions'));
    if (this.o.mode === 'demo') { bar.append(h('div.demo-badge', t('ui.demo'))); return; }
    if (this.pickMode) {
      const sel = [...this.selected].map((k) => k.split('#')[0]);
      const act = { type: this.pickMode.type, cards: sel };
      let ok = sel.length >= (this.pickMode.pick.min ?? 1) && sel.length <= (this.pickMode.pick.max ?? 99);
      if (ok && this.o.game.check && this.session.state) { try { ok = !!this.o.game.check(this.session.state, snap.viewer, act); } catch { ok = false; } }
      bar.append(
        h('button.btn.primary', { disabled: !ok, on: { click: () => this.submit({ ...this.pickMode, pick: undefined, cards: sel }) } }, tx({ key: this.pickMode.key || 'act.done', params: { ...(this.pickMode.params || {}), n: sel.length } }) + (sel.length ? ` (${sel.map(cardLabel).join(' ')})` : '')),
        h('button.btn', { on: { click: () => { this.endPick(); this.render(this.lastSnap); } } }, t('act.cancel')));
      return;
    }
    const buttons = snap.actions.filter((a) => a.pick || (!a.card && (a.key || !a.zone)) || (a.key && a.zone && typeof a.value !== 'number'));
    const seen = new Set();
    for (const a of buttons) {
      const label = a.pick ? tx({ key: a.key || 'act.select', params: a.params }) : a.key ? tx({ key: a.key, params: a.params }) : t('act.' + a.type);
      if (seen.has(label)) continue;
      seen.add(label);
      bar.append(h('button.btn' + (a.type === 'pass' || a.type === 'stand' ? '' : '.primary'), { dataset: { act: '1' }, on: { click: () => (a.pick ? this.beginPick(a) : this.submit(a)) } }, label));
    }
    this.focus = -1;
  }

  waitingText(snap) {
    const tu = snap.view.seats.findIndex((s) => s.active);
    if (tu >= 0 && tu !== snap.viewer) return t('ui.waiting', { name: this.names[tu] });
    return '';
  }

  // ---- input ----------------------------------------------------------------
  onPick(pk) {
    if (this.o.mode === 'demo') { this.o.onExit?.(); return; }
    if (pk.kind === 'none') return;
    this.deps.audio?.unlock?.();
    const acts = this.actions || [];
    if (this.pickMode && pk.kind === 'card') {
      const c = this.layout.cards.find((x) => x.key === pk.key);
      if (!c || c.zone !== 'hand' + this.lastSnap.viewer) return;
      if (this.selected.has(pk.key)) this.selected.delete(pk.key);
      else if (this.selected.size < (this.pickMode.pick.max ?? 99)) this.selected.add(pk.key);
      this.deps.audio?.sfx('click');
      this.render(this.lastSnap);
      return;
    }
    let matches = [];
    if (pk.kind === 'card') {
      const c = this.layout.cards.find((x) => x.key === pk.key);
      if (!c) return;
      const viewerHand = 'hand' + this.lastSnap.viewer;
      matches = acts.filter((a) => (a.card && !a.zone && c.card === a.card && c.zone === viewerHand)
        || (a.zone && a.zone === c.zone && typeof a.value === 'number' && a.value === c.index)
        || (a.zone && a.zone === c.zone && a.value == null && !a.card));
      if (!matches.length && c.zone === viewerHand && acts.some((a) => a.pick)) {
        const tpl = acts.find((a) => a.pick);
        this.beginPick(tpl);
        this.selected.add(pk.key);
        this.render(this.lastSnap);
        return;
      }
    } else if (pk.kind === 'zone') {
      matches = acts.filter((a) => a.zone === pk.zone && !a.card && typeof a.value !== 'number');
    }
    if (!matches.length) { if (pk.kind === 'card') this.deps.audio?.sfx('error'); return; }
    if (matches.length === 1) this.submit(matches[0]);
    else this.chooser(matches, pk);
  }

  chooser(list, pk) {
    const box = clear($('#chooser'));
    box.append(h('div.chooser-title', pk.card ? cardLabel(pk.card) : t('ui.choose')));
    for (const a of list) box.append(h('button.btn', { on: { click: () => { box.hidden = true; this.submit(a); } } }, a.key ? tx({ key: a.key, params: a.params }) : t('act.' + a.type)));
    box.append(h('button.btn.ghost', { on: { click: () => { box.hidden = true; } } }, t('act.cancel')));
    box.hidden = false;
    box.querySelector('button')?.focus();
  }

  beginPick(tpl) {
    this.pickMode = tpl;
    this.selected.clear();
    this.render(this.lastSnap);
  }
  endPick() { this.pickMode = null; this.selected.clear(); }

  submit(action) {
    const a = { ...action };
    delete a.pick;
    $('#chooser').hidden = true;
    this.hintKey = null;
    const ok = this.session.act(this.lastSnap.viewer, a);
    if (ok === false) { this.deps.audio?.sfx('error'); return; }
    this.endPick();
  }

  hint() {
    if (this.hintsLeft <= 0 || !this.session.hint) return;
    const a = this.session.hint(this.lastSnap.viewer);
    if (!a) return;
    this.hintsLeft--;
    this.updateHintBtn();
    let text = a.key ? tx({ key: a.key, params: a.params }) : t('act.' + a.type);
    if (a.card) {
      text = (a.key ? text + ' — ' : t('ui.hintPlay') + ' ') + cardLabel(a.card);
      const c = this.layout.cards.find((x) => x.card === a.card && x.zone === 'hand' + this.lastSnap.viewer);
      if (c) this.hintKey = c.key;
    }
    if (a.cards && a.cards.length) text += ' ' + a.cards.map(cardLabel).join(' ');
    toast('💡 ' + text, 3500);
    this.render(this.lastSnap);
  }

  onKey(e) {
    if (e.target.matches('input, textarea, select')) {
      if (e.code === 'Escape') e.target.blur();
      return;
    }
    const k = settings.keys;
    const code = e.code;
    if (this.o.mode === 'demo') { this.o.onExit?.(); e.preventDefault(); return; }
    if (code === k.hint) { this.hint(); e.preventDefault(); }
    else if (code === k.view) { this.toggleView(); e.preventDefault(); }
    else if (code === k.chat) { $('#chat-input')?.focus(); e.preventDefault(); }
    else if (code === k.sort) { saveSettings({ autoSort: !settings.autoSort }); this.render(this.lastSnap); }
    else if (code === k.left || code === k.right || code === k.up || code === k.down) { this.moveFocus(code === k.left || code === k.up ? -1 : 1); e.preventDefault(); }
    else if (code === k.confirm || code === 'Enter') { this.activateFocus(); e.preventDefault(); }
    else if (code === k.cancel) { if (this.pickMode) { this.endPick(); this.render(this.lastSnap); } else this.o.onPause?.(); e.preventDefault(); }
  }

  focusables() {
    const cards = this.layout.cards.filter((c) => c.playable).sort((a, b) => a.zone.localeCompare(b.zone) || a.x - b.x);
    const btns = [...document.querySelectorAll('#actions button')];
    return [...cards.map((c) => ({ card: c })), ...btns.map((b) => ({ btn: b }))];
  }

  moveFocus(d) {
    const list = this.focusables();
    if (!list.length) return;
    this.focus = (this.focus + d + list.length) % list.length;
    document.querySelectorAll('.kbd-focus').forEach((x) => x.classList.remove('kbd-focus'));
    const f = list[this.focus];
    if (f.btn) { f.btn.classList.add('kbd-focus'); f.btn.focus(); this.hintKey = null; }
    else { document.querySelector(`.card[data-key="${CSS.escape(f.card.key)}"]`)?.classList.add('kbd-focus'); this.focusCard = f.card; }
    this.deps.audio?.sfx('hover');
  }

  activateFocus() {
    const list = this.focusables();
    const f = list[this.focus];
    if (!f) { this.moveFocus(1); return; }
    if (f.btn) f.btn.click();
    else this.onPick({ kind: 'card', key: f.card.key, zone: f.card.zone, index: f.card.index });
  }

  // ---- events ------------------------------------------------------------
  onTurn(seats) {
    for (const s of seats) {
      const c = this.characters[s];
      if (c && Math.random() < 0.3) c.gesture?.('think');
    }
    if (seats.includes(this.lastSnap?.viewer) && this.o.mode !== 'demo') this.deps.audio?.sfx('tick');
  }

  onEvents(events) {
    const audio = this.deps.audio;
    const me = this.lastSnap?.viewer ?? 0;
    let dealt = false;
    for (const e of events) {
      const ch = e.seat != null ? this.characters[e.seat] : null;
      switch (e.type) {
        case 'shuffle': audio?.sfx('shuffle'); break;
        case 'deal': if (!dealt) { audio?.sfx('deal'); dealt = true; } break;
        case 'play': audio?.sfx('play'); ch?.gesture?.('play'); break;
        case 'draw': audio?.sfx('draw'); ch?.gesture?.('draw'); break;
        case 'discard': audio?.sfx('play'); ch?.gesture?.('play'); break;
        case 'flip': audio?.sfx('flip'); break;
        case 'meld': audio?.sfx('meld'); ch?.gesture?.('play'); this.maybeSay(e.seat, 'good_hand', 0.35); break;
        case 'take': audio?.sfx('trick'); break;
        case 'bid': audio?.sfx('chip'); break;
        case 'trick': {
          audio?.sfx('trick');
          const w = this.characters[e.winner];
          if (w) { w.setMood?.('happy', 1.5); this.maybeSay(e.winner, 'win_trick', 0.12); }
          if (e.winner === me) this.characters.forEach((c, s) => c && s !== me && Math.random() < 0.08 && this.maybeSay(s, 'lose_trick', 1));
          break;
        }
        case 'mood': ch?.setMood?.(e.mood, 2.5); if (e.mood === 'smug' || e.mood === 'angry') this.maybeSay(e.seat, e.mood === 'smug' ? 'taunt' : 'bad_hand', 0.5); break;
        case 'score': if (e.seat === me && e.delta > 0) audio?.sfx('coin'); break;
        case 'out': ch?.gesture?.('cheer'); break;
        case 'win': {
          const seats = e.seats || [];
          if (seats.includes(me)) audio?.sfx('applause');
          seats.forEach((s) => { this.characters[s]?.gesture?.('win'); this.characters[s]?.setMood?.('happy', 4); });
          break;
        }
        case 'round': this.characters.forEach((c, s) => c && this.maybeSay(s, Math.random() < 0.5 ? 'win_round' : 'lose_round', 0.15)); break;
        case 'msg': this.addLog(tx({ key: e.key, params: e.params })); break;
        case 'say': if (e.text) this.say(e.seat, e.text); break;
        default: break;
      }
      if (e.type === 'msg' && /bust|blackjack/i.test(e.key || '')) audio?.sfx(/bust/i.test(e.key) ? 'bust' : 'blackjack');
    }
  }

  maybeSay(seat, situation, p) {
    if (Math.random() > p) return;
    const c = this.characters[seat];
    const q = this.deps.art?.characters?.quote;
    if (!c || !q) return;
    const text = q(this.o.players[seat].characterId, situation, getLang());
    if (text) this.say(seat, text);
  }

  say(seat, text) {
    const now = performance.now();
    if (this.lastSay && now - this.lastSay < 2500) return;
    this.lastSay = now;
    const c = this.characters[seat];
    if (settings.chatBubbles) c?.say?.(text, Math.min(5, 1.5 + text.length / 18));
    this.addChat(this.names[seat], text, true);
  }

  greet() {
    const seats = this.characters.map((c, s) => (c ? s : -1)).filter((s) => s >= 0);
    if (!seats.length) return;
    const s = this.o.boss ? seats.find((x) => this.deps.art?.characters?.ROSTER?.find((r) => r.id === this.o.players[x].characterId)?.boss) ?? seats[0] : seats[Math.floor(Math.random() * seats.length)];
    setTimeout(() => { if (current === this) { this.lastSay = 0; this.maybeSay(s, this.o.boss ? 'boss_intro' : 'greet', 1); } }, 1200);
  }

  addLog(text) {
    if (!text) return;
    const el = $('#log');
    el.append(h('div.log-line', text));
    while (el.childElementCount > 80) el.firstElementChild.remove();
    el.scrollTop = el.scrollHeight;
  }

  addChat(from, text, npc) {
    const el = $('#log');
    el.append(h('div.chat-line' + (npc ? '.npc' : '') + (from ? '' : '.system'), from ? h('b', from + ': ') : '', text));
    while (el.childElementCount > 80) el.firstElementChild.remove();
    el.scrollTop = el.scrollHeight;
    if (!npc && from) this.deps.audio?.sfx('chat');
  }

  /** The player typed a chat line. */
  async chat(text) {
    if (this.o.mode === 'host' || this.o.mode === 'guest') {
      try { await this.deps.net.chat(text); } catch (e) { toast(e.message); }
      return;
    }
    this.addChat(this.names[this.lastSnap?.viewer ?? 0], text);
    // the computer players answer now and then
    const seats = this.characters.map((c, s) => (c ? s : -1)).filter((s) => s >= 0);
    if (!seats.length) return;
    const s = seats[Math.floor(Math.random() * seats.length)];
    const lower = text.toLowerCase();
    const situation = /hej|hello|hi\b|hallå|tjena/.test(lower) ? 'greet' : /gg|good game|bra spelat|grattis/.test(lower) ? 'win' : 'chat_reply';
    setTimeout(() => { if (current === this) { this.lastSay = 0; this.maybeSay(s, situation, 1); } }, 900 + Math.random() * 1200);
  }

  // ---- round / game over ------------------------------------------------
  roundOver(status, snap, x = {}) {
    return new Promise((resolve) => {
      const box = $('#round');
      const view = snap?.view;
      const go = () => { box.hidden = true; clearTimeout(timer); resolve(); };
      this.fillRound = () => {
        clear(box).append(h('h2', t('ui.roundOver')), view?.table ? sheet(view.table) : scores(status, this.names));
        if (!x.remote) box.append(h('button.btn.primary', { on: { click: go } }, t('ui.nextRound')));
      };
      this.fillRound();
      box.hidden = false;
      const timer = setTimeout(go, this.o.mode === 'demo' ? 3500 : x.remote ? 4000 : 20000);
      this.deps.audio?.sfx('win');
    });
  }

  over(status, snap) {
    const secs = (performance.now() - this.started) / 1000;
    const me = this.lastSnap?.viewer ?? 0;
    const won = status.winners?.includes(me);
    if (this.o.mode !== 'demo') this.deps.audio?.sfx(won ? 'win' : 'lose');
    this.characters.forEach((c, s) => {
      if (!c) return;
      const w = status.winners?.includes(s);
      c.setMood?.(w ? 'happy' : won ? 'sad' : 'smug', 5);
      if (w) c.gesture?.('cheer');
    });
    this.o.onOver?.(status, { won, seconds: secs, view: snap?.view, names: this.names, me });
  }

  showSheet() {
    const v = this.lastSnap?.view;
    if (!v?.table) return;
    const box = $('#round');
    this.fillRound = () => clear(box).append(h('h2', t('ui.scoreSheet')), sheet(v.table), h('button.btn.primary', { on: { click: () => { box.hidden = true; } } }, t('act.ok')));
    this.fillRound();
    box.hidden = false;
  }

  destroy() {
    this.session?.destroy();
    this.renderer?.destroy();
    this.unsub.forEach((f) => f());
    window.removeEventListener('keydown', this.keyHandler);
    $('#hud').hidden = true;
    $('#round').hidden = true;
    $('#chooser').hidden = true;
    document.body.classList.remove('playing', 'demo', 'my-turn', 'view3d');
    this.stage?.setCharacters([]);
    this.stage?.setVisible({ scene: true, characters: false });
  }
}

function pickRange(p) { return p.min === p.max ? p.min : `${p.min}–${p.max}`; }

function sheet(table) {
  return h('div.sheet-wrap', h('table.sheet',
    h('thead', h('tr', table.cols.map((c) => h('th', tx(c))))),
    h('tbody', table.rows.map((r) => h('tr', r.map((v) => h('td', typeof v === 'object' && v ? tx(v) : v ?? '')))))));
}

function scores(status, names) {
  const order = status.ranking?.length ? status.ranking : names.map((_, i) => i);
  return h('ol.result-list', order.map((s) => h('li' + (status.winners?.includes(s) ? '.winner' : ''), h('span', names[s]), h('b', status.scores?.[s] ?? ''))));
}

/** Sort the viewer's hand for display (engines keep their own order). */
function sortView(view, seat) {
  const z = view.zones.find((zz) => zz.id === 'hand' + seat);
  if (!z || !z.cards || z.cards.some((c) => !c) || z.noSort) return view;
  const trump = view.trump;
  const order = trump ? { S: 0, H: 1, C: 2, D: 3, [trump]: 4 } : undefined;
  return { ...view, zones: view.zones.map((zz) => (zz === z ? { ...z, cards: sortHand(z.cards, order ? { suitOrder: order } : {}) } : zz)) };
}

export { md };
