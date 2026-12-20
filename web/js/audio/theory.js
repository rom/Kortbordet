// Music theory helpers for the procedural composer. Pure functions, no Web
// Audio: usable in Node tests and in the browser.

/** FNV-1a hash of any number of strings/numbers → uint32. */
export function hash(...parts) {
  let h = 0x811c9dc5;
  const s = parts.map((p) => String(p)).join('\u0001');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Small seeded PRNG (mulberry32) with convenience helpers. */
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const r = {
    next,
    float: (lo = 0, hi = 1) => lo + (hi - lo) * next(),
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)), // inclusive
    chance: (p) => next() < p,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    /** weighted pick from [[item, weight], ...] */
    weighted: (pairs) => {
      let total = 0;
      for (const [, w] of pairs) total += w;
      let x = next() * total;
      for (const [it, w] of pairs) {
        x -= w;
        if (x <= 0) return it;
      }
      return pairs[pairs.length - 1][0];
    },
  };
  return r;
}

export const MODES = {
  ionian: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11], // harmonic minor
  phrygdom: [0, 1, 4, 5, 7, 8, 10], // phrygian dominant
};

export const MINOR_MODES = new Set(['dorian', 'phrygian', 'aeolian', 'harmonic']);

export const NOTE_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

export const CHORDS = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  mmaj7: [0, 3, 7, 11],
  m7b5: [0, 3, 6, 10],
  dim7: [0, 3, 6, 9],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  '9': [0, 4, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  m9: [0, 3, 7, 10, 14],
  add9: [0, 4, 7, 14],
  '7b9': [0, 4, 7, 10, 13],
  '13': [0, 4, 7, 10, 21],
  '7sus4': [0, 5, 7, 10],
  '5': [0, 7],
};

const DEGREE = { I: 0, II: 2, III: 4, IV: 5, V: 7, VI: 9, VII: 11 };
const ROMAN_RE = /^([b#]?)(VII|VI|V|IV|III|II|I|vii|vi|v|iv|iii|ii|i)(.*)$/;

/**
 * Parse a roman-numeral chord symbol relative to the key's tonic.
 * Upper case = major, lower case = minor. Suffixes: 7 maj7 6 9 maj9 ø o o7 +
 * sus2 sus4 7sus4 add9 7b9 13 5. Returns { root (0..11), quality, tones }.
 */
export function parseChord(sym) {
  const m = ROMAN_RE.exec(sym);
  if (!m) throw new Error('bad chord ' + sym);
  const [, acc, num, sufRaw] = m;
  const upper = num === num.toUpperCase();
  let root = DEGREE[num.toUpperCase()];
  if (acc === 'b') root -= 1;
  if (acc === '#') root += 1;
  root = (root + 12) % 12;
  const suf = sufRaw.trim();
  let q;
  switch (suf) {
    case '': q = upper ? 'maj' : 'min'; break;
    case '7': q = upper ? '7' : 'm7'; break;
    case 'maj7': q = upper ? 'maj7' : 'mmaj7'; break;
    case '6': q = upper ? '6' : 'm6'; break;
    case '9': q = upper ? '9' : 'm9'; break;
    case 'maj9': q = 'maj9'; break;
    case 'ø': case 'ø7': q = 'm7b5'; break;
    case 'o': case '°': q = 'dim'; break;
    case 'o7': case '°7': q = 'dim7'; break;
    case '+': q = 'aug'; break;
    default:
      if (CHORDS[suf]) q = suf;
      else throw new Error('bad chord suffix ' + sym);
  }
  return { sym, root, quality: q, tones: CHORDS[q].slice() };
}

export const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const pc = (m) => ((m % 12) + 12) % 12;
export const noteName = (m) => NOTE_NAMES[pc(m)] + (Math.floor(m / 12) - 1);

/** Pitch classes (absolute, 0..11) of a chord in a key. */
export function chordPcs(chord, key) {
  return chord.tones.map((t) => pc(key + chord.root + t));
}

/**
 * Scale adjusted to a chord: chord tones that are not in the mode replace the
 * nearest scale tone (so passing notes do not clash with secondary dominants
 * etc.). Returns 7 sorted absolute pitch classes.
 */
export function chordScale(key, modeName, chord) {
  const scale = MODES[modeName].map((s) => pc(key + s));
  const cps = chordPcs(chord, key);
  for (const c of cps) {
    if (scale.includes(c)) continue;
    let best = -1, bestD = 99;
    for (let i = 0; i < scale.length; i++) {
      if (cps.includes(scale[i])) continue;
      const d = Math.min(Math.abs(scale[i] - c), 12 - Math.abs(scale[i] - c));
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best >= 0 && bestD <= 1) scale[best] = c;
  }
  return Array.from(new Set(scale)).sort((a, b) => a - b);
}

/** All midi notes in [lo, hi] whose pitch class is in pcs. */
export function notesIn(pcs, lo, hi) {
  const out = [];
  for (let m = lo; m <= hi; m++) if (pcs.includes(pc(m))) out.push(m);
  return out;
}

/** Nearest midi note to `target` among pitch classes pcs (ties → lower). */
export function nearest(pcs, target) {
  for (let d = 0; d < 12; d++) {
    if (pcs.includes(pc(target - d))) return target - d;
    if (pcs.includes(pc(target + d))) return target + d;
  }
  return target;
}

/** Move `m` by `steps` scale steps within the given scale (absolute pcs). */
export function stepInScale(pcs, m, steps) {
  let x = nearest(pcs, m);
  const dir = Math.sign(steps);
  for (let i = 0; i < Math.abs(steps); i++) {
    do { x += dir; } while (!pcs.includes(pc(x)));
  }
  return x;
}

/** Fold a note into [lo, hi] by octaves. */
export function fold(m, lo, hi) {
  while (m < lo) m += 12;
  while (m > hi) m -= 12;
  return m < lo ? m + 12 : m;
}

/**
 * Close-position voicing of a chord (absolute pcs, root first) near `center`,
 * choosing the inversion with the smallest movement from `prev`.
 * Optionally drop the root (rootless jazz voicing) when there are ≥4 tones.
 */
export function voice(chord, key, center, prev, { rootless = false, size = 4 } = {}) {
  let tones = chord.tones.map((t) => (t + chord.root + key));
  if (rootless && tones.length >= 4) tones = tones.slice(1);
  // reduce extensions to within an octave, keep `size` most important tones
  tones = tones.map((t) => pc(t));
  if (tones.length > size) tones = [tones[0], ...tones.slice(tones.length - size + 1)];
  let best = null, bestCost = Infinity;
  for (let inv = 0; inv < tones.length; inv++) {
    const rot = tones.slice(inv).concat(tones.slice(0, inv));
    for (const base of [center - 12, center - 6, center]) {
      const v = [];
      let cur = base - 1;
      for (const t of rot) {
        let m = cur + 1;
        while (pc(m) !== t) m++;
        v.push(m);
        cur = m;
      }
      const mid = (v[0] + v[v.length - 1]) / 2;
      let cost = Math.abs(mid - center) * 0.6;
      if (prev && prev.length) {
        for (const n of v) cost += Math.min(...prev.map((p) => Math.abs(p - n))) * 0.5;
      }
      if (cost < bestCost) { bestCost = cost; best = v; }
    }
  }
  return best;
}
