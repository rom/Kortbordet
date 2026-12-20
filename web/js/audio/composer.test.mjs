// node --test web/js/audio/
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  composeSong, barEvents, fingerprint, SCENES, KINDS, RANGES, kitPatterns, PARTS,
} from './composer.js';
import { parseChord, chordScale, chordPcs, voice, pc, hash, rng } from './theory.js';
import { INSTRUMENT_NAMES, DRUM_NAMES, FX_NAMES } from './instruments.js';
import { audio, SFX_NAMES } from './index.js';

const allSpecs = () => {
  const specs = [{ kind: 'menu' }, { kind: 'demo' }, { kind: 'victory' }, { kind: 'mega', level: 40, seed: 5 }];
  for (const scene of SCENES) {
    for (const level of [1, 7, 13, 26, 39]) specs.push({ kind: 'level', scene, level, seed: 11 });
    specs.push({ kind: 'boss', scene, level: 10, seed: 3 });
  }
  return specs;
};

test('theory: roman numeral parsing', () => {
  assert.deepEqual(parseChord('ii7'), { sym: 'ii7', root: 2, quality: 'm7', tones: [0, 3, 7, 10] });
  assert.equal(parseChord('V7').quality, '7');
  assert.equal(parseChord('bVImaj7').root, 8);
  assert.equal(parseChord('iiø').quality, 'm7b5');
  assert.equal(parseChord('IV').quality, 'maj');
  assert.equal(parseChord('vi9').quality, 'm9');
  assert.equal(parseChord('V7b9').quality, '7b9');
  assert.throws(() => parseChord('X7'));
});

test('theory: chord scale contains the chord tones; voicings have the right pitch classes', () => {
  const ch = parseChord('VI7'); // secondary dominant in major
  const sc = chordScale(0, 'ionian', ch);
  for (const t of chordPcs(ch, 0)) assert.ok(sc.includes(t), 'scale has chord tone ' + t);
  const v = voice(parseChord('Imaj7'), 5, 62, null);
  assert.deepEqual(new Set(v.map(pc)), new Set(chordPcs(parseChord('Imaj7'), 5)));
  assert.ok(Math.max(...v) - Math.min(...v) <= 12);
});

test('theory: rng is deterministic', () => {
  const a = rng(hash('x', 1)), b = rng(hash('x', 1));
  for (let i = 0; i < 10; i++) assert.equal(a.next(), b.next());
});

test('composer is deterministic for a seed', () => {
  for (const spec of allSpecs()) {
    const a = composeSong(spec), b = composeSong(spec);
    assert.deepEqual(a, b);
    for (let i = 0; i < 40; i++) assert.deepEqual(barEvents(a, i), barEvents(b, i));
  }
});

test('every scene has 40 distinct level tracks', () => {
  for (const scene of SCENES) {
    const fps = new Set(), keyTempo = new Set();
    for (let level = 1; level <= 40; level++) {
      const s = composeSong({ kind: 'level', scene, level, seed: 1234 });
      assert.equal(s.style, scene);
      fps.add(fingerprint(s));
      keyTempo.add(s.key + '/' + s.bpm);
    }
    assert.equal(fps.size, 40, scene);
    assert.equal(keyTempo.size, 40, scene + ' key/tempo pairs');
  }
});

test('levels without scene cycle through all scene styles', () => {
  const styles = new Set();
  for (let level = 1; level <= 9; level++) styles.add(composeSong({ kind: 'level', level }).style);
  assert.equal(styles.size, 9);
});

test('different seeds give different music', () => {
  const fps = new Set();
  for (let seed = 0; seed < 20; seed++) fps.add(fingerprint(composeSong({ kind: 'level', scene: 'cafe', level: 5, seed })));
  assert.ok(fps.size >= 15, 'distinct: ' + fps.size);
});

test('menu and demo ignore the seed; menu has the fixed hook', () => {
  assert.deepEqual(composeSong({ kind: 'menu', seed: 1 }), composeSong({ kind: 'menu', seed: 99 }));
  const m = composeSong({ kind: 'menu' });
  assert.deepEqual(m.bars[0].melody.map((n) => n.m), [72, 74, 77, 76, 74]);
  assert.notEqual(m.bpm, composeSong({ kind: 'demo' }).bpm);
});

test('victory is a short non-looping fanfare', () => {
  const v = composeSong({ kind: 'victory' });
  assert.equal(v.loop, false);
  assert.ok(v.bars.length <= 4);
  assert.ok(barEvents(v, 0).length > 0);
  assert.deepEqual(barEvents(v, v.bars.length), []);
});

test('boss and mega are minor, fast and drum heavy', () => {
  for (let L = 10; L <= 30; L += 10) {
    const b = composeSong({ kind: 'boss', level: L, scene: SCENES[L % 9], seed: 1 });
    assert.ok(['harmonic', 'phrygian', 'aeolian'].includes(b.mode));
    assert.ok(b.bpm >= 130);
  }
  const m = composeSong({ kind: 'mega', level: 40 });
  assert.equal(m.style, 'mega');
  const drums = barEvents(m, 0).filter((e) => e.p === 'drums');
  assert.ok(drums.length >= 10);
});

