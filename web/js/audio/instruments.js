// Synthesized instruments, drums and ambience for the music engine.
// Everything is built from oscillators, noise, filters and small generated
// buffers (Karplus-Strong strings, metallic cymbal tone, NES-style noise).
//
// makeVoices(ctx) → { play(name, out, t, midi, dur, vel), drum(name, out, t, vel, midi), has(name) }
// All times are in seconds (AudioContext time).

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const cache = new WeakMap();

function res(ctx) {
  let r = cache.get(ctx);
  if (r) return r;
  r = { ks: new Map(), waves: new Map() };
  const sr = ctx.sampleRate;
  // white noise (2 s)
  const nb = ctx.createBuffer(1, sr * 2, sr);
  const nd = nb.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  r.noise = nb;
  // NES-ish LFSR noise (short period, metallic)
  const lb = ctx.createBuffer(1, sr, sr);
  const ld = lb.getChannelData(0);
  let reg = 1, hold = 0, val = 1;
  const stepEvery = Math.max(1, Math.round(sr / 22000));
  for (let i = 0; i < ld.length; i++) {
    if (hold-- <= 0) {
      const bit = (reg ^ (reg >> 1)) & 1;
      reg = (reg >> 1) | (bit << 14);
      val = reg & 1 ? 1 : -1;
      hold = stepEvery;
    }
    ld[i] = val * 0.8;
  }
  r.lfsr = lb;
  // metallic tone: six detuned square waves (classic cymbal recipe)
  const mb = ctx.createBuffer(1, Math.floor(sr * 1.5), sr);
  const md = mb.getChannelData(0);
  const fr = [205.3, 304.4, 369.6, 522.7, 540, 800].map((f) => f * 1.7);
  for (let i = 0; i < md.length; i++) {
    let s = 0;
    for (const f of fr) s += ((i * f / sr) % 1) < 0.5 ? 1 : -1;
    md[i] = s / 6;
  }
  r.metal = mb;
  // vinyl crackle (6 s)
  const cb = ctx.createBuffer(1, sr * 6, sr);
  const cd = cb.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < cd.length; i++) {
    lp += 0.02 * ((Math.random() * 2 - 1) - lp);
    cd[i] = lp * 0.25;
    if (Math.random() < 9 / sr) {
      const amp = 0.3 + Math.random() * 0.7;
      const len = 4 + Math.floor(Math.random() * 30);
      for (let k = 0; k < len && i + k < cd.length; k++) cd[i + k] += amp * (Math.random() * 2 - 1) * (1 - k / len);
    }
  }
  r.crackle = cb;
  cache.set(ctx, r);
  return r;
}

/** Periodic wave from harmonic amplitudes [_, h1, h2, ...] (cached). */
function wave(ctx, name, amps) {
  const R = res(ctx);
  let w = R.waves.get(name);
  if (!w) {
    const real = new Float32Array(amps.length);
    const imag = new Float32Array(amps);
    imag[0] = 0;
    w = ctx.createPeriodicWave(real, imag);
    R.waves.set(name, w);
  }
  return w;
}

function pulseAmps(duty, n = 32) {
  const a = [0];
  for (let k = 1; k < n; k++) a.push((2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty));
  return a;
}

/** Karplus-Strong plucked string buffer, cached per (kind, midi). */
function ksBuffer(ctx, kind, m) {
  const R = res(ctx);
  const id = kind + m;
  let b = R.ks.get(id);
  if (b) return b;
  const sr = ctx.sampleRate;
  const f = mtof(m);
  const len = Math.floor(sr * (kind === 'bass' ? 2.2 : kind === 'harp' ? 2.4 : 1.8));
  b = ctx.createBuffer(1, len, sr);
  const y = b.getChannelData(0);
  const P = sr / f - 0.5;
  const N = Math.max(2, Math.floor(P));
  const frac = P - N;
  const bright = kind === 'harp' ? 0.9 : kind === 'bass' ? 0.25 : 0.55;
  const decay = kind === 'harp' ? 0.9988 : kind === 'bass' ? 0.997 : 0.9972;
  let lp = 0;
  for (let i = 0; i <= N + 1; i++) {
    const n = Math.random() * 2 - 1;
    lp += bright * (n - lp);
    y[i] = lp;
  }
  // pluck position comb: remove some harmonics
  const pp = Math.max(1, Math.floor(N * 0.18));
  for (let i = N + 1; i >= pp; i--) y[i] -= 0.6 * y[i - pp];
  for (let i = N + 2; i < len; i++) {
    const a = (1 - frac) * y[i - N] + frac * y[i - N - 1];
    const c = (1 - frac) * y[i - N - 1] + frac * y[i - N - 2];
    y[i] = decay * 0.5 * (a + c);
  }
  let peak = 0;
  for (let i = 0; i < Math.min(len, N * 8); i++) peak = Math.max(peak, Math.abs(y[i]));
  const g = peak > 0 ? 0.9 / peak : 1;
  for (let i = 0; i < len; i++) y[i] *= g;
  R.ks.set(id, b);
  return b;
}

