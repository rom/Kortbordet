// three.js renderer of a table layout (docs/INTERFACES.md §3).
//
//   const r = createTable3D(el, { cardart, scenes, characters });
//   r.update(layout); r.onPick(fn); r.setScene(id, opts); r.setCharacters(list);
//   r.setTheme({ deck, back, felt }); r.resize(); r.destroy();
//
// World units: 1 logical layout unit = 1 world unit (≈ 1 mm). The logical
// table (1600 × 1000, viewer at y = 1000) is centred on the origin with
// x → +X and y → +Z, table surface at Y = 0. The viewer sits at +Z.

import * as THREE from '../../vendor/three.module.min.js';
import * as cardartFallback from './cardart.js';

const FELT = { cx: 0, cz: 20, rx: 760, rz: 430 }; // matches layout.js FELT (800,520,760,430)
const RAIL = 112;
const CARD_T = 0.5; // card thickness
const HAND_TILT = 0.78; // radians the viewer's hand is tilted toward the camera
const DUR = 0.5; // default tween seconds
const CHAR_H = 700; // character billboard height (world units)
const CHAR_LINE = 0.76; // table-line position in the character canvas (0 top .. 1 bottom)

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const now = () => performance.now() / 1000;
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** True if a WebGL context can be created. */
export function isWebGLAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

