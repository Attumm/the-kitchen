# The Kitchen — Let them cook

**Let them cook — always great music based on music theory.**

A step-sequencer music maker that runs in the browser, built on music theory research — featuring 102 instruments, 92 drum and percussion sounds, 11 classic public-domain Christmas carols, genre chord progressions, Euclidean rhythms, Steve Reich-style phasing, an Arvo Pärt tintinnabuli bell voice, and an Evolve dial.

## Using & sharing

- **Open locally:** open `index.html` directly in any modern browser (nothing to install or build).
- **Host anywhere:** deploy as a static site (e.g., GitHub Pages).
- **Share a song or carol:** click **Share what you cooked** (or **Copy song link** / **Copy with message** inside the share drawer) to send anyone a direct `#E1z.…` URL containing your exact song, or link directly to any carol or scene (for example `#silent-night`, `#carol-of-the-bells`, or `#scene:airports`).
- **Temporary Christmas theme overlay:** `christmas-overlay.js` applies the festive evergreen/gold/crimson theme, twinkling string lights, snowfall, and holiday greeting bar (with an on-page toggle). To revert to the year-round night palette later, simply remove `<script src="christmas-overlay.js"></script>` from `index.html`.
- `sounds/` holds the recorded instruments, loaded on demand when a song uses them.
- Where the drum beats, chord progressions, and bass patterns come from is noted, with links, in `beats.js`, `genres.js`, and `bass.js`.

## Quality gates

Run the automated test, benchmark, and profiling suite with Node.js:

```sh
npm test
```

## Sound credits

Many sounds are synthesized live in the browser. The rest are free recordings, cut, looped and converted for this page:

- [Salamander Grand Piano](https://github.com/sfzinstruments/SalamanderGrandPiano) by Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- [jRhodes3d](https://github.com/sfzinstruments/jlearman.jRhodes3d) by Jeff Learman, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- [Wurlitzer EP200](https://github.com/sfzinstruments/gregsullivan.e-pianos) by Greg Sullivan, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- [FluidR3 sounds](https://github.com/gleitz/midi-js-soundfonts) by Frank Wen, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- Public-domain (CC0) libraries, among them [VSCO 2 CE](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios
