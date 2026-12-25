'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');

const ROOT = path.resolve(__dirname, '..');

function loadAll() {
  const sandbox = {
    console, Math, Number, String, Array, Object, Set, Map, WeakMap,
    Float32Array, Uint8Array, Promise, Error, RegExp, JSON, parseInt, isFinite,
    setTimeout, clearTimeout,
    navigator: { userAgent: 'Macintosh', audioSession: {} }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const file of ['theory.js', 'beats.js', 'bass.js', 'audio.js', 'genres.js', 'songs.js', 'instruments.js', 'synths.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sandbox);
  }
  return sandbox;
}

if (global.gc) global.gc();
const memBefore = process.memoryUsage().heapUsed;
const cpuBefore = process.cpuUsage();
const t0 = performance.now();

const { T, SONGS, GENRES } = loadAll();

// Exercise 25,000 hot-path music theory + harmony allocations
for (let i = 0; i < 25000; i++) {
  const sc = T.SCALES[i % T.SCALES.length];
  const ch = T.padChord(sc.semis, i % sc.semis.length);
  T.fitMap(sc.semis, ch);
  T.euclid(5, 16, i % 16);
}

const wallMs = performance.now() - t0;
const cpu = process.cpuUsage(cpuBefore);
const cpuMs = (cpu.user + cpu.system) / 1000;
const heapDeltaMB = (process.memoryUsage().heapUsed - memBefore) / (1024 * 1024);

console.log(`[profile] Engine boot + 25k harmony/rhythm cycles (${SONGS.length} carols, ${GENRES.length} genres):`);
console.log(`          wall=${wallMs.toFixed(1)} ms | cpu=${cpuMs.toFixed(1)} ms | heapDelta=${heapDeltaMB.toFixed(2)} MB`);

assert.ok(cpuMs < 1500, `CPU profile regression: ${cpuMs.toFixed(1)} ms >= 1500 ms`);
assert.ok(heapDeltaMB < 80, `Heap allocation regression: ${heapDeltaMB.toFixed(2)} MB >= 80 MB`);