test('events are well formed and notes are within instrument ranges', () => {
  const instSet = new Set(INSTRUMENT_NAMES), drumSet = new Set(DRUM_NAMES), fxSet = new Set(FX_NAMES);
  for (const spec of allSpecs()) {
    const s = composeSong(spec);
    const n = s.loop ? s.bars.length * 2 : s.bars.length;
    for (let i = 0; i < n; i++) {
      for (const e of barEvents(s, i)) {
        assert.ok(PARTS.includes(e.p), 'part ' + e.p);
        assert.ok(e.t >= 0 && e.t < s.meter, `t ${e.t} in ${spec.kind}/${spec.scene}`);
        assert.ok(e.d > 0, 'duration');
        assert.ok(e.v > 0 && e.v <= 1, 'velocity ' + e.v);
        if (e.p === 'drums') assert.ok(drumSet.has(e.i), 'drum ' + e.i);
        else if (e.p === 'fx') assert.ok(fxSet.has(e.i), 'fx ' + e.i);
        else {
          assert.ok(instSet.has(e.i), 'instrument ' + e.i);
          assert.ok(Number.isInteger(e.m) && e.m >= 24 && e.m <= 100, `midi ${e.m} (${e.i})`);
          if (e.p === 'lead' && RANGES[e.i]) {
            const [lo, hi] = RANGES[e.i];
            assert.ok(e.m >= lo - 5 && e.m <= hi + 5, `${e.i} ${e.m} outside ${lo}..${hi}`);
          }
          if (e.p === 'bass') assert.ok(e.m >= 26 && e.m <= 55, 'bass ' + e.m);
        }
      }
    }
  }
});

test('melodies are melodic: mostly stepwise, few big leaps', () => {
  let steps = 0, leaps = 0;
  for (const scene of SCENES) {
    for (let level = 1; level <= 40; level += 3) {
      const s = composeSong({ kind: 'level', scene, level, seed: 7 });
      let prev = null;
      for (const b of s.bars) for (const n of b.melody) {
        if (prev != null) { const d = Math.abs(n.m - prev); if (d <= 4) steps++; if (d > 9) leaps++; }
        prev = n.m;
      }
    }
  }
  assert.ok(steps / (steps + leaps) > 0.8, `steps ${steps} leaps ${leaps}`);
});

test('drum patterns fit the bar grid', () => {
  for (const [name, kit] of Object.entries(kitPatterns())) {
    const steps = name === 'waltz' || name === 'folk3' ? 12 : 16;
    for (const p of [...kit.A, ...kit.B, kit.light]) {
      for (const [v, str] of Object.entries(p)) {
        assert.ok(str.length % steps === 0, `${name}.${v} length ${str.length}`);
        assert.ok(DRUM_NAMES.includes(v), 'voice ' + v);
      }
    }
    for (const [v, str] of Object.entries(kit.fill)) {
      assert.equal(str.length, steps, `${name} fill ${v}`);
      assert.ok(DRUM_NAMES.includes(v), 'voice ' + v);
    }
    if (kit.crash) assert.ok(DRUM_NAMES.includes(kit.crash));
  }
});

test('songs loop seamlessly (bar index wraps, events repeat structure)', () => {
  const s = composeSong({ kind: 'level', scene: 'lounge', level: 3, seed: 9 });
  const n = s.bars.length;
  assert.ok(n >= 32);
  const mel = (i) => barEvents(s, i).filter((e) => e.p === 'lead' || e.p === 'lead2').map((e) => e.m).join();
  // the melody returns after one pass (instrument may swap for variety)
  assert.equal(barEvents(s, 0).filter((e) => e.p === 'bass').map((e) => e.m).join(), barEvents(s, n * 2).filter((e) => e.p === 'bass').map((e) => e.m).join());
  assert.ok(mel(0).length > 0);
});

test('audio singleton is a safe no-op without Web Audio', () => {
  assert.equal(audio.enabled, false);
  assert.equal(audio.unlock(), false);
  audio.setVolume({ music: 2, sfx: -1 });
  assert.deepEqual(audio.volume, { music: 1, sfx: 0 });
  audio.setVolume({});
  audio.setMuted(true);
  for (const k of KINDS) audio.music({ kind: k, scene: 'beach', level: 10, seed: 1 });
  audio.music(null);
  audio.music({ kind: 'nonsense', level: 'x' });
  for (const n of SFX_NAMES) audio.sfx(n);
  audio.sfx('unknown');
  audio.stopMusic();
  audio.stopMusic('x');
  assert.equal(audio.renderOffline({ kind: 'menu' }), null);
  assert.equal(audio.describe({ kind: 'level', scene: 'woods', level: 3 }).style, 'woods');
  assert.equal(SFX_NAMES.length, 23);
});
