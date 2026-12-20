// Characters: roster, animated opponents, quotes and portraits.
// See docs/INTERFACES.md §4 for the contract.

import { ROSTER, BY_ID, BOSSES, BOSS_LEVEL } from './roster.js';
import { Character, MOOD_IDS, GESTURE_IDS } from './character.js';
import { quote, quotes, SITUATIONS } from './quotes.js';
import { makeCanvas, shade, rgba } from './util.js';

export { ROSTER, BY_ID, BOSSES, BOSS_LEVEL, quote, quotes, SITUATIONS, MOOD_IDS as MOODS, GESTURE_IDS as GESTURES };

/** Display name in a language. */
export const nameOf = (id, lang = 'en') => { const d = BY_ID[id]; return d ? (lang === 'sv' && d.name_sv) || d.name : id; };
/** Characters by scene and/or tier (bosses excluded unless asked). */
export function pick({ scene, tier, boss = false } = {}) {
  return ROSTER.filter((c) => !!c.boss === boss && (!scene || c.scene === scene) && (!tier || c.tier === tier));
}

/**
 * createCharacter(id) -> animated character.
 *   update(dt); draw(ctx, x, y, h, opts); setMood(mood, seconds?); gesture(name); say(text, seconds?); lookAt(x, y)
 * draw opts: { pose:'seated'|'standing'|'walk', facing:-1|1, t, alpha, highlight: true|colour, cards: n }
 *   seated:   (x,y) = centre of the table edge, h = head-top-to-table height.
 *   standing / walk: (x,y) = point between the feet, same h scale (full body ≈ 1.9·h).
 */
export function createCharacter(id) {
  const def = BY_ID[id] || { ...ROSTER[0], id: String(id) };
  return new Character(def);
}

/** A still head-and-shoulders portrait on a square canvas. */
export function portrait(id, size = 128, mood = 'neutral', opts = {}) {
  const ch = createCharacter(id);
  ch.setMood(mood);
  ch.snap();
  ch.blinkT = 99;
  const cv = makeCanvas(size, size);
  const c = cv.getContext('2d');
  const L = ch.L;
  if (opts.background !== false) {
    const g = c.createRadialGradient(size * 0.45, size * 0.35, size * 0.05, size / 2, size / 2, size * 0.75);
    g.addColorStop(0, shade(L.accent, 0.35));
    g.addColorStop(0.55, shade(L.cardBack, -0.05));
    g.addColorStop(1, shade(L.cardBack, -0.55));
    c.fillStyle = g; c.fillRect(0, 0, size, size);
    c.strokeStyle = rgba('#ffffff', 0.08); c.lineWidth = size / 60;
    for (let k = -size; k < size * 2; k += size / 8) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + size, size); c.stroke(); }
  }
  // frame: from just above the head (hat included) down to the chest
  const top = Math.min(-104, L.headTop - 2) * L.scale;
  const bottom = (L.HY + 44) * L.scale;
  const span = bottom - top;
  const u = size / span;
  const h = u * 100 / L.scale;
  ch.update(0);
  ch.draw(c, size / 2, size - bottom * u, h, { pose: 'seated', cards: 0 });
  return cv;
}