// ------------------------------------------------------------------ helpers
function G(ctx, v = 0) { const g = ctx.createGain(); g.gain.value = v; return g; }
function O(ctx, type, f) {
  const o = ctx.createOscillator();
  if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type);
  o.frequency.value = f;
  return o;
}
function F(ctx, type, f, q = 0.7, gain = 0) {
  const b = ctx.createBiquadFilter();
  b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain;
  return b;
}
function N(ctx, buf = 'noise') {
  const s = ctx.createBufferSource();
  s.buffer = res(ctx)[buf];
  s.loop = true;
  return s;
}
function startNoise(src, t, stop) {
  src.start(t, Math.random() * (src.buffer.duration - 0.1));
  src.stop(stop);
}
/** attack / exponential decay to sustain / release envelope on a gain param. */
function adsr(p, t, { a = 0.005, peak = 1, tau = 0.5, sus = 0, end, rel = 0.1 }) {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + a);
  p.setTargetAtTime(peak * sus, t + a, tau);
  if (end != null) {
    const e = Math.max(end, t + a + 0.005);
    // value of the decay curve at e (computed, so no cancelAndHold needed)
    const val = peak * sus + (peak - peak * sus) * Math.exp(-(e - t - a) / tau);
    p.setValueAtTime(val, e);
    p.setTargetAtTime(0, e, rel / 3);
  }
}
function vibrato(ctx, osc, t, stop, rate = 5, cents = 12, delay = 0.25) {
  const l = O(ctx, 'sine', rate);
  const lg = G(ctx, 0);
  lg.gain.setValueAtTime(0, t);
  lg.gain.linearRampToValueAtTime(0, t + delay);
  lg.gain.linearRampToValueAtTime(cents, t + delay + 0.3);
  l.connect(lg);
  const oscs = Array.isArray(osc) ? osc : [osc];
  for (const o of oscs) lg.connect(o.detune);
  l.start(t); l.stop(stop);
}

// --------------------------------------------------------------- instruments
const INST = {};

INST.epiano = (ctx, out, t, m, d, v) => {
  const f = mtof(m);
  const end = t + d, stop = end + 0.8;
  const car = O(ctx, 'sine', f), mod = O(ctx, 'sine', f), tine = O(ctx, 'sine', f * 4.0);
  const mg = G(ctx, 0);
  mg.gain.setValueAtTime(f * (0.9 + 1.6 * v), t);
  mg.gain.setTargetAtTime(f * 0.15, t, 0.25);
  mod.connect(mg); mg.connect(car.frequency);
  const amp = G(ctx, 0);
  const tau = 0.4 + 1.6 * Math.max(0, (84 - m) / 36);
  adsr(amp.gain, t, { a: 0.004, peak: 0.42 * v, tau, end, rel: 0.25 });
  const tg = G(ctx, 0);
  adsr(tg.gain, t, { a: 0.002, peak: 0.08 * v, tau: 0.05 });
  car.connect(amp); tine.connect(tg); tg.connect(amp);
  // gentle tremolo
  const trem = O(ctx, 'sine', 4.5), tr = G(ctx, 0.06 * v);
  trem.connect(tr); tr.connect(amp.gain);
  amp.connect(out);
  for (const o of [car, mod, tine, trem]) { o.start(t); o.stop(stop); }
};

INST.piano = (ctx, out, t, m, d, v) => {
  const f = mtof(m);
  const end = t + d, stop = end + 1;
  const w = wave(ctx, 'piano', [0, 1, 0.55, 0.32, 0.22, 0.14, 0.09, 0.06, 0.05, 0.03, 0.02]);
  const o1 = O(ctx, w, f), o2 = O(ctx, w, f);
  o2.detune.value = 3;
  const lp = F(ctx, 'lowpass', f * (3 + 7 * v), 0.5);
  lp.frequency.setTargetAtTime(f * 2.2, t + 0.01, 0.6);
  const amp = G(ctx, 0);
  const tau = 0.5 + 2.2 * Math.max(0, (90 - m) / 50);
  adsr(amp.gain, t, { a: 0.003, peak: 0.3 * v, tau, sus: 0.0, end, rel: 0.25 });
  o1.connect(lp); o2.connect(lp); lp.connect(amp); amp.connect(out);
  // hammer
  const n = N(ctx), nf = F(ctx, 'bandpass', Math.min(5000, f * 6), 1), ng = G(ctx, 0);
  adsr(ng.gain, t, { a: 0.001, peak: 0.05 * v, tau: 0.012 });
  n.connect(nf); nf.connect(ng); ng.connect(out);
  startNoise(n, t, t + 0.1);
  for (const o of [o1, o2]) { o.start(t); o.stop(stop); }
};

