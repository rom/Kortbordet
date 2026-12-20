import { playCinematic, KINDS } from '../js/art/cinema/index.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const SCENES = ['club', 'garden', 'cafe', 'gameroom', 'livingroom', 'beach', 'woods', 'jungle', 'lounge'];
SCENES.forEach((s) => $('scene').append(new Option(s, s)));
if (params.get('lang')) $('lang').value = params.get('lang');
if (params.get('scene')) $('scene').value = params.get('scene');
if (params.has('clean')) document.body.classList.add('clean');

const DATA = {
  intro: () => ({}),
  level: () => ({ level: 12, sceneId: $('scene').value, opponents: ['lisa', 'pierre', 'aisha'], boss: false,
    gameName: $('lang').value === 'sv' ? 'Hjärter' : 'Hearts',
    objective: $('lang').value === 'sv' ? 'Få minst poäng – undvik hjärter och spaderdam' : 'Score the fewest points – avoid hearts and the queen of spades' }),
  boss: () => ({ level: +(params.get('level') || 10), sceneId: params.get('scene') || undefined }),
  victory: () => ({ level: 12, sceneId: $('scene').value, opponents: ['lisa', 'pierre', 'aisha'] }),
  defeat: () => ({ level: 12, sceneId: $('scene').value, opponents: ['sofia'] }),
  levelup: () => ({ level: 13, xp: 1340, stamina: 42, strength: 37, gain: { xp: 220, stamina: 4, strength: 3 } }),
  finale: () => ({}),
};
let current = null;
function play(kind) {
  if (current) current.skip();
  const t0 = performance.now();
  $('log').textContent = 'playing ' + kind;
  current = playCinematic($('stage'), kind, DATA[kind](), {
    lang: $('lang').value,
    onDone: (r) => { $('log').textContent = `${kind} done (${((performance.now() - t0) / 1000).toFixed(1)} s${r.skipped ? ', skipped' : ''})`; window.__done = kind; },
  });
}
for (const k of KINDS) {
  const b = document.createElement('button');
  b.textContent = k;
  b.addEventListener('click', () => play(k));
  $('buttons').append(b);
}
window.__play = play;
if (params.get('kind')) play(params.get('kind'));
