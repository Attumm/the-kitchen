/* Endless: sound engine. Everything in this file is synthesized with the Web Audio API.
   synths.js adds more synthesized sounds; sampler.js plays the recorded ones in sounds/.
   Exposes window.Snd with: init(), now(), voices, setTempoFx(bpm), duck(t), meter. */
(function () {
  'use strict';
  const Snd = {};
  let ctx = null, noiseBuf = null;
  const bus = {};

  function makeNoise() {
    const len = ctx.sampleRate * 1.5, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  /* Algorithmic reverb: stereo noise with an exponential-ish decay, slightly darker as it fades. */
  function makeImpulse(sec, decay) {
    const rate = ctx.sampleRate, len = Math.floor(rate * sec), b = ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len, env = Math.pow(1 - t, decay);
        const a = 0.35 + 0.6 * (1 - t);           // one-pole lowpass that closes over time
        lp = lp + a * ((Math.random() * 2 - 1) - lp);
        d[i] = lp * env * (i < rate * 0.008 ? i / (rate * 0.008) : 1);
      }
    }
    return b;
  }
  function satCurve(k) {
    const n = 2048, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); }
    return c;
  }

  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (_) {}
  Snd.init = function () {
    if (ctx) return ctx;
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    try { ctx = new A({ latencyHint: 'interactive' }); } catch (_) { ctx = new A(); }
    try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0); } catch (_) {}
    noiseBuf = makeNoise();

    // master: mix -> gentle tape saturation -> glue compressor -> limiter -> analyser -> out
    bus.mix = ctx.createGain(); bus.mix.gain.value = 0.9;
    const sat = ctx.createWaveShaper(); sat.curve = satCurve(1.4); sat.oversample = '2x';
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -18; glue.knee.value = 12; glue.ratio.value = 2.5; glue.attack.value = 0.01; glue.release.value = 0.2;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.08;
    bus.out = ctx.createGain(); bus.out.gain.value = 0.8;
    bus.an = ctx.createAnalyser(); bus.an.fftSize = 2048; bus.an.smoothingTimeConstant = 0.6;
    bus.mix.connect(sat); sat.connect(glue); glue.connect(lim); lim.connect(bus.out); bus.out.connect(bus.an); bus.an.connect(ctx.destination);

    // reverb send
    bus.rev = ctx.createGain(); bus.rev.gain.value = 1;
    const revHp = ctx.createBiquadFilter(); revHp.type = 'highpass'; revHp.frequency.value = 220;
    const conv = ctx.createConvolver(); conv.buffer = makeImpulse(2.8, 3.2);
    const revOut = ctx.createGain(); revOut.gain.value = 0.55;
    bus.rev.connect(revHp); revHp.connect(conv); conv.connect(revOut); revOut.connect(bus.mix);

    // ping-pong delay send, filtered feedback
    bus.dly = ctx.createGain();
    const dl = ctx.createDelay(2), dr = ctx.createDelay(2), fbl = ctx.createGain(), fbr = ctx.createGain();
    const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2600;
    const dhp = ctx.createBiquadFilter(); dhp.type = 'highpass'; dhp.frequency.value = 280;
    const pl = ctx.createStereoPanner(), pr = ctx.createStereoPanner(); pl.pan.value = -0.7; pr.pan.value = 0.7;
    fbl.gain.value = 0.42; fbr.gain.value = 0.42;
    bus.dly.connect(dhp); dhp.connect(dlp); dlp.connect(dl);
    dl.connect(pl); dl.connect(fbl); fbl.connect(dr); dr.connect(pr); dr.connect(fbr); fbr.connect(dl);
    const dOut = ctx.createGain(); dOut.gain.value = 0.5; pl.connect(dOut); pr.connect(dOut); dOut.connect(bus.mix);
    dOut.connect(bus.rev);
    bus.dl = dl; bus.dr = dr;

    // instrument buses; bass and pad get ducked by the kick
    for (const k of ['drums', 'bass', 'lead', 'pad', 'echo']) {
      const g = ctx.createGain(), duck = ctx.createGain();
      g.connect(duck); duck.connect(bus.mix);
      bus[k] = g; bus[k + 'Duck'] = duck;
    }
    // sends from instrument buses
    send(bus.lead, 0.28, 0.32); send(bus.echo, 0.3, 0.38); send(bus.pad, 0.5, 0.12); send(bus.drums, 0.1, 0); send(bus.bass, 0.04, 0);
    Snd.ctx = ctx; Snd.bus = bus;
    return ctx;
  };
  function send(src, rev, dly) {
    if (rev) { const g = ctx.createGain(); g.gain.value = rev; src.connect(g); g.connect(bus.rev); }
    if (dly) { const g = ctx.createGain(); g.gain.value = dly; src.connect(g); g.connect(bus.dly); }
  }
  Snd.now = () => (ctx ? ctx.currentTime : 0);
  Snd.resume = () => { if (ctx && ctx.state !== 'running') return ctx.resume(); };
  Snd.setTempoFx = function (bpm) {
    if (!ctx) return;
    const d = 60 / bpm * 0.75; // dotted eighth
    bus.dl.delayTime.setTargetAtTime(d, ctx.currentTime, 0.05);
    bus.dr.delayTime.setTargetAtTime(d, ctx.currentTime, 0.05);
  };
  const volSet = {};   // the first setting applies at once, so a part at 0 is silent from its first sound; later moves are smoothed
  Snd.setVol = function (k, v) {
    if (!ctx || !bus[k]) return;
    if (volSet[k]) bus[k].gain.setTargetAtTime(v, ctx.currentTime, 0.02); else { bus[k].gain.value = v; volSet[k] = true; }
  };
  Snd.ducking = 1;   // how hard the drum being played pushes the others down, set by its volume
  let duckAt = -1, duckBy = 0, duckLv = 1;
  Snd.duck = function (t, depth) {
    depth *= Snd.ducking;
    // a dip replaces everything from its time on, so a drum turned down more than the last one must not wipe a deeper dip
    // at the same moment or just after it (a roll). Drums at the same volume work as they always did
    if (Snd.ducking < duckLv && t < duckAt + 0.005 && depth <= duckBy) return;
    duckAt = t; duckBy = depth; duckLv = Snd.ducking;
    when(t, from => {
      for (const k of ['bassDuck', 'padDuck']) {
        const g = bus[k].gain;
        g.cancelScheduledValues(from); g.setValueAtTime(1, from); g.linearRampToValueAtTime(1 - depth * (k === 'padDuck' ? 1 : 0.5), from + 0.008);
        g.setTargetAtTime(1, from + 0.03, 0.08);
      }
    });
  };

  // ---------- helpers ----------
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  Snd.mtof = mtof;
  function env(g, t, a, peak, dec, sus, hold, rel) {
    // attack-decay-sustain-release on a gain AudioParam
    g.cancelScheduledValues(t); g.setValueAtTime(0.0001, t);
    g.linearRampToValueAtTime(peak, t + a);
    g.setTargetAtTime(Math.max(0.0001, peak * sus), t + a, dec / 3);
    const off = t + Math.max(a, hold);
    g.setTargetAtTime(0.0001, off, rel / 4);
    return off + rel * 1.6;
  }
  let live = 0;
  const CAP = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 26 : 64;
  function done(nodes) {
    const o = nodes[0]; live++;
    o.onended = () => { live--; nodes.forEach(n => { try { n.disconnect(); } catch (_) {} }); };
  }
  // too many sounds ringing at once: the chord (pad) and bell layers give way first, melody and bass later
  const limit = bus => (bus === 'pad' || bus === 'echo' ? CAP : CAP * 1.5);
  Snd.busy = bus => live > limit(bus);
  function noise(t, end) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    s.start(t, Math.random()); s.stop(end); return s;
  }

  // ---------- drums ----------
  const D = {};
  D.kick = function (t, v, out) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.11); o.frequency.exponentialRampToValueAtTime(42, t + 0.4);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1.15 * v, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.52);
    // click transient
    const c = noise(t, t + 0.02), cf = ctx.createBiquadFilter(), cg = ctx.createGain();
    cf.type = 'bandpass'; cf.frequency.value = 3500; cf.Q.value = 0.8;
    cg.gain.setValueAtTime(0.25 * v, t); cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.015);
    c.connect(cf); cf.connect(cg); cg.connect(out);
    done([o, g]); done([c, cf, cg]);
    Snd.duck(t, 0.55);
  };
  D.snare = function (t, v, out) {
    const n = noise(t, t + 0.3), hp = ctx.createBiquadFilter(), ng = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 1400;
    ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(0.7 * v, t + 0.002); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    n.connect(hp); hp.connect(ng); ng.connect(out);
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(170, t + 0.08);
    og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(0.6 * v, t + 0.002); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(og); og.connect(out); o.start(t); o.stop(t + 0.14);
    done([n, hp, ng]); done([o, og]);
  };
  D.clap = function (t, v, out) {
    const n = noise(t, t + 0.4), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    bp.type = 'bandpass'; bp.frequency.value = 1150; bp.Q.value = 1.4;
    g.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i < 3; i++) { const s = t + i * 0.011; g.gain.setValueAtTime(0.85 * v, s); g.gain.exponentialRampToValueAtTime(0.08 * v, s + 0.009); }
    g.gain.setValueAtTime(0.7 * v, t + 0.034); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    n.connect(bp); bp.connect(g); g.connect(out);
    done([n, bp, g]);
  };
  // 808-style metallic hat: six square waves at inharmonic ratios, band-passed
  const HAT_F = [205.3, 304.4, 369.6, 522.7, 540, 800]; // TR-808 metallic oscillator bank
  let openHat = null;   // the open hat that the next hat cuts off, and when it starts
  function hat(t, v, out, dec, isOpen) {
    // a hat cuts the open hat before it; one that comes out of turn never cuts an open hat still to come
    const ringing = openHat && (Snd.inTurn ? openHat.at <= t + 0.001 : openHat.at < t - 0.001) ? openHat : null;
    if (ringing) when(t, from => { try { ringing.g.gain.cancelScheduledValues(from); ringing.g.gain.setTargetAtTime(0.0001, from, 0.006); } catch (_) {} if (openHat === ringing) openHat = null; });
    const g = ctx.createGain(), bp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 10000; bp.Q.value = 0.9; hp.type = 'highpass'; hp.frequency.value = 7000;
    bp.connect(hp); hp.connect(g); g.connect(out);
    const end = t + dec * 1.4 + 0.02, oscs = HAT_F.map(fr => { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = fr; o.connect(bp); o.start(t); o.stop(end); return o; });
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.32 * v, t + 0.001); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    oscs[0].onended = () => [...oscs, bp, hp, g].forEach(n => { try { n.disconnect(); } catch (_) {} });
    if (isOpen) when(t, () => { if (!openHat || openHat.at <= t) openHat = { g, at: t }; });
  }
  D.hat = (t, v, out) => hat(t, v, out, 0.05 + 0.03 * v, false);
  D.open = (t, v, out) => hat(t, v, out, 0.32, true);
  D.perc = function (t, v, out) { // woody rim / conga hybrid
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(380, t + 0.05);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.55 * v, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.18);
    const c = noise(t, t + 0.02), bp = ctx.createBiquadFilter(), cg = ctx.createGain();
    bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 4;
    cg.gain.setValueAtTime(0.4 * v, t); cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);
    c.connect(bp); bp.connect(cg); cg.connect(out);
    done([o, g]); done([c, bp, cg]);
  };
  D.rim = D.perc;
  D.snareclap = (t, v, out) => { D.snare(t, v * 0.8, out); D.clap(t, v * 0.8, out); };
  D.clave = function (t, v, out) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = 2500;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5 * v, t + 0.001); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.07); done([o, g]);
  };
  D.cowbell = function (t, v, out) { // 808 cowbell: two squares at 540 and 800 Hz through a resonant band-pass
    const a = ctx.createOscillator(), b = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    a.type = b.type = 'square'; a.frequency.value = 540; b.frequency.value = 800;
    bp.type = 'bandpass'; bp.frequency.value = 800; bp.Q.value = 3;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.32 * v, t + 0.001);
    g.gain.exponentialRampToValueAtTime(0.1 * v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    a.connect(bp); b.connect(bp); bp.connect(g); g.connect(out); a.start(t); b.start(t); a.stop(t + 0.34); b.stop(t + 0.34);
    done([a, b, bp, g]);
  };
  D.conga = function (t, v, out) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(185, t + 0.04);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.6 * v, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.37); done([o, g]);
  };
  function metal(t, v, out, f, dec, amp) { // gamelan-style bronze: a fundamental plus inharmonic partials with slight beating
    const g = ctx.createGain(); g.connect(out);
    const parts = [[1, 1], [1.006, 0.6], [2.76, 0.25], [5.4, 0.08]];
    const oscs = parts.map(([r, a]) => {
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.value = f * r;
      og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(a * amp * v, t + 0.004);
      og.gain.exponentialRampToValueAtTime(0.0001, t + dec / (r > 2 ? 3 : 1));
      o.connect(og); og.connect(g); o.start(t); o.stop(t + dec + 0.05); return o;
    });
    oscs[0].onended = () => { try { g.disconnect(); } catch (_) {} };
  }
  D.gong = (t, v, out) => { metal(t, v, out, 68, 4.5, 0.55); Snd.duck(t, 0.3); };
  D.kempul = (t, v, out) => metal(t, v, out, 196, 2.2, 0.35);
  D.kenong = (t, v, out) => metal(t, v, out, 587, 1.1, 0.25);
  Snd.drum = function (name, t, v) { if (ctx && D[name]) D[name](t, v, gated(bus.drums)); };
  Snd.sounds = Object.keys(D);

  // ---------- melodic voices ----------
  const V = {};
  V.pluck = function (t, f, v, len, out) {
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o1.type = 'sawtooth'; o2.type = 'square'; o1.frequency.value = f; o2.frequency.value = f; o1.detune.value = -6; o2.detune.value = 7;
    const o2g = ctx.createGain(); o2g.gain.value = 0.35;
    lp.type = 'lowpass'; lp.Q.value = 3;
    lp.frequency.setValueAtTime(Math.min(9000, f * 9 + 1800 * v), t); lp.frequency.setTargetAtTime(Math.max(260, f * 1.3), t + 0.004, 0.09);
    const end = env(g.gain, t, 0.003, 0.32 * v, 0.35, 0.0, Math.min(len, 0.25), 0.25);
    o1.connect(lp); o2.connect(o2g); o2g.connect(lp); lp.connect(g); g.connect(out);
    o1.start(t); o2.start(t); o1.stop(end); o2.stop(end);
    done([o1, o2, o2g, lp, g]);
  };
  V.bell = function (t, f, v, len, out) { // two-operator FM, inharmonic ratio for a bell/kalimba shimmer
    const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    c.type = 'sine'; m.type = 'sine'; c.frequency.value = f; m.frequency.value = f * 1.4;
    mg.gain.setValueAtTime(f * 1.4 * 3.2 * v, t); mg.gain.exponentialRampToValueAtTime(f * 0.02, t + 1.4);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3 * v, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    m.connect(mg); mg.connect(c.frequency); c.connect(g); g.connect(out);
    c.start(t); m.start(t); c.stop(t + 1.65); m.stop(t + 1.65);
    done([c, m, mg, g]);
  };
  V.marimba = function (t, f, v, len, out) { // wooden bar: fundamental plus the 4th partial, fast decay
    const o = ctx.createOscillator(), o4 = ctx.createOscillator(), g = ctx.createGain(), g4 = ctx.createGain();
    o.type = 'sine'; o4.type = 'sine'; o.frequency.value = f; o4.frequency.value = f * 3.93;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.42 * v, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    g4.gain.setValueAtTime(0.16 * v, t); g4.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g); o4.connect(g4); g4.connect(g); g.connect(out);
    o.start(t); o4.start(t); o.stop(t + 0.6); o4.stop(t + 0.6);
    done([o, o4, g4, g]);
  };
  V.glass = function (t, f, v, len, out) { // soft square lead through a gentle lowpass, a little vibrato
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    o.type = 'square'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 2;
    lfo.frequency.value = 5.2; lg.gain.value = 6; lfo.connect(lg); lg.connect(o.detune); lg.connect(o2.detune);
    lp.type = 'lowpass'; lp.frequency.value = Math.min(6000, f * 4); lp.Q.value = 0.7;
    const o2g = ctx.createGain(); o2g.gain.value = 0.4;
    const end = env(g.gain, t, 0.012, 0.16 * v, 0.3, 0.55, len, 0.18);
    o.connect(lp); o2.connect(o2g); o2g.connect(lp); lp.connect(g); g.connect(out);
    [o, o2, lfo].forEach(x => { x.start(t); x.stop(end); });
    done([o, o2, o2g, lfo, lg, lp, g]);
  };
  V.sub = function (t, f, v, len, out) { // round bass: sine + soft triangle, short filter blip
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), g2 = ctx.createGain();
    o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 2; g2.gain.value = 0.35;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(1400, t); lp.frequency.setTargetAtTime(380, t + 0.01, 0.06);
    const end = env(g.gain, t, 0.004, 0.62 * v, 0.25, 0.7, len, 0.07);
    o.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(out);
    o.start(t); o2.start(t); o.stop(end); o2.stop(end);
    done([o, o2, g2, lp, g]);
  };
  V.acid = function (t, f, v, len, out) { // resonant saw bass with a squelchy filter envelope
    const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = f;
    lp.type = 'lowpass'; lp.Q.value = 11;
    lp.frequency.setValueAtTime(300 + 2600 * v, t); lp.frequency.setTargetAtTime(Math.max(180, f * 1.5), t + 0.005, 0.07);
    const end = env(g.gain, t, 0.003, 0.3 * v, 0.2, 0.6, len, 0.05);
    o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(end);
    done([o, lp, g]);
  };
  V.pad = function (t, f, v, len, out) { // two detuned saws, slow attack, dark filter that breathes
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o1.type = 'sawtooth'; o2.type = 'sawtooth'; o1.frequency.value = f; o2.frequency.value = f; o1.detune.value = -9; o2.detune.value = 9;
    lp.type = 'lowpass'; lp.Q.value = 0.5; lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(1500, t + len * 0.5); lp.frequency.linearRampToValueAtTime(800, t + len);
    const end = env(g.gain, t, Math.min(0.35, len * 0.3), 0.07 * v, 0.6, 0.85, len, 0.6);
    o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(out);
    o1.start(t); o2.start(t); o1.stop(end); o2.stop(end);
    done([o1, o2, lp, g]);
  };
  V.keys = function (t, f, v, len, out) { // electric-piano-ish FM, ratio 1:1 with fast index decay
    const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    c.type = 'sine'; m.type = 'sine'; c.frequency.value = f; m.frequency.value = f;
    mg.gain.setValueAtTime(f * 1.6 * v, t); mg.gain.exponentialRampToValueAtTime(f * 0.08, t + 0.4);
    const end = env(g.gain, t, 0.004, 0.11 * v, 1.2, 0.35, len, 0.5);
    m.connect(mg); mg.connect(c.frequency); c.connect(g); g.connect(out);
    c.start(t); m.start(t); c.stop(end); m.stop(end);
    done([c, m, mg, g]);
  };
  Snd.lab = { V, D, env, done, noise, mtof, get ctx() { return ctx; }, get bus() { return bus; }, get noiseBuf() { return noiseBuf; } };
  Snd.voices = Object.keys(V);
  // Sounds started while a gate is open can be hushed again: a tap that may turn out to be the start of a swipe.
  // What they would do to other sounds (duck them, cut a ringing hat) waits until the tap is kept.
  let gate = null;
  const gated = out => { if (!gate) return out; const g = ctx.createGain(); g.connect(out); gate.made.push(g); return g; };
  function when(t, fn) { if (gate) gate.later.push(() => fn(Math.max(t, ctx.currentTime))); else fn(t); }
  Snd.gate = fn => {
    const own = gate = { made: [], later: [] };
    try { fn(); } finally { gate = null; }
    const hush = () => { own.later.length = 0; own.made.forEach(g => g.gain.setTargetAtTime(0, ctx.currentTime, 0.008)); };
    hush.keep = () => own.later.splice(0).forEach(f => f());
    return hush;
  };
  Snd.note = function (voice, busName, t, midi, v, len, pan, cents) {
    if (!ctx || Snd.busy(busName)) return;
    let out = gated(bus[busName] || bus.lead);
    if (pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(out); out = p; setTimeout(() => { try { p.disconnect(); } catch (_) {} }, (t - ctx.currentTime + len + 3) * 1000); }
    if (Snd.recorded && Snd.recorded(voice, busName, t, midi + (cents || 0) / 100, v, len, out)) return;   // sampler.js
    (V[voice] || V.pluck)(t, mtof(midi + (cents || 0) / 100), v, len, out);
  };

  // Spectrum / scope access for the visualizer
  Snd.wave = function (arr) { if (bus.an) bus.an.getByteTimeDomainData(arr); };
  window.Snd = Snd;
})();
