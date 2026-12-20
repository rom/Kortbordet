// Seeded procedural composer. Pure: no Web Audio, runs in Node for tests.
//
// composeSong(spec) → song plan (plain JSON) describing key, mode, tempo,
// instrumentation, form (A A2 B A3 [C]) and per-bar chords + melody.
// barEvents(song, index) → note/drum events for bar `index` (loops forever
// for looping songs; index counts bars since the track started).
//
// Event: { p: part, i: instrument, t: beat offset in bar, d: beats, m: midi, v: 0..1 }
// parts: lead lead2 comp bass pad drums fx

import {
  hash, rng, MODES, MINOR_MODES, NOTE_NAMES, parseChord, chordPcs, chordScale,
  nearest, stepInScale, fold, voice, pc,
} from './theory.js';

export const SCENES = ['club', 'garden', 'cafe', 'gameroom', 'livingroom', 'beach', 'woods', 'jungle', 'lounge'];
export const KINDS = ['menu', 'level', 'boss', 'mega', 'victory', 'demo'];
export const PARTS = ['lead', 'lead2', 'comp', 'bass', 'pad', 'drums', 'fx'];

/** Comfortable melodic range per instrument [lo, hi] (midi). */
export const RANGES = {
  flute: [67, 93], sax: [56, 80], clarinet: [55, 84], vibes: [60, 89], marimba: [57, 88],
  kalimba: [60, 86], steelpan: [60, 86], nylon: [52, 79], harp: [55, 88], fiddle: [62, 89],
  nyckel: [57, 84], synthlead: [60, 86], pulse: [62, 91], pulse25: [62, 91], pulse12: [62, 91],
  epiano: [60, 84], piano: [60, 86], organ: [60, 84], accordion: [60, 84], brass: [55, 79],
  choir: [55, 77], bell: [72, 96], strings: [55, 84], cello: [43, 67],
};
const COMP_CENTER = {
  epiano: 62, piano: 62, nylon: 57, accordion: 62, vibes: 67, marimba: 64, steelpan: 66,
  pulse12: 68, pulse25: 68, organ: 62, harp: 62, strings: 58, kalimba: 67,
};

// ---------------------------------------------------------------- progressions
// Bars separated by spaces, two chords in one bar with '/'. 4-bar templates
// are repeated to 8 bars.
const BANKS = {
  jazz: {
    maj: {
      A: ['Imaj7 vi7 ii7 V7 Imaj7 vi7 ii7 V7', 'Imaj7 VI7 ii7 V7 iii7 VI7 ii7 V7',
        'ii7 V7 Imaj7 VI7 ii7 V7 Imaj7 Imaj7', 'Imaj7 I7 IVmaj7 iv7 iii7 VI7 ii7 V7',
        'Imaj7/vi7 ii7/V7 iii7/VI7 ii7/V7 Imaj7/I7 IVmaj7/iv7 iii7/VI7 ii7/V7'],
      B: ['IVmaj7 iv7 iii7 VI7 ii7 V7 Imaj7 V7', 'III7 III7 VI7 VI7 II7 II7 ii7 V7',
        'iv7 bVII7 Imaj7 vi7 ii7 V7 iii7/VI7 ii7/V7'],
    },
    min: {
      A: ['i7 i7 iv7 iv7 i7 bVI7 iiø/V7 i7', 'i7 iv7 bVII7 bIIImaj7 bVImaj7 iiø V7 i7',
        'i6 iiø/V7 i6 iiø/V7 iv7 bVII7 bIIImaj7 V7'],
      B: ['iv7 bVII7 bIIImaj7 bVImaj7 iiø V7 i7 V7', 'bVImaj7 bVImaj7 iiø V7 i7 iv7 iiø V7'],
    },
  },
  bossa: {
    maj: {
      A: ['Imaj7 Imaj7 II7 II7 ii7 bII7 Imaj7 Imaj7', 'Imaj7 vi7 ii9 V7 iii7 VI7 ii9 V7',
        'Imaj9 IVmaj7 iii7 VI7 ii9 V9 Imaj7 bII7'],
      B: ['IVmaj7 IVmaj7 iv7 bVII7 iii7 VI7 ii7 V7', 'bIIImaj7 bVImaj7 ii7 V7 IVmaj7 iv6 ii9 V7'],
    },
    min: {
      A: ['i7 i7 iv9 iv9 iiø V7 i7 i7', 'i9 iv9 bVII9 bIIImaj7 bVImaj7 iiø V7b9 i7'],
      B: ['bVImaj7 bVImaj7 iv7 V7 i7 bIIImaj7 iiø V7', 'iv9 iv9 bVII9 bIIImaj7 bVImaj7 bII7 iiø V7b9'],
    },
  },
  waltz: {
    maj: {
      A: ['I IV I V I IV V I', 'I vi IV V I vi ii V', 'I iii IV I ii V I I', 'I I IV IV vi ii V V'],
      B: ['IV IV I I ii ii V V', 'vi iii IV I ii V I V', 'IV V iii vi ii V I V'],
    },
    mix: {
      A: ['I bVII IV I I bVII V I', 'I bVII I IV I bVII IV I'],
      B: ['IV IV I I bVII bVII V V', 'IV bVII I vi ii V I V'],
    },
  },
  folk: {
    min: {
      A: ['i i bVII bVII bVI bVII i i', 'i iv i V i iv V i', 'i bIII bVII i iv i V i',
        'i bVII bVI V i bVII V i', 'i IV i IV bVII IV i i'],
      B: ['bIII bVII i i bVI bVII V V', 'iv iv i i bVI bVII i V', 'bVI bIII bVII i iv i V V'],
    },
  },
  calypso: {
    maj: {
      A: ['I IV V7 I I IV V7 I', 'I I V7 V7 V7 V7 I I', 'I vi ii V7 I vi ii V7',
        'I/IV I/V7 I/IV V7 I/IV I/V7 ii/V7 I'],
      B: ['IV IV I I V7 V7 I V7', 'ii V7 I vi ii V7 I I', 'IV V7 iii vi ii V7 I V7'],
    },
    mix: {
      A: ['I bVII IV I I bVII V7 I'],
      B: ['IV IV I I bVII bVII V7 V7'],
    },
  },
  chip: {
    maj: {
      A: ['I vi IV V I vi IV V', 'I iii IV V I iii IV V', 'vi IV I V vi IV I V', 'I V vi IV I V IV V'],
      B: ['IV V iii vi IV V I I', 'ii V I vi ii V IV V', 'IV IV I I ii ii V V'],
    },
    min: {
      A: ['i bVI bIII bVII i bVI bIII bVII', 'i bVII bVI bVII i bVII bVI V', 'i iv bVII bIII bVI iv V V'],
      B: ['bVI bVII i i bVI bVII V V', 'iv v bVI bVII iv v V V'],
    },
  },
  lofi: {
    maj: {
      A: ['IVmaj7 iii7 ii7 Imaj7', 'ii9 V9 Imaj9 vi9', 'Imaj7 iii7 IVmaj7 iv6', 'vi9 ii9 V9 Imaj9',
        'Imaj9 Imaj9 IVmaj7 IVmaj7 iii7 vi9 ii9 V9'],
      B: ['IVmaj7 IVmaj7 iii7 vi7 ii9 ii9 V9 V9', 'ii9 iii7 IVmaj7 V9 iii7 vi9 ii9 V7sus4'],
    },
    min: {
      A: ['i9 iv9 bIIImaj7 bVImaj7', 'i7 bVImaj7 iv7 V7b9', 'i9 i9 iv9 iv9 bVImaj7 bVImaj7 iiø V7b9'],
      B: ['bVImaj7 bVImaj7 iv9 iv9 bIIImaj7 bVII9 iiø V7b9', 'iv9 bVII9 bIIImaj7 bVImaj7 iv9 iv9 V7sus4 V7'],
    },
  },
  exotica: {
    min: {
      A: ['i i iv iv bVI V7 i V7', 'imaj7 i7 iv7 V7b9 imaj7 i7 bVI7 V7', 'i bII i bII iv bII V7 i'],
      B: ['iv iv i i bVI bII V7 V7', 'bVI bVI iv iv i bII V7 V7'],
    },
    phr: {
      A: ['I bII I bII iv bII I I', 'I I bII bII bVII bII I I', 'I bII bvii bII I bII iv I'],
      B: ['iv iv I I bVI bII I I', 'bVI bVII I I iv bII I bII'],
    },
    mix: {
      A: ['I bVII I bVII IV bVII I I', 'I I bVII IV I bVII IV I'],
      B: ['IV IV I I bVII bVII IV V7'],
    },
  },
  lounge: {
    maj: {
      A: ['Imaj9 Imaj9 iii7 vi9 ii9 ii9 V9 V9', 'IVmaj7 iii7 ii9 Imaj9', 'Imaj9 vi9 ii9 V7sus4'],
      B: ['IVmaj7 IVmaj7 iii7 vi9 ii9 V9 Imaj9 V7sus4', 'bVImaj7 bVII9 Imaj9 vi9 ii9 V9 iii7 V7sus4'],
    },
    min: {
      A: ['i9 i9 IV9 IV9 i9 i9 bVImaj7 V7sus4', 'i9 iv9 bVIImaj7 bIIImaj7 bVImaj7 iv9 iiø V7b9',
        'i7 i7 bVImaj7 bVImaj7 iv9 iv9 V7sus4 V7'],
      B: ['bVImaj7 bVImaj7 bIIImaj7 bIIImaj7 iv9 bVII9 V7sus4 V7', 'iv9 bVII9 bIIImaj7 bVImaj7 iiø V7b9 i9 V7sus4'],
    },
  },
  boss: {
    min: {
      A: ['i i bVI bVI bVII bVII i V', 'i bII i bII i bII bVII V', 'i iv bVI V i iv bII V', 'i i i bVI i i bVII V7'],
      B: ['bVI bVII i i bVI bVII V V', 'iv iv i i bII bII V V', 'bVI bIII bVII iv bVI bII V V'],
    },
  },
  epic: {
    min: {
      A: ['i bVI bIII bVII i bVI bVII V', 'i i bVI bVI iv iv V V', 'i bVII bVI bVII i bVII bVI V'],
      B: ['bVI bVII i i bVI bVII bIII V', 'iv bVI bVII i iv bVI bII V', 'bVI bVI bVII bVII I I V V'],
    },
  },
};

