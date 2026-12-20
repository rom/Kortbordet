// Character instance: animation rig (moods, blinking, saccades, lip sync,
// gestures, walk cycle, boss particles) + frame assembly from the painters.

import { clamp, lerp, smooth, approach, rgba, shade, makeCanvas, rrect, wrapText, prng } from './util.js';
import { buildLook } from './look.js';
import * as H from './head.js';
import * as B from './body.js';

const TAU = Math.PI * 2;
const LEG = 88; // body units from hip line to the floor (standing / walk)

export const MOODS = {
  neutral: { eyeOpen: 1, browRaise: 0, browAngle: 0, browAsym: 0, smile: 0.12, open: 0, width: 1, round: 0, asym: 0, blush: 0, tilt: 0, gy: 0, eyeAsym: 0, pupil: 1 },
  happy: { eyeOpen: 0.82, browRaise: 0.55, browAngle: 0.15, browAsym: 0, smile: 1, open: 0.38, width: 1.15, round: 0, asym: 0, blush: 0.7, tilt: 0.05, gy: 0, eyeAsym: 0, pupil: 1.1 },
  sad: { eyeOpen: 0.72, browRaise: 0.3, browAngle: 1.1, browAsym: 0, smile: -0.8, open: 0, width: 0.85, round: 0, asym: 0, blush: 0.1, tilt: -0.06, gy: 0.55, eyeAsym: 0, pupil: 1.15 },
  angry: { eyeOpen: 0.95, browRaise: -0.7, browAngle: -1.2, browAsym: 0, smile: -0.65, open: 0.22, width: 1.0, round: 0, asym: 0, blush: 0.6, tilt: 0, gy: 0, eyeAsym: 0, pupil: 0.8 },
  smug: { eyeOpen: 0.62, browRaise: 0.15, browAngle: -0.2, browAsym: 0.55, smile: 0.62, open: 0, width: 1.05, round: 0, asym: 0.9, blush: 0.2, tilt: 0.09, gy: 0.1, eyeAsym: 0.15, pupil: 0.9 },
  surprised: { eyeOpen: 1.32, browRaise: 1.3, browAngle: 0.3, browAsym: 0, smile: 0, open: 0.85, width: 0.62, round: 0.8, asym: 0, blush: 0.25, tilt: -0.03, gy: 0, eyeAsym: 0, pupil: 0.8 },
  thinking: { eyeOpen: 0.85, browRaise: 0.35, browAngle: 0.2, browAsym: 0.6, smile: -0.15, open: 0, width: 0.75, round: 0.3, asym: -0.5, blush: 0, tilt: 0.07, gy: -0.55, eyeAsym: 0, pupil: 1 },
};
export const MOOD_IDS = Object.keys(MOODS);

// Gesture key tracks: [t (0..1), x, y, handPose] for hands, [t, v] for scalars.
const GESTURES = {
  play: { dur: 1.05, mood: null, R: [[0, 9, -24, 'hold'], [0.3, 13, -42, 'card'], [0.58, 3, 0, 'card'], [0.7, 3, 1, 'open'], [1, 9, -18, 'rest']], lean: [[0, 0], [0.58, 0.06], [1, 0]], bob: [[0, 0], [0.58, 2.5], [1, 0]], gy: [[0, 0.3], [0.6, 0.8], [1, 0]] },
  draw: { dur: 1.05, mood: null, R: [[0, 10, -20, 'rest'], [0.35, 30, 2, 'open'], [0.5, 30, 2, 'card'], [0.85, 10, -26, 'card'], [1, 9, -22, 'hold']], lean: [[0, 0], [0.4, 0.04], [1, 0]], turn: [[0, 0], [0.4, 0.45], [1, 0]], gy: [[0, 0], [0.4, 0.6], [1, 0]] },
  win: { dur: 1.9, mood: 'happy', L: [[0, -26, -96, 'fist'], [0.3, -33, -108, 'fist'], [0.5, -28, -98, 'fist'], [0.7, -33, -108, 'fist'], [1, -28, -98, 'fist']], R: [[0, 26, -96, 'fist'], [0.3, 33, -108, 'fist'], [0.5, 28, -98, 'fist'], [0.7, 33, -108, 'fist'], [1, 28, -98, 'fist']], bob: [[0, 0], [0.2, -3], [0.35, 0], [0.5, -3], [0.65, 0], [0.8, -2], [1, 0]], tilt: [[0, 0], [0.3, -0.08], [1, 0]], lean: [[0, 0], [0.3, -0.05], [1, 0]] },
  lose: { dur: 1.9, mood: 'sad', R: [[0, 6, -88, 'open'], [0.5, 4, -90, 'open'], [1, 6, -88, 'open']], nod: [[0, 0], [0.3, 3.5], [1, 3]], lean: [[0, 0], [0.4, 0.05], [1, 0.04]], bob: [[0, 0], [0.4, 2.5], [1, 2]], tilt: [[0, 0], [0.5, -0.1], [1, -0.08]] },
  wave: { dur: 1.7, mood: 'happy', R: [[0, 30, -88, 'open'], [0.2, 38, -96, 'open'], [0.35, 27, -94, 'open'], [0.5, 38, -96, 'open'], [0.65, 27, -94, 'open'], [0.8, 38, -96, 'open'], [1, 32, -90, 'open']], tilt: [[0, 0], [0.3, 0.07], [1, 0.05]] },
  shuffle: { dur: 1.9, mood: null, shuffle: true, L: [[0, -9, -26, 'hold'], [0.25, -11, -24, 'hold'], [0.5, -8, -27, 'hold'], [0.75, -11, -24, 'hold'], [1, -9, -26, 'hold']], R: [[0, 9, -26, 'hold'], [0.25, 11, -24, 'hold'], [0.5, 8, -27, 'hold'], [0.75, 11, -24, 'hold'], [1, 9, -26, 'hold']], gy: [[0, 0.6], [1, 0.6]] },
  think: { dur: 2.4, mood: 'thinking', R: [[0, 5, -60, 'chin'], [0.5, 6, -61, 'chin'], [1, 5, -60, 'chin']], tilt: [[0, 0], [0.4, -0.08], [1, -0.06]], turn: [[0, 0], [0.4, 0.25], [1, 0.2]] },
  cheer: { dur: 1.6, mood: 'happy', L: [[0, -30, -100, 'open'], [0.25, -36, -106, 'open'], [0.5, -28, -102, 'open'], [0.75, -36, -106, 'open'], [1, -30, -100, 'open']], R: [[0, 30, -100, 'open'], [0.25, 28, -102, 'open'], [0.5, 36, -106, 'open'], [0.75, 28, -102, 'open'], [1, 30, -100, 'open']], bob: [[0, 0], [0.25, -3], [0.5, 0], [0.75, -3], [1, 0]] },
  slam: { dur: 1.15, mood: 'angry', slam: 0.5, R: [[0, 14, -50, 'fist'], [0.3, 22, -90, 'fist'], [0.48, 6, 2, 'fist'], [0.75, 6, 2, 'fist'], [1, 10, -10, 'fist']], lean: [[0, 0], [0.3, -0.05], [0.5, 0.09], [1, 0]], bob: [[0, 0], [0.3, -2], [0.5, 3], [1, 0]] },
};
export const GESTURE_IDS = Object.keys(GESTURES);

