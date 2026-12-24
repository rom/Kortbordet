// Tiny i18n: two dictionaries (web/i18n/en.json, sv.json), {name}
// interpolation, game-specific keys ("g.*") from the game's own text, and
// formatting of card/suit/seat parameters.

import { SUIT_SYMBOL } from './core/cards.js';

export const LANGS = ['en', 'sv'];
const dicts = { en: {}, sv: {} };
let lang = 'en';
const listeners = new Set();

export async function loadDictionaries(base = 'i18n/') {
  await Promise.all(LANGS.map(async (l) => {
    const r = await fetch(base + l + '.json');
    dicts[l] = await r.json();
  }));
}

export function setDictionaries(d) { Object.assign(dicts, d); }
export const getLang = () => lang;
/** The language to start in: the player's saved choice, the first of the
 *  browser's languages the game has, the server's default, English. */
export function firstLanguage(saved, server, wanted = navigator.languages || [navigator.language]) {
  const known = (l) => LANGS.find((x) => x === String(l || '').toLowerCase().split('-')[0]);
  return known(saved) || wanted.map(known).find(Boolean) || known(server) || 'en';
}
export function setLang(l) {
  if (!LANGS.includes(l) || l === lang) return;
  lang = l;
  document.documentElement.lang = l;
  listeners.forEach((f) => f(l));
}
export const onLang = (f) => { listeners.add(f); return () => listeners.delete(f); };

const RANK_NAME = {
  en: { A: 'ace', K: 'king', Q: 'queen', J: 'jack', T: '10' },
  sv: { A: 'ess', K: 'kung', Q: 'dam', J: 'knekt', T: '10' },
};
const SUIT_NAME = {
  en: { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' },
  sv: { S: 'spader', H: 'hjärter', D: 'ruter', C: 'klöver' },
};
export const suitName = (s, l = lang) => SUIT_NAME[l][s] || s;
export const rankName = (r, l = lang) => RANK_NAME[l][r] || r;

/** "Q♠" style short card label. */
export function cardLabel(c) {
  if (!c) return '🂠';
  const r = c[0] === 'T' ? '10' : c[0];
  const rr = lang === 'sv' ? ({ J: 'Kn', Q: 'D', K: 'K', A: 'E' }[r] || r) : r;
  return rr + SUIT_SYMBOL[c[1]];
}

function lookup(key, l) {
  let v = dicts[l];
  for (const part of key.split('.')) {
    if (v == null) return undefined;
    v = v[part];
  }
  return v;
}

let ctx = { game: null, names: [] };
/** Context for g.* keys and seat names. */
export function setContext(c) { ctx = { ...ctx, ...c }; }

/** Translate key with params. Unknown keys return the key itself. */
export function t(key, params, l = lang) {
  if (key == null) return '';
  let s;
  if (key.startsWith('g.')) {
    const txt = ctx.game?.text?.[l] || ctx.game?.text?.en || {};
    s = deep(txt, key.slice(2)) ?? deep(ctx.game?.text?.en || {}, key.slice(2));
  } else {
    s = lookup(key, l) ?? lookup(key, 'en');
  }
  if (s == null) return key;
  if (typeof s !== 'string') return Array.isArray(s) ? s : key;
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (m, p) => (p in params ? fmt(p, params[p]) : m));
}

function deep(o, path) {
  let v = o;
  for (const part of path.split('.')) {
    if (v == null) return undefined;
    v = v[part];
  }
  return v;
}

function fmt(name, v) {
  if (v == null) return '';
  if (name === 'card' && typeof v === 'string' && /^[2-9TJQKA][SHDC]$/.test(v)) return cardLabel(v);
  if ((name === 'cards') && Array.isArray(v)) return v.map(cardLabel).join(' ');
  if (name === 'suit' && SUIT_NAME.en[v]) return SUIT_SYMBOL[v] + ' ' + suitName(v);
  if (name === 'rank' && typeof v === 'string') return rankName(v) + (lang === 'en' && v !== 'T' && /[2-9]/.test(v) ? 's' : '');
  if ((name === 'seat' || name === 'player' || name === 'winner' || name === 'target') && typeof v === 'number') return ctx.names[v] ?? '#' + (v + 1);
  if (typeof v === 'object' && v.key) return t(v.key, v.params);
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'number' && (name === 'seats' || name === 'players') ? ctx.names[x] : x)).join(', ');
  return String(v);
}

/** Translate a {key, params} object (or a plain string). */
export function tx(o) {
  if (!o) return '';
  if (typeof o === 'string') return t(o);
  return t(o.key, o.params);
}

/** Apply data-i18n attributes inside root. */
export function translateDom(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); el.setAttribute('aria-label', el.title); });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
}

/** Text of a game (name, rules…) in the current language. */
export function gameText(game, l = lang) {
  return game?.text?.[l] || game?.text?.en || {};
}
