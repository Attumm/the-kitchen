/* Endless: more synthesized instruments, for the sounds that are electronic in real life
   (and the gamelan metals and organs, which synthesis does well). Adds to Snd; changes nothing there. */
(function () {
  'use strict';
  const L = Snd.lab, V = L.V;
  const O = (type, f, t, end, detune) => { const o = L.ctx.createOscillator(); if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type); o.frequency.value = f; if (detune) o.detune.value = detune; o.start(t); o.stop(end); return o; };
  const G = v => { const g = L.ctx.createGain(); if (v !== undefined) g.gain.value = v; return g; };
  const F = (type, f, q) => { const x = L.ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; if (q !== undefined) x.Q.value = q; return x; };
  const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; };
  // a waveform from its overtones, built once per audio context
  const waves = new WeakMap();
  function wave(name, partials) {
    let m = waves.get(L.ctx); if (!m) waves.set(L.ctx, m = {});
    if (!m[name]) { const re = new Float32Array(partials.length + 1), im = new Float32Array(partials.length + 1); partials.forEach((a, i) => { im[i + 1] = a; }); m[name] = L.ctx.createPeriodicWave(re, im); }
    return m[name];
  }
  const shapes = new Map();
  function drive(k) {
    if (!shapes.has(k)) { const c = new Float32Array(1024); for (let i = 0; i < c.length; i++) { const x = i * 2 / (c.length - 1) - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); } shapes.set(k, c); }
    const w = L.ctx.createWaveShaper(); w.curve = shapes.get(k); w.oversample = '2x'; return w;
  }

  function sub808(t, f, v, len, out, dirt) {
    const hold = Math.max(len, 0.45), end = t + hold + 1.2, o = L.ctx.createOscillator(), g = G(), lp = F('lowpass', dirt ? 2200 : 900);
    o.type = 'sine'; o.frequency.setValueAtTime(f * 2.6, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.045);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.66 * v, t + 0.004); g.gain.setTargetAtTime(0.0001, t + 0.02, hold * 0.75); g.gain.setTargetAtTime(0.0001, t + hold, 0.06);
    if (dirt) { const pre = G(1.6), w = drive(3.2), post = G(0.55); chain(o, pre, w, post, lp, g, out); L.done([o, pre, w, post, lp, g]); }
    else { chain(o, lp, g, out); L.done([o, lp, g]); }
    o.start(t); o.stop(end);
  }
  V.b808 = (t, f, v, len, out) => sub808(t, f, v, len, out, false);
  V.b808d = (t, f, v, len, out) => sub808(t, f, v, len, out, true);
  V.moog = function (t, f, v, len, out) { // two saws and a square an octave down into a steep, snappy filter
    const g = G(), lp1 = F('lowpass', 400, 4), lp2 = F('lowpass', 400, 0.7), mix = G(0.5);
    const end = L.env(g.gain, t, 0.003, 0.5 * v, 0.3, 0.7, len, 0.08);
    const os = [O('sawtooth', f, t, end, -7), O('sawtooth', f, t, end, 7), O('square', f / 2, t, end)];
    for (const lp of [lp1, lp2]) { lp.frequency.setValueAtTime(300 + 2400 * v, t); lp.frequency.setTargetAtTime(f * 2.2 + 120, t + 0.008, 0.11); }
    os.forEach(o => o.connect(mix)); chain(mix, lp1, lp2, g, out);
    L.done([...os, mix, lp1, lp2, g]);
  };
  V.reese = function (t, f, v, len, out) { // wide detuned saws, slowly beating
    const g = G(), lp = F('lowpass', Math.min(900, f * 6 + 150), 1.5), mix = G(0.5);
    const end = L.env(g.gain, t, 0.01, 0.42 * v, 0.2, 0.85, len, 0.12);
    const os = [O('sawtooth', f, t, end, -18), O('sawtooth', f, t, end, 18), O('sine', f / 2, t, end)];
    os.forEach(o => o.connect(mix)); chain(mix, lp, g, out);
    L.done([...os, mix, lp, g]);
  };
  V.fmbass = function (t, f, v, len, out) {
    const c = L.ctx.createOscillator(), m = L.ctx.createOscillator(), mg = G(), g = G();
    c.frequency.value = f; m.frequency.value = f;
    mg.gain.setValueAtTime(f * 5 * v, t); mg.gain.setTargetAtTime(f * 0.4, t, 0.07);
    const end = L.env(g.gain, t, 0.003, 0.5 * v, 0.35, 0.5, len, 0.08);
    chain(m, mg); mg.connect(c.frequency); chain(c, g, out);
    c.start(t); m.start(t); c.stop(end); m.stop(end);
    L.done([c, m, mg, g]);
  };
  V.organbass = function (t, f, v, len, out) { // the short, round house organ
    const g = G(), lp = F('lowpass', 2600);
    const end = L.env(g.gain, t, 0.004, 0.52 * v, 0.18, 0.55, Math.min(len, 0.4), 0.07);
    const o = O(wave('obass', [1, 0.55, 0.3, 0.12, 0, 0.06]), f, t, end);
    chain(o, lp, g, out); L.done([o, lp, g]);
  };
  V.supersaw = function (t, f, v, len, out) { // seven detuned saws, spread left to right
    const g = G(), lp = F('lowpass', 7000), hp = F('highpass', Math.max(90, f * 0.6)), sides = [];
    const end = L.env(g.gain, t, 0.008, 0.055 * v, 0.4, 0.8, len, 0.28);
    for (const [i, d] of [-24, -15, -7, 0, 7, 15, 24].entries()) { const o = O('sawtooth', f, t, end, d), p = L.ctx.createStereoPanner(); p.pan.value = (i - 3) / 4; chain(o, p, lp); sides.push(o, p); }
    chain(lp, hp, g, out); L.done([...sides, lp, hp, g]);
  };
  V.synthbrass = function (t, f, v, len, out) { // the filter opens like a breath
    const g = G(), lp = F('lowpass', 300, 1.2), mix = G(0.5);
    const end = L.env(g.gain, t, 0.025, 0.22 * v, 0.4, 0.75, len, 0.14);
    lp.frequency.setValueAtTime(f, t); lp.frequency.linearRampToValueAtTime(Math.min(9000, f * 6 + 800 * v), t + 0.07); lp.frequency.setTargetAtTime(Math.min(7000, f * 3), t + 0.08, 0.2);
    const os = [O('sawtooth', f, t, end, -8), O('sawtooth', f, t, end, 8)];
    os.forEach(o => o.connect(mix)); chain(mix, lp, g, out); L.done([...os, mix, lp, g]);
  };
  const pulse25 = []; for (let n = 1; n <= 40; n++) pulse25.push(Math.sin(Math.PI * n * 0.25) / n);
  V.chip = function (t, f, v, len, out) { // 8-bit pulse wave with a late vibrato
    const g = G(), lfo = L.ctx.createOscillator(), lg = G(0);
    const end = L.env(g.gain, t, 0.002, 0.33 * v, 0.1, 0.8, len, 0.03);
    const o = O(wave('pulse25', pulse25), f, t, end);
    lfo.frequency.value = 6; lg.gain.setValueAtTime(0, t); lg.gain.setValueAtTime(0, t + 0.18); lg.gain.linearRampToValueAtTime(14, t + 0.3); chain(lfo, lg); lg.connect(o.detune); lfo.start(t); lfo.stop(end);
    chain(o, g, out); L.done([o, lfo, lg, g]);
  };
  V.braam = function (t, f, v, len, out) { // stacked, overdriven low brass swelling open
    const g = G(), mix = G(0.22), w = drive(2.5), lp = F('lowpass', 200, 2), hold = Math.max(len, 0.9);
    const end = L.env(g.gain, t, 0.06, 0.34 * v, 0.5, 0.85, hold, 0.5);
    lp.frequency.setValueAtTime(180, t); lp.frequency.linearRampToValueAtTime(2600, t + 0.35); lp.frequency.setTargetAtTime(700, t + 0.4, 0.6);
    const os = [O('sawtooth', f, t, end, -12), O('sawtooth', f, t, end, 11), O('sawtooth', f * 2, t, end, 4), O('square', f / 2, t, end)];
    os.forEach(o => o.connect(mix)); chain(mix, w, lp, g, out); L.done([...os, mix, w, lp, g]);
  };
  V.melodica = function (t, f, v, len, out) {
    const g = G(), lp = F('lowpass', Math.min(5200, f * 7)), lfo = L.ctx.createOscillator(), lg = G(5);
    const end = L.env(g.gain, t, 0.035, 0.2 * v, 0.2, 0.85, len, 0.1);
    const reed = wave('reed', [1, 0.35, 0.6, 0.2, 0.42, 0.15, 0.25, 0.1, 0.15]);
    const os = [O(reed, f, t, end, -4), O(reed, f, t, end, 4)];
    lfo.frequency.value = 5; chain(lfo, lg); os.forEach(o => { lg.connect(o.detune); o.connect(lp); }); lfo.start(t); lfo.stop(end);
    chain(lp, g, out); L.done([...os, lfo, lg, lp, g]);
  };
  // Hammond-style drawbars with a rotating-speaker wobble
  V.organ = function (t, f, v, len, out) {
    const g = G(), trem = G(1), lfo = L.ctx.createOscillator(), depth = G(0.14), bend = G(7), pan = L.ctx.createStereoPanner(), sweep = G(0.45);
    const end = L.env(g.gain, t, 0.006, 0.2 * v, 0.1, 0.95, len, 0.06);
    const o = O(wave('b3', [0.8, 1, 0.75, 0.5, 0, 0.3, 0, 0.35, 0, 0.12, 0, 0.12]), f / 2, t, end);
    lfo.frequency.value = 6.3; chain(lfo, depth); depth.connect(trem.gain); chain(lfo, bend); bend.connect(o.detune); chain(lfo, sweep); sweep.connect(pan.pan); lfo.start(t); lfo.stop(end);
    chain(o, trem, g, pan, out); L.done([o, lfo, depth, bend, sweep, trem, g, pan]);
  };
  V.pipeorgan = function (t, f, v, len, out) {
    const g = G(), end = L.env(g.gain, t, 0.045, 0.075 * v, 0.1, 1, len, 0.3);
    const os = [O(wave('pipe', [1, 0.8, 0.45, 0.55, 0.15, 0.3, 0.05, 0.3]), f, t, end), O(wave('flue', [1, 0.2, 0.05]), f / 2, t, end), O(wave('flue', [1, 0.2, 0.05]), f * 2, t, end, 3)];
    os.forEach(o => o.connect(g)); chain(g, out); L.done([...os, g]);
  };
  // Gamelan bronze: bar overtones, each struck note doubled a few hertz apart so it shimmers like a tuned pair
  function bronze(t, f, v, out, o) {
    const g = G(); g.connect(out);
    const oscs = [];
    for (const [ratio, amp, life] of o.parts) for (const beat of [0, o.beat]) {
      const osc = O('sine', f * ratio + beat, t, t + o.decay * life + 0.05), a = G();
      a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(amp * o.amp * v * 0.5, t + o.attack); a.gain.exponentialRampToValueAtTime(0.0001, t + o.decay * life);
      chain(osc, a, g); oscs.push(osc, a);
    }
    oscs[oscs.length - 2].onended = () => { try { g.disconnect(); } catch (_) {} };
  }
  V.gangsa = (t, f, v, len, out) => bronze(t, f, v, out, { parts: [[1, 1, 1], [2.76, 0.42, 0.45], [5.4, 0.2, 0.2], [8.93, 0.08, 0.1]], beat: 7, decay: 1.1, attack: 0.001, amp: 0.3 });
  V.saron = (t, f, v, len, out) => bronze(t, f, v, out, { parts: [[1, 1, 1], [2.71, 0.22, 0.4], [5.2, 0.07, 0.2]], beat: 1.4, decay: 1.7, attack: 0.003, amp: 0.36 });
  V.slenthem = (t, f, v, len, out) => bronze(t, f, v, out, { parts: [[1, 1, 1], [2.0, 0.18, 0.5], [2.73, 0.06, 0.3]], beat: 0.9, decay: 3, attack: 0.012, amp: 0.5 });
  V.bonang = (t, f, v, len, out) => bronze(t, f, v, out, { parts: [[1, 1, 1], [1.52, 0.3, 0.5], [2.61, 0.25, 0.35], [3.9, 0.1, 0.2]], beat: 2.6, decay: 1.3, attack: 0.002, amp: 0.3 });
  V.sawlead = function (t, f, v, len, out) { // bright lead that starts to sing if the note is held
    const g = G(), lp = F('lowpass', Math.min(8000, f * 8), 1), mix = G(0.5), lfo = L.ctx.createOscillator(), lg = G(0);
    const end = L.env(g.gain, t, 0.006, 0.28 * v, 0.3, 0.7, len, 0.12);
    const os = [O('sawtooth', f, t, end, -5), O('sawtooth', f, t, end, 5)];
    lfo.frequency.value = 5.5; lg.gain.setValueAtTime(0, t); lg.gain.setValueAtTime(0, t + 0.2); lg.gain.linearRampToValueAtTime(12, t + 0.45); chain(lfo, lg); lfo.start(t); lfo.stop(end);
    os.forEach(o => { lg.connect(o.detune); o.connect(mix); }); chain(mix, lp, g, out); L.done([...os, mix, lfo, lg, lp, g]);
  };
  let lastWhine = 0;
  V.gfunk = function (t, f, v, len, out) { // West Coast whine: a high saw that slides from the note before
    const g = G(), lp = F('lowpass', Math.min(9000, f * 6), 2), o = L.ctx.createOscillator(), lfo = L.ctx.createOscillator(), lg = G(0);
    o.type = 'sawtooth'; o.frequency.setValueAtTime(lastWhine || f * 0.94, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.09); lastWhine = f;
    const end = L.env(g.gain, t, 0.015, 0.17 * v, 0.3, 0.85, len, 0.1);
    lfo.frequency.value = 5.8; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(18, t + 0.3); lfo.connect(lg); lg.connect(o.detune);
    o.start(t); lfo.start(t); o.stop(end); lfo.stop(end); chain(o, lp, g, out); L.done([o, lfo, lg, lp, g]);
  };
  V.stringsynth = function (t, f, v, len, out) { // the string machine of soul and disco
    const g = G(), lp = F('lowpass', 3800), hp = F('highpass', 180), mix = G(0.3);
    const end = L.env(g.gain, t, 0.12, 0.13 * v, 0.3, 0.9, len, 0.35);
    const os = [-14, -4, 5, 13].map(d => O('sawtooth', f, t, end, d)).concat(O('sawtooth', f * 2, t, end, 3));
    os.forEach(o => o.connect(mix)); chain(mix, lp, hp, g, out); L.done([...os, mix, lp, hp, g]);
  };

  // ---------- drum sounds that are electronic, or that synthesis does well ----------
  const D = L.D;
  const hit = (g, t, peak, attack, decay) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay); };
  // a pitched skin or block: a sine that drops in pitch
  function tone(t, v, out, f0, f1, drop, decay, peak, type) {
    const o = L.ctx.createOscillator(), g = G(); o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + drop);
    hit(g, t, peak * v, 0.002, decay); chain(o, g, out); o.start(t); o.stop(t + decay + 0.05); L.done([o, g]);
  }
  // filtered noise: the breath, skin, sand and air of percussion
  function hiss(t, v, out, type, f, q, attack, decay, peak) {
    const n = L.noise(t, t + attack + decay + 0.02), x = F(type, f, q), g = G();
    hit(g, t, peak * v, attack, decay); chain(n, x, g, out); L.done([n, x, g]);
  }
  D.kick808 = (t, v, out) => { tone(t, v, out, 130, 46, 0.09, 1.3, 1.0); Snd.duck(t, 0.55); };
  D.kick909 = (t, v, out) => { tone(t, v, out, 260, 52, 0.07, 0.32, 1.05); tone(t, v, out, 1100, 180, 0.012, 0.02, 0.35, 'triangle'); hiss(t, v, out, 'highpass', 2500, 0.7, 0.001, 0.012, 0.3); Snd.duck(t, 0.6); };
  D.trapsnare = (t, v, out) => { hiss(t, v, out, 'highpass', 2100, 0.8, 0.001, 0.2, 0.62); tone(t, v, out, 330, 215, 0.04, 0.09, 0.5, 'triangle'); hiss(t + 0.004, v, out, 'bandpass', 5200, 1.2, 0.001, 0.09, 0.4); };
  D.lofikick = (t, v, out) => { const lp = F('lowpass', 900); lp.connect(out); tone(t, v, lp, 120, 50, 0.1, 0.3, 1.0); hiss(t, v, lp, 'lowpass', 600, 0.7, 0.001, 0.05, 0.25); Snd.duck(t, 0.45); setTimeout(() => { try { lp.disconnect(); } catch (_) {} }, 2000 + (t - L.ctx.currentTime) * 1000); };
  D.lofisnare = (t, v, out) => { hiss(t, v, out, 'bandpass', 1900, 0.6, 0.002, 0.16, 0.6); tone(t, v, out, 210, 165, 0.05, 0.1, 0.45, 'triangle'); };
  D.lofihat = (t, v, out) => hiss(t, v, out, 'bandpass', 6200, 1.3, 0.002, 0.045, 0.5);
  D.boom = (t, v, out) => { tone(t, v, out, 90, 30, 0.5, 2.4, 0.95); hiss(t, v, out, 'lowpass', 380, 0.8, 0.003, 1.1, 0.6); Snd.duck(t, 0.5); };
  D.riser = function (t, v, out) {
    const n = L.noise(t, t + 1.85), x = F('bandpass', 400, 2.5), g = G();
    x.frequency.setValueAtTime(400, t); x.frequency.exponentialRampToValueAtTime(8000, t + 1.7);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * v, t + 1.7); g.gain.linearRampToValueAtTime(0.0001, t + 1.82);
    chain(n, x, g, out); L.done([n, x, g]);
  };
  D.siren = function (t, v, out) { // dub siren
    const o = L.ctx.createOscillator(), lfo = L.ctx.createOscillator(), lg = G(260), g = G();
    o.type = 'square'; o.frequency.value = 760; lfo.type = 'triangle'; lfo.frequency.value = 4;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.14 * v, t + 0.02); g.gain.setValueAtTime(0.14 * v, t + 0.6); g.gain.linearRampToValueAtTime(0.0001, t + 0.8);
    chain(lfo, lg); lg.connect(o.frequency); chain(o, F('lowpass', 3000), g, out);
    o.start(t); lfo.start(t); o.stop(t + 0.82); lfo.stop(t + 0.82); L.done([o, lfo, lg, g]);
  };
  D.crackle = function (t, v, out) { // vinyl dust and hiss, about a beat and a half
    hiss(t, v, out, 'highpass', 3500, 0.5, 0.05, 0.9, 0.05);
    for (let i = 0; i < 22; i++) { const at = t + Math.random() * 0.85; hiss(at, v, out, 'bandpass', 900 + Math.random() * 4500, 1.5, 0.0005, 0.002 + Math.random() * 0.004, 0.14 + Math.random() * 0.42); }
  };
  D.whoosh = function (t, v, out) { // air rushing past: noise through a filter that sweeps up and back
    const n = L.noise(t, t + 1.3), x = F('bandpass', 300, 1.4), g = G();
    x.frequency.setValueAtTime(260, t); x.frequency.exponentialRampToValueAtTime(3800, t + 0.7); x.frequency.exponentialRampToValueAtTime(500, t + 1.25);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9 * v, t + 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.27);
    chain(n, x, g, out); L.done([n, x, g]);
  };
  D.snap = (t, v, out) => { hiss(t, v, out, 'bandpass', 2300, 3.5, 0.001, 0.05, 1.8); hiss(t + 0.009, v, out, 'bandpass', 3400, 2, 0.001, 0.035, 0.8); };
  D.stomp = (t, v, out) => { tone(t, v, out, 130, 58, 0.06, 0.24, 0.9); hiss(t, v, out, 'lowpass', 900, 0.8, 0.002, 0.1, 0.5); };
  D.kendanglow = (t, v, out) => { tone(t, v, out, 150, 92, 0.05, 0.45, 0.8); tone(t, v, out, 236, 180, 0.03, 0.12, 0.25); hiss(t, v, out, 'lowpass', 700, 1, 0.001, 0.03, 0.3); };
  D.kendanghigh = (t, v, out) => { tone(t, v, out, 520, 410, 0.02, 0.09, 0.6); hiss(t, v, out, 'bandpass', 2400, 2.5, 0.001, 0.05, 0.7); };
  D.kethuk = (t, v, out) => { tone(t, v, out, 415, 392, 0.03, 0.14, 0.6); tone(t, v, out, 632, 610, 0.02, 0.07, 0.25); hiss(t, v, out, 'bandpass', 1500, 2, 0.001, 0.012, 0.25); };
  D.kajar = (t, v, out) => { tone(t, v, out, 880, 868, 0.02, 0.22, 0.34); tone(t, v, out, 2390, 2360, 0.02, 0.08, 0.14); };
  D.cengceng = (t, v, out) => { for (const f of [3120, 4230, 5410, 6890]) tone(t, v, out, f, f * 0.99, 0.01, 0.11, 0.07, 'square'); hiss(t, v, out, 'highpass', 6000, 0.7, 0.001, 0.12, 0.32); };
  D.surdo = (t, v, out) => { tone(t, v, out, 92, 66, 0.05, 0.7, 0.95); tone(t, v, out, 165, 150, 0.03, 0.18, 0.18); hiss(t, v, out, 'lowpass', 500, 0.7, 0.002, 0.04, 0.25); Snd.duck(t, 0.3); };
  D.tambora = (t, v, out) => { tone(t, v, out, 190, 128, 0.035, 0.26, 0.75); hiss(t, v, out, 'bandpass', 900, 1.2, 0.001, 0.09, 0.5); };
  D.scratch = function (t, v, out) { // a record pushed back and forth
    const n = L.noise(t, t + 0.34), x = F('bandpass', 900, 5), o = L.ctx.createOscillator(), og = G(), g = G();
    o.type = 'sawtooth';
    for (const [at, f] of [[0, 260], [0.08, 1150], [0.16, 220], [0.24, 900], [0.32, 240]]) { if (at) { x.frequency.exponentialRampToValueAtTime(f * 2.4, t + at); o.frequency.exponentialRampToValueAtTime(f, t + at); } else { x.frequency.setValueAtTime(f * 2.4, t); o.frequency.setValueAtTime(f, t); } }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.55 * v, t + 0.01); g.gain.setValueAtTime(0.55 * v, t + 0.29); g.gain.linearRampToValueAtTime(0.0001, t + 0.33);
    og.gain.value = 0.28; n.connect(x); o.connect(og); og.connect(x); x.connect(g); g.connect(out); o.start(t); o.stop(t + 0.34); L.done([n, x, o, og, g]);
  };
  Snd.sounds = Object.keys(D);
  Snd.voices = Object.keys(V);
})();
