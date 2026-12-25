'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');

const ROOT = path.resolve(__dirname, '..');

const sandbox = { console, Math, Number, String, Array, Object, Set, Map };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'theory.js'), 'utf8'), sandbox);
const { T } = sandbox;

function bench(name, iterations, maxMs, fn) {
  // Warmup
  for (let i = 0; i < Math.min(200, iterations); i++) fn(i);
  const t0 = performance.now();
  for (let i = 0; i < iterations; i++) fn(i);
  const elapsed = performance.now() - t0;
  const opsSec = Math.round((iterations / elapsed) * 1000);
  console.log(`[bench] ${name}: ${elapsed.toFixed(2)} ms for ${iterations} ops (${opsSec.toLocaleString()} ops/s, budget <= ${maxMs} ms)`);
  assert.ok(elapsed <= maxMs, `${name} exceeded latency budget: ${elapsed.toFixed(2)} ms > ${maxMs} ms`);
}

bench('T.euclid(k, 16) rhythm generation', 20000, 250, i => {
  T.euclid((i % 15) + 1, 16, i % 4);
});

bench('T.tVoice Arvo Pärt tintinnabuli lookup', 50000, 250, i => {
  T.tVoice(55 + (i % 24), [0, 3, 7], i & 1 ? 1 : -1);
});

bench('T.sync groove syncopation index', 20000, 250, i => {
  T.sync([1, 0, i & 1, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0], false);
});

bench('T.padChord + T.chordLabel harmony resolution', 20000, 300, i => {
  const sc = T.SCALES[i % T.SCALES.length];
  T.padChord(sc.semis, i % 7);
  T.chordLabel(i % 12, 'maj7', (i + 4) % 12, 0);
});
