// Built-in online help: how to play, controls, campaign, online play and
// the full rules of every game with its variants and custom rules.

import { h, clear, md } from './dom.js';
import { t, gameText, getLang } from '../i18n.js';
import { settings, KEY_ACTIONS, keyLabel } from '../settings.js';
import { GAME_IDS, GAME_ICONS } from '../games/index.js';

export function renderHelp(el, app, topic = 'start') {
  app.helpTopic = topic;
  const games = app.d.games;
  const nav = h('nav.help-nav');
  const body = h('article.help-body');
  const item = (id, label) => nav.append(h('button.help-link' + (id === topic ? '.on' : ''), { on: { click: () => renderHelp(el, app, id) } }, label));
  item('start', t('help.start'));
  item('controls', t('help.controls'));
  item('campaign', t('help.campaign'));
  item('online', t('help.online'));
  nav.append(h('div.help-sep', t('help.games')));
  for (const id of GAME_IDS) if (games[id]) item('game:' + id, `${GAME_ICONS[id]} ${gameText(games[id]).name || id}`);
  item('about', t('help.about'));

  if (topic.startsWith('game:')) {
    const g = games[topic.slice(5)];
    const gt = gameText(g);
    body.innerHTML = `<h2>${GAME_ICONS[g.id]} ${gt.name || g.id}</h2><p class="lead">${gt.short || ''}</p>` +
      `<p class="meta">${t('help.players')}: ${g.players.min === g.players.max ? g.players.min : g.players.min + '–' + g.players.max}${g.teams ? ' · ' + t('help.teams') : ''}</p>` +
      md(gt.rules || []);
    const vars = h('div.help-variants', h('h3', t('help.variants')));
    for (const v of g.variants) {
      const vt = gt.variants?.[v.id] || {};
      vars.append(h('div.variant', h('b', vt.name || v.id), h('p', vt.desc || '')));
    }
    body.append(vars);
    if (g.options?.length) {
      const opts = h('div.help-variants', h('h3', t('help.options')));
      for (const o of g.options) {
        const ot = gt.options?.[o.id] || {};
        const vals = o.type === 'bool' ? t('help.onOff') : (o.values || []).map((v) => ot.values?.[v] ?? v).join(' · ');
        opts.append(h('div.variant', h('b', ot.name || o.id), h('p', vals)));
      }
      body.append(opts);
    }
    body.append(h('button.btn.primary', { on: { click: () => { app.closeOverlay(); app.quickStart(g.id); } } }, t('help.playNow')));
  } else if (topic === 'controls') {
    body.innerHTML = md(t('help.text.controls'));
    const tb = h('table.keys-table', h('tbody', KEY_ACTIONS.map((k) => h('tr', h('td', h('kbd', keyLabel(settings.keys[k]))), h('td', t('key.' + k))))));
    body.append(tb);
  } else {
    body.innerHTML = md(t('help.text.' + topic));
  }
  clear(el).append(h('div.help', nav, body), h('div.row', h('button.btn.primary', { on: { click: () => app.closeOverlay() } }, t('act.close'))));
  void getLang;
}
