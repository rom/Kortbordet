// Settings overlay: language, gameplay, look, sound and key bindings.

import { h, clear, toast } from './dom.js';
import { t, setLang, getLang } from '../i18n.js';
import { settings, saveSettings, resetSettings, KEY_ACTIONS, DEFAULT_KEYS, THEMES, SPEEDS, keyLabel } from '../settings.js';
import { DIFFICULTIES } from '../core/cards.js';

export function renderSettings(el, app) {
  const cardart = app.d.cardart;
  const L = getLang();
  const nm = (o) => o?.name?.[L] || o?.name?.en || o?.id;
  const section = (key, ...rows) => h('section.set-section', h('h3', t(key)), ...rows);
  const row = (key, input) => h('label.set-row', h('span', t(key)), input);
  const sel = (opts, cur, fn) => h('select', { on: { change: (e) => fn(e.target.value) } }, opts.map(([v, l]) => h('option', { value: v, selected: v === cur }, l)));
  const chk = (cur, fn) => h('input', { type: 'checkbox', checked: !!cur, on: { change: (e) => fn(e.target.checked) } });
  const slider = (cur, fn) => h('input', { type: 'range', min: 0, max: 100, value: Math.round(cur * 100), on: { input: (e) => fn(e.target.value / 100) } });

  const decks = cardart?.DECKS || [{ id: 'classic', name: { en: 'Classic', sv: 'Klassisk' } }];
  const backs = cardart?.BACKS || [{ id: 'royal', name: { en: 'Royal', sv: 'Kunglig' } }];
  const felts = cardart?.FELTS || [{ id: 'green', name: { en: 'Green', sv: 'Grön' } }];

  const preview = h('div.set-preview');
  const drawPreview = () => {
    clear(preview);
    if (!cardart?.cardImage) return;
    try {
      for (const c of ['AS', 'KH', 'QD', 'JC', 'TH']) { const cv = cardart.cardImage(c, { deck: settings.deck, w: 90 }); preview.append(cv); }
      preview.append(cardart.backImage(settings.back, { w: 90 }));
    } catch (e) { console.warn(e); }
  };
  drawPreview();

  const keysBox = h('div.keys');
  const drawKeys = () => {
    clear(keysBox);
    for (const k of KEY_ACTIONS) {
      const b = h('button.btn.key', { on: { click: () => {
        b.textContent = t('set.pressKey');
        b.classList.add('listening');
        const onKey = (e) => {
          e.preventDefault();
          e.stopPropagation();
          window.removeEventListener('keydown', onKey, true);
          if (e.code !== 'Escape' || k === 'cancel') {
            const keys = { ...settings.keys };
            for (const other of KEY_ACTIONS) if (keys[other] === e.code && other !== k) keys[other] = settings.keys[k];
            keys[k] = e.code;
            saveSettings({ keys });
          }
          drawKeys();
        };
        window.addEventListener('keydown', onKey, true);
      } } }, keyLabel(settings.keys[k]));
      keysBox.append(h('div.key-row', h('span', t('key.' + k)), b));
    }
    keysBox.append(h('button.btn.ghost', { on: { click: () => { saveSettings({ keys: { ...DEFAULT_KEYS } }); drawKeys(); } } }, t('set.defaultKeys')));
  };
  drawKeys();

  clear(el).append(
    h('h2', t('menu.settings')),
    h('div.set-grid',
      section('set.general',
        row('set.language', h('div.flags-inline',
          h('button.flag-btn' + (L === 'en' ? '.on' : ''), { on: { click: () => { saveSettings({ lang: 'en' }); setLang('en'); } } }, h('span.flag-img.flag-en'), ' English'),
          h('button.flag-btn' + (L === 'sv' ? '.on' : ''), { on: { click: () => { saveSettings({ lang: 'sv' }); setLang('sv'); } } }, h('span.flag-img.flag-sv'), ' Svenska'))),
        row('set.name', h('input', { type: 'text', maxLength: app.d.cfg.maxNameLength || 16, value: settings.name, placeholder: t('ui.you'), on: { change: (e) => saveSettings({ name: e.target.value.trim() }) } })),
        row('quick.difficulty', sel(DIFFICULTIES.map((d) => [d, t('diff.' + d)]), settings.difficulty, (v) => saveSettings({ difficulty: v }))),
        row('set.speed', sel(Object.keys(SPEEDS).map((s) => [s, t('speed.' + s)]), settings.speed, (v) => saveSettings({ speed: v }))),
        row('set.hints', chk(settings.hints, (v) => saveSettings({ hints: v }))),
        row('set.dim', chk(settings.dimUnplayable, (v) => saveSettings({ dimUnplayable: v }))),
        row('set.autosort', chk(settings.autoSort, (v) => saveSettings({ autoSort: v }))),
        row('set.bubbles', chk(settings.chatBubbles, (v) => saveSettings({ chatBubbles: v }))),
        row('set.cinematics', chk(settings.cinematics, (v) => saveSettings({ cinematics: v })))),
      section('set.look',
        row('set.view', sel([['2d', '2D'], ['3d', '3D']], settings.view, (v) => saveSettings({ view: v }))),
        row('set.theme', sel(THEMES.map((th) => [th, t('theme.' + th)]), settings.theme, (v) => saveSettings({ theme: v }))),
        row('set.deck', sel(decks.map((d) => [d.id, nm(d)]), settings.deck, (v) => { saveSettings({ deck: v }); drawPreview(); })),
        row('set.back', sel(backs.map((d) => [d.id, nm(d)]), settings.back, (v) => { saveSettings({ back: v }); drawPreview(); })),
        row('set.felt', sel([['auto', t('set.feltAuto')], ...felts.map((d) => [d.id, nm(d)])], settings.felt, (v) => saveSettings({ felt: v }))),
        row('set.reducedMotion', chk(settings.reducedMotion, (v) => saveSettings({ reducedMotion: v }))),
        preview),
      section('set.sound',
        row('set.music', slider(settings.music, (v) => saveSettings({ music: v }))),
        row('set.sfx', slider(settings.sfx, (v) => { saveSettings({ sfx: v }); app.d.audio?.sfx('click'); })),
        row('set.mute', chk(settings.muted, (v) => saveSettings({ muted: v })))),
      section('set.keys', keysBox)),
    h('div.row',
      h('button.btn.primary', { dataset: { close: '1' }, on: { click: () => app.closeOverlay() } }, t('act.ok')),
      h('button.btn.ghost', { on: { click: () => { if (confirm(t('set.confirmReset'))) { resetSettings(); toast(t('set.resetDone')); location.reload(); } } } }, t('set.reset'))));
}
