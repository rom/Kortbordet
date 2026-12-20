// View -> Layout: positions every card of a game view on a logical table of
// 1600 x 1000 units, viewer at the bottom. Shared by the 2D and 3D
// renderers (docs/INTERFACES.md §3). Pure: no DOM access.

export const W = 1600;
export const H = 1000;
export const CENTER = { x: 800, y: 500 };
// the felt: an ellipse, characters sit just outside its far rim
export const FELT = { x: 800, y: 520, rx: 760, ry: 430 };
const CARD_RATIO = 1.4;

/** Relative position r (0 = viewer) of n seats -> anchor on the rim. */
export function seatAnchor(r, n) {
  if (r === 0) return { x: 800, y: 1000, angle: 0 };
  let t;
  if (n === 2) t = 0.5;
  else t = 0.06 + ((r - 1) / (n - 2)) * 0.88;
  const th = Math.PI + t * Math.PI; // left -> top -> right
  const x = FELT.x + Math.cos(th) * FELT.rx * 0.94;
  const y = FELT.y + Math.sin(th) * FELT.ry * 1.02;
  // angle: rotation for cards in front of this seat (towards centre)
  const angle = Math.atan2(CENTER.x - x, y - CENTER.y) * -1;
  return { x, y, angle };
}

const AT = {
  center: { x: 800, y: 470 },
  left: { x: 520, y: 470 },
  right: { x: 1080, y: 470 },
  top: { x: 800, y: 285 },
  bottom: { x: 800, y: 650 },
};

function lerp(a, b, t) { return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }

/**
 * @param view   engine view (INTERFACES.md §2.3)
 * @param opts   { viewer, players, actions, selected:Set<string> (card keys), names:[],
 *                 characters:[], showAll:false, compact:false, hover }
 */