function sample(track, t) {
  if (t <= track[0][0]) return track[0];
  for (let i = 0; i < track.length - 1; i++) {
    const a = track[i], b = track[i + 1];
    if (t <= b[0]) {
      const u = smooth((t - a[0]) / (b[0] - a[0] || 1));
      const out = [t];
      for (let k = 1; k < a.length; k++) out.push(typeof a[k] === 'number' ? lerp(a[k], b[k], u) : (u < 0.5 ? a[k] : b[k]));
      return out;
    }
  }
  return track[track.length - 1];
}

const VOWELS = 'aeiyäæAEIYÄ';
const ROUND = 'ouåöwOUÅÖW';
const CLOSED = 'mbpMBP';

class LayerCache {
  constructor() { this.m = new Map(); }
  draw(c, key, px, bounds, fn, dx = 0, dy = 0) {
    const q = Math.min(24, Math.pow(2, Math.round(Math.log2(Math.max(0.05, px)) * 8) / 8));
    let e = this.m.get(key);
    if (!e || e.q !== q) {
      const [x0, y0, x1, y1] = bounds;
      const w = Math.max(1, Math.ceil((x1 - x0) * q)), h = Math.max(1, Math.ceil((y1 - y0) * q));
      const cv = e && e.cv.width === w && e.cv.height === h ? e.cv : makeCanvas(w, h);
      const g = cv.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      g.setTransform(q, 0, 0, q, -x0 * q, -y0 * q);
      fn(g);
      e = { cv, q, x0, y0, w: w / q, h: h / q };
      this.m.set(key, e);
    }
    c.drawImage(e.cv, e.x0 + dx, e.y0 + dy, e.w, e.h);
  }
}

export class Character {
  constructor(def) {
    this.id = def.id;
    this.def = def;
    this.L = buildLook(def);
    const r = prng(this.L.seed + 3);
    this.rnd = r;
    this.time = r() * 100;
    this.phase = r() * TAU;
    this.cache = new LayerCache();
    this.mood = 'neutral'; this.moodTimer = 0;
    this.cur = { ...MOODS.neutral };
    this.blinkT = 1 + r() * 3; this.blinkP = -1; this.blink = 0;
    this.gaze = { x: 0, y: 0 }; this.gazeT = { x: 0, y: 0 }; this.saccT = 0.5;
    this.turn = 0; this.look = null;
    this.gest = null; this.speech = null;
    this.talkOpen = 0; this.talkRound = 0;
    this.particles = [];
    this.slamFx = 0;
    this.last = null;
    this.walkPhase = 0;
    this._lastDraw = -1;
  }

