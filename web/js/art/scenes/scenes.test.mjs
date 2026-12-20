// Node smoke test for the scene registry (no canvas calls).
// Run: node --test web/js/art/scenes/scenes.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENES, SCENE_NAMES, scenePalette, createScene, sceneTexture } from './index.js';

const IDS = ['club', 'garden', 'cafe', 'gameroom', 'livingroom', 'beach', 'woods', 'jungle', 'lounge'];
const HEX = /^#[0-9a-f]{6}$/i;

test('SCENES lists the nine scenes in order', () => {
  assert.deepEqual([...SCENES], IDS);
});

test('SCENE_NAMES has en/sv for every scene', () => {
  for (const id of IDS) {
    const n = SCENE_NAMES[id];
    assert.ok(n, id);
    assert.equal(typeof n.en, 'string'); assert.ok(n.en.length > 0);
    assert.equal(typeof n.sv, 'string'); assert.ok(n.sv.length > 0);
  }
});

test('palettes (normal and boss) are complete hex colours', () => {
  for (const id of IDS) for (const boss of [false, true]) {
    const p = scenePalette(id, boss);
    for (const k of ['felt', 'rail', 'accent', 'light', 'text']) {
      assert.match(p[k], HEX, `${id}${boss ? ' boss' : ''}.${k}=${p[k]}`);
    }
  }
});

test('factories are exported', () => {
  assert.equal(typeof createScene, 'function');
  assert.equal(typeof sceneTexture, 'function');
});