function mallet(ctx, out, t, m, d, v, parts, tau, opts = {}) {
  const f = mtof(m);
  const stop = t + Math.max(d, tau * 5) + 0.1;
  const amp = G(ctx, 0);
  adsr(amp.gain, t, { a: opts.a || 0.002, peak: v * (opts.gain || 0.4), tau, end: opts.damp ? t + d + 0.05 : null, rel: 0.3 });
  amp.connect(out);
  for (const [ratio, g, ptau] of parts) {
    const o = O(ctx, 'sine', f * ratio);
    const pg = G(ctx, 0);
    adsr(pg.gain, t, { a: opts.pa || 0.001, peak: g, tau: ptau, sus: 0 });
    o.connect(pg); pg.connect(amp);
    o.start(t); o.stop(stop);
  }
  if (opts.trem) {
    const l = O(ctx, 'sine', opts.trem), lg = G(ctx, 0.25 * v * (opts.gain || 0.4));
    l.connect(lg); lg.connect(amp.gain); l.start(t); l.stop(stop);
  }
  return amp;
}

INST.vibes = (ctx, out, t, m, d, v) => mallet(ctx, out, t, m, d, v, [[1, 1, 2.5], [4, 0.28, 0.35], [10, 0.06, 0.04]], 1.4, { trem: 5.5, damp: true, gain: 0.38 });
INST.marimba = (ctx, out, t, m, d, v) => mallet(ctx, out, t, m, d, v, [[1, 1, 0.6], [3.93, 0.22, 0.06], [9.8, 0.06, 0.015]], 0.18 + 0.35 * Math.max(0, (84 - m) / 30), { gain: 0.48 });
INST.kalimba = (ctx, out, t, m, d, v) => mallet(ctx, out, t, m, d, v, [[1, 1, 1.2], [5.4, 0.3, 0.06], [12.1, 0.1, 0.02]], 0.7, { gain: 0.42 });
INST.bell = (ctx, out, t, m, d, v) => mallet(ctx, out, t, m, d, v, [[1, 1, 1.6], [2.76, 0.4, 0.5], [5.4, 0.2, 0.2], [8.93, 0.1, 0.08]], 1.2, { gain: 0.25 });
INST.steelpan = (ctx, out, t, m, d, v) => {
  const amp = mallet(ctx, out, t, m, d, v, [[1, 1, 0.9], [2, 0.55, 1.4], [3.01, 0.18, 0.25], [4.02, 0.08, 0.1]], 0.55, { gain: 0.36, pa: 0.012 });
  return amp;
};

function plucked(kind, gain, lpMul) {
  return (ctx, out, t, m, d, v) => {
    const src = ctx.createBufferSource();
    src.buffer = ksBuffer(ctx, kind, m);
    const lp = F(ctx, 'lowpass', Math.min(12000, mtof(m) * lpMul * (0.6 + v)), 0.4);
    const amp = G(ctx, 0);
    const end = t + Math.max(d, 0.08);
    amp.gain.setValueAtTime(gain * v, t);
    amp.gain.setTargetAtTime(0, end, kind === 'harp' ? 0.35 : 0.08);
    src.connect(lp); lp.connect(amp); amp.connect(out);
    src.start(t); src.stop(Math.min(t + src.buffer.duration, end + 1.2));
  };
}
INST.nylon = plucked('nylon', 1.0, 9);
INST.harp = plucked('harp', 0.9, 14);

INST.upright = (ctx, out, t, m, d, v) => {
  const f = mtof(m);
  const end = t + d;
  plucked('bass', 0.5, 7)(ctx, out, t, m, d, v);
  const o = O(ctx, 'sine', f), g = G(ctx, 0);
  adsr(g.gain, t, { a: 0.006, peak: 0.5 * v, tau: 0.5, sus: 0.2, end, rel: 0.12 });
  o.detune.setValueAtTime(-25, t); o.detune.linearRampToValueAtTime(0, t + 0.04);
  o.connect(g); g.connect(out); o.start(t); o.stop(end + 0.5);
};

INST.synthbass = (ctx, out, t, m, d, v) => {
  const f = mtof(m), end = t + d;
  const o1 = O(ctx, 'sawtooth', f), o2 = O(ctx, 'sine', f);
  const lp = F(ctx, 'lowpass', 200, 3);
  lp.frequency.setValueAtTime(f * 2 + 500 * v, t);
  lp.frequency.setTargetAtTime(f * 1.5 + 80, t, 0.12);
  const g1 = G(ctx, 0.25), amp = G(ctx, 0);
  adsr(amp.gain, t, { a: 0.006, peak: 0.4 * v, tau: 0.4, sus: 0.6, end, rel: 0.08 });
  o1.connect(g1); g1.connect(lp); o2.connect(lp); lp.connect(amp); amp.connect(out);
  for (const o of [o1, o2]) { o.start(t); o.stop(end + 0.4); }
};

INST.tribass = (ctx, out, t, m, d, v) => {
  const end = t + d;
  const o = O(ctx, 'triangle', mtof(m)), amp = G(ctx, 0);
  amp.gain.setValueAtTime(0.32 * v, t);
  amp.gain.setValueAtTime(0.32 * v, end - 0.005);
  amp.gain.linearRampToValueAtTime(0, end);
  o.connect(amp); amp.connect(out); o.start(t); o.stop(end + 0.02);
};

