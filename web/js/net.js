// Online client: the player's session, the event stream (lobby, chat,
// table relay) and helpers for hosts and guests. See internal/hub for the
// server side and docs/DESIGN.md for the model.

import { api } from './api.js';

export class Net {
  constructor() {
    this.es = null;
    this.me = null; // {id, name}
    this.handlers = new Map();
    this.tables = [];
    this.online = [];
    this.lobbyChat = [];
    this.table = null; // current TableInfo
    this.seat = -1;
    this.connected = false;
  }

  on(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type).add(fn);
    return () => this.handlers.get(type).delete(fn);
  }
  emit(type, data) { this.handlers.get(type)?.forEach((f) => { try { f(data); } catch (e) { console.error(e); } }); }

  async restore() {
    try {
      const w = await api.who();
      if (w.loggedIn) { this.me = w; this.connect(); }
      return this.me;
    } catch { return null; }
  }

  async login(name) {
    const w = await api.login(name);
    this.me = w;
    this.connect();
    return w;
  }

  connect() {
    if (this.es) return;
    const es = new EventSource('/api/events');
    this.es = es;
    es.addEventListener('open', () => { this.connected = true; this.emit('status', true); });
    es.addEventListener('error', () => {
      this.connected = false;
      this.emit('status', false);
      if (es.readyState === EventSource.CLOSED) { this.es = null; setTimeout(() => this.me && this.connect(), 3000); }
    });
    const data = (e) => { try { return JSON.parse(e.data); } catch { return null; } };
    es.addEventListener('hello', (e) => {
      const d = data(e);
      this.tables = d.tables || [];
      this.online = d.online || [];
      this.lobbyChat = d.chat || [];
      this.emit('lobby', this);
      this.emit('chatHistory', this.lobbyChat);
    });
    es.addEventListener('lobby', (e) => {
      const d = data(e);
      this.tables = d.tables || [];
      this.online = d.online || [];
      if (this.table) this.table = this.tables.find((t) => t.id === this.table.id) || this.table;
      this.emit('lobby', this);
    });
    es.addEventListener('chat', (e) => {
      const d = data(e);
      if (d.room === 'lobby') { this.lobbyChat.push(d); if (this.lobbyChat.length > 100) this.lobbyChat.shift(); }
      this.emit('chat', d);
    });
    es.addEventListener('relay', (e) => this.emit('relay', data(e)));
    es.addEventListener('seat', (e) => this.emit('seat', data(e)));
    es.addEventListener('closed', (e) => { this.table = null; this.seat = -1; this.emit('closed', data(e)); });
  }

  disconnect() { this.es?.close(); this.es = null; this.connected = false; }

  chat(text, room) { return api.chat(room || (this.table ? this.table.id : 'lobby'), text); }

  async create(t) {
    this.table = await api.createTable(t);
    this.seat = 0;
    return this.table;
  }
  async join(id, seat) {
    const r = await api.join(id, seat);
    this.table = r.table;
    this.seat = r.seat;
    return r;
  }
  async leave() {
    this.table = null;
    this.seat = -1;
    try { await api.leave(); } catch { /* already gone */ }
  }
  start() { return api.start(); }

  // relay with a small send queue so messages keep their order
  send(to, data) {
    this._q = (this._q || Promise.resolve()).then(() => api.send(to, data).catch((e) => console.warn('relay', e.message)));
    return this._q;
  }
}

export const net = new Net();
