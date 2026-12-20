import { cardImage, backImage, feltImage, DECKS, BACKS, FELTS, CARD_ASPECT } from '../js/render/cardart.js';

const out = document.getElementById('out');
const wIn = document.getElementById('w');
const ixIn = document.getElementById('ix');
const only = document.getElementById('only');
for (const d of DECKS) only.add(new Option(d.name.en, d.id));
only.add(new Option('Backs & felts', 'backs'));
const params = new URLSearchParams(location.search);
const filter = params.get('cards') ? params.get('cards').split(',') : null;
if (params.get('w')) wIn.value = params.get('w');
if (params.get('deck')) only.value = params.get('deck');
if (params.get('ix')) ixIn.value = params.get('ix');

function show(img, w, caption) {
  const dpr = Math.min(3, devicePixelRatio || 1);
  const c = document.createElement('canvas');
  c.width = Math.round(w * dpr);
  c.height = Math.round(w * dpr * (img.height / img.width));
  c.style.width = w + 'px';
  c.style.height = (w * img.height) / img.width + 'px';
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const box = document.createElement('div');
  box.className = 'item';
  box.append(c);
  if (caption) box.append(caption);
  return box;
}

function render() {
  const w = Number(wIn.value);
  const dpr = Math.min(3, devicePixelRatio || 1);
  out.textContent = '';
  const t0 = performance.now();
  for (const d of DECKS) {
    if (only.value && d.id !== only.value) continue;
    const h = document.createElement('h2');
    h.textContent = `${d.name.en} / ${d.name.sv} (${d.id})`;
    out.append(h);
    for (const s of ['S', 'H', 'D', 'C']) {
      const row = document.createElement('div');
      row.className = 'row';
      for (const r of 'A23456789TJQK') if (!filter || filter.includes(r + s)) row.append(show(cardImage(r + s, { deck: d.id, w: w * dpr, indices: ixIn.value }), w));
      out.append(row);
    }
  }
  if (!only.value || only.value === 'backs') {
    const h = document.createElement('h2');
    h.textContent = 'Backs';
    out.append(h);
    const row = document.createElement('div');
    row.className = 'row';
    for (const b of BACKS) row.append(show(backImage(b.id, { w: w * 1.4 * dpr }), w * 1.4, b.id));
    out.append(row);
    const h2 = document.createElement('h2');
    h2.textContent = 'Felts';
    out.append(h2);
    const row2 = document.createElement('div');
    row2.className = 'row';
    for (const f of FELTS) row2.append(show(feltImage(f.id, 320 * dpr, 200 * dpr), 320, f.id));
    out.append(row2);
  }
  console.log('render ms', Math.round(performance.now() - t0));
}
wIn.oninput = ixIn.onchange = only.onchange = render;
render();