function pulse(duty) {
  return (ctx, out, t, m, d, v) => {
    const end = t + d;
    const w = duty === 0.5 ? 'square' : wave(ctx, 'pulse' + duty, pulseAmps(duty));
    const o = O(ctx, w, mtof(m)), amp = G(ctx, 0);
    const lvl = (duty === 0.5 ? 0.3 : duty === 0.25 ? 0.55 : 0.65) * v;
    amp.gain.setValueAtTime(lvl, t);
    amp.gain.linearRampToValueAtTime(lvl * 0.7, end);
    amp.gain.linearRampToValueAtTime(0, end + 0.01);
    if (d > 0.3) vibrato(ctx, o, t, end + 0.02, 6, 15, 0.2);
    o.connect(amp); amp.connect(out); o.start(t); o.stop(end + 0.02);
  };
}
INST.pulse = pulse(0.5);
INST.pulse25 = pulse(0.25);
INST.pulse12 = pulse(0.125);

function windInst({ amps, gain, a = 0.05, lp = 4000, breath = 0.1, vib = 12, scoop = 0, formants = [] }) {
  return (ctx, out, t, m, d, v) => {
    const f = mtof(m), end = t + d, stop = end + 0.4;
    const o = O(ctx, typeof amps === 'string' ? amps : wave(ctx, 'w' + amps.join(','), amps), f);
    if (scoop) { o.detune.setValueAtTime(-scoop, t); o.detune.linearRampToValueAtTime(0, t + 0.06); }
    const flt = F(ctx, 'lowpass', Math.min(lp * (0.6 + 0.5 * v), 16000), 0.8);
    const amp = G(ctx, 0);
    adsr(amp.gain, t, { a: Math.min(a, d * 0.4), peak: gain * v, tau: 0.6, sus: 0.82, end, rel: 0.12 });
    let node = flt;
    o.connect(flt);
    for (const [ff, q, gg] of formants) {
      const pk = F(ctx, 'peaking', ff, q, gg);
      node.connect(pk); node = pk;
    }
    node.connect(amp); amp.connect(out);
    vibrato(ctx, o, t, stop, 5.2, vib, Math.min(0.3, d * 0.5));
    o.start(t); o.stop(stop);
    if (breath) {
      const n = N(ctx), bp = F(ctx, 'bandpass', Math.min(f * 2.2, 9000), 1.4), ng = G(ctx, 0);
      adsr(ng.gain, t, { a: 0.02, peak: breath * v * gain * 3, tau: 0.08, sus: 0.25, end, rel: 0.08 });
      n.connect(bp); bp.connect(ng); ng.connect(out);
      startNoise(n, t, stop);
    }
  };
}
INST.flute = windInst({ amps: [0, 1, 0.22, 0.07, 0.03], gain: 0.34, a: 0.06, lp: 6000, breath: 0.12, vib: 14 });
INST.clarinet = windInst({ amps: [0, 1, 0.02, 0.5, 0.02, 0.28, 0.02, 0.14, 0, 0.07], gain: 0.28, a: 0.04, lp: 3000, breath: 0.05, vib: 6 });
INST.sax = windInst({ amps: 'sawtooth', gain: 0.3, a: 0.03, lp: 2600, breath: 0.12, vib: 16, scoop: 40, formants: [[1300, 1.5, 7], [2700, 2, 3]] });
INST.accordion = windInst({ amps: [0, 1, 0.7, 0.55, 0.45, 0.35, 0.3, 0.22, 0.18, 0.12, 0.1], gain: 0.3, a: 0.04, lp: 3500, breath: 0, vib: 0, formants: [[1200, 1.2, 5]] });

function bowed({ octave = 0, gain = 0.16, lp = 4500, extra = false }) {
  return (ctx, out, t, m, d, v) => {
    const f = mtof(m), end = t + d, stop = end + 0.5;
    const o = O(ctx, 'sawtooth', f), o2 = O(ctx, 'sawtooth', f);
    o2.detune.value = 6;
    const bp1 = F(ctx, 'peaking', octave ? 300 : 550, 1.4, 6);
    const bp2 = F(ctx, 'peaking', octave ? 1000 : 1600, 1.8, 5);
    const bp3 = F(ctx, 'peaking', 3000, 2, 3);
    const flt = F(ctx, 'lowpass', octave ? 2000 : lp, 0.6);
    const amp = G(ctx, 0);
    adsr(amp.gain, t, { a: Math.min(0.08, d * 0.4), peak: gain * v, tau: 0.5, sus: 0.85, end, rel: 0.15 });
    o.connect(bp1); o2.connect(bp1); bp1.connect(bp2); bp2.connect(bp3); bp3.connect(flt); flt.connect(amp); amp.connect(out);
    vibrato(ctx, [o, o2], t, stop, 5.8, 18, Math.min(0.2, d * 0.5));
    for (const x of [o, o2]) { x.start(t); x.stop(stop); }
    // bow noise
    const n = N(ctx), nb = F(ctx, 'bandpass', 3000, 0.8), ng = G(ctx, 0);
    adsr(ng.gain, t, { a: 0.01, peak: 0.05 * v, tau: 0.06, sus: 0.15, end, rel: 0.1 });
    n.connect(nb); nb.connect(ng); ng.connect(out); startNoise(n, t, stop);
    if (extra) { // nyckelharpa sympathetic strings shimmer + key click
      const s = O(ctx, 'sine', f * 2), sg = G(ctx, 0);
      sg.gain.setValueAtTime(0, t); sg.gain.linearRampToValueAtTime(0.04 * v, t + 0.3); sg.gain.setTargetAtTime(0, end, 0.5);
      s.connect(sg); sg.connect(out); s.start(t); s.stop(end + 2);
      const c = N(ctx), cf = F(ctx, 'bandpass', 1800, 3), cg = G(ctx, 0);
      adsr(cg.gain, t, { a: 0.001, peak: 0.08 * v, tau: 0.01 });
      c.connect(cf); cf.connect(cg); cg.connect(out); startNoise(c, t, t + 0.06);
    }
  };
}
INST.fiddle = bowed({});
INST.nyckel = bowed({ extra: true, gain: 0.14, lp: 3800 });
INST.cello = bowed({ octave: 1, gain: 0.22 });

