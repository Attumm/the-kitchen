'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function loadEngine() {
  const sandbox = {
    console,
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    WeakMap,
    Float32Array,
    Uint8Array,
    Promise,
    Error,
    RegExp,
    JSON,
    parseInt,
    isFinite,
    setTimeout,
    clearTimeout,
    atob: s => Buffer.from(s, 'base64').toString('binary'),
    btoa: s => Buffer.from(s, 'binary').toString('base64'),
    navigator: { userAgent: 'Macintosh', audioSession: {} }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const file of ['theory.js', 'beats.js', 'bass.js', 'audio.js', 'genres.js', 'songs.js', 'instruments.js', 'synths.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sandbox, { filename: file });
  }
  return sandbox;
}

test('music theory invariants: scales, chord snapping, Euclidean rhythms, tintinnabuli, syncopation', () => {
  const { T } = loadEngine();

  // Safe=5 pentatonic scales have no semitones (1) and no tritones (6)
  for (const sc of T.SCALES.filter(s => s.safe >= 5)) {
    for (let i = 0; i < sc.semis.length; i++) {
      for (let j = i + 1; j < sc.semis.length; j++) {
        const d = T.mod(sc.semis[j] - sc.semis[i], 12);
        const ic = Math.min(d, 12 - d);
        assert.notEqual(ic, 1, `${sc.id} must not contain semitones`);
        assert.notEqual(ic, 6, `${sc.id} must not contain tritones`);
      }
    }
  }

  // Euclidean rhythms match Toussaint's canonical patterns
  assert.deepEqual(Array.from(T.euclid(3, 8)), [1, 0, 0, 1, 0, 0, 1, 0], 'Tresillo E(3,8)');
  assert.deepEqual(Array.from(T.euclid(5, 8)), [1, 0, 1, 1, 0, 1, 1, 0], 'Cinquillo E(5,8)');
  assert.deepEqual(Array.from(T.euclid(7, 12)), [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0], 'West African bell E(7,12)');
  assert.deepEqual(Array.from(T.euclid(0, 8)), Array(8).fill(0));
  assert.deepEqual(Array.from(T.euclid(8, 8)), Array(8).fill(1));

  // Tintinnabuli voice strictly picks nearest chord tone above or below
  const cMinor = [0, 3, 7];
  assert.equal(T.tVoice(60, cMinor, 1), 63);  // C4 -> Eb4 above
  assert.equal(T.tVoice(60, cMinor, -1), 55); // C4 -> G3 below
  assert.equal(T.tVoice(62, cMinor, 1), 63);  // D4 -> Eb4 above
  assert.equal(T.tVoice(62, cMinor, -1), 60); // D4 -> C4 below

  // LCM and syncopation index
  assert.equal(T.lcm(13, 11), 143);
  const straightFour = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
  const offbeatSync = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0];
  assert.equal(T.sync(straightFour, false), 0);
  assert.ok(T.sync(offbeatSync, false) > T.sync(straightFour, false));

  // Chord labels and slash spellings
  assert.equal(T.chordLabel(2, 'maj', 6, 2), 'D/F♯');
  assert.equal(T.chordLabel(0, 'min', 10, 0), 'Cm/B♭');
});

test('data integrity: all 102 instruments, 92 drum sounds, 11 carols, scenes, genres, and sound packs align', () => {
  const { T, SONGS, GENRES, GENRE_SCENES, INSTRUMENTS, Snd } = loadEngine();

  assert.equal(INSTRUMENTS.list.length, 102, '102 instruments');
  assert.equal(T.SOUNDS.length, 92, '92 drum sounds');
  assert.equal(SONGS.length, 11, '11 Christmas carols');

  // Every recorded sound pack exists in sounds/
  const soundFiles = new Set(fs.readdirSync(path.join(ROOT, 'sounds')).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3)));
  const neededPacks = new Set(['drums']);
  for (const inst of INSTRUMENTS.list) {
    if (inst.rec) neededPacks.add(inst.rec);
    else assert.equal(typeof Snd.lab.V[inst.id], 'function', `Synth voice ${inst.id} must exist`);
  }
  for (const pack of neededPacks) {
    assert.ok(soundFiles.has(pack), `Missing sound file sounds/${pack}.js`);
  }

  // Every scene, carol, and genre scene references valid scales, grooves, voices, and chord types
  const leadIds = new Set(T.LEAD_V.map(x => x[0]));
  const bassIds = new Set(T.BASS_V.map(x => x[0]));
  const padIds = new Set(T.PAD_V.map(x => x[0]));
  const drumIds = new Set(T.SOUNDS.map(x => x[0]));

  for (const sc of [...T.SCENES, ...SONGS, ...GENRE_SCENES]) {
    assert.ok(T.SC[sc.scale], `Valid scale in ${sc.id}`);
    assert.ok(T.GR[sc.groove], `Valid groove in ${sc.id}`);
    if (sc.lead && sc.lead.voice) assert.ok(leadIds.has(sc.lead.voice), `Valid lead voice in ${sc.id}`);
    if (sc.bass && sc.bass.voice) assert.ok(bassIds.has(sc.bass.voice), `Valid bass voice in ${sc.id}`);
    if (sc.pad && sc.pad.voice) assert.ok(padIds.has(sc.pad.voice), `Valid pad voice in ${sc.id}`);
    for (const bar of sc.chords || []) {
      for (const ch of bar) assert.ok(T.CHORDS[ch[2]], `Valid chord ${ch[2]} in ${sc.id}`);
    }
  }

  for (const g of T.GROOVES) {
    for (const snd of Object.values(g.snd || {})) {
      assert.ok(drumIds.has(snd), `Valid drum sound ${snd} in groove ${g.id}`);
    }
  }

  for (const g of GENRES) {
    for (const p of g.progs) {
      for (const c of p.c) assert.ok(T.CHORDS[c[1]], `Valid chord ${c[1]} in ${g.id}:${p.n}`);
    }
  }
});

test('no leftover internal artifact URLs or tags in index.html and app.js', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  assert.ok(!html.includes('claude.ai/artifact'), 'Removed broken artifact back-link');
  assert.ok(!html.includes('claude:search'), 'Replaced claude:search meta tag with standard meta tags');
  assert.ok(!app.includes('window.claude'), 'Removed window.claude.hot runtime hook');
});
