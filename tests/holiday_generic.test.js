'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function loadEngine() {
  const sandbox = {
    console, Math, Number, String, Array, Object, Set, Map, WeakMap,
    Float32Array, Uint8Array, Promise, Error, RegExp, JSON, parseInt, isFinite,
    setTimeout, clearTimeout,
    navigator: { userAgent: 'Macintosh', audioSession: {} }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const file of ['theory.js', 'beats.js', 'bass.js', 'audio.js', 'genres.js', 'songs.js', 'instruments.js', 'synths.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sandbox, { filename: file });
  }
  return sandbox;
}

test('generic branding: RPG & Fantasy replaces Final Fantasy and commercial brand names are absent from labels', () => {
  const { T, GENRES, GENRE_SCENES, INSTRUMENTS } = loadEngine();

  // Genre renamed to RPG & Fantasy
  assert.ok(GENRES.some(g => g.id === 'rpg' && g.label === 'RPG & Fantasy'), 'RPG & Fantasy genre exists');
  assert.ok(!GENRES.some(g => g.id === 'ff' || /final fantasy/i.test(g.label)), 'No Final Fantasy genre');
  assert.ok(GENRE_SCENES.some(s => s.id === 'g_rpg' && /RPG & Fantasy/i.test(s.name)), 'RPG & Fantasy scene exists');

  // Check all user-facing labels & descriptions for trademarked game/instrument/franchise titles
  const banned = /\b(final fantasy|zanarkand|aerith|uematsu|shimomura|evangelion|gatchaman|star wars|lord of the rings|pirates of the caribbean|interstellar|inception|rhodes piano|wurlitzer piano|roland tr-|808 bass|808 kick|909 kick)\b/i;

  for (const g of GENRES) {
    assert.doesNotMatch(g.label, banned, `Genre label clean: ${g.label}`);
    for (const p of g.progs) {
      assert.doesNotMatch(p.n, banned, `Prog name clean: ${p.n}`);
      assert.doesNotMatch(p.a, banned, `Prog about clean: ${p.a}`);
    }
  }
  for (const inst of INSTRUMENTS.list) {
    assert.doesNotMatch(inst.name, banned, `Instrument name clean: ${inst.name}`);
  }
  for (const [, name] of T.SOUNDS) {
    assert.doesNotMatch(name, banned, `Drum sound name clean: ${name}`);
  }
  for (const g of T.GROOVES) {
    assert.doesNotMatch(g.name, banned, `Groove name clean: ${g.name}`);
    if (g.about) assert.doesNotMatch(g.about, banned, `Groove about clean: ${g.about}`);
  }
  for (const b of T.BASS) {
    assert.doesNotMatch(b.name, banned, `Bass name clean: ${b.name}`);
    if (b.about) assert.doesNotMatch(b.about, banned, `Bass about clean: ${b.about}`);
  }
});
