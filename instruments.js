/* Endless: every instrument, which parts can play it, and how it is played. Data only.
   parts: m melody, c chords, b bass. rec: the recording it uses (sounds/<rec>.js); without rec it is synthesized.
   gain: level. ring: seconds a struck note rings. release, attack: seconds. tone: low-pass in Hz. */
window.INSTRUMENTS = (function () {
  'use strict';
  const I = (id, name, group, parts, o) => Object.assign({ id, name, group, parts }, o);
  const R = (id, name, group, parts, o) => I(id, name, group, parts, Object.assign({ rec: id }, o));
  const list = [
    R('piano', 'Grand piano', 'keys', 'mc', { ring: 1.1, release: 0.4 }),
    I('softpiano', 'Soft piano', 'keys', 'mc', { rec: 'piano', ring: 1.1, release: 0.5, tone: 1500, attack: 0.012 }),
    I('brightpiano', 'Bright piano (house)', 'keys', 'mc', { rec: 'piano', ring: 0.6, release: 0.25, bright: 9 }),
    R('upiano', 'Upright piano', 'keys', 'mc', { ring: 1, release: 0.35 }),
    I('epiano_tine', 'Tine electric piano', 'keys', 'mc', { rec: 'rhodes', ring: 1.1, release: 0.35 }),
    I('epiano_reed', 'Reed electric piano', 'keys', 'mc', { rec: 'wurli', ring: 1, release: 0.3 }),
    I('keys', 'Electric piano', 'keys', 'mc'),
    I('organ', 'Organ (rotary)', 'keys', 'mc'),
    R('pipeorgan', 'Church organ', 'keys', 'mc', { attack: 0.02, release: 0.35 }),
    R('harpsichord', 'Harpsichord', 'keys', 'mc', { ring: 0.7, release: 0.2 }),
    R('clavinet', 'Clavinet', 'keys', 'mc', { release: 0.08 }),
    R('accordion', 'Accordion', 'keys', 'mc', { release: 0.15 }),
    I('melodica', 'Melodica', 'keys', 'm'),

    I('bell', 'Bells', 'mallets', 'mc'),
    I('marimba', 'Marimba', 'mallets', 'm'),
    R('rosewood', 'Concert marimba', 'mallets', 'm', { ring: 0.8, release: 0.3 }),
    R('vibraphone', 'Vibraphone', 'mallets', 'mc', { ring: 1.4, release: 0.5 }),
    R('celesta', 'Celesta', 'mallets', 'm', { ring: 1, release: 0.4 }),
    R('glockenspiel', 'Glockenspiel', 'mallets', 'm', { ring: 1, release: 0.4 }),
    R('xylophone', 'Xylophone', 'mallets', 'm', { ring: 0.4, release: 0.2 }),
    R('tubular', 'Tubular bells', 'mallets', 'm', { ring: 2.2, release: 0.8 }),
    R('kalimba', 'Kalimba', 'mallets', 'm', { ring: 1, release: 0.35 }),
    R('steelpan', 'Steel pan', 'mallets', 'm', { ring: 0.6, release: 0.3 }),

    R('strings', 'Strings', 'strings', 'mc', { attack: 0.06, release: 0.4, short: 'shortstrings' }),
    I('shortstrings', 'Short strings', 'strings', 'mc', { gain: 1.4, rec: 'strings', release: 0.09, length: 0.16, bright: 3 }),
    I('darkstrings', 'Dark strings', 'strings', 'c', { rec: 'strings', attack: 0.12, release: 0.5, tone: 1100, short: 'shortstrings' }),
    I('stringsynth', 'String machine', 'strings', 'c'),
    R('pizzicato', 'Pizzicato strings', 'strings', 'mcb', { ring: 0.4, release: 0.2 }),
    R('violin', 'Violin', 'strings', 'm', { attack: 0.03, release: 0.2 }),
    R('viola', 'Violas', 'strings', 'm', { attack: 0.03, release: 0.2 }),
    R('cello', 'Cellos', 'strings', 'mb', { gain: 1.55, attack: 0.03, release: 0.2 }),
    R('harp', 'Harp', 'strings', 'mc', { ring: 1.6, release: 0.6 }),

    R('choir', 'Choir (aah)', 'voices', 'mc', { attack: 0.08, release: 0.45 }),
    R('ooh', 'Voice (ooh)', 'voices', 'm', { attack: 0.04, release: 0.25 }),
    I('vocalchop', 'Vocal chop', 'voices', 'm', { rec: 'ooh', release: 0.05, length: 0.13, bright: 5 }),
    R('humanwhistle', 'Whistle', 'voices', 'm', { attack: 0.02, release: 0.12 }),

    R('flute', 'Flute', 'winds', 'm', { attack: 0.02, release: 0.15 }),
    R('piccolo', 'Piccolo', 'winds', 'm', { attack: 0.02, release: 0.12 }),
    R('panflute', 'Pan flute', 'winds', 'm', { attack: 0.02, release: 0.15 }),
    R('oboe', 'Oboe', 'winds', 'm', { attack: 0.02, release: 0.12 }),
    R('englishhorn', 'English horn', 'winds', 'm', { gain: 1.8, attack: 0.02, release: 0.14 }),
    R('clarinet', 'Clarinet', 'winds', 'm', { attack: 0.02, release: 0.12 }),
    R('bassoon', 'Bassoon', 'winds', 'mb', { attack: 0.02, release: 0.12 }),
    R('tenorsax', 'Tenor sax', 'winds', 'm', { attack: 0.015, release: 0.12 }),
    R('altosax', 'Alto sax', 'winds', 'm', { attack: 0.015, release: 0.12 }),
    R('sopranosax', 'Soprano sax', 'winds', 'm', { attack: 0.015, release: 0.12 }),
    R('barisax', 'Baritone sax', 'winds', 'mb', { attack: 0.015, release: 0.12 }),
    R('harmonica', 'Harmonica', 'winds', 'm', { gain: 1.35, attack: 0.02, release: 0.12 }),
    R('bagpipe', 'Bagpipe', 'winds', 'm', { attack: 0.02, release: 0.1 }),
    R('recorder', 'Recorder', 'winds', 'm', { attack: 0.015, release: 0.1 }),
    R('ocarina', 'Ocarina', 'winds', 'm', { attack: 0.02, release: 0.12 }),
    R('shakuhachi', 'Shakuhachi', 'winds', 'm', { attack: 0.02, release: 0.18 }),

    R('trumpet', 'Trumpet', 'brass', 'm', { release: 0.12 }),
    R('mutedtrumpet', 'Muted trumpet', 'brass', 'm', { gain: 1.55, release: 0.1 }),
    R('trombone', 'Trombone', 'brass', 'm', { attack: 0.02, release: 0.12 }),
    R('frenchhorn', 'French horn', 'brass', 'mc', { attack: 0.04, release: 0.25 }),
    R('brass', 'Brass section', 'brass', 'mc', { attack: 0.015, release: 0.15 }),
    R('tuba', 'Tuba', 'brass', 'b', { attack: 0.02, release: 0.12 }),
    I('synthbrass', 'Synth brass', 'brass', 'mc'),
    R('orchhit', 'Orchestra hit', 'brass', 'mc', { ring: 0.5, release: 0.2 }),

    I('pluck', 'Pluck', 'guitars', 'm'),
    R('nylon', 'Nylon guitar', 'guitars', 'mc', { ring: 1, release: 0.35 }),
    R('steel', 'Acoustic guitar', 'guitars', 'mc', { ring: 1, release: 0.35 }),
    I('tres', 'Cuban tres', 'guitars', 'mc', { rec: 'steel', double: true, ring: 0.8, release: 0.3 }),
    R('cleanguitar', 'Electric guitar', 'guitars', 'mc', { ring: 0.8, release: 0.25 }),
    R('jazzguitar', 'Jazz guitar', 'guitars', 'mc', { ring: 0.8, release: 0.25 }),
    I('slide', 'Slide guitar', 'guitars', 'm', { rec: 'cleanguitar', slide: 2, vibrato: 16, bright: 3, ring: 1.4, release: 0.3 }),
    I('wah', 'Wah guitar', 'guitars', 'mc', { rec: 'cleanguitar', wah: true, length: 0.26, release: 0.07 }),
    R('mutedguitar', 'Muted guitar', 'guitars', 'mc', { gain: 1.3, release: 0.05, length: 0.16 }),
    R('overdrive', 'Overdriven guitar', 'guitars', 'm', { release: 0.15 }),
    R('distortion', 'Distorted guitar', 'guitars', 'mc', { release: 0.15, power: true }),
    R('ukulele', 'Ukulele', 'guitars', 'mc', { ring: 0.7, release: 0.25 }),
    R('banjo', 'Banjo', 'guitars', 'm', { ring: 0.7, release: 0.2 }),
    R('sitar', 'Sitar', 'guitars', 'm', { ring: 1.2, release: 0.35 }),
    R('koto', 'Koto', 'guitars', 'm', { ring: 1.2, release: 0.4 }),
    R('shamisen', 'Shamisen', 'guitars', 'm', { ring: 0.5, release: 0.2 }),
    R('zither', 'Zither', 'guitars', 'm', { ring: 1, release: 0.4 }),

    I('sub', 'Round sub', 'basses', 'b'),
    R('fingerbass', 'Electric bass (fingers)', 'basses', 'b', { release: 0.08 }),
    R('pickbass', 'Electric bass (pick)', 'basses', 'b', { release: 0.08 }),
    R('slapbass', 'Slap bass', 'basses', 'b', { release: 0.07 }),
    R('upright', 'Upright bass', 'basses', 'b', { release: 0.12 }),
    R('bowedbass', 'Bowed double bass', 'basses', 'b', { attack: 0.04, release: 0.2 }),
    I('b808', 'Deep sub bass', 'basses', 'b'),
    I('b808d', 'Deep sub bass, distorted', 'basses', 'b'),
    I('moog', 'Funk synth bass', 'basses', 'b'),
    I('acid', 'Acid', 'basses', 'b'),
    I('organbass', 'House organ bass', 'basses', 'b'),
    I('fmbass', 'FM bass', 'basses', 'b'),
    I('reese', 'Reese bass', 'basses', 'b'),
    I('braam', 'Braam (low brass hit)', 'basses', 'b'),
    R('timpani', 'Timpani', 'basses', 'b', { ring: 1.4, release: 0.6 }),

    I('pad', 'Warm pad', 'synths', 'c'),
    I('supersaw', 'Supersaw', 'synths', 'mc'),
    I('sawlead', 'Saw lead', 'synths', 'm'),
    I('glass', 'Glass lead', 'synths', 'm'),
    I('gfunk', 'G-funk lead', 'synths', 'm'),
    I('chip', '8-bit pulse', 'synths', 'm'),

    I('gangsa', 'Gangsa', 'gamelan', 'm'),
    I('saron', 'Saron', 'gamelan', 'm'),
    I('bonang', 'Bonang', 'gamelan', 'm'),
    I('slenthem', 'Slenthem', 'gamelan', 'b')
  ];
  const groups = [['keys', 'Keys'], ['mallets', 'Mallets and bells'], ['strings', 'Strings'], ['voices', 'Voices'], ['winds', 'Woodwinds'], ['brass', 'Brass'],
    ['guitars', 'Guitars and plucked'], ['basses', 'Basses'], ['synths', 'Synths'], ['gamelan', 'Gamelan']];
  // drum and percussion sounds, grouped. synth: made in synths.js; rec: in sounds/drums.js; the rest were already here
  const drumGroups = [
    ['Kicks', 'kick:Kick rockkick:Acoustic kick kick909:Punchy club kick kick808:Deep boom kick lofikick:Lo-fi kick'],
    ['Snares and claps', 'snare:Snare acsnare:Acoustic snare ghost:Ghost snare rimshot:Rimshot crossstick:Cross-stick rim:Rim brush:Brushed snare brushstir:Brush stir milsnare:Military snare trapsnare:Trap snare lofisnare:Lo-fi snare clap:Clap snareclap:Snare and clap groupclap:Group claps snap:Finger snap'],
    ['Hats', 'hat:Closed hat open:Open hat achat:Acoustic closed hat acopen:Acoustic open hat pedalhat:Pedal hat lofihat:Lo-fi hat'],
    ['Cymbals', 'ride:Ride cymbal ridebell:Ride bell crash:Crash cymbal china:China cymbal splash:Splash cymbal swell:Cymbal swell'],
    ['Toms and big drums', 'hitom:High tom midtom:Mid tom lotom:Floor tom taiko:Taiko concertbass:Concert bass drum surdo:Surdo boom:Deep impact tamtam:Tam-tam (orchestra gong) timpdrum:Timpani hit'],
    ['Hand drums', 'conga:Conga congaopen:Open conga congaslap:Slap conga tumba:Tumba bongohi:High bongo bongolo:Low bongo timbalehi:High timbale timbalelo:Low timbale tambora:Tambora pandeiro:Pandeiro tamborim:Tamborim cajonlow:Cajon bass cajonhi:Cajon slap djembe:Djembe darbuka:Darbuka'],
    ['Percussion', 'clave:Clave cowbell:Cowbell shaker:Shaker maracas:Maracas tambourine:Tambourine tambshake:Tambourine shake cabasa:Cabasa guiro:Güiro guirolong:Long güiro guira:Güira agogohi:High agogô agogolo:Low agogô cuica:Cuíca triangle:Triangle trianglemute:Muted triangle woodblock:High woodblock woodblocklo:Low woodblock sleigh:Sleigh bells belltree:Bell tree vibraslap:Vibraslap fingercym:Finger cymbals whistle:Samba whistle stomp:Foot stomp'],
    ['Gamelan', 'gong:Gong kempul:Kempul kenong:Kenong kethuk:Kethuk kajar:Kajar kendanglow:Low kendang kendanghigh:High kendang cengceng:Ceng-ceng'],
    ['Effects', 'riser:Riser siren:Dub siren crackle:Vinyl crackle scratch:Record scratch whoosh:Whoosh']
  ].map(([name, items]) => [name, items.split(/ (?=[a-z0-9]+:)/).map(x => x.split(':'))]);

  // the specialists' best picks for each genre, best first. They head the lists; nothing is switched on by itself.
  const PICKS = {
    rpg: ['flute oboe strings trumpet harp ocarina humanwhistle', 'strings harp choir piano frenchhorn pipeorgan', 'cello bowedbass fingerbass timpani',
      'milsnare crash concertbass acsnare rockkick achat swell lotom gong tambourine triangle taiko timpdrum'],
    pop: ['piano pluck vocalchop glass cleanguitar tenorsax', 'piano steel pad cleanguitar strings keys', 'sub fingerbass b808',
      'kick clap snare hat open kick909 snareclap snap shaker tambourine crash riser'],
    rock: ['overdrive distortion cleanguitar organ piano', 'distortion cleanguitar steel organ mutedguitar piano', 'pickbass fingerbass',
      'rockkick acsnare achat acopen crash ride hitom midtom lotom ridebell tambourine cowbell'],
    anime: ['piano strings sawlead distortion violin brass', 'distortion piano strings supersaw brass pad', 'pickbass slapbass fingerbass sub',
      'rockkick acsnare achat acopen crash ride hitom lotom tambourine clap taiko riser'],
    jazz: ['tenorsax trumpet piano altosax mutedtrumpet vibraphone barisax', 'piano jazzguitar organ vibraphone brass', 'upright fingerbass',
      'ride pedalhat brush brushstir rockkick ghost acsnare crossstick ridebell achat hitom lotom'],
    blues: ['harmonica slide overdrive cleanguitar upiano steel tenorsax', 'upiano cleanguitar organ steel piano', 'upright fingerbass',
      'rockkick acsnare ride achat crossstick pedalhat ghost brush acopen crash'],
    gospel: ['organ piano choir ooh cleanguitar tenorsax', 'organ piano choir cleanguitar brass strings', 'fingerbass upright',
      'rockkick acsnare groupclap tambourine achat stomp shaker rimshot crossstick acopen crash snap'],
    classical: ['violin piano flute oboe clarinet cello viola', 'strings piano harp frenchhorn harpsichord pipeorgan', 'bowedbass cello pizzicato timpani',
      'concertbass crash swell milsnare triangle tambourine woodblock trianglemute tamtam'],
    rnb: ['epiano_tine epiano_reed cleanguitar vocalchop ooh strings tenorsax', 'epiano_tine epiano_reed keys piano pad strings organ', 'fingerbass sub moog b808',
      'kick snare crossstick hat open snap clap kick808 tambourine shaker rimshot conga'],
    funk: ['brass clavinet tenorsax trumpet mutedguitar wah barisax trombone', 'clavinet wah cleanguitar mutedguitar organ epiano_tine brass epiano_reed', 'slapbass fingerbass moog',
      'rockkick acsnare ghost achat acopen conga congaslap cowbell tambourine clap ride crash'],
    hiphop: ['bell piano flute pluck nylon strings gfunk', 'piano darkstrings pad strings epiano_tine organ', 'b808 b808d sub reese',
      'kick808 trapsnare clap hat open rim snare kick snareclap shaker crash scratch'],
    lofi: ['epiano_tine jazzguitar softpiano tenorsax mutedtrumpet vibraphone', 'epiano_tine softpiano jazzguitar upiano keys pad', 'upright fingerbass sub',
      'lofikick lofisnare lofihat crackle ghost rimshot open crossstick shaker brush'],
    house: ['brightpiano vocalchop supersaw pluck organ sawlead', 'brightpiano organ supersaw stringsynth pad epiano_tine', 'organbass sub acid fmbass',
      'kick909 clap open hat shaker rimshot tambourine conga ghost crash riser ride'],
    cinematic: ['shortstrings frenchhorn strings cello choir violin', 'strings shortstrings brass darkstrings choir pad', 'braam bowedbass cello sub timpani',
      'taiko boom concertbass swell riser lotom midtom milsnare djembe darbuka china crash whoosh timpdrum'],
    latin: ['trumpet trombone nylon accordion flute altosax tres', 'piano nylon brass steel accordion tres', 'upright fingerbass sub',
      'clave conga congaopen congaslap timbalehi timbalelo bongohi bongolo cowbell guiro tambora surdo guira maracas pandeiro tamborim'],
    christmas: ['celesta glockenspiel flute tubular choir trumpet frenchhorn', 'strings choir piano harp pipeorgan brass', 'upright bowedbass fingerbass tuba',
      'sleigh brush triangle woodblock woodblocklo belltree tambourine milsnare swell crash timpdrum concertbass'],
    reggae: ['melodica trumpet trombone tenorsax organ cleanguitar', 'organ cleanguitar upiano mutedguitar clavinet brass', 'fingerbass sub upright',
      'rockkick crossstick rimshot achat acopen acsnare lotom conga bongohi shaker tambourine siren']
  };
  const suggest = Object.fromEntries(Object.entries(PICKS).map(([g, l]) => [g, Object.fromEntries(['m', 'c', 'b', 'd'].map((k, i) => [k, l[i].split(' ')]))]));

  // offer them in the app's lists: what was already there stays first, in the same order
  const T = window.T;
  if (T) {
    T.OWN = { lead: T.LEAD_V, pad: T.PAD_V };   // "Surprise me" keeps choosing from these
    const more = (old, part) => old.concat(list.filter(x => x.parts.includes(part) && !old.some(o => o[0] === x.id)).map(x => [x.id, x.name]));
    T.LEAD_V = more(T.LEAD_V, 'm'); T.PAD_V = more(T.PAD_V, 'c'); T.BASS_V = more(T.BASS_V, 'b');
    T.SOUNDS = T.SOUNDS.concat(drumGroups.flatMap(g => g[1]).filter(([id]) => !T.SOUNDS.some(o => o[0] === id)));
  }
  return { list, groups, drumGroups, suggest, by: Object.fromEntries(list.map(x => [x.id, x])) };
})();
