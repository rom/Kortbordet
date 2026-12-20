// Dev preview for web/js/art/scenes. URL params: scene, boss, w, h, t (freeze time),
// camx, zoom, table, front, clean.
import { SCENES, SCENE_NAMES, createScene } from '../js/art/scenes/index.js';

const q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const canvas = $('c');
const ctx = canvas.getContext('2d');
let sceneId = q.get('scene') || 'club';
let boss = q.get('boss') === '1';
let showFront = q.get('front') !== '0';
let showTable = q.get('table') === '1';
let autoPan = false;
let res = q.get('w') ? [Number(q.get('w')), Number(q.get('h'))] : null;
const freezeT = q.has('t') ? Number(q.get('t')) : null;
if (q.get('clean') === '1') document.body.classList.add('clean');
$('camx').value = q.get('camx') || 0;
$('zoom').value = q.get('zoom') || 1;
let scene = createScene(sceneId, { boss, seed: 7 });

const RES = [['Fit', null], ['Phone', [390, 844]], ['Phone L', [844, 390]], ['Tablet', [1024, 768]], ['1080p', [1920, 1080]], ['4K', [3840, 2160]]];

function rebuild() {
  scene = createScene(sceneId, { boss, seed: 7 });
  document.querySelectorAll('#sceneBtns button').forEach((b) => b.classList.toggle('on', b.dataset.id === sceneId));
  $('boss').classList.toggle('on', boss);
}
for (const id of SCENES) {
  const b = document.createElement('button');
  b.textContent = SCENE_NAMES[id].en; b.dataset.id = id;
  b.addEventListener('click', () => { sceneId = id; rebuild(); });
  $('sceneBtns').appendChild(b);
}
for (const [name, r] of RES) {
  const b = document.createElement('button');
  b.textContent = name;
  b.addEventListener('click', () => { res = r; resize(); });
  $('resBtns').appendChild(b);
}
$('boss').addEventListener('click', () => { boss = !boss; rebuild(); });
$('front').addEventListener('click', (e) => { showFront = !showFront; e.target.classList.toggle('on', showFront); });
$('table').addEventListener('click', (e) => { showTable = !showTable; e.target.classList.toggle('on', showTable); });
$('auto').addEventListener('click', (e) => { autoPan = !autoPan; e.target.classList.toggle('on', autoPan); });
$('front').classList.toggle('on', showFront);
$('table').classList.toggle('on', showTable);

let W = 0, H = 0, dpr = 1;
function resize() {
  const vw = innerWidth, vh = innerHeight;
  let w = vw, h = vh;
  if (res) { w = res[0]; h = res[1]; }
  const fit = Math.min(1, vw / w, vh / h);
  W = w; H = h;
  dpr = q.has('w') ? 1 : Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  canvas.style.width = w * fit + 'px'; canvas.style.height = h * fit + 'px';
}
addEventListener('resize', resize);
resize();
rebuild();

function drawTable(w, h, pal) {
  // rough stand-in for the real table so composition can be judged
  const cx = w / 2, cy = h * 0.78, rx = Math.min(w * 0.46, h * 0.95), ry = h * 0.42;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.beginPath(); ctx.ellipse(cx, cy + ry * 0.1, rx * 1.04, ry * 1.04, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = pal.rail;
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createRadialGradient(cx, cy - ry * 0.3, 0, cx, cy, rx * 0.95);
  g.addColorStop(0, pal.felt); g.addColorStop(1, '#000');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.92, ry * 0.86, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = pal.felt;
  ctx.globalAlpha = 0.7;
  ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.8, ry * 0.7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = pal.text; ctx.font = `${Math.round(h * 0.03)}px Georgia`; ctx.textAlign = 'center';
  ctx.fillText('felt / rail / accent / text', cx, cy);
  ctx.fillStyle = pal.accent; ctx.fillRect(cx - 40, cy + 14, 80, 6);
}

let last = performance.now(), frames = 0, fpsT = 0, fps = 0;
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  frames++; fpsT += dt; if (fpsT > 0.5) { fps = frames / fpsT; frames = 0; fpsT = 0; }
  scene.update(freezeT != null ? 0 : dt);
  const t = freezeT != null ? freezeT : now / 1000;
  let camx = Number($('camx').value);
  if (autoPan) { camx = Math.sin(now / 2000); $('camx').value = camx; }
  const cam = { x: camx, y: 0, zoom: Number($('zoom').value) };
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const t0 = performance.now();
  scene.draw(ctx, W, H, t, cam);
  if (showTable) drawTable(W, H, scene.palette);
  if (showFront && scene.drawFront) scene.drawFront(ctx, W, H, t, cam);
  const ms = performance.now() - t0;
  $('info').textContent = `${sceneId}${boss ? ' (boss)' : ''}  ${W}×${H}@${dpr}  ${fps.toFixed(0)} fps  draw ${ms.toFixed(1)} ms`;
  window.__frames = (window.__frames || 0) + 1;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
