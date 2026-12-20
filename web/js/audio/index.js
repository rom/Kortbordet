// Kortbordet audio: procedural background music and synthesized sound effects.
//
//   import { audio } from './audio/index.js';
//   audio.unlock();                                   // after a user gesture
//   audio.setVolume({ music: 0.6, sfx: 0.8 });        // 0..1, either key optional
//   audio.music({ kind: 'level', scene: 'cafe', level: 7, seed: 42 });
//   audio.sfx('deal');
//   audio.stopMusic(1.5);
//   audio.setMuted(true);
//
// Every method is a safe no-op (never throws) before unlock() or where Web
// Audio is unavailable (Node, old browsers). A music() request made before
// unlock() is remembered and starts on unlock.

import { composeSong, SCENES, KINDS, STYLE_NAMES } from './composer.js';
import { makeVoices } from './instruments.js';
import { playSfx, SFX_NAMES } from './sfx.js';
import { createMixer, Track } from './engine.js';

const LOOKAHEAD = 0.35; // seconds of audio scheduled ahead
const TICK_MS = 50;
const SFX_MIN_GAP = { hover: 0.06, tick: 0.03, click: 0.03, deal: 0.025, chip: 0.03, coin: 0.03 };

const clamp01 = (x) => Math.max(0, Math.min(1, Number(x)));
const specKey = (s) => [s.kind, s.scene ?? '', s.level ?? '', s.seed ?? ''].join('|');

function normSpec(spec) {
  const s = Object.assign({}, spec || {});
  if (!KINDS.includes(s.kind)) s.kind = 'level';
  if (s.kind === 'level' || s.kind === 'boss' || s.kind === 'mega') s.level = Math.max(1, Math.min(40, Math.round(Number(s.level) || 1)));
  else delete s.level;
  if (s.kind === 'menu' || s.kind === 'demo') { delete s.seed; delete s.scene; }
  if (s.scene != null && !SCENES.includes(s.scene)) delete s.scene;
  return s;
}

class KortAudio {
  constructor() {
    this.enabled = false;
    this.muted = false;
    this.volume = { music: 0.6, sfx: 0.8 };
    this.pauseWhenHidden = true;
    this.ctx = null;
    this.mixer = null;
    this.voices = null;
    this.current = null;
    this.tracks = [];
    this.wanted = null;
    this.lastSfx = Object.create(null);
    this._timer = null;
    this._onVis = null;
  }

