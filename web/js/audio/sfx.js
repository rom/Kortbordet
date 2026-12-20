// Synthesized sound effects. playSfx(ctx, out, name, t) schedules one effect.

import { sharedBuffers, adsr, mtof } from './instruments.js';

export const SFX_NAMES = ['deal', 'flip', 'play', 'draw', 'shuffle', 'trick', 'chip', 'coin', 'win', 'lose',
  'levelup', 'boss', 'click', 'hover', 'error', 'knock', 'meld', 'bust', 'blackjack', 'chat', 'applause',
  'whoosh', 'tick'];

const rnd = (lo, hi) => lo + Math.random() * (hi - lo);

function G(c, v = 0) { const g = c.createGain(); g.gain.value = v; return g; }
function F(c, type, f, q = 0.7) { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }

function noise(c, out, t, { type = 'bandpass', f = 3000, f2, q = 1, a = 0.001, tau = 0.03, gain = 0.5, len, pan = 0 }) {
  const s = c.createBufferSource();
  s.buffer = sharedBuffers(c).noise; s.loop = true;
  const fl = F(c, type, f, q);
  if (f2) { fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(f2, t + (len || tau * 6)); }
  const g = G(c, 0);
  adsr(g.gain, t, { a, peak: gain, tau });
  s.connect(fl); fl.connect(g);
  let node = g;
  if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
  node.connect(out);
  s.start(t, Math.random() * 1.5); s.stop(t + (len || a + tau * 7));
}

function tone(c, out, t, { f, f2, type = 'sine', a = 0.002, tau = 0.1, gain = 0.3, len, glide = 0.05, end, rel = 0.05 }) {
  const o = c.createOscillator(); o.type = type; o.frequency.value = f;
  if (f2) { o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + glide); }
  const g = G(c, 0);
  adsr(g.gain, t, { a, peak: gain, tau, sus: end ? 0.7 : 0, end, rel });
  o.connect(g); g.connect(out);
  o.start(t); o.stop(t + (len || (end ? end - t + rel * 3 : a + tau * 7)));
  return o;
}

/** bell-ish note: sine partials */
function chime(c, out, t, m, gain = 0.2, tau = 0.6) {
  const f = mtof(m);
  tone(c, out, t, { f, tau, gain });
  tone(c, out, t, { f: f * 2.76, tau: tau * 0.4, gain: gain * 0.35 });
  tone(c, out, t, { f: f * 5.4, tau: tau * 0.15, gain: gain * 0.15 });
}

function brassNote(c, out, t, m, d, gain = 0.15, bendDown = 0) {
  const f = mtof(m);
  const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
  if (bendDown) { o.frequency.setValueAtTime(f, t + d * 0.3); o.frequency.exponentialRampToValueAtTime(f * Math.pow(2, -bendDown / 12), t + d); }
  const lp = F(c, 'lowpass', f * 2, 1.5);
  lp.frequency.setValueAtTime(f * 2, t);
  lp.frequency.linearRampToValueAtTime(f * 6, t + 0.06);
  lp.frequency.setTargetAtTime(f * 3, t + 0.07, 0.2);
  const g = G(c, 0);
  adsr(g.gain, t, { a: 0.03, peak: gain, tau: 0.5, sus: 0.8, end: t + d, rel: 0.1 });
  // wah: tremolo-like filter wobble for "sad trombone"
  if (bendDown) {
    const l = c.createOscillator(); l.frequency.value = 6; const lg = G(c, f * 1.5);
    l.connect(lg); lg.connect(lp.frequency); l.start(t); l.stop(t + d + 0.3);
  }
  o.connect(lp); lp.connect(g); g.connect(out);
  o.start(t); o.stop(t + d + 0.4);
}

const S = {};

