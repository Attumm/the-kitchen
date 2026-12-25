/* Endless: plays the recorded instruments and drums. Each is one file in sounds/, fetched only when the song uses it.
   sounds/<id>.js calls SOUND(id, { n: { midiNote: base64 mp3 }, loop: { midiNote: [start, end] }, fold: [low, high], up: semitones }).
   Where a sound is not loaded yet (or cannot load), a synthesized stand-in plays instead. */
(function () {
  'use strict';
  const packs = {}, listeners = [];
  const tell = id => listeners.forEach(f => f(id));
  window.SOUND = function (id, data) { const p = packs[id]; if (p) p.data = data; };
  const bytes = b64 => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; };
  const decode = (ctx, buf) => new Promise((ok, no) => ctx.decodeAudioData(buf, ok, no));   // the callback form also works in older Safari

  async function fill(p, ctx) {
    const notes = Object.keys(p.data.n).map(Number).sort((a, b) => a - b);
    p.buf = await Promise.all(notes.map(m => decode(ctx, bytes(p.data.n[m]))));
    p.notes = notes; p.state = 'ready'; p.data.n = null;
  }
  const Sampler = {
    onChange(f) { listeners.push(f); },
    state(id) { return packs[id] ? packs[id].state : 'none'; },
    // fetch the file once; decode it once there is an audio context to decode with
    load(id, ctx) {
      let p = packs[id];
      if (!p) {
        p = packs[id] = { state: 'loading', data: null, buf: null };
        const inside = document.querySelector('script[data-sound="' + id + '"]');   // the single-file copy carries its sounds
        if (inside) { p.data = JSON.parse(inside.textContent); p.file = Promise.resolve(); tell(id); }
        else {
          const s = document.createElement('script'); s.src = 'sounds/' + id + '.js';
          p.file = new Promise((ok, no) => { s.onload = () => (p.data ? ok() : no(new Error('empty'))); s.onerror = () => no(new Error('not found')); });
          p.file.catch(() => { p.state = 'failed'; s.remove(); tell(id); });
          document.head.appendChild(s); tell(id);
        }
      }
      if (ctx && p.state === 'loading' && !p.filling) p.filling = p.file.then(() => fill(p, ctx)).then(() => tell(id), () => { if (p.state !== 'failed') { p.state = 'failed'; tell(id); } });
      return p.filling || p.file;
    },
    retry(id) { if (packs[id] && packs[id].state === 'failed') delete packs[id]; },
    // returns false if the recording is not ready, so the caller can use a stand-in
    play(ctx, o, t, midi, v, len, out, level) {
      const p = packs[o.rec]; if (!p || p.state !== 'ready') { this.load(o.rec, ctx); return false; }
      const d = p.data, fold = d.fold || [p.notes[0] - 5, p.notes[p.notes.length - 1] + 5];
      let m = midi + (d.up || 0);
      while (m < fold[0] - 0.5 && m + 12 <= fold[1] + 6) m += 12;   // outside the instrument's range: same note, another octave
      while (m > fold[1] + 0.5 && m - 12 >= fold[0] - 6) m -= 12;
      let k = 0; for (let i = 1; i < p.notes.length; i++) if (Math.abs(p.notes[i] - m) < Math.abs(p.notes[k] - m)) k = i;
      const src = ctx.createBufferSource(), g = ctx.createGain(), buf = p.buf[k], rate = Math.pow(2, (m - p.notes[k]) / 12), loop = d.loop && d.loop[p.notes[k]];
      src.buffer = buf; src.playbackRate.value = rate;
      if (o.slide) { src.playbackRate.setValueAtTime(rate * Math.pow(2, -o.slide / 12), t); src.playbackRate.exponentialRampToValueAtTime(rate, t + 0.14); }   // bottleneck: slide up into the note
      if (loop) { src.loop = true; src.loopStart = loop[0]; src.loopEnd = loop[1]; }
      const peak = level * (o.gain || 1) * (0.3 + 0.7 * v), att = o.attack || 0.002, rel = o.release || 0.25;
      // struck and plucked sounds ring on past the note; held sounds stop when the note ends; short ones are cut
      const hold = o.length ? Math.min(len, o.length) : o.ring ? Math.max(len, o.ring) : Math.max(att, len);
      const off = t + Math.max(att, hold);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + att); g.gain.setValueAtTime(peak, off); g.gain.setTargetAtTime(0.0001, off, rel / 4);
      const end = Math.min(off + rel * 1.6, loop ? Infinity : t + buf.duration / rate);
      let last = src;
      const nodes = [src, g];
      if (o.vibrato) {
        const lfo = ctx.createOscillator(), depth = ctx.createGain(); lfo.frequency.value = 5.3;
        depth.gain.setValueAtTime(0, t); depth.gain.setValueAtTime(0, t + 0.16); depth.gain.linearRampToValueAtTime(rate * (Math.pow(2, o.vibrato / 1200) - 1), t + 0.45);
        lfo.connect(depth); depth.connect(src.playbackRate); lfo.start(t); lfo.stop(end + 0.05); nodes.push(lfo, depth);
      }
      if (o.wah) {   // a pedal opening and closing on every note
        const f = ctx.createBiquadFilter(), makeup = ctx.createGain(); f.type = 'bandpass'; f.Q.value = 4; makeup.gain.value = 2.6;
        f.frequency.setValueAtTime(420, t); f.frequency.exponentialRampToValueAtTime(2300, t + 0.09); f.frequency.setTargetAtTime(600, t + 0.1, 0.07);
        last.connect(f); f.connect(makeup); last = makeup; nodes.push(f, makeup);
      }
      if (o.tone || o.bright) {
        const f = ctx.createBiquadFilter();
        if (o.tone) { f.type = 'lowpass'; f.frequency.value = o.tone; } else { f.type = 'highshelf'; f.frequency.value = 2500; f.gain.value = o.bright; }
        last.connect(f); last = f; nodes.push(f);
      }
      last.connect(g); g.connect(out); src.start(t); src.stop(end + 0.02);
      return nodes;
    },
    // a recorded drum or percussion hit
    hit(ctx, name, t, v, out, rate) {
      const p = packs.drums; if (!p || p.state !== 'ready') { this.load('drums', ctx); return false; }
      const k = p.data.ids[name], i = p.notes.indexOf(k); if (i < 0) return false;
      const src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = p.buf[i]; src.playbackRate.value = rate || 1; g.gain.value = v;
      src.connect(g); g.connect(out); src.start(t);
      return [src, g];
    }
  };
  window.Sampler = Sampler;

  /* ---------- hook the recordings into the sound engine ---------- */
  const I = window.INSTRUMENTS, lab = window.Snd && window.Snd.lab; if (!I || !lab) return;
  const BUS = { lead: 0.8, bass: 1.35, pad: 0.42, echo: 0.6 };   // the same recording sits right in each part
  // [level, the drum-row sound it is like] for recorded hits; midtom is the high tom slowed down
  const HITS = { rockkick: [1.0], acsnare: [0.62], ghost: [0.3], rimshot: [0.55], crossstick: [0.45], brush: [0.5], brushstir: [0.4], tamtam: [0.5], timpdrum: [0.8], maracas: [0.26], guira: [0.32], pandeiro: [0.55], tamborim: [0.42], achat: [0.34], acopen: [0.45], pedalhat: [0.2],
    ride: [0.36], ridebell: [0.36], crash: [0.34], china: [0.3], splash: [0.28], hitom: [0.6], lotom: [0.7], midtom: [0.62], tambourine: [0.32], tambshake: [0.3], shaker: [0.24], cabasa: [0.24],
    bongohi: [0.45], bongolo: [0.45], congaopen: [0.5], congaslap: [0.45], tumba: [0.55], timbalehi: [0.45], timbalelo: [0.45], guiro: [0.42], guirolong: [0.3], agogohi: [0.3], agogolo: [0.3],
    cuica: [0.35], triangle: [0.22], trianglemute: [0.2], woodblock: [0.35], woodblocklo: [0.35], sleigh: [0.25], vibraslap: [0.3], belltree: [0.25], whistle: [0.25], groupclap: [0.5],
    cajonlow: [0.75], cajonhi: [0.55], darbuka: [0.55], djembe: [0.65], taiko: [0.95], concertbass: [0.9], milsnare: [0.55], swell: [0.35], fingercym: [0.22] };
  const count = nodes => { if (nodes) lab.done(nodes); return !!nodes; };
  // what plays in the moment before the recorded drums have loaded
  const LIKE = { rockkick: 'kick', concertbass: 'kick', taiko: 'kick', acsnare: 'snare', ghost: 'snare', rimshot: 'rim', crossstick: 'rim', brush: 'snare', milsnare: 'snare', groupclap: 'clap' };
  for (const [name, [level]] of Object.entries(HITS)) {
    const src = name === 'midtom' ? 'hitom' : name, rate = name === 'midtom' ? 0.82 : 1, stand = lab.D[LIKE[name] || 'hat'];
    lab.D[name] = (t, v, out) => {
      if (!count(Sampler.hit(lab.ctx, src, t, v * level, out, rate))) { if (stand) stand(t, v * 0.7, out); return; }
      if (name === 'rockkick') window.Snd.duck(t, 0.5); else if (name === 'taiko' || name === 'concertbass') window.Snd.duck(t, 0.3);
    };
  }
  Sampler.isDrum = name => Object.prototype.hasOwnProperty.call(HITS, name);
  // stand-ins while a recording loads, by family
  const STAND = { keys: 'keys', mallets: 'bell', strings: 'stringsynth', voices: 'pad', winds: 'glass', brass: 'synthbrass', guitars: 'pluck', basses: 'sub', synths: 'pluck', gamelan: 'bonang' };
  for (const x of I.list) if (!lab.V[x.id] && x.rec) lab.V[x.id] = lab.V[STAND[x.group]] || lab.V.pluck;
  window.Snd.recorded = (voice, busName, t, midi, v, len, out) => {
    const x = I.by[voice]; if (!x || !x.rec) return false;
    const level = BUS[busName] || 0.8;
    if (!count(Sampler.play(lab.ctx, x, t, midi, v, len, out, level))) return false;
    if (x.double) count(Sampler.play(lab.ctx, x, t + 0.012, midi + 12.06, v * 0.8, len, out, level * 0.45));   // the tres's octave strings
    return true;
  };
  // fetch (and decode, once sound is on) what these voices and drum sounds need; returns what is still on the way
  Sampler.want = function (voices, drums) {
    const ids = new Set();
    voices.forEach(v => { const x = I.by[v]; if (x && x.rec) ids.add(x.rec); });
    if (drums.some(Sampler.isDrum)) ids.add('drums');
    const wait = [];
    ids.forEach(id => {
      Sampler.retry(id);
      if (Sampler.state(id) === 'ready') return;
      const p = Sampler.load(id, window.Snd.ctx).catch(() => {});
      if (window.Snd.ctx) wait.push(p);
    });
    return wait;
  };
})();