INST.synthlead = (ctx, out, t, m, d, v) => {
  const f = mtof(m), end = t + d, stop = end + 0.3;
  const o1 = O(ctx, 'sawtooth', f), o2 = O(ctx, 'sawtooth', f);
  o1.detune.value = -7; o2.detune.value = 7;
  const lp = F(ctx, 'lowpass', 800, 3);
  lp.frequency.setValueAtTime(600, t);
  lp.frequency.linearRampToValueAtTime(1200 + 2200 * v, t + 0.04);
  lp.frequency.setTargetAtTime(1000 + 900 * v, t + 0.05, 0.3);
  const amp = G(ctx, 0);
  adsr(amp.gain, t, { a: 0.012, peak: 0.3 * v, tau: 0.4, sus: 0.75, end, rel: 0.12 });
  o1.connect(lp); o2.connect(lp); lp.connect(amp); amp.connect(out);
  vibrato(ctx, [o1, o2], t, stop, 5.5, 14, 0.3);
  for (const o of [o1, o2]) { o.start(t); o.stop(stop); }
};

INST.organ = (ctx, out, t, m, d, v) => {
  const f = mtof(m), end = t + d, stop = end + 0.2;
  const o = O(ctx, wave(ctx, 'organ', [0, 1, 0.75, 0.45, 0.55, 0, 0.3, 0, 0.25]), f);
  const lp = F(ctx, 'lowpass', 3500, 0.5);
  const amp = G(ctx, 0);
  adsr(amp.gain, t, { a: 0.01, peak: 0.3 * v, tau: 1, sus: 0.95, end, rel: 0.06 });
  const l = O(ctx, 'sine', 6.2), lg = G(ctx, 0.06 * v);
  l.connect(lg); lg.connect(amp.gain);
  o.connect(lp); lp.connect(amp); amp.connect(out);
  for (const x of [o, l]) { x.start(t); x.stop(stop); }
};

function ensemble({ voices = 3, spread = 9, a = 0.2, rel = 0.35, lp = 2600, gain = 0.07, type = 'sawtooth', formants = null, vib = 6 }) {
  return (ctx, out, t, m, d, v) => {
    const f = mtof(m), end = t + d, stop = end + rel * 4;
    const flt = F(ctx, 'lowpass', lp * (0.6 + 0.5 * v), 0.6);
    const amp = G(ctx, 0);
    adsr(amp.gain, t, { a: Math.min(a, Math.max(0.01, d * 0.3)), peak: gain * v, tau: 1, sus: 0.9, end, rel });
    const oscs = [];
    for (let k = 0; k < voices; k++) {
      const o = O(ctx, type, f);
      o.detune.value = (k - (voices - 1) / 2) * spread;
      o.connect(flt); oscs.push(o);
    }
    if (formants) {
      const sum = G(ctx, 1);
      for (const [ff, q, g] of formants) { const b = F(ctx, 'bandpass', ff, q); const bg = G(ctx, g); flt.connect(b); b.connect(bg); bg.connect(sum); }
      sum.connect(amp);
    } else flt.connect(amp);
    amp.connect(out);
    if (vib) vibrato(ctx, oscs, t, stop, 5, vib, 0.2);
    for (const o of oscs) { o.start(t); o.stop(stop); }
  };
}
INST.strings = ensemble({ gain: 0.2 });
INST.pad = ensemble({ voices: 2, spread: 12, a: 0.6, rel: 1, lp: 1100, gain: 0.15, vib: 0 });
INST.choir = ensemble({ voices: 3, spread: 10, a: 0.3, rel: 0.5, lp: 4000, gain: 0.4, formants: [[750, 6, 1], [1150, 7, 0.6], [2500, 9, 0.3]] });
INST.drone = ensemble({ voices: 2, spread: 5, a: 0.5, rel: 0.8, lp: 700, gain: 0.13, vib: 0 });

