import { ROSTER, createCharacter, quote, portrait, MOODS, GESTURES, SITUATIONS } from '../js/art/characters/index.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const canvas = $('grid');
const ctx = canvas.getContext('2d');
MOODS.forEach((m) => $('mood').append(new Option(m, m)));
for (const g of GESTURES) {
  const b = document.createElement('button');
  b.textContent = g;
  b.addEventListener('click', () => chars.forEach((c) => c.ch.gesture(g)));
  $('gestures').append(b);
}
for (const k of ['pose', 'mood', 'cards', 'cols', 'lang']) if (params.get(k)) $(k).value = params.get(k);
if (params.get('only')) $('only').value = params.get('only');

let chars = [];
function build() {
  const f = $('only').value.trim();
  chars = ROSTER.filter((d) => !f || f.split(',').includes(d.id)).map((d) => ({ d, ch: createCharacter(d.id) }));
  chars.forEach(({ ch }) => ch.setMood($('mood').value));
  if (params.get('gesture')) chars.forEach(({ ch }) => ch.gesture(params.get('gesture')));
  if (params.get('say')) chars.forEach(({ ch }) => ch.say(quote(ch.id, params.get('say'), $('lang').value)));
}
build();
$('only').addEventListener('change', build);
$('mood').addEventListener('change', () => chars.forEach(({ ch }) => ch.setMood($('mood').value)));
$('say').addEventListener('click', () => chars.forEach(({ ch }) => ch.say(quote(ch.id, SITUATIONS[Math.floor(Math.random() * SITUATIONS.length)], $('lang').value))));
let mouse = null;
canvas.addEventListener('mousemove', (e) => { const r = canvas.getBoundingClientRect(); mouse = [e.clientX - r.left, e.clientY - r.top]; });
$('look').addEventListener('click', () => { if (mouse) chars.forEach(({ ch }) => ch.lookAt(...mouse)); });

function portraits() {
  const box = $('portraits');
  box.textContent = '';
  for (const d of ROSTER) box.append(portrait(d.id, 96, $('mood').value));
}
if (!params.has('noportraits')) portraits();

let last = performance.now(), acc = 0, frames = 0, drawMs = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const dpr = window.devicePixelRatio || 1;
  const cols = Math.max(1, +$('cols').value || 6);
  const W = canvas.clientWidth;
  const cw = W / cols;
  const pose = $('pose').value;
  const ch = pose === 'seated' ? cw * 0.95 : cw * 1.25;
  const rows = Math.ceil(chars.length / cols);
  const H = rows * ch;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); canvas.style.height = H + 'px';
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const t0 = performance.now();
  chars.forEach(({ d, ch: c }, i) => {
    const x = (i % cols) * cw + cw / 2;
    const y0 = Math.floor(i / cols) * ch;
    const bg = ctx.createLinearGradient(0, y0, 0, y0 + ch);
    bg.addColorStop(0, '#2a3040'); bg.addColorStop(1, '#1a1e28');
    ctx.fillStyle = bg; ctx.fillRect(x - cw / 2 + 2, y0 + 2, cw - 4, ch - 4);
    c.update(dt);
    const zoom = +params.get('zoom') || 1;
    ctx.save(); ctx.beginPath(); ctx.rect(x - cw / 2 + 2, y0 + 2, cw - 4, ch - 4); ctx.clip();
    const h = (pose === 'seated' ? ch * 0.52 : ch * 0.46) * zoom;
    const y = (pose === 'seated' ? y0 + ch * 0.78 : y0 + ch * 0.95) + (zoom - 1) * h * 0.42;
    c.draw(ctx, x, y, h, { pose, cards: +$('cards').value, facing: pose === 'walk' ? 1 : 1 });
    if (pose === 'seated') {
      const g = ctx.createLinearGradient(0, y, 0, y0 + ch);
      g.addColorStop(0, '#6a3a1e'); g.addColorStop(0.15, '#3a1e0e'); g.addColorStop(0.2, '#1f5a34'); g.addColorStop(1, '#123a20');
      ctx.fillStyle = g; ctx.fillRect(x - cw / 2 + 2, y, cw - 4, y0 + ch - y - 2);
    }
    ctx.restore();
    ctx.fillStyle = '#fff'; ctx.font = `600 ${Math.max(10, cw * 0.055)}px system-ui`; ctx.textAlign = 'center';
    ctx.fillText(`${d.name}${d.boss ? ' ★' + d.boss : ''}  (${d.scene}, t${d.tier})`, x, y0 + ch - 8);
  });
  drawMs += performance.now() - t0;
  frames++; acc += dt;
  if (acc > 1) { $('fps').textContent = `${Math.round(frames / acc)} fps · ${(drawMs / frames).toFixed(1)} ms/frame for ${chars.length}`; window.__perf = drawMs / frames; acc = 0; frames = 0; drawMs = 0; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__ready = true;