S.deal = (c, o, t) => {
  const p = rnd(-0.3, 0.3);
  noise(c, o, t, { f: rnd(2600, 3600), f2: 1400, q: 0.9, a: 0.004, tau: 0.025, gain: 0.5, len: 0.12, pan: p });
  noise(c, o, t + 0.045, { type: 'lowpass', f: 900, tau: 0.012, gain: 0.35, pan: p });
};
S.flip = (c, o, t) => {
  noise(c, o, t, { f: rnd(3800, 4600), q: 2, tau: 0.008, gain: 0.45 });
  noise(c, o, t + 0.028, { f: rnd(2300, 2900), q: 1.5, tau: 0.012, gain: 0.4 });
  noise(c, o, t, { f: 1200, f2: 2500, q: 0.6, a: 0.01, tau: 0.02, gain: 0.15, len: 0.08 });
};
S.play = (c, o, t) => {
  const k = rnd(0.9, 1.1);
  noise(c, o, t, { type: 'lowpass', f: 2500 * k, q: 0.8, tau: 0.022, gain: 0.7 });
  tone(c, o, t, { f: 140 * k, f2: 90, tau: 0.03, gain: 0.35, glide: 0.04 });
  noise(c, o, t + 0.002, { f: 5000 * k, q: 1, tau: 0.005, gain: 0.25 });
};
S.draw = (c, o, t) => {
  noise(c, o, t, { f: 900 * rnd(0.9, 1.1), f2: 3200, q: 0.8, a: 0.03, tau: 0.04, gain: 0.35, len: 0.2 });
  noise(c, o, t + 0.13, { f: 3500, q: 1.5, tau: 0.008, gain: 0.25 });
};
S.shuffle = (c, o, t) => {
  // riffle: two halves interleaving, accelerating clicks, then bridge + settle
  const n = 56;
  let tt = t;
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? -0.35 : 0.35;
    noise(c, o, tt, { f: rnd(2800, 5200), q: 2.5, tau: 0.004 + Math.random() * 0.003, gain: rnd(0.25, 0.45), pan: side });
    tt += 0.022 - (i / n) * 0.012 + rnd(-0.003, 0.003);
  }
  noise(c, o, tt + 0.02, { f: 1500, f2: 3500, q: 0.6, a: 0.05, tau: 0.06, gain: 0.3, len: 0.3 });
  noise(c, o, tt + 0.33, { type: 'lowpass', f: 1200, tau: 0.02, gain: 0.5 });
  tone(c, o, tt + 0.33, { f: 110, f2: 80, tau: 0.03, gain: 0.3 });
};
S.trick = (c, o, t) => {
  for (let i = 0; i < 3; i++) noise(c, o, t + i * 0.06, { f: rnd(1500, 2500), f2: 3500, q: 0.7, a: 0.01, tau: 0.02, gain: 0.3, len: 0.08, pan: rnd(-0.4, 0.4) });
  noise(c, o, t + 0.22, { type: 'lowpass', f: 1800, tau: 0.02, gain: 0.55 });
  tone(c, o, t + 0.22, { f: 120, f2: 85, tau: 0.03, gain: 0.3 });
};
S.chip = (c, o, t) => {
  const hits = 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < hits; i++) {
    const tt = t + i * rnd(0.035, 0.06), k = rnd(0.94, 1.06), g = 0.35 / (i + 1);
    for (const [f, gg, tau] of [[2800, 1, 0.025], [4150, 0.6, 0.018], [6550, 0.4, 0.01]]) tone(c, o, tt, { f: f * k, tau, gain: g * gg });
    noise(c, o, tt, { f: 5000, q: 1.5, tau: 0.004, gain: g * 0.8 });
  }
};
S.coin = (c, o, t) => {
  const k = rnd(0.97, 1.03);
  for (const [dt, base] of [[0, 1], [0.08, 1.335]]) {
    for (const [r, g, tau] of [[1, 0.2, 0.35], [2.32, 0.1, 0.22], [4.1, 0.06, 0.12], [6.8, 0.03, 0.06]]) tone(c, o, t + dt, { f: 1650 * base * r * k, tau, gain: g });
  }
  noise(c, o, t, { f: 7000, q: 1, tau: 0.004, gain: 0.3 });
};
S.win = (c, o, t) => {
  [72, 76, 79, 84].forEach((m, i) => chime(c, o, t + i * 0.09, m, 0.2, 0.5));
  [84, 88, 91].forEach((m) => chime(c, o, t + 0.42, m, 0.12, 0.9));
  for (let i = 0; i < 8; i++) tone(c, o, t + 0.45 + i * 0.05, { f: rnd(3000, 6000), tau: 0.05, gain: 0.04 });
};
S.lose = (c, o, t) => {
  [[67, 0.28], [66, 0.28], [65, 0.28], [64, 0.9]].reduce((tt, [m, d], i) => {
    brassNote(c, o, tt, m - 12, d, 0.14, i === 3 ? 1.2 : 0);
    return tt + d + 0.03;
  }, t);
};
S.levelup = (c, o, t) => {
  const arp = [60, 64, 67, 72, 76, 79, 84, 88];
  arp.forEach((m, i) => {
    tone(c, o, t + i * 0.055, { f: mtof(m), type: 'square', tau: 0.08, gain: 0.06 });
    chime(c, o, t + i * 0.055, m, 0.09, 0.3);
  });
  const t2 = t + arp.length * 0.055;
  for (const m of [72, 76, 79, 84]) tone(c, o, t2, { f: mtof(m), type: 'triangle', a: 0.02, tau: 0.6, gain: 0.08, end: t2 + 0.7, rel: 0.4 });
  for (let i = 0; i < 12; i++) tone(c, o, t2 + i * 0.04, { f: rnd(4000, 8000), tau: 0.04, gain: 0.03 });
};
S.boss = (c, o, t) => {
  // big impact + gong
  tone(c, o, t, { f: 90, f2: 32, glide: 0.5, tau: 0.5, gain: 0.8 });
  noise(c, o, t, { type: 'lowpass', f: 600, f2: 120, tau: 0.25, gain: 0.7, len: 1.5 });
  const partials = [[1, 0.25, 3], [1.48, 0.18, 2.4], [1.97, 0.14, 2], [2.43, 0.12, 1.6], [3.1, 0.08, 1.2], [4.2, 0.05, 0.8], [5.4, 0.03, 0.5]];
  for (const [r, g, tau] of partials) {
    const osc = tone(c, o, t + 0.01, { f: 82 * r, a: 0.02, tau, gain: g, len: tau * 6 });
    osc.detune.setValueAtTime(30, t); osc.detune.linearRampToValueAtTime(0, t + 0.8);
  }
  noise(c, o, t + 0.05, { f: 2500, q: 0.5, a: 0.3, tau: 0.8, gain: 0.08, len: 4 });
};
S.click = (c, o, t) => { tone(c, o, t, { f: 1900, f2: 1200, glide: 0.01, tau: 0.008, gain: 0.25 }); noise(c, o, t, { f: 4000, q: 1, tau: 0.003, gain: 0.15 }); };
S.hover = (c, o, t) => tone(c, o, t, { f: 2600, f2: 3100, glide: 0.02, a: 0.003, tau: 0.012, gain: 0.06 });
S.error = (c, o, t) => {
  for (const [dt, f] of [[0, 220], [0.13, 175]]) {
    const lp = F(c, 'lowpass', 1500, 1); lp.connect(o);
    tone(c, lp, t + dt, { f, type: 'square', a: 0.005, tau: 0.08, gain: 0.12, end: t + dt + 0.1, rel: 0.04 });
  }
};
S.knock = (c, o, t) => {
  for (const dt of [0, 0.16]) {
    tone(c, o, t + dt, { f: 190, f2: 140, glide: 0.03, tau: 0.03, gain: 0.6 });
    noise(c, o, t + dt, { f: 900, q: 1.5, tau: 0.015, gain: 0.5 });
  }
};
S.meld = (c, o, t) => { [79, 83, 86, 91].forEach((m, i) => chime(c, o, t + i * 0.06, m, 0.14, 0.45)); S.play(c, o, t); };
S.bust = (c, o, t) => {
  brassNote(c, o, t, 50, 0.55, 0.16, 5);
  tone(c, o, t, { f: 70, f2: 40, glide: 0.3, tau: 0.2, gain: 0.5 });
  noise(c, o, t, { type: 'lowpass', f: 1200, f2: 200, tau: 0.12, gain: 0.4, len: 0.5 });
};
S.blackjack = (c, o, t) => {
  const seq = [[72, 0], [77, 0.1], [79, 0.2], [84, 0.3]];
  for (const [m, dt] of seq) { chime(c, o, t + dt, m, 0.18, 0.5); tone(c, o, t + dt, { f: mtof(m - 12), type: 'triangle', tau: 0.1, gain: 0.08 }); }
  for (const m of [84, 88, 91, 96]) chime(c, o, t + 0.45, m, 0.09, 1);
  for (let i = 0; i < 4; i++) S.coin(c, o, t + 0.5 + i * 0.09);
};
S.chat = (c, o, t) => {
  tone(c, o, t, { f: 880, f2: 1320, glide: 0.03, a: 0.004, tau: 0.04, gain: 0.15 });
  tone(c, o, t + 0.07, { f: 1320, a: 0.004, tau: 0.06, gain: 0.12 });
};
S.applause = (c, o, t) => {
  const dur = 2.6;
  noise(c, o, t, { f: 1800, q: 0.5, a: 0.3, tau: 0.9, gain: 0.12, len: dur + 1 });
  const claps = 140;
  for (let i = 0; i < claps; i++) {
    const x = Math.random();
    const tt = t + x * dur * (0.4 + 0.6 * Math.random());
    const env = Math.min(1, x * 5) * (1 - x * 0.6);
    noise(c, o, tt, { f: rnd(900, 2400), q: rnd(1, 3), tau: rnd(0.006, 0.014), gain: 0.22 * env, pan: rnd(-0.8, 0.8) });
  }
};
S.whoosh = (c, o, t) => {
  const s = c.createBufferSource(); s.buffer = sharedBuffers(c).noise; s.loop = true;
  const bp = F(c, 'bandpass', 300, 1.2);
  bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(3000, t + 0.25); bp.frequency.exponentialRampToValueAtTime(700, t + 0.5);
  const g = G(c, 0);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.45, t + 0.22); g.gain.linearRampToValueAtTime(0, t + 0.55);
  s.connect(bp); bp.connect(g);
  let node = g;
  if (c.createStereoPanner) {
    const p = c.createStereoPanner(); p.pan.setValueAtTime(-0.7, t); p.pan.linearRampToValueAtTime(0.7, t + 0.5);
    g.connect(p); node = p;
  }
  node.connect(o);
  s.start(t, Math.random()); s.stop(t + 0.6);
};
S.tick = (c, o, t) => { noise(c, o, t, { f: 6000, q: 3, tau: 0.003, gain: 0.35 }); tone(c, o, t, { f: 3000, tau: 0.006, gain: 0.08 }); };

// loudness normalisation (measured peaks → roughly even perceived level)
const GAIN = {
  deal: 3, flip: 2.6, draw: 2.6, play: 1.4, trick: 0.75, knock: 0.7, lose: 2, error: 1.5, click: 1.6,
  hover: 2, chat: 2.2, applause: 2.6, whoosh: 1.5, tick: 2.4, win: 0.8, blackjack: 0.5, boss: 0.65,
};

export function playSfx(ctx, out, name, t) {
  const f = S[name];
  if (!f) return false;
  const g = ctx.createGain();
  g.gain.value = GAIN[name] || 1;
  g.connect(out);
  f(ctx, g, t ?? ctx.currentTime + 0.005);
  // free the per-call gain node after the effect has rung out
  if (typeof setTimeout === 'function' && !(ctx instanceof (globalThis.OfflineAudioContext || Object))) {
    setTimeout(() => { try { g.disconnect(); } catch (e) { /* ignore */ } }, 6000);
  }
  return true;
}
