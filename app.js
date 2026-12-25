/* Endless: state, sequencer clock and interface. Depends on theory.js (window.T) and audio.js (window.Snd). */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const mod = T.mod, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), rnd = Math.random, pick = a => a[Math.floor(rnd() * a.length)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ROWS = T.ROWS, LOW = T.LOW, DR = ['k', 's', 'h', 'o', 'p'], DRS = { k: 'kick', s: 'snare', h: 'hat', o: 'open', p: 'rim' };
  // Rows the user adds. Melody: extra scale degrees listed in lead.x. Bass and drums: extra entries after the first 3 and 5.
  const MAX_UP = 7, MAX_DOWN = 7, MAX_BASS = 8, MAX_DRUMS = 12;
  const BASS_NAMES = ['Octave', 'Fifth', 'Root', '3rd/sus', 'Low', '6th', '7th', '2nd'];   // a row's number is fixed; S.bass.rows lists the ones on screen
  const BASS_ORDER = [0, 6, 5, 1, 3, 7, 2, 4], BASS_ADD = [3, 4, 5, 6, 7];   // top to bottom by pitch; what “Add” offers next
  const TOP_MIDI = 88, BOTTOM_MIDI = 45;   // new melody rows stop at E6 and A2
  const MAX_BARS = 32, GENRES = window.GENRES || [], SONGS = window.SONGS || [], GENRE_SCENES = window.GENRE_SCENES || [];   // bars of chords: enough for a whole carol
  const LEAD_MAX = MAX_BARS * 16;                     // the longest melody, in steps
  SONGS.forEach(c => { T.SN[c.id] = c; });             // carols are scenes like any other
  GENRE_SCENES.forEach(c => { T.SN[c.id] = c; });      // so are the examples for each genre
  const goodQual = q => (typeof q === 'string' && /^[a-z0-9]+(\/([0-9]|1[01]))?$/.test(q) && Object.prototype.hasOwnProperty.call(T.CHORDS, q.split('/')[0]) ? q : null);
  // chord changes later in a bar: { r, q: the chord the bar starts on, x: [[step, root, quality], ...] }
  const goodSplit = h => {
    if (!h || !Array.isArray(h.x)) return null;
    const x = h.x.filter(c => Array.isArray(c) && c[0] >= 1 && c[0] <= 15 && (c[2] === null || goodQual(c[2]))).slice(0, 15).map(c => [Math.round(+c[0]), mod(Math.round(+c[1]) || 0, 12), c[2]]).sort((a, b) => a[0] - b[0]);
    return x.length ? { r: mod(Math.round(+h.r) || 0, 12), q: goodQual(h.q), x } : null;
  };
  const grid = (n, w = 16) => Array.from({ length: n }, () => Array(w).fill(0));
  // melody squares: 1 starts a note, 2 holds the note before it
  const mend = row => { for (let i = 0; i < row.length; i++) if (row[i] === 2 && !(i && row[i - 1])) row[i] = 0; return row; };
  const leadRow = (row, wide) => mend(Array.from({ length: wide }, (_, i) => clamp(Math.round(+(row && row[i])) || 0, 0, 2)));
  const ids = l => l.map(x => x[0]);
  const I = window.INSTRUMENTS, Sampler = window.Sampler;

  /* ================= state ================= */
  function blank() {
    return {
      v: 1, bpm: 112, swing: 55, key: 9, scale: 'minPent', meter: 16, waltz: false, vol: 0.8, roots: [0, 8, 3, 10], quals: [null, null, null, null], home: 0, mode: 'minor', genre: 'basics', progId: 'epic', follow: true,
      split: [], from: '',
      pad: { style: 'sustain', voice: 'pad', mute: false, level: 0.7 },
      lead: { voice: 'pluck', len: 16, div: 1, rot: 0, evolve: 0, part: 0, inter: false, mute: false, vol: 0.8, x: [], sx: [], g: grid(ROWS) },
      bass: { voice: 'sub', tpl: 'rootfifth', len: 16, div: 1, rot: 0, mute: false, vol: 0.8, rows: [0, 1, 2], came: [], g: grid(MAX_BASS) },
      drums: { groove: 'night', fill: true, evolve: 0, mute: false, level: 0.85, rows: DR.map(id => ({ id, snd: DRS[id], len: 16, rot: 0, chance: 100, mute: false, level: 1, c: Array(16).fill(0) })) }
    };
  }
  let S = blank();
  const one = (v, list, d) => (list.includes(v) ? v : d);
  const num = (v, a, b, d) => { v = +v; return Number.isFinite(v) ? clamp(v, a, b) : d; };
  const str = (v, d) => (typeof v === 'string' ? v.slice(0, 24) : d);
  const fixGrid = (g, rows, max) => Array.from({ length: rows }, (_, r) => Array.from({ length: 16 }, (_, s) => clamp(Math.round(+(g && g[r] && g[r][s])) || 0, 0, max)));
  const LEGACY_VOICE = { rhodes: 'epiano_tine', wurli: 'epiano_reed' };
  const mapVoice = v => LEGACY_VOICE[v] || v;
  const mapGenre = g => (g === 'ff' ? 'rpg' : g);
  const mapProg = p => (typeof p === 'string' && p.startsWith('ff:') ? 'rpg:' + p.slice(3) : p);
  const mapGroove = g => (g === 'g_ff_march' ? 'g_rpg_march' : g);
  // Rebuild a state object from anything (saved song, share code, hot reload), keeping only known fields in range.
  function fix(o) {
    const b = blank();
    if (!o || typeof o !== 'object') return b;
    b.bpm = Math.round(num(o.bpm, 60, 180, b.bpm)); b.swing = Math.round(num(o.swing, 50, 75, b.swing));
    b.key = Math.round(num(o.key, 0, 11, b.key)); b.scale = T.SC[o.scale] ? o.scale : b.scale;
    b.meter = +o.meter === 12 ? 12 : 16; b.waltz = b.meter === 12 && !!o.waltz; b.vol = num(o.vol, 0, 1, b.vol);
    if (Array.isArray(o.roots) && o.roots.length >= 1 && o.roots.length <= MAX_BARS) b.roots = o.roots.map(x => mod(Math.round(+x) || 0, 12));
    b.quals = b.roots.map((_, i) => goodQual(o.quals && o.quals[i]));
    const two = Array.isArray(o.split) ? b.roots.map((_, i) => goodSplit(o.split[i])) : [];
    b.split = two.some(Boolean) ? two : [];
    b.from = SONGS.some(c => c.id === o.from) ? o.from : '';
    b.home = Math.round(num(o.home, 0, 11, 0)); b.mode = one(o.mode, ['major', 'minor'], 'minor');
    const og = mapGenre(o.genre);
    b.genre = GENRES.some(g => g.id === og) ? og : 'basics';
    b.progId = str(mapProg(o.progId), 'custom'); b.follow = o.follow !== false;
    const p = o.pad || {};
    b.pad = { style: one(p.style, ids(T.PAD_S), 'sustain'), voice: one(mapVoice(p.voice), ids(T.PAD_V), 'pad'), mute: !!p.mute, level: num(p.level, 0, 1, b.pad.level) };   // an old save's pad.vol is not read: carols used to turn it down unseen
    // the melody's settings and squares (also used for notes set aside from an old save)
    const laneOf = l => {
      // added rows: scale steps above or below the grid, or a raised or lowered step (±0.25)
      const okRow = v => { const d = Math.round(v), a = Math.round((v - d) * 4); return d >= LOW - MAX_DOWN && d < LOW + ROWS + MAX_UP && (a ? Math.abs(a) === 1 : d < LOW || d >= LOW + ROWS); };
      const extra = Array.isArray(l.x) ? [...new Set(l.x.map(v => Math.round(+v * 4) / 4))].filter(okRow) : [];
      const len = Math.round(num(l.len, 1, LEAD_MAX, 16));
      const wide = clamp(Math.max(16, len), 16, LEAD_MAX);
      const out = { voice: one(mapVoice(l.voice), ids(T.LEAD_V), 'pluck'), len, div: one(+l.div, [1, 2, 4], 1), rot: one(+l.rot, [0, 1, 2, 4, 8], 0),
        evolve: Math.round(num(l.evolve, 0, 100, 0)), part: one(+l.part, [0, 1, 2, 3], 0), inter: !!l.inter, mute: !!l.mute, vol: num(l.vol, 0, 1, 0.8), x: extra,
        sx: Array.isArray(l.sx) ? l.sx.map(Number).filter(v => extra.includes(v)) : [],
        g: Array.from({ length: ROWS + extra.length }, (_, r) => leadRow(l.g && l.g[r], wide)) };
      if (Array.isArray(l.mine) && l.mine.length === out.g.length) out.mine = l.mine.map(r => leadRow(r, wide));
      return out;
    };
    const l = o.lead || {};
    Object.assign(b.lead, laneOf(l));
    if (l.old && typeof l.old === 'object') {
      const m = +l.old.meter === 12 ? 12 : 16;
      b.lead.old = Object.assign(laneOf(l.old), { scale: T.SC[l.old.scale] ? l.old.scale : b.scale, follow: l.old.follow !== false, meter: m, waltz: m === 12 && !!l.old.waltz });
    }
    const s = o.bass || {};
    Object.assign(b.bass, { voice: one(s.voice, ids(T.BASS_V), 'sub'), tpl: str(s.tpl, 'custom'), len: Math.round(num(s.len, 1, 16, 16)), div: one(+s.div, [1, 2, 4], 1),
      rot: one(+s.rot, [0, 1, 2, 4, 8], 0), mute: !!s.mute, vol: num(s.vol, 0, 1, 0.8), g: fixGrid(s.g, MAX_BASS, 1) });
    // the three basic rows, the rows listed, and any row that has notes: no note is ever off screen
    const kept = Array.isArray(s.rows) ? s.rows.map(Number) : [...Array(clamp((s.g && s.g.length) | 0, 3, 5)).keys()];
    b.bass.rows = [...new Set([0, 1, 2].concat(kept.filter(r => BASS_NAMES[r]), b.bass.g.map((row, r) => (row.includes(1) ? r : -1)).filter(r => r >= 0)))];
    b.bass.came = (Array.isArray(s.came) ? s.came.map(Number) : []).filter(r => r > 2 && b.bass.rows.includes(r));
    const d = o.drums || {};
    Object.assign(b.drums, { groove: str(mapGroove(d.groove), 'custom'), fill: d.fill !== false, evolve: Math.round(num(d.evolve, 0, 100, 0)), mute: !!d.mute, level: num(d.level, 0, 1, b.drums.level) });
    if (Array.isArray(d.rows)) for (let i = 5; i < Math.min(d.rows.length, MAX_DRUMS); i++) b.drums.rows.push(newDrum(i, 'clap', 16));
    if (Array.isArray(d.rows)) b.drums.rows.forEach((r, i) => {
      const x = d.rows[i]; if (!x || typeof x !== 'object') return;
      r.snd = one(x.snd, ids(T.SOUNDS), r.snd); r.len = Math.round(num(x.len, 1, 16, 16)); r.rot = one(+x.rot, [0, 1, 2, 4, 8], 0);
      r.chance = Math.round(num(x.chance, 0, 100, 100)); r.mute = !!x.mute; r.level = num(x.level, 0, 1.5, 1); r.c = fixGrid([x.c], 1, 4)[0];
      if (Array.isArray(x.mine)) r.mine = fixGrid([x.mine], 1, 4)[0];
    });
    if (o.tune && SONGS.some(c => c.id === o.tune.id)) return moveOntoGrid(b, o.tune, +(o.pad && o.pad.vol));
    const changed = carolChanges(b, +(o.pad && o.pad.vol)); if (changed) movedNote = changed;   // only an old carol save ever turned the chords down
    return b;
  }
  // A song saved while carols still played on a separate track: the tune goes onto the melody grid at the pitches
  // you heard, and you are told what else is different. Notes of yours that you could not hear are set aside, not
  // lost, and so is a tune you had silenced.
  let movedNote = '', movedTune = false;
  let beatGenre = 'other', beatSeen = null, beatBuilt = null;   // what the Beat menus show
  let bassGenre = '', bassSeen = null, bassBuilt = null;   // and the Bass menus
  const QUIET = 'The chords are a little louder than before: the old page turned them down for carols without showing it.';
  const list = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a.join(''));
  // At a mid-bar chord change the old page struck a ringing bass note again if it had started in that bar, and let
  // one from an earlier bar ring through. This page stops the note there. Says which of the two `b` would hear.
  function bassChanges(b, M) {
    const B = b.bass, R = b.roots.length, has = s => B.g.some(row => row[s]);
    const changes = j => { const h = b.split[j]; return h && h.r === b.roots[j] && h.q === b.quals[j] ? h.x.filter(c => c[0] < M) : []; };
    let struck = false, cut = false;
    if (!B.mute && B.vol !== 0 && b.split.length) for (let g = 0; g < 128 * M; g++) {
      const a = at(B.len, B.div, B.rot, g); if (!a || !has(a.s)) continue;   // a bass note starts here
      let k = 1; while (k < B.len && !has((a.s + k) % B.len)) k++;
      const bar = Math.floor(g / M), pos = g % M, here = changes(bar % R).filter(c => c[0] > pos);
      if (here.length) struck = struck || here.some(c => c[0] - pos < k * B.div);
      else for (let n = 1; n < 6; n++) { const c = changes((bar + n) % R)[0]; if (c && n * M + c[0] - pos < Math.min(k, 16) * B.div * 0.92) cut = true; }
    }
    return [struck && 'The bass no longer strikes again when the chord changes mid-bar.', cut && 'A long bass note now stops where the chord changes mid-bar.'].filter(Boolean);
  }
  // what else is different for a carol saved by the old page, when its tune does not need moving
  const carolChanges = (b, padWas) => (padWas < 0.7 ? bassChanges(b, b.meter).concat(!b.pad.mute && b.pad.style !== 'off' ? QUIET : []).join(' ') : '');
  // the step of the scale `s` that plays pitch `m`, else one raised or lowered; null if the grid has no such row
  function rowCode(m, s) {
    for (const a of [0, 1, -1]) for (let d = LOW - MAX_DOWN; d < LOW + ROWS + MAX_UP; d++) if (T.degMidi(d, s, S.key) + a === m) return d + a * 0.25;
    return null;
  }
  function moveOntoGrid(b, old, padWas) {
    const name = SONGS.find(c => c.id === old.id).name, own = b.lead, hasOwn = own.g.some(r => r.includes(1));
    const audible = x => !x.mute && x.vol !== 0, tune = audible(old), heardOwn = tune && hasOwn && audible(own);
    const now = S;
    S = JSON.parse(JSON.stringify(b)); applyScene(old.id);   // the carol as written, in its own key and scale
    const c = S, M = c.meter, shift = mod(b.key - c.key + 6, 12) - 6, notes = [];
    c.lead.g.forEach((row, r) => row.forEach((v, i) => {
      if (v !== 1) return;
      let h = 1; while (row[i + h] === 2) h++;
      notes.push([i, T.degMidi(deg(r), semis(), c.key) + alt(r) + shift, h]);
    }));
    S = JSON.parse(JSON.stringify(b)); S.meter = M; S.waltz = c.waltz;
    const longer = c.roots.length === S.roots.length + 1;   // the carol now has a first bar for its upbeat
    const oldLen = longer ? c.lead.len - M : c.lead.len;   // the loop the old page played
    const up = longer ? Math.min(M, ...notes.map(n => n[0])) : 0;   // where the upbeat starts in that first bar
    const pickup = longer && tune;
    if (pickup) {   // under the upbeat, the chord the old page played there
      const last = S.roots.length - 1, h = splitAt(last).filter(x => x[0] <= up).pop();
      S.roots.unshift(h ? h[1] : S.roots[last]); S.quals.unshift(h ? h[2] : S.quals[last]); if (S.split.length) S.split.unshift(null);
    }
    // a silent tune keeps the bars the song had, with its upbeat where it was: at the end of the last one
    const N = longer && !tune ? oldLen : c.lead.len;
    if (N < c.lead.len) notes.forEach(n => { n[0] = mod(n[0] - M, N); });
    const aside = !tune && hasOwn;   // your notes stay on the grid as they were, and the silent tune is set aside
    if (aside) S.scale = c.scale;    // the set-aside tune is written in the carol's scale
    let mine = 0;
    if (heardOwn) {   // your own notes, where you heard them
      const bars = S.roots.length - (pickup ? 1 : 0);
      for (let g = pickup ? up : 0; g < N; g++) {
        const then = pickup ? oldLen + g - M : g;   // the old page's step here: it began with the upbeat, near the end of its loop
        const a = at(own.len, own.div, own.rot, then); if (!a) continue;
        own.g.forEach((row, r) => {
          if (row[a.s] !== 1) return;
          let h = 1; while (a.s + h < own.len && row[a.s + h] === 2) h++;
          notes.push([g, leadMidi(r, chord(mod(Math.floor(then / M), bars) + (pickup ? 1 : 0), g % M)), h * own.div, true]); mine++;
        });
      }
    }
    const rowFor = m => rowCode(m, semis());
    const rescaled = notes.some(n => rowFor(n[1]) === null);   // your scale has gaps too wide to write every pitch
    if (rescaled) S.scale = c.scale;
    const x = aside || rescaled ? [] : own.x.slice(), sx = [], wide = Math.max(16, N), grown = grid(ROWS + x.length, wide);
    let unplaced = 0, met = false;
    notes.forEach(([i, midi, h, yours]) => {
      const v = rowFor(midi); if (v === null) { unplaced++; return; }
      let r = Number.isInteger(v) && v >= LOW && v < LOW + ROWS ? v - LOW : x.includes(v) ? ROWS + x.indexOf(v) : -1;
      if (r < 0) { x.push(v); sx.push(v); r = grown.push(Array(wide).fill(0)) - 1; }
      if (yours && grown[r][i]) met = true;   // your note sits on one of the tune's
      grown[r][i] = 1;
      let k = 1; while (k < h && i + k < N && !grown[r][i + k]) grown[r][i + k++] = 2;
      if (yours && k < h && i + k < N) met = true;
    });
    const lane = { voice: ids(T.LEAD_V).includes(old.voice) ? old.voice : 'celesta', vol: Number.isFinite(+old.vol) && +old.vol > 0 ? clamp(+old.vol, 0, 1) : 0.9,
      mute: !tune, len: N, div: 1, rot: 0, evolve: 0, part: 0, inter: false, x, sx, g: grown };
    if (aside) {
      S.scale = b.scale;
      S.lead.old = Object.assign(lane, { scale: c.scale, follow: false, meter: M, waltz: !!c.waltz });
      S.from = old.id;
    } else {
      Object.assign(S.lead, lane);
      delete S.lead.mine; delete S.lead.old;
      if (hasOwn) {   // your melody exactly as you had it, with what it was written for
        S.lead.old = Object.assign(JSON.parse(JSON.stringify(own)), { scale: b.scale, follow: b.follow, meter: M, waltz: !!c.waltz });
        delete S.lead.old.mine;
      }
      Object.assign(S, { follow: false, from: old.id });
    }
    const said = [];
    const bassOn = !S.bass.mute && S.bass.vol > 0 && S.bass.g.some(r => r.includes(1));
    const drumsOn = !S.drums.mute && S.drums.rows.some(r => !r.mute && r.c.slice(0, r.len).some(Boolean));
    const chordsOn = !S.pad.mute && S.pad.style !== 'off';
    const fillOn = S.drums.fill && !S.drums.mute && !S.drums.rows[1].mute;
    // whether a loop gives something else from step `a` on than it did from step `was` on, for n steps
    const ROUNDS = 256;   // a loop that matches the first time round can still drift later on
    const differs = (len, div, rot, col, was, a, n, oldRound = oldLen, round = N) => {
      const hear = g => { const x = at(len, div, rot, g); return x ? col(x.s) : ''; };
      for (let k = 0; k < ROUNDS; k++) for (let i = 0; i < n; i++) if (hear(was + k * oldRound + i) !== hear(a + k * round + i)) return true;
      return false;
    };
    const column = (g, s) => (g.some(r => r[s]) ? g.map(r => r[s]).join() : '');
    const loopsOff = (was, a, n) => [bassOn && differs(S.bass.len, S.bass.div, S.bass.rot, s => column(S.bass.g, s), was, a, n) && 'the bass',
      !S.drums.mute && S.drums.rows.some(r => !r.mute && differs(r.len, 1, r.rot, s => (r.c[s] ? String(r.c[s]) : ''), was, a, n)) && 'the drums'].filter(Boolean);
    const fall = parts => (parts.length > 1 || parts[0] === 'the drums' ? 'fall' : 'falls');
    if (!tune) {
      said.push(`Your saved ${name} had its tune silent (muted, or at volume 0).`);
      said.push(aside ? 'Your melody notes are as you left them. The tune is kept too: “Swap melodies” switches to it.'
        : 'Its notes are on the Melody grid, and the melody is muted: it stays silent until you press “Muted”.');
      if (!aside && b.follow) said.push('“Melody follows chords” is off.');
      if (!aside && own.evolve) said.push('Melody Evolve is off.');
      if (rescaled) said.push(`The scale is now ${T.SC[S.scale].name}, not ${T.SC[b.scale].name}, so every note fits.`);
      if (aside && b.scale !== c.scale) said.push(`The tune is written in the ${T.SC[c.scale].name} scale.`);
      if (longer) {   // the old page began this carol with the upbeat, so its loops stood elsewhere at bar 1
        const off = loopsOff(oldLen, 0, oldLen);
        if (aside && audible(own) && differs(own.len, own.div, own.rot, s => column(own.g, s), oldLen, 0, oldLen)) off.unshift('your melody');
        if (fillOn && (oldLen / M) % 4) off.push('the drum fill');
        if (off.length) said.push(`The old page began this carol on its upbeat and this one begins at bar 1, so ${list(off)} now ${fall(off)} differently.`);
      }
    } else {
      said.push(`Your saved ${name} played its tune on a separate track whose notes you could not see. ${unplaced ? `${notes.length - unplaced} of ${notes.length} notes are` : 'Every note is'} now on the Melody grid, bar by bar.`);
      if (mine) said.push('Your own notes are there too, where you heard them, now with the tune’s sound and level. Your melody as you had it is kept as well: “Swap melodies” switches to it.');
      else if (heardOwn) said.push('Your own notes lay past the melody’s Length, so you did not hear them: “Swap melodies” shows them.');
      else if (hasOwn) said.push('Your silent notes are set aside: “Swap melodies” brings them back.');
      if (hasOwn && rescaled) said.push(`On the old page your notes were in the ${T.SC[b.scale].name} scale.`);
      if (met) said.push('Where your notes met the tune’s they are now one note, so a few are shorter or longer.');
      if (mine && (own.rot > 0 || oldLen % (own.len * own.div) !== 0)) said.push('Your notes looped on their own; they now start again with the carol, so later on they fall differently.');
      if (rescaled) said.push(`The scale is now ${T.SC[S.scale].name}, not ${T.SC[b.scale].name}, so every note fits.`);
      if (pickup) {
        const inBar1 = (len, div, rot, col) => [...Array(ROUNDS * M).keys()].some(i => {   // only what is really there, in any time round
          const x = at(len, div, rot, Math.floor(i / M) * N + (i % M)); return x && col(x.s); });
        const also = [chordsOn && 'the chords', bassOn && inBar1(S.bass.len, S.bass.div, S.bass.rot, s => S.bass.g.some(r => r[s])) && 'the bass',
          drumsOn && S.drums.rows.some(r => !r.mute && inBar1(r.len, 1, r.rot, s => r.c[s])) && 'the drums',
          notes.some(n => n[3] && n[0] < M) && 'your own notes from where the upbeat starts'].filter(Boolean);
        said.push(`A first bar was added for the upbeat, so each time round is now one bar longer.${also.length ? ` Also playing in that bar: ${list(also)}.` : ''}`);
        const off = loopsOff(oldLen + up - M, up, M + oldLen - up);
        if (off.length) said.push(`With the extra bar, ${list(off)} now ${fall(off)} differently.`);
        if (fillOn) said.push('The drum fill still comes every 4th bar, so with the extra bar it lands in other places in the carol.');
      }
      if (b.follow) said.push('“Melody follows chords” is off.');
      if (own.evolve) said.push('Melody Evolve is off.');
      if (mine && own.part) said.push('The Pärt voice is off.');
      if (mine && own.inter) said.push('Interlock is off.');
      said.push('As your melody, the tune now has the melody’s echo, reverb, beat accents and note lengths, so it sounds a little different.');
    }
    if (!hasOwn && (own.voice !== lane.voice || Math.abs(own.vol - lane.vol) > 0.01 || own.part || own.inter || own.rot || own.div !== 1)) said.push('The melody’s own settings (sound, volume and the rest) are now the tune’s.');
    said.push(...bassChanges(b, M));
    if (padWas < 0.7 && chordsOn) said.push(QUIET);
    movedNote = said.join(' '); movedTune = true;
    const out = S; S = now;
    return out;
  }
  function newDrum(i, snd, len) { return { id: 'x' + (i - 4), snd, len, rot: 0, chance: 100, mute: false, level: 1, c: Array(16).fill(0) }; }
  const code = r => (r < ROWS ? LOW + r : S.lead.x[r - ROWS]);   // the scale step of a melody row, sometimes raised or lowered (±0.25)
  const deg = r => Math.round(code(r));
  const alt = r => Math.round((code(r) - deg(r)) * 4);          // semitones: -1, 0 or +1
  const nRows = lane => (lane === 'drums' ? S.drums.rows.length : lane === 'bass' ? S.bass.rows.length : S.lead.g.length);
  // the rows of a grid from top to bottom on screen (pitched grids: highest first)
  function order(lane) {
    if (lane === 'bass') return BASS_ORDER.filter(r => S.bass.rows.includes(r));
    const a = [...Array(nRows(lane)).keys()];
    if (lane === 'lead') return a.sort((p, q) => code(q) - code(p));
    return a;
  }
  const getK = k => k.split('.').reduce((o, p) => (o == null ? o : o[p]), S);
  function setK(k, v) { const ps = k.split('.'); let o = S; for (let i = 0; i < ps.length - 1; i++) o = o[ps[i]]; o[ps[ps.length - 1]] = v; }

  /* ================= theory helpers bound to the state ================= */
  const semis = () => T.SC[S.scale].semis;
  // later chords of a bar count only while the bar still starts on the chord they were written for
  const splitAt = j => { const h = S.split[j]; return h && h.r === S.roots[j] && h.q === S.quals[j] ? h.x.filter(c => c[0] < S.meter) : []; };
  const partAt = (j, pos) => splitAt(j).filter(c => c[0] <= pos).length;   // 0 = the bar's first chord
  // A bar's chord (at step `pos` of the bar). Without a quality it is built from your scale; a genre chord names its own notes.
  function chord(i, pos) {
    const j = mod(i, S.roots.length), s = semis(), k = partAt(j, pos || 0), h = k ? splitAt(j)[k - 1] : null;
    const r = h ? h[1] : S.roots[j], q = h ? h[2] : S.quals[j], off = T.chordStep(s, r);
    if (!q) {
      const rs = T.degSemis(off, s), ch = T.padChord(s, off), pc = mod(S.key + rs, 12);
      return { off, rs, ch, pcs: ch.map(c => mod(pc + c, 12)), name: T.chordName(pc, ch, S.key) };
    }
    const [kind, b] = q.split('/'), K = T.CHORDS[kind], pc = mod(S.key + r, 12), bass = b === undefined ? null : mod(S.key + +b, 12), home = mod(S.key + S.home, 12);
    const pcs = [...new Set(K.tones.map(c => mod(pc + c, 12)))];
    return { off, rs: r, ch: K.tones, kind, bass, pcs, adj: T.fitMap(s.map(x => mod(S.key + x, 12)), pcs),
      name: T.chordLabel(pc, kind, bass, home) };
  }
  function leadMidi(r, ch) {
    const m = T.degMidi(deg(r) + (S.follow ? ch.off : 0), semis(), S.key) + alt(r);
    return m + ((!alt(r) && S.follow && ch.adj && ch.adj[mod(m, 12)]) || 0);
  }
  function bassMidi(r, ch) {
    if (ch.kind) return genreBass(r, ch);
    const root = 40 + mod(S.key + ch.rs - 4, 12); // E2..D#3
    if (r === 2) return root; if (r === 0) return root + 12;
    if (r > 4) return root + extraStep(r, ch.ch.map(x => x % 12));
    const fifth = semis().includes(mod(ch.rs + 7, 12)) ? 7 : 12;
    if (r === 3) return root + (ch.ch.slice(1).find(x => x === 3 || x === 4) ?? ch.ch.slice(1).find(x => x !== 7) ?? 12);
    if (r === 4) return root + (fifth === 7 ? 7 : Math.max(...ch.ch)) - 12;   // the low fifth, or the chord's top note where it has none: never the Root again
    return root + fifth;
  }
  // the 6th, 7th and 2nd rows: the chord's own note where it has one, else a major 6th, a flat 7th or a whole step
  const extraStep = (r, iv) => (r === 5 ? (iv.includes(8) && iv.includes(7) ? 8 : 9)
    : r === 6 ? (iv.find(x => x === 10 || x === 11) ?? (iv.includes(9) && iv.includes(6) ? 9 : 10))
    : iv.includes(1) ? 1 : 2);
  // Bass rows of a genre chord: the lowest note is the root (or the note after the slash), the rest are its own tones.
  function genreBass(r, ch) {
    const pc = mod(S.key + ch.rs, 12), low = ch.bass === null ? pc : ch.bass, root = 40 + mod(low - 4, 12), iv = ch.ch.map(x => x % 12);
    if (r === 2) return root; if (r === 0) return root + 12;
    const third = iv.find(x => x === 3 || x === 4) ?? iv.find(x => x === 5) ?? iv.find(x => x === 2) ?? 7;
    const fifth = iv.find(x => x === 7) ?? iv.find(x => x === 6 || x === 8) ?? 7;
    const above = p => mod(p - low, 12) || mod(pc - low, 12) || 12;   // never the lowest note again
    if (r > 4) return root + above(pc + extraStep(r, iv));
    return root + above(pc + (r === 3 ? third : fifth)) - (r === 4 ? 12 : 0);
  }
  function padNotes(ch) { // open voicing: root, middle tone, top tone an octave up; C3..B3 base keeps it out of the mud
    const root = 48 + mod(S.key + ch.rs, 12), c = ch.ch;
    if (ch.kind) {
      const n = T.CHORDS[ch.kind].voice.map(x => root + x);
      if (ch.bass !== null) { const b = 48 + ch.bass; n.unshift(b > root ? b - 12 : b); }
      return n;
    }
    return [root + c[0], root + (c[1] != null ? c[1] : 7), root + (c[2] != null ? c[2] : 12) + 12];
  }
  // distorted guitar plays only root, fifth and octave: full chords turn to mud
  function powerNotes(ch) {
    const root = 48 + mod(S.key + ch.rs, 12), has = new Set(ch.ch.map(x => mod(x, 12)));   // the chord's notes, also those the pad leaves out
    const fifth = [7, 6, 8].find(x => has.has(x)), low = root > 52 ? root - 12 : root;
    return fifth === undefined ? [low, low + 12] : [low, low + fifth, low + 12];
  }
  // Which step a track plays on global tick g: clock divider, own length, and a read-head that slides every `rot` loops.
  function at(len, div, rot, g) {
    if (g % div) return null;
    const n = g / div, loop = Math.floor(n / len), r = rot ? Math.floor(loop / rot) : 0;
    return { s: (n + r) % len, loop };
  }
  const beatOf = () => (S.meter === 12 && !S.waltz ? 3 : 4);   // 12 steps are 12/8, or waltz time (3/4)
  const accent = pos => (pos % beatOf() === 0 ? 0.95 : pos % 2 === 0 ? 0.8 : 0.68) * (0.96 + rnd() * 0.08);

  /* ================= clock ================= */
  let playing = false, gt = 0, nextT = 0, q = [], wk = null, rise = null, curBar = 0;
  const stepDur = () => 60 / S.bpm / 4;
  const swingAt = (g, d) => (S.meter === 16 && (g & 1) ? (S.swing / 50 - 1) * d : 0); // swing from the global step, so odd-length tracks stay in the groove
  let recent = [];   // the last booked steps and when they sound
  function timer(on) {
    if (!wk) {
      try {
        const url = URL.createObjectURL(new Blob(['let i=0;onmessage=e=>{clearInterval(i);if(e.data)i=setInterval(()=>postMessage(0),25)}'], { type: 'text/javascript' }));
        wk = new Worker(url); wk.onmessage = sched;
      } catch (_) { wk = { i: 0, postMessage(v) { clearInterval(this.i); if (v) this.i = setInterval(sched, 25); } }; }
    }
    wk.postMessage(on ? 1 : 0);
  }
  function sched() {
    const ctx = Snd.ctx; if (!playing || !ctx) return;
    const now = ctx.currentTime;
    if (nextT < now - 0.05) nextT = now + 0.05; // after a stall, resync instead of flooding
    while (nextT < now + 0.12) {
      const d = stepDur();
      tick(gt, nextT + swingAt(gt, d), d); nextT += d; gt++;
    }
  }
  const LAYER = { hat: 0, kick: 1, bass: 2, pad: 3, lead: 4 };
  function leadNote(r, s, t, d, ch, vel, held = 1) {
    const L = S.lead, odd = s % 2 === 1, m = leadMidi(r, ch), len = d * L.div * (held > 1 ? held - 0.08 : 0.92);
    Snd.note(L.voice, 'lead', t, m, vel, len, L.inter ? (odd ? 0.6 : -0.6) : 0, L.inter && odd ? 7 : 0);
    if (L.part) Snd.note('bell', 'echo', t, bellMidi(r, s, ch), vel * 0.5, len);
  }
  // the Pärt voice: what the bell plays over a melody note. The sound and the Bell line both come from here
  const bellMidi = (r, s, ch) => T.tVoice(leadMidi(r, ch), ch.pcs, S.lead.part === 1 ? 1 : S.lead.part === 2 ? -1 : s % 2 ? -1 : 1);
  function bassNote(r, s, t, d, ch, vel, most = Infinity) {
    const B = S.bass; let k = 1; while (k < B.len && !B.g.some(row => row[(s + k) % B.len])) k++; // hold until the next bass note
    Snd.note(B.voice, 'bass', t, bassMidi(r, ch), vel, Math.min(Math.min(k, 16) * d * B.div * 0.92, most));
  }
  // a drum at its row's volume. A quieter kick also pushes the bass and chords down less, and at zero not at all
  function hitAt(row, t, vel) {
    const level = row.level ?? 1;
    if (!level || !S.drums.level) return;
    Snd.ducking = Math.min(1, level) * Math.min(1, S.drums.level / 0.85);
    Snd.drum(row.snd, t, vel * level);
    Snd.ducking = 1;
  }
  function drumHit(row, v, t, d) {
    const vel = ({ 1: 0.63, 2: 1, 3: 0.2, 4: 0.6 })[v] * (0.97 + rnd() * 0.06);
    if (v === 4) for (let i = 0; i < 3; i++) hitAt(row, t + i * d / 3, vel * (0.6 + 0.2 * i));
    else hitAt(row, t, vel);
  }
  function tick(g, t, d) {
    const M = S.meter, bar = Math.floor(g / M), pos = g % M, ch = chord(bar, pos), fired = [];
    if (rise && bar - rise.bar >= 5) rise = null;
    const live = n => !rise || bar - rise.bar >= LAYER[n];
    // pad
    if (!S.pad.mute && S.pad.style !== 'off' && live('pad')) pad(ch, pos, t, d, bar);
    // melody
    const L = S.lead, a = at(L.len, L.div, L.rot, g);
    if (a) {
      if (!L.mute && live('lead')) {
        const vel = accent(pos);
        for (let r = 0; r < L.g.length; r++) if (L.g[r][a.s] === 1) {
          let held = 1; while (a.s + held < L.len && L.g[r][a.s + held] === 2) held++;
          leadNote(r, a.s, t, d, ch, vel, held); fired.push(['lead', r, a.s]);
        }
      }
      // Evolve: only after two exact repeats, and only at the end of a loop (a phrase boundary)
      if (a.s === L.len - 1 && L.evolve && a.loop % 2 === 1 && rnd() * 100 < L.evolve) { evolveLead(); dirty = true; }
    }
    // bass
    const B = S.bass, b = at(B.len, B.div, B.rot, g);
    let most = Infinity;   // a held bass note stops where the chord next changes in the middle of a bar
    for (let k = 0; k < 6 && most === Infinity; k++) { const c = splitAt(mod(bar + k, S.roots.length)).find(c => k * M + c[0] > pos); if (c) most = (k * M + c[0] - pos) * d; }
    if (b && !B.mute && live('bass')) for (let r = 0; r < B.g.length; r++) if (B.g[r][b.s]) { bassNote(r, b.s, t, d, ch, accent(pos), most); fired.push(['bass', r, b.s]); }
    // drums
    const D = S.drums;
    if (!D.mute) {
      Snd.inTurn = true;   // these are booked in time order; taps and previews come out of turn
      D.rows.forEach((row, ri) => {
        const x = at(row.len, 1, row.rot, g); if (!x) return;
        let v = row.c[x.s];
        if (D.fill && row.id === 's' && bar % 4 === 3 && pos >= M - 4) v = [3, 1, 4, 2][pos - (M - 4)];
        if (!v || row.mute || !live(ri < 2 ? 'kick' : 'hat')) return;
        if (v !== 2 && row.chance < 100 && rnd() * 100 >= row.chance) return;
        drumHit(row, v, t, d);
        fired.push(['drums', ri, x.s]);
      });
      Snd.inTurn = false;
      if (pos === M - 1 && bar % 2 === 1 && D.evolve && rnd() * 100 < D.evolve) { evolveDrums(); dirty = true; }
    }
    q.push({ g, t, bar, pos, ch, fired });
    recent.push({ g, t }); if (recent.length > 48) recent.shift();
  }
  function pad(ch, pos, t, d, bar) {
    const P = S.pad, M = S.meter, v = P.voice, short = v === 'pad' ? 'keys' : v;
    const n = I.by[v] && I.by[v].power && P.style !== 'arp' ? powerNotes(ch) : padNotes(ch);
    const g = Math.sqrt(3 / n.length);   // four or five notes are no louder than three
    const changes = splitAt(mod(bar, S.roots.length)), next = changes.find(c => c[0] > pos);
    if (P.style === 'sustain') { if (pos === 0 || changes.some(c => c[0] === pos)) n.forEach(m => Snd.note(v, 'pad', t, m, 0.9 * g, ((next ? next[0] : M) - pos) * d * 0.98)); }
    else if (P.style === 'pulse') { if (pos % 2 === 0) n.forEach(m => Snd.note(short, 'pad', t, m, (pos % beatOf() === 0 ? 0.8 : 0.6) * g, d * 1.5)); }
    else if (P.style === 'stabs') { if (pos % 4 === 2) n.forEach(m => Snd.note(short, 'pad', t, m, 0.8 * g, d * 1.2)); }
    else if (P.style === 'arp') { const seq = [...n, n[0] + 12, ...n.slice(1).reverse()]; Snd.note(v === 'pad' ? 'pluck' : v, 'pad', t, seq[pos % seq.length] + 12, 0.5, d * 1.4); }
  }

  // recorded sounds are fetched when the song first uses them
  const want = () => Sampler.want([S.lead.voice, S.bass.voice, S.pad.voice], S.drums.rows.map(r => r.snd));
  let startNo = 0, starting = false;
  async function play() {
    const ctx = Snd.init();
    if (!ctx) { status('This browser cannot play Web Audio.'); return; }
    const r = Snd.resume(); applyMix();
    playing = true; gt = 0; q = []; recent = []; updPlay(); melNav();
    const no = ++startNo, wait = want();
    if (wait.length) {   // load the recordings first, so the song starts with the right sounds (a short wait at most)
      starting = true; await Promise.race([Promise.all(wait), new Promise(ok => setTimeout(ok, 2500))]);
      if (no !== startNo || !playing) return;
    }
    starting = false; nextT = ctx.currentTime + 0.08;
    timer(true);
    try { await r; } catch (_) {}
    sched();
  }
  function stop() { playing = false; starting = false; melPin = false; timer(false); q = []; rise = null; clearPh(); updPlay(); $('pos').textContent = 'Stopped'; paintChordView(); melNav(); }
  const toggle = () => (playing ? stop() : play());
  function applyMix() {
    if (!Snd.ctx) return;
    Snd.setVol('out', S.vol * 0.9); Snd.setVol('lead', S.lead.vol); Snd.setVol('echo', S.lead.vol); Snd.setVol('bass', S.bass.vol * 1.1);
    Snd.setVol('pad', S.pad.level); Snd.setVol('drums', S.drums.level); Snd.setTempoFx(S.bpm);
  }
  function preview(lane, r) {
    const ctx = Snd.init(); if (!ctx) return;
    Snd.resume(); applyMix();
    const t = ctx.currentTime + 0.01, ch = chord(shownBar(), shownPos());
    if (lane === 'lead') Snd.note(S.lead.voice, 'lead', t, leadMidi(r, ch), 0.8, 0.3);
    else if (lane === 'bass') Snd.note(S.bass.voice, 'bass', t, bassMidi(r, ch), 0.85, 0.35);
    else hitAt(S.drums.rows[r], t, 0.7);
  }

  /* ================= generators ================= */
  // "My version" is the part as you last had it. A copy is kept (saved with the song) only while Evolve has changed
  // it; editing the part yourself makes what you see your version. "Back to my version" puts the copy back.
  const mineLead = () => S.lead.mine || (S.lead.mine = S.lead.g.map(r => r.slice()));
  const notesAt = s => { const o = []; for (let r = 0; r < S.lead.g.length; r++) if (S.lead.g[r][s]) o.push(r); return o; };
  const count = g => g.reduce((a, r) => a + r.filter(v => v === 1).length, 0);   // notes, however long each is held
  // how many squares the note starting at step s of a row fills
  const reach = (row, s) => { let n = 1; while (s + n < S.lead.len && row[s + n] === 2) n++; return n; };
  function evolveLead() {
    const L = S.lead, home = mineLead();
    const tail = (g, i) => i < L.len && g.some(row => row[i] === 2);   // step i is inside a long note
    const diffs = []; for (let s = 0; s < L.len; s++) for (let r = 0; r < L.g.length; r++) if (L.g[r][s] !== home[r][s]) { diffs.push(s); break; }
    if (diffs.length && rnd() < diffs.length * 0.3) {   // pull back home, the whole of a long note at once
      let a = pick(diffs), b = a;
      while (a > 0 && (tail(L.g, a) || tail(home, a))) a--;
      while (tail(L.g, b + 1) || tail(home, b + 1)) b++;
      L.g.forEach((row, r) => { for (let s = a; s <= b; s++) row[s] = home[r][s] || 0; mend(row); });
      return;
    }
    let cand = [...Array(L.len).keys()].filter(i => i % beatOf() && !tail(L.g, i)), only = false;   // off the beat, not inside a long note
    if (!cand.length) { cand = [...Array(L.len).keys()].filter(i => !tail(L.g, i) && notesAt(i).length); only = true; }   // long notes fill every gap: one of them moves a step
    if (!cand.length) return;
    const s = pick(cand), here = notesAt(s), x = only ? 0 : rnd(), dens = count(L.g) - count(home);
    if (here.length && x < 0.5) {   // stepwise only, onto a note of the scale; a long note moves whole, if there is room
      const r0 = here[0], o = order('lead').filter(r => r === r0 || !alt(r)), nr = o[clamp(o.indexOf(r0) + (rnd() < 0.5 ? 1 : -1), 0, o.length - 1)], n = reach(L.g[r0], s);
      if (nr === r0 || (n > 1 && L.g[nr].slice(s, s + n).some(Boolean))) return;
      for (let i = 0; i < n; i++) { L.g[nr][s + i] = i ? 2 : 1; L.g[r0][s + i] = 0; }
    } else if (x < 0.8) {
      if (!here.length && dens < 1) { const nb = notesAt(mod(s - 1, L.len)).concat(notesAt((s + 1) % L.len)).find(r => !alt(r)); if (nb != null) L.g[nb][s] = 1; }
      else if (here.length && dens > -1) here.forEach(r => { L.g[r].fill(0, s, s + reach(L.g[r], s)); });
    } else {
      const s2 = (s + 1) % L.len; if (tail(L.g, s2) || tail(L.g, s2 + 1)) return;   // swapping would cut a long note
      for (let r = 0; r < L.g.length; r++) { const tmp = L.g[r][s]; L.g[r][s] = L.g[r][s2]; L.g[r][s2] = tmp; }
    }
  }
  function evolveDrums() {
    const rows = S.drums.rows;
    const diffs = []; rows.forEach((r, ri) => { if (r.mine) r.c.forEach((v, s) => { if (s < r.len && v !== r.mine[s]) diffs.push([ri, s]); }); });
    if (diffs.length && rnd() < diffs.length * 0.25) { const [ri, s] = pick(diffs); rows[ri].c[s] = rows[ri].mine[s]; return; }
    const ri = pick([1, 2, 4]), r = rows[ri], cand = [...Array(r.len).keys()].filter(s => s % beatOf() && r.c[s] !== 2 && r.c[s] !== 1);
    if (!cand.length) return; const s = pick(cand);
    if (!r.mine) r.mine = r.c.slice();
    r.c[s] = r.c[s] ? 0 : 3; // add or remove a ghost note off the beat; anchors never move
  }
  // Compose writes drafts and keeps the one that sits best on your chords: chord notes on the beat, nothing a half step above one.
  // A melody longer than a bar gets a new bar where you are looking; the other bars are left alone.
  function compose() {
    const L = S.lead, M = S.meter, beat = beatOf(), cache = new Map(), plays = [], big = long(), len = big ? M : L.len;
    const gcd = (a, b) => (b ? gcd(b, a % b) : a), bars = S.roots.length * M, loop = L.len * L.div;
    const cycle = big ? M : Math.min(2048, bars / gcd(bars, loop) * loop);
    for (let g = 0; g < cycle; g++) {   // every time a step of the melody will be heard, and over which chord
      const a = big ? { s: g } : at(L.len, L.div, L.rot, g); if (!a) continue;
      const bar = mod(big ? melBar : Math.floor(g / M), S.roots.length), pos = g % M; if (pos % beat) continue;
      const key = bar + ':' + partAt(bar, pos);
      if (!cache.has(key)) cache.set(key, chord(bar, pos));
      plays.push({ s: a.s, ch: cache.get(key) });
    }
    const rub = (r, ch) => { const pc = mod(leadMidi(r, ch), 12); return ch.pcs.includes(pc) ? 0 : ch.pcs.includes(mod(pc - 1, 12)) ? 2 : 1; };   // 0 chord note, 2 clash
    const judge = g => {
      let clash = 0, hit = 0, all = 0;
      for (const p of plays) for (let r = 0; r < g.length; r++) if (g[r][p.s]) { const x = rub(r, p.ch); all++; if (!x) hit++; else if (x === 2) clash++; }
      return { clash, share: all ? hit / all : 1 };
    };
    const better = (a, b) => a.clash < b.clash || (a.clash === b.clash && a.share > b.share);
    let best = null, top = null;
    for (let k = 0; k < 60; k++) {
      const g = draft(len), v = judge(g);
      if (!best || better(v, best)) { best = v; top = g; }
      if (!v.clash && v.share >= 0.85) break;
    }
    if (best.clash) {   // move what still clashes on a beat to a neighbouring row; the first and last notes stay
      const o = order('lead'), used = [...Array(len).keys()].filter(x => top.some(row => row[x]));
      for (const x of used.slice(1, -1)) {
        const r = top.findIndex(row => row[x]); if (!plays.some(p => p.s === x && rub(r, p.ch) === 2)) continue;
        for (const d of [1, -1, 2, -2]) {
          const nr = o[o.indexOf(r) + d]; if (nr === undefined) continue;
          top[r][x] = 0; top[nr][x] = 1;
          const v = judge(top); if (better(v, best)) { best = v; break; }
          top[nr][x] = 0; top[r][x] = 1;
        }
      }
    }
    const phrases = len >= 8 && !(S.waltz && Math.floor(len / 2) % beat) ? 2 : 1;
    if (!big) { L.g = top; delete L.mine; } else writeBar(top);
    return phrases;
  }
  // put a one-bar pattern into the bar on screen
  function writeBar(bar) {
    const L = S.lead, M = S.meter, from = melBar * M;
    L.g.forEach((row, r) => { for (let i = 0; i < M; i++) row[from + i] = bar[r][i]; if (row[from + M] === 2) row[from + M] = 0; mend(row); });
    delete L.mine;
  }
  // One draft: motif plus varied answer. Mostly steps, gravity toward the middle, leaps filled back in, phrase ends on 5th then tonic.
  function draft(len) {
    const s = semis(), n = s.length, L = S.lead, sc = T.SC[S.scale], avoid = new Set(sc.avoid), beat = beatOf();
    const triad = [...Array(n).keys()].filter(d => [0, 3, 4, 7].includes(s[d])); if (!triad.length) triad.push(0);
    const fifth = s.indexOf(7) >= 0 ? s.indexOf(7) : Math.min(2, n - 1);
    const center = LOW + ROWS / 2 - 1, SG = 0.7 * n, W = [0.10, 0.26, 0.12, 0.04, 0.02, 0.01];
    const inRange = d => d >= LOW && d < LOW + ROWS;
    function nextDeg(prev, st, lastD) {
      const c = []; let tot = 0;
      for (let D = -5; D <= 5; D++) {
        const d = prev + D; if (!inRange(d)) continue;
        let w = W[Math.abs(D)];
        if (Math.abs(lastD) >= 3 && (Math.sign(D) === Math.sign(lastD) || Math.abs(D) > 2)) w *= 0.05; // gap fill after a leap
        w *= Math.exp(-((d - center) ** 2) / (2 * SG * SG)); // regression toward the middle
        if (st % beat === 0 && avoid.has(mod(d, n))) w *= 0.05;
        c.push([d, w]); tot += w;
      }
      let x = rnd() * tot; for (const [d, w] of c) { if ((x -= w) <= 0) return d; } return prev;
    }
    const near = (d, cands) => { let best = cands[0], bd = 99; cands.forEach(c => [-n, 0, n].forEach(o => { const v = c + o; if (inRange(v) && Math.abs(v - d) < bd) { bd = Math.abs(v - d); best = v; } })); return best; };
    // question and answer are two halves; in waltz time a half bar would cut a beat in two, so keep one phrase there
    const qa = len >= 8 && !(S.waltz && Math.floor(len / 2) % beat);
    const half = qa ? Math.floor(len / 2) : len;
    let mot, tries = 0;
    do {
      mot = Array(half).fill(null);
      let prev = pick(triad), lastD = 0, rep = 0;
      for (let st = 0; st < half; st++) {
        const p = st === 0 ? 1 : st % beat === 0 ? 0.9 : st % 2 === 0 ? 0.45 : 0.2;
        if (rnd() >= p) continue;
        let d = st === 0 ? prev : nextDeg(prev, st, lastD);
        if (d === prev && st > 0 && ++rep >= 2) d = nextDeg(prev, st, 3 * Math.sign(rnd() - 0.5)); else if (d !== prev) rep = 0;
        lastD = d - prev; prev = d; mot[st] = d;
      }
    } while (mot.filter(x => x != null).length < Math.min(3, half) && ++tries < 20);
    const last = arr => { for (let i = arr.length - 1; i >= 0; i--) if (arr[i] != null) return i; return -1; };
    const out = Array(len).fill(null);
    if (qa) {
      const qn = mot.slice(), li = last(qn); if (li >= 0) qn[li] = near(qn[li], [fifth, 1]); // the question ends open
      const an = mot.slice(), idx = an.map((d, i) => (d != null ? i : -1)).filter(i => i >= 0);
      if (idx.length > 2 && rnd() < 0.6) { const i = idx[idx.length - 2]; an[i] = clamp(an[i] + (rnd() < 0.5 ? -1 : 1), LOW, LOW + ROWS - 1); }
      const la = last(an); if (la >= 0) an[la] = near(an[la], [0]); // the answer comes home
      qn.forEach((d, i) => { out[i] = d; }); an.forEach((d, i) => { if (half + i < len) out[half + i] = d; });
    } else { mot.forEach((d, i) => { out[i] = d; }); const la = last(out); if (la >= 0) out[la] = near(out[la], [0]); }
    const g = grid(L.g.length); out.forEach((d, s) => { if (d != null) g[d - LOW][s] = 1; });
    return g;
  }
  function randomNotes() {
    const L = S.lead, big = long(), g = grid(L.g.length), len = big ? S.meter : L.len, rows = [...g.keys()].filter(r => !alt(r));   // notes of the scale only
    for (let s = 0; s < len; s++) { const p = s % beatOf() === 0 ? 0.85 : s % 2 === 0 ? 0.5 : 0.3; if (rnd() < p) g[pick(rows)][s] = 1; }
    if (big) writeBar(g); else { L.g = g; delete L.mine; }
  }
  // a genre pattern is made for one meter; the plain ones are laid out again for any
  const bassFits = p => !p.steps || (S.meter === p.steps && !!S.waltz === !!p.waltz);
  const meterOf = p => (p.waltz ? '3/4' : p.steps === 12 ? '12/8' : '4/4');
  function writeBass() {
    const t = T.BS[S.bass.tpl]; if (!t || !bassFits(t)) return;
    // rows the last pattern brought leave with it, and the ones this pattern needs come
    const own = S.bass.rows.filter(r => !S.bass.came.includes(r));
    S.bass.came = Object.keys(t.c).map(Number).filter(r => !own.includes(r)); S.bass.rows = own.concat(S.bass.came);
    S.bass.g = grid(MAX_BASS);
    // 12/8 squeezes the pattern into its 12 steps; waltz time keeps the first three beats of it
    for (const r in t.c) t.c[r].forEach(s => { const x = !t.steps && S.meter === 12 && !S.waltz ? Math.round(s * 12 / 16) : s; if (x < (S.waltz ? 12 : 16)) S.bass.g[r][x] = 1; });
  }
  let relayed = null, retimed = false, keptMoved = false, dropped = 0, heldLost = 0, shifted = 0, stayed = [];   // the last change of meter, so that switching straight back restores your notes
  const barsNow = () => S.roots.map((root, i) => JSON.stringify([root, S.quals[i], S.split[i] || null]));   // each bar’s chords
  // Each bar of chords has a number; one added or picked anew gets a new number, so nothing old comes back into it.
  // The numbers travel with Undo and Redo, so a bar that is put back is the same bar again.
  let barIds = [], savedIds = [], undoIds = [], redoIds = [], lastId = 0;
  function numberBars() { barIds.length = Math.min(barIds.length, S.roots.length); while (barIds.length < S.roots.length) barIds.push(++lastId); }
  // What you take away is gone (Undo brings it back): every row ends at step `keep`. Says whether that removed anything.
  function trim(L, keep) {
    const had = [L.g, L.mine].some(g => g && g.some(row => row.slice(keep).some(Boolean)));
    [L.g, L.mine].forEach(g => g && g.forEach((row, i) => { g[i] = mend(Array.from({ length: Math.max(16, keep) }, (_, k) => (k < keep && row[k]) || 0)); }));
    return had;
  }
  // One melody, from bars of `old` steps to bars of `m`. A melody of several bars is laid out again for the new beats;
  // one bar keeps its steps, as you see them. Says how many notes did not fit, and whether any moved.
  function moveLane(L, old, m) {
    if (m === old || L.len <= 16) return { lost: 0, held: 0, moved: false };
    const places = (g, w) => new Set((g || []).flatMap((row, y) => row.reduce((a, v, i) => (v === 1 ? a.concat(`${y} ${Math.floor(i / w)} ${i % w}`) : a), [])));
    const was = places(L.g, old), held = places(L.mine, old); relay(L, old, m); const now = places(L.g, m);
    const fewer = (a, b) => Math.max(0, a.size - b.size);   // lost on the grid, and lost from “Back to my version”
    return { lost: fewer(was, now), held: fewer(held, places(L.mine, m)), moved: [...now].some(k => !was.has(k)) };
  }
  function setMeter(m, waltz) {
    const was = S.waltz, old = S.meter;
    const from = old === 12 && was ? 34 : old, to = m === 12 && waltz ? 34 : m;   // 34 is waltz time
    const adj = l => (m === 12 && l === 16 ? 12 : m === 16 && l === 12 ? 16 : l);
    const snap = L => (L ? [L.g, L.mine && JSON.stringify(L.mine) !== JSON.stringify(L.g) ? L.mine : null, L.len] : null);
    const tune = turned => JSON.stringify(turned ? [snap(S.lead.old), snap(S.lead)] : [snap(S.lead), snap(S.lead.old)]);
    const loops = () => [S.bass.len].concat(S.drums.rows.map(r => r.len));
    dropped = 0; heldLost = 0; shifted = 0; retimed = false; keptMoved = false; stayed = [];
    const back = from !== to && relayed && relayed.from === to && relayed.to === from;
    const turned = back && !!S.lead.old && relayed.after !== tune() && relayed.after === tune(true);   // swapped since
    if (back && (turned || relayed.after === tune())) {
      const [main, kept] = JSON.parse(relayed.before), now = loops();
      const put = (L, [g, mine, len]) => { Object.assign(L, { g, len }); if (mine) L.mine = mine; else delete L.mine; };
      put(S.lead, turned ? kept : main); if (kept && S.lead.old) put(S.lead.old, turned ? main : kept);
      const same = barsNow().map((x, i) => x === relayed.bars[i] && barIds[i] === relayed.ids[i]), beats = h => (h ? h.x.map(c => c[0]) : []);
      dropped = moveChords(old, m, waltz, same);
      same.forEach((y, i) => { if (y) S.split[i] = JSON.parse(relayed.were[i]); });
      S.split = S.split.some(Boolean) ? S.roots.map((_, i) => S.split[i] || null) : [];
      // the bars where a mid-bar chord is no longer on the beat it had
      stayed = relayed.were.slice(0, S.roots.length).map((w, i) => (beats(JSON.parse(w)).some(t => !beats(S.split[i]).includes(t)) ? i + 1 : 0)).filter(Boolean);
      // a loop length goes back too, unless something has set it since: then it only follows the bar
      const lens = now.map((l, i) => (l === relayed.left[i] ? relayed.loops[i] : adj(l)));
      S.bass.len = lens[0]; S.drums.rows.forEach((r, i) => { r.len = lens[i + 1]; });
      relayed = null; S.meter = m; S.waltz = m === 12 && !!waltz;
    } else {
      const before = from !== to ? tune() : null, were = S.roots.map((_, i) => JSON.stringify(S.split[i] || null)), lens = loops(), K = S.lead.old;
      if (from !== to) {
        const gone = moveChords(old, m, waltz);
        const mine = moveLane(S.lead, old, m), kept = K ? moveLane(K, K.meter, m) : { lost: 0, held: 0, moved: false };
        dropped = gone + mine.lost + kept.lost; heldLost = mine.held + kept.held;
        retimed = mine.moved; keptMoved = kept.moved;
      }
      S.meter = m; S.waltz = m === 12 && !!waltz;
      [S.lead, K].forEach(L => { if (L && L.len <= 16) L.len = adj(L.len); });
      S.bass.len = adj(S.bass.len); S.drums.rows.forEach(r => { r.len = adj(r.len); });
      if (from !== to) relayed = { from, to, before, after: tune(), were, bars: barsNow(), ids: barIds.slice(), loops: lens, left: loops() };
    }
    if (S.lead.old) Object.assign(S.lead.old, { meter: S.meter, waltz: S.waltz });
    if (S.waltz !== was) writeBass();   // a bass pattern you picked is laid out again for the new beats; your own stays
  }
  // mid-bar chord changes keep their place in the bar, on a beat or half beat that the chord picker offers
  function moveChords(old, m, waltz, skip = []) {
    const beat = m === 12 && !waltz ? 3 : 4, half = beat === 4 ? 2 : beat; let gone = 0;
    S.split.forEach((h, i) => {
      if (!h || skip[i]) return;
      const seen = new Set([0]);
      h.x = h.x.filter(c => {
        if (c[0] >= old) return false;
        const exact = c[0] * m / old, to = Math.round(exact / half) * half;
        if (to >= m || seen.has(to)) { gone++; return false; }
        if (to !== exact) shifted++;
        seen.add(to); c[0] = to; return true;
      });
      if (!h.x.length) S.split[i] = null;   // a bar with no change left has no entry, as a saved song loads it
    });
    if (!S.split.some(Boolean)) S.split = [];
    return gone;
  }
  function relay(L, old, m) {
    const bars = Math.ceil(L.len / old), move = row => {
      const out = Array(Math.max(16, bars * m)).fill(0), tails = [];
      for (let b = 0; b < bars; b++) for (let i = 0; i < old; i++) {
        if (row[b * old + i] !== 1) continue;
        let held = 1; while (i + held < old && row[b * old + i + held] === 2) held++;
        const to = Math.round(i * m / old);
        if (to >= m || out[b * m + to]) continue;
        out[b * m + to] = 1; tails.push([b * m + to, Math.max(1, Math.round(held * m / old)), (b + 1) * m]);
      }
      // every start is down first, so that a long note never covers the note after it
      tails.forEach(([from, size, end]) => { for (let k = 1; k < size && from + k < end && !out[from + k]; k++) out[from + k] = 2; });
      return out;
    };
    L.g = L.g.map(move); if (L.mine) L.mine = L.mine.map(move);
    L.len = L.len % old === 0 ? L.len / old * m : bars * m;
  }
  function applyGroove(id, withTempo) {
    const g = T.GR[id]; if (!g) return;
    dropped = 0; heldLost = 0; shifted = 0; retimed = false; keptMoved = false; stayed = []; volsBack = 0;
    const quiet = id === 'none' && S.waltz;   // no drums is no reason to leave waltz time
    const n = quiet ? 12 : g.steps || 16, waltz = quiet || !!g.waltz; S.drums.groove = id; beatSeen = null;
    S.drums.rows.forEach(row => {
      if (!DRS[row.id]) return;                        // a row you added keeps its own pattern
      delete row.mine;
      row.c = T.parseRow(g[row.id] || ''); row.len = n; row.rot = (g.rot && g.rot[row.id]) || 0; row.chance = 100; row.mute = false;
      giveSound(row, (g.snd && g.snd[row.id]) || DRS[row.id]);
    });
    S.drums.fill = g.fill !== false;
    if (withTempo) {
      if (g.bpm) { S.bpm = g.bpm; S.swing = g.swing; }
      if (n === 12 && (S.meter !== 12 || S.waltz !== waltz)) setMeter(12, waltz); else if (n === 16 && S.meter === 12) setMeter(16);
    }
    if (relayed) S.drums.rows.forEach((row, i) => { if (DRS[row.id]) relayed.left[i + 1] = null; });   // these rows are the beat's now
  }
  // Every song, carol or not, is written into the same controls and grids by this one function.
  function applyScene(id) {
    const sc = T.SN[id]; if (!sc) return;
    // rows you added stay, empty; rows the last song added for its own notes leave with it
    const keepVol = S.vol, mix = { lead: S.lead.vol, bass: S.bass.vol, pad: S.pad.level, drums: S.drums.level, rows: S.drums.rows.map(r => [r.snd, r.level]) }, added = { x: S.lead.x.filter(v => !S.lead.sx.includes(v)), bass: S.bass.rows.filter(r => !S.bass.came.includes(r)), drums: S.drums.rows.slice(5).map(r => r.snd) };
    S = blank(); S.vol = keepVol;
    const M = sc.meter || 16, L = sc.lead || {}, B = sc.bass || {}, len = L.len || M, melody = L.melody || [];
    const inGrid = v => Number.isInteger(v) && v >= LOW && v < LOW + ROWS;
    const need = [...new Set(melody.map(n => n[1]))].filter(v => !inGrid(v) && !added.x.includes(v));
    S.lead.x = added.x.concat(need); S.lead.sx = need;
    S.lead.g = grid(ROWS + S.lead.x.length, Math.max(16, len)); S.bass.rows = added.bass;
    added.drums.forEach((snd, i) => S.drums.rows.push(newDrum(5 + i, snd, M)));
    Object.assign(S, { bpm: sc.bpm, swing: sc.swing, key: sc.key, scale: sc.scale, meter: M, waltz: !!sc.waltz });
    if (sc.chords) setChords(sc); else if (sc.gprog) useProg(sc.gprog); else useBasics(sc.prog);
    applyGroove(sc.groove, false);
    if (sc.fill === false) S.drums.fill = false;
    Object.assign(S.lead, { voice: L.voice || 'pluck', len, div: L.div || 1, rot: L.rot || 0, part: L.part || 0, inter: !!L.inter, mute: !!L.mute });
    (L.notes || []).forEach((d, s) => { if (d != null && d - LOW >= 0 && d - LOW < ROWS) S.lead.g[d - LOW][s] = 1; });
    melody.forEach(([s, v, held]) => { const row = S.lead.g[inGrid(v) ? v - LOW : ROWS + S.lead.x.indexOf(v)]; row[s] = 1; for (let i = 1; i < held; i++) row[s + i] = 2; });
    Object.assign(S.bass, { voice: B.voice || 'sub', len: B.len || M, div: B.div || 1, mute: !!B.mute });
    if (B.cells) { S.bass.tpl = 'custom'; for (const r in B.cells) { if (!S.bass.rows.includes(+r)) { S.bass.rows.push(+r); S.bass.came.push(+r); } B.cells[r].forEach(s => { S.bass.g[r][s] = 1; }); } } else { S.bass.tpl = B.tpl || 'rootfifth'; writeBass(); }
    Object.assign(S.pad, sc.pad || {});
    if (sc.follow === false) S.follow = false;
    if (sc.drumLens) for (const k in sc.drumLens) { const row = S.drums.rows.find(r => r.id === k); if (row) row.len = sc.drumLens[k]; }
    if (sc.chords) { S.drums.rows.forEach(r => { r.len = M; }); S.from = sc.id; }
    // the volumes you set stay as they are
    S.lead.vol = mix.lead; S.bass.vol = mix.bass; S.pad.level = mix.pad; S.drums.level = mix.drums;
    S.drums.rows.forEach((r, i) => { const was = mix.rows[i]; if (was && was[0] === r.snd) r.level = was[1]; });   // a row's volume stays while it keeps its sound
    volsBack = S.drums.rows.filter((r, i) => mix.rows[i] && mix.rows[i][1] !== 1 && mix.rows[i][0] !== r.snd).length;
  }
  // a song that lists its own chords: [step, root, kind, note after the slash] for each chord of each bar
  function setChords(sc) {
    const q = h => h[2] + (h[3] == null ? '' : '/' + mod(h[3], 12));
    S.roots = sc.chords.map(bar => mod(bar[0][1], 12)); S.quals = sc.chords.map(bar => q(bar[0]));
    const later = sc.chords.map((bar, i) => (bar.length > 1 ? { r: S.roots[i], q: S.quals[i], x: bar.slice(1).map(h => [h[0], mod(h[1], 12), q(h)]) } : null));
    S.split = later.some(Boolean) ? later : []; barIds = [];
    Object.assign(S, { genre: sc.genre, progId: 'custom', mode: sc.mode, home: 0 });
  }
  function fillCarols() {
    $('carols').hidden = !SONGS.length;
    $('carols').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', S.from === b.dataset.carol ? 'true' : 'false'));
    $('barDn').disabled = S.roots.length <= 1;
  }
  function surprise() {
    const sc = pick(T.SCALES.filter(s => s.safe >= 4));
    S.scale = sc.id; S.key = Math.floor(rnd() * 12);
    // rows the last song added for its own notes leave with it, as when you load a scene
    S.lead.g = S.lead.g.filter((_, r) => r < ROWS || !S.lead.sx.includes(S.lead.x[r - ROWS]));
    S.lead.x = S.lead.x.filter(v => !S.lead.sx.includes(v)); S.lead.sx = []; S.from = ''; delete S.lead.mine; delete S.lead.old;
    S.genre = 'basics';
    useBasics(rnd() < 0.6 ? T.DEF_PROG[sc.id] : pick(['epic', 'axis', 'sway', 'drone', 'andal', 'royal']));
    applyGroove(pick(['night', 'boombap', 'lofi', 'afrobeat', 'amen', 'house', 'dembow', 'bossa', 'son32']), true);
    S.lead.voice = pick(ids(T.OWN.lead)); S.lead.len = pick([16, 16, 16, 12, 14]); S.lead.div = 1; S.lead.rot = 0; S.lead.part = pick([0, 0, 1, 3]); S.lead.inter = false;
    S.bass.voice = pick(['sub', 'sub', 'acid']); S.bass.tpl = pick(T.BASS.filter(b => !b.genre && b.id !== 'drone')).id; S.bass.len = S.meter; S.bass.div = 1; S.bass.rot = 0; writeBass();
    S.pad.style = pick(['sustain', 'sustain', 'pulse', 'stabs', 'arp']); S.pad.voice = pick(ids(T.OWN.pad));
    S.lead.mute = S.bass.mute = S.pad.mute = S.drums.mute = false;
    compose();
    return `${T.KEYS[S.key]} ${sc.name.toLowerCase()}, ${T.GR[S.drums.groove].name.toLowerCase()} groove${S.lead.part ? ', with the Pärt bell voice' : ''}`;
  }

  /* ================= history ================= */
  let undoS = [], redoS = [], saved = '';
  function persist() { try { localStorage.setItem('endless.v1', saved); } catch (_) {} }
  // one mid-bar entry per bar, or none: the shape a saved song loads back as, so Undo can always step past it
  function tidy() {
    if (S.split.length) { const x = S.roots.map((_, i) => S.split[i] || null); S.split = x.some(Boolean) ? x : []; }
    if (S.lead.mine && JSON.stringify(S.lead.mine) === JSON.stringify(S.lead.g)) delete S.lead.mine;
    S.drums.rows.forEach(r => { if (r.mine && r.mine.join() === r.c.join()) delete r.mine; });
  }
  function commit() {
    tidy();
    const j = JSON.stringify(S), ids = barIds.slice(); if (j === saved) { savedIds = ids; return; }
    undoS.push(saved); undoIds.push(savedIds);
    redoS = []; redoIds = []; saved = j; savedIds = ids; persist(); updUndo(); shareNow();
  }
  function restore(j, ids) { S = fix(JSON.parse(j)); barIds = ids.slice(); note(''); refresh(); persist(); updUndo(); shareNow(); }
  function undo() {
    const j = JSON.stringify(S);
    if (j !== saved) { redoS.push(j); redoIds.push(barIds.slice()); restore(saved, savedIds); status('Undone'); return; } // first undo removes changes Evolve made
    if (!undoS.length) return;
    redoS.push(saved); redoIds.push(savedIds); saved = undoS.pop(); savedIds = undoIds.pop(); restore(saved, savedIds); status('Undone');
  }
  function redo() {
    if (!redoS.length) return;
    undoS.push(saved); undoIds.push(savedIds); saved = redoS.pop(); savedIds = redoIds.pop(); restore(saved, savedIds); status('Redone');
  }
  function updUndo() { $('undo').disabled = !undoS.length && JSON.stringify(S) === saved; $('redo').disabled = !redoS.length; }

  /* ================= grids ================= */
  const cells = { lead: [], bass: [], drums: [] }, rl = { lead: [], bass: [], drums: [] };
  // A melody longer than 16 steps is shown one bar at a time: the bar being played, or the one you chose.
  let melBar = 0, melPin = false, longNotes = false;
  const long = () => S.lead.len > 16;
  const melBars = () => Math.ceil(S.lead.len / S.meter);
  const barSaid = () => (long() ? ` in bar ${melBar + 1}` : '');
  const base = lane => (lane === 'lead' && long() ? melBar * S.meter : 0);   // the step in the first column
  function melNav() {
    const on = long(); $('melNav').hidden = !on;
    if (!on) return;
    $('melWhere').textContent = `Bar ${melBar + 1} of ${melBars()}`;
    $('melFollow').hidden = !(playing && melPin);
  }
  function showBar(i) { melBar = mod(i, melBars()); paintLane('lead'); labelLead(); melNav(); }
  function goBar(i) {   // you choose the bar; while the song plays the grid stays there until "Follow the song"
    if (!long()) return;
    showBar(i); if (playing) melPin = true; else peekBar = mod(melBar, S.roots.length);
    paintChordView(); melNav();
  }
  const shape = {}, shapeOf = lane => (lane === 'lead' ? S.lead.x.join() : lane === 'bass' ? S.bass.rows.join() : String(nRows(lane)));
  function buildGrid(lane) {
    const el = $('G-' + lane), o = order(lane); let h = '';
    if (lane === 'lead') h = '<span class="bl">Bell</span>' + Array.from({ length: 16 }, (_, s) => `<span class="bc ${s < 8 ? 'h1' : 'h2'}"></span>`).join('');
    for (const r of o) {
      h += `<button type="button" class="rl" data-l="${lane}" data-r="${r}"></button>`;
      for (let s = 0; s < 16; s++) h += `<button type="button" class="c ${s < 8 ? 'h1' : 'h2'}" data-l="${lane}" data-r="${r}" data-s="${s}" data-v="0" tabindex="-1" aria-pressed="false"></button>`;
    }
    el.innerHTML = h;
    cells[lane] = []; rl[lane] = []; o.forEach(r => { cells[lane][r] = []; });
    el.querySelectorAll('.c').forEach(c => { cells[lane][+c.dataset.r][+c.dataset.s] = c; });
    el.querySelectorAll('.rl').forEach(b => { rl[lane][+b.dataset.r] = b; });
    if (lane === 'lead') bells = [...el.querySelectorAll('.bc')];
    cells[lane][o[0]][0].tabIndex = 0;
    shape[lane] = shapeOf(lane);
  }
  function makeGrid(lane) {
    const el = $('G-' + lane);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('click', onClick);
    el.addEventListener('keydown', onGridKey);
    buildGrid(lane);
  }
  function syncRows() {
    ['lead', 'bass', 'drums'].forEach(lane => {
      if (shape[lane] === shapeOf(lane)) return;
      buildGrid(lane); if (lane === 'drums') ph.drums = []; else ph[lane] = -1;
    });
    if (selRow >= S.drums.rows.length) selectRow(S.drums.rows.length - 1);
    syncDel('lead'); syncDel('bass');
    document.querySelectorAll('[data-add]').forEach(b => {
      const l = b.dataset.add, up = b.dataset.dir === '1';
      b.disabled = l === 'bass' ? nextBass() === undefined : l === 'drums' ? nRows(l) >= MAX_DRUMS : nextLead(up ? 1 : -1) === null;
      b.textContent = b.disabled ? 'No more rows' : l === 'drums' ? '+ Add row' : l === 'lead' ? (up ? '+ Higher note' : '+ Lower note')
        : nextBass() === 4 ? '+ Add low note' : `+ Add ${BASS_NAMES[nextBass()]}`;
    });
  }
  const nextBass = () => BASS_ADD.find(r => !S.bass.rows.includes(r));
  // the next scale note above the top row or below the bottom row; null once it would pass E6 or A2
  function nextLead(dir) {
    const codes = S.lead.g.map((_, r) => code(r)).filter(Number.isInteger), d = dir > 0 ? Math.max(...codes) + 1 : Math.min(...codes) - 1;
    if (dir > 0 ? d >= LOW + ROWS + MAX_UP : d < LOW - MAX_DOWN) return null;
    const m = T.degMidi(d, semis(), S.key);
    return (dir > 0 ? m > TOP_MIDI : m < BOTTOM_MIDI) ? null : d;
  }
  const rowName = (lane, r) => (lane === 'lead' ? (rl.lead[r] && rl.lead[r].textContent) || T.midiName(T.degMidi(deg(r), semis(), S.key), S.key) : lane === 'bass' ? BASS_NAMES[r] : sndName(S.drums.rows[r].snd));
  // the row a Remove button takes: the highest or lowest added note, the last bass row, or the added drum row being edited
  function delRow(lane, dir) {
    if (lane === 'bass') return S.bass.rows.length > 3 ? S.bass.rows[S.bass.rows.length - 1] : -1;
    if (lane === 'drums') return selRow >= 5 && selRow < nRows(lane) ? selRow : -1;
    let best = -1;
    for (let r = ROWS; r < nRows(lane); r++) if (!alt(r) && (dir > 0 ? code(r) > LOW : code(r) < LOW) && (best < 0 || (code(r) - code(best)) * dir > 0)) best = r;
    return best;
  }
  function syncDel(lane) {
    document.querySelectorAll(`[data-del="${lane}"]`).forEach(b => { const r = delRow(lane, +b.dataset.dir); b.hidden = r < 0; if (r >= 0) b.textContent = `Remove ${rowName(lane, r)}`; });
  }
  function addRow(lane, dir, step) {
    let r;
    if (lane === 'lead') {
      const d = step === undefined ? nextLead(dir) : step; if (d === null) return;
      S.lead.x.push(d); r = S.lead.g.push(Array(S.lead.g[0].length).fill(0)) - 1;
      if (S.lead.mine) S.lead.mine.push(Array(S.lead.g[0].length).fill(0));
    } else if (lane === 'bass') {
      r = nextBass(); if (r === undefined) return;
      S.bass.rows.push(r); S.bass.g[r] = Array(16).fill(0);
      status(`Added a bass row: ${BASS_NAMES[r]}`);
    } else {
      const rows = S.drums.rows, used = new Set(rows.map(r => r.snd));
      const snd = ['clap', 'cowbell', 'clave', 'conga', 'snareclap', 'kenong', 'kempul', 'gong'].find(x => !used.has(x)) || 'clap';
      r = selRow = rows.push(newDrum(rows.length, snd, S.meter)) - 1;
      status(`Added a row: ${sndName(snd)}. Change its sound below.`);
    }
    refresh(); if (lane === 'drums') selectRow(r); commit();
    if (lane === 'lead') status(`Added ${rowName(lane, r)}`);   // after refresh, so it names what the row shows
    const lab = rl[lane][r]; lab.classList.add('hit'); clearTimeout(lab.off); lab.off = setTimeout(() => lab.classList.remove('hit'), 1000);   // show which row is new
  }
  function removeRow(lane, dir) { const r = delRow(lane, dir); if (r >= 0) removeAt(lane, r); }
  function removeAt(lane, r) {
    const nm = rowName(lane, r);
    if (lane === 'lead') { const [gone] = S.lead.x.splice(r - ROWS, 1); S.lead.sx = S.lead.sx.filter(v => v !== gone); S.lead.g.splice(r, 1); if (S.lead.mine) S.lead.mine.splice(r, 1); }
    else if (lane === 'bass') { if (S.bass.g[r].includes(1)) S.bass.tpl = 'custom'; S.bass.rows = S.bass.rows.filter(t => t !== r); S.bass.came = S.bass.came.filter(t => t !== r); S.bass.g[r] = Array(16).fill(0); }
    else { S.drums.rows.splice(r, 1); S.drums.rows.forEach((row, i) => { if (i >= 5) row.id = 'x' + (i - 4); }); selRow = Math.min(r, S.drums.rows.length - 1); }
    refresh(); if (lane === 'drums') selectRow(selRow); commit(); status(`Removed ${nm}. Undo brings it back.`);
  }
  // Sharp and flat rows: any note outside your scale between the lowest and highest rows, so that everything a
  // carol (or anyone) puts on the grid is something you can add or take away yourself.
  function fillSharps() {
    const el = $('sharpRow'), s = semis(), k = S.key, off = S.follow ? chord(shownBar(), shownPos()).off : 0;
    const pitch = v => T.degMidi(Math.round(v) + off, s, k) + Math.round((v - Math.round(v)) * 4);
    const codes = S.lead.g.map((_, r) => code(r)), have = [...codes.keys()].filter(r => alt(r)).sort((p, q) => codes[q] - codes[p]);
    const seen = new Set(have.map(r => pitch(codes[r]))), add = [];
    for (let d = Math.floor(Math.min(...codes)); d <= Math.ceil(Math.max(...codes)); d++) for (const a of [1, -1]) {
      const v = d + a * 0.25, m = pitch(v);
      if (d < LOW - MAX_DOWN || d >= LOW + ROWS + MAX_UP || s.includes(mod(m - k, 12)) || seen.has(m) || codes.includes(v)) continue;
      seen.add(m); add.push([v, m, chordView ? T.spell(mod(m, 12), mod(k + S.home, 12)) + (Math.floor(m / 12) - 1) : T.midiName(m, k)]);
    }
    add.sort((p, q) => q[1] - p[1]);
    const h = '<option value="">♯ ♭ rows…</option>'
      + (add.length ? `<optgroup label="Add a row">${add.map(([v, , n]) => `<option value="a${v}">Add ${n}</option>`).join('')}</optgroup>` : '')
      + (have.length ? `<optgroup label="Remove a row">${have.map(r => `<option value="r${codes[r]}">Remove ${rowName('lead', r)}</option>`).join('')}</optgroup>` : '');
    el.hidden = !add.length && !have.length;
    if (el.dataset.h !== h && document.activeElement !== el) { el.dataset.h = h; el.innerHTML = h; }   // not while you are choosing
  }
  $('sharpRow').addEventListener('change', e => {
    const v = e.target.value; e.target.value = ''; e.target.blur(); if (!v) return;
    const step = +v.slice(1);
    if (v[0] === 'a') addRow('lead', 0, step); else { const r = S.lead.g.findIndex((_, i) => code(i) === step); if (r >= 0) removeAt('lead', r); }
  });
  // Adding or removing a row changes the height above a button: keep that button where the finger is.
  function keepStill(el, change) {
    const box = el.parentElement, top = el.getBoundingClientRect().top, boxTop = box.getBoundingClientRect().top;
    change();
    const d = el.hidden ? box.getBoundingClientRect().top - boxTop : el.getBoundingClientRect().top - top;
    if (d) scrollBy({ top: d, behavior: 'instant' });
  }
  document.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => keepStill(b, () => addRow(b.dataset.add, +b.dataset.dir))));
  document.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => keepStill(b, () => removeRow(b.dataset.del, +b.dataset.dir))));
  const lenOf = (lane, r) => (lane === 'drums' ? S.drums.rows[r].len : S[lane].len);
  const val = (lane, r, s) => (lane === 'drums' ? S.drums.rows[r].c[s] : S[lane].g[r][s]) || 0;
  const VN = ['', '', ', accent', ', ghost', ', roll'];
  // c is the column on screen; s = base(lane) + c is the step in the pattern
  function paintCell(lane, r, c) {
    const el = cells[lane][r][c], v = val(lane, r, base(lane) + c);
    if (el.dataset.v !== String(v)) {
      el.dataset.v = v; el.setAttribute('aria-pressed', v ? 'true' : 'false');
      if (lane === 'drums') el.setAttribute('aria-label', (el.dataset.base || '') + VN[v]);
    }
  }
  const put = (row, s, v) => { row[s] = v; if (!v) for (let i = s + 1; i < row.length && row[i] === 2; i++) row[i] = 0; };   // a note goes with its tail
  function setVal(lane, r, s, v) {
    if (lane === 'drums') { const row = S.drums.rows[r]; row.c[s] = v; delete row.mine; }
    else if (lane === 'lead') { put(S.lead.g[r], s, v); delete S.lead.mine; }
    else S.bass.g[r][s] = v ? 1 : 0;
    if (lane === 'drums') S.drums.groove = 'custom'; else if (lane === 'bass') S.bass.tpl = 'custom';
    for (let c = 0; c < 16; c++) paintCell(lane, r, c);
    if (lane === 'lead') labelBell();
  }
  // put a new note there; with "Long notes" on, a square to the right of a note stretches that note to it
  function putNote(lane, r, s) {
    if (lane === 'lead' && longNotes) {
      const first = long() ? s - s % S.meter : 0; let p = s - 1;
      while (p >= first && !S.lead.g[r][p]) p--;
      if (p >= first) { for (let i = p + 1; i <= s; i++) setVal(lane, r, i, 2); return; }
    }
    setVal(lane, r, s, 1);
  }
  function paintLane(lane) {
    const beat = beatOf();
    for (const r of order(lane)) {
      const len = lenOf(lane, r);
      if (lane === 'drums') rowLook(r);
      const off = c => (lane === 'lead' && long() ? c >= S.meter || base(lane) + c >= len : c >= len);
      for (let c = 0; c < 16; c++) { const el = cells[lane][r][c]; paintCell(lane, r, c); el.classList.toggle('x', off(c)); el.classList.toggle('b', c % beat === 0); }
    }
    if (lane === 'lead') labelBell();
    if (lane === 'drums') fillBeats(); else if (lane === 'bass') fillBass();
  }
  // struck through when silent; a small bar under the name when the row's volume is not 100%
  function rowLook(r) {
    const row = S.drums.rows[r], level = row.level ?? 1, el = rl.drums[r];
    el.classList.toggle('mut', row.mute || level === 0); el.classList.toggle('vv', level !== 1 && level > 0);
    el.style.setProperty('--lv', Math.max(0.15, Math.min(1, level / 1.5)));   // never so short that the row looks untouched
    el.title = level === 1 ? '' : `Volume ${Math.round(level * 100)}%`;
  }
  // a volume you set was for the sound that was there
  let volsBack = 0;
  const giveSound = (row, snd) => { if (row.snd !== snd) { if (row.level !== 1) volsBack++; row.level = 1; } row.snd = snd; };
  const volsSaid = () => (volsBack ? `${volsBack === 1 ? 'A drum row has a new sound and is' : `${volsBack} drum rows have new sounds and are`} back at volume 100%` : '');
  const sndName = id => (T.SOUNDS.find(x => x[0] === id) || [id, id])[1];
  const SHORT = { snareclap: 'Snr+clap', hat: 'Hat', open: 'Open hat', cowbell: 'Cowbell', rockkick: 'Ac kick', lofikick: 'Lofi kik', acsnare: 'Ac snare',
    ghost: 'Ghost', crossstick: 'X-stick', brush: 'Brush', brushstir: 'Stir', milsnare: 'Mil snr', trapsnare: 'Trap snr', lofisnare: 'Lofi snr', groupclap: 'Claps',
    snap: 'Snap', achat: 'Ac hat', acopen: 'Ac open', pedalhat: 'Ped hat', lofihat: 'Lofi hat', ride: 'Ride', ridebell: 'R. bell', crash: 'Crash', china: 'China',
    splash: 'Splash', swell: 'Swell', lotom: 'Floor', concertbass: 'Concert', boom: 'Impact', tamtam: 'Tam-tam', timpdrum: 'Timpani', congaopen: 'Conga op',
    congaslap: 'Conga sl', bongohi: 'Bongo hi', bongolo: 'Bongo lo', timbalehi: 'Timb hi', timbalelo: 'Timb lo', cajonlow: 'Cajon lo', cajonhi: 'Cajon sl',
    tambourine: 'Tamb', tambshake: 'Tamb shk', guirolong: 'Güiro lg', agogohi: 'Agogô hi', agogolo: 'Agogô lo', trianglemute: 'Tri mute', woodblock: 'Wood hi',
    woodblocklo: 'Wood lo', sleigh: 'Sleigh', belltree: 'Belltree', vibraslap: 'Vibslap', fingercym: 'Fing cym', whistle: 'Whistle', stomp: 'Stomp',
    kendanglow: 'Kend lo', kendanghigh: 'Kend hi', cengceng: 'Cengceng', siren: 'Siren', crackle: 'Crackle', scratch: 'Scratch' };
  const shortName = id => SHORT[id] || sndName(id);
  /* ---- "Show chord notes": only what you see, never what you hear ---- */
  let chordView = true; try { chordView = localStorage.getItem('endless.chordnotes') !== '0'; } catch (_) {}
  let curPos = 0, peekBar = 0, viewKey = '';
  const shownBar = () => mod(long() && melPin ? melBar : playing ? curBar : peekBar, S.roots.length);
  const shownPos = () => (playing && !melPin ? curPos : 0);
  let bells = [], heardStep = -1;
  // The chord under melody step u: in the loop now playing; while stopped, in the first loop that brings that step
  // over the chord you are looking at. A step that never meets it gets its first chord, and is marked "other".
  function bellChord(u) {
    const L = S.lead, M = S.meter, when = loop => (loop * L.len + mod(u - (L.rot ? Math.floor(loop / L.rot) : 0), L.len)) * L.div;
    const over = g => chord(Math.floor(g / M), g % M);
    if (playing && heardStep >= 0) return { ch: over(when(Math.floor(heardStep / L.div / L.len))) };
    const j = shownBar(), n = S.roots.length;
    for (let loop = 0; loop < 256; loop++) { const g = when(loop); if (mod(Math.floor(g / M), n) === j) return { ch: over(g) }; }
    return { ch: over(u * L.div), other: !long() };
  }
  function labelBell() {
    const L = S.lead; $('G-lead').classList.toggle('bell', !!L.part);
    if (!L.part) { $('bellNote').hidden = true; return; }
    bells.forEach((cell, i) => {
      const u = base('lead') + i, inLoop = u < L.len && (!long() || i < S.meter), names = []; let held = false;
      let other = false;
      if (inLoop) {
        const b = bellChord(u), ch = b.ch; other = !!b.other;
        L.g.forEach((row, r) => {
          if (row[u] === 1) { const m = bellMidi(r, u, ch); names.push(chordView ? T.spell(mod(m, 12), mod(S.key + S.home, 12)) + (Math.floor(m / 12) - 1) : T.midiName(m, S.key)); }
          else if (row[u] === 2) held = true;
        });
      }
      const text = names.join('\n');
      if (cell.textContent !== text) cell.textContent = text;
      cell.classList.toggle('on', !!text); cell.classList.toggle('held', !text && held); cell.classList.toggle('other', !!text && other);
      cell.title = text ? `Bell: ${names.join(' ')}${other ? ' (this step is never played over the chord shown)' : ''}` : '';
    });
    $('bellNote').hidden = !bells.some(c => c.classList.contains('other'));
  }
  // the melody row names and lights: with the view on they follow the chord of the bar shown
  function labelLead() {
    const s = semis(), k = S.key, ch = chord(shownBar(), shownPos()), root = chordView ? mod(k + ch.rs, 12) : -1;
    for (let r = 0; r < S.lead.g.length; r++) {
      const m = leadMidi(r, ch), pc = mod(m, 12), moved = m !== T.degMidi(deg(r), s, k) + alt(r);   // the note a tap on this row plays
      const nm = chordView || moved ? T.spell(pc, mod(k + S.home, 12)) + (Math.floor(m / 12) - 1) : T.midiName(m, k);
      const tonic = !chordView && !alt(r) && mod(deg(r), s.length) === 0, ct = chordView && ch.pcs.includes(pc), rt = ct && pc === root;
      const b = rl.lead[r];
      b.textContent = nm; b.classList.toggle('tn', tonic); b.classList.toggle('ct', ct); b.classList.toggle('rt', rt);
      b.setAttribute('aria-label', `${nm}${rt ? ', root of the chord' : ct ? ', note of the chord' : ''}: hear it, or tap it in while the song plays`);
      cells.lead[r].forEach((c, i) => { c.classList.toggle('tn', tonic); c.classList.toggle('ct', ct); c.classList.toggle('rt', rt); c.setAttribute('aria-label', `Melody ${nm}, ${long() ? `bar ${melBar + 1}, ` : ''}step ${i + 1}${val('lead', r, base('lead') + i) === 2 ? ', held' : ''}`); });
    }
    syncDel('lead'); fillSharps(); labelBell();
  }
  function paintChordView() {
    labelLead();
    const sh = shownBar();
    [...$('chips').children].forEach((c, i) => c.classList.toggle('peek', (chordView || S.follow) && !playing && i === sh));
    viewKey = '';
  }
  // under the chords: which chords bring in a note that your scale does not have
  function borrowLine() {
    const chips = $('chips').children, scale = new Set(semis().map(x => mod(S.key + x, 12))), home = mod(S.key + S.home, 12), found = new Map();   // note -> chords
    const P = S.pad, power = !P.mute && P.style !== 'off' && P.style !== 'arp' && I.by[P.voice] && I.by[P.voice].power;   // the guitar adds a fifth of its own
    for (let i = 0; i < S.roots.length; i++) {
      const here = [chord(i, 0)].concat(splitAt(i).map(c => chord(i, c[0])));
      let any = false;
      for (const c of here) {
        const out = [...new Set(c.pcs.concat(c.bass != null ? [c.bass] : [], power ? powerNotes(c).map(m => mod(m, 12)) : []))].filter(p => !scale.has(p));
        out.forEach(p => { const n = T.spell(p, home); if (!found.has(n)) found.set(n, new Set()); found.get(n).add(c.name); any = true; });
      }
      if (chips[i]) chips[i].classList.toggle('brw', chordView && any);
    }
    // the 6th, 7th and 2nd bass rows can leave the scale: only the notes they really sound, over one whole round of the loops
    const B = S.bass, M = S.meter, bars = S.roots.length, wild = [5, 6, 7].filter(r => B.g[r].slice(0, B.len).includes(1));
    if (wild.length && !B.mute && B.vol > 0) {
      const round = T.lcm(bars * M, B.len * B.div * (B.rot ? B.len * B.rot : 1)), met = new Set();
      for (let g = 0; g < round; g++) {
        const x = at(B.len, B.div, B.rot, g); if (!x) continue;
        const bar = Math.floor(g / M) % bars, pos = g % M;
        wild.forEach(r => {
          const key = `${r} ${bar} ${partAt(bar, pos)}`; if (!B.g[r][x.s] || met.has(key)) return; met.add(key);
          const p = mod(bassMidi(r, chord(bar, pos)), 12); if (scale.has(p)) return;
          const n = T.spell(p, home); if (!found.has(n)) found.set(n, new Set()); found.get(n).add('the bass');
        });
      }
    }
    S.lead.g.forEach((row, r) => {   // raised or lowered melody rows are outside the scale too
      if (!alt(r) || !row.slice(0, S.lead.len).includes(1)) return;
      const p = mod(T.degMidi(deg(r), semis(), S.key) + alt(r), 12); if (scale.has(p)) return;
      const n = T.spell(p, home); if (!found.has(n)) found.set(n, new Set()); found.get(n).add('the melody');
    });
    const el = $('borrow'), text = [...found].map(([note, names]) => `${note} (in ${[...names].join(', ')})`).join(' · ');
    el.hidden = !chordView || !text; el.textContent = text ? `Outside your scale: ${text}.` : '';
  }
  function labelLanes() {
    labelLead();
    S.bass.rows.forEach(r => {
      const nm = BASS_NAMES[r];
      rl.bass[r].textContent = nm; rl.bass[r].setAttribute('aria-label', `${nm}: hear it, or tap it in while the song plays`);
      cells.bass[r].forEach((c, i) => c.setAttribute('aria-label', `Bass ${nm.toLowerCase()}, step ${i + 1}`));
    });
    S.drums.rows.forEach((row, r) => {
      const nm = sndName(row.snd); rl.drums[r].textContent = shortName(row.snd); rl.drums[r].setAttribute('aria-label', `${nm}${row.level !== 1 ? `, volume ${Math.round(row.level * 100)}%` : ''}: edit the row, or tap it in while the song plays`); rowLook(r);
      rl.drums[r].classList.toggle('sel', r === selRow);
      cells.drums[r].forEach((c, i) => { c.dataset.base = `${nm}, step ${i + 1}`; c.setAttribute('aria-label', c.dataset.base + VN[row.c[i]]); });
    });
  }

  // Mouse and pen: press and drag to paint; the first cell decides add or erase. Touch: tap only, so the page can still scroll.
  let drag = null, lastMouse = 0;
  const cycleVal = (lane, v) => (lane === 'drums' ? ({ 1: 2, 2: 3, 3: 4, 4: 0 })[v] : 0);
  function onDown(e) {
    const lab = e.target.closest('.rl');
    if (lab) {                                          // while the song plays, a name writes its note: act on the way down
      lab.down = false;
      if (!playing || starting || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault(); lab.down = true;
      if (e.pointerType === 'mouse') { hit(lab); return; }
      // What is due now sounds at once (timing). The note is written when the finger lifts; if it slides away
      // instead, the sound is cut short and there is nothing to take back from the song.
      const id = e.pointerId, x = e.clientX, y = e.clientY, sel = selRow, song = S; let write = null, off = false;
      const hush = Snd.gate(() => { write = hit(lab, true); });
      const takeBack = () => { if (off) return; off = true; hush(); if (lab.dataset.l === 'drums') selectRow(sel); };
      const move = ev => { if (ev.pointerId === id && Math.hypot(ev.clientX - x, ev.clientY - y) > 16) takeBack(); };
      const end = ev => {
        if (ev.pointerId !== id) return;
        removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
        if (ev.type === 'pointercancel') takeBack(); else move(ev);
        if (!off && S === song) { hush.keep(); write(); }
      };
      addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
      return;
    }
    if (e.pointerType === 'touch' || e.button !== 0) return;
    const c = e.target.closest('.c'); if (!c) return;
    e.preventDefault(); lastMouse = Date.now();
    const lane = c.dataset.l, r = +c.dataset.r, s = base(lane) + +c.dataset.s, v = val(lane, r, s);
    drag = { lane, r, s, orig: v, mode: v ? 0 : 1, moved: false, last: c };
    if (!v) { putNote(lane, r, s); preview(lane, r); }
    rove(c);
    addEventListener('pointermove', onMove); addEventListener('pointerup', onUp, { once: true });
  }
  function onMove(e) {
    if (!drag) return;
    const el = document.elementFromPoint(e.clientX, e.clientY), c = el && el.closest && el.closest('.c');
    if (!c || c === drag.last || c.dataset.l !== drag.lane || c.classList.contains('x')) return;
    drag.last = c;
    const r = +c.dataset.r, s = base(drag.lane) + +c.dataset.s, stretching = longNotes && drag.lane === 'lead';
    if (!drag.moved) {
      drag.moved = true;
      if (!drag.mode && stretching && r === drag.r && s > drag.s) drag.mode = 1;   // pulling a note to the right stretches it
      else if (!drag.mode) setVal(drag.lane, drag.r, drag.s, 0);
    }
    if (stretching && drag.mode && r !== drag.r) return;
    const cur = val(drag.lane, r, s);
    if (drag.mode && !cur) { putNote(drag.lane, r, s); preview(drag.lane, r); } else if (!drag.mode && cur) setVal(drag.lane, r, s, 0);
  }
  function onUp() {
    removeEventListener('pointermove', onMove); if (!drag) return;
    const d = drag; drag = null; lastMouse = Date.now();
    if (!d.moved && d.orig) setVal(d.lane, d.r, d.s, cycleVal(d.lane, d.orig));
    edited(d.lane);
  }
  function onClick(e) {
    const lab = e.target.closest('.rl');
    if (lab) {
      if (lab.down && e.detail > 0) { lab.down = false; return; }       // the press already did it
      const lane = lab.dataset.l, r = +lab.dataset.r;
      if (playing && !starting) hit(lab); else { if (lane === 'drums') selectRow(r); preview(lane, r); }
      return;
    }
    const c = e.target.closest('.c'); if (!c || (e.detail !== 0 && Date.now() - lastMouse < 500)) return; // mouse already handled it; keyboard always counts
    const lane = c.dataset.l, r = +c.dataset.r, s = base(lane) + +c.dataset.s, v = val(lane, r, s);
    if (v) setVal(lane, r, s, cycleVal(lane, v)); else { putNote(lane, r, s); preview(lane, r); }
    rove(c); edited(lane);
  }
  function edited(lane) { if (lane === 'drums' || lane === 'bass') syncControls(); else borrowLine(); updateInfo(); commit(); }
  function rove(c) { const g = c.closest('.grid'); g.querySelectorAll('.c[tabindex="0"]').forEach(x => { x.tabIndex = -1; }); c.tabIndex = 0; }
  /* ================= tap along ================= */
  // The step of a track (running at 1/div speed) nearest to this moment, whether already booked or about to be.
  function nearestStep(div) {
    const heard = Snd.ctx.currentTime - (Snd.ctx.outputLatency || 0), d = stepDur(), g = Math.ceil(gt / div) * div;
    let best = { g, t: nextT + (g - gt) * d + swingAt(g, d) };
    for (const e of recent) if (e.g % div === 0 && Math.abs(e.t - heard) < Math.abs(best.t - heard)) best = e;
    return best;
  }
  function hit(lab, hold) {
    const lane = lab.dataset.l, r = +lab.dataset.r;
    lab.classList.add('hit'); clearTimeout(lab.off); lab.off = setTimeout(() => lab.classList.remove('hit'), 130);
    const later = tapIn(lane, r, hold);
    if (lane === 'drums') selectRow(r);
    return later;
  }
  // Writes a tapped note into its grid and makes sure you hear it. With `hold` (a finger that may still turn out to
  // be swiping) only the sound happens now, and the writing is returned to be done later.
  function tapIn(lane, r, hold) {
    const tr = lane === 'drums' ? S.drums.rows[r] : S[lane], div = lane === 'drums' ? 1 : tr.div;
    const k = nearestStep(div), s = at(tr.len, div, tr.rot, k.g).s, bar = Math.floor(k.g / S.meter);
    const layer = lane === 'drums' ? (r < 2 ? 'kick' : 'hat') : lane;
    const silent = S[lane].mute || tr.mute || (rise && bar - rise.bar < LAYER[layer]);    // the loop will not play it
    const fresh = lane === 'lead' ? val(lane, r, s) !== 1 : !val(lane, r, s);   // tapping during a held note starts a new one
    const write = () => {
      if (lane === 'lead' && long()) { melPin = false; showBar(Math.floor(s / S.meter)); }   // show the bar that was written
      if (fresh) { setVal(lane, r, s, 1); edited(lane); }
    };
    const sound = () => {
      const t = Math.max(k.t, Snd.ctx.currentTime + 0.005), d = stepDur(), ch = chord(bar, k.g % S.meter), vel = accent(k.g % S.meter);
      if (lane === 'lead') leadNote(r, s, t, d, ch, vel); else if (lane === 'bass') bassNote(r, s, t, d, ch, vel); else drumHit(tr, 1, t, d);
      const item = q.find(x => x.g === k.g);
      if (item) item.fired.push([lane, r, s]); else if (!reduce) { const el = cells[lane][r][s - base(lane)]; if (el) { el.classList.add('f'); flashes.push([el, performance.now()]); } }
    };
    if (!hold) write();
    const heard = silent || (fresh && k.g < gt);
    if (silent) preview(lane, r);
    else if (fresh && k.g < gt) sound();   // the clock has already passed that step: sound it now
    if (!hold) return null;
    return () => {
      write();
      if (!heard && fresh && k.g < gt && Snd.ctx.currentTime - k.t < 0.25) sound();   // the clock passed it meanwhile
    };
  }
  function onGridKey(e) {
    if (e.key === 'Enter' && e.repeat && e.target.closest('.rl')) { e.preventDefault(); return; }   // one press, one note
    const c = e.target.closest('.c'); if (!c) return;
    const lane = c.dataset.l, o = order(lane), n = o.length, r = +c.dataset.r, s = +c.dataset.s, vr = o.indexOf(r);
    let nvr = vr, ns = s;
    const bars = lane === 'lead' && long(), end = bars ? S.meter - 1 : 15;
    if (bars && e.key === 'ArrowRight' && s === end && melBar < melBars() - 1) { goBar(melBar + 1); ns = 0; }
    else if (bars && e.key === 'ArrowLeft' && s === 0 && melBar > 0) { goBar(melBar - 1); ns = end; }
    else if (e.key === 'ArrowRight') ns = Math.min(end, s + 1); else if (e.key === 'ArrowLeft') ns = Math.max(0, s - 1);
    else if (e.key === 'ArrowUp') nvr = Math.max(0, vr - 1); else if (e.key === 'ArrowDown') nvr = Math.min(n - 1, vr + 1);
    else if (e.key === 'Home') ns = 0; else if (e.key === 'End') ns = end; else return;
    e.preventDefault();
    const t = cells[lane][o[nvr]][ns];
    if (narrow()) setPage(ns >= 8 ? 1 : 0);
    rove(t); t.focus();
  }

  /* ================= chords lane ================= */
  let curChip = -1;
  function renderChips() {
    const tip = 'Tap to choose another chord';
    $('chips').classList.toggle('long', S.roots.length > 16);
    $('chips').innerHTML = S.roots.map((_, i) => { const n = [chord(i, 0)].concat(splitAt(i).map(c => chord(i, c[0]))).map(c => c.name).join(' '); return `<button type="button" class="chip" data-i="${i}" title="${tip}" aria-label="Chord ${i + 1}, ${n}. Tap to change.">${n}</button>`; }).join('');
    curChip = -1;
    renderPick();
  }
  $('chips').addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    const i = +b.dataset.i;
    peekBar = i; if (!playing) { if (long()) showBar(i % melBars()); paintChordView(); }
    pickBar = pickBar === i ? -1 : i; pickPart = 0; anyNote = null; renderPick(); showPick(); chordPreview(i);
  });

  /* ================= genres ================= */
  let pickBar = -1;   // the bar whose chord is being chosen
  const genreNow = () => GENRES.find(g => g.id === S.genre);
  function useBasics(id) { const p = T.PG[id]; S.progId = id; S.roots = p.roots.slice(); S.quals = p.roots.map(() => null); S.split = []; barIds = []; }
  // a genre chord [root, kind, bass?] counted from the progression's home, placed in your key
  const place = (c, home) => ({ root: mod(home + c[0], 12), qual: c[1] + (c[2] === undefined ? '' : '/' + mod(home + c[2], 12)) });
  function useProg(id) {   // returns how many mid-bar chords had to move to fit your meter
    const [g, i] = id.split(':'), G = GENRES.find(x => x.id === g), p = G && G.progs[+i];
    if (!p) return 0;
    S.genre = g; S.progId = id; S.mode = p.m; S.home = T.homeAt(p.m, S.scale);
    const list = p.c.map(c => place(c, S.home));
    S.roots = list.map(x => x.root); S.quals = list.map(x => x.qual);
    // chords that come in later in a bar, where the progression writes them: [bar, beat, root, kind, bass?], counting four beats.
    // In waltz time they go to the nearest beat or half beat, as they do when you change the meter.
    const later = list.map(() => []), half = beatOf() === 3 ? 3 : 2; let moved = 0;
    (p.x || []).forEach(([bar, beat, ...c]) => {
      const exact = (beat - 1) * S.meter / 4, st = Math.round(exact / half) * half, y = place(c, S.home);
      if (st > 0 && st < S.meter && later[bar] && !later[bar].some(x => x[0] === st)) { later[bar].push([st, y.root, y.qual]); if (st !== exact) moved++; }
    });
    const split = later.map((x, j) => (x.length ? { r: S.roots[j], q: S.quals[j], x } : null));
    S.split = split.some(Boolean) ? split : [];
    barIds = [];
    return moved;
  }
  // A progression you picked and left as it is follows your scale: the same chords, moved to where its home now is.
  // Only in its own genre, and nothing is rebuilt, so a chord change never gets lost here.
  function rehome() {
    const [g, i] = S.progId.split(':'), G = GENRES.find(x => x.id === g), p = G && G.progs[+i];
    if (!p || g !== S.genre) return;
    const home = T.homeAt(p.m, S.scale), d = mod(home - S.home, 12);
    S.home = home;
    if (!d) return;
    const up = r => mod(r + d, 12), upQual = q => { if (q === null) return q; const [kind, b] = q.split('/'); return b === undefined ? kind : kind + '/' + up(+b); };
    S.roots = S.roots.map(up); S.quals = S.quals.map(upQual);
    S.split.forEach(h => { if (h) Object.assign(h, { r: up(h.r), q: upQual(h.q), x: h.x.map(([st, r, q]) => [st, up(r), upQual(q)]) }); });
  }
  // the genre's chords for your scale, in the major or minor side you are on
  function palette() {
    const G = genreNow(); if (!G) return [];
    const m = (G.pal[S.mode] || []).length ? S.mode : S.mode === 'major' ? 'minor' : 'major', home = T.homeAt(m, S.scale), seen = new Set(), out = [];
    for (const c of G.pal[m] || []) {
      const x = place(c, home), key = x.root + ' ' + x.qual;
      if (!seen.has(key)) { seen.add(key); out.push({ ...x, home }); }
    }
    return byDegree(out);
  }
  function byDegree(list) {   // in order from the home note up, plain chords first
    const h = T.homeAt(S.mode, S.scale), kinds = Object.keys(T.CHORDS), kind = x => kinds.indexOf(x.qual.split('/')[0]);
    return list.sort((a, b) => mod(a.root - h, 12) - mod(b.root - h, 12) || kind(a) - kind(b) || (a.qual < b.qual ? -1 : 1));
  }
  // the chords of a bar: the one it starts on, then any that come in on a later beat, as [step, root, quality]
  const partsOf = i => [[0, S.roots[i], S.quals[i]]].concat(splitAt(i));
  function writeParts(i, parts) {
    const all = S.roots.map((_, j) => S.split[j] || null), later = parts.slice(1).sort((a, b) => a[0] - b[0]);
    S.roots[i] = parts[0][1]; S.quals[i] = parts[0][2];
    all[i] = later.length ? { r: S.roots[i], q: S.quals[i], x: later.map(c => c.slice()) } : null;
    S.split = all.some(Boolean) ? all : []; S.progId = 'custom';
  }
  function setPart(i, k, root, qual) { const parts = partsOf(i).map(c => c.slice()); parts[k] = [parts[k][0], root, qual]; writeParts(i, parts); }
  // the chords your scale gives, one on each of its notes
  function scaleChords() {
    const s = semis();
    return s.map((_, k) => { const root = mod(T.degSemis(k, s), 12); return { root, name: T.chordName(mod(S.key + root, 12), T.padChord(s, k), S.key) }; });
  }
  // what the picker offers: the genre's chords, plus any other chord the song is using right now
  function choices() {
    const list = palette(), seen = new Set(list.map(x => x.root + ' ' + x.qual));
    S.roots.forEach((_, i) => partsOf(i).forEach(([, root, q]) => { const key = root + ' ' + q; if (q !== null && !seen.has(key)) { seen.add(key); list.push({ root, qual: q, home: S.home }); } }));
    return byDegree(list);
  }
  function chordName(root, qual, home) {
    const [kind, b] = qual.split('/');
    return T.chordLabel(mod(S.key + root, 12), kind, b === undefined ? null : mod(S.key + +b, 12), mod(S.key + home, 12));
  }
  let pickList = [], pickSig = '', pickPart = 0;   // the list stays put while you try chords in one bar; pickPart: which chord of the bar
  let anyNote = null;   // the note chosen under "Any chord" while the bar still has a scale chord: nothing plays for it yet
  // the note a bar's chord is really on: a scale chord is built on the nearest note of your scale
  const heardRoot = (root, qual) => (qual === null ? mod(T.degSemis(T.chordStep(semis(), root), semis()), 12) : root);
  // "Any chord": a note, a chord on it, and if you like another note under it
  function anyRow(root, qual) {
    const home = mod(S.key + S.home, 12), [kind, b] = qual === null ? [''] : qual.split('/');
    const note = qual === null && anyNote !== null ? anyNote : heardRoot(root, qual), pc = mod(S.key + note, 12), twelve = [...Array(12).keys()];
    const opt = (v, on, name) => `<option value="${v}"${on ? ' selected' : ''}>${name}</option>`;
    // notes are spelled the way the chord buttons spell them: scale chords by the key, genre chords by their home
    const noteName = x => (qual === null ? T.pcName(x, S.key) : T.spell(x, home));
    const bassName = r => T.chordLabel(pc, kind, mod(S.key + r, 12), home).split('/').pop();
    return `<div class="any"><span>Any chord</span><select data-any="root" aria-label="Note of the chord">${twelve.map(r => opt(r, r === note, noteName(mod(S.key + r, 12)))).join('')}</select>`
      + `<select data-any="kind" aria-label="Kind of chord">${qual === null ? opt('', true, 'Choose a chord…') : ''}`
      + T.CHORD_GROUPS.map(([label, list]) => `<optgroup label="${label}">${list.map(k => opt(k, k === kind, noteName(pc) + T.CHORDS[k].suffix)).join('')}</optgroup>`).join('')
      + `</select><select data-any="bass" aria-label="Bass note"${qual === null ? ' disabled' : ''}>${opt('', b === undefined, 'Bass: normal')}`
      + (qual === null ? '' : twelve.filter(r => r !== note).map(r => opt(r, b !== undefined && +b === r, `Bass: ${bassName(r)}`)).join('')) + '</select></div>';
  }
  function renderPick() {
    const el = $('pick');
    if (pickBar >= S.roots.length) pickBar = -1;
    el.hidden = pickBar < 0;
    if (el.hidden) { el.innerHTML = ''; pickSig = ''; anyNote = null; return; }
    const parts = partsOf(pickBar), beat = beatOf(), basics = S.genre === 'basics';
    if (pickPart >= parts.length) pickPart = 0;
    const [, root, qual] = parts[pickPart], now = root + ' ' + qual, sig = [S.genre, S.scale, S.key, S.mode, pickBar].join();
    if (!basics && (sig !== pickSig || (qual !== null && !pickList.some(x => x.root + ' ' + x.qual === now)))) { pickSig = sig; pickList = choices(); }
    const nm = p => chord(pickBar, p[0]).name, at1 = st => { const v = st / beat + 1; return v % 1 === 0.5 ? `${Math.floor(v)}½` : +v.toFixed(2); }, free = [];
    const half = beat === 4 ? 2 : beat;   // half beats too (a 12/8 beat of three steps has no half)
    for (let st = half; st < S.meter; st += half) if (!parts.some(p => p[0] === st)) free.push(st);
    el.innerHTML = `<div class="lbl"><span>Chord${parts.length > 1 ? 's' : ''} for bar ${pickBar + 1}</span><button type="button" data-p="done">Done</button></div><div class="parts">`
      + parts.map((p, k) => `<button type="button" data-part="${k}" aria-pressed="${k === pickPart}">${nm(p)} <small>beat ${at1(p[0])}</small></button>`).join('')
      + (pickPart ? `<button type="button" data-p="cut">Remove ${nm(parts[pickPart])}</button>` : '')
      + (free.length ? `<span>Change chord at beat</span>` + free.map(st => `<button type="button" data-at="${st}" aria-label="Add a chord change at beat ${at1(st)}">${at1(st)}</button>`).join('') : '')
      + '</div>' + `<p class="sub">${basics ? 'Chords of your scale' : 'Genre chords'}</p>`
      + (basics
        ? scaleChords().map((x, k) => chordButton(`data-s="${k}"`, qual === null && x.root === heardRoot(root, qual), x.name)).join('')
        : pickList.map((x, k) => chordButton(`data-p="${k}"`, x.root + ' ' + x.qual === now, chordName(x.root, x.qual, x.home))).join(''))
      + anyRow(root, qual);
  }
  const showPick = () => { if (pickBar >= 0) $('pick').scrollIntoView({ block: 'nearest' }); };
  const chordButton = (attr, on, name) => `<button type="button" ${attr} aria-pressed="${on}"${on ? ' class="sel"' : ''}>${name}</button>`;
  $('pick').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const i = pickBar; if (i < 0) return;
    const refocus = sel => { const n = $('pick').querySelector(sel); if (n) n.focus(); };
    if (b.dataset.p === 'done') { pickBar = -1; renderPick(); const c = $('chips').querySelector(`[data-i="${i}"]`); if (c) c.focus(); return; }
    if (b.dataset.s !== undefined) {   // a chord of your scale
      const x = scaleChords()[+b.dataset.s]; if (!x) return;
      setPart(i, pickPart, x.root, null); anyNote = null;
      refresh(); commit(); chordPreview(i, partsOf(i)[pickPart][0]); refocus(`[data-s="${b.dataset.s}"]`); return;
    }
    if (b.dataset.at) {   // a new change starts with the chord before it, until you pick another
      const st = +b.dataset.at, parts = partsOf(i).map(c => c.slice()), before = parts.filter(c => c[0] < st).pop();
      parts.push([st, before[1], before[2]]); writeParts(i, parts); pickPart = partsOf(i).findIndex(c => c[0] === st);
      refresh(); commit(); refocus(`[data-part="${pickPart}"]`); return;
    }
    if (b.dataset.p === 'cut') { const parts = partsOf(i).map(c => c.slice()); parts.splice(pickPart, 1); writeParts(i, parts); pickPart = 0; refresh(); commit(); refocus('[data-part="0"]'); return; }
    if (b.dataset.part !== undefined) {
      const k = +b.dataset.part;
      pickPart = k; anyNote = null; renderPick();
      chordPreview(i, partsOf(i)[k][0]); refocus(`[data-part="${k}"]`); return;
    }
    const x = pickList[+b.dataset.p]; if (!x) return;
    setPart(i, pickPart, x.root, x.qual); S.home = x.home;
    refresh(); commit(); chordPreview(i, partsOf(i)[pickPart][0]);
    refocus(`[data-p="${b.dataset.p}"]`);
  });
  // "Any chord": nothing changes until a kind of chord is chosen; after that each list changes the chord at once
  $('pick').addEventListener('change', e => {
    const el = e.target.closest('select[data-any]'), i = pickBar; if (!el || i < 0) return;
    const what = el.dataset.any, [, root, qual] = partsOf(i)[pickPart], [kind, b] = qual === null ? [''] : qual.split('/');
    let note = qual === null && anyNote !== null ? anyNote : heardRoot(root, qual), bass = b === undefined ? null : +b;
    const k = what === 'kind' ? el.value : kind;
    if (what === 'root') { if (bass !== null) bass = mod(bass + +el.value - note, 12); note = +el.value; }   // a bass note moves with its chord
    if (what === 'bass') bass = el.value === '' ? null : +el.value;
    const again = () => { const n = $('pick').querySelector(`[data-any="${what}"]`); if (n) n.focus(); };
    if (!k) { anyNote = note; renderPick(); again(); return; }
    setPart(i, pickPart, note, k + (bass === null || bass === note ? '' : '/' + bass)); anyNote = null;
    refresh(); commit(); chordPreview(i, partsOf(i)[pickPart][0]); again();
  });
  $('pick').addEventListener('keydown', e => { if (e.key === 'Escape') { const i = pickBar; pickBar = -1; renderPick(); const c = $('chips').querySelector(`[data-i="${i}"]`); if (c) c.focus(); } });
  function fillProgs() {
    const G = genreNow(), el = $('prog');
    const list = G ? G.progs.map((p, i) => [`${G.id}:${i}`, p.n]) : T.PROGS.map(p => [p.id, p.name]);
    const sig = G ? G.id : 'basics';
    if (el.dataset.sig !== sig) { el.dataset.sig = sig; opts(el, [['', 'Pick a progression…']].concat(list, [['custom', 'Your own']])); }
    el.value = list.some(([v]) => v === S.progId) || S.progId === 'custom' ? S.progId : '';
    const p = G && S.progId.startsWith(G.id + ':') && G.progs[+S.progId.split(':')[1]];
    $('progAbout').hidden = !p; $('progAbout').textContent = p ? p.a : '';
  }
  function chordPreview(i, pos = 0) {
    if (playing) return; const ctx = Snd.init(); if (!ctx) return; Snd.resume(); applyMix();
    const t = ctx.currentTime + 0.02; padNotes(chord(i, pos)).forEach(m => Snd.note('keys', 'pad', t, m, 0.8, 0.9));
  }
  // "−" and "+" shorten and lengthen a melody that is as long as the chords: the one on the grid and the one kept aside alike
  function shorter(L, M) {   // called before the chord is taken away; says whether notes went with its bar
    if (L.len <= 16 || L.len !== S.roots.length * M) return false;
    L.len -= M; return trim(L, L.len);
  }
  function longer(L, M) {   // called before the chord is added
    if (L.len <= 16 || L.len !== S.roots.length * M) return;
    L.len += M; [L.g, L.mine].forEach(g => g && g.forEach(row => { while (row.length < L.len) row.push(0); }));
  }
  $('barUp').addEventListener('click', () => {
    if (S.roots.length >= MAX_BARS) { status(`${MAX_BARS} chords is the most you can add.`); return; }
    const first = palette()[0];   // in a genre, a new bar starts on its first chord and opens the list
    longer(S.lead, S.meter); if (S.lead.old) longer(S.lead.old, S.lead.old.meter);
    S.roots.push(first ? first.root : 0); S.quals.push(first ? first.qual : null); if (first) { S.home = first.home; pickBar = S.roots.length - 1; pickPart = 0; }
    S.progId = 'custom'; refresh(); commit(); showPick();
  });
  $('barDn').addEventListener('click', () => {
    if (S.roots.length <= 1) return;
    const main = shorter(S.lead, S.meter), kept = !!S.lead.old && shorter(S.lead.old, S.lead.old.meter);
    S.roots.pop(); S.quals.pop(); S.progId = 'custom'; refresh(); commit();
    if (main || kept) status(`${main && kept ? 'The last bar of both melodies' : main ? 'The melody’s last bar' : 'The last bar of the melody kept behind “Swap melodies”'} went with the chord. Undo brings it back.`);
  });

  /* ================= drum row editor ================= */
  let selRow = 0;
  const EU = { '2,3': 'Swing tumbao', '3,4': 'Cumbia', '2,5': 'Khafif-e-ramal (Persia)', '3,7': 'Ruchenitza (Bulgaria)', '3,8': 'Tresillo (Cuba)', '5,8': 'Cinquillo (Cuba)',
    '4,9': 'Aksak (Turkey)', '5,9': 'Agsag-Samai', '4,12': 'Fandango clapping', '5,12': 'Venda clapping', '7,12': 'West African bell', '5,16': 'Bossa-nova necklace',
    '7,16': 'Samba necklace', '9,16': 'Samba cowbell', '4,16': 'Four on the floor', '4,11': 'Outside Now (Zappa)' };
  function selectRow(i) {
    selRow = i;
    document.querySelectorAll('[data-rk]').forEach(el => { el.dataset.k = `drums.rows.${i}.${el.dataset.rk}`; });
    document.querySelectorAll('[data-ro]').forEach(el => { el.dataset.o = `drums.rows.${i}.${el.dataset.ro}`; });
    rl.drums.forEach((b, r) => b.classList.toggle('sel', r === i));
    syncControls(); syncEuclid();
  }
  function syncEuclid() {
    const row = S.drums.rows[selRow], k = row.c.slice(0, row.len).filter(v => v && v !== 3).length;
    $('reTitle').textContent = `${sndName(row.snd)} row`;
    if ($('drumTopLbl')) $('drumTopLbl').textContent = `Row ${selRow + 1} instrument`;
    $('euK').max = row.len; $('euK').value = k; $('euKo').textContent = k;
    const name = EU[`${k},${row.len}`]; $('euName').textContent = name ? `E(${k},${row.len}): ${name}` : `E(${k},${row.len})`;
    $('reMute').setAttribute('aria-pressed', row.mute ? 'true' : 'false'); $('reMute').textContent = row.mute ? 'Row muted' : 'Mute row';
    syncDel('drums');
  }
  $('euK').addEventListener('input', e => {
    const row = S.drums.rows[selRow], k = +e.target.value, p = T.euclid(k, row.len);
    delete row.mine;
    row.c = row.c.map((v, i) => (i < row.len ? (p[i] ? (v === 2 ? 2 : 1) : 0) : v)); S.drums.groove = 'custom';
    paintLane('drums'); syncEuclid(); updateInfo();
  });
  $('euK').addEventListener('change', commit);
  function shiftRow(dir) {
    const row = S.drums.rows[selRow];
    const turn = a => { const part = a.slice(0, row.len); return (dir > 0 ? [part[part.length - 1], ...part.slice(0, -1)] : [...part.slice(1), part[0]]).concat(a.slice(row.len)); };
    row.c = turn(row.c); delete row.mine; S.drums.groove = 'custom';
    paintLane('drums'); syncEuclid(); updateInfo(); commit();
  }
  $('euL').addEventListener('click', () => shiftRow(-1));
  $('euR').addEventListener('click', () => shiftRow(1));
  $('reMute').addEventListener('click', () => { const r = S.drums.rows[selRow]; r.mute = !r.mute; refresh(); commit(); });
  $('reClr').addEventListener('click', () => { const row = S.drums.rows[selRow]; row.c = Array(16).fill(0); delete row.mine; S.drums.groove = 'custom'; refresh(); commit(); });

  /* ================= controls ================= */
  function opts(el, list) { el.innerHTML = list.map(([v, n]) => `<option value="${v}">${n}</option>`).join(''); }
  // the sound lists: the genre's best picks on top, then every sound by family
  let listed;
  function fillSounds() {
    if (listed === S.genre) return; listed = S.genre;
    const G = genreNow(), best = (G && I.suggest[G.id]) || {};
    const group = (label, list, name) => (list.length ? `<optgroup label="${label}">${list.map(v => `<option value="${v}">${name[v]}</option>`).join('')}</optgroup>` : '');
    const fill = (id, all, part, families) => {
      const name = Object.fromEntries(all);
      $(id).innerHTML = group(G && `Best for ${G.label}`, best[part] || [], name) + families.map(([label, list]) => group(label, list.filter(v => name[v]), name)).join('');
    };
    const families = I.groups.map(([g, label]) => [label, I.list.filter(x => x.group === g).map(x => x.id)]);
    fill('leadVoice', T.LEAD_V, 'm', families); fill('padVoice', T.PAD_V, 'c', families); fill('bassVoice', T.BASS_V, 'b', families);
    fill('reSnd', T.SOUNDS, 'd', I.drumGroups.map(([label, list]) => [label, list.map(x => x[0])]));
    if ($('drumTopSnd')) $('drumTopSnd').innerHTML = $('reSnd').innerHTML;
  }
  function fillSelects() {
    $('scene').innerHTML = '<option value="">Choose a scene…</option>'
      + (SONGS.length ? `<optgroup label="Christmas carols">${SONGS.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</optgroup>` : '')
      + (GENRE_SCENES.length ? `<optgroup label="Genre scenes">${GENRE_SCENES.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</optgroup>` : '')
      + `<optgroup label="Other scenes">${T.SCENES.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}</optgroup>`;
    $('carols').innerHTML = '<span>Christmas carols</span>' + SONGS.map(c => `<button type="button" data-carol="${c.id}" aria-pressed="false">${esc(c.name)}</button>`).join('');
    opts($('key'), T.KEYS.map((k, i) => [i, k]));
    const groups = {}; T.SCALES.forEach(s => { (groups[T.group(s)] = groups[T.group(s)] || []).push(s); });
    $('scale').innerHTML = Object.entries(groups).map(([g, l]) => `<optgroup label="${g}">${l.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}</optgroup>`).join('');
    opts($('genre'), [['basics', 'Basics']].concat(GENRES.map(g => [g.id, g.label])));
    opts($('padStyle'), T.PAD_S);
    const bassed = GENRES.filter(g => T.BASS.some(b => b.genre === g.id));
    opts($('bassGenre'), bassed.map(g => [g.id, g.label])); bassGenre = bassed.length ? bassed[0].id : '';
    opts($('beatGenre'), GENRES.map(g => [g.id, g.label]).concat([['other', 'Other']]).filter(([id]) => T.GROOVES.some(g => g.genre === id)));
    fillSounds();
    const ROT = [[0, 'Off'], [1, 'Slide every loop'], [2, 'Every 2 loops'], [4, 'Every 4 loops'], [8, 'Every 8 loops']];
    ['leadRot', 'bassRot', 'reRot'].forEach(id => opts($(id), ROT));
  }
  // The Beat list shows one genre. It follows the beat you have; “No drums” and your own rows leave it where you put it.
  // the five built-in rows and their sounds, the meter, swing and Fill still as the beat set them; tempo and volumes are yours
  const hitsIn = (g, id) => T.parseRow(g[id] || '').some(Boolean);
  const swung = g => DR.some(id => T.parseRow(g[id] || '').some((v, i) => v && i % 2));   // swing only moves hits on the odd steps
  function stillThat(g) {
    const n = g.steps || 16;
    return S.meter === n && !!S.waltz === !!g.waltz && !S.drums.fill && (n !== 16 || !swung(g) || S.swing === g.swing)
      && S.drums.rows.slice(0, 5).every(r => T.parseRow(g[r.id] || '').slice(0, n).every((v, i) => v === (r.c[i] || 0))
        && (!hitsIn(g, r.id) || (r.len === n && r.chance === 100 && r.rot === ((g.rot && g.rot[r.id]) || 0) && r.snd === ((g.snd && g.snd[r.id]) || DRS[r.id]))));
  }
  // a mute is no change to the beat, but the line must not let you think you hear all of it
  function unheard(g) {
    if (S.drums.mute || !S.drums.level) return ' The drums are muted or at volume 0 right now.';
    const used = S.drums.rows.slice(0, 5).filter(r => hitsIn(g, r.id)), off = used.filter(r => r.mute || r.level === 0).length;
    return off ? ` ${off < used.length ? 'Part' : 'All'} of it is muted or at volume 0 right now.` : '';
  }
  // picking a pattern writes its notes; a genre pattern also sets Length, Speed and Phase, and adds the rows it needs
  function pickBass(id) {
    const p = T.BS[id]; if (!bassFits(p)) return;
    S.bass.tpl = id; bassSeen = null;
    if (p.genre) { S.bass.len = S.meter; S.bass.div = 1; S.bass.rot = 0; }
    writeBass();
  }
  // the grid still exactly the pattern, all of it, at its own speed; sound, volume, mute and tempo are yours
  const bassStill = p => bassFits(p) && S.bass.len === S.meter && S.bass.div === 1 && S.bass.rot === 0 && Object.keys(p.c).every(r => S.bass.rows.includes(+r))
    && S.bass.g.every((row, r) => row.slice(0, S.meter).every((v, i) => !!v === (p.c[r] || []).includes(i)));
  // the lines say root, fifth, 3rd and so on as a plain chord gives them; by row, in semitones above the chord’s root
  const PLAIN = [[0], [7], [0], [3, 4], [7], [8, 9], [10], [1, 2]];
  // asked only while the pattern is on the grid as loaded, so every bar of chords plays it once, from the top
  const otherNotes = p => S.roots.some((_, i) => Object.entries(p.c).some(([r, steps]) => steps.some(s => {
    const c = chord(i, s); return !PLAIN[r].includes(mod(bassMidi(+r, c) - S.key - c.rs, 12));
  })));
  function fillBass() {
    const cur = S.bass.tpl, p = T.BS[cur];
    if (cur !== bassSeen) { bassSeen = cur; if (p && p.genre) bassGenre = p.genre; }
    $('bassGenre').value = bassGenre;
    const elsewhere = !!(p && p.genre && p.genre !== bassGenre), key = [bassGenre, S.meter, S.waltz, elsewhere].join();
    if (key !== bassBuilt) {
      bassBuilt = key;
      const option = x => `<option value="${x.id}"${bassFits(x) ? '' : ' disabled'}>${esc(x.name)}${bassFits(x) ? '' : ` (${meterOf(x)} only)`}</option>`;
      const set = (label, l) => (l.length ? `<optgroup label="${label}">${l.map(option).join('')}</optgroup>` : '');
      $('bassTpl').innerHTML = (elsewhere ? '<option value="">Pick a pattern…</option>' : '') + set('From this genre', T.BASS.filter(x => x.genre === bassGenre))
        + set('Plain patterns', T.BASS.filter(x => !x.genre)) + '<option value="custom">Your own</option>';
    }
    $('bassTpl').value = elsewhere ? '' : p ? cur : 'custom';
    const line = !p || !p.about ? '' : !bassStill(p) ? `“${p.name}” has been changed since it was loaded.`
      : p.about + (otherNotes(p) ? ' On some of your chords the notes differ: see under the grid.' : '')
      + (S.bass.mute || !S.bass.vol ? ' The bass is muted or at volume 0 right now.' : '');
    if ($('bassFrom').textContent !== line) $('bassFrom').textContent = line;
    $('bassFrom').hidden = !line;
  }
  function fillBeats() {
    const cur = S.drums.groove, g = T.GR[cur];
    if (cur !== beatSeen) { beatSeen = cur; if (g && g.genre) beatGenre = g.genre; }
    $('beatGenre').value = beatGenre;
    const list = T.GROOVES.filter(x => x.genre === beatGenre), here = !g || !g.genre || g.genre === beatGenre;
    if (beatGenre + here !== beatBuilt) {
      beatBuilt = beatGenre + here;
      const set = (label, l) => (l.length ? `<optgroup label="${label}">${l.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</optgroup>` : '');
      $('groove').innerHTML = (here ? '' : '<option value="">Pick a beat…</option>') + set('Signature beats', list.filter(x => x.about)) + set('Plain beats', list.filter(x => !x.about))
        + '<option value="none">No drums</option><option value="custom">Your own</option>';
    }
    $('groove').value = !here ? '' : g ? cur : 'custom';
    const line = !g || !g.about ? '' : !stillThat(g) ? `“${g.name}” has been changed since it was loaded.`
      : g.about + (g.rec ? ` The record’s ${g.rec} bpm shows as ${g.bpm} here, because of how 12/8 is counted.` : '') + unheard(g);
    if ($('beatFrom').textContent !== line) $('beatFrom').textContent = line;
    $('beatFrom').hidden = !line;
  }
  function fmt(k, v) {
    if (/swing$/.test(k)) return v + '%';
    if (/level$/.test(k)) return Math.round(v * 100) + '%';
    if (/(chance|evolve)$/.test(k)) return v + '%';
    if (k === 'lead.len' && v > 16) return +(v / S.meter).toFixed(2) + ' bars';
    if (/len$/.test(k)) return v + (v === 1 ? ' step' : ' steps');
    return String(v);
  }
  function syncControls() {
    document.querySelectorAll('[data-k]').forEach(el => {
      const v = el.dataset.k === 'meter' && S.waltz ? 34 : getK(el.dataset.k); if (v === undefined || v === null) return;
      if (el.type === 'checkbox') el.checked = !!v;
      else if (el.tagName === 'SELECT') { const sv = String(v); el.value = [...el.options].some(o => o.value === sv) ? sv : 'custom'; }
      else if (String(el.value) !== String(v)) el.value = v;
      if (el.dataset.k === 'lead.len') el.disabled = long();   // several bars: choose “Off” there first
    });
    document.querySelectorAll('[data-o]').forEach(el => { const v = getK(el.dataset.o); if (v !== undefined) el.textContent = fmt(el.dataset.o, v); });
    document.querySelectorAll('[data-mute]').forEach(b => { const m = !!(S[b.dataset.mute] && S[b.dataset.mute].mute); b.setAttribute('aria-pressed', m ? 'true' : 'false'); b.textContent = m ? 'Muted' : 'Mute'; });
    const most = Math.max(S.roots.length, long() ? melBars() : 0), el = $('leadBars');   // melodies longer than a bar
    opts(el, [['', 'Off']].concat([...Array(Math.max(0, most - 1)).keys()].map(i => [i + 2, `${i + 2} bars`])));
    el.value = long() ? String(melBars()) : '';
    $('oldNotes').hidden = !S.lead.old;
    const sc = T.SC[S.scale]; $('mood').textContent = `${T.KEYS[S.key]} ${sc.name.toLowerCase()} sounds ${sc.mood}.`;
    fillBeats(); fillBass();
  }
  const lost = () => {
    const gone = [dropped && `${dropped} ${dropped === 1 ? 'note or chord change' : 'notes or chord changes'} did not fit the new bar`,
      heldLost && `${heldLost} ${heldLost === 1 ? 'note' : 'notes'} that “Back to my version” held did not fit`].filter(Boolean);
    return [gone.length && `${gone.join('. ')}. Undo brings ${dropped + heldLost === 1 ? 'it' : 'them'} back`,
      shifted && `${shifted} ${shifted === 1 ? 'chord change' : 'chord changes'} moved to the nearest beat or half beat`].filter(Boolean).join('. ');
  };
  const notBack = () => (stayed.length ? `The mid-bar chords of bar ${stayed.join(', ')} did not all go back: ${stayed.length > 1 ? 'those bars were' : 'that bar was'} changed or replaced since` : '');
  const movedWhat = () => (retimed && keptMoved ? 'Both melodies' : retimed ? 'The melody' : keptMoved ? 'The melody kept behind “Swap melodies”' : '');
  const alsoPlaying = () => S.drums.rows.some(r => !DRS[r.id] && !r.mute && r.level !== 0 && r.c.slice(0, r.len).some(Boolean));
  const grooveSaid = id => `${T.GR[id].name}: ${S.bpm} bpm, swing ${S.swing}, ${S.waltz ? '3/4' : S.meter === 12 ? '12/8' : '4/4'}, fill ${S.drums.fill ? 'on' : 'off'}${movedWhat() ? `. ${movedWhat()} moved to the new beats` : ''}${lost() ? '. ' + lost() : ''}${notBack() ? '. ' + notBack() : ''}${volsSaid() ? '. ' + volsSaid() : ''}${T.GR[id].about && alsoPlaying() ? '. Rows you added still play too' : ''}${T.GR[id].about && S.drums.evolve ? '. Evolve is on, so it will drift from that beat as it plays' : ''}`;
  function apply(el) {
    const k = el.dataset.k; let v = el.type === 'checkbox' ? el.checked : el.value;
    if (el.type === 'range' || /^(key|meter|lead\.div|lead\.rot|lead\.part|bass\.div|bass\.rot)$/.test(k) || /rows\.\d+\.rot$/.test(k)) v = +v;
    if (k === 'meter') {
      const told = relayed && relayed.told;
      setMeter(v === 34 ? 12 : v, v === 34); refresh();
      const said = [told && !relayed && 'The melody is back as it was before the last meter change', movedWhat() && `${movedWhat()} moved to the new beats. Switching straight back restores ${retimed && keptMoved ? 'them' : 'it'}, until a melody changes or you reload the page`, lost(), notBack()].filter(Boolean).join('. ');
      if (said && relayed) relayed.told = true;
      if (said) status(`${said}.`);
      return;
    }   // 34 is waltz time in the list
    if (k === 'progId') {
      let moved = 0; if (T.PG[v]) useBasics(v); else moved = useProg(v);
      refresh(); if (moved) status(`${moved} chord ${moved === 1 ? 'change' : 'changes'} moved to the nearest beat or half beat.`); return;
    }
    // with no genre chords in the song yet, offer the major or minor side that matches your scale
    if (k === 'genre') { S.genre = v; pickBar = -1; if (S.quals.every(q => q === null)) S.mode = T.SC[S.scale].semis.includes(4) ? 'major' : 'minor'; refresh(); return; }
    if (k === 'bass.tpl') { if (T.BS[v]) pickBass(v); refresh(); return; }
    if (k === 'drums.groove') { if (T.GR[v]) { applyGroove(v, true); refresh(); status(grooveSaid(v)); } else refresh(); return; }
    if (k === 'scale' || k === 'key') { setK(k, v); if (k === 'scale') rehome(); refresh(); const sc = T.SC[S.scale]; status(`${T.KEYS[S.key]} ${sc.name.toLowerCase()}: ${sc.mood}`); return; }
    setK(k, v);
    if (/(voice|snd)$/.test(k)) want();
    if (k === 'follow') paintChordView();   // the row names say what you hear, and this changes it
    if (k === 'bpm') { Snd.setTempoFx(S.bpm); }
    if (/(vol|level)$/.test(k)) applyMix();
    if (/(len|rot|div|snd|chance|mute|evolve|fill|part)$|rows\.\d+\.level$/.test(k)) { if (long()) melBar = Math.min(melBar, melBars() - 1); paintLane('lead'); paintLane('bass'); paintLane('drums'); labelLanes(); syncEuclid(); melNav(); }
    syncControls(); updateInfo();
  }
  // A scroll that starts on a slider is not a change. The browser moves the slider as soon as the finger lands and
  // only then finds out it is a scroll, so everything is put back as it was.
  let sliding = null;
  addEventListener('pointerdown', e => {
    const el = e.target; if (el.tagName !== 'INPUT' || el.type !== 'range') return;
    delete el.dataset.scrolled;
    if (e.pointerType !== 'mouse') sliding = { el, id: e.pointerId, value: el.value, was: JSON.stringify(S) };
  }, true);
  addEventListener('pointercancel', e => {
    if (!sliding || sliding.id !== e.pointerId) return;
    const { el, value, was } = sliding; sliding = null;
    el.dataset.scrolled = '1'; el.value = value;
    if (JSON.stringify(S) !== was) { S = fix(JSON.parse(was)); refresh(); Snd.setTempoFx(S.bpm); }
  }, true);
  addEventListener('pointerup', e => { if (sliding && sliding.id === e.pointerId) sliding = null; }, true);
  // what the browser still sends for the abandoned touch goes nowhere
  addEventListener('input', e => { if (e.target.dataset && e.target.dataset.scrolled) e.stopImmediatePropagation(); }, true);
  addEventListener('change', e => { if (e.target.dataset && e.target.dataset.scrolled) { e.stopImmediatePropagation(); delete e.target.dataset.scrolled; } }, true);
  addEventListener('keydown', e => { if (e.target.dataset) delete e.target.dataset.scrolled; }, true);
  document.addEventListener('input', e => { const el = e.target.closest('[data-k]'); if (el && el.tagName !== 'SELECT' && el.type !== 'checkbox') apply(el); });
  document.addEventListener('change', e => { const el = e.target.closest('[data-k]'); if (!el) return; apply(el); commit(); });
  $('beatGenre').addEventListener('change', e => { beatGenre = e.target.value; fillBeats(); });   // only the list changes, never your beat
  $('bassGenre').addEventListener('change', e => { bassGenre = e.target.value; fillBass(); });   // the same for the bass
  document.querySelectorAll('[data-mute]').forEach(b => b.addEventListener('click', () => { const o = S[b.dataset.mute]; o.mute = !o.mute; syncControls(); updateInfo(); commit(); }));

  function refresh() {
    numberBars();
    melBar = long() ? Math.min(melBar, melBars() - 1) : 0;
    fillSounds(); syncRows(); syncControls(); fillProgs(); labelLanes(); paintLane('lead'); paintLane('bass'); paintLane('drums'); renderChips(); paintChordView(); borrowLine(); fillCarols(); melNav(); syncEuclid(); updateInfo(); applyMix(); updUndo(); want();
  }
  function updateInfo() { cycleInfo(); grooveMeter(); borrowLine(); }
  function cycleInfo() {
    const per = [S.meter], L = S.lead, B = S.bass, has = g => g.some(r => r.some(Boolean));
    const leadOn = !L.mute && L.vol > 0 && has(L.g), bassOn = !B.mute && B.vol > 0 && has(B.g), padOn = !S.pad.mute && S.pad.style !== 'off' && S.pad.level > 0;
    if (leadOn) per.push(L.div * L.len * (L.rot ? L.rot * L.len : 1));
    if (bassOn) per.push(B.div * B.len * (B.rot ? B.rot * B.len : 1));
    let drumsOn = false;
    if (!S.drums.mute && S.drums.level > 0) S.drums.rows.forEach(r => { if (!r.mute && r.level !== 0 && r.c.slice(0, r.len).some(Boolean)) { drumsOn = true; per.push(r.len * (r.rot ? r.rot * r.len : 1)); } });
    if ((padOn || bassOn || (leadOn && (S.follow || L.part))) && S.roots.length > 1) per.push(S.roots.length * S.meter);
    if (S.drums.fill && !S.drums.mute && !S.drums.rows[1].mute) per.push(4 * S.meter);   // the fill plays even on an empty snare row
    const ticks = per.reduce(T.lcm, 1), bars = ticks / S.meter, sec = ticks * stepDur();
    const D = S.drums, chancy = r => r.chance < 100 && !r.mute && (r.c.slice(0, r.len).some(v => v && v !== 2) || (D.fill && r.id === 's'));
    const random = (leadOn && L.evolve > 0) || (!D.mute && ((D.evolve > 0 && [1, 2, 4].some(i => !D.rows[i].mute)) || D.rows.some(chancy)));
    const el = $('cycle');
    if (random) el.innerHTML = '<b>Changes as it goes.</b> Chance or Evolve is on, so passes can differ.';
    else if (bars <= 1) el.innerHTML = 'Everything repeats every bar. Give a track a different length and it starts to drift.';
    else el.innerHTML = `Everything lines up again after <b>${Math.round(bars).toLocaleString()} bars</b>, about ${fmtTime(sec)}.`;
  }
  function fmtTime(s) {
    if (s < 90) return Math.round(s) + ' seconds';
    if (s < 5400) return Math.round(s / 60) + ' minutes';
    if (s < 172800) return (s / 3600).toFixed(1).replace(/\.0$/, '') + ' hours';
    if (s < 63072000) return Math.round(s / 86400).toLocaleString() + ' days';
    return Math.round(s / 31557600).toLocaleString() + ' years';
  }
  function grooveMeter() {
    const M = S.meter, on = Array(M).fill(0); let any = false;
    const quiet = r => r.mute || r.level === 0;
    if (!S.drums.mute && S.drums.level > 0) [0, 1].forEach(ri => { const r = S.drums.rows[ri]; if (quiet(r)) return; for (let i = 0; i < M; i++) { const v = r.c[i % r.len]; if (v === 1 || v === 2 || v === 4) { on[i] = 1; any = true; } } });
    const sc = any ? T.sync(on, S.waltz) : 0;
    $('gmk').style.left = (Math.min(sc, 16) / 16 * 100) + '%';
    const lit = [0, 1].filter(ri => S.drums.rows[ri].c.slice(0, S.drums.rows[ri].len).some(Boolean));
    const off = S.drums.mute ? 'Drums muted' : !S.drums.level ? 'Drums at volume 0' : lit.length && lit.every(ri => quiet(S.drums.rows[ri])) ? (lit.length > 1 ? 'Kick and snare muted' : lit[0] ? 'Snare muted' : 'Kick muted') : '';
    $('gmt').textContent = !any ? off || (!lit.length ? 'Add kick or snare' : 'Soft hits only') : sc <= 2 ? 'Straight' : sc <= 9 ? 'Sweet spot' : 'Very syncopated';
  }

  /* ================= transport and page ================= */
  function updPlay() {
    const b = $('play'); b.setAttribute('aria-pressed', playing ? 'true' : 'false');
    b.querySelector('span').textContent = playing ? 'Stop' : 'Play';
    document.body.classList.toggle('playing', playing);
    $('playIcon').setAttribute('d', playing ? 'M3 3h10v10H3z' : 'M3 1.5v13l11-6.5z');
  }
  $('play').addEventListener('click', () => { toggle(); if (playing) status('Tap a name on the left to play it in'); });
  $('bpmDn').addEventListener('click', () => { S.bpm = clamp(S.bpm - 2, 60, 180); Snd.setTempoFx(S.bpm); syncControls(); updateInfo(); commit(); });
  $('bpmUp').addEventListener('click', () => { S.bpm = clamp(S.bpm + 2, 60, 180); Snd.setTempoFx(S.bpm); syncControls(); updateInfo(); commit(); });
  $('undo').addEventListener('click', undo); $('redo').addEventListener('click', redo);
  $('showCt').checked = chordView;
  $('showCt').addEventListener('change', e => { chordView = e.target.checked; try { localStorage.setItem('endless.chordnotes', chordView ? '1' : '0'); } catch (_) {} refresh(); });
  $('melPrev').addEventListener('click', () => goBar(melBar - 1));
  $('melNext').addEventListener('click', () => goBar(melBar + 1));
  $('melFollow').addEventListener('click', () => { melPin = false; melNav(); });   // the next step played brings its bar up
  $('longBtn').addEventListener('click', () => { longNotes = !longNotes; $('longBtn').setAttribute('aria-pressed', longNotes ? 'true' : 'false'); if (longNotes) status('Tap a square to the right of a note to stretch it. Plucked and struck sounds still die away by themselves.'); });
  // make the melody a whole number of bars. The first time, the loop you have is copied through, so it sounds the same until you change a bar.
  $('leadBars').addEventListener('change', e => {
    const L = S.lead, n = +e.target.value, M = S.meter, want = n ? n * M : M, loop = L.len;
    if (!n && loop <= 16) return;
    let went = '';
    if (loop <= 16) {   // from one bar to several: the loop is written out into every bar
      const past = g => !!g && g.some(row => row.slice(loop).some(Boolean));
      if (past(L.g)) went = 'The faint notes past the loop were replaced by it.';
      else if (past(L.mine)) went = 'The notes “Back to my version” held past the loop were replaced by it.';
      [L.g, L.mine].forEach(g => g && g.forEach(row => {
        while (row.length < want) row.push(0);
        for (let i = loop; i < want; i++) row[i] = row[i % loop];
        mend(row);
      }));
    } else if (want < loop) { if (trim(L, want)) went = 'The notes in the bars you took away are gone.'; }
    else [L.g, L.mine].forEach(g => g && g.forEach(row => { while (row.length < want) row.push(0); }));
    L.len = want; refresh(); commit(); if (went) status(`${went} Undo brings them back.`);
  });
  $('songT').addEventListener('click', () => { const o = $('song').classList.toggle('open'); $('songT').setAttribute('aria-expanded', o ? 'true' : 'false'); });
  document.querySelectorAll('.moreb').forEach(b => b.addEventListener('click', () => {
    const p = $(b.getAttribute('aria-controls')), open = p.hidden; p.hidden = !open; b.setAttribute('aria-expanded', open ? 'true' : 'false');
  }));
  const narrow = () => matchMedia('(max-width: 640px)').matches;
  let page = 0;
  function setPage(p) {
    page = p; document.body.classList.toggle('p0', p === 0); document.body.classList.toggle('p1', p === 1);
    document.querySelectorAll('#pages button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.p === p ? 'true' : 'false'));
  }
  $('pages').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setPage(+b.dataset.p); });
  function buildUp() {
    if (!playing) { play(); rise = { bar: Math.floor(gt / S.meter) }; } else rise = { bar: Math.floor(gt / S.meter) + 1 };
    status('Building up: hats, then kick and snare, bass, chords and melody, one bar each');
  }
  $('scene').addEventListener('change', e => { const id = e.target.value; if (!id) return; loadScene(id, false); e.target.value = ''; });
  $('carols').addEventListener('click', e => {
    const b = e.target.closest('[data-carol]'); if (!b) return;
    const y = b.getBoundingClientRect().top; if (playing) stop(); loadScene(b.dataset.carol, true);
    window.scrollBy({ top: b.getBoundingClientRect().top - y, behavior: 'instant' });   // more chords above would push it away
    if (e.detail) b.blur();   // a click or tap: leave Space for play and stop
  });
  // a song that comes with settings kept behind "More" opens that panel, so you can see them
  const showSettings = () => {
    const L = S.lead, B = S.bass, D = S.drums, open = id => { if ($(id) && $(id).hidden) document.querySelector(`.moreb[aria-controls="${id}"]`).click(); };
    if (L.part || L.inter || L.div !== 1 || L.rot || L.evolve) open('leadMore');
    if (B.div !== 1 || B.rot) open('bassMore');
    if (D.evolve) open('drumsMore');
    const i = S.drums.rows.findIndex(r => r.rot); if (i >= 0) selectRow(i);
  };
  // the line under Start; `must` keeps it on screen on a phone too
  const note = (text, must) => { const el = $('sceneNote'); el.textContent = text; el.classList.toggle('must', !!must); };
  const yours = kept => (kept ? 'Undo brings yours back, the one kept behind “Swap melodies” too, until you reload the page.' : 'Undo brings yours back.');
  function loadScene(id, start) {
    const kept = !!S.lead.old;
    applyScene(id); pickBar = -1; peekBar = 0; melBar = 0; melPin = false; refresh(); commit(); showSettings();
    const sc = T.SN[id]; note(`${sc.name}: ${T.KEYS[S.key]} ${T.SC[S.scale].name.toLowerCase()}, ${S.bpm} bpm.`);
    const bell = S.lead.part ? ' The bell’s notes are on the Bell line over the melody.' : '';
    const vols = volsSaid() ? ` ${volsSaid()}.` : '';
    status(long() ? `Loaded ${sc.name}. Its notes are on the Melody grid, bar by bar.${bell}${vols} ${yours(kept)}` : `Loaded ${sc.name}.${bell}${vols} ${yours(kept)}`);
    if (long() && playing) { stop(); start = true; }   // a song of many bars starts from bar 1
    if (start && !playing) play();
  }
  $('surprise').addEventListener('click', () => {
    const kept = !!S.lead.old, msg = surprise(), said = `Surprise: ${msg}. ${volsSaid() ? volsSaid() + '. ' : ''}${yours(kept)}`; refresh(); commit(); note(said, kept);
    showSettings();
    if (!playing) play();
    status(said);
  });
  $('compose').addEventListener('click', () => { const n = compose(); if (long()) melPin = true; paintLane('lead'); melNav(); updateInfo(); commit(); status(`New melody${barSaid()}: ${n === 2 ? 'a phrase, then its answer' : 'one phrase'}`); if (!playing) play(); });
  // with "Melody follows chords" on, some genre chords move a scale note to one of their own
  const bends = () => S.follow && S.roots.some((_, i) => [0, ...splitAt(i).map(c => c[0])].some(p => Object.keys(chord(i, p).adj || {}).length));
  const BENT = '“Melody follows chords” is on, so some chords here bend a note outside the scale';
  const DO = {
    rise: buildUp,
    share: toggleShare,
    copyShare: quickShare,
    scramble: () => { randomNotes(); if (long()) melPin = playing; paintLane('lead'); melNav(); updateInfo(); commit(); status(bends() ? `Random notes${barSaid()} on your scale’s rows. ${BENT}` : `Random notes${barSaid()}, still in the scale`); },
    leadClr: () => { const had = S.lead.g.some(r => r.includes(1)); delete S.lead.mine; S.lead.g = grid(S.lead.g.length, Math.max(16, S.lead.len)); paintLane('lead'); updateInfo(); commit(); if (had && long()) status(`Cleared all ${melBars()} bars of the melody. Undo brings them back.`); },
    leadHome: () => {
      if (!S.lead.mine) { status('Nothing to go back to: there are no Evolve changes since you last edited or loaded the melody.'); return; }
      S.lead.g = S.lead.mine; delete S.lead.mine; paintLane('lead'); updateInfo(); commit(); status('Back to your melody');
    }
  };
  document.querySelectorAll('[data-do]').forEach(b => b.addEventListener('click', () => DO[b.dataset.do]()));
  // The other melody kept with the song (your notes from an old save, or a carol's tune): one button trades them,
  // each with its own melody settings. Scale, chords, meter, the other loops and Mute stay as they are. Notes are not
  // rewritten: like everything on the grid they play in your scale. The status line says what is different now.
  $('oldNotes').addEventListener('click', () => {
    const other = S.lead.old; if (!other) return;
    const followed = S.follow, { scale, follow, meter, waltz, ...lane } = other;
    delete S.lead.old;
    const keep = Object.assign(JSON.parse(JSON.stringify(S.lead)), { scale: S.scale, follow: S.follow, meter: S.meter, waltz: S.waltz });
    const gone = moveLane(lane, meter, S.meter).lost;   // the two follow the meter together; only a hand-made code could differ
    S.follow = follow; S.lead = Object.assign(lane, { mute: keep.mute, old: keep });
    melBar = 0; melPin = false; note(''); refresh(); commit(); showSettings();
    const L = S.lead, changed = k => L[k] !== keep[k];
    const shown = sel => document.querySelector(sel).selectedOptions[0].textContent;   // the words the control shows
    const also = [follow !== followed && `“Melody follows chords” is ${follow ? 'on' : 'off'}`,
      changed('voice') && `Sound: ${shown('#leadVoice')}`,
      changed('vol') && `Volume: ${Math.round(L.vol * 100)}%`,
      changed('len') && `Length: ${fmt('lead.len', L.len)}`,
      changed('div') && `Speed: ${shown('[data-k="lead.div"]')}`,
      changed('rot') && `Phase: ${shown('#leadRot')}`,
      changed('evolve') && `Evolve: ${fmt('lead.evolve', L.evolve)}`,
      changed('part') && `Pärt voice: ${shown('[data-k="lead.part"]')}`,
      changed('inter') && `Interlock: ${L.inter ? 'on' : 'off'}`,
      scale !== S.scale && `It was put away in ${T.SC[scale].name} and now plays in your scale, ${T.SC[S.scale].name}`,
      gone && `${gone} ${gone === 1 ? 'note' : 'notes'} did not fit the bar`].filter(Boolean);
    status(`Swapped. ${also.map(a => `${a}. `).join('')}The same button swaps back.`);
  });
  $('bassClr').addEventListener('click', () => { S.bass.g = grid(MAX_BASS); S.bass.tpl = 'custom'; refresh(); commit(); });
  $('drumsClr').addEventListener('click', () => { S.drums.rows.forEach(r => { r.c = Array(16).fill(0); delete r.mine; }); S.drums.groove = 'custom'; refresh(); commit(); status('Cleared all drum rows. Undo brings them back.'); });
  $('drumHome').addEventListener('click', () => {
    if (!S.drums.rows.some(r => r.mine)) { status('Nothing to go back to: there are no Evolve changes since you last edited or loaded the drums.'); return; }
    S.drums.rows.forEach(r => { if (r.mine) { r.c = r.mine; delete r.mine; } }); paintLane('drums'); syncEuclid(); updateInfo(); commit(); status('Back to your drums');
  });

  // Idea buttons in the "Why it always sounds good" section
  const ACT = {
    scramble: () => { const was = S.scale; if (T.SC[S.scale].safe < 5) S.scale = S.scale === 'major' ? 'majPent' : 'minPent'; randomNotes(); status(`Random notes${barSaid()} from ${T.SC[S.scale].name.toLowerCase()}.${S.scale === was ? '' : ' The scale changed, so the whole melody sounds different.'}${bends() ? ` ${BENT}.` : ''} Undo puts yours back.`); },
    nextscale: () => { const i = T.SCALES.findIndex(s => s.id === S.scale), sc = T.SCALES[(i + 1) % T.SCALES.length]; S.scale = sc.id; status(`${sc.name}: ${sc.mood}. Same pattern, new mood. Undo puts it back.`); },
    evolve: () => { S.lead.evolve = 60; S.drums.evolve = 40; status('Evolve is on. Listen for small changes at the end of every second loop. Undo puts it back.'); }
  };
  document.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
    const a = b.dataset.act;
    if (a.startsWith('scene:')) { loadScene(a.slice(6), true); scrollToInst(); return; }
    if (a.startsWith('groove:')) { const id = a.slice(7); applyGroove(id, true); status(`${grooveSaid(id)}. Undo puts it back.`); }
    else if (a.startsWith('eu:')) {
      const [k, n] = a.slice(3).split(',').map(Number), row = S.drums.rows[4], before = sndName(row.snd), was = { mute: row.mute, rot: row.rot, level: row.level };
      delete row.mine; row.len = n; row.c = T.euclid(k, n).concat(Array(16 - n).fill(0)); giveSound(row, n === 12 ? 'cowbell' : 'clave'); if (!row.level) row.level = 1; row.mute = false; row.rot = 0; S.drums.groove = 'custom';
      selectRow(4); status(`E(${k},${n}): ${EU[k + ',' + n]}, on the ${before} row, which now plays ${sndName(row.snd)}.${was.mute ? ' That row is no longer muted.' : ''}${was.level !== 1 && row.level === 1 ? ' Its volume is 100% now.' : ''}${was.rot ? ' Its Phase is off now.' : ''}${S.drums.mute ? ' The drums are muted: press “Muted” to hear it.' : ''} Undo puts it back.`);
    } else if (ACT[a]) ACT[a]();
    refresh(); commit(); showSettings(); if (!playing) play(); scrollToInst();
  }));
  function scrollToInst() { const el = $('L-lead'); if (el.getBoundingClientRect().top < 0 || el.getBoundingClientRect().top > innerHeight) el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); }

  let stT = 0;
  function status(msg) { const el = $('status'); el.textContent = msg; el.classList.add('on'); clearTimeout(stT); stT = setTimeout(() => el.classList.remove('on'), Math.min(8000, Math.max(3200, msg.length * 60))); }

  /* ================= share ================= */
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function pipe(bytes, Stream, fmtName) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Stream(fmtName))).arrayBuffer()); }
  async function encode() {
    const o = JSON.parse(JSON.stringify(S));
    o.lead.g = o.lead.g.map(r => (r.length > 16 || r.includes(2) ? '=' + Array.from(r, v => v || 0).join('') : parseInt(r.join(''), 2).toString(36))); o.bass.g = o.bass.g.map(r => parseInt(r.join(''), 2).toString(36));
    delete o.lead.mine; o.drums.rows.forEach(r => { delete r.mine; r.c = r.c.join(''); });
    let bytes = new TextEncoder().encode(JSON.stringify(o)), z = '';
    if (window.CompressionStream) { try { bytes = await pipe(bytes, CompressionStream, 'deflate-raw'); z = 'z'; } catch (_) {} }
    return `E1${z}.${b64(bytes)}`;
  }
  function extractCode(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const m = /(?:^|[#?&](?:s|song)=|#)(E1z?\.[A-Za-z0-9_-]+)/.exec(s);
    return m ? m[1] : s.replace(/\s+/g, '');
  }
  function shareUrl(code) {
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      const u = new URL(location.href);
      u.hash = code;
      return u.href;
    }
    return code;
  }
  async function decode(code) {
    const clean = extractCode(code);
    const m = /^E1(z?)\.([A-Za-z0-9_-]+)$/.exec(clean);
    if (!m) throw new Error('That does not look like a song link or code.');
    let bytes = unb64(m[2]);
    if (m[1]) { if (!window.DecompressionStream) throw new Error('This browser cannot read compressed codes.'); bytes = await pipe(bytes, DecompressionStream, 'deflate-raw'); }
    const o = JSON.parse(new TextDecoder().decode(bytes));
    const row = v => (typeof v !== 'string' ? v : v[0] === '=' ? v.slice(1).split('').map(Number) : parseInt(v, 36).toString(2).padStart(16, '0').slice(-16).split('').map(Number));
    if (o.lead && Array.isArray(o.lead.g)) o.lead.g = o.lead.g.map(row);
    if (o.bass && Array.isArray(o.bass.g)) o.bass.g = o.bass.g.map(row);
    if (o.drums && Array.isArray(o.drums.rows)) o.drums.rows.forEach(r => { if (typeof r.c === 'string') r.c = r.c.split('').map(Number); });
    return o;
  }
  const canLink = () => location.protocol === 'http:' || location.protocol === 'https:';
  const canNativeShare = () => canLink() && typeof navigator.share === 'function';
  const songSummary = () => {
    const base = S.from && T.SN[S.from] ? T.SN[S.from].name : 'a tune';
    const leadName = (T.LEAD_V.find(x => x[0] === S.lead.voice) || ['', S.lead.voice])[1].toLowerCase();
    return `${base} (${T.KEYS[S.key]} ${T.SC[S.scale].name.toLowerCase()}, ${leadName}, ${S.bpm} bpm)`;
  };
  // the link or code carries the whole song, a melody kept behind the Swap button included
  const shareSays = () => {
    $('copyLink').hidden = !canLink();
    $('copyMsg').hidden = !canLink();
    $('nativeShare').hidden = !canNativeShare();
    $('copyCode').classList.toggle('go', !canLink());
    document.querySelector('label[for="shareOut"]').textContent = `Share your favorite tune — show what you’ve cooked up! (${canLink() ? 'Direct link' : 'Song code'}${S.lead.old ? ', including your swapped melody' : ''})`;
  };
  let shareTurn = 0;   // of two changes in quick succession, the later one's code is the one that stays
  const shareNow = async () => { if ($('sharePanel').hidden) return; shareSays(); const turn = ++shareTurn, code = await encode(); if (turn === shareTurn) $('shareOut').value = shareUrl(code); };
  async function toggleShare() {
    const p = $('sharePanel'), open = p.hidden; p.hidden = !open;
    document.querySelectorAll('[data-do="share"]').forEach(b => b.setAttribute('aria-expanded', open ? 'true' : 'false'));
    if (open) { shareSays(); $('shareOut').value = shareUrl(await encode()); p.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' }); }
  }
  async function quickShare() {
    const code = await encode(), url = shareUrl(code);
    if (canLink()) { try { history.replaceState(null, '', '#' + code); } catch (_) {} }
    if ($('sharePanel').hidden) {
      $('sharePanel').hidden = false;
      document.querySelectorAll('[data-do="share"]').forEach(b => b.setAttribute('aria-expanded', 'true'));
    }
    shareSays();
    await copyText(url, canLink() ? 'Link to your tune' : 'Song code');
  }
  async function copyText(val, label) {
    const t = $('shareOut'); t.value = val;
    try { await navigator.clipboard.writeText(val); status(`${label} copied — send it and show what you cooked up!`); }
    catch (_) { t.focus(); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (_) {} status(ok ? `${label} copied — send it and show what you cooked up!` : `${label} selected: copy it with Ctrl or Cmd + C`); }
  }
  $('copyLink').addEventListener('click', async () => {
    shareSays(); const code = await encode(), url = shareUrl(code);
    try { history.replaceState(null, '', '#' + code); } catch (_) {}
    await copyText(url, 'Song link');
  });
  $('copyMsg').addEventListener('click', async () => {
    shareSays(); const code = await encode(), url = shareUrl(code);
    try { history.replaceState(null, '', '#' + code); } catch (_) {}
    const msg = `Listen to what I cooked up in The Kitchen — ${songSummary()}: ${url}`;
    await copyText(msg, 'Invite message & link');
  });
  $('nativeShare').addEventListener('click', async () => {
    const code = await encode(), url = shareUrl(code);
    try { history.replaceState(null, '', '#' + code); } catch (_) {}
    try { await navigator.share({ title: 'The Kitchen — Let them cook', text: `Listen to what I cooked up in The Kitchen — ${songSummary()}:`, url }); }
    catch (_) {}
  });
  $('copyCode').addEventListener('click', async () => {
    shareSays(); const code = await encode();
    await copyText(code, 'Song code');
  });
  async function loadShared(raw, fromUrl) {
    const s = String(raw || '').trim(), sm = /^(?:#?(?:scene:)?([a-z0-9_-]+))$/i.exec(s);
    if (sm && T.SN[sm[1]]) {
      const kept = !fromUrl && !!S.lead.old;
      applyScene(sm[1]); barIds = []; pickBar = -1; peekBar = 0; melBar = 0; melPin = false;
      refresh(); if (fromUrl) { saved = JSON.stringify(S); savedIds = barIds.slice(); updUndo(); } else commit();
      showSettings(); shareSays();
      const sc = T.SN[sm[1]];
      note(`${sc.name}: ${T.KEYS[S.key]} ${T.SC[S.scale].name.toLowerCase()}, ${S.bpm} bpm. Press Play to listen.`);
      status(`Loaded ${sc.name}.${kept ? ' ' + yours(kept) : ''}`);
      return true;
    }
    const o = await decode(s), kept = !fromUrl && !!S.lead.old;
    movedNote = ''; movedTune = false; S = fix(o); barIds = [];
    note(movedNote || (fromUrl ? 'Shared song loaded — press Play to listen!' : ''), !!movedNote || fromUrl);
    refresh();
    if (fromUrl) { saved = JSON.stringify(S); savedIds = barIds.slice(); updUndo(); } else commit();
    showSettings(); shareSays();
    status((movedNote ? 'Song loaded. Read the note at the top.' : fromUrl ? 'Shared song loaded — press Play to listen!' : kept ? 'Song loaded.' : 'Song loaded') + (kept ? ` ${yours(kept)}` : ''));
    return true;
  }
  $('loadCode').addEventListener('click', async () => {
    try { await loadShared($('shareIn').value, false); }
    catch (err) { status(err && err.message && err.message.length < 90 ? err.message : 'Could not read that link or code.'); }
  });

  /* ================= visuals ================= */
  const ph = { lead: -1, bass: -1, drums: [-1, -1, -1, -1, -1] };
  let flashes = [], dirty = false;
  function movePh(lane, s) {
    if (ph[lane] === s) return;
    cells[lane].forEach(row => { if (ph[lane] >= 0) row[ph[lane]].classList.remove('ph'); if (s >= 0) row[s].classList.add('ph'); });
    ph[lane] = s;
  }
  function movePhRow(ri, s) {
    const p = ph.drums[ri]; if (p === s) return;
    if (p >= 0) cells.drums[ri][p].classList.remove('ph');
    cells.drums[ri][s].classList.add('ph'); ph.drums[ri] = s;
  }
  function clearPh() { heardStep = -1; document.querySelectorAll('.c.ph').forEach(c => c.classList.remove('ph')); ph.lead = ph.bass = -1; ph.drums = [-1, -1, -1, -1, -1]; document.querySelectorAll('.chip.on').forEach(c => c.classList.remove('on')); curChip = -1; }
  function show(it) {
    const L = S.lead, B = S.bass, a = at(L.len, L.div, L.rot, it.g), b = at(B.len, B.div, B.rot, it.g);
    if (a) {
      if (long()) {
        if (!melPin && Math.floor(a.s / S.meter) !== melBar) showBar(Math.floor(a.s / S.meter));
        const c = a.s - melBar * S.meter; movePh('lead', c >= 0 && c < S.meter ? c : -1);
      } else movePh('lead', a.s);
    }
    if (b) movePh('bass', b.s);
    S.drums.rows.forEach((r, ri) => { const x = at(r.len, 1, r.rot, it.g); if (x) movePhRow(ri, x.s); });
    if (!reduce) { const now = performance.now(); it.fired.forEach(([ln, r, s]) => { const el = cells[ln][r] && cells[ln][r][s - base(ln)]; if (el) { el.classList.add('f'); flashes.push([el, now]); } }); }
    curBar = it.bar; curPos = it.pos; heardStep = it.g;
    const ci = mod(it.bar, S.roots.length);
    if (chordView || S.follow) { const vk = ci + ':' + partAt(ci, it.pos); if (vk !== viewKey) { viewKey = vk; labelLead(); } }
    if (S.lead.part) labelBell();   // a new pass of the loop may lie over other chords
    if (ci !== curChip) { const chips = $('chips').children; if (chips[curChip]) chips[curChip].classList.remove('on'); if (chips[ci]) chips[ci].classList.add('on'); curChip = ci; }
    if (it.pos % beatOf() === 0) $('pos').innerHTML = `${esc(it.ch.name)} <span>· bar ${ci + 1} of ${S.roots.length} · beat ${it.pos / beatOf() + 1}</span>`;
    const half = it.pos >= 8 ? 1 : 0; document.querySelectorAll('#pages button').forEach(x => x.classList.toggle('live', +x.dataset.p === half));
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const scope = $('scope'), sx = scope.getContext('2d'); let wave = null, scopeIdle = false;
  function drawScope() {
    const w = scope.clientWidth, h = scope.clientHeight; if (!w) return;
    if (!playing && scopeIdle) return;
    const dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (scope.width !== W || scope.height !== H) { scope.width = W; scope.height = H; }
    sx.clearRect(0, 0, W, H); sx.strokeStyle = getComputedStyle(document.body).getPropertyValue('--ice').trim() || '#a9c8ff'; sx.lineWidth = 1.5 * dpr; sx.beginPath();
    if (playing && Snd.ctx) {
      if (!wave) wave = new Uint8Array(1024); Snd.wave(wave);
      for (let i = 0; i < wave.length; i += 2) { const x = i / wave.length * W, y = wave[i] / 255 * H; i ? sx.lineTo(x, y) : sx.moveTo(x, y); }
      scopeIdle = false;
    } else { sx.moveTo(0, H / 2); sx.lineTo(W, H / 2); scopeIdle = true; }
    sx.stroke();
  }
  function frame() {
    const ctx = Snd.ctx;
    if (ctx && playing) { const now = ctx.currentTime - (ctx.outputLatency || 0); while (q.length && q[0].t <= now) show(q.shift()); }
    if (flashes.length) { const t = performance.now(); flashes = flashes.filter(([el, t0]) => { if (t - t0 > 110) { el.classList.remove('f'); return false; } return true; }); }
    if (dirty) { dirty = false; paintLane('lead'); paintLane('drums'); syncEuclid(); updUndo(); shareNow(); }
    drawScope();
    requestAnimationFrame(frame);
  }

  /* ================= keyboard and lifecycle ================= */
  let byPointer = false;   // was the thing that has the focus reached by mouse or finger, or with the keyboard?
  addEventListener('pointerdown', () => { byPointer = true; }, true);
  addEventListener('keydown', e => { if (e.key === 'Tab' || e.key === 'Enter' || e.key.startsWith('Arrow')) byPointer = false; }, true);
  addEventListener('keydown', e => {
    const tag = e.target.tagName, typing = /TEXTAREA|SELECT/.test(tag) || (tag === 'INPUT' && !/range|checkbox/.test(e.target.type));
    const clicked = byPointer && (tag === 'BUTTON' || tag === 'SUMMARY' || tag === 'SELECT' || (tag === 'INPUT' && /checkbox|range/.test(e.target.type)));
    if (e.key === ' ' && (e.shiftKey || clicked || !/BUTTON|INPUT|TEXTAREA|SELECT|SUMMARY|A/.test(tag))) { e.preventDefault(); if (clicked) e.target.blur(); toggle(); }
    else if ((e.metaKey || e.ctrlKey) && !typing && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if ((e.metaKey || e.ctrlKey) && !typing && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
  });
  document.addEventListener('visibilitychange', () => {
    const ctx = Snd.ctx; if (!document.hidden && playing && ctx && ctx.state !== 'running') { ctx.resume().catch(() => {}); }
  });

  Sampler.onChange(id => {
    const st = Sampler.state(id), el = $('status'), busy = el.classList.contains('on') && !/^(Loading sound…|Sound ready)$/.test(el.textContent);
    const said = st === 'loading' ? 'Loading sound…' : st === 'ready' ? 'Sound ready' : 'That sound did not load, so a stand-in plays.';
    // never cover another message that is still being read; a failed sound is added to it
    if (!busy) status(said); else if (st !== 'loading' && st !== 'ready' && !el.textContent.includes(said)) status(`${el.textContent} ${said}`);
  });

  function urlTarget() {
    const h = decodeURIComponent((location.hash || '').slice(1)).trim();
    if (h) return h;
    try { const p = new URLSearchParams(location.search); return (p.get('s') || p.get('song') || p.get('scene') || '').trim(); } catch (_) { return ''; }
  }
  addEventListener('hashchange', () => {
    const t = urlTarget();
    if (!t) return;
    encode().then(cur => { if (extractCode(t) !== cur) loadShared(t, false).catch(() => {}); });
  });

  async function boot() {
    fillSelects(); makeGrid('lead'); makeGrid('bass'); makeGrid('drums');
    const shared = urlTarget();
    let fromUrl = false;
    if (shared) {
      try {
        const sm = /^(?:scene:)?([a-z0-9_-]+)$/i.exec(shared);
        if (sm && T.SN[sm[1]]) { applyScene(sm[1]); fromUrl = 'scene'; }
        else { S = fix(await decode(shared)); fromUrl = 'song'; }
      } catch (_) {}
    }
    if (!fromUrl) {
      let st = null;
      try { const j = localStorage.getItem('endless.v1'); if (j) st = JSON.parse(j); } catch (_) {}
      if (st) S = fix(st); else applyScene(window.ENDLESS_DEFAULT_SCENE || 'night');
    }
    saved = JSON.stringify(S);
    selectRow(0); refresh(); savedIds = barIds.slice(); showSettings();
    if (movedNote) { note(movedNote, true); status(movedTune ? 'Your saved carol changed. Read the note at the top.' : 'Your saved song changed a little. Read the note at the top.'); }
    else if (fromUrl === 'song') { note('Shared song loaded — press Play to listen!', true); status('Shared song loaded — press Play to listen!'); }
    else if (fromUrl === 'scene') { const sc = T.SN[S.from] || Object.values(T.SN).find(x => x.id === shared.replace(/^scene:/i, '')); if (sc) { note(`${sc.name}: ${T.KEYS[S.key]} ${T.SC[S.scale].name.toLowerCase()}, ${S.bpm} bpm. Press Play to listen.`, true); status(`Loaded ${sc.name} — press Play to listen!`); } }
    requestAnimationFrame(frame);
  }
  boot();

})();