  /** Create/resume the AudioContext. Call from a user gesture. Returns true if audio works. */
  unlock() {
    try {
      if (!this.ctx) {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC({ latencyHint: 'playback' });
        this.mixer = createMixer(this.ctx, this.ctx.destination);
        this.voices = makeVoices(this.ctx);
        this._applyVolume();
        this._timer = setInterval(() => this._tick(), TICK_MS);
        if (typeof document !== 'undefined' && document.addEventListener) {
          this._onVis = () => {
            if (!this.ctx || !this.pauseWhenHidden) return;
            if (document.hidden) this.ctx.suspend().catch(() => {});
            else this.ctx.resume().catch(() => {});
          };
          document.addEventListener('visibilitychange', this._onVis);
        }
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      this.enabled = true;
      if (this.wanted && !this.current) this._start(this.wanted, 0.6);
      return true;
    } catch (e) {
      this.enabled = false;
      return false;
    }
  }

  /** Volumes 0..1; either key optional. */
  setVolume(v = {}) {
    try {
      if (v.music != null && Number.isFinite(Number(v.music))) this.volume.music = clamp01(v.music);
      if (v.sfx != null && Number.isFinite(Number(v.sfx))) this.volume.sfx = clamp01(v.sfx);
      this._applyVolume();
    } catch (e) { /* never throw */ }
  }

  setMuted(m) {
    try { this.muted = !!m; this._applyVolume(); } catch (e) { /* never throw */ }
  }

  /** Start (crossfade to) a music track. Same track again = no-op. */
  music(spec) {
    try {
      const s = normSpec(spec);
      this.wanted = s;
      if (!this.enabled || !this.ctx) return;
      const key = specKey(s);
      if (this.current && this.current.key === key && !this.current.stopping) return;
      this._start(s, this.current ? 1.4 : 0.5);
    } catch (e) { /* never throw */ }
  }

  /** Fade out and stop the music. */
  stopMusic(fadeSeconds = 1) {
    try {
      this.wanted = null;
      const f = Number.isFinite(Number(fadeSeconds)) ? Math.max(0, Number(fadeSeconds)) : 1;
      for (const t of this.tracks) if (!t.stopping) t.fadeOut(f);
      this.current = null;
    } catch (e) { /* never throw */ }
  }

  /** Play a sound effect by name (see SFX_NAMES). */
  sfx(name) {
    try {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const gap = SFX_MIN_GAP[name] ?? 0.015;
      if (this.lastSfx[name] != null && now - this.lastSfx[name] < gap) return;
      this.lastSfx[name] = now;
      playSfx(this.ctx, this.mixer.sfxGain, name, now + 0.005);
    } catch (e) { /* never throw */ }
  }

  /** Info about the music that a spec produces (works without Web Audio). */
  describe(spec) {
    try {
      const s = composeSong(normSpec(spec));
      return { title: s.title, style: s.style, key: s.keyName, mode: s.mode, bpm: s.bpm, meter: s.meter, instruments: s.inst, bars: s.bars.length, loop: s.loop, form: s.form };
    } catch (e) { return null; }
  }

  /** What is playing now (for debugging / UI). */
  get nowPlaying() { return this.current ? { key: this.current.key, title: this.current.song.title, bar: this.current.nextBar } : null; }

  /** AnalyserNode on the master output (or null), for visualizers. */
  analyser() { return this.mixer ? this.mixer.analyser : null; }

  /**
   * Render a track (spec) or a sound effect ({ sfx: name }) offline.
   * Returns Promise<AudioBuffer> or null when OfflineAudioContext is missing.
   */
  renderOffline(spec, seconds = 4, sampleRate = 44100, { only = null } = {}) {
    try {
      const OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
      if (!OAC) return null;
      const oc = new OAC(2, Math.ceil(seconds * sampleRate), sampleRate);
      const mixer = createMixer(oc, oc.destination);
      mixer.musicGain.gain.value = 1;
      mixer.sfxGain.gain.value = 1;
      if (spec && spec.sfx) playSfx(oc, mixer.sfxGain, spec.sfx, 0.02);
      else {
        const s = normSpec(spec);
        const tr = new Track(oc, mixer, makeVoices(oc), composeSong(s), { start: 0.05, fadeIn: 0.02, key: specKey(s), only });
        tr.schedule(seconds);
      }
      return oc.startRendering();
    } catch (e) { return null; }
  }

  // ---------------------------------------------------------------- internal
  _applyVolume() {
    if (!this.mixer) return;
    const now = this.ctx.currentTime;
    const m = this.muted ? 0 : 1;
    // perceptual curve
    const mv = Math.pow(this.volume.music, 1.6) * m;
    const sv = Math.pow(this.volume.sfx, 1.6) * m;
    this.mixer.musicGain.gain.setTargetAtTime(mv, now, 0.05);
    this.mixer.sfxGain.gain.setTargetAtTime(sv, now, 0.02);
  }

  _start(spec, fade) {
    const song = composeSong(spec);
    const now = this.ctx.currentTime;
    for (const t of this.tracks) if (!t.stopping) t.fadeOut(fade);
    const tr = new Track(this.ctx, this.mixer, this.voices, song, { start: now + 0.08, fadeIn: this.current ? fade : 0.25, key: specKey(spec) });
    this.tracks.push(tr);
    this.current = tr;
    tr.schedule(now + LOOKAHEAD);
  }

  _tick() {
    try {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      for (const t of this.tracks) t.schedule(now + LOOKAHEAD);
      this.tracks = this.tracks.filter((t) => !t.reap(now));
      if (this.current && this.current.ended) {
        // a non-looping track (victory fanfare) finished
        this.current = null;
        this.wanted = null;
      }
    } catch (e) { /* keep ticking */ }
  }
}

export const audio = new KortAudio();
export default audio;
export { SFX_NAMES, SCENES, KINDS, STYLE_NAMES };