// --------------------------------------------------------------- melody cells
const CELLS = {
  q4: [[0, 1], [1, 1], [2, 1], [3, 1]], h2: [[0, 2], [2, 2]], dot: [[0, 1.5], [1.5, 0.5], [2, 2]],
  dot2: [[0, 1.5], [1.5, 0.5], [2, 1], [3, 1]], sync: [[0, 0.5], [0.5, 1], [1.5, 1], [2.5, 1.5]],
  run: [[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 1], [3, 1]],
  pick: [[0, 2], [2.5, 0.5], [3, 0.5], [3.5, 0.5]], charl: [[0, 1.5], [1.5, 2.5]],
  bossa: [[0, 0.5], [0.5, 1], [1.5, 0.5], [2, 0.5], [2.5, 1.5]],
  late: [[0.5, 0.5], [1, 1], [2, 0.5], [2.5, 1.5]],
  swingrun: [[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 1], [2.5, 0.5], [3, 1]],
  six: [[0, 0.25], [0.25, 0.25], [0.5, 0.5], [1, 1], [2, 0.75], [2.75, 1.25]],
  chip: [[0, 0.25], [0.25, 0.25], [0.5, 0.25], [0.75, 0.25], [1, 0.5], [1.5, 0.5], [2, 1], [3, 0.5], [3.5, 0.5]],
  chip2: [[0, 0.5], [0.5, 0.5], [1, 0.25], [1.25, 0.25], [1.5, 0.5], [2, 0.5], [2.5, 0.5], [3, 1]],
  calyp: [[0, 0.75], [0.75, 0.75], [1.5, 0.5], [2, 1], [3, 0.5], [3.5, 0.5]],
  lazy: [[0.5, 1.5], [2, 0.5], [2.5, 1.5]],
  drive: [[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 1.5], [3.5, 0.5]],
  heroic: [[0, 1.5], [1.5, 0.5], [2, 0.75], [2.75, 0.25], [3, 1]],
  // 3/4
  w3: [[0, 1], [1, 1], [2, 1]], wdot: [[0, 1.5], [1.5, 0.5], [2, 1]], wlong: [[0, 2], [2, 1]],
  wrun: [[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 1]], wpolska: [[0, 0.75], [0.75, 0.25], [1, 1], [2, 1]],
  wsync: [[0, 1], [1, 0.5], [1.5, 1.5]],
};
const CAD4 = [[[0, 4]], [[0, 2], [2, 2]], [[0, 3]], [[0, 0.5], [0.5, 3.5]], [[0, 1], [1, 3]]];
const CAD3 = [[[0, 3]], [[0, 2], [2, 1]], [[0, 1], [1, 2]]];

