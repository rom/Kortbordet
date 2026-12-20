// Derives the painter's working data (colours, geometry, sleeves…) from a
// roster entry. Computed once per character instance.

import { shade, mix, hashStr, prng, lerp } from './util.js';

const FACES = {
  oval: { rx: 14, ry: 17.6, jaw: 0.8, chin: 1.0 },
  round: { rx: 14.8, ry: 17.2, jaw: 0.92, chin: 1.1 },
  square: { rx: 14.6, ry: 17.6, jaw: 0.98, chin: 1.25 },
  long: { rx: 13.4, ry: 18.6, jaw: 0.82, chin: 0.95 },
  heart: { rx: 14.2, ry: 17.4, jaw: 0.74, chin: 0.82 },
};
const NOSES = {
  small: { len: 0.95, w: 0.85 }, button: { len: 0.9, w: 0.95, button: true }, long: { len: 1.12, w: 0.95 },
  broad: { len: 1.0, w: 1.25 }, hook: { len: 1.1, w: 1.0, hook: true },
};
const HAT_TOP = { tophat: 28, crown: 13, headwrap: 15, captain: 10, beanie: 8, hood: 8, safari: 9, sunhat: 7, fedora: 8, cap: 5, beret: 6 };

export function buildLook(def) {
  const lk = def.look || {};
  const seed = hashStr(def.id);
  const r = prng(seed);
  const age = lk.age ?? 2;
  const child = age === 0;
  const F = { ...(FACES[lk.face] || FACES.oval) };
  if (child) { F.rx = 15; F.ry = 16.8; F.jaw = 0.9; F.chin = 1.0; }
  const skin = lk.skin || '#eec4a8';
  let hair = lk.hair?.color || '#4a3020';
  if (lk.hair?.gray) hair = mix(hair, '#c8c8c8', lk.hair.gray);
  const style = lk.hair?.style || 'short';
  const female = !!lk.lashes;
  const O = { ...(lk.outfit || { type: 'tshirt', c1: '#4a6a9a' }) };
  const c1 = O.c1, c2 = O.c2 || shade(c1, 0.6);
  const build = child ? 'child' : lk.build || 'normal';
  const W = { slim: 24, normal: 27, broad: 30, child: 20 }[build];

  const L = {
    id: def.id, seed, boss: def.boss || 0, scale: lk.scale || 1, age, female,
    skin, skinL: shade(skin, 0.16), skinD: shade(skin, -0.15), skinDD: shade(skin, -0.4),
    blushCol: mix(skin, '#e8506a', 0.55),
    ...F,
    hairStyle: style, hair, hairL: shade(hair, 0.28), hairD: shade(hair, -0.38), hairC0: lk.hair?.color || hair,
    wrapC2: lk.wrapColor2 || '#2a8a4a', hijabC: lk.hijabColor || '#1f7f84',
    eyeC: lk.eyes || '#4a3020', irisR: child ? 2.25 : 1.95, lashes: !!lk.lashes, makeup: lk.makeup || null,
    browC: lk.brows || (style === 'bald' || style === 'balding' ? shade(hair, -0.15) : style === 'hijab' || style === 'headwrap' ? '#2a1a12' : shade(hair, -0.2)),
    browTh: female ? 1.0 : age >= 3 ? 1.7 : 1.45,
    noseK: NOSES[lk.nose] || NOSES.small,
    lipC: lk.lips || mix(skin, '#b0505a', female ? 0.45 : 0.3),
    mouthW: child ? 3.5 : 4.2,
    facial: lk.facial || 'none', facialC: lk.facialColor || hair,
    glasses: lk.glasses || 'none', glassesC: lk.glassesColor || '#2a2a2a',
    hat: lk.hat?.type || null, hatC: lk.hat?.color || '#444', hatC2: lk.hat?.color2 || '#222',
    earrings: lk.earrings || 'none', earC: lk.earColor || '#e0c060',
    necklace: lk.necklace || 'none', neckC: lk.neckColor || '#e0c060',
    freckles: !!lk.freckles, scar: !!lk.scar, goldTooth: !!lk.goldTooth,
    glowEyes: lk.glowEyes || null,
    cape: lk.cape || null, capeLining: lk.capeLining || '#600', aura: lk.aura || null, particles: lk.particles || null, prop: lk.prop || null,
    accent: lk.accent || '#e0c060', accent2: lk.accent || '#e0c060', cardBack: lk.cardBack || '#24408a',
    outfit: O,
    W, shY: child ? -49 : -53, neckW: child ? 4.6 : female ? 5.0 : 5.8, HY: child ? -76 : -82,
    l1: child ? 21 : 25, l2: child ? 19 : 23, armW: { slim: 5.0, normal: 5.6, broad: 6.3, child: 4.5 }[build],
    handS: child ? 0.85 : build === 'broad' ? 1.08 : 1,
    nailC: female && lk.lips ? shade(lk.lips, 0.15) : mix(skin, '#ffffff', 0.45),
  };
  L.mouthY = L.ry * (child ? 0.5 : 0.55);
  L.headTop = L.HY - L.ry - 4 - (HAT_TOP[L.hat] || 0) - (style === 'bun' ? 9 : style === 'spiky' ? 8 : style === 'curly' ? 3 : 0);

  // sleeves
  const T = O.type;
  const sl = (type, color, extra = {}) => ({ type, color, ...extra });
  L.sleeve = {
    cardigan: sl('long', c1, { cuff: shade(c1, -0.12) }),
    suit: sl('long', c1, { cuff: c2 }), tux: sl('long', c1, { cuff: c2 }),
    hawaiian: O.sleeve === 'none' ? sl('none') : sl('short', c1),
    safari: sl('rolled', c1), waistcoat: sl('long', c2, { cuff: shade(c2, -0.05) }),
    dress: sl(O.sleeve || 'none', c1, { cuff: c2 }), hoodie: sl('long', c1, { cuff: shade(c1, -0.15) }),
    sweater: sl('long', c1, { cuff: shade(c1, -0.15) }), turtleneck: sl('long', c1, { cuff: shade(c1, -0.1) }),
    apron: sl('short', c1, O.pattern === 'stripes' ? { pattern: 'stripes', color2: shade(c1, -0.2) } : {}),
    tshirt: sl('short', c1, O.pattern === 'stripes' ? { pattern: 'stripes', color2: c2 } : {}),
    uniform: sl('long', c1, { goldCuff: true }), flannel: sl('rolled', c1, { pattern: 'check', color2: c2 }),
    leather: sl('long', c1, { cuff: shade(c1, -0.15) }), raincoat: sl('long', c1, { cuff: shade(c1, -0.1) }),
    blouse: O.sleeve === 'long' ? sl('long', c1, { cuff: c2 }) : sl('puff', c1), tank: sl('none'),
    robe: sl('long', c1, { ermine: true }), gown: sl('long', c1, { cuff: O.c2 }),
  }[T] || sl('long', c1);
  if (L.sleeve.type === 'none') L.sleeve.color = skin;

  // legs
  const jeans = '#3a5680';
  L.pants = lk.pants || ({ suit: c1, tux: shade(c1, -0.2), uniform: c1, waistcoat: '#26262e', safari: shade(c1, -0.12), leather: '#4a4030', gown: c1, robe: c1, turtleneck: '#2a2a30', cardigan: '#4a4a56', raincoat: '#3a4a6a' }[T] || jeans);
  L.skirt = lk.skirt || (T === 'dress' || T === 'gown' || T === 'robe' ? 'long' : null);
  L.skirtC = lk.skirtColor || (T === 'dress' || T === 'gown' || T === 'robe' ? c1 : L.pants);
  L.shoe = lk.shoe || (child ? '#d83a3a' : T === 'hoodie' || T === 'tshirt' || T === 'tank' ? '#eeeef2' : L.skirt ? '#5a1a2a' : '#3a2418');

  // procedural detail
  L.freckleDots = [];
  for (let k = 0; k < 26; k++) {
    const x = (r() - 0.5) * L.rx * 1.3, y = lerp(-L.ry * 0.05, L.ry * 0.32, r());
    if (Math.abs(x) < 1.6 && y > L.ry * 0.1) continue;
    L.freckleDots.push([x, y, 0.2 + r() * 0.22]);
  }
  if (style === 'curly') {
    const front = [], back = [];
    const big = child ? 3.4 : 3.0;
    for (let k = 0; k <= 16; k++) {
      const a = Math.PI + (k / 16) * Math.PI;
      front.push([Math.cos(a) * (L.rx + 1.6), -L.ry * 0.12 + Math.sin(a) * (L.ry + 2.2), big + r() * 0.8]);
    }
    for (let k = 0; k <= 9; k++) front.push([lerp(-L.rx * 0.75, L.rx * 0.75, k / 9), -L.ry * 0.62 - (k % 2) * 1.2, 2.2 + r() * 0.6]);
    for (let k = 0; k < 10; k++) front.push([(r() - 0.5) * L.rx * 1.3, -L.ry * 0.95 + (r() - 0.5) * 6, big]);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) front.push([s * (L.rx + 0.8), -L.ry * 0.1 + k * 3.2, 2.4]);
    for (let k = 0; k <= 14; k++) {
      const a = Math.PI * 0.85 + (k / 14) * Math.PI * 1.3;
      back.push([Math.cos(a) * (L.rx + 3.2), -L.ry * 0.05 + Math.sin(a) * (L.ry + 3.5), big + 0.6]);
    }
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) back.push([s * (L.rx + 2.6), L.ry * 0.1 + k * 3, 2.8]);
    L.curls = { front, back };
  }
  return L;
}