export function layout(view, opts = {}) {
  const n = view.seats.length;
  const viewer = opts.viewer >= 0 ? opts.viewer : 0;
  const rel = (seat) => (seat - viewer + n) % n;
  const anchors = [];
  for (let s = 0; s < n; s++) anchors[s] = seatAnchor(rel(s), n);
  const actions = opts.actions || [];
  const selected = opts.selected || new Set();
  const cards = [];
  const zonesOut = [];
  const used = new Map(); // key collision counter (duplicate cards in shoes)
  let z = 0;
  const viewerHand = 'hand' + viewer;

  // which cards / zones are interactive for the viewer
  const playableCard = new Set();
  const clickZone = new Set();
  const playableIndex = new Map(); // zoneId -> Set(index)
  for (const a of actions) {
    if (a.card && !a.zone) playableCard.add(a.card);
    if (a.zone && typeof a.value === 'number' && a.type !== 'bid') {
      if (!playableIndex.has(a.zone)) playableIndex.set(a.zone, new Set());
      playableIndex.get(a.zone).add(a.value);
    } else if (a.zone) clickZone.add(a.zone);
    if (a.pick) for (const c of opts.pickable || []) playableCard.add(c);
  }

  const keyFor = (card, fallback) => {
    if (!card) return fallback;
    const k = used.get(card) || 0;
    used.set(card, k + 1);
    return k ? card + '#' + k : card;
  };
  const push = (c) => { c.z = z++; cards.push(c); return c; };

  const stockPos = (() => {
    const st = view.zones.find((zz) => zz.kind === 'pile' && /stock|shoe|deck|pond/.test(zz.id));
    return st ? AT[st.at || 'left'] || AT.left : CENTER;
  })();

  // ---- piles in the middle (count per position for offsets) -------------
  const middle = view.zones.filter((zz) => zz.seat === undefined || zz.seat === null);
  const perAt = {};
  for (const zz of middle) {
    if (zz.kind === 'hand') continue;
    const at = zz.at || (zz.kind === 'trick' ? 'center' : 'center');
    (perAt[at] = perAt[at] || []).push(zz);
  }

  const cw = opts.compact ? 104 : 96; // middle card width

  for (const [at, list] of Object.entries(perAt)) {
    const base = AT[at] || AT.center;
    // spread piles that share a position
    const piles = list.filter((zz) => zz.kind === 'pile');
    const others = list.filter((zz) => zz.kind !== 'pile');
    piles.forEach((zz, i) => {
      const off = (i - (piles.length - 1) / 2) * (cw + 44) + (others.length && at === 'center' ? -280 : 0);
      const p = { x: base.x + off, y: base.y };
      const count = zz.count ?? (zz.cards ? zz.cards.length : 0);
      const shown = Math.min(count, 7);
      for (let k = 0; k < shown; k++) {
        const isTop = k === shown - 1;
        const card = isTop && zz.top ? zz.top : null;
        push({
          key: isTop && zz.top ? keyFor(zz.top) : `${zz.id}~${count - shown + k}`,
          card, faceUp: !!card, x: p.x - k * 1.2, y: p.y - k * 1.6, rot: 0, w: cw, h: cw * CARD_RATIO,
          zone: zz.id, index: count - shown + k, playable: clickZone.has(zz.id) && isTop, selected: false,
          dim: false, highlight: clickZone.has(zz.id) && isTop, spawn: p,
        });
      }
      zonesOut.push({ id: zz.id, x: p.x, y: p.y, w: cw + 20, h: cw * CARD_RATIO + 20, clickable: clickZone.has(zz.id), label: zz.label, count, empty: count === 0 });
    });
    others.forEach((zz, i) => {
      const p = { x: base.x + (piles.length && at === 'center' ? 120 : 0), y: base.y + i * 10 };
      if (zz.kind === 'trick') {
        (zz.played || []).forEach((pl, k) => {
          const a = anchors[pl.seat] || CENTER;
          const q = lerp(p, a, rel(pl.seat) === 0 ? 0.3 : 0.32);
          const rot = ((pl.seat * 37) % 11 - 5) * 0.03;
          push({ key: keyFor(pl.card), card: pl.card, faceUp: !!pl.card, x: q.x, y: q.y, rot, w: cw, h: cw * CARD_RATIO,
            zone: zz.id, index: k, seat: pl.seat, playable: false, selected: false, dim: false, highlight: !!pl.win, spawn: a });
        });
        zonesOut.push({ id: zz.id, x: p.x, y: p.y, w: 400, h: 300, clickable: clickZone.has(zz.id), label: zz.label });
      } else if (zz.kind === 'groups') {
        placeGroups(zz, p, { maxW: at === 'center' ? 1100 : 600, cw: zz.groups.length > 6 ? cw * 0.8 : cw, rot: 0, viewerSide: false });
      }
    });
  }

  function placeGroups(zz, p, o) {
    const gs = zz.groups || [];
    const cwid = o.cw;
    const fanStep = cwid * 0.32;
    const widths = gs.map((g) => (g.fan === 'stack' ? cwid + Math.min(g.cards.length, 6) * 2 : cwid + Math.max(0, g.cards.length - 1) * fanStep));
    const gap = cwid * 0.25;
    let total = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, gs.length - 1);
    let scale = total > o.maxW ? o.maxW / total : 1;
    // wrap into two rows when very crowded
    const rows = scale < 0.6 && gs.length > 2 ? 2 : 1;
    const perRow = Math.ceil(gs.length / rows);
    const pIdx = playableIndex.get(zz.id);
    let flat = 0;
    for (let r = 0; r < rows; r++) {
      const rowGs = gs.slice(r * perRow, (r + 1) * perRow);
      const rowW = rowGs.reduce((a, g, i) => a + widths[r * perRow + i], 0) + gap * Math.max(0, rowGs.length - 1);
      const sc = Math.min(1, o.maxW / rowW);
      let x = p.x - (rowW * sc) / 2;
      const y = p.y + (r - (rows - 1) / 2) * cwid * CARD_RATIO * 0.75 * sc;
      rowGs.forEach((g, gi) => {
        const gw = widths[r * perRow + gi] * sc;
        const gIndex = r * perRow + gi;
        g.cards.forEach((c, k) => {
          const stack = g.fan === 'stack';
          const cx = stack ? x + (cwid * sc) / 2 + k * 2 : x + (cwid * sc) / 2 + k * fanStep * sc;
          const cy = stack ? y - k * 2 : y;
          const pos = rot2(cx, cy, p, o.rot);
          const index = flat++;
          push({ key: keyFor(c, `${zz.id}~${gIndex}~${k}`), card: c, faceUp: !!c, x: pos.x, y: pos.y, rot: o.rot, w: cwid * sc, h: cwid * sc * CARD_RATIO,
            zone: zz.id, index, group: gIndex, seat: zz.seat, playable: !!(pIdx && pIdx.has(index)) || (c && playableCard.has(c) && zz.id === viewerHand),
            selected: false, dim: false, highlight: !!(pIdx && pIdx.has(index)), spawn: o.spawn || stockPos });
        });
        if (g.label) zonesOut.push({ id: zz.id + ':' + gIndex, x: x + gw / 2, y: y - cwid * sc * CARD_RATIO * 0.62, w: gw, h: 30, label: g.label, rot: o.rot, group: true, ...rot2(x + gw / 2, y + cwid * sc * CARD_RATIO * 0.62 + 16, p, o.rot) });
        x += gw + gap * sc;
      });
    }
    zonesOut.push({ id: zz.id, x: p.x, y: p.y, w: Math.min(total, o.maxW), h: cwid * CARD_RATIO, clickable: clickZone.has(zz.id), label: zz.label });
  }

  // ---- per-seat zones ---------------------------------------------------
  for (const zz of view.zones) {
    if (zz.seat === undefined || zz.seat === null) continue;
    const r = rel(zz.seat);
    const a = anchors[zz.seat];
    if (zz.kind === 'hand') {
      const list = zz.cards || [];
      const pIdx = playableIndex.get(zz.id);
      if (r === 0) {
        // the viewer's hand: big, fanned along the bottom
        const w = opts.compact ? 150 : 132;
        const m = list.length;
        const maxSpan = 1380;
        const step = m > 1 ? Math.min(w * 0.62, (maxSpan - w) / (m - 1)) : 0;
        const x0 = 800 - (step * (m - 1)) / 2;
        list.forEach((c, k) => {
          const t = m > 1 ? k / (m - 1) - 0.5 : 0;
          const key = keyFor(c, `${zz.id}~${k}`);
          const playable = (c && playableCard.has(c)) || !!(pIdx && pIdx.has(k));
          const sel = selected.has(key);
          push({ key, card: c, faceUp: !!c, x: x0 + k * step, y: 880 + t * t * 60 - (sel ? 46 : 0) - (playable && opts.liftPlayable ? 14 : 0), rot: t * 0.16,
            w, h: w * CARD_RATIO, zone: zz.id, index: k, seat: zz.seat, playable, selected: sel,
            dim: !!opts.dimUnplayable && !playable && !sel && actions.some((x) => x.card), highlight: false, spawn: stockPos });
        });
        zonesOut.push({ id: zz.id, x: 800, y: 905, w: maxSpan, h: w * CARD_RATIO, clickable: clickZone.has(zz.id) });
      } else {
        // opponents: a small fan between the seat and the centre
        const w = 62;
        const m = list.length;
        const p = lerp(a, CENTER, 0.2);
        const spread = Math.min(0.06, 0.6 / Math.max(1, m));
        list.forEach((c, k) => {
          const t = m > 1 ? k - (m - 1) / 2 : 0;
          const step = Math.min(14, 300 / Math.max(1, m));
          const px = p.x + Math.cos(a.angle) * t * step;
          const py = p.y + Math.sin(a.angle) * t * step;
          const playable = !!(pIdx && pIdx.has(k));
          push({ key: keyFor(c, `${zz.id}~${k}`), card: c, faceUp: !!c, x: px, y: py, rot: a.angle + Math.PI + t * spread * 0.6,
            w: playable ? w * 1.25 : w, h: (playable ? w * 1.25 : w) * CARD_RATIO, zone: zz.id, index: k, seat: zz.seat, playable, selected: false, dim: false,
            highlight: playable, spawn: stockPos });
        });
        zonesOut.push({ id: zz.id, x: p.x, y: p.y, w: 160, h: 100, clickable: clickZone.has(zz.id) });
      }
    } else if (zz.kind === 'groups') {
      if (r === 0) placeGroups(zz, { x: 800, y: 700 }, { maxW: 1200, cw: 78, rot: 0 });
      else placeGroups(zz, lerp(a, CENTER, 0.42), { maxW: 420, cw: 58, rot: a.angle + Math.PI, spawn: a });
    } else if (zz.kind === 'pile') {
      const p = r === 0 ? { x: 1380, y: 720 } : lerp(a, CENTER, 0.42);
      const count = zz.count ?? 0;
      const shown = Math.min(count, 5);
      for (let k = 0; k < shown; k++) {
        const isTop = k === shown - 1;
        const card = isTop && zz.top ? zz.top : null;
        push({ key: isTop && card ? keyFor(card) : `${zz.id}~${count - shown + k}`, card, faceUp: !!card, x: p.x - k, y: p.y - k * 1.4,
          rot: r === 0 ? 0 : a.angle + Math.PI, w: 62, h: 62 * CARD_RATIO, zone: zz.id, index: k, seat: zz.seat,
          playable: clickZone.has(zz.id) && isTop, selected: false, dim: false, highlight: false, spawn: a });
      }
      zonesOut.push({ id: zz.id, x: p.x, y: p.y, w: 80, h: 100, clickable: clickZone.has(zz.id), label: zz.label, count });
    }
  }

  const seats = view.seats.map((s, seat) => ({
    seat, ...anchors[seat], viewer: seat === viewer, characterId: opts.characters?.[seat] || null,
    name: opts.names?.[seat] || '', active: !!s.active, score: s.score, label: s.label, badge: s.badge, out: !!s.out, dealer: !!s.dealer, team: s.team,
  }));
  return { w: W, h: H, cards, seats, zones: zonesOut, trump: view.trump || null };
}

function rot2(x, y, p, rot) {
  if (!rot) return { x, y };
  const dx = x - p.x, dy = y - p.y;
  const c = Math.cos(rot), s = Math.sin(rot);
  return { x: p.x + dx * c - dy * s, y: p.y + dx * s + dy * c };
}
