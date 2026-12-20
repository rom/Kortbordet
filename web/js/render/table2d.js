// 2D table renderer: the layout's 1600 x 1000 board is a DOM element scaled
// to fit the screen; every card is an element moved with CSS transforms, so
// the browser animates (and composites) the flights and flips. Characters
// and the scene are drawn on canvases behind the board by stage.js.

import { W, H, FELT } from './layout.js';
import { t, tx } from '../i18n.js';

const TOP_ROOM = 300; // board units above the table for the opponents' heads

export function createTable2D(el, deps) {
  const { cardart } = deps;
  let theme = { deck: 'classic', back: 'royal', felt: 'green' };
  const root = document.createElement('div');
  root.className = 't2d';
  const board = document.createElement('div');
  board.className = 't2d-board';
  board.style.width = W + 'px';
  board.style.height = H + 'px';
  const felt = document.createElement('div');
  felt.className = 't2d-felt';
  Object.assign(felt.style, { left: FELT.x - FELT.rx + 'px', top: FELT.y - FELT.ry + 'px', width: FELT.rx * 2 + 'px', height: FELT.ry * 2 + 'px' });
  const feltInner = document.createElement('div');
  feltInner.className = 't2d-felt-inner';
  felt.appendChild(feltInner);
  const trumpEl = document.createElement('div');
  trumpEl.className = 't2d-trump';
  board.append(felt, trumpEl);
  const zoneLayer = document.createElement('div');
  zoneLayer.className = 't2d-zones';
  const cardLayer = document.createElement('div');
  cardLayer.className = 't2d-cards';
  const tagLayer = document.createElement('div');
  tagLayer.className = 't2d-tags';
  board.append(zoneLayer, cardLayer, tagLayer);
  root.appendChild(board);
  el.appendChild(root);

  const cards = new Map(); // key -> {el, img, data}
  const pickFns = new Set();
  let tf = { s: 1, ox: 0, oy: 0 };
  let last = null;
  let feltKey = '';

  function resize() {
    const rw = el.clientWidth || window.innerWidth;
    const rh = el.clientHeight || window.innerHeight;
    const s = Math.min(rw / W, rh / (H + TOP_ROOM));
    const ox = (rw - W * s) / 2;
    const oy = rh - H * s;
    tf = { s, ox, oy };
    board.style.transform = `translate(${ox}px, ${oy}px) scale(${s})`;
    paintFelt();
    if (last) update(last.layout, { instant: true });
  }

  function paintFelt() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(FELT.rx * 2 * tf.s * dpr / 64) * 64 || 64;
    const key = theme.felt + ':' + w;
    if (key === feltKey || !cardart?.feltImage) return;
    feltKey = key;
    const c = cardart.feltImage(theme.felt, w, Math.round(w * FELT.ry / FELT.rx));
    feltInner.style.backgroundImage = `url(${toURL(c, 'felt:' + key)})`;
  }

  const urlCache = new Map();
  function toURL(canvas, key) {
    let u = urlCache.get(key);
    if (!u) {
      u = canvas.toDataURL('image/png');
      urlCache.set(key, u);
      if (urlCache.size > 600) urlCache.delete(urlCache.keys().next().value);
    }
    return u;
  }

  function imgFor(card, w) {
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const px = Math.max(48, Math.ceil((w * tf.s * dpr) / 40) * 40);
    if (!cardart) return '';
    if (!card) return toURL(cardart.backImage(theme.back, { w: px }), `b:${theme.back}:${px}`);
    return toURL(cardart.cardImage(card, { deck: theme.deck, w: px }), `c:${card}:${theme.deck}:${px}`);
  }

  function makeCard(key) {
    const e = document.createElement('div');
    e.className = 'card';
    e.dataset.key = key;
    const inner = document.createElement('div');
    inner.className = 'card-inner';
    const front = document.createElement('div');
    front.className = 'card-face card-front';
    const back = document.createElement('div');
    back.className = 'card-face card-back';
    inner.append(front, back);
    e.appendChild(inner);
    e.addEventListener('pointerup', (ev) => {
      const d = cards.get(key)?.data;
      if (!d || ev.button > 0) return;
      ev.stopPropagation();
      pickFns.forEach((f) => f({ kind: 'card', key, zone: d.zone, index: d.index, card: d.card }));
    });
    e.addEventListener('pointerenter', () => { const d = cards.get(key)?.data; if (d?.playable) deps.onHover?.(d); });
    return { el: e, inner, front, back, data: null, w: 0, frontCard: undefined };
  }

  function place(c, d, instant) {
    const st = c.el.style;
    if (instant) st.transition = 'none';
    st.width = d.w + 'px';
    st.height = d.h + 'px';
    st.transform = `translate(${d.x - d.w / 2}px, ${d.y - d.h / 2}px) rotate(${d.rot}rad)`;
    st.zIndex = String(100 + d.z);
    c.inner.classList.toggle('flipped', !d.faceUp);
    if (instant) { void c.el.offsetWidth; st.transition = ''; }
    if (c.frontCard !== d.card || c.w !== d.w) {
      if (d.card) c.front.style.backgroundImage = `url(${imgFor(d.card, d.w)})`;
      c.frontCard = d.card;
    }
    if (c.w !== d.w || !c.back.style.backgroundImage || c.backTheme !== theme.back) {
      c.back.style.backgroundImage = `url(${imgFor(null, d.w)})`;
      c.backTheme = theme.back;
    }
    c.w = d.w;
    const cl = c.el.classList;
    cl.toggle('playable', !!d.playable);
    cl.toggle('selected', !!d.selected);
    cl.toggle('dim', !!d.dim);
    cl.toggle('highlight', !!d.highlight);
  }

  /** opts.exit: {x,y} where removed cards fly to (trick winner…). */
  function update(layout, opts = {}) {
    last = { layout };
    const seen = new Set();
    let spawned = 0;
    for (const d of layout.cards) {
      seen.add(d.key);
      let c = cards.get(d.key);
      if (!c) {
        c = makeCard(d.key);
        cards.set(d.key, c);
        cardLayer.appendChild(c.el);
        if (!opts.instant && d.spawn) {
          const sp = { ...d, x: d.spawn.x, y: d.spawn.y, rot: 0, faceUp: false };
          place(c, sp, true);
          c.data = d;
          const delay = Math.min(1.6, spawned++ * 0.045);
          c.el.style.transitionDelay = delay + 's';
          c.el.style.opacity = '0';
          requestAnimationFrame(() => requestAnimationFrame(() => {
            if (cards.get(d.key) !== c) return;
            c.el.style.opacity = '';
            place(c, c.data, false);
            setTimeout(() => { c.el.style.transitionDelay = ''; }, delay * 1000 + 600);
          }));
          continue;
        }
        place(c, d, true);
      } else {
        place(c, d, !!opts.instant);
      }
      c.data = d;
    }
    for (const [key, c] of cards) {
      if (seen.has(key)) continue;
      cards.delete(key);
      const d = c.data;
      if (opts.exit && !opts.instant && d) {
        place(c, { ...d, x: opts.exit.x, y: opts.exit.y, w: d.w * 0.6, h: d.h * 0.6, faceUp: false }, false);
        c.el.classList.add('leaving');
        setTimeout(() => c.el.remove(), 650);
      } else if (!opts.instant) {
        c.el.classList.add('fading');
        setTimeout(() => c.el.remove(), 400);
      } else c.el.remove();
    }
    // zones (click targets and labels)
    zoneLayer.textContent = '';
    for (const z of layout.zones) {
      if (!z.clickable && !z.label) continue;
      const e = document.createElement('div');
      e.className = 'zone' + (z.clickable ? ' clickable' : '') + (z.group ? ' group-label' : '') + (z.empty ? ' empty' : '');
      if (z.clickable) {
        Object.assign(e.style, { left: z.x - z.w / 2 + 'px', top: z.y - z.h / 2 + 'px', width: z.w + 'px', height: z.h + 'px' });
        e.addEventListener('pointerup', (ev) => { ev.stopPropagation(); pickFns.forEach((f) => f({ kind: 'zone', key: z.id, zone: z.id })); });
      } else {
        Object.assign(e.style, { left: z.x - 150 + 'px', top: z.y - (z.group ? 15 : z.h / 2 + 34) + 'px', width: '300px' });
      }
      if (z.label) {
        const l = document.createElement('span');
        l.className = 'zone-label';
        l.textContent = tx(z.label) + (z.count != null && !z.group ? ` (${z.count})` : '');
        if (z.clickable) l.style.top = '-34px';
        e.appendChild(l);
      }
      zoneLayer.appendChild(e);
    }
    // name tags for the players
    tagLayer.textContent = '';
    for (const s of layout.seats) {
      const e = document.createElement('div');
      e.className = 'seat-tag' + (s.active ? ' active' : '') + (s.viewer ? ' viewer' : '') + (s.out ? ' out' : '');
      if (s.viewer) continue; // the viewer is in the scoreboard
      const dx = s.x - 800, dy = s.y - 500, len = Math.hypot(dx, dy) || 1;
      const x = s.x + (dx / len) * 70;
      const y = s.y + (dy / len) * 40 + 8;
      Object.assign(e.style, { left: x + 'px', top: y + 'px' });
      const name = document.createElement('b');
      name.textContent = s.name;
      e.appendChild(name);
      if (s.dealer) { const dl = document.createElement('i'); dl.className = 'dealer-chip'; dl.textContent = 'D'; dl.title = t('ui.dealer'); e.appendChild(dl); }
      const sc = document.createElement('span');
      sc.className = 'seat-score';
      sc.textContent = [s.score != null ? s.score : null, s.label ? tx(s.label) : null].filter((v) => v != null && v !== '').join(' · ');
      e.appendChild(sc);
      if (s.badge) { const b = document.createElement('em'); b.textContent = tx(s.badge); e.appendChild(b); }
      tagLayer.appendChild(e);
      // keep the whole tag on the board (side seats on narrow screens)
      const half = e.offsetWidth / 2 + 6;
      if (half > 6) e.style.left = Math.max(half, Math.min(W - half, x)) + 'px';
    }
    trumpEl.textContent = '';
    if (layout.trump) {
      trumpEl.innerHTML = `<small>${t('ui.trump')}</small><span class="suit suit-${layout.trump}">${{ S: '♠', H: '♥', D: '♦', C: '♣' }[layout.trump]}</span>`;
    }
  }

  root.addEventListener('pointerup', () => pickFns.forEach((f) => f({ kind: 'none' })));
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  resize();

  return {
    kind: '2d',
    update,
    onPick(fn) { pickFns.add(fn); return () => pickFns.delete(fn); },
    setScene() {},
    setCharacters() {},
    setTheme(th) {
      theme = { ...theme, ...th };
      feltKey = '';
      paintFelt();
      for (const c of cards.values()) { c.frontCard = undefined; c.w = 0; }
      if (last) update(last.layout, { instant: true });
    },
    /** board units -> screen pixels (relative to el) */
    toScreen(x, y) { return { x: tf.ox + x * tf.s, y: tf.oy + y * tf.s, s: tf.s }; },
    resize,
    destroy() { ro.disconnect(); root.remove(); cards.clear(); },
  };
}
