/* Endless: music theory and pattern library. Pure data and pure functions; no DOM, no audio.
   Sources are summarised on the page under "Why it always sounds good". */
(function () {
  'use strict';
  const mod = (a, n) => ((a % n) + n) % n;
  const T = {};
  T.mod = mod;

  // Scales: semitones above the tonic. safe 5 = any random notes sound fine (no semitones, no tritones).
  // avoid = scale degrees a semitone above a tonic-triad tone: kept off strong beats when composing.
  T.SCALES = [
    { id: 'major', name: 'Major', semis: [0, 2, 4, 5, 7, 9, 11], safe: 3, avoid: [3], mood: 'bright and homely: carols and pop', grp: 'Everyday' },
    { id: 'majPent', name: 'Major pentatonic', semis: [0, 2, 4, 7, 9], safe: 5, avoid: [], mood: 'sunny, folk, wide open' },
    { id: 'minPent', name: 'Minor pentatonic', semis: [0, 3, 5, 7, 10], safe: 5, avoid: [], mood: 'cool, bluesy, riff-ready' },
    { id: 'egyptian', name: 'Egyptian (suspended)', semis: [0, 2, 5, 7, 10], safe: 5, avoid: [], mood: 'no third: ancient and open' },
    { id: 'yo', name: 'Yo (Japan)', semis: [0, 2, 5, 7, 9], safe: 5, avoid: [], mood: 'airy festival folk, hopeful' },
    { id: 'blues', name: 'Blues', semis: [0, 3, 5, 6, 7, 10], safe: 4, avoid: [3], mood: 'gritty swagger' },
    { id: 'wholeTone', name: 'Whole tone', semis: [0, 2, 4, 6, 8, 10], safe: 4, avoid: [], mood: 'dreamy, underwater, no home' },
    { id: 'dorian', name: 'Dorian', semis: [0, 2, 3, 5, 7, 9, 10], safe: 4, avoid: [], mood: 'minor but hopeful: house, funk, lo-fi' },
    { id: 'lydian', name: 'Lydian', semis: [0, 2, 4, 6, 7, 9, 11], safe: 4, avoid: [], mood: 'floating, cinematic wonder' },
    { id: 'mixo', name: 'Mixolydian', semis: [0, 2, 4, 5, 7, 9, 10], safe: 3, avoid: [3], mood: 'bright rock and Celtic swagger' },
    { id: 'aeolian', name: 'Natural minor', semis: [0, 2, 3, 5, 7, 8, 10], safe: 3, avoid: [5], mood: 'sad, epic, anthemic' },
    { id: 'hirajoshi', name: 'Hirajōshi', semis: [0, 2, 3, 7, 8], safe: 3, avoid: [4], mood: 'koto, misty melancholy' },
    { id: 'pelog', name: 'Pelog (approx.)', semis: [0, 1, 3, 7, 8], safe: 3, avoid: [1, 4], mood: 'gamelan shimmer, dark ritual' },
    { id: 'phrygian', name: 'Phrygian', semis: [0, 1, 3, 5, 7, 8, 10], safe: 2, avoid: [1, 5], mood: 'dark, Spanish tension' },
    { id: 'harmMinor', name: 'Harmonic minor', semis: [0, 2, 3, 5, 7, 8, 11], safe: 2, avoid: [5], mood: 'dramatic, classical, exotic' },
    { id: 'locrian', name: 'Locrian', semis: [0, 1, 3, 5, 6, 8, 10], safe: 1, avoid: [1, 4], mood: 'unstable and heavy, never at rest', grp: 'Modes and minors' },
    { id: 'melMinor', name: 'Melodic minor', semis: [0, 2, 3, 5, 7, 9, 11], safe: 3, avoid: [], mood: 'a minor start with a bright finish', grp: 'Modes and minors' },
    { id: 'harmMajor', name: 'Harmonic major', semis: [0, 2, 4, 5, 7, 8, 11], safe: 2, avoid: [3, 5], mood: 'major with a wistful twist', grp: 'Modes and minors' },
    { id: 'majBlues', name: 'Major blues', semis: [0, 2, 3, 4, 7, 9], safe: 3, avoid: [3], mood: 'a cheerful, rolling blues', grp: 'Blues and jazz' },
    { id: 'lydDom', name: 'Lydian dominant', semis: [0, 2, 4, 6, 7, 9, 10], safe: 3, avoid: [], mood: 'bright, quirky and bluesy', grp: 'Blues and jazz' },
    { id: 'bebop', name: 'Bebop', semis: [0, 2, 4, 5, 7, 9, 10, 11], safe: 2, avoid: [3], mood: 'a swinging, running jazz line', grp: 'Blues and jazz' },
    { id: 'altered', name: 'Altered', semis: [0, 1, 3, 4, 6, 8, 10], safe: 1, avoid: [1, 5], mood: 'jazz tension at its highest', grp: 'Blues and jazz' },
    { id: 'dimWH', name: 'Diminished (whole-half)', semis: [0, 2, 3, 5, 6, 8, 9, 11], safe: 1, avoid: [4], mood: 'suspense that never settles', grp: 'Blues and jazz' },
    { id: 'dimHW', name: 'Diminished (half-whole)', semis: [0, 1, 3, 4, 6, 7, 9, 10], safe: 1, avoid: [1, 6], mood: 'a funky kind of tension', grp: 'Blues and jazz' },
    { id: 'augmented', name: 'Augmented', semis: [0, 3, 4, 7, 8, 11], safe: 2, avoid: [4], mood: 'eerie and floating', grp: 'Blues and jazz' },
    { id: 'chromatic', name: 'Chromatic (all notes)', semis: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], safe: 1, avoid: [1, 5, 8], mood: 'slithering, with no home', grp: 'Blues and jazz' },
    { id: 'phrygDom', name: 'Phrygian dominant (Spanish)', semis: [0, 1, 4, 5, 7, 8, 10], safe: 2, avoid: [1, 3, 5], mood: 'flamenco and klezmer fire', grp: 'World' },
    { id: 'dblHarm', name: 'Double harmonic (Arabic)', semis: [0, 1, 4, 5, 7, 8, 11], safe: 1, avoid: [1, 3, 5], mood: 'ornate and far from home', grp: 'World' },
    { id: 'hungMinor', name: 'Hungarian minor', semis: [0, 2, 3, 6, 7, 8, 11], safe: 1, avoid: [5], mood: 'dark and theatrical', grp: 'World' },
    { id: 'miyako', name: 'Miyako-bushi (Japan)', semis: [0, 1, 5, 7, 8], safe: 2, avoid: [1, 4], mood: 'shadowy, like a koto', grp: 'World' }
  ];
  T.SC = Object.fromEntries(T.SCALES.map(s => [s.id, s]));
  // scales with both a minor and a major third above the home note: their chords take the major one
  for (const id of ['majBlues', 'bebop', 'altered', 'dimHW', 'augmented', 'chromatic']) T.SC[id].semis.major = true;
  T.group = s => s.grp || (s.safe >= 5 ? 'Safe: no wrong notes' : s.safe === 4 ? 'Colour' : 'Spicy');

  // Progressions: chord roots in semitones above the tonic. Each scale snaps a root to its nearest scale tone,
  // so every progression works in every scale.
  T.PROGS = [
    { id: 'drone', name: 'Drone (one chord)', roots: [0] },
    { id: 'sway', name: 'i–iv sway', roots: [0, 5] },
    { id: 'mixo', name: 'I–♭VII', roots: [0, 10] },
    { id: 'lyd', name: 'I–II float', roots: [0, 2] },
    { id: 'phryg', name: 'i–♭II', roots: [0, 1] },
    { id: 'epic', name: 'i–VI–III–VII epic', roots: [0, 8, 3, 10] },
    { id: 'axis', name: 'I–V–vi–IV pop', roots: [0, 7, 9, 5] },
    { id: 'andal', name: 'i–VII–VI–V Andalusian', roots: [0, 10, 8, 7] },
    { id: 'royal', name: 'IV–V–iii–vi royal road', roots: [5, 7, 4, 9] },
    { id: 'canon', name: 'Canon (8 bars)', roots: [0, 7, 9, 4, 5, 0, 5, 7] }
  ];
  T.PG = Object.fromEntries(T.PROGS.map(p => [p.id, p]));
  T.DEF_PROG = { major: 'axis', majPent: 'axis', minPent: 'epic', egyptian: 'sway', yo: 'axis', blues: 'sway', wholeTone: 'drone', dorian: 'sway', lydian: 'lyd',
    mixo: 'mixo', aeolian: 'epic', hirajoshi: 'drone', pelog: 'phryg', phrygian: 'phryg', harmMinor: 'andal',
    locrian: 'drone', melMinor: 'sway', harmMajor: 'axis', majBlues: 'sway', lydDom: 'mixo', bebop: 'mixo', altered: 'drone', dimWH: 'drone', dimHW: 'drone', augmented: 'drone', chromatic: 'drone', phrygDom: 'phryg', dblHarm: 'phryg', hungMinor: 'drone', miyako: 'drone' };

  T.NS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  T.NF = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
  T.KEYS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  const FLAT = new Set([1, 3, 5, 8, 10]);
  T.pcName = (pc, key) => (FLAT.has(key) ? T.NF : T.NS)[mod(pc, 12)];
  T.midiName = (m, key) => T.pcName(m, key) + (Math.floor(m / 12) - 1);

  T.ROWS = 12; T.LOW = -2; // melody grid: 12 scale-degree rows, the bottom row two steps below the tonic
  T.degSemis = (d, s) => s[mod(d, s.length)] + 12 * Math.floor(d / s.length);
  T.tonicMidi = key => 53 + mod(key - 5, 12); // tonic between F3 and E4
  T.degMidi = (d, s, key) => T.tonicMidi(key) + T.degSemis(d, s);

  // Snap a chord root (semitones) to the nearest scale degree; returns a signed scale-step offset (|offset| <= n/2)
  T.chordStep = function (s, root) {
    const n = s.length; let best = 0, bd = 99, bp = 99;
    s.forEach((x, i) => [-12, 0, 12].forEach(o => { const p = x + o, d = Math.abs(p - root); if (d < bd || (d === bd && p < bp)) { bd = d; bp = p; best = i; } }));
    return best > n / 2 ? best - n : best;
  };
  // Universal pad chord: root, then scale tones by preference, skipping any that would make a semitone or tritone
  const PREF = [7, 3, 4, 5, 9, 8, 10, 2];
  const clash = (a, b) => { const d = mod(a - b, 12), ic = Math.min(d, 12 - d); return ic === 1 || ic === 6; };
  T.padChord = function (s, k) {
    const r = mod(T.degSemis(k, s), 12), rel = s.map(x => mod(x - r, 12)), ch = [0];
    for (const p of s.major ? [7, 4, ...PREF.filter(x => x !== 7 && x !== 4)] : PREF) { if (rel.includes(p) && ch.every(c => !clash(p, c))) ch.push(p); if (ch.length === 3) break; }
    return ch;
  };
  T.chordName = function (rootPc, ch, key) {
    const h = x => ch.includes(x);
    // no third, and neither a real suspension nor a seventh: it is another chord with this note in the bass
    if (ch.length === 3 && ((!h(3) && !h(4) && !h(10) && !(h(7) && (h(5) || h(2)))) || (h(3) && h(8) && !h(7)))) {
      for (const x of ch.slice(1)) {
        const has = v => ch.some(c => mod(c - x, 12) === v);
        const k = has(7) && has(4) ? '' : has(7) && has(3) ? 'm' : has(6) && has(3) ? 'dim' : has(8) && has(4) ? '+' : null;
        if (k !== null) return T.pcName(mod(rootPc + x, 12), key) + k + '/' + T.pcName(rootPc, key);
      }
      return ch.map(c => T.pcName(mod(rootPc + c, 12), key)).join('-');
    }
    let q;
    if (h(4)) q = ''; else if (h(3)) q = 'm'; else if (h(5)) q = 'sus4'; else if (h(2)) q = 'sus2'; else q = h(7) ? '5' : '';
    if (h(3) || h(4)) {
      if (h(10)) q += '7'; else if (h(11)) q += 'maj7'; else if (h(9)) q += '6';
      else if (!h(7)) { if (h(8) && h(4)) q = '+'; else if (h(5)) q += '(add4)'; else if (h(2)) q += '(add2)'; else if (h(8)) q += '♭6'; }
    } else if (q.startsWith('sus') && h(10)) q = '7' + q;
    return T.pcName(rootPc, key) + q;
  };
  // Arvo Pärt's tintinnabuli: the T-voice takes the nearest triad tone strictly above (pos>0) or below (pos<0)
  T.tVoice = function (m, pcs, pos) {
    let t = m; const dir = Math.sign(pos);
    for (let k = 0; k < Math.abs(pos); k++) { let guard = 0; do { t += dir; } while (!pcs.includes(mod(t, 12)) && ++guard < 13); }
    return t;
  };

  // Euclidean rhythm (Bjorklund, after Toussaint 2005). rot = left-rotate; canonical patterns start on an onset.
  T.euclid = function (k, n, rot) {
    rot = rot || 0;
    if (k <= 0) return Array(n).fill(0);
    if (k >= n) return Array(n).fill(1);
    let a = Array.from({ length: k }, () => [1]), b = Array.from({ length: n - k }, () => [0]);
    do {
      const m = Math.min(a.length, b.length), next = [];
      for (let i = 0; i < m; i++) next.push(a[i].concat(b[i]));
      b = a.length > m ? a.slice(m) : b.slice(m);
      a = next;
    } while (b.length > 1);
    const p = a.concat(b).flat(), r = mod(rot, n);
    return p.slice(r).concat(p.slice(0, r));
  };

  // Syncopation index (simplified Longuet-Higgins & Lee): onsets on weak positions followed by silence on stronger ones
  const W16 = [0, -4, -3, -4, -2, -4, -3, -4, -1, -4, -3, -4, -2, -4, -3, -4];
  const W12 = [0, -3, -3, -2, -3, -3, -1, -3, -3, -2, -3, -3];
  const W34 = [0, -3, -2, -3, -1, -3, -2, -3, -1, -3, -2, -3]; // waltz time: three beats of four steps
  T.sync = function (on, waltz) {
    const n = on.length, w = n === 12 ? (waltz ? W34 : W12) : W16, ix = on.flatMap((v, i) => (v ? [i] : []));
    let s = 0;
    ix.forEach((a, j) => {
      const b = j + 1 < ix.length ? ix[j + 1] : ix[0] + n; let m = -9;
      for (let t = a + 1; t < b; t++) m = Math.max(m, w[t % n]);
      if (m > w[a]) s += m - w[a];
    });
    return s;
  };

  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  T.lcm = (a, b) => a / gcd(a, b) * b;

  // Drum grooves. X accent, x normal, g ghost, 2/3/4 roll, . rest. Rows: k kick, s snare, h closed hat, o open hat, p perc.
  T.GROOVES = [
    { id: 'night', name: 'Night drive', bpm: 112, swing: 55, k: 'X.....x...X..x..', s: '....X.......X...', h: 'x.xgx.xgx.xgx.x.', o: '..............x.', p: '...g......g.....' },
    { id: 'house', name: 'House', bpm: 124, swing: 54, k: 'X...X...X...X...', s: '....X.......X...', h: '.g.g.g.g.g.g.g.g', o: '..x...x...x...x.', p: '................' },
    { id: 'techno', name: 'Techno', bpm: 130, swing: 50, k: 'X...X...X...X...', s: '................', h: 'ggxgggxgggxgggxg', o: '................', p: '.x..x..x..x...x.' },
    { id: 'boombap', name: 'Boom bap', bpm: 90, swing: 60, k: 'X.......X.x.....', s: '....X..g....X...', h: 'x.xgx.xgx.xgx.xg', o: '................', p: '................' },
    { id: 'lofi', name: 'Lo-fi', bpm: 78, swing: 62, k: 'X......x..X.....', s: '....X.......X...', h: 'x.x.x.xgx.x.x.xg', o: '................', p: '................' },
    { id: 'trap', name: 'Trap', bpm: 140, swing: 50, k: 'X......x..X.....', s: '........X.......', h: 'x.x.x.x.x.x.3.x2', o: '................', p: '................' },
    { id: 'afrobeat', name: 'Afrobeat', bpm: 108, swing: 55, k: 'X.....x...X..x..', s: '....X..g..g.X..g', h: 'x.xgx.xgx.xgx.x.', o: '..............x.', p: '..x.x...x..x..x.', snd: { p: 'clave' } },
    { id: 'dembow', name: 'Dembow', bpm: 96, swing: 50, k: 'X...X...X...X...', s: '...x..x....x..x.', h: 'g.g.g.g.g.g.g.g.', o: '................', p: '................' },
    { id: 'son32', name: 'Son clave 3-2', bpm: 100, swing: 50, k: '...X..X....X..X.', s: '..x.......x.....', h: 'xgxgxgxgxgxgxgxg', o: '................', p: 'x..x..x...x.x...', snd: { k: 'conga', p: 'clave' } },
    { id: 'bossa', name: 'Bossa nova', bpm: 130, swing: 50, k: 'X..xX..xX..xX..x', s: '................', h: 'xgxgxgxgxgxgxgxg', o: '................', p: 'x..x..x...x..x..', snd: { p: 'rim' } },
    { id: 'amen', name: 'Breakbeat', bpm: 168, swing: 52, k: 'X.x.......xx....', s: '....X..x.x..X..x', h: 'x.x.x.x.x.x.x.x.', o: '................', p: '................' },
    { id: 'dnb', name: 'Drum and bass', bpm: 174, swing: 50, k: 'X.........X.....', s: '....X.......X.g.', h: 'x.x.x.x.x.x.x.x.', o: '................', p: '................' },
    { id: 'bell128', name: '12/8 bell', bpm: 96, swing: 50, steps: 12, k: 'X.....x.....', s: '...x.....x..', h: 'xggxggxggxgg', o: '............', p: 'x.x.xx.x.x.x', snd: { p: 'cowbell' } },
    { id: 'gamelan', name: 'Gong cycle', bpm: 100, swing: 50, k: '...............X', s: '.....x...x...x..', h: 'g.g.g.g.g.g.g.g.', o: '................', p: '...x...x...x...x', snd: { k: 'gong', s: 'kempul', h: 'rim', p: 'kenong' }, fill: false },
    { id: 'clapping', name: 'Clapping Music', bpm: 92, swing: 50, steps: 12, k: '............', s: 'xxx.xx.x.xx.', h: '............', o: '............', p: 'xxx.xx.x.xx.', snd: { s: 'clap', p: 'clave' }, rot: { p: 4 }, fill: false },
    { id: 'none', name: 'No drums', bpm: 0, swing: 0, k: '', s: '', h: '', o: '', p: '', fill: false },
    // Christmas rhythms. 12-step bars are 12/8 (or one bar of 6/8) unless marked waltz (3/4).
    { id: 'xmas_sleigh', name: 'Sleigh bell pop', grp: 'Christmas', bpm: 115, swing: 50, k: 'X.......X.x.....', s: '....X.......X...', h: 'X.x.X.x.X.x.X.x.', o: '................', p: '....x.......x...', snd: { s: 'snareclap', h: 'sleigh', p: 'tambourine' } },
    { id: 'xmas_shuffle', name: 'Jingle shuffle (12/8)', grp: 'Christmas', bpm: 90, swing: 50, steps: 12, k: 'X.....X.x...', s: '...X.....X..', h: 'X.xX.xX.xX.x', o: '............', p: '...x.....x..', snd: { k: 'rockkick', s: 'acsnare', h: 'sleigh', p: 'clap' } },
    { id: 'xmas_ballad', name: 'Snowy ballad (12/8)', grp: 'Christmas', bpm: 66, swing: 50, steps: 12, k: 'g.....g.....', s: '...x.....x..', h: 'x..x.gx..x.g', o: 'x.....x.....', p: 'g..g..g..g..', snd: { s: 'brush', h: 'ride', o: 'brushstir', p: 'sleigh' }, fill: false },
    { id: 'xmas_march', name: 'Toy soldier march', grp: 'Christmas', bpm: 112, swing: 50, k: 'X.......X.......', s: 'X..gx.x.X..gx.3.', h: '..x...x...x...x.', o: 'x...x...x...x...', p: '................', snd: { k: 'rockkick', s: 'milsnare', h: 'trianglemute', o: 'sleigh' } },
    { id: 'xmas_waltz', name: 'Carol waltz (3/4)', grp: 'Christmas', bpm: 96, swing: 50, steps: 12, waltz: true, k: 'x...........', s: '....x...x...', h: 'x.g.x.g.x.g.', o: 'x...........', p: '............', snd: { s: 'brush', h: 'sleigh', o: 'triangle' }, fill: false },
    { id: 'xmas_lilt', name: 'Manger lilt (6/8)', grp: 'Christmas', bpm: 66, swing: 50, steps: 12, k: 'x...........', s: '......x.....', h: 'x.g.g.x.g.g.', o: '............', p: 'x...........', snd: { s: 'brush', h: 'sleigh', p: 'triangle' }, fill: false },
    {"id": "g_radio_pop","name": "Dance-pop","grp": "Genres","bpm": 116,"swing": 50,"k": "X...X...X...X...","s": "....X.......X...","h": "x.xgx.xgx.xgx..g","o": "..............x.","p": "....x.......x...","fill": false,"snd": {"k": "kick909","s": "clap","h": "hat","o": "open","p": "tambourine"}},
    {"id": "g_rpg_march","name": "Noble march","grp": "Genres","bpm": 92,"swing": 50,"k": "x...............","s": "....x..g....x.gg","h": "................","o": "................","p": "x...............","fill": false,"snd": {"k": "concertbass","s": "milsnare","p": "triangle"}},
    {"id": "g_pop_beat","name": "Pop beat","grp": "Genres","bpm": 100,"swing": 52,"k": "X.......X.x.....","s": "....X.......X...","h": "x.x.x.x.x.x.x.x.","o": "................","p": ".g.g.g.g.g.g.g.g","fill": false,"snd": {"k": "kick","s": "snareclap","h": "hat","p": "shaker"}},
    {"id": "g_rock_drive","name": "Rock drive","grp": "Genres","bpm": 122,"swing": 50,"k": "X.......X.x.....","s": "....X.......X...","h": "X.x.X.x.X.x.X.x.","o": "................","p": "................","fill": false,"snd": {"k": "rockkick","s": "acsnare","h": "achat","o": "acopen"}},
    {"id": "g_jazz_swing","name": "Swing ride (12/8)","grp": "Genres","bpm": 105,"swing": 50,"steps": 12,"k": "............","s": ".....g.....g","h": "X..X.xX..X.x","o": "...X.....X..","p": ".........x..","fill": false,"snd": {"k": "rockkick","s": "acsnare","h": "ride","o": "pedalhat","p": "crossstick"}},
    {"id": "g_blues_shuffle","name": "Blues shuffle (12/8)","grp": "Genres","bpm": 80,"swing": 50,"steps": 12,"k": "X.....X.....","s": "...X.....X..","h": "X.xX.xX.xX.x","o": "............","p": "............","fill": false,"snd": {"k": "rockkick","s": "acsnare","h": "ride"}},
    {"id": "g_gospel_128","name": "Church 12/8","grp": "Genres","bpm": 62,"swing": 50,"steps": 12,"k": "X....gX.....","s": "...X.....X..","h": "xggxggxggxgg","o": "...X.....X..","p": "..gX....gX..","fill": false,"snd": {"k": "rockkick","s": "acsnare","h": "achat","o": "groupclap","p": "tambourine"}},
    {"id": "g_rnb_slowjam","name": "Slow jam","grp": "Genres","bpm": 74,"swing": 60,"steps": 16,"k": "X......x..x.....","s": "....X.......X...","h": "x.xgx.x.x.xgx.xg","o": "................","p": "....X.......X...","fill": false,"snd": {"k": "kick","s": "crossstick","h": "hat","p": "snap"}},
    {"id": "g_funk_break","name": "Funk break","grp": "Genres","bpm": 104,"swing": 54,"k": "X..x......x..x..","s": "....X..g.g..X..g","h": "xgxgxgxgxgxgxg.g","o": "..............x.","p": "................","fill": false,"snd": {"k": "rockkick","s": "acsnare","h": "achat","o": "acopen"}},
    {"id": "g_hiphop_trap","name": "Trap claps","grp": "Genres","bpm": 140,"swing": 50,"steps": 16,"k": "X......x..X.....","s": "........X.......","h": "x.x.x.x.x.3.x.33","o": "........X.......","p": "................","fill": false,"snd": {"k": "kick","s": "trapsnare","h": "hat","o": "clap"}},
    {"id": "g_epic_taiko","name": "Epic taiko","grp": "Genres","bpm": 96,"swing": 50,"k": "X..x..x.X..x..x.","s": "....x.......x...","h": "xgggxgggxgggxggg","o": "x...............","p": "................","fill": false,"snd": {"k": "taiko","s": "lotom","h": "darbuka","o": "concertbass"}},
    {"id": "g_anime_rock","name": "Anime rock","grp": "Genres","bpm": 172,"swing": 50,"k": "X...X...X...X.x.","s": "....X.......X...","h": "x...x...x...x...","o": "..x...x...x...x.","p": "....x.......x...","fill": false,"snd": {"k": "rockkick","s": "acsnare","h": "achat","o": "acopen","p": "tambourine"}},
    {"id": "g_reggae_onedrop","name": "One drop","grp": "Genres","bpm": 76,"swing": 60,"k": "........X.......","s": "........X.......","h": "x.xgx.xgx.xgx.xg","o": "................","p": "................","fill": false,"snd": {"k": "rockkick","s": "crossstick","h": "achat"}}
  ];
  T.GR = Object.fromEntries(T.GROOVES.map(g => [g.id, g]));
  T.parseRow = str => Array.from({ length: 16 }, (_, i) => ({ X: 2, x: 1, g: 3, '2': 4, '3': 4, '4': 4 })[str[i]] || 0);

  // Bass patterns. Rows: 0 octave, 1 fifth, 2 root (all relative to the current chord).
  T.BASS = [
    { id: 'rootfifth', name: 'Root and fifth', c: { 2: [0, 6], 1: [8, 14] } },
    { id: 'pulse', name: 'Root on the beat', c: { 2: [0, 4, 8, 12] } },
    { id: 'octave', name: 'Octave bounce', c: { 2: [0, 4, 8, 12], 0: [2, 6, 10, 14] } },
    { id: 'offbeat', name: 'Off-beat house', c: { 2: [2, 6, 10, 14] } },
    { id: 'drive', name: 'Driving eighths', c: { 2: [0, 2, 4, 6, 8, 10, 12, 14] } },
    { id: 'walk', name: 'Root, fifth, octave', c: { 2: [0], 1: [4, 12], 0: [8] } },
    { id: 'tumbao', name: 'Tumbao (anticipated)', c: { 1: [3, 11], 2: [6, 14] } },
    { id: 'drone', name: 'Long drone', c: { 2: [0] } }
  ];
  T.BS = Object.fromEntries(T.BASS.map(b => [b.id, b]));

  T.SOUNDS = [['kick', 'Kick'], ['snare', 'Snare'], ['clap', 'Clap'], ['snareclap', 'Snare and clap'], ['hat', 'Closed hat'], ['open', 'Open hat'],
    ['rim', 'Rim'], ['clave', 'Clave'], ['cowbell', 'Cowbell'], ['conga', 'Conga'], ['gong', 'Gong'], ['kempul', 'Kempul'], ['kenong', 'Kenong']];
  T.LEAD_V = [['pluck', 'Pluck'], ['bell', 'Bell'], ['marimba', 'Marimba'], ['glass', 'Glass lead'], ['keys', 'Electric piano']];
  T.BASS_V = [['sub', 'Round sub'], ['acid', 'Acid']];
  T.PAD_V = [['pad', 'Warm pad'], ['keys', 'Electric piano'], ['bell', 'Bells']];
  T.PAD_S = [['sustain', 'Held chords'], ['pulse', 'Eighth pulses'], ['stabs', 'Off-beat stabs'], ['arp', 'Arpeggio'], ['off', 'Off']];

  // Scenes: whole starting points. Lead notes are scale degrees (0 = tonic), null = rest.
  const _ = null;
  T.SCENES = [
    { id: 'night', name: 'Night drive', bpm: 112, swing: 55, key: 9, scale: 'minPent', prog: 'epic',
      lead: { voice: 'pluck', notes: [3, _, 5, 4, _, 3, _, 2, 3, _, 5, 4, _, 2, 1, 0] }, bass: { voice: 'sub', tpl: 'rootfifth' }, pad: { style: 'sustain', voice: 'pad' }, groove: 'night' },
    { id: 'tintin', name: 'Tintinnabuli', bpm: 66, swing: 50, key: 9, scale: 'aeolian', prog: 'drone',
      lead: { voice: 'keys', div: 2, part: 3, notes: [4, _, 3, _, 2, _, 3, _, 4, _, 5, _, 4, _, _, _] }, bass: { tpl: 'drone', mute: true }, pad: { style: 'sustain', voice: 'pad' }, groove: 'none' },
    { id: 'airports', name: 'Airports', bpm: 72, swing: 50, key: 1, scale: 'majPent', prog: 'drone',
      lead: { voice: 'bell', len: 13, div: 4, part: 1, notes: [2, _, _, _, _, 4, _, _, _, 0, _, _, 6] }, bass: { voice: 'sub', len: 11, div: 4, cells: { 2: [0], 1: [6] } }, pad: { style: 'off', voice: 'pad' }, groove: 'none' },
    { id: 'clapping', name: 'Clapping phase', bpm: 92, swing: 50, key: 0, scale: 'minPent', prog: 'drone', meter: 12,
      lead: { voice: 'marimba', mute: true, notes: [] }, bass: { tpl: 'drone', mute: true }, pad: { style: 'off', voice: 'pad' }, groove: 'clapping' },
    { id: 'gamelan', name: 'Gamelan cycle', bpm: 100, swing: 50, key: 2, scale: 'pelog', prog: 'drone',
      lead: { voice: 'marimba', inter: true, notes: [3, 4, 3, 2, 3, 4, 3, 2, 4, 5, 4, 3, 4, 5, 4, 3] }, bass: { tpl: 'drone', mute: true }, pad: { style: 'off', voice: 'pad' }, groove: 'gamelan' },
    { id: 'house', name: 'Deep house', bpm: 124, swing: 54, key: 5, scale: 'dorian', prog: 'sway',
      lead: { voice: 'glass', notes: [_, _, 4, _, _, _, 6, _, _, _, 4, _, 7, _, 6, _] }, bass: { voice: 'acid', tpl: 'offbeat' }, pad: { style: 'stabs', voice: 'keys' }, groove: 'house' },
    { id: 'lofi', name: 'Lo-fi study', bpm: 78, swing: 62, key: 2, scale: 'dorian', prog: 'epic',
      lead: { voice: 'keys', notes: [4, _, _, 3, _, 2, _, _, 4, _, _, 3, _, 2, 1, _] }, bass: { voice: 'sub', tpl: 'rootfifth' }, pad: { style: 'sustain', voice: 'keys' }, groove: 'lofi' },
    { id: 'bossa', name: 'Bossa at dusk', bpm: 130, swing: 50, key: 4, scale: 'lydian', prog: 'axis',
      lead: { voice: 'keys', notes: [4, _, _, 5, _, _, 4, _, 2, _, _, 3, _, _, _, _] }, bass: { voice: 'sub', tpl: 'walk' }, pad: { style: 'pulse', voice: 'keys' }, groove: 'bossa' },
    { id: 'techno', name: 'Phase techno', bpm: 130, swing: 50, key: 6, scale: 'minPent', prog: 'drone',
      lead: { voice: 'glass', len: 7, rot: 2, notes: [0, _, 3, _, 2, 4, _] }, bass: { voice: 'acid', tpl: 'drive' }, pad: { style: 'off', voice: 'pad' }, groove: 'techno', drumLens: { p: 13 } },
    { id: 'bell', name: '12/8 bell', bpm: 96, swing: 50, key: 7, scale: 'majPent', prog: 'axis', meter: 12,
      lead: { voice: 'marimba', len: 12, notes: [2, _, 3, _, 4, 3, _, 2, _, 1, 0, _] }, bass: { voice: 'sub', len: 12, cells: { 2: [0, 6], 1: [9] } }, pad: { style: 'pulse', voice: 'keys' }, groove: 'bell128' }
  ];
  T.SN = Object.fromEntries(T.SCENES.map(s => [s.id, s]));

  // Named chords for the genre progressions: tones above the root, how it is written, and how the pad spreads it.
  const C = (tones, suffix, voice) => ({ tones, suffix, voice });
  T.CHORDS = {
    maj: C([0, 4, 7], '', [0, 4, 19]), min: C([0, 3, 7], 'm', [0, 3, 19]), dim: C([0, 3, 6], 'dim', [0, 3, 18]), aug: C([0, 4, 8], '+', [0, 4, 20]),
    sus2: C([0, 2, 7], 'sus2', [0, 2, 19]), sus4: C([0, 5, 7], 'sus4', [0, 5, 19]), '5': C([0, 7], '5', [0, 7, 12]),
    '6': C([0, 4, 7, 9], '6', [0, 9, 16, 19]), m6: C([0, 3, 7, 9], 'm6', [0, 9, 15, 19]),
    '7': C([0, 4, 7, 10], '7', [0, 10, 16, 19]), maj7: C([0, 4, 7, 11], 'maj7', [0, 11, 16, 19]), m7: C([0, 3, 7, 10], 'm7', [0, 10, 15, 19]),
    m7b5: C([0, 3, 6, 10], 'm7♭5', [0, 10, 15, 18]), dim7: C([0, 3, 6, 9], 'dim7', [0, 9, 15, 18]),
    add9: C([0, 4, 7, 14], 'add9', [0, 4, 14, 19]), madd9: C([0, 3, 7, 14], 'm(add9)', [0, 3, 14, 19]),
    '9': C([0, 4, 7, 10, 14], '9', [0, 4, 10, 14, 19]), maj9: C([0, 4, 7, 11, 14], 'maj9', [0, 4, 11, 14, 19]), m9: C([0, 3, 7, 10, 14], 'm9', [0, 3, 10, 14, 19]),
    '7sus4': C([0, 5, 7, 10], '7sus4', [0, 10, 17, 19]), '11': C([0, 7, 10, 14, 17], '11', [0, 10, 14, 17, 19]),
    m11: C([0, 3, 7, 10, 14, 17], 'm11', [0, 10, 15, 17, 19]), '13': C([0, 4, 7, 10, 14, 21], '13', [0, 10, 16, 21]),
    '7b9': C([0, 4, 7, 10, 13], '7♭9', [0, 4, 10, 13, 19]), '7s9': C([0, 4, 7, 10, 15], '7♯9', [0, 4, 10, 15, 19]),
    '7s5': C([0, 4, 8, 10], '7♯5', [0, 10, 16, 20]), '7s5s9': C([0, 4, 8, 10, 15], '7♯5♯9', [0, 4, 10, 15, 20]),
    '69': C([0, 4, 7, 9, 14], '6/9', [0, 4, 9, 14, 19]), mmaj7: C([0, 3, 7, 11], 'm(maj7)', [0, 11, 15, 19]),
    maj7s11: C([0, 4, 7, 11, 18], 'maj7♯11', [0, 11, 16, 18]), '9sus4': C([0, 5, 7, 10, 14], '9sus4', [0, 10, 14, 17, 19]),
    '9s11': C([0, 4, 7, 10, 14, 18], '9♯11', [0, 10, 14, 16, 18]), '7b13': C([0, 4, 7, 10, 20], '7♭13', [0, 10, 16, 20]),
    '13b9': C([0, 4, 7, 10, 13, 21], '13♭9', [0, 10, 13, 16, 21]),
    '7b5': C([0, 4, 6, 10], '7♭5', [0, 10, 16, 18]), maj7s5: C([0, 4, 8, 11], 'maj7♯5', [0, 11, 16, 20]),
    add4: C([0, 4, 5, 7], 'add4', [0, 4, 17, 19]), madd4: C([0, 3, 5, 7], 'm(add4)', [0, 3, 17, 19]),
    m69: C([0, 3, 7, 9, 14], 'm6/9', [0, 3, 9, 14, 19]), mmaj9: C([0, 3, 7, 11, 14], 'm(maj9)', [0, 3, 11, 14, 19]),
    maj13: C([0, 4, 7, 11, 14, 21], 'maj13', [0, 11, 16, 21]), m13: C([0, 3, 7, 10, 14, 21], 'm13', [0, 10, 15, 21]),
    '13sus4': C([0, 5, 7, 10, 14, 21], '13sus4', [0, 10, 17, 21]), '7s11': C([0, 4, 7, 10, 18], '7♯11', [0, 7, 10, 16, 18]),
    '7alt': C([0, 4, 8, 10, 13], '7alt', [0, 10, 16, 20, 25]), quartal: C([0, 5, 10, 15, 19], '(4ths)', [0, 5, 10, 15, 19])
  };
  // the "Any chord" list, in the order musicians learn them
  T.CHORD_GROUPS = [
    ['Basic', ['maj', 'min', '5', 'sus2', 'sus4', 'dim', 'aug']],
    ['Sixth and added note', ['6', 'm6', '69', 'm69', 'add4', 'madd4', 'add9', 'madd9']],
    ['Seventh', ['7', 'maj7', 'm7', 'm7b5', 'dim7', 'mmaj7', 'maj7s5', '7sus4']],
    ['Ninth, eleventh, thirteenth', ['9', 'maj9', 'm9', 'mmaj9', '9sus4', '11', 'm11', '13', 'maj13', 'm13', '13sus4']],
    ['Altered', ['7b5', '7b9', '7s9', '7s5', '7s5s9', '7alt', '7s11', 'maj7s11', '9s11', '7b13', '13b9']],
    ['Stacked fourths', ['quartal']]
  ];
  // Where a progression's home goes, in semitones above your key, so that it shares the notes of your scale:
  // a major-key progression over a minor scale sits on the relative major, and the other way round.
  const MAJOR_AT = { major: 0, majPent: 0, yo: 0, lydian: 0, mixo: 0, egyptian: 0, wholeTone: 0, minPent: 3, blues: 3, aeolian: 3, harmMinor: 3, hirajoshi: 3, dorian: 10, phrygian: 8, pelog: 8,
    locrian: 1, melMinor: 3, hungMinor: 3, phrygDom: 8, altered: 1, dimWH: 3, miyako: 8, harmMajor: 0, majBlues: 0, lydDom: 0, bebop: 0, dimHW: 0, augmented: 0, chromatic: 0, dblHarm: 0 };
  const MINOR_AT = { major: 9, majPent: 9, lydian: 4, mixo: 2, locrian: 10, harmMajor: 9, majBlues: 9, lydDom: 2, bebop: 9, augmented: 9, chromatic: 9, phrygDom: 5, dblHarm: 5, miyako: 5, altered: 1 };
  T.homeAt = (mode, scale) => (mode === 'major' ? MAJOR_AT[scale] || 0 : MINOR_AT[scale] || 0);
  // Spell a note the way its place above home asks for: the flattened 2nd, 3rd, 6th and 7th are written as flats.
  T.spell = (pc, home) => ([1, 3, 8, 10].includes(mod(pc - home, 12)) ? T.NF[mod(pc, 12)] : mod(pc - home, 12) === 6 ? T.NS[mod(pc, 12)] : T.pcName(pc, home));
  // A chord symbol. The note after a slash is spelled as a tone of its chord (D/F♯, not D/G♭).
  const LETTERS = 'CDEFGAB', NATURAL = [0, 2, 4, 5, 7, 9, 11];
  T.chordLabel = function (rootPc, kind, bassPc, homePc) {
    const root = T.spell(rootPc, homePc), label = root + T.CHORDS[kind].suffix;
    if (bassPc === null) return label;
    const iv = mod(bassPc - rootPc, 12), steps = iv === 6 ? (T.CHORDS[kind].tones.includes(6) ? 4 : 3) : iv === 8 ? (T.CHORDS[kind].tones.includes(8) ? 4 : 5) : [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 6, 6][iv];
    const L = (LETTERS.indexOf(root[0]) + steps) % 7, acc = mod(bassPc - NATURAL[L] + 6, 12) - 6;
    let bass = Math.abs(acc) > 1 ? '' : LETTERS[L] + ['♭', '', '♯'][acc + 1];
    if (!bass || ['E♯', 'B♯', 'F♭', 'C♭'].includes(bass)) bass = T.spell(bassPc, homePc);
    return label + '/' + bass;
  };
  // Scale notes that rub (a semitone) against a chord tone from outside the scale move onto that tone.
  T.fitMap = function (scalePcs, chordPcs) {
    const out = chordPcs.filter(p => !scalePcs.includes(p)), adj = {};
    if (out.length) scalePcs.forEach(p => { if (!chordPcs.includes(p)) { if (out.includes(mod(p + 1, 12))) adj[p] = 1; else if (out.includes(mod(p - 1, 12))) adj[p] = -1; } });
    return adj;
  };

  window.T = T;
})();
