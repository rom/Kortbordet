// Kortbordet scenes: animated, parallax backdrops behind the card table.
// See docs/INTERFACES.md §4.

import { makeScene, makeCanvas } from './kit.js';
import club from './club.js';
import garden from './garden.js';
import cafe from './cafe.js';
import gameroom from './gameroom.js';
import livingroom from './livingroom.js';
import beach from './beach.js';
import woods from './woods.js';
import jungle from './jungle.js';
import lounge from './lounge.js';

const DEFS = { club, garden, cafe, gameroom, livingroom, beach, woods, jungle, lounge };

export const SCENES = ['club', 'garden', 'cafe', 'gameroom', 'livingroom', 'beach', 'woods', 'jungle', 'lounge'];

export const SCENE_NAMES = {
  club: { en: 'The Club', sv: 'Klubben' },
  garden: { en: 'The Garden', sv: 'Trädgården' },
  cafe: { en: 'The Café', sv: 'Kaféet' },
  gameroom: { en: 'The Game Room', sv: 'Spelrummet' },
  livingroom: { en: 'The Living Room', sv: 'Vardagsrummet' },
  beach: { en: 'The Beach', sv: 'Stranden' },
  woods: { en: 'The Woods', sv: 'Skogen' },
  jungle: { en: 'The Jungle', sv: 'Djungeln' },
  lounge: { en: 'The Lounge', sv: 'Loungen' },
};

/** Static palette lookup without creating a scene (works in Node). */
export function scenePalette(id, boss = false) {
  const d = DEFS[id] || DEFS.club;
  return boss ? { ...d.palette, ...(d.bossPalette || {}) } : { ...d.palette };
}

/**
 * Create an animated scene.
 * @param {string} id one of SCENES (unknown ids fall back to 'club')
 * @param {{boss?:boolean, seed?:number}} opts
 */
export function createScene(id, { boss = false, seed = 1 } = {}) {
  const def = DEFS[id] || DEFS.club;
  return makeScene(def, { boss, seed });
}

/**
 * Render a still of a scene (for 3D backdrops and thumbnails).
 * opts: { boss, seed, t (seconds of animation, default 4), cam, front (default false) }
 */
export function sceneTexture(id, w, h, opts = {}) {
  const { boss = false, seed = 1, t = 4, cam = { x: 0, y: 0, zoom: 1 }, front = false } = opts;
  const sc = createScene(id, { boss, seed });
  // advance the simulation a little so particles are spread out
  for (let i = 0; i < 40; i++) sc.update(t / 40);
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  sc.draw(ctx, w, h, t, cam);
  if (front) sc.drawFront(ctx, w, h, t, cam);
  return c;
}
