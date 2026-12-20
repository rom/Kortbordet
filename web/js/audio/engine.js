// Mixer, reverb and the look-ahead track scheduler (Web Audio only).

import { barEvents, barSeconds } from './composer.js';

/** Generated stereo impulse response (exponentially decaying, darkening noise). */
export function makeImpulse(ctx, seconds = 2.4, decay = 3, predelay = 0.015) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, len, sr);
  const pre = Math.floor(sr * predelay);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = pre; i < len; i++) {
      const x = (i - pre) / (len - pre);
      const k = 0.9 - 0.75 * x; // darker as it decays
      lp += k * ((Math.random() * 2 - 1) - lp);
      d[i] = lp * Math.pow(1 - x, decay);
    }
    // a few early reflections
    for (let r = 0; r < 6; r++) {
      const at = pre + Math.floor(sr * (0.007 + Math.random() * 0.05));
      if (at < len) d[at] += (Math.random() < 0.5 ? -1 : 1) * (0.5 - r * 0.06);
    }
  }
  return buf;
}

export function createMixer(ctx, destination) {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20;
  limiter.attack.value = 0.002; limiter.release.value = 0.12;
  const master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(limiter);
  limiter.connect(destination);
  const analyser = ctx.createAnalyser ? ctx.createAnalyser() : null;
  if (analyser) { analyser.fftSize = 1024; limiter.connect(analyser); }

  const musicGain = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -20; comp.knee.value = 12; comp.ratio.value = 3;
  comp.attack.value = 0.012; comp.release.value = 0.25;
  const musicIn = ctx.createGain();
  musicIn.gain.value = 0.75;
  musicIn.connect(comp); comp.connect(musicGain); musicGain.connect(master);

  const reverb = ctx.createConvolver();
  reverb.buffer = makeImpulse(ctx);
  const reverbIn = ctx.createGain();
  const reverbOut = ctx.createGain(); reverbOut.gain.value = 0.55;
  reverbIn.connect(reverb); reverb.connect(reverbOut); reverbOut.connect(musicIn);

  const sfxGain = ctx.createGain();
  sfxGain.connect(master);
  const room = ctx.createConvolver();
  room.buffer = makeImpulse(ctx, 0.7, 4, 0.005);
  const roomSend = ctx.createGain(); roomSend.gain.value = 0.12;
  sfxGain.connect(roomSend); roomSend.connect(room); room.connect(master);

  return { master, musicGain, musicIn, reverbIn, sfxGain, analyser, limiter };
}

const PART_MIX = {
  lead: { g: 0.6, pan: 0.08, send: 0.28 },
  lead2: { g: 0.45, pan: -0.28, send: 0.32 },
  comp: { g: 0.5, pan: -0.14, send: 0.24 },
  bass: { g: 0.55, pan: 0, send: 0.04 },
  pad: { g: 0.42, pan: 0.18, send: 0.45 },
  drums: { g: 0.52, pan: 0, send: 0.1 },
  fx: { g: 0.45, pan: 0, send: 0.25 },
};
const DRUM_PAN = {
  hat: 0.3, hatOpen: 0.3, hatPedal: 0.28, ride: -0.3, shaker: 0.4, tamb: -0.35, conga: -0.3, congaHi: -0.15,
  bongo: 0.35, claves: 0.45, cowbell: -0.4, woodblock: 0.3, guiro: -0.4, triangle: 0.35, tomHi: 0.25, tomLo: -0.25,
  chipHat: 0.2, brush: -0.1, rim: 0.1,
};

let trackIds = 0;

export class Track {
  constructor(ctx, mixer, voices, song, { start, fadeIn = 0.4, key = '', only = null } = {}) {
    this.only = only; // optional set of parts to play (diagnostics)
    this.id = ++trackIds;
    this.ctx = ctx; this.mixer = mixer; this.voices = voices; this.song = song; this.key = key;
    this.barSec = barSeconds(song);
    this.spb = 60 / song.bpm;
    this.nextBar = 0;
    this.nextTime = start;
    this.ended = false; // finished (or faded out)
    this.stopping = false;
    this.endTime = Infinity;
    this.dry = ctx.createGain();
    this.wet = ctx.createGain();
    for (const g of [this.dry, this.wet]) {
      g.gain.setValueAtTime(0, ctx.currentTime);
      g.gain.linearRampToValueAtTime(1, start + Math.max(0.02, fadeIn));
    }
    this.dry.connect(mixer.musicIn);
    this.wet.connect(mixer.reverbIn);
    this.channels = new Map();
  }

  channel(part, pan) {
    const id = part + (pan ?? '');
    let ch = this.channels.get(id);
    if (ch) return ch;
    const ctx = this.ctx;
    const mix = PART_MIX[part] || PART_MIX.fx;
    const g = ctx.createGain();
    g.gain.value = mix.g;
    let node = g;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan ?? mix.pan;
      g.connect(p); node = p;
    }
    node.connect(this.dry);
    const s = ctx.createGain();
    s.gain.value = mix.send;
    g.connect(s); s.connect(this.wet);
    ch = g;
    this.channels.set(id, ch);
    return ch;
  }

  /** Schedule all bars that start before `horizon` (seconds). */
  schedule(horizon) {
    if (this.ended || this.stopping) return;
    const song = this.song;
    const now = this.ctx.currentTime;
    if (this.nextTime < now - 0.2) this.nextTime = now + 0.05; // fell behind: resync
    while (this.nextTime < horizon) {
      if (!song.loop && this.nextBar >= song.bars.length) {
        this.endTime = this.nextTime + 2.5;
        this.stopping = true;
        return;
      }
      const t0 = this.nextTime;
      const evs = barEvents(song, this.nextBar);
      for (const e of evs) {
        if (this.only && !this.only.includes(e.p)) continue;
        const t = t0 + e.t * this.spb;
        const d = e.d * this.spb;
        try {
          if (e.p === 'drums') this.voices.drum(e.i, this.channel('drums', DRUM_PAN[e.i]), t, e.v, e.m);
          else if (e.p === 'fx') this.voices.fx(e.i, this.channel('fx'), t, d, e.v, e.m);
          else this.voices.play(e.i, this.channel(e.p), t, e.m, d, e.v);
        } catch (err) { /* one bad note must never stop the music */ }
      }
      this.nextBar++;
      this.nextTime += this.barSec;
    }
  }

  fadeOut(seconds = 1) {
    const ctx = this.ctx, now = ctx.currentTime;
    this.stopping = true;
    const s = Math.max(0.02, seconds);
    for (const g of [this.dry, this.wet]) {
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(0, now + s);
    }
    this.endTime = Math.min(this.endTime, now + s + 0.1);
  }

  /** Called by the engine; disconnects when done. Returns true when finished. */
  reap(now) {
    if (this.ended) return true;
    if (this.stopping && now > this.endTime) {
      this.ended = true;
      try { this.dry.disconnect(); this.wet.disconnect(); } catch (e) { /* ignore */ }
      return true;
    }
    return false;
  }
}