  // ───────────────────────── public API
  setMood(mood, seconds) {
    if (!MOODS[mood]) mood = 'neutral';
    this.mood = mood;
    this.moodTimer = seconds > 0 ? seconds : 0;
  }
  gesture(name) {
    const g = GESTURES[name];
    if (!g) return;
    this.gest = { name, g, t: 0 };
    if (g.mood && (this.mood === 'neutral' || this.moodTimer > 0)) this.setMood(g.mood, g.dur + 0.8);
  }
  say(text, seconds) {
    text = String(text ?? '');
    if (!text) { this.speech = null; return; }
    const dur = seconds > 0 ? seconds : clamp(1.4 + text.length * 0.065, 2.2, 9);
    this.speech = { text, t: 0, dur };
  }
  lookAt(x, y) {
    if (x == null) { this.look = null; return; }
    this.look = { x, y, t: 3 };
  }
  /** Snap all smoothed values to their targets (used for stills / portraits). */
  snap() {
    Object.assign(this.cur, MOODS[this.mood]);
    this.gaze = { x: 0, y: this.cur.gy * 0.5 };
    this.blink = 0;
    this.turn = 0;
  }

  update(dt) {
    dt = clamp(dt || 0, 0, 0.1);
    this.time += dt;
    const r = this.rnd;
    if (this.moodTimer > 0) { this.moodTimer -= dt; if (this.moodTimer <= 0) { this.moodTimer = 0; this.mood = 'neutral'; } }
    const T = MOODS[this.mood];
    for (const k in T) this.cur[k] = approach(this.cur[k], T[k], 7, dt);
    // blink
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blinkP = 0; this.blinkT = 1.6 + r() * 4.2; if (r() < 0.15) this.blinkT = 0.3; }
    if (this.blinkP >= 0) {
      this.blinkP += dt / 0.16;
      this.blink = this.blinkP < 0.5 ? this.blinkP * 2 : Math.max(0, 2 - this.blinkP * 2);
      if (this.blinkP >= 1) { this.blinkP = -1; this.blink = 0; }
    }
    // gaze: lookAt target or idle saccades
    if (this.look && this.last) {
      this.look.t -= dt;
      const { x, y, h } = this.last;
      this.gazeT.x = clamp((this.look.x - x) / (h * 1.4), -1, 1);
      this.gazeT.y = clamp((this.look.y - (y - h * 0.8)) / (h * 1.6), -0.8, 0.8);
      if (this.look.t <= 0) this.look = null;
    } else {
      this.saccT -= dt;
      if (this.saccT <= 0) {
        this.saccT = 0.4 + r() * 2.4;
        this.gazeT.x = (r() - 0.5) * (r() < 0.3 ? 1.2 : 0.5);
        this.gazeT.y = (r() - 0.5) * 0.4;
      }
    }
    this.gaze.x = approach(this.gaze.x, this.gazeT.x, 28, dt);
    this.gaze.y = approach(this.gaze.y, this.gazeT.y, 28, dt);
    // speech / lip sync
    let to = 0, tr = 0;
    if (this.speech) {
      const s = this.speech;
      s.t += dt;
      const reveal = clamp(s.t / (s.dur * 0.62), 0, 1);
      if (reveal < 1) {
        const i = Math.floor(reveal * s.text.length);
        const ch = s.text[i] || ' ';
        const wob = 0.75 + 0.25 * Math.sin(s.t * 31);
        if (VOWELS.includes(ch)) to = 0.62 * wob;
        else if (ROUND.includes(ch)) { to = 0.5 * wob; tr = 0.9; }
        else if (CLOSED.includes(ch)) to = 0;
        else if (/[\s.,!?…]/.test(ch)) to = 0.05;
        else to = 0.26 * wob;
      }
      if (s.t >= s.dur) this.speech = null;
    }
    this.talkOpen = approach(this.talkOpen, to, 30, dt);
    this.talkRound = approach(this.talkRound, tr, 20, dt);
    // gesture
    if (this.gest) { this.gest.t += dt; if (this.gest.t >= this.gest.g.dur) this.gest = null; }
    // head turn
    let gTurn = 0;
    if (this.gest?.g.turn) gTurn = sample(this.gest.g.turn, this.gest.t / this.gest.g.dur)[1] * this.gestW();
    const idleTurn = Math.sin(this.time * 0.37 + this.phase) * 0.07 + Math.sin(this.time * 0.11) * 0.06;
    this.turn = approach(this.turn, clamp(this.gaze.x * 0.4 + idleTurn + gTurn + this.extraTurn, -0.8, 0.8), 5, dt);
    this.slamFx = Math.max(0, this.slamFx - dt * 2.2);
    if (this.gest?.g.slam && !this.gest.slammed && this.gest.t / this.gest.g.dur >= this.gest.g.slam) { this.gest.slammed = true; this.slamFx = 1; }
    this.updateParticles(dt);
  }
  get extraTurn() { return this._extraTurn || 0; }

  gestW() {
    if (!this.gest) return 0;
    const d = this.gest.g.dur, t = this.gest.t;
    return smooth(t / (d * 0.18)) * smooth((d - t) / (d * 0.2));
  }

  updateParticles(dt) {
    const L = this.L;
    if (!L.particles) return;
    const r = this.rnd, ps = this.particles;
    const rate = { suits: 3, wisps: 7, bubbles: 4, cards: 5 }[L.particles] || 3;
    this._acc = (this._acc || 0) + dt * rate;
    while (this._acc > 1) {
      this._acc -= 1;
      if (ps.length > 60) break;
      if (L.particles === 'suits') ps.push({ x: (r() - 0.5) * 80, y: -10 - r() * 50, vx: (r() - 0.5) * 4, vy: -7 - r() * 6, life: 0, max: 2.5 + r() * 1.5, g: '♠♥♦♣'[Math.floor(r() * 4)], s: 4 + r() * 4, rot: (r() - 0.5) * 0.6 });
      else if (L.particles === 'wisps') ps.push({ x: (r() - 0.5) * 70, y: -r() * 30, vx: (r() - 0.5) * 3, vy: -6 - r() * 5, life: 0, max: 2.6 + r() * 1.4, s: 4 + r() * 6, spark: r() < 0.35 });
      else if (L.particles === 'bubbles') ps.push({ x: (r() - 0.5) * 80, y: 10 - r() * 20, vx: 0, vy: -9 - r() * 8, life: 0, max: 3 + r() * 2, s: 1 + r() * 2.6, ph: r() * TAU });
      else ps.push({ x: (r() - 0.5) * 90, y: -r() * 100, vx: 0, vy: -3 - r() * 3, life: 0, max: 1.2 + r(), s: 0.6 + r() * 1.2, spark: true });
    }
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life += dt;
      if (p.life >= p.max) { ps.splice(i, 1); continue; }
      p.x += p.vx * dt + (p.ph != null ? Math.sin(p.life * 3 + p.ph) * 0.15 : 0);
      p.y += p.vy * dt;
    }
  }

  // ───────────────────────── pose
  pose(opts) {
    const L = this.L, cur = this.cur, t = this.time;
    const pose = opts.pose || 'seated';
    const cards = opts.cards | 0;
    const breath = Math.sin(t * TAU / 3.8 + this.phase);
    const P = {
      t, pose, breath, cards,
      sway: Math.sin(t * 0.5 + this.phase) * 0.7,
      lean: 0, bob: 0, tilt: cur.tilt + Math.sin(t * 0.7 + this.phase) * 0.018, nod: 0,
      T: this.turn,
      eyeOpen: cur.eyeOpen, blink: this.blink, eyeAsym: cur.eyeAsym, pupil: cur.pupil,
      gx: this.gaze.x, gy: clamp(this.gaze.y + cur.gy, -1, 1),
      browRaise: cur.browRaise + (this.speech ? Math.sin(t * 7) * 0.12 : 0), browAngle: cur.browAngle, browAsym: cur.browAsym,
      mouth: { smile: cur.smile, open: Math.max(cur.open * (this.speech ? 0.4 : 1), this.talkOpen), width: cur.width, round: Math.max(cur.round, this.talkRound), asym: cur.asym },
      blush: cur.blush, angerFlush: this.mood === 'angry',
      glow: L.glowEyes ? 0.55 + 0.35 * Math.sin(t * 2.2) + (this.mood === 'angry' || this.mood === 'smug' ? 0.3 : 0) : 0,
      walk: pose === 'walk' ? (opts.t != null ? opts.t * 2 * Math.PI * 1.1 : t * TAU * 1.1) : null,
      shuffle: false,
    };
    // hands
    let hl, hr;
    const W = L.W;
    if (pose === 'seated') {
      if (cards > 0) { hl = { x: -7, y: -21, pose: 'hold' }; hr = { x: 7, y: -21, pose: 'hold' }; }
      else { hl = { x: -13, y: -4, pose: 'rest' }; hr = { x: 13, y: -4, pose: 'rest' }; }
    } else if (pose === 'walk') {
      const s = Math.sin(P.walk);
      hl = { x: -(W + 1) + s * 7, y: -3 - Math.abs(s) * 2, pose: 'rest' };
      hr = { x: W + 1 - s * 7, y: -3 - Math.abs(s) * 2, pose: 'rest' };
      P.bob = -Math.abs(Math.cos(P.walk)) * 1.8;
    } else {
      hl = { x: -(W + 1.5), y: -1 + breath * 0.3, pose: 'rest' };
      hr = { x: W + 1.5, y: -1 + breath * 0.3, pose: 'rest' };
      if (cards > 0) { hl = { x: -7, y: -21, pose: 'hold' }; hr = { x: 7, y: -21, pose: 'hold' }; }
    }
    // gesture blend
    if (this.gest) {
      const g = this.gest.g, u = this.gest.t / g.dur, w = this.gestW();
      const mixHand = (base, track) => {
        if (!track) return base;
        const s = sample(track, u);
        return { x: lerp(base.x, s[1], w), y: lerp(base.y, s[2], w), pose: w > 0.45 ? s[3] : base.pose };
      };
      hl = mixHand(hl, g.L); hr = mixHand(hr, g.R);
      for (const k of ['lean', 'bob', 'tilt', 'nod']) if (g[k]) P[k] += sample(g[k], u)[1] * w;
      if (g.gy) P.gy = lerp(P.gy, sample(g.gy, u)[1], w);
      if (g.shuffle && w > 0.4) P.shuffle = true;
    }
    if (this.slamFx > 0) P.bob += this.slamFx * 1.2 * Math.sin(this.slamFx * 30);
    P.hl = hl; P.hr = hr;
    return P;
  }

  // ───────────────────────── draw
  draw(c, x, y, h, opts = {}) {
    const L = this.L;
    if (this._autoUpdate) { const now = performance.now() / 1000; if (this._lastDraw > 0) this.update(now - this._lastDraw); this._lastDraw = now; }
    const pose = opts.pose || 'seated';
    const facing = opts.facing === -1 ? -1 : 1;
    const u = (h / 100) * L.scale;
    this.last = { x, y, h };
    if (pose === 'walk') this._extraTurn = 0.55; else this._extraTurn = 0;
    const P = this.pose(opts);
    const m = c.getTransform();
    const px = Math.hypot(m.a, m.b) * u;

    c.save();
    if (opts.alpha != null && opts.alpha < 1) c.globalAlpha *= clamp(opts.alpha, 0, 1);
    c.translate(x, y);
    c.scale(u * facing, u);
    if (pose !== 'seated') c.translate(0, -LEG);
    // whole-body motion
    c.translate(P.sway, P.bob);
    c.rotate(P.lean);

    if (opts.highlight) this.drawHighlight(c, opts.highlight === true ? L.accent : opts.highlight, P);
    if (L.aura) this.drawAura(c, P);
    if (L.particles === 'cards') this.drawOrbit(c, P, false);
    if (L.cape) B.drawCape(c, L, P, pose === 'seated' ? B.TORSO_BOT : LEG);
    if (L.prop === 'orb' && pose === 'seated') this.drawOrb(c, P, true);

    const headCY = L.HY - P.breath * 0.4 + P.nod;
    const pivotY = L.HY + 16;
    const fx = P.T * L.rx * 0.3;
    const headXf = () => {
      c.translate(P.T * 1.6, headCY - L.HY);
      c.translate(0, pivotY); c.rotate(P.tilt); c.translate(0, L.HY - pivotY);
    };
    // hair back
    c.save(); headXf();
    this.cache.draw(c, 'hairBack', px, H.hairBounds(L), (g) => H.drawHairBack(g, L), -P.T * L.rx * 0.08, 0);
    c.restore();

    if (pose !== 'seated') B.drawLegs(c, L, P);

    // neck
    c.save();
    c.translate(P.T * 0.8, 0);
    B.limb(c, 0, L.HY + 10, L.neckW, 0, L.shY - 2, L.neckW + 0.8, L.skin, 0.04, -0.12);
    const ny = headCY + L.ry * 0.9;
    const ng = c.createLinearGradient(0, ny, 0, ny + 6);
    ng.addColorStop(0, rgba(L.skinDD, 0.55)); ng.addColorStop(1, rgba(L.skinDD, 0));
    c.fillStyle = ng; c.fillRect(-L.neckW - 1, ny, L.neckW * 2 + 2, 6);
    c.restore();

    // torso (cached) with breathing
    c.save();
    c.translate(0, B.TORSO_BOT);
    c.scale(1 + P.breath * 0.006, 1 + P.breath * 0.011);
    c.translate(0, -B.TORSO_BOT);
    this.cache.draw(c, 'torso', px, B.torsoBounds(L), (g) => B.drawTorso(g, L));
    c.restore();

    // head
    c.save(); headXf();
    this.drawFace(c, P, fx, px);
    c.restore();

    // arms, hands, cards
    this.drawArms(c, P, px);
    if (L.prop) this.drawProp(c, P, pose);
    if (L.particles === 'cards') this.drawOrbit(c, P, true);
    if (L.particles) this.drawParticles(c, P);
    if (this.slamFx > 0) this.drawSlam(c, P);
    c.restore();

    if (this.speech) this.drawBubble(c, x, y + (pose === 'seated' ? 0 : -LEG * u) + (L.headTop - 6) * u, h, P);
  }

  drawFace(c, P, fx, px) {
    const L = this.L, T = P.T;
    H.drawEars(c, L, T);
    H.drawSkull(c, L, T, P);
    H.drawSkinDetail(c, L, P, fx);
    const ex = L.rx * 0.42, ey = -L.ry * 0.02, ew = L.age === 0 ? 6.0 : 5.6;
    const eL = -ex * (1 - Math.max(0, T) * 0.25) + fx, eR = ex * (1 - Math.max(0, -T) * 0.25) + fx;
    const sqL = 1 - Math.max(0, T) * 0.35, sqR = 1 - Math.max(0, -T) * 0.35;
    if (L.glasses !== 'sunglasses') {
      H.drawEye(c, L, P, eL, ey, ew, -1, sqL);
      H.drawEye(c, L, P, eR, ey, ew, 1, sqR);
    }
    H.drawBrow(c, L, P, eL, ey - 5.0, ew * sqL, -1);
    H.drawBrow(c, L, P, eR, ey - 5.0, ew * sqR, 1);
    H.drawNose(c, L, fx * 1.25, T);
    const fb = H.facialBounds(L);
    if (L.facial !== 'none') this.cache.draw(c, 'beard', px, fb, (g) => H.drawFacialHair(g, L, 'beard'), fx * 0.85, 0);
    H.drawMouth(c, L, P, fx * 1.1, L.mouthY);
    if (L.facial !== 'none') this.cache.draw(c, 'stache', px, fb, (g) => H.drawFacialHair(g, L, 'stache'), fx * 1.1, 0);
    this.cache.draw(c, 'hairFront', px, H.hairBounds(L), (g) => H.drawHairFront(g, L), T * L.rx * 0.1, 0);
    H.drawGlasses(c, L, eL, eR, ey, T, P);
    H.drawEarrings(c, L, T, P.t);
  }

  cardSprite() {
    if (!this._cardSprite) {
      const cv = makeCanvas(96, 136);
      B.paintCardBack(cv.getContext('2d'), 96, 136, this.L.cardBack, this.L.accent);
      this._cardSprite = cv;
    }
    return this._cardSprite;
  }

  drawArms(c, P, px) {
    const L = this.L;
    const A = B.drawArm(c, L, -1, P.hl, P);
    const Bq = B.drawArm(c, L, 1, P.hr, P);
    const sprite = this.cardSprite();
    const holdL = P.hl.pose === 'hold', holdR = P.hr.pose === 'hold';
    const n = P.cards;
    if (P.shuffle) {
      // riffle: cards arcing between the hands
      const mx = (A.hx + Bq.hx) / 2, my = (A.hy + Bq.hy) / 2;
      B.drawHand(c, L, A.hx, A.hy, A.ang, 'hold', -1);
      B.drawHand(c, L, Bq.hx, Bq.hy, Bq.ang, 'hold', 1);
      for (let k = 0; k < 6; k++) {
        const ph = (P.t * 3 + k / 6) % 1;
        const xx = lerp(A.hx + 3, Bq.hx - 3, ph), yy = my - 6 - Math.sin(ph * Math.PI) * 9;
        c.save(); c.translate(xx, yy); c.rotate((ph - 0.5) * 1.2);
        c.drawImage(sprite, -5, -7, 10, 14); c.restore();
      }
      c.save(); c.translate(mx, my - 4); c.drawImage(sprite, -5.5, -8, 11, 15); c.restore();
      B.drawHand(c, L, A.hx, A.hy, A.ang, 'thumb', -1);
      B.drawHand(c, L, Bq.hx, Bq.hy, Bq.ang, 'thumb', 1);
      return;
    }
    if (n > 0 && (holdL || holdR)) {
      let fxp, fyp, rot = 0;
      if (holdL && holdR) { fxp = (A.hx + Bq.hx) / 2; fyp = (A.hy + Bq.hy) / 2 - 1; }
      else if (holdL) { fxp = A.hx + 5; fyp = A.hy - 1; rot = -0.15; }
      else { fxp = Bq.hx - 5; fyp = Bq.hy - 1; rot = 0.15; }
      if (holdL) B.drawHand(c, L, A.hx, A.hy, A.ang, 'hold', -1);
      if (holdR) B.drawHand(c, L, Bq.hx, Bq.hy, Bq.ang, 'hold', 1);
      B.drawFan(c, sprite, fxp, fyp + 2, n, 1, rot);
      if (holdL) B.drawHand(c, L, A.hx, A.hy, A.ang, 'thumb', -1);
      if (holdR) B.drawHand(c, L, Bq.hx, Bq.hy, Bq.ang, 'thumb', 1);
      if (!holdL) B.drawHand(c, L, A.hx, A.hy, A.ang, P.hl.pose, -1, sprite);
      if (!holdR) B.drawHand(c, L, Bq.hx, Bq.hy, Bq.ang, P.hr.pose, 1, sprite);
    } else {
      B.drawHand(c, L, A.hx, A.hy, A.ang, holdL ? 'rest' : P.hl.pose, -1, sprite);
      B.drawHand(c, L, Bq.hx, Bq.hy, Bq.ang, holdR ? 'rest' : P.hr.pose, 1, sprite);
    }
  }

  // ───────────────────────── boss effects & props
  drawHighlight(c, col, P) {
    const a = 0.32 + 0.12 * Math.sin(P.t * 4);
    const g = c.createRadialGradient(0, -55, 5, 0, -55, 75);
    g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.beginPath(); c.ellipse(0, -55, 75, 70, 0, 0, TAU); c.fill();
  }
  drawAura(c, P) {
    const L = this.L;
    const pulse = 0.5 + 0.5 * Math.sin(P.t * 1.8);
    c.save();
    c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(0, -60, 8, 0, -60, 95 + pulse * 10);
    g.addColorStop(0, rgba(L.aura, 0.32 + pulse * 0.1)); g.addColorStop(0.5, rgba(L.aura, 0.12)); g.addColorStop(1, rgba(L.aura, 0));
    c.fillStyle = g; c.beginPath(); c.arc(0, -60, 105 + pulse * 10, 0, TAU); c.fill();
    // rays
    c.strokeStyle = rgba(L.aura, 0.08);
    c.lineWidth = 6;
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * TAU + P.t * 0.15;
      c.beginPath(); c.moveTo(Math.cos(a) * 30, -60 + Math.sin(a) * 30); c.lineTo(Math.cos(a) * 95, -60 + Math.sin(a) * 95); c.stroke();
    }
    c.restore();
  }
  drawParticles(c, P) {
    const L = this.L;
    c.save();
    for (const p of this.particles) {
      const a = Math.sin(Math.PI * p.life / p.max);
      if (L.particles === 'suits') {
        c.fillStyle = p.g === '♥' || p.g === '♦' ? rgba('#ff5aa0', a * 0.8) : rgba('#e8c860', a * 0.8);
        c.font = `${p.s}px serif`; c.textAlign = 'center';
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot * p.life); c.fillText(p.g, 0, 0); c.restore();
      } else if (L.particles === 'wisps') {
        c.globalCompositeOperation = 'lighter';
        if (p.spark) { c.fillStyle = rgba('#f0d0ff', a); c.beginPath(); c.arc(p.x, p.y, 0.6, 0, TAU); c.fill(); }
        else {
          const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.s * (1 + p.life * 0.4));
          g.addColorStop(0, rgba(L.aura, a * 0.25)); g.addColorStop(1, rgba(L.aura, 0));
          c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.s * (1 + p.life * 0.4), 0, TAU); c.fill();
        }
        c.globalCompositeOperation = 'source-over';
      } else if (L.particles === 'bubbles') {
        c.strokeStyle = rgba('#c0f4ff', a * 0.7); c.lineWidth = 0.3;
        c.beginPath(); c.arc(p.x, p.y, p.s, 0, TAU); c.stroke();
        c.fillStyle = rgba('#ffffff', a * 0.6); c.beginPath(); c.arc(p.x - p.s * 0.35, p.y - p.s * 0.35, p.s * 0.25, 0, TAU); c.fill();
      } else {
        c.fillStyle = rgba('#fff0a0', a);
        c.beginPath();
        for (let k = 0; k < 8; k++) { const an = k / 8 * TAU, rr = k % 2 ? p.s * 0.3 : p.s * 1.4; c.lineTo(p.x + Math.cos(an) * rr, p.y + Math.sin(an) * rr); }
        c.fill();
      }
    }
    c.restore();
  }
  drawOrbit(c, P, front) {
    const suits = ['♠', '♥', '♦', '♣', '♠', '♥'];
    for (let k = 0; k < 6; k++) {
      const a = P.t * 0.6 + k / 6 * TAU;
      const s = Math.sin(a);
      if ((s > 0) !== front) continue;
      const x = Math.cos(a) * 52, y = -62 + s * 12 + Math.sin(P.t * 1.3 + k) * 3;
      const sc = 0.85 + s * 0.15;
      c.save(); c.translate(x, y); c.rotate(Math.cos(a) * 0.3); c.scale(sc, sc);
      c.globalAlpha *= front ? 1 : 0.7;
      c.fillStyle = '#fdfaf0'; rrect(c, -5, -7, 10, 14, 1.2); c.fill();
      c.strokeStyle = '#c8a040'; c.lineWidth = 0.4; c.stroke();
      c.fillStyle = k % 4 === 1 || k % 4 === 2 ? '#c0102a' : '#141414';
      c.font = 'bold 5px serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('K', 0, -2.2); c.font = '5px serif'; c.fillText(suits[k], 0, 2.6);
      c.restore();
    }
  }
  drawOrb(c, P) {
    const x = this.L.W + 9, y = -8 + Math.sin(P.t * 1.5) * 1.5;
    c.save();
    c.fillStyle = '#2a1a10'; c.beginPath(); c.moveTo(x - 5, y + 7); c.lineTo(x + 5, y + 7); c.lineTo(x + 3.5, y + 4); c.lineTo(x - 3.5, y + 4); c.fill();
    c.globalCompositeOperation = 'lighter';
    const g0 = c.createRadialGradient(x, y - 1, 1, x, y - 1, 16);
    g0.addColorStop(0, 'rgba(200,120,255,0.5)'); g0.addColorStop(1, 'rgba(200,120,255,0)');
    c.fillStyle = g0; c.beginPath(); c.arc(x, y - 1, 16, 0, TAU); c.fill();
    c.globalCompositeOperation = 'source-over';
    const g = c.createRadialGradient(x - 2, y - 3, 0.5, x, y - 1, 6);
    g.addColorStop(0, '#f8e8ff'); g.addColorStop(0.4, '#a050e0'); g.addColorStop(1, '#2a0a4a');
    c.fillStyle = g; c.beginPath(); c.arc(x, y - 1, 5.5, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,220,255,0.6)'; c.lineWidth = 0.4;
    c.beginPath(); c.arc(x, y - 1, 3 + Math.sin(P.t * 2) * 0.8, P.t, P.t + 2.4); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.ellipse(x - 2, y - 3.4, 1.2, 0.7, -0.6, 0, TAU); c.fill();
    c.restore();
  }
  drawProp(c, P, pose) {
    const L = this.L;
    if (L.prop === 'cane') {
      const x = L.W + 7, top = pose === 'seated' ? -72 : -60, bot = pose === 'seated' ? 14 : LEG;
      c.save();
      B.limb(c, x - 2, top + 4, 1.1, x + 2, bot, 0.9, '#1a1a1a', 0.5, -0.3);
      const g = c.createRadialGradient(x - 3, top - 1, 0.3, x - 2, top, 4);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#c8c8d0'); g.addColorStop(1, '#505060');
      c.fillStyle = g; c.beginPath(); c.arc(x - 2, top, 3.2, 0, TAU); c.fill();
      c.restore();
    } else if (L.prop === 'orb' && pose !== 'seated') {
      c.save(); c.translate(-L.W - 12, -40); this.drawOrb(c, P); c.restore();
    } else if (L.prop === 'scepter') {
      const x0 = L.W + 8, y0 = pose === 'seated' ? 10 : -2, x1 = L.W + 2, y1 = -96;
      B.limb(c, x0, y0, 1.3, x1, y1, 1.3, '#e8b830', 0.5, -0.4);
      c.save(); c.translate(x1, y1);
      const g = c.createRadialGradient(-1, -3, 0.5, 0, -2, 7);
      g.addColorStop(0, '#fff6c0'); g.addColorStop(0.5, '#e8b830'); g.addColorStop(1, '#7a5a10');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(0, -11); c.bezierCurveTo(6, -6, 6, 0, 2, 0); c.lineTo(1, 2.5); c.lineTo(-1, 2.5); c.lineTo(-2, 0); c.bezierCurveTo(-6, 0, -6, -6, 0, -11); c.fill();
      c.strokeStyle = '#7a5a10'; c.lineWidth = 0.3; c.stroke();
      H.gem(c, 0, -4.5, 1.8, '#e0102a');
      c.globalCompositeOperation = 'lighter';
      const s = 0.5 + 0.5 * Math.sin(P.t * 3);
      c.fillStyle = rgba('#fff0a0', 0.6 * s);
      c.beginPath(); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, rr = k % 2 ? 0.6 : 4; c.lineTo(3 + Math.cos(a) * rr, -8 + Math.sin(a) * rr); } c.fill();
      c.restore();
    }
  }
  drawSlam(c, P) {
    const a = this.slamFx;
    c.save();
    c.strokeStyle = `rgba(255,255,255,${a * 0.9})`; c.lineWidth = 1.2; c.lineCap = 'round';
    const x = P.hr.x, y = P.hr.y + 4;
    for (let k = 0; k < 7; k++) {
      const an = Math.PI + k / 6 * Math.PI;
      const r0 = 8 + (1 - a) * 6, r1 = r0 + 6 * a;
      c.beginPath(); c.moveTo(x + Math.cos(an) * r0, y + Math.sin(an) * r0 * 0.6); c.lineTo(x + Math.cos(an) * r1, y + Math.sin(an) * r1 * 0.6); c.stroke();
    }
    c.restore();
  }

  drawBubble(c, x, topY, h, P) {
    const s = this.speech;
    const fade = clamp(s.t / 0.2, 0, 1) * clamp((s.dur - s.t) / 0.3, 0, 1);
    if (fade <= 0) return;
    const reveal = clamp(s.t / (s.dur * 0.62), 0, 1);
    const fs = clamp(h * 0.105, 11, 56);
    c.save();
    c.globalAlpha *= fade;
    c.font = `600 ${fs}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    const maxW = Math.max(fs * 9, h * 1.5);
    const full = wrapText(c, s.text, maxW);
    const tw = Math.max(...full.map((l) => c.measureText(l).width));
    const pad = fs * 0.6, lh = fs * 1.22;
    const bw = tw + pad * 2, bh = full.length * lh + pad * 1.4;
    const m = c.getTransform();
    const sc = Math.hypot(m.a, m.b) || 1;
    const cw = c.canvas.width / sc - m.e / sc, chh = c.canvas.height / sc;
    let bx = clamp(x - bw / 2, 4 - m.e / sc, cw - bw - 4);
    let by = topY - bh - fs * 0.8;
    const topSafe = (this.bubbleTop ?? 0.075) * chh + 4; // keep clear of letterboxes / HUD
    if (by < topSafe - m.f / sc) by = topSafe - m.f / sc;
    const pop = 0.85 + 0.15 * clamp(s.t / 0.18, 0, 1);
    c.translate(x, by + bh);
    c.scale(pop, pop);
    c.translate(-x, -(by + bh));
    c.shadowColor = 'rgba(0,0,0,0.35)'; c.shadowBlur = fs * 0.6; c.shadowOffsetY = fs * 0.15;
    rrect(c, bx, by, bw, bh, fs * 0.6);
    c.fillStyle = 'rgba(255,253,247,0.97)'; c.fill();
    c.shadowColor = 'transparent';
    // tail
    const tx = clamp(x, bx + fs, bx + bw - fs);
    c.beginPath(); c.moveTo(tx - fs * 0.45, by + bh - 1); c.lineTo(x + (x - tx) * 0.2, by + bh + fs * 0.75); c.lineTo(tx + fs * 0.45, by + bh - 1); c.closePath();
    c.fill();
    c.strokeStyle = rgba(shade(this.L.accent, -0.3), 0.85); c.lineWidth = Math.max(1, fs * 0.09);
    rrect(c, bx, by, bw, bh, fs * 0.6); c.stroke();
    c.fillStyle = 'rgba(255,253,247,1)';
    c.fillRect(tx - fs * 0.4, by + bh - c.lineWidth - 0.5, fs * 0.8, c.lineWidth + 1);
    c.beginPath(); c.moveTo(tx - fs * 0.45, by + bh); c.lineTo(x + (x - tx) * 0.2, by + bh + fs * 0.75); c.lineTo(tx + fs * 0.45, by + bh); c.stroke();
    // text with typewriter reveal
    let left = Math.floor(reveal * s.text.length + 0.5);
    c.fillStyle = '#2a2018'; c.textBaseline = 'top'; c.textAlign = 'left';
    full.forEach((line, i) => {
      if (left <= 0) return;
      const part = line.slice(0, left);
      left -= line.length + 1;
      c.fillText(part, bx + pad, by + pad * 0.7 + i * lh + fs * 0.05);
    });
    c.restore();
  }
}
