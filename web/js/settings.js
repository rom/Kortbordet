// Player settings, stored in localStorage. Defaults come from the server
// configuration (GET /api/config) and then from the player's own choices.

const KEY = 'kortbordet.settings.v1';

export const KEY_ACTIONS = ['left', 'right', 'up', 'down', 'confirm', 'cancel', 'hint', 'view', 'chat', 'sort', 'mute', 'fullscreen', 'help'];
export const DEFAULT_KEYS = {
  left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown',
  confirm: 'Space', cancel: 'Escape', hint: 'KeyH', view: 'KeyV', chat: 'KeyT',
  sort: 'KeyS', mute: 'KeyM', fullscreen: 'KeyF', help: 'F1',
};
export const THEMES = ['classic', 'midnight', 'sunset', 'forest', 'royal', 'contrast'];
export const SPEEDS = { slow: 1.6, normal: 1, fast: 0.55, turbo: 0.3 };

export const settings = {
  lang: 'en',
  difficulty: 'normal',
  view: '2d',
  deck: 'classic',
  back: 'royal',
  felt: 'auto',
  theme: 'classic',
  music: 0.7,
  sfx: 0.8,
  muted: false,
  speed: 'normal',
  hints: true,
  dimUnplayable: true,
  chatBubbles: true,
  cinematics: true,
  reducedMotion: false,
  autoSort: true,
  name: '',
  keys: { ...DEFAULT_KEYS },
  lastGame: 'hearts',
  quick: {},
};

const listeners = new Set();
export const onSettings = (f) => { listeners.add(f); return () => listeners.delete(f); };

export function loadSettings(serverDefaults = {}) {
  const d = serverDefaults;
  if (d.defaultLanguage) settings.lang = d.defaultLanguage;
  else if ((navigator.language || '').toLowerCase().startsWith('sv')) settings.lang = 'sv';
  if (d.defaultDifficulty) settings.difficulty = d.defaultDifficulty;
  if (d.defaultView) settings.view = d.defaultView;
  if (d.defaultDeck) settings.deck = d.defaultDeck;
  if (d.defaultBack) settings.back = d.defaultBack;
  if (d.defaultFelt) settings.felt = d.defaultFelt;
  if (d.defaultTheme && THEMES.includes(d.defaultTheme)) settings.theme = d.defaultTheme;
  if (d.defaultGame) settings.lastGame = d.defaultGame;
  if (typeof d.musicVolume === 'number') settings.music = d.musicVolume / 100;
  if (typeof d.sfxVolume === 'number') settings.sfx = d.sfxVolume / 100;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    for (const k of Object.keys(settings)) if (k in saved) settings[k] = saved[k];
    settings.keys = { ...DEFAULT_KEYS, ...(saved.keys || {}) };
  } catch { /* private mode or corrupt: keep defaults */ }
  if (matchMedia?.('(prefers-reduced-motion: reduce)').matches && !localStorage.getItem(KEY)) settings.reducedMotion = true;
  return settings;
}

export function saveSettings(patch = {}) {
  Object.assign(settings, patch);
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* ignore */ }
  listeners.forEach((f) => f(settings, patch));
}

export function resetSettings() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

/** Human readable key name for KeyboardEvent.code values. */
export function keyLabel(code) {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: '␣ Space', Escape: 'Esc', Enter: '⏎ Enter' }[code] || code;
}