function brassy(lowMul, highMul, gain) {
  return (ctx, out, t, m, d, v) => {
    const f = mtof(m), end = t + d, stop = end + 0.4;
    const o1 = O(ctx, 'sawtooth', f), o2 = O(ctx, 'sawtooth', f);
    o2.detune.value = 8;
    o1.detune.setValueAtTime(-30, t); o1.detune.linearRampToValueAtTime(0, t + 0.05);
    const lp = F(ctx, 'lowpass', f * lowMul, 1.5);
    lp.frequency.setValueAtTime(f * lowMul, t);
    lp.frequency.linearRampToValueAtTime(Math.min(f * highMul * (0.5 + v), 12000), t + 0.07);
    lp.frequency.setTargetAtTime(Math.min(f * highMul * 0.6, 9000), t + 0.08, 0.25);
    const amp = G(ctx, 0);
    adsr(amp.gain, t, { a: Math.min(0.035, d * 0.3), peak: gain * v, tau: 0.5, sus: 0.8, end, rel: 0.12 });
    o1.connect(lp); o2.connect(lp); lp.connect(amp); amp.connect(out);
    vibrato(ctx, [o1, o2], t, stop, 5, 8, 0.35);
    for (const o of [o1, o2]) { o.start(t); o.stop(stop); }
  };
}
INST.brass = brassy(1.5, 7, 0.3);
INST.brassbass = (ctx, out, t, m, d, v) => {
  brassy(1.2, 4, 0.2)(ctx, out, t, m, d, v);
  const o = O(ctx, 'sine', mtof(m)), g = G(ctx, 0);
  adsr(g.gain, t, { a: 0.01, peak: 0.22 * v, tau: 0.4, sus: 0.6, end: t + d, rel: 0.1 });
  o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.3);
};

// ------------------------------------------------------------------- drums
const DRUM = {};
function noiseHit(ctx, out, t, v, { type = 'bandpass', f = 3000, q = 0.8, a = 0.001, tau = 0.05, gain = 0.5, buf = 'noise', len }) {
  const n = N(ctx, buf), fl = F(ctx, type, f, q), g = G(ctx, 0);
  adsr(g.gain, t, { a, peak: gain * v, tau });
  n.connect(fl); fl.connect(g); g.connect(out);
  startNoise(n, t, t + (len || a + tau * 7));
  return fl;
}
function toneHit(ctx, out, t, v, { f, f2 = f, drop = 0.05, type = 'sine', tau = 0.15, gain = 0.6, a = 0.001 }) {
  const o = O(ctx, type, f), g = G(ctx, 0);
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + drop);
  adsr(g.gain, t, { a, peak: gain * v, tau });
  o.connect(g); g.connect(out); o.start(t); o.stop(t + a + tau * 7);
}
function metalHit(ctx, out, t, v, { hp = 7000, tau = 0.05, gain = 0.3, len }) {
  const s = ctx.createBufferSource();
  s.buffer = res(ctx).metal; s.loop = true;
  const fl = F(ctx, 'highpass', hp, 0.7), g = G(ctx, 0);
  adsr(g.gain, t, { a: 0.001, peak: gain * v, tau });
  s.connect(fl); fl.connect(g); g.connect(out);
  s.start(t, Math.random() * 1.2); s.stop(t + (len || tau * 7));
}

