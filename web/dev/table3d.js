// Dev preview of the three.js table with a hand-written 4-player hearts layout.
import * as cardart from '../js/render/cardart.js';
import { createTable3D } from '../js/render/table3d.js';

let scenes = null, characters = null;
try { scenes = await import('../js/art/scenes/index.js'); } catch (e) { console.warn('no scenes', e.message); }
try { characters = await import('../js/art/characters/index.js'); } catch (e) { console.warn('no characters', e.message); }

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const r = createTable3D($('table'), { cardart, scenes, characters });
window.table3d = r;

for (const id of scenes?.SCENES || ['club']) $('scene').add(new Option('scene: ' + id, id));
for (const d of cardart.DECKS) $('deck').add(new Option('deck: ' + d.id, d.id));
for (const b of cardart.BACKS) $('back').add(new Option('back: ' + b.id, b.id));
for (const f of cardart.FELTS) $('felt').add(new Option('felt: ' + f.id, f.id));
if (params.get('scene')) $('scene').value = params.get('scene');
if (params.get('deck')) $('deck').value = params.get('deck');
if (params.get('back')) $('back').value = params.get('back');
if (params.get('felt')) $('felt').value = params.get('felt');

const applyScene = () => r.setScene($('scene').value, { live: $('live').checked, boss: params.has('boss') });
const applyTheme = () => r.setTheme({ deck: $('deck').value, back: $('back').value, felt: $('felt').value });
$('scene').onchange = $('live').onchange = applyScene;
$('deck').onchange = $('back').onchange = $('felt').onchange = applyTheme;
applyScene();
applyTheme();

// ---- mock game state -------------------------------------------------------
const FELT = { x: 800, y: 520, rx: 760, ry: 430 };
const CENTER = { x: 800, y: 500 };
function seatAnchor(r, n) {
  if (r === 0) return { x: 800, y: 1000, angle: 0 };
  const t = n === 2 ? 0.5 : 0.06 + ((r - 1) / (n - 2)) * 0.88;
  const th = Math.PI + t * Math.PI;
  const x = FELT.x + Math.cos(th) * FELT.rx * 0.94;
  const y = FELT.y + Math.sin(th) * FELT.ry * 1.02;
  return { x, y, angle: -Math.atan2(CENTER.x - x, y - CENTER.y) };
}
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const SUITS = 'SHDC', RANKS = '23456789TJQKA';
let seed = Number(params.get('seed') || 7);
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const names = ['You', 'Astrid', 'Bosse', 'Greta'];
let hands, trick, scores, selected = new Set(), leader = 1, faceDownTrick = false;

function deal() {
  const deck = [];
  for (const s of SUITS) for (const r of RANKS) deck.push(r + s);
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  hands = [0, 1, 2, 3].map((p) => deck.slice(p * 13, p * 13 + 13));
  const order = { S: 0, H: 1, C: 2, D: 3 };
  hands[0].sort((a, b) => order[a[1]] - order[b[1]] || RANKS.indexOf(a[0]) - RANKS.indexOf(b[0]));
  trick = [];
  scores = scores || [0, 0, 0, 0];
  selected.clear();
  // opponents lead a few cards
  for (const p of [1, 2, 3]) trick.push({ seat: p, card: hands[p].shift() });
}

function build() {
  const cards = [];
  let z = 0;
  const push = (c) => cards.push({ z: z++, playable: false, selected: false, dim: false, highlight: false, ...c });
  const stock = { x: 520, y: 470 };
  const lead = trick[0] && trick[0].card[1];
  const canFollow = hands[0].some((c) => c[1] === lead);
  // viewer hand
  const m = hands[0].length, w = 132, step = m > 1 ? Math.min(w * 0.62, (1380 - w) / (m - 1)) : 0, x0 = 800 - (step * (m - 1)) / 2;
  hands[0].forEach((c, k) => {
    const t = m > 1 ? k / (m - 1) - 0.5 : 0;
    const playable = !lead || !canFollow || c[1] === lead;
    const sel = selected.has(c);
    push({ key: c, card: c, faceUp: true, x: x0 + k * step, y: 905 + t * t * 60 - (sel ? 46 : 0), rot: t * 0.16, w, h: w * 1.4,
      zone: 'hand0', index: k, seat: 0, playable, selected: sel, dim: !playable, spawn: stock });
  });
  // opponents' hidden hands
  for (const p of [1, 2, 3]) {
    const a = seatAnchor(p, 4), pos = lerp(a, CENTER, 0.2), n = hands[p].length;
    hands[p].forEach((c, k) => {
      const t = k - (n - 1) / 2;
      push({ key: c, card: null, faceUp: false, x: pos.x + Math.cos(a.angle) * t * 14, y: pos.y + Math.sin(a.angle) * t * 14,
        rot: a.angle + Math.PI + t * 0.02, w: 62, h: 62 * 1.4, zone: 'hand' + p, index: k, seat: p, spawn: stock });
    });
  }
  // the trick
  trick.forEach((pl, k) => {
    const a = seatAnchor(pl.seat, 4), q = lerp(CENTER, a, 0.28);
    push({ key: pl.card, card: faceDownTrick ? null : pl.card, faceUp: !faceDownTrick, x: q.x, y: q.y, rot: ((pl.seat * 37) % 11 - 5) * 0.03,
      w: 92, h: 92 * 1.4, zone: 'trick', index: k, highlight: k === trick.length - 1 && trick.length === 4, spawn: a });
  });
  const seats = [0, 1, 2, 3].map((s) => ({ seat: s, ...seatAnchor(s, 4), viewer: s === 0, characterId: null, name: names[s], active: s === (trick.length === 4 ? -1 : (leader + trick.length) % 4), score: scores[s] }));
  return { w: 1600, h: 1000, cards, seats, zones: [{ id: 'stock', x: 520, y: 470, w: 80, h: 100, clickable: false }] };
}

function refresh() { r.update(build()); }
deal();
refresh();

r.onPick((p) => {
  $('log').textContent = 'pick: ' + JSON.stringify(p);
  if (p.kind === 'card' && p.zone === 'hand0') play(p.key);
});
function play(card) {
  if (trick.length >= 4) collect();
  const i = hands[0].indexOf(card);
  if (i < 0) return;
  hands[0].splice(i, 1);
  trick.push({ seat: 0, card });
  refresh();
}
function collect() {
  scores[1 + Math.floor(rnd() * 3)] += trick.filter((t) => t.card[1] === 'H').length;
  trick = [];
  for (const p of [1, 2, 3]) if (hands[p].length) trick.push({ seat: p, card: hands[p].shift() });
  refresh();
}
$('play').onclick = () => {
  const lead = trick[0] && trick[0].card[1];
  play(hands[0].find((c) => c[1] === lead) || hands[0][0]);
};
$('trick').onclick = collect;
$('deal').onclick = () => { deal(); refresh(); };
$('flip').onclick = () => { faceDownTrick = !faceDownTrick; refresh(); };
$('select').onclick = () => { selected = new Set(hands[0].slice(0, 3).filter((c) => !selected.has(c))); refresh(); };
setTimeout(() => characters && r.setCharacters([1, 2, 3].map((s) => ({ seat: s, character: characters.ROSTER?.[s * 3]?.id }))), 0);