// --------------------------------------------------------------------- styles
const STYLES = {
  club: {
    name: 'Smoky jazz swing', meter: 4, bpm: [100, 150], swing: [0.7, 1], swing16: false,
    modes: [['ionian', 3], ['dorian', 2]], bank: 'jazz',
    lead: ['sax', 'vibes', 'sax', 'piano', 'flute'], lead2: ['vibes', 'sax', 'flute'],
    comp: ['piano', 'epiano'], bass: ['upright'], pad: [null, null, 'organ'],
    bassPat: ['walking', 'walking', 'two'], compPat: ['charleston'], kit: 'brush',
    cells: ['charl', 'swingrun', 'dot', 'sync', 'late', 'run', 'lazy'], density: 0.8,
  },
  garden: {
    name: 'Pastoral folk waltz', meter: 3, bpm: [96, 138], swing: [0, 0], swing16: false,
    modes: [['ionian', 4], ['mixolydian', 1], ['lydian', 1]], bank: 'waltz',
    lead: ['flute', 'clarinet', 'flute', 'harp'], lead2: ['harp', 'bell', 'flute'],
    comp: ['nylon', 'harp', 'accordion'], bass: ['upright'], pad: [null, 'strings'],
    bassPat: ['waltz'], compPat: ['waltzpah', 'waltzarp'], kit: 'waltz',
    cells: ['w3', 'wdot', 'wlong', 'wrun', 'wsync'], density: 0.85,
  },
  cafe: {
    name: 'Bossa nova', meter: 4, bpm: [118, 142], swing: [0, 0], swing16: false,
    modes: [['ionian', 3], ['dorian', 1], ['aeolian', 1]], bank: 'bossa',
    lead: ['flute', 'sax', 'vibes', 'nylon'], lead2: ['vibes', 'flute', 'epiano'],
    comp: ['nylon'], bass: ['upright'], pad: [null, 'strings'],
    bassPat: ['bossa'], compPat: ['bossa'], kit: 'bossa',
    cells: ['bossa', 'sync', 'late', 'dot', 'lazy', 'charl'], density: 0.75,
  },
  gameroom: {
    name: 'Chiptune', meter: 4, bpm: [128, 168], swing: [0, 0], swing16: false,
    modes: [['ionian', 3], ['aeolian', 2], ['dorian', 1]], bank: 'chip',
    lead: ['pulse', 'pulse25', 'pulse12'], lead2: ['pulse25', 'pulse12', 'pulse'],
    comp: ['pulse12', 'pulse25'], bass: ['tribass'], pad: [null],
    bassPat: ['chip'], compPat: ['chiparp'], kit: 'chip',
    cells: ['chip', 'chip2', 'run', 'q4', 'dot2', 'sync'], density: 1,
  },
  livingroom: {
    name: 'Lo-fi chill', meter: 4, bpm: [72, 90], swing: [0.4, 0.75], swing16: true,
    modes: [['ionian', 2], ['dorian', 2], ['aeolian', 1]], bank: 'lofi',
    lead: ['epiano', 'kalimba', 'vibes', 'nylon'], lead2: ['kalimba', 'bell', 'vibes'],
    comp: ['epiano'], bass: ['synthbass', 'upright'], pad: [null, 'pad'],
    bassPat: ['lofi'], compPat: ['lofihold'], kit: 'lofi', extras: ['crackle'],
    cells: ['lazy', 'late', 'six', 'dot', 'h2', 'sync'], density: 0.6,
  },
  beach: {
    name: 'Calypso', meter: 4, bpm: [104, 124], swing: [0, 0.3], swing16: false,
    modes: [['ionian', 4], ['mixolydian', 1]], bank: 'calypso',
    lead: ['steelpan', 'steelpan', 'marimba'], lead2: ['marimba', 'flute', 'steelpan'],
    comp: ['steelpan', 'marimba', 'nylon'], bass: ['synthbass', 'upright'], pad: [null],
    bassPat: ['calypso'], compPat: ['panstrum', 'calypsostrum'], kit: 'calypso', extras: ['waves'],
    cells: ['calyp', 'sync', 'run', 'q4', 'bossa', 'dot2'], density: 0.9,
  },
  woods: {
    name: 'Nordic folk', meter: [3, 4], bpm: [84, 120], swing: [0, 0], swing16: false,
    modes: [['aeolian', 2], ['dorian', 3]], bank: 'folk',
    lead: ['fiddle', 'nyckel', 'fiddle', 'flute'], lead2: ['nyckel', 'flute', 'harp'],
    comp: ['harp', 'nylon'], bass: ['cello'], pad: ['drone'],
    bassPat: ['folk'], compPat: ['folkarp'], kit: 'folk', extras: ['wind'],
    cells: ['wpolska', 'w3', 'wdot', 'wrun', 'q4', 'dot2', 'run', 'dot'], density: 0.9,
  },
  jungle: {
    name: 'Exotica', meter: 4, bpm: [100, 128], swing: [0, 0.4], swing16: false,
    modes: [['phrygdom', 2], ['harmonic', 2], ['mixolydian', 1], ['dorian', 1]], bank: 'exotica',
    lead: ['marimba', 'flute', 'kalimba', 'vibes'], lead2: ['flute', 'marimba', 'vibes'],
    comp: ['vibes', 'marimba'], bass: ['upright', 'synthbass'], pad: [null, 'strings'],
    bassPat: ['ostinato'], compPat: ['arp8'], kit: 'jungle', extras: ['birds'],
    cells: ['sync', 'calyp', 'run', 'dot', 'late', 'six'], density: 0.85,
  },
  lounge: {
    name: 'Downtempo nu-jazz', meter: 4, bpm: [84, 104], swing: [0.2, 0.5], swing16: true,
    modes: [['dorian', 3], ['aeolian', 1], ['ionian', 2]], bank: 'lounge',
    lead: ['synthlead', 'sax', 'vibes', 'flute'], lead2: ['epiano', 'vibes', 'synthlead'],
    comp: ['epiano'], bass: ['synthbass'], pad: ['pad', 'strings'],
    bassPat: ['nujazz'], compPat: ['stabs'], kit: 'lounge',
    cells: ['lazy', 'six', 'late', 'sync', 'dot', 'h2'], density: 0.65,
  },
  boss: {
    name: 'Boss battle', meter: 4, bpm: [138, 158], swing: [0, 0], swing16: false,
    modes: [['harmonic', 2], ['phrygian', 1], ['aeolian', 1]], bank: 'boss',
    lead: ['brass', 'synthlead', 'brass'], lead2: ['strings'],
    comp: ['strings'], bass: ['brassbass'], pad: ['organ', 'choir'],
    bassPat: ['drive'], compPat: ['ostinato8'], kit: 'boss',
    cells: ['drive', 'heroic', 'dot2', 'run', 'q4'], density: 1,
  },
  mega: {
    name: 'Final boss', meter: 4, bpm: [122, 134], swing: [0, 0], swing16: false,
    modes: [['harmonic', 2], ['aeolian', 1]], bank: 'epic',
    lead: ['brass'], lead2: ['choir'], comp: ['strings'], bass: ['brassbass'], pad: ['choir'],
    bassPat: ['epic'], compPat: ['ostinato16'], kit: 'epic',
    cells: ['heroic', 'dot', 'h2', 'drive', 'dot2'], density: 1,
  },
};
export const STYLE_NAMES = Object.fromEntries(Object.entries(STYLES).map(([k, v]) => [k, v.name]));