DRUM.kick = (c, o, t, v) => { toneHit(c, o, t, v, { f: 150, f2: 46, drop: 0.09, tau: 0.16, gain: 0.75 }); noiseHit(c, o, t, v, { type: 'highpass', f: 3000, tau: 0.004, gain: 0.15 }); };
DRUM.snare = (c, o, t, v) => { toneHit(c, o, t, v, { f: 220, f2: 180, drop: 0.03, type: 'triangle', tau: 0.05, gain: 0.25 }); noiseHit(c, o, t, v, { type: 'highpass', f: 1500, tau: 0.07, gain: 0.32 }); };
DRUM.brush = (c, o, t, v) => noiseHit(c, o, t, v, { f: 3500, q: 0.6, a: 0.03, tau: 0.09, gain: 0.16 });
DRUM.brushTap = (c, o, t, v) => { noiseHit(c, o, t, v, { f: 2500, q: 0.7, tau: 0.05, gain: 0.3 }); toneHit(c, o, t, v, { f: 210, tau: 0.03, gain: 0.12 }); };
DRUM.rim = (c, o, t, v) => { toneHit(c, o, t, v, { f: 1700, tau: 0.012, gain: 0.3 }); toneHit(c, o, t, v, { f: 820, tau: 0.02, gain: 0.25 }); noiseHit(c, o, t, v, { f: 4000, tau: 0.006, gain: 0.2 }); };
DRUM.hat = (c, o, t, v) => { noiseHit(c, o, t, v, { type: 'highpass', f: 7500, tau: 0.03, gain: 0.32 }); metalHit(c, o, t, v, { tau: 0.025, gain: 0.12 }); };
DRUM.hatOpen = (c, o, t, v) => { noiseHit(c, o, t, v, { type: 'highpass', f: 7000, tau: 0.22, gain: 0.16 }); metalHit(c, o, t, v, { tau: 0.2, gain: 0.07 }); };
DRUM.hatPedal = (c, o, t, v) => noiseHit(c, o, t, v, { type: 'highpass', f: 6000, a: 0.004, tau: 0.03, gain: 0.14 });
DRUM.ride = (c, o, t, v) => { metalHit(c, o, t, v, { hp: 5000, tau: 0.5, gain: 0.13, len: 2.5 }); toneHit(c, o, t, v, { f: 5200, tau: 0.25, gain: 0.05 }); noiseHit(c, o, t, v, { type: 'highpass', f: 9000, tau: 0.2, gain: 0.1 }); };
DRUM.crash = (c, o, t, v) => { metalHit(c, o, t, v, { hp: 4000, tau: 0.9, gain: 0.1, len: 5 }); noiseHit(c, o, t, v, { type: 'highpass', f: 5000, tau: 0.8, gain: 0.22, len: 5 }); };
DRUM.shaker = (c, o, t, v) => noiseHit(c, o, t, v, { f: 6500, q: 1, a: 0.012, tau: 0.03, gain: 0.1 });
DRUM.tamb = (c, o, t, v) => { metalHit(c, o, t, v, { hp: 8000, tau: 0.07, gain: 0.25 }); noiseHit(c, o, t, v, { type: 'highpass', f: 9000, tau: 0.05, gain: 0.22 }); };
DRUM.conga = (c, o, t, v) => { toneHit(c, o, t, v, { f: 230, f2: 196, drop: 0.03, tau: 0.16, gain: 0.5 }); noiseHit(c, o, t, v, { f: 1500, tau: 0.01, gain: 0.15 }); };
DRUM.congaHi = (c, o, t, v) => { toneHit(c, o, t, v, { f: 340, f2: 300, drop: 0.025, tau: 0.12, gain: 0.45 }); noiseHit(c, o, t, v, { f: 2000, tau: 0.008, gain: 0.18 }); };
DRUM.bongo = (c, o, t, v) => toneHit(c, o, t, v, { f: 480, f2: 420, drop: 0.02, tau: 0.08, gain: 0.4 });
DRUM.claves = (c, o, t, v) => toneHit(c, o, t, v, { f: 2500, tau: 0.03, gain: 0.35 });
DRUM.cowbell = (c, o, t, v) => {
  const g = G(c, 0); const bp = F(c, 'bandpass', 1000, 1.2);
  adsr(g.gain, t, { a: 0.001, peak: 0.25 * v, tau: 0.09 });
  for (const f of [587, 845]) { const x = O(c, 'square', f); x.connect(bp); x.start(t); x.stop(t + 0.6); }
  bp.connect(g); g.connect(o);
};
DRUM.woodblock = (c, o, t, v) => { toneHit(c, o, t, v, { f: 1050, tau: 0.03, gain: 0.35 }); toneHit(c, o, t, v, { f: 2500, tau: 0.015, gain: 0.1 }); };
DRUM.taiko = (c, o, t, v) => { toneHit(c, o, t, v, { f: 85, f2: 55, drop: 0.15, tau: 0.45, gain: 0.6 }); noiseHit(c, o, t, v, { type: 'lowpass', f: 400, tau: 0.12, gain: 0.5 }); };
DRUM.timp = (c, o, t, v, m = 41) => { const f = mtof(m); toneHit(c, o, t, v, { f: f * 1.03, f2: f, drop: 0.08, tau: 0.8, gain: 0.6 }); toneHit(c, o, t, v, { f: f * 1.5, tau: 0.4, gain: 0.15 }); noiseHit(c, o, t, v, { type: 'lowpass', f: 600, tau: 0.04, gain: 0.3 }); };
DRUM.tomLo = (c, o, t, v) => { toneHit(c, o, t, v, { f: 120, f2: 85, drop: 0.2, tau: 0.25, gain: 0.7 }); noiseHit(c, o, t, v, { f: 800, tau: 0.03, gain: 0.15 }); };
DRUM.tomHi = (c, o, t, v) => { toneHit(c, o, t, v, { f: 190, f2: 140, drop: 0.15, tau: 0.2, gain: 0.6 }); noiseHit(c, o, t, v, { f: 1000, tau: 0.03, gain: 0.15 }); };
DRUM.frame = (c, o, t, v) => { toneHit(c, o, t, v, { f: 110, f2: 80, drop: 0.1, tau: 0.22, gain: 0.45 }); noiseHit(c, o, t, v, { f: 500, tau: 0.05, gain: 0.2 }); };
DRUM.stomp = (c, o, t, v) => { toneHit(c, o, t, v, { f: 75, f2: 50, drop: 0.06, tau: 0.09, gain: 0.5 }); noiseHit(c, o, t, v, { type: 'lowpass', f: 350, tau: 0.05, gain: 0.5 }); };
DRUM.snap = (c, o, t, v) => { noiseHit(c, o, t, v, { f: 1900, q: 3, tau: 0.025, gain: 0.6 }); };
DRUM.guiro = (c, o, t, v) => { for (let k = 0; k < 9; k++) noiseHit(c, o, t + k * 0.022, v * (0.6 + k * 0.04), { f: 3200, q: 2, tau: 0.006, gain: 0.35 }); };
DRUM.triangle = (c, o, t, v) => { toneHit(c, o, t, v, { f: 3300, tau: 0.8, gain: 0.06 }); toneHit(c, o, t, v, { f: 4870, tau: 0.5, gain: 0.04 }); toneHit(c, o, t, v, { f: 7150, tau: 0.3, gain: 0.02 }); };
DRUM.chipKick = (c, o, t, v) => toneHit(c, o, t, v, { f: 220, f2: 40, drop: 0.1, type: 'triangle', tau: 0.09, gain: 0.8 });
DRUM.chipSnare = (c, o, t, v) => { noiseHit(c, o, t, v, { type: 'highpass', f: 800, tau: 0.07, gain: 0.35, buf: 'lfsr' }); toneHit(c, o, t, v, { f: 260, f2: 160, drop: 0.05, type: 'square', tau: 0.03, gain: 0.12 }); };
DRUM.chipHat = (c, o, t, v) => noiseHit(c, o, t, v, { type: 'highpass', f: 6000, tau: 0.02, gain: 0.2, buf: 'lfsr' });
DRUM.chipCrash = (c, o, t, v) => noiseHit(c, o, t, v, { type: 'highpass', f: 3000, tau: 0.4, gain: 0.25, buf: 'lfsr', len: 2.5 });

