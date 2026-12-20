// Online lobby: pick a name, chat, open or join tables, and the waiting room
// before a game. Empty seats are played by the host's computer players.

import { h, clear, toast } from './dom.js';
import { t, gameText } from '../i18n.js';
import { settings, saveSettings } from '../settings.js';
import { GAME_IDS, GAME_ICONS } from '../games/index.js';
import { DIFFICULTIES } from '../core/cards.js';

let unsub = [];

export function renderLobby(el, app) {
  unsub.forEach((f) => f());
  unsub = [];
  const net = app.d.net;
  if (!net.me) {
    net.restore().then((me) => { if (me) renderLobby(el, app); });
    const inp = h('input', { type: 'text', value: settings.name, maxLength: app.d.cfg.maxNameLength || 16, placeholder: t('online.namePh'), autofocus: true });
    const go = async () => {
      try { const me = await net.login(inp.value); saveSettings({ name: me.name }); renderLobby(el, app); } catch (e) { toast(errText(e)); }
    };
    clear(el).append(h('h2', t('menu.online')), h('p.lead', t('online.lead')),
      h('form.row', { on: { submit: (e) => { e.preventDefault(); go(); } } }, inp, h('button.btn.primary', t('online.enter'))),
      h('button.btn.ghost', { on: { click: () => app.show('title') } }, t('ui.back')));
    return;
  }
  if (net.table) { waitingRoom(el, app); return; }

  const tables = h('div.tables');
  const online = h('ul.online-list');
  const chatLog = h('div.chat-log');
  const drawLobby = () => {
    clear(tables);
    if (!net.tables.length) tables.append(h('p.muted', t('online.noTables')));
    for (const tb of net.tables) {
      const g = app.d.games[tb.game];
      const gt = gameText(g);
      tables.append(h('div.table-card',
        h('div.tc-head', h('span.gi', GAME_ICONS[tb.game] || '🂠'), h('b', tb.name), h('small', `${gt.name || tb.game} · ${gt.variants?.[tb.variant]?.name || tb.variant}`)),
        h('div.tc-seats', `${tb.players.length}/${tb.seats} · ` + tb.players.map((p) => p.name).join(', ')),
        tb.started ? h('em', t('online.started')) : h('button.btn.primary', { disabled: !g, on: { click: async () => {
          try { await net.join(tb.id); renderLobby(el, app); } catch (e) { toast(errText(e)); }
        } } }, t('online.join'))));
    }
    clear(online);
    for (const p of net.online) online.append(h('li', p.name, p.game ? h('small', ' · ' + (gameText(app.d.games[p.game]).name || p.game)) : ''));
  };
  const addChat = (c) => {
    chatLog.append(h('div.chat-line' + (c.system ? '.system' : ''), c.system ? t(c.key, { name: c.text }) : [h('b', c.from + ': '), c.text]));
    chatLog.scrollTop = chatLog.scrollHeight;
  };
  net.lobbyChat.forEach(addChat);
  unsub.push(net.on('lobby', drawLobby), net.on('chat', (c) => { if (c.room === 'lobby') { addChat(c); app.d.audio?.sfx('chat'); } }),
    net.on('chatHistory', (list) => { clear(chatLog); list.forEach(addChat); }));
  drawLobby();

  // create a table
  const q = { game: settings.lastGame in app.d.games ? settings.lastGame : 'hearts', variant: null, seats: 4 };
  const form = h('div.create');
  const drawForm = () => {
    clear(form);
    const g = app.d.games[q.game];
    if (!g) return;
    const gt = gameText(g);
    if (!g.variants.some((v) => v.id === q.variant)) q.variant = g.variants[0].id;
    q.seats = Math.max(g.players.min, Math.min(g.players.max, q.seats));
    form.append(h('h3', t('online.create')),
      h('label.field', h('span', t('online.game')), h('select', { on: { change: (e) => { q.game = e.target.value; drawForm(); } } },
        GAME_IDS.filter((id) => app.d.games[id]).map((id) => h('option', { value: id, selected: id === q.game }, `${GAME_ICONS[id]} ${gameText(app.d.games[id]).name}`)))),
      h('label.field', h('span', t('quick.variant')), h('select', { on: { change: (e) => { q.variant = e.target.value; } } },
        g.variants.map((v) => h('option', { value: v.id, selected: v.id === q.variant }, gt.variants?.[v.id]?.name || v.id)))),
      h('label.field', h('span', t('quick.players')), h('select', { on: { change: (e) => { q.seats = Number(e.target.value); } } },
        Array.from({ length: g.players.max - g.players.min + 1 }, (_, i) => g.players.min + i).map((n) => h('option', { value: n, selected: n === q.seats }, n)))),
      h('button.btn.primary', { on: { click: async () => {
        try { await net.create({ game: q.game, variant: q.variant, seats: q.seats, name: t('online.tableOf', { name: net.me.name }) }); renderLobby(el, app); } catch (e) { toast(errText(e)); }
      } } }, t('online.open')));
  };
  drawForm();

  const input = h('input', { type: 'text', maxLength: app.d.cfg.chatMaxLength || 240, placeholder: t('chat.placeholder') });
  clear(el).append(
    h('div.lobby-head', h('h2', t('menu.online')), h('span.me', '👤 ' + net.me.name)),
    h('div.lobby',
      h('section.lobby-tables', h('h3', t('online.tables')), tables, form),
      h('section.lobby-chat', h('h3', t('online.chat')), chatLog,
        h('form.chat-form', { on: { submit: async (e) => { e.preventDefault(); const v = input.value.trim(); if (!v) return; input.value = ''; try { await net.chat(v, 'lobby'); } catch (er) { toast(errText(er)); } } } }, input, h('button.btn', t('chat.send'))),
        h('h3', t('online.who')), online)),
    h('button.btn.ghost', { on: { click: () => { unsub.forEach((f) => f()); app.show('title'); } } }, t('ui.back')));
}