// ---------------------------------------------------------------- drum kits
// Steps: 4 per beat. x accent, o normal, g ghost. Strings may span 2 bars.
const CLAVE32 = 'x.....x.....x.......x.....x.....';
const KITS = {
  brush: {
    crash: 'ride',
    A: [{ ride: 'x...x.o.x...x.o.', hatPedal: '....x.......x...', brush: 'o...o...o...o...', kick: 'g.......g.......' },
      { ride: 'x...x.oox...x.o.', hatPedal: '....x.......x...', brush: 'o.g.o.g.o.g.o.g.', kick: 'g.....g.........' }],
    B: [{ ride: 'x...x.o.x...x.o.', hatPedal: '....x.......x...', brush: 'o...x...o...x...', brushTap: '......g.......g.' }],
    fill: { brushTap: '........o.o.o.xx', kick: 'g...............' },
    light: { ride: 'o...o...o...o...', hatPedal: '....x.......x...' },
  },
  bossa: {
    crash: null,
    A: [{ kick: 'x.....o.x.....o.', rim: CLAVE32, shaker: 'xgogxgogxgogxgog' }],
    B: [{ kick: 'x.....o.x.....o.', rim: CLAVE32, hat: 'o.x.o.x.o.x.o.x.', shaker: 'xgogxgogxgogxgog' }],
    fill: { rim: '........x..x.x.x', snare: '..........g.o.ox' },
    light: { shaker: 'xgogxgogxgogxgog', rim: CLAVE32 },
  },
  lofi: {
    crash: null,
    A: [{ kick: 'x.....x...x.....', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.oo' },
      { kick: 'x.......x.x.....', snare: '....x.......x..g', hat: 'o.o.o.o.o.o.o.o.' }],
    B: [{ kick: 'x.....x...x...x.', snare: '....x.......x...', hat: 'x.oox.o.x.oox.o.', shaker: '..o...o...o...o.' }],
    fill: { kick: 'x.....x.........', snare: '....x.....g.x.xg' },
    light: { kick: 'x.........x.....', hat: 'o...o...o...o...' },
  },
  calypso: {
    crash: 'crash',
    A: [{ kick: 'x...x...x...x...', conga: '..o.x.o...o.x.o.', claves: 'x..x..x...x.x...', shaker: 'xgogxgogxgogxgog' },
      { kick: 'x..x..x.x..x..x.', conga: '..o.x.o...o.x.oo', congaHi: '...o.......o....', shaker: 'xgogxgogxgogxgog' }],
    B: [{ kick: 'x...x...x...x...', snare: '....x.......x...', cowbell: 'x.o.x.o.x.o.x.o.', conga: '..o.x.o...o.x.oo', tamb: '..x...x...x...x.' }],
    fill: { conga: '........oxoxoxxx', congaHi: '.........x.x.x..', kick: 'x...............' },
    light: { conga: '..o.x.o...o.x.o.', shaker: 'xgogxgogxgogxgog' },
  },
  chip: {
    crash: 'chipCrash',
    A: [{ chipKick: 'x.......x.x.....', chipSnare: '....x.......x...', chipHat: 'x.o.x.o.x.o.x.o.' },
      { chipKick: 'x...x...x...x...', chipSnare: '....x.......x..o', chipHat: 'xoxoxoxoxoxoxoxo' }],
    B: [{ chipKick: 'x.x...x.x.x...x.', chipSnare: '....x.......x...', chipHat: 'xoxoxoxoxoxoxoxo' }],
    fill: { chipSnare: '........xoxoxxxx', chipKick: 'x...x...........' },
    light: { chipHat: 'x...x...x...x...', chipKick: 'x.......x.......' },
  },
  waltz: {
    crash: 'triangle',
    A: [{ frame: 'x...........', shaker: 'x.o.x.o.x.o.', tamb: '....o...o...' },
      { frame: 'x...........', brush: '....o...o...', shaker: 'o.g.o.g.o.g.' }],
    B: [{ frame: 'x.......o...', tamb: '....x...x...', shaker: 'x.o.x.o.x.o.' }],
    fill: { frame: 'x.....o.o.oo' },
    light: { shaker: 'o.g.o.g.o.g.' },
  },
  folk3: {
    crash: null,
    A: [{ frame: 'x.......o...', stomp: 'x...........', tamb: '....g...g...' }],
    B: [{ frame: 'x...o...o...', stomp: 'x.......x...', tamb: '....o...o...' }],
    fill: { frame: 'x.....o.o.oo' },
    light: { frame: 'x...........' },
  },
  folk4: {
    crash: null,
    A: [{ stomp: 'x.......x.......', frame: '....x.......x...', tamb: '..g...g...g...g.' }],
    B: [{ stomp: 'x...x...x...x...', frame: '....x.......x..o', tamb: '..o...o...o...o.' }],
    fill: { frame: '........o.o.oxox' },
    light: { frame: 'x...............' },
  },
  jungle: {
    crash: null,
    A: [{ kick: 'x.....x...x.....', conga: 'x.o.o.x.x.o.oxo.', bongo: '..x...x...x.x.x.', shaker: 'xgogxgogxgogxgog', woodblock: 'x...x..x..x.x...' }],
    B: [{ kick: 'x.....x...x.....', tomLo: 'x.......x..x....', conga: 'x.o.o.x.x.o.oxo.', bongo: '..x.x.x...x.xxx.', shaker: 'xgogxgogxgogxgog', guiro: '....x.......x...' }],
    fill: { tomLo: '........x.x.x.xx', tomHi: '.........x.x.x..', conga: 'x...............' },
    light: { conga: 'x.o.o.x.x.o.oxo.', shaker: 'xgogxgogxgogxgog' },
  },
  lounge: {
    crash: null,
    A: [{ kick: 'x.......x.x.....', rim: '....x.......x...', hat: 'g.o.g.o.g.o.g.og', shaker: '..o...o...o...o.' }],
    B: [{ kick: 'x.....x...x.....', snap: '....x.......x...', hat: 'g.o.g.o.g.o.g.og', hatOpen: '..............o.', shaker: 'xgogxgogxgogxgog' }],
    fill: { kick: 'x.......x.......', rim: '....x.....o.o.xo' },
    light: { hat: 'g.o.g.o.g.o.g.o.', kick: 'x...............' },
  },
  boss: {
    crash: 'crash', gain: 0.72,
    A: [{ kick: 'x..x..x.x..x..x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', taiko: 'x.......x.......', timp: 'x...............' }],
    B: [{ kick: 'x.x.x.x.x.x.x.x.', snare: '....x.......x...', taiko: 'x..x..x.x..x..x.', hat: 'xoxoxoxoxoxoxoxo', timp: 'x.......x.......' }],
    fill: { tomHi: '....x.x.........', tomLo: '........x.x.xxxx', snare: '....oooo........', kick: 'x...............' },
    light: { taiko: 'x.......x.......', timp: 'x...............' },
  },
  epic: {
    crash: 'crash', gain: 0.72,
    A: [{ taiko: 'x..x..x.x..x..x.', kick: 'x.......x.......', snare: '....x.......x...', timp: 'x.......x.......' }],
    B: [{ taiko: 'x..x..x.x..x..x.', kick: 'x...x...x...x...', snare: '....x.......x.x.', timp: 'x.....x.x.......', hat: 'x.x.x.x.x.x.x.x.' }],
    fill: { snare: 'goooooooxxxxxxxx', timp: 'x...............', tomLo: '........x.x.x.x.' },
    light: { timp: 'x...............', taiko: 'x.......x.......' },
  },
};
export const KIT_NAMES = Object.keys(KITS);
export function kitPatterns() { return KITS; } // for tests

const PITCHED_DRUMS = new Set(['timp']);
const LEVEL_VEL = { x: 1, o: 0.7, g: 0.35 };

// ----------------------------------------------------------------- utilities
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

function seedOf(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return seed >>> 0;
  if (seed == null) return 0;
  return hash(String(seed));
}

function parseProg(str) {
  let bars = str.trim().split(/\s+/).map((b) => b.split('/').map(parseChord));
  while (bars.length < 8) bars = bars.concat(bars);
  return bars.slice(0, 8);
}

/** Chord segments of a bar: [{t, d, chord}] */
function segments(chords, meter) {
  const d = meter / chords.length;
  return chords.map((c, k) => ({ t: k * d, d, chord: c }));
}

function familyFor(modeName, bank) {
  if (modeName === 'phrygdom' && bank.phr) return 'phr';
  if (modeName === 'mixolydian' && bank.mix) return 'mix';
  if (MINOR_MODES.has(modeName) || modeName === 'phrygdom') return bank.min ? 'min' : 'maj';
  return bank.maj ? 'maj' : 'min';
}

function chordAt(segs, t) {
  let s = segs[0];
  for (const x of segs) if (t + 1e-6 >= x.t) s = x;
  return s;
}

function makeContour(r, n) {
  const out = [];
  let last = 0;
  for (let k = 0; k < n; k++) {
    let d;
    if (Math.abs(last) >= 3) d = -Math.sign(last) * r.pick([1, 1, 2]);
    else d = r.weighted([[1, 3], [-1, 3], [2, 2], [-2, 2], [3, 1], [-3, 1], [0, 1], [4, 0.4], [-4, 0.5]]);
    out.push(d);
    last = d;
  }
  return out;
}

function makeMotif(r, st, meter) {
  const names = st.cells.filter((c) => (meter === 3 ? c.startsWith('w') : !c.startsWith('w')));
  const pool = names.length ? names : (meter === 3 ? ['w3', 'wdot', 'wlong', 'wrun'] : ['q4', 'dot', 'sync', 'run']);
  const cell = CELLS[r.pick(pool)];
  let cell2 = CELLS[r.pick(pool)];
  return { cell, cell2, contour: makeContour(r, 12), pool };
}

/**
 * Melody for an 8-bar section built from a motif:
 * roles m (motif) v (answer) s (sequence) c (half cadence) m v x (new) e (end).
 */
function genSection(motif, bars, ctx, r, opts = {}) {
  const { key, mode, meter, density = 0.8, ornaments = false } = ctx;
  const roles = ['m', 'v', 's', 'c', 'm', 'v', 'x', 'e'];
  const anchor = Math.round(ctx.lo + (ctx.hi - ctx.lo) * 0.42) + (opts.lift || 0);
  // keep melodies in a singable span around the anchor
  const lo = Math.max(ctx.lo, anchor - 9), hi = Math.min(ctx.hi, anchor + 10);
  const out = [];
  let cur = anchor;
  let motifStart = null;
  const cads = meter === 3 ? CAD3 : CAD4;
  for (let b = 0; b < 8; b++) {
    const segs = bars[b];
    const role = roles[b];
    let cell, contour, start = null;
    if (role === 'm') {
      cell = motif.cell; contour = motif.contour;
      const c0 = chordPcs(segs[0].chord, key);
      start = motifStart = nearest(c0, anchor);
    } else if (role === 'v') {
      cell = motif.cell2; contour = motif.contour.map((d, k) => (k % 2 ? d : -d));
    } else if (role === 's') {
      cell = motif.cell; contour = motif.contour;
      const sc = chordScale(key, mode, segs[0].chord);
      start = stepInScale(sc, motifStart ?? anchor, opts.seqDown ? -1 : 2);
    } else if (role === 'x') {
      cell = CELLS[r.pick(motif.pool)]; contour = makeContour(r, 12);
    } else {
      cell = r.pick(cads); contour = [r.pick([-1, 1, -2]), -1, 1];
    }
    const notes = [];
    let k = 0;
    for (const [t, d] of cell) {
      const seg = chordAt(segs, t);
      const sc = chordScale(key, mode, seg.chord);
      const ct = chordPcs(seg.chord, key);
      let m;
      if (k === 0 && start != null) m = start;
      else {
        let delta = contour[(k - (start != null ? 1 : 0) + contour.length) % contour.length] || 0;
        if (k === 0) delta = contour[0];
        const pull = cur - anchor;
        if (pull > 5 && delta > 0) delta = -delta;
        if (pull < -5 && delta < 0) delta = -delta;
        m = stepInScale(sc, cur, delta);
      }
      const strong = meter === 3 ? t === 0 : (t === 0 || t === 2);
      if ((strong && d >= 0.5) || d >= 1.5) m = nearest(ct, m);
      const last = k === cell.length - 1;
      if (role === 'e' && last) {
        const target = opts.endOnFifth ? pc(key + 7) : pc(key + segs[segs.length - 1].chord.root);
        m = nearest([target], m);
      } else if (role === 'c' && last) {
        m = nearest(ct.slice(1, 3), m);
      }
      if (m > hi) m = stepInScale(sc, cur, -1);
      if (m < lo) m = stepInScale(sc, cur, 1);
      m = fold(m, lo, hi);
      // occasional rests in answers / new material
      const drop = k > 0 && (role === 'v' || role === 'x') && r.chance((1 - density) * 0.45);
      if (!drop) {
        const v = clamp((strong ? 0.86 : 0.72) + r.float(-0.06, 0.06) + (role === 'e' ? -0.05 : 0), 0.3, 1);
        if (ornaments && d >= 1 && k > 0 && r.chance(0.22)) {
          const g = stepInScale(sc, m, 1);
          if (g <= hi) notes.push({ t: Math.max(0, t - 0.125), d: 0.125, m: g, v: v * 0.6 });
        }
        notes.push({ t, d, m, v });
      }
      cur = m;
      k++;
    }
    out.push(notes);
  }
  return out;
}

// ------------------------------------------------------------------- compose

/** Main entry: plan a song for { kind, scene, level, seed }. */
export function composeSong(spec = {}) {
  const kind = KINDS.includes(spec.kind) ? spec.kind : 'level';
  const level = clamp(Math.round(Number(spec.level) || 1), 1, 40);
  const seed = seedOf(spec.seed);
  const scene = SCENES.includes(spec.scene) ? spec.scene : SCENES[(level - 1) % SCENES.length];
  if (kind === 'menu' || kind === 'demo') return composeMenu(kind);
  if (kind === 'victory') return composeVictory(scene);
  const styleName = kind === 'boss' ? 'boss' : kind === 'mega' ? 'mega' : scene;
  return composeStyled(styleName, { kind, scene, level, seed });
}

function composeStyled(styleName, { kind, scene, level, seed }) {
  const st = STYLES[styleName];
  const base = hash('kortbordet', seed, styleName, scene);
  const r = rng(hash(base, kind, level));
  // Key from level mod 12 and tempo slot from level mod 5: by the Chinese
  // remainder theorem every one of the 40 levels gets a distinct pair.
  const key = (base % 12 + level * 7) % 12;
  const slot = (Math.floor(base / 12) % 5 + level * 3) % 5;
  const bpm = Math.round(st.bpm[0] + ((st.bpm[1] - st.bpm[0]) * slot) / 4);
  const meter = Array.isArray(st.meter) ? r.pick(st.meter) : st.meter;
  const mode = r.weighted(st.modes);
  const bank = BANKS[st.bank];
  const fam = familyFor(mode, bank);
  const iA = r.int(0, bank[fam].A.length - 1);
  const iB = r.int(0, bank[fam].B.length - 1);
  const progA = bank[fam].A[iA];
  const progB = bank[fam].B[iB];
  const lead = r.pick(st.lead);
  let lead2 = r.pick(st.lead2.filter((x) => x !== lead));
  if (kind === 'boss') lead2 = STYLES[scene] ? STYLES[scene].lead[0] : lead2 || 'strings';
  if (!lead2) lead2 = st.lead2[0];
  const inst = {
    lead, lead2,
    comp: r.pick(st.comp), bass: r.pick(st.bass), pad: r.pick(st.pad),
  };
  const intensity = kind === 'level' ? 0.4 + (0.6 * (level - 1)) / 39 : 1;
  const swing = r.float(st.swing[0], st.swing[1]);
  const plan = {
    kind, scene, style: styleName, level, seed,
    key, keyName: NOTE_NAMES[key], mode, bpm, meter, swing, swing16: !!st.swing16,
    loop: true, intensity, inst,
    patterns: {
      bass: r.pick(st.bassPat), comp: meter === 3 && st.compPat.includes('waltzarp') ? r.pick(['waltzpah', 'waltzarp']) : r.pick(st.compPat),
      kit: st.kit === 'folk' ? (meter === 3 ? 'folk3' : 'folk4') : st.kit,
      kitA: 0, kitB: 0,
    },
    progA, progB, extras: st.extras || [],
    form: ['A', 'A2', 'B', 'A3'].concat(r.chance(kind === 'level' ? 0.35 : 0.8) ? ['C'] : []),
    swapOnRepeat: r.chance(0.5),
    seedHash: hash(base, 'bars', kind, level),
  };
  const kit = KITS[plan.patterns.kit];
  plan.patterns.kitA = r.int(0, kit.A.length - 1);
  plan.patterns.kitB = r.int(0, kit.B.length - 1);
  if (meter === 3 && plan.patterns.comp === 'folkarp') plan.patterns.comp = 'waltzarp';
  if (meter === 3 && ['walking', 'two', 'bossa'].includes(plan.patterns.bass)) plan.patterns.bass = 'waltz';

  const [lo, hi] = RANGES[lead] || [60, 84];
  const ctx = {
    key, mode, meter, lo, hi, density: st.density * (0.75 + 0.25 * intensity),
    ornaments: ['fiddle', 'nyckel', 'flute', 'clarinet'].includes(lead),
  };
  const toSegs = (prog) => parseProg(prog).map((cs) => segments(cs, meter));
  const segA = toSegs(progA), segB = toSegs(progB);
  const motifA = makeMotif(r, st, meter);
  const motifB = makeMotif(r, st, meter);
  const melA = genSection(motifA, segA, ctx, rng(hash(base, level, 'A1')), {});
  const melA2 = genSection(motifA, segA, ctx, rng(hash(base, level, 'A2')), { endOnFifth: true });
  const melB = genSection(motifB, segB, ctx, rng(hash(base, level, 'B')), { lift: 4, seqDown: r.chance(0.4) });
  const melA3 = genSection(motifA, segA, ctx, rng(hash(base, level, 'A1')), {});
  plan.title = `${st.name} · ${NOTE_NAMES[key]} ${mode} · ${bpm} bpm`;
  return assemble(plan, { A: [segA, melA], A2: [segA, melA2], B: [segB, melB], A3: [segA, melA3], C: [segA.slice(0, 4), null] });
}

function layersFor(sec, plan) {
  const base = { lead: true, lead2: false, comp: true, bass: true, pad: false, drums: 'main' };
  switch (sec) {
    case 'A': return { ...base, pad: plan.style === 'woods' || plan.style === 'mega' };
    case 'A2': return { ...base, pad: !!plan.inst.pad };
    case 'B': return { ...base, pad: true, drums: 'B' };
    case 'A3': return { ...base, pad: true, lead2: 'harmony' };
    case 'C': return { ...base, lead: false, pad: true, drums: 'light', lead2: plan.style === 'mega' ? 'line' : false };
    default: return base;
  }
}

function assemble(plan, sections) {
  const bars = [];
  let prevComp = null, prevPad = null;
  const compCenter = COMP_CENTER[plan.inst.comp] || 62;
  for (const sec of plan.form) {
    const [segs, mel] = sections[sec];
    segs.forEach((s, j) => {
      const chords = s.map((x) => {
        const comp = voice(x.chord, plan.key, compCenter, prevComp, { rootless: plan.style === 'club' || plan.style === 'lounge', size: 4 });
        const pad = voice(x.chord, plan.key, 60, prevPad, { size: 4 });
        prevComp = comp; prevPad = pad;
        return { t: x.t, d: x.d, sym: x.chord.sym, root: x.chord.root, tones: x.chord.tones, comp, pad };
      });
      bars.push({
        sec, j, chords,
        melody: mel ? mel[j] : [],
        layers: layersFor(sec, plan),
        fill: j === segs.length - 1,
        crash: j === 0 && sec !== 'A',
      });
    });
  }
  plan.bars = bars;
  return plan;
}

// ---------------------------------------------------------------- menu theme
// "Kortbordet" main theme in F: hand-written hook (semitones above tonic).
const MENU_HOOK = [
  [[0, 0.5, 7], [0.5, 0.5, 9], [1, 1.5, 12], [2.5, 0.5, 11], [3, 1, 9]],
  [[0, 1.5, 13], [1.5, 0.5, 11], [2, 2, 9]],
  [[0, 0.5, 5], [0.5, 0.5, 7], [1, 1, 9], [2, 0.5, 12], [2.5, 1.5, 9]],
  [[0, 1, 11], [1, 1, 14], [2, 2, 16]],
  [[0, 0.5, 7], [0.5, 0.5, 9], [1, 1.5, 11], [2.5, 0.5, 14], [3, 1, 16]],
  [[0, 1.5, 16], [1.5, 0.5, 14], [2, 2, 13]],
  [[0, 0.5, 12], [0.5, 0.5, 9], [1, 1, 5], [2, 1, 7], [3, 1, 9]],
  [[0, 2, 11], [2, 0.5, 9], [2.5, 1.5, 7]],
];
const MENU_HOOK_END2 = [[0, 1.5, 14], [1.5, 0.5, 16], [2, 2, 17]];

function composeMenu(kind) {
  const demo = kind === 'demo';
  const key = 5, tonic = 65;
  const plan = {
    kind, scene: null, style: kind, level: 0, seed: 0,
    key, keyName: NOTE_NAMES[key], mode: 'ionian', bpm: demo ? 84 : 104, meter: 4,
    swing: demo ? 0.5 : 0.45, swing16: demo, loop: true, intensity: demo ? 0.4 : 0.7,
    inst: demo
      ? { lead: 'kalimba', lead2: 'vibes', comp: 'epiano', bass: 'upright', pad: 'pad' }
      : { lead: 'vibes', lead2: 'flute', comp: 'epiano', bass: 'upright', pad: 'strings' },
    patterns: { bass: demo ? 'lofi' : 'two', comp: demo ? 'lofihold' : 'charleston', kit: demo ? 'lofi' : 'brush', kitA: 0, kitB: 0 },
    progA: 'Imaj7 VI7 ii7 V7 iii7 VI7 ii7 V7',
    progB: 'IVmaj7 iv7 iii7 VI7 ii7 V7 Imaj7 V7',
    extras: demo ? ['crackle'] : [],
    form: ['A', 'A2', 'B', 'A3'],
    swapOnRepeat: true,
    seedHash: hash('kortbordet-menu', kind),
  };
  const segA = parseProg(plan.progA).map((c) => segments(c, 4));
  const segB = parseProg(plan.progB).map((c) => segments(c, 4));
  const toNotes = (bar) => bar.map(([t, d, s]) => ({ t, d, m: tonic + s, v: t % 1 === 0 ? 0.85 : 0.72 }));
  const melA = MENU_HOOK.map(toNotes);
  const melA2 = melA.slice(0, 7).concat([toNotes(MENU_HOOK_END2)]);
  const r = rng(hash('kortbordet-menu-B'));
  const ctx = { key, mode: 'ionian', meter: 4, lo: 62, hi: 86, density: 0.8 };
  const motif = { cell: CELLS.charl, cell2: CELLS.swingrun, contour: [2, 1, -1, -2, 1, 2, -3, 1, 1, -1, 2, -1], pool: ['dot', 'sync', 'charl', 'late'] };
  const melB = genSection(motif, segB, ctx, r, { lift: 3 });
  plan.title = demo ? 'Kortbordet theme (demo, relaxed)' : 'Kortbordet main theme';
  return assemble(plan, { A: [segA, melA], A2: [segA, melA2], B: [segB, melB], A3: [segA, melA] });
}

function composeVictory(scene) {
  const key = 3, tonic = 63; // Eb
  const plan = {
    kind: 'victory', scene, style: 'victory', level: 0, seed: 0,
    key, keyName: NOTE_NAMES[key], mode: 'ionian', bpm: 108, meter: 4, swing: 0, swing16: false,
    loop: false, intensity: 1,
    inst: { lead: 'brass', lead2: 'brass', comp: 'strings', bass: 'brassbass', pad: 'strings' },
    patterns: { bass: 'epic', comp: 'hold', kit: 'epic', kitA: 0, kitB: 0 },
    progA: 'I IV/V7 I', progB: '', extras: [], form: ['V'], swapOnRepeat: false,
    seedHash: hash('kortbordet-victory'), title: 'Victory fanfare',
  };
  const mel = [
    [[0, 1 / 3, -5], [1 / 3, 1 / 3, 0], [2 / 3, 1 / 3, 4], [1, 1.5, 7], [2.5, 0.5, 4], [3, 1, 7]],
    [[0, 0.5, 9], [0.5, 0.5, 7], [1, 0.5, 5], [1.5, 0.5, 9], [2, 2 / 3, 11], [2 + 2 / 3, 2 / 3, 14], [3 + 1 / 3, 2 / 3, 17]],
    [[0, 3.5, 12]],
  ].map((bar) => bar.map(([t, d, s]) => ({ t, d, m: tonic + s, v: 0.9 })));
  const segs = ['I', 'IV/V7', 'I'].map((b) => segments(b.split('/').map(parseChord), 4));
  const drums = [
    [{ i: 'snare', t: 0, v: 0.3 }, { i: 'timp', t: 0, v: 0.8 }, { i: 'timp', t: 2, v: 0.6 }, { i: 'snare', t: 3, v: 0.4 }, { i: 'snare', t: 3.25, v: 0.5 }, { i: 'snare', t: 3.5, v: 0.6 }, { i: 'snare', t: 3.75, v: 0.8 }],
    [{ i: 'crash', t: 0, v: 0.6 }, { i: 'timp', t: 0, v: 0.8 }, { i: 'timp', t: 2, v: 0.8 }, { i: 'timp', t: 3, v: 0.6 }, { i: 'timp', t: 3.5, v: 0.8 }],
    [{ i: 'crash', t: 0, v: 1 }, { i: 'taiko', t: 0, v: 1 }, { i: 'timp', t: 0, v: 1 }],
  ];
  plan.bars = segs.map((s, j) => ({
    sec: 'V', j,
    chords: s.map((x) => ({ t: x.t, d: x.d, sym: x.chord.sym, root: x.chord.root, tones: x.chord.tones, comp: voice(x.chord, key, 60, null), pad: voice(x.chord, key, 55, null) })),
    melody: mel[j],
    layers: { lead: true, lead2: 'harmony', comp: true, bass: true, pad: false, drums: 'custom' },
    drums: drums[j], fill: false, crash: false,
  }));
  return plan;
}

// ---------------------------------------------------------------- bar events

/** Beats per bar of a song. */
export const barBeats = (song) => song.meter;

/** Seconds per bar. */
export const barSeconds = (song) => (song.meter * 60) / song.bpm;

function swingTime(t, song) {
  const s = song.swing || 0;
  if (!s) return t;
  const b = Math.floor(t + 1e-9);
  const f = t - b;
  if (song.swing16) {
    const half = Math.floor(f * 2 + 1e-9) / 2;
    const g = (f - half) * 4; // 0..2 within the half beat (in 16ths)
    const dl = s / 12 * 4; // delay of the 2nd 16th, in 16th units
    let ng = g <= 1 ? g * (1 + dl) : 1 + dl + (g - 1) * (1 - dl);
    return b + half + ng / 4;
  }
  const dl = s / 6;
  const nf = f <= 0.5 ? f * ((0.5 + dl) / 0.5) : 0.5 + dl + (f - 0.5) * ((0.5 - dl) / 0.5);
  return b + nf;
}

function bassNote(pcRoot, lo = 31, hi = 43) { return fold(36 + pcRoot, lo, hi); }

function bassEvents(song, bar, next, r) {
  const pat = song.patterns.bass;
  const key = song.key;
  const ev = [];
  const N = (t, d, m, v = 0.8) => ev.push({ p: 'bass', i: song.inst.bass, t, d, m, v });
  const nextRoot = pc(key + next.chords[0].root);
  for (const seg of bar.chords) {
    const root = pc(key + seg.root);
    const ch = { root: seg.root, tones: seg.tones };
    const R = bassNote(root);
    const third = nearest([pc(root + seg.tones[1])], R + 4);
    const fifth = nearest([pc(root + (seg.tones[2] ?? 7))], R + 7);
    const isLast = seg === bar.chords[bar.chords.length - 1];
    const end = seg.t + seg.d;
    switch (pat) {
      case 'walking': {
        const sc = chordScale(key, song.mode, ch);
        let cur = R;
        for (let b = seg.t; b < end - 1e-6; b += 1) {
          let m;
          if (b === seg.t) m = R;
          else if (b === end - 1 && isLast) {
            const nr = bassNote(nextRoot);
            m = r.chance(0.6) ? nr + (cur > nr ? 1 : -1) : stepInScale(sc, nr, cur > nr ? 1 : -1);
          } else m = r.pick([third, fifth, stepInScale(sc, cur, r.pick([1, -1, 2]))]);
          m = fold(m, 28, 50);
          N(b, 0.95, m, b === seg.t ? 0.85 : 0.72);
          cur = m;
        }
        break;
      }
      case 'two':
        N(seg.t, Math.min(2, seg.d) * 0.95, R, 0.85);
        if (seg.d >= 4) N(seg.t + 2, 1.9, r.chance(0.7) ? fifth - 12 >= 28 ? fifth - 12 : fifth : third, 0.75);
        break;
      case 'bossa':
        N(seg.t, 1.4, R, 0.85);
        N(seg.t + 1.5, 0.45, fifth - 12 >= 28 ? fifth - 12 : fifth, 0.7);
        if (seg.d >= 4) { N(seg.t + 2, 1.4, fifth - 12 >= 28 ? fifth - 12 : fifth, 0.8); N(seg.t + 3.5, 0.45, R, 0.7); }
        break;
      case 'waltz':
        N(seg.t, 0.95, bar.j % 2 ? fifth - 12 >= 28 ? fifth - 12 : R : R, 0.85);
        if (r.chance(0.3 * song.intensity)) N(seg.t + 2, 0.9, third, 0.6);
        break;
      case 'calypso':
        N(seg.t, 0.9, R, 0.85); N(seg.t + 1.5, 0.45, fifth, 0.7);
        if (seg.d >= 4) { N(seg.t + 2, 0.9, R, 0.8); N(seg.t + 3, 0.45, third, 0.65); N(seg.t + 3.5, 0.45, fifth, 0.7); }
        break;
      case 'chip':
        for (let b = seg.t; b < end - 1e-6; b += 0.5) N(b, 0.45, (b * 2) % 2 ? R + 12 : R, (b % 1) ? 0.6 : 0.85);
        break;
      case 'lofi':
        if (seg.d >= 4) {
          N(seg.t, 2.4, R, 0.85); N(seg.t + 2.5, 0.7, r.chance(0.5) ? R + 12 : fifth, 0.65);
          if (isLast) N(seg.t + 3.5, 0.45, bassNote(nextRoot) + (r.chance(0.5) ? 1 : -1), 0.6);
        } else N(seg.t, seg.d * 0.9, R, 0.85);
        break;
      case 'folk':
        if (song.meter === 3) { N(seg.t, Math.min(seg.d, 3) * 0.97, R, 0.8); }
        else { N(seg.t, Math.min(seg.d, 2) * 0.95, R, 0.8); if (seg.d >= 4) N(seg.t + 2, 1.9, fifth - 12 >= 28 ? fifth - 12 : fifth, 0.7); }
        break;
      case 'ostinato': {
        const b7 = nearest([pc(root + 10)], R + 10);
        const seq = [[0, 0.45, R], [0.75, 0.25, R], [1, 0.45, fifth], [1.5, 0.45, b7], [2, 0.45, R], [2.75, 0.25, R], [3, 0.45, fifth], [3.5, 0.45, R + 12]];
        for (const [t, d, m] of seq) if (t < seg.d) N(seg.t + t, d, fold(m, 28, 52), t % 1 ? 0.65 : 0.82);
        break;
      }
      case 'nujazz': {
        const seq = [[0, 0.7, R], [0.75, 0.2, R + 12], [1.5, 0.45, fifth], [2.5, 0.45, R], [3, 0.45, R + 10], [3.5, 0.2, R + 12]];
        for (const [t, d, m] of seq) if (t < seg.d) N(seg.t + t, d, fold(m, 28, 52), t % 1 ? 0.65 : 0.85);
        break;
      }
      case 'drive':
        for (let b = seg.t; b < end - 1e-6; b += 0.5) N(b, 0.42, (Math.round(b * 2) % 8 === 7) ? R + 12 : R, (b % 2 === 0) ? 0.95 : 0.7);
        break;
      case 'epic':
      default:
        N(seg.t, seg.d * 0.97, R, 0.9);
        break;
    }
  }
  return ev;
}

function compEvents(song, bar, r) {
  const pat = song.patterns.comp;
  const inst = song.inst.comp;
  const ev = [];
  const chord = (t, d, vo, v, strum = 0) => vo.forEach((m, k) => ev.push({ p: 'comp', i: inst, t: t + k * strum, d, m, v: v * (0.9 + 0.1 * r.next()) }));
  for (const seg of bar.chords) {
    const vo = seg.comp;
    const end = seg.t + seg.d;
    const within = (t) => t >= seg.t - 1e-6 && t < end - 1e-6;
    switch (pat) {
      case 'charleston': {
        const opts = [[[0, 0.6], [1.5, 0.4]], [[0.5, 0.4], [2, 0.6]], [[0, 0.4], [1.5, 0.4], [3, 0.6]], [[1, 0.5], [2.5, 0.5]]];
        const hits = seg.d >= 4 ? r.pick(opts) : [[0, 0.6], [1.5, 0.4]].filter(([t]) => t < seg.d);
        for (const [t, d] of hits) chord(seg.t + t, d, vo, t % 1 ? 0.5 : 0.6, 0.01);
        break;
      }
      case 'bossa': {
        const even = [0, 1.5, 2.5, 3.5], odd = [0.5, 1.5, 3];
        for (const t of (bar.j % 2 ? odd : even)) if (within(t)) chord(t, 0.45, vo, 0.5, 0.025);
        break;
      }
      case 'waltzpah':
        for (const t of [1, 2]) if (within(t)) chord(t, 0.55, vo.slice(-3), 0.45, 0.012);
        break;
      case 'waltzarp': case 'folkarp': case 'arp8': {
        const tones = vo.concat([vo[1] + 12]);
        const order = pat === 'arp8' ? [0, 2, 1, 3, 2, 4, 3, 1] : [0, 1, 2, 3, 2, 1, 0, 2];
        const step = pat === 'folkarp' && song.meter === 4 ? 1 : 0.5;
        let k = 0;
        for (let t = seg.t; t < end - 1e-6; t += step) {
          const m = tones[order[k++ % order.length] % tones.length];
          ev.push({ p: 'comp', i: inst, t, d: step * 1.8, m, v: (t % 1 ? 0.4 : 0.55) });
        }
        break;
      }
      case 'lofihold':
        chord(seg.t, seg.d * 0.97, vo, 0.5, 0.04);
        if (seg.d >= 4 && r.chance(0.35)) chord(seg.t + 2.5, 1.3, vo.slice(1), 0.35, 0.03);
        break;
      case 'panstrum': {
        const top = vo.slice(-2);
        for (let t = seg.t + 0.5; t < end; t += 1) {
          chord(t, 0.3, top, 0.4, 0); if (r.chance(0.5)) chord(t + 0.25, 0.2, top, 0.28, 0);
        }
        break;
      }
      case 'calypsostrum':
        for (let t = seg.t; t < end - 1e-6; t += 0.5) if (t % 1) chord(t, 0.35, vo, 0.42, 0.015);
        break;
      case 'chiparp': {
        const tones = vo.concat([vo[0] + 12]);
        let k = 0;
        for (let t = seg.t; t < end - 1e-6; t += 0.25) ev.push({ p: 'comp', i: inst, t, d: 0.22, m: tones[k++ % tones.length], v: 0.38 });
        break;
      }
      case 'stabs': {
        const hits = [[0, 1.2, 0.55], [1.75, 0.25, 0.35], [2.5, 1, 0.45]];
        for (const [t, d, v] of hits) if (t < seg.d) chord(seg.t + t, d, vo, v, 0.012);
        break;
      }
      case 'ostinato8': {
        const R = fold(48 + pc(song.key + seg.root), 45, 57);
        const seq = [R, R + 12, R + 7, R + 12];
        let k = 0;
        for (let t = seg.t; t < end - 1e-6; t += 0.5) ev.push({ p: 'comp', i: inst, t, d: 0.35, m: seq[k++ % 4], v: (t % 1 ? 0.45 : 0.6) });
        break;
      }
      case 'ostinato16': {
        const R = fold(48 + pc(song.key + seg.root), 45, 57);
        const third = nearest([pc(song.key + seg.root + seg.tones[1])], R + 3);
        const seq = [R, R, R + 7, R, third, R, R + 7, R + 12];
        let k = 0;
        for (let t = seg.t; t < end - 1e-6; t += 0.25) ev.push({ p: 'comp', i: inst, t, d: 0.2, m: seq[k++ % 8], v: (t % 1 ? 0.38 : 0.55) });
        break;
      }
      case 'hold':
      default:
        chord(seg.t, seg.d * 0.98, vo, 0.45, 0);
    }
  }
  return ev;
}

function drumEvents(song, bar, index, r) {
  if (bar.layers.drums === 'custom') return (bar.drums || []).map((e) => ({ p: 'drums', i: e.i, t: e.t, d: 0.5, v: e.v, m: e.i === 'timp' ? fold(36 + song.key, 36, 47) : undefined }));
  const kit = KITS[song.patterns.kit];
  const steps = song.meter * 4;
  let pat;
  if (bar.layers.drums === 'light') pat = kit.light;
  else if (bar.layers.drums === 'B') pat = kit.B[song.patterns.kitB % kit.B.length];
  else pat = kit.A[song.patterns.kitA % kit.A.length];
  const ev = [];
  const fillFrom = bar.fill && bar.layers.drums !== 'light' ? steps / 2 : steps;
  const add = (voice, s, ch, bi) => {
    const v0 = LEVEL_VEL[ch];
    if (!v0) return;
    if (ch === 'g' && r.chance((1 - song.intensity) * 0.5)) return;
    const v = (song.patterns.kit === 'chip' ? v0 : clamp(v0 + r.float(-0.08, 0.06), 0.1, 1)) * (kit.gain || 1);
    const e = { p: 'drums', i: voice, t: s / 4, d: 0.25, v };
    if (PITCHED_DRUMS.has(voice)) e.m = fold(36 + pc(song.key + chordAt(bar.chords, s / 4).root), 36, 47);
    ev.push(e);
  };
  for (const [voice, str] of Object.entries(pat)) {
    const L = str.length;
    for (let s = 0; s < Math.min(steps, fillFrom); s++) add(voice, s, str[(index * steps + s) % L]);
  }
  if (fillFrom < steps) {
    for (const [voice, str] of Object.entries(kit.fill)) {
      for (let s = 0; s < steps; s++) {
        const fs = s - (16 - steps); // fills are written for 16 steps; align their end
        if (s >= fillFrom && fs >= 0 && fs < str.length) add(voice, s, str[fs]);
      }
    }
    // keep the main groove's kick/stomp under fills
    for (const [voice, str] of Object.entries(pat)) {
      if (!/kick|stomp|taiko/i.test(voice) || kit.fill[voice]) continue;
      for (let s = fillFrom; s < steps; s++) add(voice, s, str[(index * steps + s) % str.length]);
    }
  }
  if (bar.crash && kit.crash) ev.push({ p: 'drums', i: kit.crash, t: 0, d: 1, v: 0.75 });
  return ev;
}

/** All events for bar number `index` (0-based, counted from track start). */
export function barEvents(song, index) {
  const n = song.bars.length;
  if (!song.loop && index >= n) return [];
  const bi = ((index % n) + n) % n;
  const pass = Math.floor(index / n);
  const bar = song.bars[bi];
  const next = song.bars[(bi + 1) % n];
  const r = rng(hash(song.seedHash, bi, pass % 4));
  const L = bar.layers;
  const ev = [];
  const swap = song.swapOnRepeat && pass % 2 === 1 && bar.sec !== 'B';
  const leadInst = swap ? song.inst.lead2 : song.inst.lead;
  const otherInst = swap ? song.inst.lead : song.inst.lead2;
  const [lo, hi] = RANGES[leadInst] || [48, 96];
  if (L.lead) {
    for (const n0 of bar.melody) ev.push({ p: 'lead', i: leadInst, t: n0.t, d: n0.d, m: fold(n0.m, lo - 5, hi + 5), v: n0.v });
  }
  if (L.lead2 === 'harmony' || (swap && L.lead)) {
    const [l2lo, l2hi] = RANGES[otherInst] || [48, 96];
    for (const n0 of bar.melody) {
      if (n0.d < 0.5) continue;
      const seg = chordAt(bar.chords, n0.t);
      const sc = chordScale(song.key, song.mode, seg);
      let m = stepInScale(sc, n0.m, -2);
      if (otherInst === 'flute' || otherInst === 'bell') m = n0.m + 12;
      ev.push({ p: 'lead2', i: otherInst, t: n0.t, d: n0.d, m: fold(m, l2lo, l2hi), v: n0.v * 0.7 });
    }
  } else if (L.lead2 === 'line') {
    for (const seg of bar.chords) ev.push({ p: 'lead2', i: song.inst.lead2, t: seg.t, d: seg.d * 0.98, m: seg.pad[seg.pad.length - 1], v: 0.6 });
  }
  if (L.bass) ev.push(...bassEvents(song, bar, next, r));
  if (L.comp) ev.push(...compEvents(song, bar, r));
  if (L.pad && song.inst.pad) {
    if (song.inst.pad === 'drone') {
      const t0 = fold(48 + song.key, 45, 56);
      ev.push({ p: 'pad', i: 'drone', t: 0, d: song.meter, m: t0, v: 0.5 }, { p: 'pad', i: 'drone', t: 0, d: song.meter, m: t0 + 7, v: 0.4 });
    } else {
      for (const seg of bar.chords) for (const m of seg.pad) ev.push({ p: 'pad', i: song.inst.pad, t: seg.t, d: seg.d, m, v: 0.4 });
    }
  }
  if (L.drums) ev.push(...drumEvents(song, bar, index, r));
  for (const x of song.extras || []) {
    if (x === 'crackle') ev.push({ p: 'fx', i: 'crackle', t: 0, d: song.meter, v: 0.5 });
    if (x === 'birds' && r.chance(0.3)) ev.push({ p: 'fx', i: 'bird', t: r.int(0, song.meter * 2 - 1) / 2, d: 0.5, m: r.int(84, 96), v: 0.35 });
    if (x === 'waves' && bi % 4 === 0) ev.push({ p: 'fx', i: 'wave', t: 0, d: song.meter * 4, v: 0.35 });
    if (x === 'wind' && bi % 8 === 0) ev.push({ p: 'fx', i: 'wind', t: 0, d: song.meter * 8, v: 0.3 });
  }
  for (const e of ev) {
    e.t = swingTime(e.t, song);
    if (e.t >= song.meter) e.t = song.meter - 0.01;
  }
  ev.sort((a, b) => a.t - b.t);
  return ev;
}

/** Short identity string of the musical parameters (used by tests). */
export function fingerprint(song) {
  return [song.style, song.key, song.mode, song.bpm, song.meter, song.progA, song.progB, song.inst.lead, song.inst.comp].join('|');
}

/** Number of bars before the song repeats (or ends). */
export const songBars = (song) => song.bars.length;
