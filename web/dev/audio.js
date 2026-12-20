// Audio preview page (dev only). Plain module, CSP-safe (no inline code).
import { audio, SFX_NAMES, SCENES } from '../js/audio/index.js';

const css = `
body{font:15px/1.4 system-ui,sans-serif;background:#13201a;color:#eee;margin:0;padding:16px 24px}
h1{margin:.2em 0;color:#f4d27a}h2{font-size:1.05em;color:#9fd3b0;margin:1.2em 0 .4em}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:6px}
button{background:#24463a;color:#fff;border:1px solid #3d7a62;border-radius:8px;padding:7px 12px;cursor:pointer;font:inherit}
button:hover{background:#2f5d4c}button.on{background:#c9a13a;color:#111;border-color:#f4d27a}
button.boss{border-color:#c0392b}button.mega{border-color:#e056fd}
#now{margin:10px 0;color:#f4d27a;min-height:1.4em}canvas{width:100%;max-width:900px;background:#0b130f;border-radius:6px}
pre{background:#0b130f;padding:8px;border-radius:6px;white-space:pre-wrap}label{display:flex;gap:4px;align-items:center}`;
try { const sh = new CSSStyleSheet(); sh.replaceSync(css); document.adoptedStyleSheets = [sh]; } catch (e) { /* old browser */ }

const $ = (id) => document.getElementById(id);
const seed = () => Number($('seed').value) || 0;
let activeBtn = null;

function btn(parent, label, onClick, cls) {
  const b = document.createElement('button');
  b.textContent = label;
  if (cls) b.className = cls;
  b.addEventListener('click', () => { audio.unlock(); onClick(b); });
  parent.appendChild(b);
  return b;
}
function play(spec, b) {
  audio.music(spec);
  if (activeBtn) activeBtn.classList.remove('on');
  activeBtn = b; if (b) b.classList.add('on');
  const d = audio.describe(spec);
  $('now').textContent = d ? `▶ ${spec.kind}${spec.level ? ' ' + spec.level : ''}${spec.scene ? ' @' + spec.scene : ''} — ${d.title} — ${d.meter}/4, ${d.form.join(' ')} — ${Object.entries(d.instruments).filter(([, v]) => v).map(([k, v]) => k + ':' + v).join(', ')}` : '';
}

for (const s of SCENES) { const o = document.createElement('option'); o.value = s; o.textContent = s; $('scene').appendChild(o); }

btn($('themes'), 'Menu', (b) => play({ kind: 'menu' }, b));
btn($('themes'), 'Demo', (b) => play({ kind: 'demo' }, b));
btn($('themes'), 'Victory', (b) => play({ kind: 'victory' }, b));
for (const L of [10, 20, 30]) btn($('themes'), 'Boss ' + L, (b) => play({ kind: 'boss', level: L, scene: $('scene').value || SCENES[(L - 1) % 9], seed: seed() }, b), 'boss');
btn($('themes'), 'Mega boss (40)', (b) => play({ kind: 'mega', level: 40, seed: seed() }, b), 'mega');

for (const s of SCENES) btn($('scenes'), s, (b) => play({ kind: 'level', scene: s, level: 1, seed: seed() }, b));

for (let L = 1; L <= 40; L++) {
  const boss = L % 10 === 0;
  btn($('levels'), (boss ? '★ ' : '') + 'Level ' + L, (b) => {
    const scene = $('scene').value || SCENES[(L - 1) % 9];
    play({ kind: L === 40 ? 'mega' : boss ? 'boss' : 'level', scene, level: L, seed: seed() }, b);
  }, boss ? (L === 40 ? 'mega' : 'boss') : '');
}

for (const n of SFX_NAMES) btn($('sfx'), n, () => audio.sfx(n));

$('unlock').addEventListener('click', () => { const ok = audio.unlock(); $('unlock').textContent = ok ? 'Audio unlocked ✓' : 'Web Audio unavailable'; });
$('stop').addEventListener('click', () => { audio.stopMusic(1.5); if (activeBtn) activeBtn.classList.remove('on'); $('now').textContent = 'Stopped'; });
$('mute').addEventListener('change', (e) => audio.setMuted(e.target.checked));
$('vmusic').addEventListener('input', (e) => audio.setVolume({ music: Number(e.target.value) }));
$('vsfx').addEventListener('input', (e) => audio.setVolume({ sfx: Number(e.target.value) }));

/** Render offline and report peak / RMS per spec. */
async function measure(spec, seconds) {
  const buf = await audio.renderOffline(spec, seconds);
  if (!buf) return { spec, error: 'no OfflineAudioContext' };
  let peak = 0, sum = 0, n = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) { const x = Math.abs(d[i]); if (x > peak) peak = x; sum += d[i] * d[i]; n++; }
  }
  return { spec, peak: +peak.toFixed(4), rms: +Math.sqrt(sum / n).toFixed(4) };
}
async function check() {
  const specs = [
    [{ kind: 'menu' }, 6], [{ kind: 'level', scene: 'club', level: 3, seed: 1 }, 6], [{ kind: 'level', scene: 'beach', level: 8, seed: 1 }, 6],
    [{ kind: 'level', scene: 'gameroom', level: 12, seed: 1 }, 5], [{ kind: 'boss', level: 20, scene: 'woods', seed: 1 }, 5],
    [{ kind: 'mega', level: 40, seed: 1 }, 5], [{ kind: 'victory' }, 5], [{ sfx: 'shuffle' }, 2], [{ sfx: 'boss' }, 3], [{ sfx: 'applause' }, 3],
  ];
  const out = [];
  for (const [s, sec] of specs) out.push(await measure(s, sec));
  $('checkout').textContent = out.map((r) => JSON.stringify(r)).join('\n');
  return out;
}
$('check').addEventListener('click', check);

// scope
const cv = $('scope'), g = cv.getContext('2d');
let data = null;
function draw() {
  requestAnimationFrame(draw);
  const an = audio.analyser();
  g.fillStyle = '#0b130f'; g.fillRect(0, 0, cv.width, cv.height);
  if (!an) return;
  if (!data || data.length !== an.fftSize) data = new Float32Array(an.fftSize);
  an.getFloatTimeDomainData(data);
  g.strokeStyle = '#f4d27a'; g.lineWidth = 2; g.beginPath();
  for (let i = 0; i < data.length; i++) { const x = (i / data.length) * cv.width, y = cv.height / 2 - data[i] * cv.height * 0.45; i ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.stroke();
  if (audio.nowPlaying) { g.fillStyle = '#9fd3b0'; g.font = '12px sans-serif'; g.fillText('bar ' + audio.nowPlaying.bar, 8, 14); }
}
draw();

// hooks for automated tests
window.__audioPreview = { audio, SFX_NAMES, SCENES, measure, check, play };