function waitingRoom(el, app) {
  const net = app.d.net;
  const tb = net.table;
  const g = app.d.games[tb.game];
  const gt = gameText(g);
  const host = net.seat === 0;
  const seats = h('ol.seat-list');
  let diff = settings.difficulty;
  const draw = () => {
    const cur = net.tables.find((x) => x.id === tb.id) || tb;
    clear(seats);
    for (let s = 0; s < cur.seats; s++) {
      const p = cur.players.find((x) => x.seat === s);
      seats.append(h('li' + (p ? '.taken' : ''), p ? `${p.name}${p.host ? ' 👑' : ''}${s === net.seat ? ' (' + t('ui.you') + ')' : ''}` : t('online.aiSeat')));
    }
  };
  unsub.push(net.on('lobby', draw), net.on('closed', () => { toast(t('online.closed')); renderLobby(el, app); }));
  // guests wait for the host's first view, then start their client
  if (!host) {
    unsub.push(net.on('relay', (r) => {
      if (r.from !== 0 || r.data?.t !== 'start' || app.screen === 'play') return;
      unsub.forEach((f) => f());
      unsub = [];
      const d = r.data;
      app.play({ game: g, variant: d.variant, players: d.players, viewer: net.seat, seat: net.seat, scene: d.scene, mode: 'guest' });
    }));
  }
  draw();
  clear(el).append(
    h('h2', `${GAME_ICONS[tb.game]} ${tb.name}`),
    h('p.lead', `${gt.name} · ${gt.variants?.[tb.variant]?.name || tb.variant}`),
    seats,
    host ? h('label.field', h('span', t('online.aiLevel')), h('select', { on: { change: (e) => { diff = e.target.value; } } }, DIFFICULTIES.map((d) => h('option', { value: d, selected: d === diff }, t('diff.' + d))))) : h('p.muted', t('online.waitHost')),
    h('div.row',
      host ? h('button.btn.primary.big', { on: { click: () => startHosted(app, tb, diff) } }, t('online.startGame')) : null,
      h('button.btn.ghost', { on: { click: async () => { await net.leave(); renderLobby(el, app); } } }, t('online.leave'))));
}

async function startHosted(app, tb, diff) {
  const net = app.d.net;
  const cur = net.tables.find((x) => x.id === tb.id) || tb;
  const g = app.d.games[tb.game];
  const skill = DIFFICULTIES.indexOf(diff);
  const scenes = ['club', 'garden', 'cafe', 'gameroom', 'livingroom', 'beach', 'woods', 'jungle', 'lounge'];
  const scene = scenes[Math.floor(Math.random() * scenes.length)];
  const opp = app.pickRandomOpponents(cur.seats, scene);
  const players = [];
  for (let s = 0; s < cur.seats; s++) {
    const p = cur.players.find((x) => x.seat === s);
    if (s === 0) players.push({ type: 'human', name: net.me.name });
    else if (p) players.push({ type: 'remote', name: p.name });
    else players.push({ type: 'ai', name: opp[s]?.name || 'AI ' + s, characterId: opp[s]?.id, skill });
  }
  try { await net.start(); } catch (e) { toast(errText(e)); return; }
  unsub.forEach((f) => f());
  unsub = [];
  // tell the guests what to load; they see the others as characters too
  players.forEach((p, s) => {
    if (p.type !== 'remote') return;
    const theirs = players.map((x, i) => ({ type: i === s ? 'human' : 'remote', name: x.name, characterId: x.characterId }));
    net.send(s, { t: 'start', variant: tb.variant, scene, players: theirs });
  });
  app.play({ game: g, variant: tb.variant, players, viewer: 0, scene, mode: 'host' });
}

function errText(e) {
  const map = { 409: 'online.err.taken', 429: 'online.err.rate', 503: 'online.err.full', 400: 'online.err.name', 404: 'online.err.gone' };
  return t(map[e.status] || 'online.err.generic') + (map[e.status] ? '' : ': ' + e.message);
}