// ------------------------------------------------------------ procedural
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function rand(seed) {
  let s = seed | 0;
  return () => {
    let t = (s = (s + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Polished wood grain (tileable horizontally). */
function woodCanvas(base = '#5a2e16', w = 1024, h = 512, seed = 3) {
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  const r = rand(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  // broad colour bands
  for (let i = 0; i < 14; i++) {
    const y = r() * h, bh = 10 + r() * 60;
    const g = ctx.createLinearGradient(0, y - bh, 0, y + bh);
    const a = 0.08 + r() * 0.12;
    const col = r() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,200,140,${a * 0.6})`;
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y - bh, w, bh * 2);
  }
  // fine grain lines
  for (let i = 0; i < 260; i++) {
    let y = r() * h;
    const amp = 1 + r() * 6, f = (1 + r() * 3) / w * Math.PI * 2, ph = r() * 7;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const yy = y + Math.sin(x * f + ph) * amp + Math.sin(x * f * 3.1 + ph * 2) * amp * 0.3;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.lineWidth = 0.5 + r() * 1.4;
    ctx.strokeStyle = r() < 0.75 ? `rgba(30,12,4,${0.08 + r() * 0.22})` : `rgba(255,210,160,${0.05 + r() * 0.1})`;
    ctx.stroke();
  }
  // a few knots / flame figure
  for (let i = 0; i < 4; i++) {
    const x = r() * w, y = r() * h;
    for (let k = 0; k < 7; k++) {
      ctx.beginPath();
      ctx.ellipse(x, y, 6 + k * 7, 2 + k * 2.2, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(30,12,4,${0.18 - k * 0.02})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }
  return c;
}

/** Soft rounded-rect glow sprite (white, tinted by material colour). */
function glowCanvas() {
  const W = 160, H = 208;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#ffffff';
  const x = 24, y = 24, w = W - 48, h = H - 48, r = 10;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  for (let i = 0; i < 3; i++) ctx.fill();
  return c;
}

/** Placeholder backdrop when no scene module is available. */
function placeholderBackdrop(w, h, light = '#ffd9a0') {
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#1b1410');
  g.addColorStop(0.55, '#3a2618');
  g.addColorStop(0.56, '#2a1a10');
  g.addColorStop(1, '#120c08');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // wainscot panels
  ctx.strokeStyle = 'rgba(255,210,150,0.12)';
  ctx.lineWidth = 3;
  for (let x = 20; x < w; x += 140) ctx.strokeRect(x, h * 0.62, 110, h * 0.28);
  // wall lamps
  for (let x = 120; x < w; x += 360) {
    const rg = ctx.createRadialGradient(x, h * 0.3, 2, x, h * 0.3, 160);
    rg.addColorStop(0, light);
    rg.addColorStop(0.08, 'rgba(255,210,150,0.5)');
    rg.addColorStop(1, 'rgba(255,210,150,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x - 160, h * 0.3 - 160, 320, 320);
  }
  return c;
}

/** Placeholder opponent (dark silhouette with rim light). */
function drawPlaceholderCharacter(ctx, x, y, h, t, seat, active) {
  ctx.save();
  const sway = Math.sin(t * 1.3 + seat) * h * 0.01;
  const hue = (seat * 67) % 360;
  ctx.translate(x + sway, y);
  // torso
  const tg = ctx.createLinearGradient(0, -h * 0.6, 0, 0);
  tg.addColorStop(0, `hsl(${hue},30%,32%)`);
  tg.addColorStop(1, `hsl(${hue},30%,18%)`);
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.moveTo(-h * 0.34, h * 0.1);
  ctx.bezierCurveTo(-h * 0.34, -h * 0.42, -h * 0.2, -h * 0.55, 0, -h * 0.56);
  ctx.bezierCurveTo(h * 0.2, -h * 0.55, h * 0.34, -h * 0.42, h * 0.34, h * 0.1);
  ctx.fill();
  // head
  const hg = ctx.createRadialGradient(-h * 0.04, -h * 0.8, h * 0.02, 0, -h * 0.76, h * 0.2);
  hg.addColorStop(0, '#f0c9a2');
  hg.addColorStop(1, '#a87454');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.76, h * 0.14, h * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `hsl(${(hue + 30) % 360},25%,20%)`;
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.86, h * 0.15, h * 0.09, 0, Math.PI, 0);
  ctx.fill();
  // eyes blink
  const blink = (t * 0.7 + seat * 0.37) % 4 < 0.08;
  ctx.fillStyle = '#2a1a12';
  for (const ex of [-0.05, 0.05]) {
    ctx.beginPath();
    ctx.ellipse(ex * h, -h * 0.77, h * 0.014, blink ? h * 0.003 : h * 0.016, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (active) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(255,210,120,0.12)';
    ctx.fillRect(-h, -h * 1.2, h * 2, h * 1.4);
  }
  ctx.restore();
}

function plaqueCanvas(name, score, active) {
  const c = canvas(512, 128);
  const ctx = c.getContext('2d');
  const r = 28;
  ctx.beginPath();
  ctx.moveTo(16 + r, 16);
  ctx.arcTo(496, 16, 496, 112, r);
  ctx.arcTo(496, 112, 16, 112, r);
  ctx.arcTo(16, 112, 16, 16, r);
  ctx.arcTo(16, 16, 496, 16, r);
  ctx.closePath();
  if (active) {
    ctx.shadowColor = 'rgba(255,200,90,0.95)';
    ctx.shadowBlur = 16;
  }
  const g = ctx.createLinearGradient(0, 16, 0, 112);
  g.addColorStop(0, active ? '#3a2a12' : '#22201e');
  g.addColorStop(1, active ? '#1c140a' : '#121110');
  ctx.fillStyle = g;
  ctx.globalAlpha = 0.9;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.lineWidth = 4;
  ctx.strokeStyle = active ? '#f2c45a' : 'rgba(220,190,130,0.6)';
  ctx.stroke();
  ctx.fillStyle = active ? '#ffe7a8' : '#efe6d6';
  ctx.font = '600 46px Inter, "Liberation Sans", Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const sc = score === undefined || score === null ? '' : String(score);
  ctx.fillText(String(name || '').slice(0, 16), 44, 66, sc ? 330 : 420);
  if (sc) {
    ctx.textAlign = 'right';
    ctx.fillStyle = active ? '#f2c45a' : '#d8b878';
    ctx.font = '700 46px Inter, "Liberation Sans", Arial, sans-serif';
    ctx.fillText(sc, 470, 66, 110);
  }
  return c;
}

// --------------------------------------------------------------- renderer
export function createTable3D(el, deps = {}) {
  if (!isWebGLAvailable()) throw new Error('webgl-unavailable');
  const art = deps.cardart && deps.cardart.cardImage ? deps.cardart : cardartFallback;
  const scenesMod = deps.scenes || null;
  const charMod = deps.characters || null;

  const theme = { deck: 'classic', back: 'royal', felt: 'green', indices: 'en' };
  let sceneId = null, sceneOpts = {}, scenePalette = null;

  // ---- renderer / scene / camera
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const cv = renderer.domElement;
  cv.style.display = 'block';
  cv.style.width = '100%';
  cv.style.height = '100%';
  cv.style.touchAction = 'none';
  cv.setAttribute('aria-label', 'card table');
  el.appendChild(cv);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#120c08');
  scene.fog = new THREE.Fog('#120c08', 4200, 9000);
  const camera = new THREE.PerspectiveCamera(38, 1, 10, 20000);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const disposables = new Set();
  const track = (o) => (disposables.add(o), o);

  // ---- lights
  const hemi = new THREE.HemisphereLight('#ffe6c4', '#2a1a10', 0.85);
  scene.add(hemi);
  const key = new THREE.DirectionalLight('#ffe2b8', 1.6);
  key.position.set(-700, 1900, 900);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -1150, right: 1150, top: 900, bottom: -900, near: 500, far: 4500 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.6;
  key.shadow.radius = 4;
  scene.add(key);
  const pool = new THREE.SpotLight('#ffd7a0', 2.2, 0, 0.62, 0.75, 0);
  pool.position.set(0, 2300, 0);
  pool.target.position.set(0, 0, 40);
  scene.add(pool, pool.target);
  const rim = new THREE.DirectionalLight('#9fb8ff', 0.35);
  rim.position.set(900, 700, -1600);
  scene.add(rim);

  // ---- table
  const tableGroup = new THREE.Group();
  scene.add(tableGroup);
  const woodTex = track(new THREE.CanvasTexture(woodCanvas('#6b3519')));
  woodTex.colorSpace = THREE.SRGBColorSpace;
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  woodTex.repeat.set(1 / 700, 1 / 260);
  woodTex.anisotropy = maxAniso;
  const woodMat = track(new THREE.MeshPhysicalMaterial({ map: woodTex, color: '#ffffff', roughness: 0.38, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.25 }));
  const ellipseShape = (rx, rz, hole) => {
    const s = new THREE.Shape();
    s.absellipse(0, 0, rx, rz, 0, Math.PI * 2, false, 0);
    if (hole) {
      const p = new THREE.Path();
      p.absellipse(0, 0, hole[0], hole[1], 0, Math.PI * 2, true, 0);
      s.holes.push(p);
    }
    return s;
  };
  // rail (padded cushion look via generous bevel)
  const railGeo = track(new THREE.ExtrudeGeometry(ellipseShape(FELT.rx + RAIL, FELT.rz + RAIL, [FELT.rx + 6, FELT.rz + 6]), {
    depth: 24, bevelEnabled: true, bevelThickness: 18, bevelSize: 20, bevelSegments: 6, curveSegments: 128,
  }));
  railGeo.rotateX(-Math.PI / 2);
  const rail = new THREE.Mesh(railGeo, woodMat);
  rail.position.set(FELT.cx, -26, FELT.cz);
  rail.castShadow = true;
  rail.receiveShadow = true;
  tableGroup.add(rail);
  // brass inlay ring on the rail
  const inlayGeo = track(new THREE.RingGeometry(0.985, 1, 160, 1));
  inlayGeo.rotateX(-Math.PI / 2);
  const inlayMat = track(new THREE.MeshStandardMaterial({ color: '#d8a64a', metalness: 0.9, roughness: 0.3 }));
  const inlay = new THREE.Mesh(inlayGeo, inlayMat);
  inlay.scale.set(FELT.rx + RAIL * 0.62, 1, FELT.rz + RAIL * 0.62);
  inlay.position.set(FELT.cx, 16.3, FELT.cz);
  tableGroup.add(inlay);
  // felt
  const feltGeo = track(new THREE.ShapeGeometry(ellipseShape(FELT.rx + 20, FELT.rz + 20), 128));
  feltGeo.rotateX(-Math.PI / 2);
  {
    const pos = feltGeo.attributes.position, uv = feltGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + FELT.rx + 20) / (2 * (FELT.rx + 20)), (FELT.rz + 20 - pos.getZ(i)) / (2 * (FELT.rz + 20)));
    uv.needsUpdate = true;
  }
  const feltMat = track(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, metalness: 0 }));
  const felt = new THREE.Mesh(feltGeo, feltMat);
  felt.position.set(FELT.cx, 0, FELT.cz);
  felt.receiveShadow = true;
  tableGroup.add(felt);
  // skirt + pedestal
  const skirtGeo = track(new THREE.CylinderGeometry(1, 0.97, 70, 96, 1, true));
  const skirt = new THREE.Mesh(skirtGeo, woodMat);
  skirt.scale.set(FELT.rx + RAIL - 6, 1, FELT.rz + RAIL - 6);
  skirt.position.set(FELT.cx, -70, FELT.cz);
  skirt.castShadow = true;
  tableGroup.add(skirt);
  const pedGeo = track(new THREE.CylinderGeometry(110, 260, 680, 48));
  const pedMat = track(new THREE.MeshStandardMaterial({ color: '#2a160b', roughness: 0.6 }));
  const ped = new THREE.Mesh(pedGeo, pedMat);
  ped.position.set(0, -440, FELT.cz);
  tableGroup.add(ped);
  // floor
  const floorTexC = canvas(512, 512);
  const floorTex = track(new THREE.CanvasTexture(floorTexC));
  floorTex.colorSpace = THREE.SRGBColorSpace;
  const floorGeo = track(new THREE.CircleGeometry(9000, 64));
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = track(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 }));
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -780;
  floor.receiveShadow = true;
  scene.add(floor);
  function paintFloor(col) {
    const ctx = floorTexC.getContext('2d');
    const g = ctx.createRadialGradient(256, 256, 10, 256, 256, 256);
    g.addColorStop(0, col);
    g.addColorStop(0.35, col);
    g.addColorStop(1, '#050302');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    floorTex.needsUpdate = true;
  }
  paintFloor('#3a2416');

  // ---- backdrop (inside of a cylinder arc behind the table)
  const BD_R = 2500, BD_H = 4000, BD_L = 2.9;
  const bdGeo = track(new THREE.CylinderGeometry(BD_R, BD_R, BD_H, 96, 1, true, Math.PI - BD_L / 2, BD_L));
  const bdCanvas = canvas(1280, 640);
  const bdTex = track(new THREE.CanvasTexture(bdCanvas));
  bdTex.colorSpace = THREE.SRGBColorSpace;
  bdTex.wrapS = THREE.RepeatWrapping;
  bdTex.repeat.x = -1;
  bdTex.offset.x = 1;
  const bdMat = track(new THREE.MeshBasicMaterial({ map: bdTex, side: THREE.BackSide, toneMapped: false, fog: false }));
  const backdrop = new THREE.Mesh(bdGeo, bdMat);
  backdrop.position.set(0, -780 + BD_H / 2 - 1250, 900);
  scene.add(backdrop);
  let liveScene = null, bdNext = 0, bdInterval = 1 / 12;

  // ---- shared card resources
  const cardShape = (() => {
    const w = 1, h = 1.4, r = 0.058;
    const s = new THREE.Shape();
    s.moveTo(-w / 2 + r, -h / 2);
    s.lineTo(w / 2 - r, -h / 2);
    s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    s.lineTo(w / 2, h / 2 - r);
    s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    s.lineTo(-w / 2 + r, h / 2);
    s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    s.lineTo(-w / 2, -h / 2 + r);
    s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    return s;
  })();
  const faceGeo = track(new THREE.ShapeGeometry(cardShape, 5));
  {
    const pos = faceGeo.attributes.position, uv = faceGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) + 0.5, pos.getY(i) / 1.4 + 0.5);
  }
  const backGeo = track(faceGeo.clone());
  faceGeo.rotateX(-Math.PI / 2);
  faceGeo.translate(0, CARD_T / 2, 0);
  backGeo.rotateX(Math.PI / 2);
  backGeo.translate(0, -CARD_T / 2, 0);
  const edgeGeo = track(new THREE.ExtrudeGeometry(cardShape, { depth: CARD_T, bevelEnabled: false, curveSegments: 5 }));
  edgeGeo.rotateX(-Math.PI / 2);
  edgeGeo.translate(0, -CARD_T / 2, 0);
  const hiddenMat = track(new THREE.MeshBasicMaterial({ visible: false }));
  const edgeMat = track(new THREE.MeshStandardMaterial({ color: '#efe9dc', roughness: 0.7 }));
  const glowTex = track(new THREE.CanvasTexture(glowCanvas()));
  glowTex.colorSpace = THREE.SRGBColorSpace;
  const glowGeo = track(new THREE.PlaneGeometry(1.5, 1.5 * 1.3));
  glowGeo.rotateX(-Math.PI / 2);
  const zoneGeo = track(new THREE.PlaneGeometry(1, 1));
  zoneGeo.rotateX(-Math.PI / 2);

  // texture caches
  let texW = 320;
  const faceTex = new Map(); // `${card}|${deck}|${indices}|${w}` → Texture
  const backTex = new Map();
  function makeTex(img) {
    const t = new THREE.CanvasTexture(img);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }
  function getFace(card) {
    const k = `${card}|${theme.deck}|${theme.indices}|${texW}`;
    let t = faceTex.get(k);
    if (!t) {
      t = makeTex(art.cardImage(card, { deck: theme.deck, w: texW, indices: theme.indices }));
      faceTex.set(k, t);
    }
    return t;
  }
  function getBack() {
    const k = `${theme.back}|${texW}`;
    let t = backTex.get(k);
    if (!t) {
      t = makeTex(art.backImage(theme.back, { w: texW }));
      backTex.set(k, t);
    }
    return t;
  }
  function purgeTextures() {
    for (const t of faceTex.values()) t.dispose();
    for (const t of backTex.values()) t.dispose();
    faceTex.clear();
    backTex.clear();
  }

  // ---- card objects
  const cards = new Map(); // key → entry
  const dying = new Set();
  const pickables = []; // meshes for raycasting
  const cardRoot = new THREE.Group();
  scene.add(cardRoot);

  function newEntry(c) {
    const g = new THREE.Group();
    g.rotation.order = 'XYZ';
    const faceMat = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0, alphaTest: 0.5, color: '#ffffff' });
    const backMat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0, alphaTest: 0.5, map: getBack() });
    const face = new THREE.Mesh(faceGeo, faceMat);
    const back = new THREE.Mesh(backGeo, backMat);
    const edge = new THREE.Mesh(edgeGeo, [hiddenMat, edgeMat]);
    for (const m of [face, back, edge]) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.key = c.key;
      pickables.push(m);
    }
    edge.receiveShadow = false;
    const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, color: '#ffd36b', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.position.y = -CARD_T * 0.6 - 0.2;
    glow.renderOrder = -1;
    glow.visible = false;
    g.add(glow, edge, back, face);
    cardRoot.add(g);
    return {
      key: c.key, g, face, back, edge, glow, faceMat, backMat, glowMat,
      card: null, data: c,
      cur: null, from: null, to: null, t0: 0, dur: DUR, arc: 0,
      dim: 0, dimTo: 0, glowA: 0, glowTo: 0, glowCol: new THREE.Color('#ffd36b'),
      opacity: 1, removing: false, hover: 0,
    };
  }

  function setCardFace(e, card) {
    if (e.card === card) return;
    e.card = card;
    if (card) {
      e.faceMat.map = getFace(card);
      e.faceMat.needsUpdate = true;
    }
    e.face.visible = !!card;
  }

  function disposeEntry(e) {
    cardRoot.remove(e.g);
    for (const m of [e.face, e.back, e.edge]) {
      const i = pickables.indexOf(m);
      if (i >= 0) pickables.splice(i, 1);
    }
    e.faceMat.dispose();
    e.backMat.dispose();
    e.glowMat.dispose();
  }

  // layout → world pose
  let viewerSeat = 0;
  let stockPos = { x: 800, y: 470 };
  function isHand(c) {
    return /^hand/.test(c.zone || '') && c.seat === viewerSeat;
  }
  function poseFor(c, extraLift = 0) {
    const flip = c.faceUp ? 0 : Math.PI;
    if (isHand(c)) {
      // tilt toward the camera around the hand line; the layout's y offset
      // (selection / arc) moves the card along the tilted plane
      const d = 905 - c.y; // + = up the plane
      const along = d + extraLift;
      const h = c.h || (c.w || 100) * 1.4;
      const sa = Math.sin(HAND_TILT), ca = Math.cos(HAND_TILT);
      const order = (c.index || 0) * 0.9 + 2;
      return {
        x: c.x - 800,
        y: (h / 2) * sa + 34 + along * sa + order * ca,
        z: 905 - 500 - 10 - along * ca + order * sa,
        rx: HAND_TILT, ry: -(c.rot || 0), rz: flip, s: 1,
        w: c.w, h,
      };
    }
    const lift = (c.index || 0) * 0.55 + ((c.z || 0) % 200) * 0.02 + 0.6 + extraLift * 0.6 + (c.selected ? 10 : 0);
    return { x: c.x - 800, y: lift, z: c.y - 500, rx: 0, ry: -(c.rot || 0), rz: flip, s: 1, w: c.w, h: c.h || c.w * 1.4 };
  }

  function apply(e, p) {
    e.g.position.set(p.x, p.y, p.z);
    e.g.rotation.set(p.rx, p.ry, p.rz);
    const w = p.w || 90, h = p.h || w * 1.4;
    e.g.scale.set(w * p.s, 1, (h / 1.4) * p.s);
  }

  // ---- update(layout)
  let lastLayout = null;
  function update(layout) {
    if (!layout) return;
    lastLayout = layout;
    const vs = (layout.seats || []).find((s) => s.viewer);
    viewerSeat = vs ? vs.seat : 0;
    const st = (layout.zones || []).find((z) => /stock|shoe|deck|pond/.test(z.id));
    if (st) stockPos = { x: st.x, y: st.y };
    const t = now();
    const seen = new Set();
    let born = 0;
    for (const c of layout.cards || []) {
      seen.add(c.key);
      let e = cards.get(c.key);
      const target = poseFor(c);
      if (!e) {
        // revive a card that is flying away under the same key
        for (const d of dying) if (d.key === c.key) { e = d; dying.delete(d); e.removing = false; e.opacity = 1; break; }
      }
      if (!e) {
        e = newEntry(c);
        cards.set(c.key, e);
        const sp = c.spawn || stockPos;
        const start = { ...target, x: (sp.x ?? 800) - 800, y: 40, z: (sp.y ?? 500) - 500, rz: Math.PI, ry: target.ry + 0.4, s: 0.85 };
        e.cur = start;
        e.from = { ...start };
        e.to = target;
        e.t0 = t + Math.min(0.9, born * 0.045);
        e.dur = 0.55;
        e.arc = 70;
        born++;
        apply(e, start);
      } else {
        cards.set(c.key, e);
        const moved = Math.hypot(target.x - e.cur.x, target.z - e.cur.z);
        const changed = moved > 0.5 || Math.abs(target.y - e.cur.y) > 0.5 || Math.abs(wrapAngle(target.ry - e.cur.ry)) > 0.002 ||
          Math.abs(target.rz - e.cur.rz) > 0.01 || Math.abs(target.rx - e.cur.rx) > 0.01 || Math.abs((target.w || 0) - (e.cur.w || 0)) > 0.5;
        if (changed) {
          e.from = { ...e.cur };
          e.to = target;
          e.t0 = t;
          e.dur = clamp(0.32 + moved / 2400, 0.32, 0.7);
          e.arc = Math.abs(target.rz - e.cur.rz) > 0.1 ? 55 : Math.min(60, moved * 0.08);
        } else e.to = target;
      }
      e.data = c;
      setCardFace(e, c.card || null);
      e.dimTo = c.dim ? 1 : 0;
    }
    for (const [k, e] of cards) {
      if (seen.has(k)) continue;
      cards.delete(k);
      e.removing = true;
      e.from = { ...e.cur };
      e.to = { ...e.cur, y: e.cur.y + 60, s: 0.9 };
      e.t0 = t;
      e.dur = 0.45;
      e.arc = 0;
      dying.add(e);
    }
    syncZones(layout.zones || []);
    syncSeats(layout.seats || []);
  }

  // ---- zones (clickable hit areas)
  const zoneObjs = new Map();
  function syncZones(zones) {
    const keep = new Set();
    for (const z of zones) {
      if (!z.clickable) continue;
      keep.add(z.id);
      let o = zoneObjs.get(z.id);
      if (!o) {
        const mat = new THREE.MeshBasicMaterial({ map: glowTex, color: '#8fe0ff', transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
        o = new THREE.Mesh(zoneGeo, mat);
        o.userData.zone = z.id;
        o.renderOrder = -1;
        scene.add(o);
        zoneObjs.set(z.id, o);
      }
      o.position.set(z.x - 800, 0.4, z.y - 500);
      o.rotation.y = -(z.rot || 0);
      o.scale.set((z.w || 100) * 1.35, 1, (z.h || 100) * 1.35);
    }
    for (const [id, o] of zoneObjs) {
      if (keep.has(id)) continue;
      scene.remove(o);
      o.material.dispose();
      zoneObjs.delete(id);
    }
  }

  // ---- characters & seat plaques
  const seatObjs = new Map(); // seat → { mesh, ctx, tex, plaque, character, ... }
  let charList = [];
  function setCharacters(list) {
    charList = (list || []).map((x) => {
      let ch = x.character;
      if (typeof ch === 'string' && charMod && charMod.createCharacter) {
        try { ch = charMod.createCharacter(ch); } catch { ch = null; }
      }
      return { seat: x.seat, character: ch && typeof ch.draw === 'function' ? ch : null };
    });
    for (const o of seatObjs.values()) o.character = (charList.find((c) => c.seat === o.seat) || {}).character || null;
  }
  function seatObj(seat) {
    let o = seatObjs.get(seat);
    if (o) return o;
    const cw = 512, ch = 640;
    const c = canvas(cw, ch);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, toneMapped: false, fog: false });
    const geo = new THREE.PlaneGeometry(CHAR_H * (cw / ch), CHAR_H);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 1;
    scene.add(mesh);
    const pc = canvas(512, 128);
    const ptex = new THREE.CanvasTexture(pc);
    ptex.colorSpace = THREE.SRGBColorSpace;
    const pmat = new THREE.SpriteMaterial({ map: ptex, transparent: true, depthWrite: false, toneMapped: false, fog: false });
    const plaque = new THREE.Sprite(pmat);
    plaque.scale.set(250, 62.5, 1);
    plaque.renderOrder = 3;
    scene.add(plaque);
    o = { seat, c, ctx: c.getContext('2d'), tex, mat, geo, mesh, plaque, pmat, ptex, character: (charList.find((x) => x.seat === seat) || {}).character || null, info: null, plaqueKey: '', frame: 0 };
    seatObjs.set(seat, o);
    return o;
  }
  function syncSeats(seats) {
    const keep = new Set();
    for (const s of seats) {
      if (s.viewer) continue;
      keep.add(s.seat);
      const o = seatObj(s.seat);
      o.info = s;
      // push the character out behind the rail
      const dx = s.x - 800, dz = s.y - 520;
      const len = Math.hypot(dx / FELT.rx, dz / FELT.rz) || 1;
      const ex = dx / len, ez = dz / len; // point on the felt ellipse
      const nx = ex / (FELT.rx * FELT.rx), nz = ez / (FELT.rz * FELT.rz);
      const nl = Math.hypot(nx, nz) || 1;
      const out = RAIL + 60 + 60 * Math.abs(nz / nl);
      o.base = { x: ex + (nx / nl) * out, z: ez + FELT.cz + (nz / nl) * out };
      o.mesh.position.set(o.base.x, 8 + (CHAR_LINE - 0.5) * CHAR_H, o.base.z);
      o.plaque.position.set(ex + (nx / nl) * (RAIL * 0.55), 48, ez + FELT.cz + (nz / nl) * (RAIL * 0.55));
      const pk = `${s.name}|${s.score}|${s.active}`;
      if (pk !== o.plaqueKey) {
        o.plaqueKey = pk;
        const img = plaqueCanvas(s.name || `#${s.seat + 1}`, s.score, s.active);
        const ctx = o.ptex.image.getContext('2d');
        ctx.clearRect(0, 0, 512, 128);
        ctx.drawImage(img, 0, 0);
        o.ptex.needsUpdate = true;
      }
      o.plaque.visible = showPlaques;
      if (!o.character && charMod && charMod.createCharacter && s.characterId) {
        try { o.character = charMod.createCharacter(s.characterId); } catch { /* placeholder */ }
      }
    }
    for (const [seat, o] of seatObjs) {
      if (keep.has(seat)) continue;
      scene.remove(o.mesh, o.plaque);
      o.tex.dispose(); o.mat.dispose(); o.geo.dispose(); o.ptex.dispose(); o.pmat.dispose();
      seatObjs.delete(seat);
    }
  }
  let showPlaques = true;

  function drawSeat(o, t, dt) {
    const { ctx, c } = o;
    ctx.clearRect(0, 0, c.width, c.height);
    const x = c.width / 2, y = c.height * CHAR_LINE, h = c.height * 0.6;
    const active = !!(o.info && o.info.active);
    if (active) {
      const g = ctx.createRadialGradient(x, y - h * 0.5, h * 0.1, x, y - h * 0.5, h * 0.75);
      g.addColorStop(0, 'rgba(255,214,120,0.35)');
      g.addColorStop(1, 'rgba(255,214,120,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, c.width, c.height);
    }
    if (o.character) {
      try {
        if (o.character.update) o.character.update(dt);
        o.character.draw(ctx, x, y, h, { pose: 'seated', t, facing: o.base && o.base.x > 0 ? -1 : 1, highlight: active, alpha: o.info && o.info.out ? 0.45 : 1 });
      } catch (err) {
        o.character = null;
        console.warn('character draw failed', err);
      }
    } else drawPlaceholderCharacter(ctx, x, y, h, t, o.seat, active);
    o.tex.needsUpdate = true;
  }

  // ---- scene / theme
  function paintBackdrop(t) {
    const ctx = bdCanvas.getContext('2d');
    if (liveScene) {
      try {
        liveScene.draw(ctx, bdCanvas.width, bdCanvas.height, t, { x: camState.yaw * 0.6, y: camState.pitch * 0.3, zoom: 1 });
        if (liveScene.drawFront && sceneOpts.front) liveScene.drawFront(ctx, bdCanvas.width, bdCanvas.height, t, { x: camState.yaw * 0.6, y: 0, zoom: 1 });
      } catch (err) {
        console.warn('scene draw failed', err);
        liveScene = null;
      }
    }
    bdTex.needsUpdate = true;
  }
  function setScene(id, opts = {}) {
    sceneId = id;
    sceneOpts = opts || {};
    liveScene = null;
    scenePalette = null;
    const w = bdCanvas.width, h = bdCanvas.height;
    const ctx = bdCanvas.getContext('2d');
    let done = false;
    if (scenesMod) {
      try {
        if (opts.live !== false && scenesMod.createScene) {
          liveScene = scenesMod.createScene(id, { boss: !!opts.boss, seed: opts.seed || 1 });
          scenePalette = liveScene.palette || null;
          for (let i = 0; i < 20; i++) liveScene.update && liveScene.update(0.1);
          paintBackdrop(2);
          done = true;
        } else if (scenesMod.sceneTexture) {
          const img = scenesMod.sceneTexture(id, w, h, { boss: !!opts.boss, seed: opts.seed || 1 });
          ctx.drawImage(img, 0, 0, w, h);
          if (scenesMod.scenePalette) scenePalette = scenesMod.scenePalette(id, !!opts.boss);
          done = true;
        }
      } catch (err) {
        console.warn('scene failed', err);
        liveScene = null;
      }
    }
    if (!done) ctx.drawImage(placeholderBackdrop(w, h), 0, 0);
    bdTex.needsUpdate = true;
    // palette → lighting, wood, fog
    const pal = scenePalette || { rail: '#5a2e16', light: '#ffd9a0', felt: '#1e6a42' };
    const light = new THREE.Color(pal.light || '#ffd9a0');
    key.color.copy(light).lerp(new THREE.Color('#ffffff'), 0.35);
    pool.color.copy(light);
    hemi.color.copy(light).lerp(new THREE.Color('#ffffff'), 0.5);
    woodMat.color.set(pal.rail || '#5a2e16').lerp(new THREE.Color('#ffffff'), 0.25).multiplyScalar(1.6);
    const fogCol = new THREE.Color(pal.rail || '#2a1a10').multiplyScalar(0.25);
    scene.fog.color.copy(fogCol);
    scene.background.copy(fogCol);
    paintFloor('#' + new THREE.Color(pal.rail || '#3a2416').multiplyScalar(0.7).getHexString());
    if (opts.boss) {
      hemi.intensity = 0.6;
      pool.color.set('#ff9a8a');
    } else hemi.intensity = 0.85;
    if (theme.felt === 'auto' || theme.felt === 'scene') paintFelt();
  }

  let feltKey = '';
  function paintFelt() {
    const f = theme.felt === 'auto' || theme.felt === 'scene' ? (scenePalette && scenePalette.felt) || 'green' : theme.felt;
    const W = 2048, H = Math.round((2048 * (FELT.rz + 20)) / (FELT.rx + 20));
    const k = `${f}|${W}`;
    if (k === feltKey) return;
    feltKey = k;
    const base = art.feltImage(f, W, H, { vignette: 0.42 });
    const c = canvas(W, H);
    const ctx = c.getContext('2d');
    ctx.drawImage(base, 0, 0);
    // printed ring line, like a casino layout
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(W / (2 * (FELT.rx + 20)), H / (2 * (FELT.rz + 20)));
    for (const [d, a, lw] of [[150, 0.22, 3], [162, 0.12, 1.5]]) {
      ctx.beginPath();
      ctx.ellipse(0, 0, FELT.rx - d, FELT.rz - d * 0.8, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,236,190,${a})`;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
    ctx.font = '600 34px Georgia, "Liberation Serif", serif';
    ctx.fillStyle = 'rgba(255,236,190,0.10)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('K O R T B O R D E T', 0, -FELT.rz + 210);
    ctx.restore();
    if (feltMat.map) feltMat.map.dispose();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    feltMat.map = tex;
    feltMat.needsUpdate = true;
  }

  function setTheme(t = {}) {
    const deckChanged = (t.deck && t.deck !== theme.deck) || (t.indices && t.indices !== theme.indices);
    const backChanged = t.back && t.back !== theme.back;
    Object.assign(theme, Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined && v !== null)));
    if (t.felt) paintFelt();
    if (deckChanged || backChanged) refreshCardTextures();
    if (t.plaques !== undefined) {
      showPlaques = !!t.plaques;
      for (const o of seatObjs.values()) o.plaque.visible = showPlaques;
    }
  }
  function refreshCardTextures() {
    for (const e of [...cards.values(), ...dying]) {
      const c = e.card;
      e.card = undefined;
      setCardFace(e, c);
      e.backMat.map = getBack();
      e.backMat.needsUpdate = true;
    }
  }

  // ---- camera control
  const camState = { yaw: 0, pitch: 0, zoom: 1, tyaw: 0, tpitch: 0, tzoom: 1, lastInput: 0 };
  let baseEl = 0.62, baseDist = 1700, lookAhead = 200;
  const target = new THREE.Vector3(0, 0, 70);
  function fitCamera() {
    const w = el.clientWidth || 800, h = el.clientHeight || 600;
    const aspect = w / h;
    camera.aspect = aspect;
    // portrait screens look more from above so the table uses the height
    const p = clamp((1.35 - aspect) / 0.8, 0, 1);
    camera.fov = lerp(36, 46, p);
    baseEl = lerp(0.74, 1.05, p);
    const vt = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const hfov = 2 * Math.atan(vt * aspect);
    const halfW = lerp(930, 640, p);
    const fitW = halfW / Math.tan(hfov / 2) + 160;
    const fitH = (1590 * Math.tan(THREE.MathUtils.degToRad(18))) / vt;
    baseDist = clamp(Math.max(fitW, p > 0 ? 0 : fitH), 1250, 4800);
    target.set(0, 0, lerp(150, 170, p));
    lookAhead = lerp(230, 1000, p);
    camera.updateProjectionMatrix();
  }
  function placeCamera(t) {
    const drift = reduceMotion ? 0 : 1;
    const yaw = camState.yaw + Math.sin(t * 0.11) * 0.012 * drift;
    const el2 = clamp(baseEl + camState.pitch + Math.sin(t * 0.07) * 0.006 * drift, 0.3, 1.35);
    const d = baseDist * camState.zoom;
    camera.position.set(target.x + Math.sin(yaw) * Math.cos(el2) * d, target.y + Math.sin(el2) * d, target.z + Math.cos(yaw) * Math.cos(el2) * d);
    camera.lookAt(target.x, target.y, target.z - lookAhead);
  }
  const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- input & picking
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pickFns = [];
  let hoverKey = null, hoverZone = null;
  const pointers = new Map();
  let drag = null;
  function setNdc(ev) {
    const r = cv.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  }
  function hit(ev) {
    setNdc(ev);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(pickables, false);
    for (const h of hits) {
      const k = h.object.userData.key;
      const e = cards.get(k);
      if (e && !e.removing) return { kind: 'card', key: k, zone: e.data.zone, index: e.data.index, e };
    }
    const zh = ray.intersectObjects([...zoneObjs.values()], false);
    if (zh.length) return { kind: 'zone', key: zh[0].object.userData.zone, zone: zh[0].object.userData.zone };
    return null;
  }
  function onMove(ev) {
    if (pointers.has(ev.pointerId)) pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (drag && drag.id === ev.pointerId) {
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 8) drag.moved = true;
      if (drag.moved && orbitEnabled) {
        if (pointers.size >= 2) {
          const ps = [...pointers.values()];
          const dist = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y);
          if (drag.pinch) camState.tzoom = clamp(drag.zoom * (drag.pinch / dist), 0.7, 1.35);
          else { drag.pinch = dist; drag.zoom = camState.tzoom; }
        } else {
          camState.tyaw = clamp(drag.yaw - dx * 0.0035, -0.42, 0.42);
          camState.tpitch = clamp(drag.pitch + dy * 0.0025, -0.25, 0.3);
        }
        camState.lastInput = now();
      }
      return;
    }
    if (ev.pointerType === 'touch') return;
    const h = hit(ev);
    hoverKey = h && h.kind === 'card' ? h.key : null;
    hoverZone = h && h.kind === 'zone' ? h.key : null;
    const clickable = h && (h.kind === 'zone' || (h.e && h.e.data.playable));
    cv.style.cursor = clickable ? 'pointer' : drag ? 'grabbing' : 'default';
  }
  function onDown(ev) {
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (!drag) {
      drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, yaw: camState.tyaw, pitch: camState.tpitch, moved: false };
      try { cv.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
    }
  }
  function onUp(ev) {
    pointers.delete(ev.pointerId);
    if (!drag || drag.id !== ev.pointerId) return;
    const wasDrag = drag.moved;
    drag = null;
    if (wasDrag) return;
    const h = hit(ev);
    if (ev.pointerType === 'touch') hoverKey = h && h.kind === 'card' ? h.key : null;
    if (!h) return;
    const out = h.kind === 'card' ? { kind: 'card', key: h.key, zone: h.zone, index: h.index } : { kind: 'zone', key: h.key, zone: h.zone };
    for (const fn of pickFns) {
      try { fn(out); } catch (err) { console.error(err); }
    }
  }
  function onLeave() {
    hoverKey = hoverZone = null;
  }
  function onWheel(ev) {
    if (!orbitEnabled) return;
    ev.preventDefault();
    camState.tzoom = clamp(camState.tzoom * (1 + Math.sign(ev.deltaY) * 0.06), 0.7, 1.35);
    camState.lastInput = now();
  }
  function onDbl() {
    camState.tyaw = camState.tpitch = 0;
    camState.tzoom = 1;
  }
  let orbitEnabled = true;
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onUp);
  cv.addEventListener('pointerleave', onLeave);
  cv.addEventListener('wheel', onWheel, { passive: false });
  cv.addEventListener('dblclick', onDbl);

  // ---- resize
  let texWDirty = false;
  function resize() {
    const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    fitCamera();
    // card texture resolution follows the drawing buffer height
    const want = clamp(Math.round((h * renderer.getPixelRatio()) / 3.4 / 64) * 64, 192, 512);
    if (Math.abs(want - texW) / texW > 0.3) {
      texW = want;
      texWDirty = true;
    }
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;
  if (ro) ro.observe(el);
  else window.addEventListener('resize', resize);
  resize();
  texWDirty = false;
  paintFelt();
  setScene('club', { live: false });

  // ---- animation loop
  let raf = 0, last = now(), frame = 0, running = true;
  const tmpCol = new THREE.Color();
  function step(e, t, dt) {
    // tween
    let p;
    if (e.to && e.from) {
      const k = e.dur > 0 ? clamp((t - e.t0) / e.dur, 0, 1) : 1;
      if (t < e.t0) p = e.from;
      else {
        const s = ease(k);
        const f = e.from, to = e.to;
        p = {
          x: lerp(f.x, to.x, s), y: lerp(f.y, to.y, s) + Math.sin(Math.PI * k) * e.arc, z: lerp(f.z, to.z, s),
          rx: lerp(f.rx, to.rx, s), ry: f.ry + wrapAngle(to.ry - f.ry) * s, rz: lerp(f.rz, to.rz, easeOut(k)),
          s: lerp(f.s ?? 1, to.s ?? 1, s), w: lerp(f.w || to.w, to.w, s), h: lerp(f.h || to.h, to.h, s),
        };
        if (k >= 1) e.from = null;
      }
    } else p = e.to;
    e.cur = { ...p };
    // hover / selection lift (not part of the tweened base pose)
    const d = e.data || {};
    const hovering = hoverKey === e.key && d.playable && !e.removing;
    e.hover = lerp(e.hover, hovering ? 1 : 0, 1 - Math.exp(-dt * 14));
    const shown = { ...p };
    if (e.hover > 0.001) {
      if (isHand(d)) {
        const L = 22 * e.hover;
        shown.y += L * Math.sin(HAND_TILT);
        shown.z -= L * Math.cos(HAND_TILT);
      } else shown.y += 16 * e.hover;
    }
    apply(e, shown);
    // dim
    e.dim = lerp(e.dim, e.dimTo, 1 - Math.exp(-dt * 8));
    const v = 1 - e.dim * 0.5;
    e.faceMat.color.setRGB(v, v, v);
    e.backMat.color.setRGB(v, v, v);
    // glow: highlight (gold), playable (soft cyan pulse), hover (bright)
    let a = 0;
    if (d.highlight) {
      a = 0.75 + Math.sin(t * 3) * 0.15;
      tmpCol.set('#ffcf5a');
    } else if (d.playable) {
      a = (reduceMotion ? 0.28 : 0.2 + (Math.sin(t * 2.4) * 0.5 + 0.5) * 0.18) + e.hover * 0.55;
      tmpCol.set('#9ee6ff');
    }
    if (d.selected) {
      a = Math.max(a, 0.8);
      tmpCol.set('#b6ff9e');
    }
    e.glowA = lerp(e.glowA, a, 1 - Math.exp(-dt * 10));
    e.glowMat.color.copy(tmpCol);
    e.glowMat.opacity = e.glowA * e.opacity;
    e.glow.visible = e.glowA > 0.01;
    // removal fade
    if (e.removing) {
      const k = clamp((t - e.t0) / e.dur, 0, 1);
      e.opacity = 1 - k;
      for (const m of [e.faceMat, e.backMat]) {
        m.transparent = true;
        m.opacity = e.opacity;
        m.alphaTest = 0.01;
      }
      if (k >= 1) {
        dying.delete(e);
        disposeEntry(e);
      }
    }
  }

  function loop() {
    raf = requestAnimationFrame(loop);
    if (!running) return;
    const t = now();
    const dt = Math.min(0.1, t - last);
    last = t;
    frame++;
    if (texWDirty) {
      texWDirty = false;
      purgeTextures();
      refreshCardTextures();
    }
    // camera easing; drift back to centre after a while
    if (!drag && t - camState.lastInput > 6) {
      camState.tyaw *= 1 - Math.min(1, dt * 0.6);
      camState.tpitch *= 1 - Math.min(1, dt * 0.6);
    }
    const kk = 1 - Math.exp(-dt * 8);
    camState.yaw = lerp(camState.yaw, camState.tyaw, kk);
    camState.pitch = lerp(camState.pitch, camState.tpitch, kk);
    camState.zoom = lerp(camState.zoom, camState.tzoom, kk);
    placeCamera(t);
    for (const e of cards.values()) step(e, t, dt);
    for (const e of [...dying]) step(e, t, dt);
    // zones pulse
    for (const [id, o] of zoneObjs) o.material.opacity = (hoverZone === id ? 0.6 : 0.18 + (Math.sin(t * 2.2) * 0.5 + 0.5) * 0.14);
    // characters: billboard (yaw only) + redraw every other frame
    for (const o of seatObjs.values()) {
      o.mesh.rotation.y = Math.atan2(camera.position.x - o.mesh.position.x, camera.position.z - o.mesh.position.z);
      if ((frame + o.seat) % 2 === 0) drawSeat(o, t, dt * 2);
    }
    // live backdrop at a low rate
    if (liveScene && t >= bdNext) {
      bdNext = t + bdInterval;
      try { liveScene.update && liveScene.update(bdInterval); } catch { /* ignore */ }
      paintBackdrop(t);
    }
    renderer.render(scene, camera);
  }
  function onVis() {
    running = !document.hidden;
    last = now();
  }
  document.addEventListener('visibilitychange', onVis);
  raf = requestAnimationFrame(loop);

  // ---- destroy
  function destroy() {
    cancelAnimationFrame(raf);
    running = false;
    document.removeEventListener('visibilitychange', onVis);
    if (ro) ro.disconnect();
    else window.removeEventListener('resize', resize);
    cv.removeEventListener('pointermove', onMove);
    cv.removeEventListener('pointerdown', onDown);
    cv.removeEventListener('pointerup', onUp);
    cv.removeEventListener('pointercancel', onUp);
    cv.removeEventListener('pointerleave', onLeave);
    cv.removeEventListener('wheel', onWheel);
    cv.removeEventListener('dblclick', onDbl);
    for (const e of [...cards.values(), ...dying]) disposeEntry(e);
    cards.clear();
    dying.clear();
    syncZones([]);
    syncSeats([]);
    purgeTextures();
    if (feltMat.map) feltMat.map.dispose();
    for (const d of disposables) d.dispose && d.dispose();
    renderer.dispose();
    if (renderer.forceContextLoss) renderer.forceContextLoss();
    cv.remove();
    pickFns.length = 0;
  }

  return {
    update,
    onPick(fn) {
      if (typeof fn === 'function') pickFns.push(fn);
      return () => {
        const i = pickFns.indexOf(fn);
        if (i >= 0) pickFns.splice(i, 1);
      };
    },
    setScene,
    setCharacters,
    setTheme,
    resize,
    destroy,
    /** Enable/disable mouse/touch orbiting (picking still works). */
    setOrbit(on) {
      orbitEnabled = !!on;
      if (!on) camState.tyaw = camState.tpitch = 0;
    },
    /** Reset the camera to the default view. */
    resetView: onDbl,
    get canvas() {
      return cv;
    },
    get layout() {
      return lastLayout;
    },
  };
}
