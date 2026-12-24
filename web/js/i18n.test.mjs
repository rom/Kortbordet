// Every text exists in every language with the same placeholders, and every
// key the client asks for exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { firstLanguage } from './i18n.js';

const web = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, web), 'utf8');
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? flat(v, `${p}${k}.`) : [[p + k, v]]));
const load = (f) => Object.fromEntries(flat(JSON.parse(read(`i18n/${f}`))));
const holes = (v) => [...new Set(JSON.stringify(v).match(/\{[\w:]+\}/g))].sort().join();
const en = load('en.json');

for (const f of readdirSync(new URL('i18n/', web)).filter((x) => x !== 'en.json')) {
  test(`${f} has every text with its placeholders`, () => {
    const other = load(f);
    assert.deepEqual(Object.keys(other).sort(), Object.keys(en).sort());
    assert.deepEqual(Object.keys(en).filter((k) => !String(other[k]).trim() || holes(en[k]) !== holes(other[k])), []);
  });
}

test('every key in the client has a text', () => {
  const files = readdirSync(new URL('js/', web), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`);
  const missing = [];
  for (const f of ['index.html', ...files]) {
    for (const [, a, b] of read(f).replace(/^\s*\/\/.*$/gm, '').matchAll(/(?<![\w.$])t\(\s*'([^'\\]+)'|data-i18n(?:-\w+)*="([^"]+)"/g)) {
      const key = a || b; // t('chapter' + n) needs a key that starts like that
      if (!(key in en) && !Object.keys(en).some((k) => k.startsWith(key))) missing.push(`${f}: ${key}`);
    }
  }
  assert.deepEqual(missing, []);
});

test("the games' own texts are complete in Swedish", async () => {
  for (const f of readdirSync(new URL('js/games/', web)).filter((x) => /^(?!index)[\w-]+\.js$/.test(x))) {
    const { text } = (await import(new URL(`js/games/${f}`, web))).default;
    const [a, b] = [text.en, text.sv].map((x) => Object.fromEntries(flat(x)));
    assert.deepEqual(Object.keys(b).sort(), Object.keys(a).sort(), f);
    assert.deepEqual(Object.keys(a).filter((k) => holes(a[k]) !== holes(b[k])), [], f);
  }
});

test('language order: saved choice, browser, server, English', () => {
  assert.equal(firstLanguage('en', 'sv', ['sv-SE']), 'en');
  assert.equal(firstLanguage('', 'en', ['fi', 'sv-SE', 'en']), 'sv');
  assert.equal(firstLanguage('', 'sv', ['en-GB', 'sv']), 'en');
  assert.equal(firstLanguage('', 'sv', ['fi', 'fr']), 'sv');
  assert.equal(firstLanguage('', undefined, ['fi']), 'en');
});

test('saved settings with the language alone keep the other defaults', async () => {
  globalThis.localStorage = { getItem: () => '{"lang":"sv"}', setItem() {} };
  globalThis.matchMedia = () => ({ matches: true });
  const s = (await import('./settings.js')).loadSettings({ defaultLanguage: 'en', defaultDifficulty: 'hard' });
  assert.deepEqual([s.lang, s.difficulty, s.reducedMotion, s.view], ['sv', 'hard', true, '2d']);
  globalThis.localStorage.getItem = () => null;
  assert.equal((await import('./settings.js?fresh')).loadSettings({ defaultLanguage: 'en' }).lang, '');
});