// ------------------------------------------------------------- ambience fx
const FX = {};
FX.crackle = (c, o, t, d, v) => {
  const s = c.createBufferSource(); s.buffer = res(c).crackle; s.loop = true;
  const g = G(c, 0); const hp = F(c, 'highpass', 300, 0.5);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5 * v, t + 0.02);
  g.gain.setValueAtTime(0.5 * v, t + d - 0.02); g.gain.linearRampToValueAtTime(0, t + d);
  s.connect(hp); hp.connect(g); g.connect(o);
  s.start(t, Math.random() * 5); s.stop(t + d + 0.01);
};
FX.bird = (c, o, t, d, v, m = 90) => {
  const f = mtof(m);
  const chirps = 2 + Math.floor(Math.random() * 3);
  for (let k = 0; k < chirps; k++) {
    const t0 = t + k * 0.11;
    const x = O(c, 'sine', f), g = G(c, 0);
    x.frequency.setValueAtTime(f * 0.8, t0);
    x.frequency.exponentialRampToValueAtTime(f * 1.25, t0 + 0.04);
    x.frequency.exponentialRampToValueAtTime(f * 0.9, t0 + 0.08);
    adsr(g.gain, t0, { a: 0.01, peak: 0.06 * v, tau: 0.025 });
    x.connect(g); g.connect(o); x.start(t0); x.stop(t0 + 0.2);
  }
};
function swell(c, o, t, d, v, { f0, f1, q, gain }) {
  const n = N(c), bp = F(c, 'bandpass', f0, q), g = G(c, 0);
  bp.frequency.setValueAtTime(f0, t);
  bp.frequency.linearRampToValueAtTime(f1, t + d * 0.45);
  bp.frequency.linearRampToValueAtTime(f0, t + d);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain * v, t + d * 0.45);
  g.gain.linearRampToValueAtTime(0, t + d);
  n.connect(bp); bp.connect(g); g.connect(o);
  startNoise(n, t, t + d + 0.05);
}
FX.wave = (c, o, t, d, v) => swell(c, o, t, Math.min(d, 9), v, { f0: 350, f1: 1100, q: 0.6, gain: 0.2 });
FX.wind = (c, o, t, d, v) => swell(c, o, t, Math.min(d, 14), v, { f0: 500, f1: 900, q: 3, gain: 0.25 });

export const INSTRUMENT_NAMES = Object.keys(INST);
export const DRUM_NAMES = Object.keys(DRUM);
export const FX_NAMES = Object.keys(FX);

export function makeVoices(ctx) {
  res(ctx);
  return {
    has: (name) => !!(INST[name] || DRUM[name] || FX[name]),
    play(name, out, t, m, d, v) {
      const f = INST[name] || INST.epiano;
      f(ctx, out, t, m, Math.max(0.03, d), v);
    },
    drum(name, out, t, v, m) { const f = DRUM[name]; if (f) f(ctx, out, t, v, m); },
    fx(name, out, t, d, v, m) { const f = FX[name]; if (f) f(ctx, out, t, d, v, m); },
  };
}

/** Shared generated buffers (noise, metal, lfsr) for the SFX module. */
export function sharedBuffers(ctx) { return res(ctx); }
export { adsr, mtof };
