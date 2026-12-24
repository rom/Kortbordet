// Boot: load configuration, dictionaries, settings, engines and art, wire
// the top bar and start on the title screen.

import { api } from './api.js';
import { loadDictionaries, firstLanguage, setLang, getLang, t, translateDom, onLang } from './i18n.js';
import { mountFlags, showFlags } from './langflags.js';
import { settings, loadSettings, saveSettings, onSettings } from './settings.js';
import { loadGames } from './games/index.js';
import { setArcadeMode, inArcade, exitToArcade } from './arcade.js';
import { $, h, toast } from './ui/dom.js';
import { app } from './app.js';
import { currentPlay } from './ui/play.js';
import { net } from './net.js';

async function optional(path) {
  try { return await import(path); } catch (e) { console.warn('optional module missing:', path, e.message); return null; }
}

async function boot() {
  let cfg = {};
  try { cfg = await api.config(); } catch { /* static hosting: defaults */ }
  loadSettings(cfg);
  setArcadeMode(cfg.arcadeMode);
  await loadDictionaries('i18n/');
  setLang(firstLanguage(settings.lang, cfg.defaultLanguage));
  document.documentElement.lang = getLang();
  applyTheme();

  const [games, scenes, characters, cinema, audioMod, cardart] = await Promise.all([
    loadGames('./'),
    optional('./art/scenes/index.js'),
    optional('./art/characters/index.js'),
    optional('./art/cinema/index.js'),
    optional('./audio/index.js'),
    optional('./render/cardart.js'),
  ]);
  const audio = audioMod?.audio || audioMod?.default || null;
  audio?.setVolume?.({ music: settings.music, sfx: settings.sfx });
  audio?.setMuted?.(settings.muted);

  app.init({
    cfg, games, net, audio, cardart,
    art: { scenes, characters, cinema },
    loadTable3D: () => import('./render/table3d.js'),
    arcade: inArcade(),
  });

  wireTopbar(audio);
  translateDom();
  onLang(() => { translateDom(); app.refresh(); });
  onSettings((s, patch) => {
    if ('theme' in patch) applyTheme();
    if ('music' in patch || 'sfx' in patch) audio?.setVolume?.({ music: s.music, sfx: s.sfx });
    if ('muted' in patch) { audio?.setMuted?.(s.muted); syncMute(); }
    if ('deck' in patch || 'back' in patch || 'felt' in patch) currentPlay()?.applyTheme();
  });
  syncMute();
  document.body.classList.toggle('in-arcade', inArcade());
  document.body.classList.remove('booting');
  // the first gesture unlocks audio (browser autoplay policy)
  const unlock = () => { audio?.unlock?.(); app.onFirstGesture(); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  const qs = new URLSearchParams(location.search);
  if (qs.has('demo')) app.demo(qs.get('demo') || undefined);
  else if (qs.get('play')) app.quickStart(qs.get('play'), qs.get('variant'));
  else app.show('title');
}

function applyTheme() {
  document.body.className = document.body.className.replace(/\btheme-\S+/g, '').trim();
  document.body.classList.add('theme-' + settings.theme);
  if (settings.reducedMotion) document.body.classList.add('reduced-motion'); else document.body.classList.remove('reduced-motion');
}

function syncMute() {
  const b = $('#btn-mute');
  if (b) { b.textContent = settings.muted ? '🔇' : '🔊'; b.setAttribute('aria-pressed', String(settings.muted)); }
}

function wireTopbar(audio) {
  mountFlags({
    names: { en: 'English', sv: 'Svenska' },
    draw: (l) => h('span.flag-img.flag-' + l),
    current: getLang,
    onChange: onLang,
    pick: (l) => { saveSettings({ lang: l }); setLang(l); audio?.sfx?.('click'); },
  });
  showFlags(true);
  $('#btn-mute').addEventListener('click', () => saveSettings({ muted: !settings.muted }));
  $('#btn-full').addEventListener('click', toggleFullscreen);
  $('#btn-help').addEventListener('click', () => app.overlay('help'));
  $('#btn-settings').addEventListener('click', () => app.overlay('settings'));
  $('#btn-menu').addEventListener('click', () => app.pause());
  $('#btn-view').addEventListener('click', () => currentPlay()?.toggleView());
  $('#hint-btn').addEventListener('click', () => currentPlay()?.hint());
  $('#sheet-btn').addEventListener('click', () => currentPlay()?.showSheet());
  $('#btn-exit-arcade').addEventListener('click', () => { if (!exitToArcade()) toast(t('ui.noArcade')); });
  $('#chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('#chat-input');
    const text = inp.value.trim();
    if (!text) return;
    inp.value = '';
    currentPlay()?.chat(text);
    inp.blur();
  });
  $('#log-toggle').addEventListener('click', () => document.body.classList.toggle('log-open'));
  window.addEventListener('keydown', (e) => {
    if (e.target.matches?.('input, textarea, select')) return;
    const k = settings.keys;
    if (e.code === k.mute) { saveSettings({ muted: !settings.muted }); toast(t(settings.muted ? 'ui.muted' : 'ui.unmuted')); }
    else if (e.code === k.fullscreen) toggleFullscreen();
    else if (e.code === k.help) { e.preventDefault(); app.overlay('help'); }
  });
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

boot().catch((e) => {
  console.error(e);
  const el = document.getElementById('boot-error');
  if (el) { el.hidden = false; el.textContent = 'Kortbordet could not start · Kortbordet kunde inte starta: ' + e.message; }
});
