/* Escape room: 2 to 6 players, each on their own device, escape from a house together against the clock.
   - Connecting: Nearby (QR codes, no internet; the host adds players one by one) or Online (a room code,
     party rooms on the server: sk_party_* in server/schema.sql).
   - The host's device runs the game: it holds the only real state and sends a snapshot to everyone on every change.
     Every device builds the same house from the shared seed (world()) and shows only its own player's view:
     the room you're standing in, your gear and your role. Guests only send actions ({ t: 'a', a: ... }).
   - Realtime: the map shows where everyone is, who is walking where and what everyone is looking at.
   - Puzzles are split over rooms and gear (UV lamp, decoder, toolkit), so you have to split up and talk.
   - Optional saboteur: works against the team in secret. Sabotage leaves traces (sensor logs, the room it happened in);
     an emergency meeting can unmask them. Caught: +60 s. Wrong person: -60 s and they're frozen for 30 s.
   Protocol (host → all): lob (lobby roster), go (start, per player: seat and role), st (state), pv (private), bye.
   Protocol (guest → host): hi, a (action), bye. */
(function () {
  'use strict';
  const T = App.T;
  const { h } = App;
  const MAX = 6;
  /** replaceChildren that skips null/false, like h(). */
  const put = (el, ...kids) => { el.replaceChildren(); App.append(el, kids); };
  const SEAT = ['red', 'blue', 'green', 'orange', 'purple', 'teal'];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- content ---------- */
  /* Room name and floor plan: icon, floor (wood | tile | stone) and furniture (see FURN). */
  const ROOM = {
    stairs: [T('Stairwell', 'Trappenhuis'), 'stairs', 'stone'], storage: [T('Storage', 'Opslag'), 'box', 'stone'], boiler: [T('Boiler room', 'Ketelruimte'), 'flame', 'stone'], wine: [T('Wine cellar', 'Wijnkelder'), 'bottle', 'stone'],
    lobby: [T('Lobby', 'Hal'), 'bell', 'tile'], office: [T('Office', 'Kantoor'), 'cabinet', 'wood'], archive: [T('Archive', 'Archief'), 'books', 'wood'], lab: [T('Lab', 'Lab'), 'flask', 'tile'], server: [T('Server room', 'Serverruimte'), 'server', 'tile'], vault: [T('Vault', 'Kluis'), 'safe', 'stone'],
    hall: [T('Hall', 'Hal'), 'door', 'wood'], library: [T('Library', 'Bibliotheek'), 'book', 'wood'], study: [T('Study', 'Studeerkamer'), 'quill', 'wood'], attic: [T('Attic', 'Zolder'), 'web', 'wood'], kitchen: [T('Kitchen', 'Keuken'), 'pan', 'tile'], dining: [T('Dining room', 'Eetkamer'), 'plate', 'wood'], conserv: [T('Conservatory', 'Serre'), 'plant', 'tile'], basement: [T('Basement', 'Souterrain'), 'candle', 'stone'],
  };
  /* Each scenario: a hand-drawn house. doors: [roomA, roomB, lock] (-1 = always open). locks: the puzzles in order;
     room = the room with the panel (for a door: the room on this side). The contents are generated from the seed. */
  const SCEN = [
    { id: 'cellar', name: T('The Cellar', 'De Kelder'), level: T('Easy', 'Makkelijk'), min: 12, cols: 2, rows: 2,
      story: T('The door slams shut behind you. Somewhere down here is a way out, and the clock is ticking.', 'De deur slaat achter je dicht. Ergens hier beneden is een uitgang, en de klok tikt.'),
      rooms: [['stairs', 0, 0], ['storage', 1, 0], ['boiler', 0, 1], ['wine', 1, 1]],
      doors: [[0, 1, -1], [0, 2, 0], [2, 3, 1]],
      locks: [{ k: 'safe', room: 0, digits: 3 }, { k: 'fuse', room: 2, rows: 2, cols: 3 }, { k: 'exit', room: 3 }] },
    { id: 'lab', name: T('The Lab', 'Het Lab'), level: T('Normal', 'Normaal'), min: 16, cols: 3, rows: 2,
      story: T('A night shift in an abandoned lab. The doors locked down at midnight. Get out before the guard comes back.', 'Nachtdienst in een verlaten lab. Om middernacht gingen alle deuren op slot. Wees weg voor de bewaker terugkomt.'),
      rooms: [['lobby', 0, 0], ['office', 1, 0], ['archive', 2, 0], ['lab', 0, 1], ['server', 1, 1], ['vault', 2, 1]],
      doors: [[0, 1, -1], [0, 3, -1], [1, 2, 0], [3, 4, 1], [4, 5, 2]],
      locks: [{ k: 'seq', room: 1, len: 6 }, { k: 'safe', room: 3, digits: 4 }, { k: 'sync', room: 4, levers: [2, 4] }, { k: 'exit', room: 5 }] },
    { id: 'mansion', name: T('The Mansion', 'Het Landhuis'), level: T('Hard', 'Moeilijk'), min: 22, cols: 4, rows: 2,
      story: T('The old mansion has been empty for years, but tonight the lights are on. And every door is locked.', 'Het oude landhuis staat al jaren leeg, maar vannacht branden de lichten. En elke deur zit op slot.'),
      rooms: [['hall', 0, 0], ['library', 1, 0], ['study', 2, 0], ['attic', 3, 0], ['kitchen', 0, 1], ['dining', 1, 1], ['conserv', 2, 1], ['basement', 3, 1]],
      doors: [[0, 1, -1], [0, 4, -1], [4, 5, -1], [1, 5, -1], [1, 2, 0], [5, 6, 1], [2, 3, 2], [3, 7, 3]],
      locks: [{ k: 'fuse', room: 1, rows: 3, cols: 4, links: 2 }, { k: 'seq', room: 5, len: 8, timed: 25 }, { k: 'sync', room: 2, levers: [2, 6, 0] }, { k: 'safe', room: 3, digits: 4 }, { k: 'exit', room: 7 }] },
  ];
  const LOCK = {
    safe: [T('safe', 'kluis'), 'safe'], fuse: [T('fuse box', 'stroomkast'), 'bolt'], seq: [T('code console', 'codeconsole'), 'console'], sync: [T('hydraulic door', 'hydraulische deur'), 'lever'], exit: [T('exit door', 'uitgang'), 'door'],
    // only in rooms that players make themselves (Make)
    code: [T('code lock', 'codeslot'), 'lock'], word: [T('riddle lock', 'raadselslot'), 'book'],
  };
  const PENALTY = { safe: 30, fuse: 30, seq: 15, exit: 45, code: 30, word: 15 };
  /* Symbols for consoles and diagrams: something you can say out loud. Drawn as SVG (shape, name, colour). */
  const GL = [['tri', T('triangle', 'driehoek'), 'red'], ['circ', T('circle', 'cirkel'), 'blue'], ['sq', T('square', 'vierkant'), 'green'], ['dia', T('diamond', 'ruit'), 'yellow'],
    ['star', T('star', 'ster'), 'orange'], ['cross', T('cross', 'kruis'), 'teal'], ['moon', T('moon', 'maan'), 'purple'], ['heart', T('heart', 'hart'), 'pink'],
    ['clover', T('club', 'klaver'), 'green'], ['sun', T('sun', 'zon'), 'orange'], ['spade', T('spade', 'schoppen'), 'navy'], ['flower', T('flower', 'bloem'), 'pink']];
  const SHAPE = {
    tri: '<path d="M12 3l9.5 17h-19z"/>', circ: '<circle cx="12" cy="12" r="9"/>', sq: '<rect x="3.5" y="3.5" width="17" height="17" rx="1"/>', dia: '<path d="M12 2l9 10-9 10-9-10z"/>',
    star: '<path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z"/>', cross: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
    moon: '<path d="M15 2.5a9.5 9.5 0 1 0 6.5 15.5A8 8 0 0 1 15 2.5z"/>', heart: '<path d="M12 21s-9-5.6-9-12a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6.4-9 12-9 12z"/>',
    clover: '<path d="M11 13h2l1.2 8h-4.4z"/><circle cx="12" cy="7" r="4"/><circle cx="7" cy="13" r="4"/><circle cx="17" cy="13" r="4"/>',
    sun: '<path d="M12 1l1.6 4h-3.2zM12 23l-1.6-4h3.2zM1 12l4-1.6v3.2zM23 12l-4 1.6v-3.2zM4.2 4.2l4 1.7-2.3 2.3zM19.8 19.8l-4-1.7 2.3-2.3zM19.8 4.2l-1.7 4-2.3-2.3zM4.2 19.8l1.7-4 2.3 2.3z"/><circle cx="12" cy="12" r="5"/>',
    spade: '<path d="M12 2C9 6 3 9 3 13.5A4.5 4.5 0 0 0 11 16l-1.5 6h5L13 16a4.5 4.5 0 0 0 8-2.5C21 9 15 6 12 2z"/>',
    flower: '<circle cx="12" cy="6.5" r="3.8"/><circle cx="17.3" cy="10.4" r="3.8"/><circle cx="15.3" cy="16.7" r="3.8"/><circle cx="8.7" cy="16.7" r="3.8"/><circle cx="6.7" cy="10.4" r="3.8"/><circle cx="12" cy="12" r="2.6" class="er-gc"/>',
  };
  /* Line icons in the app's style (viewBox 24, stroke). App.ICONS is used where it already has one. */
  const IC = {
    stairs: '<path d="M3 20h5v-5h5v-5h5V5h3"/><path d="M3 20V4"/>', box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
    bottle: '<path d="M10 3h4v4.5c2 1 3 2.6 3 4.8V21H7v-8.7c0-2.2 1-3.8 3-4.8z"/><path d="M7 14h10"/>',
    cabinet: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M5 9h14M5 15h14M11 6h2M11 12h2M11 18h2"/>',
    books: '<path d="M4 20V5h4v15M8 20V7h4v13M13.2 20l2.5-14 4 .8-2.5 14"/><path d="M3 20h18"/>',
    flask: '<path d="M9 3h6M10 3v6l-5.5 9.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3"/><path d="M7.5 15h9"/>',
    server: '<rect x="4" y="3" width="16" height="7" rx="1.5"/><rect x="4" y="14" width="16" height="7" rx="1.5"/><path d="M8 6.5h.01M8 17.5h.01"/>',
    safe: '<rect x="3" y="4" width="18" height="15" rx="2"/><circle cx="12" cy="11.5" r="4"/><path d="M12 7.5V9M12 14v1.5M8 11.5h1.5M14.5 11.5H16M6 19v2M18 19v2"/>',
    door: '<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17"/><path d="M3 21h18"/><circle cx="14.5" cy="12" r="1"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 20a2 2 0 0 0 2 2h13v-4"/>',
    quill: '<path d="M20 4C14 4 9 9 7 16l-2 4 4-2c7-2 11-7 11-14z"/><path d="M7 16l6-6"/>',
    web: '<path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4"/><path d="M12 7l3.5 1.5L17 12l-1.5 3.5L12 17l-3.5-1.5L7 12l1.5-3.5z"/>',
    pan: '<circle cx="10" cy="13" r="6"/><path d="M16 13h6"/>',
    plate: '<circle cx="13" cy="12" r="6.5"/><circle cx="13" cy="12" r="3"/><path d="M3 4v5a1.5 1.5 0 0 0 3 0V4M4.5 9v11"/>',
    plant: '<path d="M7 15h10l-1.5 6h-7z"/><path d="M12 15V9M12 9c0-3-2-5-5-5 0 3 2 5 5 5zM12 11c0-2.5 2-4.5 5-4.5 0 2.5-2 4.5-5 4.5z"/>',
    candle: '<rect x="9" y="10" width="6" height="11" rx="1"/><path d="M12 10V8M12 2.5c1.6 1.6 1.6 3.6 0 4.5-1.6-.9-1.6-2.9 0-4.5z"/>',
    note: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 11h6M9 15h6"/>',
    diagram: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M7 9h3v6h4V9h3"/>',
    console: '<rect x="3" y="7" width="18" height="12" rx="2"/><circle cx="8" cy="13" r="2"/><path d="M13 11h5M13 15h5M8 7V4"/>',
    screen: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4M7 11l2 2 3-3 2 2 3-3"/>',
    lever: '<path d="M5 20h14"/><rect x="8" y="16" width="8" height="4" rx="1"/><path d="M12 16l4-11"/><circle cx="16.5" cy="4" r="2"/>',
    tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
    radio: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M7 8l10-5"/><circle cx="15" cy="14" r="3"/><path d="M6 12h4M6 16h4"/>',
    frame: '<rect x="3" y="3" width="18" height="18" rx="1"/><rect x="6.5" y="6.5" width="11" height="11"/><path d="M6.5 15l3.5-3.5 2.5 2.5 2-2 3 3"/>',
    rug: '<rect x="4" y="6" width="16" height="12" rx="1"/><path d="M4 9.5h16M4 14.5h16M2 8h2M2 12h2M2 16h2M20 8h2M20 12h2M20 16h2"/>',
    mirror: '<ellipse cx="12" cy="10" rx="6" ry="7"/><path d="M9 21h6M12 17v4M9.5 7.5l2-2M9.5 11l5-5"/>',
    flashlight: '<path d="M8 2h8v4l-2 3v12h-4V9L8 6z"/><path d="M8 6h8M12 12v3"/>',
    decoder: '<rect x="5" y="2" width="14" height="20" rx="2"/><rect x="8" y="5" width="8" height="5" rx="1"/><path d="M8.5 14h.01M12 14h.01M15.5 14h.01M8.5 17.5h.01M12 17.5h.01M15.5 17.5h.01"/>',
    wrench: '<path d="M14 3.5a5 5 0 0 0-4.8 6.4L3.5 15.6a2.1 2.1 0 0 0 3 3l5.7-5.7A5 5 0 0 0 20.5 10l-3 1-2.5-2.5 1-3z"/>',
    crew: '<circle cx="12" cy="8.5" r="5"/><path d="M8.5 8.5h7"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
    spy: '<path d="M3 10h18M6 10l1.5-5.5h9L18 10"/><path d="M4.5 14.5c2.2-1.6 5-1.6 7.5 0 2.5-1.6 5.3-1.6 7.5 0-.5 2.5-2.5 3.5-4 3.5s-2.8-1-3.5-2c-.7 1-2 2-3.5 2s-3.5-1-4-3.5z"/>',
    megaphone: '<path d="M3 10v4h3l9 5V5L6 10z"/><path d="M18 9a3 3 0 0 1 0 6M7 14l1 6h3l-1-5"/>',
    radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12l6-6"/>',
    unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.8-1.2"/>',
    warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
    hourglass: '<path d="M6 3h12M6 21h12M7 3c0 4 5 5 5 9s-5 5-5 9M17 3c0 4-5 5-5 9s5 5 5 9"/>',
    snow: '<path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17"/><path d="M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5"/>',
    chain: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5"/>',
    walk: '<circle cx="13" cy="4" r="2"/><path d="M9 21l2.5-6.5L14 17v4M11.5 14.5L13 8l-4 2-1 4M13 8l2 3 3 1"/>',
    leave: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>', bag: '<path d="M6 8h12l-1 13H7z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    spin: '<path d="M12 3a9 9 0 1 0 9 9"/><path d="M12 8a4 4 0 1 0 4 4"/><path d="M21 3v6h-6"/>',
    siren: '<path d="M6 18v-5a6 6 0 0 1 12 0v5"/><path d="M4 18h16v3H4zM12 2.5v2M4.2 5.7l1.4 1.4M19.8 5.7l-1.4 1.4"/>',
    noentry: '<circle cx="12" cy="12" r="9"/><path d="M7 12h10"/>', minus: '<path d="M5 12h14"/>',
  };
  const icon = (name, cls) => App.svg(IC[name] || App.ICONS[name] || '', 'er-ic' + (cls ? ' ' + cls : ''));
  const TOOLS = {
    uv: ['flashlight', T('UV lamp', 'UV-lamp'), T('Reveals invisible ink. Notes that look blank to the others, you can read.', 'Maakt onzichtbare inkt zichtbaar. Briefjes die voor de rest leeg lijken, kun jij lezen.')],
    dec: ['decoder', T('Decoder', 'Decoder'), T('Translates the symbols on wiring diagrams into ON and OFF.', 'Vertaalt de symbolen op schakelschema\'s naar AAN en UIT.')],
    kit: ['wrench', T('Toolkit', 'Gereedschapskist'), T('Only you can open a fuse box and flip its switches.', 'Alleen jij kunt een stroomkast openmaken en de schakelaars omzetten.')],
  };
  const NOTE_NAMES = [T('Crumpled note', 'Verfrommeld briefje'), T('Scribble on the wall', 'Krabbel op de muur'), T('Torn page', 'Gescheurde pagina'), T('Sticky note', 'Geeltje'), T('Back of a photo', 'Achterkant van een foto'), T('Chalkboard', 'Krijtbord'), T('Receipt', 'Bonnetje'), T('Envelope', 'Envelop')];
  const DECOYS = [
    [T('Dusty cabinet', 'Stoffige kast'), 'cabinet', T('Only cobwebs. And a very old sandwich.', 'Alleen spinnenwebben. En een heel oude boterham.')],
    [T('Old radio', 'Oude radio'), 'radio', T('Static. For a second you think you hear a voice whisper "seven".', 'Ruis. Heel even denk je een stem "zeven" te horen fluisteren.')],
    [T('Painting', 'Schilderij'), 'frame', T('A gloomy portrait. The eyes seem to follow you around the room.', 'Een somber portret. De ogen lijken je door de kamer te volgen.')],
    [T('Rug', 'Kleed'), 'rug', T('Nothing underneath. Worth a try though.', 'Niks onder. Het was het proberen waard.')],
    [T('Clock', 'Klok'), 'clock', T('Stopped at 3:17. Probably means nothing. Probably.', 'Stilgestaan op 3:17. Betekent vast niks. Vast.')],
    [T('Bookshelf', 'Boekenkast'), 'books', T('Books about birds. So many birds.', 'Boeken over vogels. Heel veel vogels.')],
    [T('Mirror', 'Spiegel'), 'mirror', T('Someone wrote "BEHIND YOU" in the dust. Behind you is a wall.', 'Iemand schreef "ACHTER JE" in het stof. Achter je zit een muur.')],
  ];

  /* ---------- the house from the seed: the same on every device ---------- */
  const PRIMES = [2, 3, 5, 7];
  function makeClue(rng, code, D) {
    const p = rng.int(D), q = (p + 1 + rng.int(D - 1)) % D, a = code[p], b = code[q];
    const dg = (i) => T(`digit ${i + 1}`, `cijfer ${i + 1}`), Dg = (i) => T(`Digit ${i + 1}`, `Cijfer ${i + 1}`);
    const sum = (x) => x.reduce((m, v) => m + v, 0);
    switch (rng.int(10)) {
      case 0: return { f: (x) => x[p] % 2 === a % 2, t: Dg(p) + (a % 2 ? T(' is odd.', ' is oneven.') : T(' is even.', ' is even.')) };
      case 1: { const v = 1 + rng.int(8); if (v === a) return null; return a > v ? { f: (x) => x[p] > v, t: Dg(p) + T(` is greater than ${v}.`, ` is groter dan ${v}.`) } : { f: (x) => x[p] < v, t: Dg(p) + T(` is smaller than ${v}.`, ` is kleiner dan ${v}.`) }; }
      case 2:
        if (a === b) return { f: (x) => x[p] === x[q], t: Dg(p) + T(' and ', ' en ') + dg(q) + T(' are the same.', ' zijn gelijk.') };
        return a > b ? { f: (x) => x[p] > x[q], t: Dg(p) + T(' is greater than ', ' is groter dan ') + dg(q) + '.' } : { f: (x) => x[p] < x[q], t: Dg(p) + T(' is smaller than ', ' is kleiner dan ') + dg(q) + '.' };
      case 3: { const s = sum(code); return { f: (x) => sum(x) === s, t: T(`All digits add up to ${s}.`, `Alle cijfers samen zijn ${s}.`) }; }
      case 4: { const s = a + b; return { f: (x) => x[p] + x[q] === s, t: Dg(p) + T(' plus ', ' plus ') + dg(q) + T(` makes ${s}.`, ` is ${s}.`) }; }
      case 5: { const d = Math.abs(a - b); if (!d) return null; return { f: (x) => Math.abs(x[p] - x[q]) === d, t: Dg(p) + T(' and ', ' en ') + dg(q) + T(` differ by ${d}.`, ` verschillen ${d}.`) }; }
      case 6: { const v = rng.int(10); return code.includes(v) ? { f: (x) => x.includes(v), t: T(`There is a ${v} in the code.`, `Er zit een ${v} in de code.`) } : { f: (x) => !x.includes(v), t: T(`There is no ${v} in the code.`, `Er zit geen ${v} in de code.`) }; }
      case 7: { const k = code.filter((v) => v % 2).length; return { f: (x) => x.filter((v) => v % 2).length === k, t: k === 1 ? T('Exactly one digit is odd.', 'Precies één cijfer is oneven.') : T(`Exactly ${k} digits are odd.`, `Precies ${k} cijfers zijn oneven.`) }; }
      case 8: { const pr = PRIMES.includes(a); return { f: (x) => PRIMES.includes(x[p]) === pr, t: Dg(p) + (pr ? T(' is a prime number.', ' is een priemgetal.') : T(' is not a prime number.', ' is geen priemgetal.')) }; }
      default: {
        const m = Math.max(...code); if (code.filter((v) => v === m).length > 1) return null;
        const i = code.indexOf(m);
        return { f: (x) => { const mx = Math.max(...x); return x.indexOf(mx) === i && x.lastIndexOf(mx) === i; }, t: T(`The highest digit is ${dg(i)}.`, `Het hoogste cijfer is ${dg(i)}.`) };
      }
    }
  }
  /** A code plus a minimal set of clues that together leave exactly one possibility. */
  function safeGen(rng, D) {
    const all = [];
    for (let x = 0; x < 10 ** D; x++) all.push(String(x).padStart(D, '0').split('').map(Number));
    const count = (cl) => { let n = 0; for (const x of all) if (cl.every((c) => c.f(x))) n++; return n; };
    for (let attempt = 0; ; attempt++) {
      const code = Array.from({ length: D }, () => rng.int(10));
      let cand = all, chosen = [];
      for (let i = 0; i < 400 && cand.length > 1; i++) {
        const c = makeClue(rng, code, D);
        if (!c) continue;
        const next = cand.filter(c.f);
        if (next.length < cand.length) { chosen.push(c); cand = next; }
      }
      if (cand.length !== 1) continue;
      for (let i = chosen.length - 1; i >= 0; i--) { const rest = chosen.filter((_, j) => j !== i); if (count(rest) === 1) chosen = rest; }
      if (chosen.length < D + 1 && attempt < 30) continue; // too few clues is too easy
      return { code: code.join(''), clues: chosen.map((c) => c.t) };
    }
  }

  function world(seed, scId, n) {
    const sc = SCEN.find((s) => s.id === scId) || SCEN[0];
    const rng = App.makeRng((seed ^ App.hash('escape:' + sc.id + ':' + n)) >>> 0);
    const rooms = sc.rooms.map(([k, x, y], i) => ({ i, k, x, y, name: ROOM[k][0], icon: ROOM[k][1] }));
    const doors = sc.doors.map(([a, b, l], i) => ({ i, a, b, l }));
    const objs = [];
    let oid = 0;
    const add = (o) => { o.id = 'o' + oid++; objs.push(o); return o; };
    /** Rooms you can reach while lock k is the next one (all earlier locks solved). */
    const reach = (k) => {
      const seen = new Set([0]), todo = [0];
      while (todo.length) {
        const r = todo.pop();
        doors.forEach((d) => {
          if (d.l !== -1 && d.l >= k) return;
          const o = d.a === r ? d.b : d.b === r ? d.a : -1;
          if (o >= 0 && !seen.has(o)) { seen.add(o); todo.push(o); }
        });
      }
      return [...seen];
    };
    /** count rooms from the reachable ones, spread out, preferring rooms other than avoid. */
    const spread = (k, count, avoid) => {
      const rs = rng.shuffle(reach(k));
      const pref = rs.filter((r) => r !== avoid).concat(rs.filter((r) => r === avoid));
      return Array.from({ length: count }, (_, i) => pref[i % pref.length]);
    };
    const hasFuse = sc.locks.some((l) => l.k === 'fuse');
    const tools = hasFuse ? ['uv', 'dec', 'kit'] : ['uv'];
    const locks = sc.locks.map((def, li) => {
      const L = Object.assign({ i: li }, def, { name: LOCK[def.k][0], icon: LOCK[def.k][1] });
      if (def.k === 'safe') {
        const s = safeGen(rng, def.digits);
        L.code = s.code;
        add({ kind: 'keypad', room: def.room, lock: li });
        const places = spread(li, s.clues.length, def.room), names = rng.shuffle(NOTE_NAMES.slice());
        const uvCount = Math.max(1, Math.round(s.clues.length / 3)), uvAt = new Set(rng.shuffle(s.clues.map((_, i) => i)).slice(0, uvCount));
        s.clues.forEach((t, i) => add({ kind: 'note', room: places[i], lock: li, text: t, uv: uvAt.has(i), title: names[i % names.length] }));
      } else if (def.k === 'fuse') {
        const R = def.rows, C = def.cols, g = rng.shuffle(GL.map((_, i) => i)).slice(0, 4);
        L.on = [g[0], g[1]]; L.off = [g[2], g[3]];
        let target;
        do { target = Array.from({ length: R * C }, () => rng.int(2)); }
        while (Array.from({ length: R }, (_, r) => target.slice(r * C, r * C + C)).some((row) => row.every((b) => b === row[0])));
        L.target = target;
        L.sym = target.map((b) => (b ? rng.pick(L.on) : rng.pick(L.off)));
        L.links = [];
        for (let k = 0; k < (def.links || 0); k++) {
          const i = rng.int(R * C); let j = rng.int(R * C);
          if (j === i) j = (i + 1) % (R * C);
          if (!L.links.some((x) => x[0] === i)) L.links.push([i, j]);
        }
        add({ kind: 'fuse', room: def.room, lock: li });
        // the diagram is somewhere else; with three rows or more, split over two rooms
        const parts = R >= 3 ? [[0, 1], [2, R - 1]] : [[0, R - 1]];
        const places = spread(li, parts.length, def.room);
        parts.forEach(([from, to], i) => add({ kind: 'diagram', room: places[i], lock: li, from, to, part: i, parts: parts.length }));
      } else if (def.k === 'seq') {
        const G = rng.shuffle(GL.map((_, i) => i)).slice(0, def.len >= 8 ? 10 : 8);
        const seq = [];
        for (let i = 0; i < def.len; i++) { let g; do { g = rng.pick(G); } while (g === seq[i - 1]); seq.push(g); }
        L.seq = seq; L.timed = def.timed || 0;
        const rs = rng.shuffle(reach(li)).slice(0, Math.min(3, reach(li).length));
        const consoles = rs.map(() => []);
        rng.shuffle(G.slice()).forEach((g, i) => consoles[i % consoles.length].push(g));
        rs.forEach((r, i) => add({ kind: 'console', room: r, lock: li, glyphs: consoles[i].sort((a, b) => a - b) }));
        L.where = {};
        rs.forEach((r, i) => consoles[i].forEach((g) => (L.where[g] = r)));
        const cut = Math.ceil(def.len / 2), places = spread(li, 2, -1);
        if (places[0] === places[1]) places[1] = reach(li).find((r) => r !== places[0]) ?? places[1];
        [[0, cut], [cut, def.len]].forEach(([from, to], i) => add({ kind: 'display', room: places[i], lock: li, from, to, part: i }));
      } else if (def.k === 'sync') {
        L.levers = def.levers.slice();
        L.levers.forEach((r, i) => add({ kind: 'lever', room: r, lock: li, n: i }));
      } else if (def.k === 'exit') {
        L.code = '';
        sc.locks.forEach((_, j) => {
          if (j === li) return;
          const d = rng.int(10);
          L.code += d;
          add({ kind: 'frag', room: sc.locks[j].room, lock: j, after: j, digit: d, n: L.code.length });
        });
        L.frags = L.code.length;
        add({ kind: 'exitpad', room: def.room, lock: li });
      }
      return L;
    });
    // red herrings: half of the rooms get something to search that turns out to be nothing
    const decoys = rng.shuffle(DECOYS.slice());
    rooms.forEach((r, i) => { if (rng.chance(0.55)) { const d = decoys[i % decoys.length]; add({ kind: 'decoy', room: r.i, title: d[0], icon: d[1], text: d[2] }); } });
    return { sc, rooms, doors, locks, objs, tools, n };
  }

  const doorBetween = (W, a, b) => W.doors.find((d) => (d.a === a && d.b === b) || (d.a === b && d.b === a));

  /* ---------- host: the only real game state ---------- */
  function makeHost(W, players, sabSeat, sendAll, sendTo, onLocal) {
    const n = players.length;
    const t0 = performance.now();
    const now = () => (performance.now() - t0) / 1000;
    const st = {
      v: 0, ph: 'play', now: 0, end: W.sc.min * 60,
      pos: players.map(() => 0), mv: players.map(() => -1), foc: players.map(() => ''),
      sol: W.locks.map(() => 0), sw: {}, sq: {}, sqd: {}, hold: {}, hs: {},
      jam: {}, blk: 0, scr: {}, cd: 30, frz: {}, out: [], caught: -1, meet: [], vote: null,
      tools: {}, log: [], lid: 0, res: null,
    };
    if (W.custom) st.cd = 0; // one player, no saboteur: no cooldown ticking in the view
    W.locks.forEach((L) => {
      if (L.k === 'fuse') st.sw[L.i] = L.target.map(() => 0);
      if (L.k === 'seq') st.sq[L.i] = 0;
      if (L.k === 'sync') { st.hold[L.i] = L.levers.map(() => -1); st.hs[L.i] = 0; }
    });
    // gear: spread over the players in a random order
    const order = App.shuffle(players.map((_, i) => i));
    W.tools.forEach((tk, i) => (st.tools[tk] = order[i % n]));
    const told = players.map(() => new Set());
    let sendTimer = null, timers = [];
    const active = () => players.map((_, i) => i).filter((i) => !st.out.includes(i) && st.caught !== i);
    const log = (...e) => { st.lid++; st.log.push([st.lid].concat(e)); if (st.log.length > 6) st.log.shift(); };
    const flush = () => {
      clearTimeout(sendTimer); sendTimer = null;
      st.v++; st.now = Math.round(now() * 100) / 100;
      const m = { t: 'st', s: st };
      sendAll(m); onLocal(JSON.parse(JSON.stringify(m)));
    };
    const dirty = (fast) => { if (fast) return flush(); if (!sendTimer) sendTimer = setTimeout(flush, host.throttle); };
    const penalty = (s) => { st.end -= s; };
    const finish = (win) => {
      if (st.ph === 'end') return;
      st.ph = 'end'; st.vote = null; st.res = { win, sab: sabSeat, left: Math.max(0, Math.round(st.end - now())) };
      flush();
      host.stop();
    };
    const solve = (li) => {
      st.sol[li] = 1;
      log('ok', li);
      if (W.locks[li].k === 'exit' || W.locks[li].last) return finish(true);
      dirty(true);
    };
    const releaseHolds = (seat) => W.locks.forEach((L) => {
      if (L.k !== 'sync') return;
      st.hold[L.i] = st.hold[L.i].map((s) => (s === seat ? -1 : s));
      checkSync(L);
    });
    const need = (L) => Math.max(1, Math.min(L.levers.length, active().length));
    const checkSync = (L) => {
      const held = st.hold[L.i].filter((s) => s >= 0).length;
      if (held >= need(L)) { if (!st.hs[L.i]) st.hs[L.i] = now(); } else st.hs[L.i] = 0;
      st.need = st.need || {}; st.need[L.i] = need(L);
    };
    W.locks.forEach((L) => L.k === 'sync' && checkSync(L));
    const giveTools = (seat) => {
      Object.keys(st.tools).forEach((tk) => {
        if (st.tools[tk] !== seat) return;
        const cand = active().filter((s) => s !== seat);
        if (!cand.length) return;
        const load = (s) => Object.values(st.tools).filter((x) => x === s).length;
        const to = cand.sort((a, b) => load(a) - load(b))[0];
        st.tools[tk] = to;
        log('tool', tk, to);
      });
    };
    const trace = () => {
      if (sabSeat < 0) return;
      const crew = active().filter((s) => s !== sabSeat);
      const rec = App.shuffle(crew.slice());
      for (const r of rec) {
        const opts = crew.filter((c) => c !== r && !told[r].has(c));
        if (!opts.length) continue;
        const c = App.pick(opts);
        told[r].add(c);
        sendTo(r, { t: 'pv', k: 'trace', c });
        return;
      }
    };
    const resolveVote = () => {
      const v = st.vote; if (!v) return;
      st.vote = null;
      const act = active(), tally = {};
      Object.values(v.v).forEach((t) => { if (t >= 0) tally[t] = (tally[t] || 0) + 1; });
      const top = Object.keys(tally).map(Number).sort((a, b) => tally[b] - tally[a])[0];
      if (top == null || tally[top] <= act.length / 2) { log('skip'); return dirty(true); }
      if (top === sabSeat) {
        st.caught = top; st.end += 60; log('ej', top, 1);
        releaseHolds(top); giveTools(top);
      } else {
        st.frz[top] = now() + 30; penalty(60); log('ej', top, 0);
        releaseHolds(top);
      }
      dirty(true);
    };

    /** An action from a player (seat), from a guest or from the host itself. */
    function act(seat, m) {
      if (st.ph !== 'play' || !m || st.out.includes(seat)) return;
      const t = now();
      const stuck = st.caught === seat || (st.frz[seat] || 0) > t;
      const L = W.locks[m.l];
      const here = (room) => st.pos[seat] === room && st.mv[seat] === -1;
      switch (m.a) {
        case 'foc': st.foc[seat] = String(m.o || '').slice(0, 8); return dirty();
        case 'vote':
          if (!st.vote || st.caught === seat) return;
          st.vote.v[seat] = typeof m.v === 'number' ? m.v : -1;
          if (active().every((s) => s in st.vote.v)) return resolveVote();
          return dirty(true);
        case 'meet':
          if (st.vote || st.meet.includes(seat) || st.caught === seat) return;
          st.meet.push(seat); st.vote = { by: seat, until: t + 30, v: {} }; log('meet', seat);
          return dirty(true);
      }
      if (stuck) return;
      switch (m.a) {
        case 'go': {
          const to = m.r, from = st.pos[seat];
          if (st.mv[seat] !== -1) return;
          const d = doorBetween(W, from, to);
          if (!d || (d.l >= 0 && !st.sol[d.l]) || (st.jam[d.i] || 0) > t) return;
          st.mv[seat] = to; st.foc[seat] = '';
          releaseHolds(seat);
          dirty(true);
          timers.push(setTimeout(() => { if (st.ph !== 'play') return; st.pos[seat] = to; st.mv[seat] = -1; dirty(true); }, 900));
          return;
        }
        case 'key': {
          if (!L || st.sol[L.i] || (L.k !== 'safe' && L.k !== 'exit' && L.k !== 'code') || !here(L.room) || (st.scr[L.room] || 0) > t) return;
          if (String(m.c) === L.code) return solve(L.i);
          penalty(PENALTY[L.k]); log('bad', L.i, seat);
          return dirty(true);
        }
        case 'ans': {
          if (!L || L.k !== 'word' || st.sol[L.i] || !here(L.room)) return;
          if (answers(L.answer).includes(normAnswer(m.c))) return solve(L.i);
          penalty(PENALTY.word); log('bad', L.i, seat);
          return dirty(true);
        }
        case 'sw': {
          if (!L || L.k !== 'fuse' || st.sol[L.i] || !here(L.room) || st.tools.kit !== seat || (st.scr[L.room] || 0) > t) return;
          const sw = st.sw[L.i], i = m.i | 0;
          if (i < 0 || i >= sw.length) return;
          sw[i] ^= 1;
          L.links.forEach(([a, b]) => { if (a === i) sw[b] ^= 1; });
          return dirty(true);
        }
        case 'fuse': {
          if (!L || L.k !== 'fuse' || st.sol[L.i] || !here(L.room) || (st.scr[L.room] || 0) > t) return;
          if (st.sw[L.i].every((b, i) => b === L.target[i])) return solve(L.i);
          const C = L.cols, good = Array.from({ length: L.rows }, (_, r) => st.sw[L.i].slice(r * C, r * C + C).every((b, c) => b === L.target[r * C + c])).filter(Boolean).length;
          penalty(PENALTY.fuse); log('fbad', L.i, good, L.rows);
          return dirty(true);
        }
        case 'btn': {
          if (!L || L.k !== 'seq' || st.sol[L.i] || !here(L.where[m.g]) || (st.scr[st.pos[seat]] || 0) > t) return;
          const p = st.sq[L.i];
          if (m.g === L.seq[p]) {
            st.sq[L.i] = p + 1;
            if (p === 0 && L.timed) st.sqd[L.i] = t + L.timed;
            if (p + 1 === L.seq.length) { delete st.sqd[L.i]; return solve(L.i); }
          } else {
            st.sq[L.i] = 0; delete st.sqd[L.i]; penalty(PENALTY.seq); log('sbad', L.i, st.pos[seat]);
          }
          return dirty(true);
        }
        case 'hold': {
          if (!L || L.k !== 'sync' || st.sol[L.i]) return;
          const k = m.n | 0, room = L.levers[k];
          if (room == null) return;
          if (m.on) { if (!here(room) || (st.scr[room] || 0) > t) return; if (st.hold[L.i][k] < 0) st.hold[L.i][k] = seat; }
          else if (st.hold[L.i][k] === seat) st.hold[L.i][k] = -1;
          checkSync(L);
          return dirty(true);
        }
        case 'sab': {
          if (seat !== sabSeat || t < st.cd) return;
          const r = st.pos[seat];
          if (m.k === 'blk') { st.blk = t + 12; log('sab', 'blk'); }
          else if (m.k === 'alarm') { penalty(20); log('sab', 'alarm'); }
          else if (m.k === 'jam') {
            W.doors.forEach((d) => { if (d.a === r || d.b === r) st.jam[d.i] = t + 20; });
            log('sab', 'jam', r);
          } else if (m.k === 'scr') {
            st.scr[r] = t + 15;
            W.locks.forEach((L2) => {
              if (st.sol[L2.i]) return;
              if (L2.k === 'fuse' && L2.room === r) st.sw[L2.i] = st.sw[L2.i].map(() => (Math.random() < 0.5 ? 1 : 0));
              if (L2.k === 'seq' && Object.values(L2.where).includes(r)) { st.sq[L2.i] = 0; delete st.sqd[L2.i]; }
              if (L2.k === 'sync') { st.hold[L2.i] = st.hold[L2.i].map((s, k) => (L2.levers[k] === r ? -1 : s)); checkSync(L2); }
            });
            log('sab', 'scr', r);
          } else return;
          st.cd = t + 45;
          trace();
          return dirty(true);
        }
      }
    }

    const host = {
      st, act, throttle: 60,
      leave(seat) {
        if (st.out.includes(seat) || st.ph === 'end') return;
        st.out.push(seat); log('gone', seat);
        releaseHolds(seat); giveTools(seat);
        if (st.vote && active().every((s) => s in st.vote.v)) resolveVote();
        dirty(true);
      },
      stop() { clearInterval(tick); clearTimeout(sendTimer); timers.forEach(clearTimeout); },
      flush,
    };
    let beat = 0;
    const tick = setInterval(() => {
      if (st.ph !== 'play') return;
      const t = now();
      if (t >= st.end) return finish(false);
      W.locks.forEach((L) => {
        if (st.sol[L.i]) return;
        if (L.k === 'seq' && st.sqd[L.i] && t > st.sqd[L.i]) { st.sq[L.i] = 0; delete st.sqd[L.i]; log('cool', L.i); dirty(true); }
        if (L.k === 'sync' && st.hs[L.i] && t - st.hs[L.i] >= 4) solve(L.i);
      });
      if (st.vote && t >= st.vote.until) resolveVote();
      if (++beat % 8 === 0) dirty(true); // heartbeat every 2 s: keeps clocks in sync
    }, 250);
    return host;
  }

  /* ---------- Make: an escape room of your own (js/core/creator.js) ----------
     data: { v: 1, min: minutes, story, rooms: [{ k: room kind (ROOM), lock, notes: [{ title, text }] }] }
     Rooms snake through a grid (2 to 6 rooms), so room i always borders room i + 1. Each room has one lock: the lock
     in room i opens the door to room i + 1, the lock in the last room opens the exit. Locks:
       { t: 'code', code: '123' }                    a keypad; the maker hides the code in notes
       { t: 'word', q: 'riddle', a: 'answer / alt' } a riddle with one or more answers (separated by /)
       { t: 'seq', seq: [glyph, ...], at: room }     a code console; the screen with the order hangs in room at (≤ i)
       { t: 'fuse', rows, cols, on: [0|1], at: room } a fuse box; the wiring diagram hangs in room at (≤ i)
     Custom rooms are played alone, on one device: the same host and view as the multiplayer game, with one player and
     no saboteur. The check is 'beaten': the maker plays it out in Test (the answers are only proven by playing). */
  const CUSTOM_N = { 2: [2, 1], 3: [3, 1], 4: [2, 2], 6: [3, 2] };
  const CUSTOM_T = ['code', 'word', 'seq', 'fuse'];
  const ROOM_KEYS = Object.keys(ROOM);
  const normAnswer = (s) => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  /** The accepted answers of a riddle, normalized. */
  const answers = (a) => String(a == null ? '' : a).split('/').map(normAnswer).filter(Boolean);
  /** Room positions: a path that snakes through the grid. */
  const snake = (n) => Array.from({ length: n }, (_, i) => { const C = CUSTOM_N[n][0], y = Math.floor(i / C); return [y % 2 ? C - 1 - (i % C) : i % C, y]; });
  const newLock = (t, i) => (t === 'word' ? { t, q: '', a: '' } : t === 'seq' ? { t, seq: [], at: i } : t === 'fuse' ? { t, rows: 2, cols: 3, on: [1, 0, 1, 0, 1, 1], at: i } : { t: 'code', code: '' });
  function blankRoom(n) {
    n = CUSTOM_N[+n] ? +n : 4;
    const kinds = { 2: ['hall', 'study'], 3: ['hall', 'library', 'study'], 4: ['stairs', 'storage', 'boiler', 'wine'], 6: ['lobby', 'office', 'archive', 'lab', 'server', 'vault'] }[n];
    return { v: 1, min: 10, story: '', rooms: kinds.map((k, i) => ({ k, lock: newLock('code', i), notes: [] })) };
  }
  function validateRoom(d) {
    const damaged = T('This escape room is damaged.', 'Deze escaperoom is beschadigd.');
    if (!d || typeof d !== 'object' || d.v !== 1 || !Array.isArray(d.rooms) || !CUSTOM_N[d.rooms.length]) return [damaged];
    if (!Number.isInteger(d.min) || d.min < 3 || d.min > 30 || (d.story != null && typeof d.story !== 'string')) return [damaged];
    const n = d.rooms.length;
    if (d.rooms.some((r) => !r || typeof r !== 'object' || !ROOM_KEYS.includes(r.k) || !r.lock || typeof r.lock !== 'object' || !CUSTOM_T.includes(r.lock.t)
      || (r.notes != null && (!Array.isArray(r.notes) || r.notes.some((x) => !x || typeof x !== 'object' || typeof x.text !== 'string' || (x.title != null && typeof x.title !== 'string')))))) return [damaged];
    const e = [];
    if ((d.story || '').length > 300) e.push(T('The story is too long (at most 300 characters).', 'Het verhaal is te lang (hoogstens 300 tekens).'));
    if (new Set(d.rooms.map((r) => r.k)).size !== n) e.push(T('Every room needs a different kind.', 'Elke kamer moet een andere soort zijn.'));
    d.rooms.forEach((r, i) => {
      const c = r.lock, pre = T(`Room ${i + 1}: `, `Kamer ${i + 1}: `);
      const isAt = (x) => Number.isInteger(x) && x >= 0 && x <= i;
      if (c.t === 'code') {
        if (typeof c.code !== 'string' || !/^\d{3,6}$/.test(c.code)) e.push(pre + T('the code needs 3 to 6 digits.', 'de code heeft 3 tot 6 cijfers nodig.'));
        else if (!d.rooms.slice(0, i + 1).some((x) => (x.notes || []).length)) e.push(pre + T('leave a note with a clue to the code, in this room or an earlier one.', 'leg een briefje met een aanwijzing voor de code neer, in deze kamer of een eerdere.'));
      } else if (c.t === 'word') {
        if (typeof c.q !== 'string' || c.q.trim().length < 5) e.push(pre + T('write a riddle (at least 5 characters).', 'schrijf een raadsel (minstens 5 tekens).'));
        else if (c.q.length > 200) e.push(pre + T('the riddle is too long (at most 200 characters).', 'het raadsel is te lang (hoogstens 200 tekens).'));
        if (typeof c.a !== 'string' || !answers(c.a).length) e.push(pre + T('give the answer to the riddle.', 'geef het antwoord op het raadsel.'));
        else if (c.a.length > 40) e.push(pre + T('the answer is too long (at most 40 characters).', 'het antwoord is te lang (hoogstens 40 tekens).'));
      } else if (c.t === 'seq') {
        if (!Array.isArray(c.seq) || c.seq.some((g) => !Number.isInteger(g) || g < 0 || g >= GL.length) || !isAt(c.at)) e.push(damaged);
        else if (c.seq.length < 3 || c.seq.length > 10) e.push(pre + T('the console needs 3 to 10 symbols.', 'de console heeft 3 tot 10 symbolen nodig.'));
      } else if (c.t === 'fuse') {
        if (![1, 2, 3].includes(c.rows) || ![2, 3, 4].includes(c.cols) || !Array.isArray(c.on) || c.on.length !== c.rows * c.cols || c.on.some((b) => b !== 0 && b !== 1) || !isAt(c.at)) e.push(damaged);
        else if (!c.on.includes(1)) e.push(pre + T('switch at least one switch ON in the fuse box.', 'zet minstens één schakelaar AAN in de stroomkast.'));
      }
      const notes = r.notes || [];
      if (notes.length > 4) e.push(pre + T('at most 4 notes per room.', 'hoogstens 4 briefjes per kamer.'));
      if (notes.some((x) => !x.text.trim())) e.push(pre + T('a note is empty.', 'een briefje is leeg.'));
      if (notes.some((x) => x.text.length > 200 || (x.title || '').length > 30)) e.push(pre + T('a note is too long.', 'een briefje is te lang.'));
    });
    return [...new Set(e)];
  }
  /** The house for a custom room, in the same shape as world(). */
  function customWorld(d, seed, title) {
    const n = d.rooms.length, [C, R] = CUSTOM_N[n], at = snake(n);
    const rng = App.makeRng((seed ^ App.hash('escape:custom')) >>> 0);
    const sc = { id: 'custom', name: title || T('Escape room', 'Escaperoom'), level: '', min: d.min, cols: C, rows: R,
      story: (d.story || '').trim() || T('The door slams shut behind you. Find the way out before the time runs out.', 'De deur slaat achter je dicht. Vind de uitweg voor de tijd op is.') };
    const rooms = d.rooms.map((r, i) => ({ i, k: r.k, x: at[i][0], y: at[i][1], name: ROOM[r.k][0], icon: ROOM[r.k][1] }));
    const doors = rooms.slice(1).map((_, i) => ({ i, a: i, b: i + 1, l: i }));
    const objs = [];
    let oid = 0;
    const add = (o) => { o.id = 'o' + oid++; objs.push(o); return o; };
    const locks = d.rooms.map((r, li) => {
      const c = r.lock, k = c.t === 'code' ? 'code' : c.t;
      const L = { i: li, k, room: li, name: LOCK[k][0], icon: LOCK[k][1], last: li === n - 1 };
      if (c.t === 'code') { L.code = c.code; add({ kind: 'keypad', room: li, lock: li }); }
      else if (c.t === 'word') { L.q = c.q; L.answer = c.a; add({ kind: 'riddle', room: li, lock: li }); }
      else if (c.t === 'seq') {
        L.seq = c.seq.slice(); L.timed = 0;
        const used = [...new Set(L.seq)];
        const glyphs = used.concat(rng.shuffle(GL.map((_, g) => g).filter((g) => !used.includes(g))).slice(0, Math.max(0, 6 - used.length))).sort((a, b) => a - b);
        L.where = {};
        glyphs.forEach((g) => (L.where[g] = li));
        add({ kind: 'console', room: li, lock: li, glyphs });
        add({ kind: 'display', room: c.at, lock: li, from: 0, to: L.seq.length, part: 0, parts: 1 });
      } else if (c.t === 'fuse') {
        L.rows = c.rows; L.cols = c.cols; L.target = c.on.slice(); L.links = [];
        const g = rng.shuffle(GL.map((_, x) => x)).slice(0, 4);
        L.on = [g[0], g[1]]; L.off = [g[2], g[3]];
        L.sym = L.target.map((b) => (b ? rng.pick(L.on) : rng.pick(L.off)));
        add({ kind: 'fuse', room: li, lock: li });
        add({ kind: 'diagram', room: c.at, lock: li, from: 0, to: c.rows - 1, part: 0, parts: 1 });
      }
      return L;
    });
    d.rooms.forEach((r, ri) => (r.notes || []).forEach((x, k) => add({ kind: 'note', room: ri, lock: null, uv: false, text: x.text, title: (x.title || '').trim() || NOTE_NAMES[(ri + k) % NOTE_NAMES.length] })));
    const tools = locks.some((L) => L.k === 'fuse') ? ['dec', 'kit'] : [];
    return { sc, rooms, doors, locks, objs, tools, n: 1, custom: true };
  }
  const FLOOR_FILL = { wood: '#D9A86C', tile: '#F4EFE6', stone: '#C9C2B4' };
  function thumbRoom(d) {
    const rs = d && Array.isArray(d.rooms) && CUSTOM_N[d.rooms.length] ? d.rooms : blankRoom(4).rooms;
    const n = rs.length, [C, R] = CUSTOM_N[n], at = snake(n), s = Math.min(44 / C, 36 / R), ox = (48 - s * C) / 2, oy = (48 - s * R) / 2;
    let o = '';
    rs.forEach((r, i) => { o += `<rect x="${(ox + at[i][0] * s).toFixed(2)}" y="${(oy + at[i][1] * s).toFixed(2)}" width="${s.toFixed(2)}" height="${s.toFixed(2)}" fill="${FLOOR_FILL[(ROOM[r && r.k] || ROOM.hall)[2]]}" stroke="#231F2A" stroke-width="1.6"/>`; });
    for (let i = 0; i < n - 1; i++) {
      const cx = ox + ((at[i][0] + at[i + 1][0]) / 2 + 0.5) * s, cy = oy + ((at[i][1] + at[i + 1][1]) / 2 + 0.5) * s;
      o += `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="2.6" fill="#D6453D" stroke="#231F2A" stroke-width="1"/>`;
    }
    const [lx, ly] = at[n - 1], ex = lx === C - 1 ? ox + C * s : ox + (lx + 0.5) * s, ey = lx === C - 1 ? oy + (ly + 0.5) * s : oy + R * s;
    return o + `<circle cx="${ex.toFixed(2)}" cy="${ey.toFixed(2)}" r="2.8" fill="#5BAA5E" stroke="#231F2A" stroke-width="1"/>`;
  }
  const glyphEl = (g) => {
    const s = App.svg(SHAPE[GL[g][0]], 'er-g');
    s.style.color = 'var(--p-' + GL[g][2] + ')';
    s.setAttribute('role', 'img'); s.setAttribute('aria-label', GL[g][1]);
    return s;
  };

  function roomEditor(root, ed) {
    const d = ed.data, n = d.rooms.length, [C, R] = CUSTOM_N[n], at = snake(n);
    let cur = Math.min(n - 1, Math.max(0, ed.setting('mk-room', 0) | 0));
    const TYPE_LABEL = { code: T('Code', 'Code'), word: T('Riddle', 'Raadsel'), seq: T('Symbols', 'Symbolen'), fuse: T('Fuse box', 'Stroomkast') };
    const TYPE_ICON = { code: 'lock', word: 'book', seq: 'console', fuse: 'bolt' };
    const map = h('div', { class: 'mk-er-map', role: 'group', 'aria-label': T('Rooms', 'Kamers') });
    map.style.gridTemplateColumns = `repeat(${C}, minmax(0, 1fr))`;
    const panel = h('div', { class: 'mk-er-panel' });
    const roomName = (i) => ROOM[d.rooms[i].k][0];

    function renderMap() {
      const cells = [];
      for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) {
        const i = at.findIndex(([a, b]) => a === x && b === y), r = d.rooms[i], nn = (r.notes || []).length;
        cells.push(h('button', { type: 'button', class: 'mk-er-room fl-' + ROOM[r.k][2] + (i === cur ? ' on' : ''), 'aria-pressed': String(i === cur), onclick: () => { cur = i; ed.setSetting('mk-room', i); renderMap(); renderPanel(); } },
          h('span', { class: 'mk-er-no' }, String(i + 1)),
          icon(ROOM[r.k][1]),
          h('b', null, ROOM[r.k][0]),
          h('small', null, icon(TYPE_ICON[r.lock.t]), TYPE_LABEL[r.lock.t] + (i === n - 1 ? ' · ' + T('exit', 'uitgang') : ' → ' + (i + 2))),
          nn ? h('small', null, icon('note'), T(nn + (nn === 1 ? ' note' : ' notes'), nn + (nn === 1 ? ' briefje' : ' briefjes'))) : null));
      }
      map.replaceChildren(...cells);
    }
    const field = (label, el, hint) => h('label', { class: 'mk-er-field' }, h('span', null, label), el, hint ? h('small', null, hint) : null);
    const roomSelect = (c, i, label) => field(label, h('select', { class: 'input', onchange: (e) => { c.at = +e.target.value; ed.change(); } },
      d.rooms.slice(0, i + 1).map((_, j) => h('option', { value: j, selected: j === c.at }, (j + 1) + '. ' + roomName(j)))));

    function lockBody(i) {
      const c = d.rooms[i].lock, box = h('div', { class: 'mk-er-lock' });
      if (c.t === 'code') {
        const input = h('input', { class: 'input mk-er-code', value: c.code, inputmode: 'numeric', maxlength: 6, placeholder: '1234', 'aria-label': T('Code', 'Code'),
          oninput: () => { input.value = input.value.replace(/\D/g, '').slice(0, 6); c.code = input.value; ed.change(); } });
        box.append(field(T('The code (3 to 6 digits)', 'De code (3 tot 6 cijfers)'), input, T('Hide the code in notes: in this room or an earlier one. A wrong code costs 30 s.', 'Verstop de code in briefjes: in deze kamer of een eerdere. Een foute code kost 30 s.')));
      } else if (c.t === 'word') {
        const q = h('textarea', { class: 'input mk-er-text', rows: 3, maxlength: 200, placeholder: T('What has keys but can’t open a single door?', 'Wat heeft toetsen maar opent geen enkele deur?'), 'aria-label': T('Riddle', 'Raadsel'), oninput: () => { c.q = q.value; ed.change(); } }, c.q);
        const a = h('input', { class: 'input', value: c.a, maxlength: 40, placeholder: T('piano / a piano', 'piano / een piano'), 'aria-label': T('Answer', 'Antwoord'), oninput: () => { c.a = a.value; ed.change(); } });
        box.append(field(T('Riddle', 'Raadsel'), q), field(T('Answer', 'Antwoord'), a, T('More answers are fine: separate them with /. Capitals and accents don’t matter.', 'Meer antwoorden mag: scheid ze met /. Hoofdletters en accenten tellen niet.')));
      } else if (c.t === 'seq') {
        const chips = h('div', { class: 'mk-er-seq', 'aria-live': 'polite' });
        const drawSeq = () => chips.replaceChildren(...(c.seq.length ? c.seq.map((g, k) => h('span', { class: 'mk-er-step' }, h('small', null, k + 1), glyphEl(g))) : [h('small', { class: 'mk-er-empty' }, T('Tap symbols below to add them.', 'Tik hieronder op symbolen om ze toe te voegen.'))]));
        drawSeq();
        box.append(
          h('div', { class: 'mk-er-field' }, h('span', null, T('The order on the console (3 to 10)', 'De volgorde op de console (3 tot 10)')), chips),
          h('div', { class: 'mk-er-glyphs' }, GL.map((g, k) => h('button', { type: 'button', class: 'er-gb', 'aria-label': g[1], onclick: () => { if (c.seq.length >= 10) return App.toast(T('At most 10 symbols', 'Hoogstens 10 symbolen')); c.seq.push(k); App.sfx.tap(); ed.change(); drawSeq(); } }, glyphEl(k), h('small', null, g[1])))),
          h('div', { class: 'g-row' },
            ed.btn(T('Undo', 'Terug'), () => { c.seq.pop(); ed.change(); drawSeq(); }, 'ghost', 'undo'),
            ed.btn(T('Clear', 'Wissen'), () => { c.seq.length = 0; ed.change(); drawSeq(); }, 'ghost', 'erase')),
          roomSelect(c, i, T('The screen with the order hangs in', 'Het scherm met de volgorde hangt in')));
      } else if (c.t === 'fuse') {
        const grid = h('div', { class: 'mk-er-fuse' });
        const drawFuse = () => grid.replaceChildren(...Array.from({ length: c.rows }, (_, r) => h('div', { class: 'er-swrow' }, h('small', null, T('Row ', 'Rij ') + (r + 1)),
          Array.from({ length: c.cols }, (_, k) => {
            const x = r * c.cols + k;
            return h('button', { type: 'button', class: 'er-sw' + (c.on[x] ? ' on' : ''), 'aria-pressed': String(!!c.on[x]), 'aria-label': T(`Row ${r + 1} switch ${k + 1}`, `Rij ${r + 1} schakelaar ${k + 1}`), onclick: () => { c.on[x] ^= 1; App.sfx.tap(); ed.change(); drawFuse(); } }, h('i'));
          }))));
        const resize = (rows, cols) => { c.on = Array.from({ length: rows * cols }, (_, x) => (x % 2 === 0 ? 1 : 0)); c.rows = rows; c.cols = cols; ed.change(); drawFuse(); };
        drawFuse();
        box.append(
          h('div', { class: 'mk-er-two' },
            h('div', { class: 'mk-er-field' }, h('span', null, T('Rows', 'Rijen')), ed.seg([[1, '1'], [2, '2'], [3, '3']], c.rows, (v) => resize(v, c.cols))),
            h('div', { class: 'mk-er-field' }, h('span', null, T('Switches per row', 'Schakelaars per rij')), ed.seg([[2, '2'], [3, '3'], [4, '4']], c.cols, (v) => resize(c.rows, v)))),
          h('div', { class: 'mk-er-field' }, h('span', null, T('Set the switches the way they must end up (green is ON)', 'Zet de schakelaars zoals ze moeten eindigen (groen is AAN)')), grid),
          roomSelect(c, i, T('The wiring diagram hangs in', 'Het schakelschema hangt in')));
      }
      return box;
    }
    function notesBody(i) {
      const r = d.rooms[i];
      r.notes = r.notes || [];
      const list = h('div', { class: 'mk-er-notes' }, r.notes.map((x, k) => {
        const title = h('input', { class: 'input', value: x.title || '', maxlength: 30, placeholder: NOTE_NAMES[(i + k) % NOTE_NAMES.length], 'aria-label': T('Title', 'Titel'), oninput: () => { x.title = title.value; ed.change(); } });
        const text = h('textarea', { class: 'input mk-er-text', rows: 2, maxlength: 200, placeholder: T('The first digit is the number of legs of a spider.', 'Het eerste cijfer is het aantal poten van een spin.'), 'aria-label': T('Text', 'Tekst'), oninput: () => { x.text = text.value; ed.change(); } }, x.text);
        return h('div', { class: 'mk-er-note' }, h('div', { class: 'mk-er-nh' }, icon('note'), title,
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': T('Remove note', 'Briefje weg'), onclick: () => { r.notes.splice(k, 1); ed.change(); renderMap(); renderPanel(); } }, App.icon('x'))), text);
      }));
      return h('div', { class: 'mk-er-sec' },
        h('h3', null, T('Notes in this room', 'Briefjes in deze kamer')),
        h('p', { class: 'pg-note' }, T('Clues, hints or a red herring. Players read them by searching the room.', 'Aanwijzingen, hints of een dwaalspoor. Spelers lezen ze door de kamer te doorzoeken.')),
        list,
        r.notes.length < 4 ? ed.btn(T('Add note', 'Briefje erbij'), () => { r.notes.push({ title: '', text: '' }); ed.change(); renderMap(); renderPanel(); const t = panel.querySelectorAll('.mk-er-note textarea'); if (t.length) t[t.length - 1].focus(); }, '', 'plus') : null);
    }
    function renderPanel() {
      const i = cur, r = d.rooms[i];
      const kind = h('select', { class: 'input', 'aria-label': T('Kind of room', 'Soort kamer'), onchange: (e) => { r.k = e.target.value; ed.change(); renderMap(); renderPanel(); } },
        ROOM_KEYS.filter((k) => k === r.k || !d.rooms.some((x) => x.k === k)).map((k) => h('option', { value: k, selected: k === r.k }, ROOM[k][0])));
      const types = h('div', { class: 'mk-er-types', role: 'group', 'aria-label': T('Kind of lock', 'Soort slot') }, CUSTOM_T.map((t) => h('button', { type: 'button', class: 'btn sm', 'aria-pressed': String(t === r.lock.t),
        onclick: () => { if (t === r.lock.t) return; r.lock = newLock(t, i); App.sfx.tap(); ed.change(); renderMap(); renderPanel(); } }, icon(TYPE_ICON[t]), TYPE_LABEL[t])));
      panel.replaceChildren(
        h('div', { class: 'mk-er-sec' },
          h('h3', null, T(`Room ${i + 1}`, `Kamer ${i + 1}`)),
          field(T('Kind of room', 'Soort kamer'), kind)),
        h('div', { class: 'mk-er-sec' },
          h('h3', null, i === n - 1 ? T('The lock on the exit door', 'Het slot op de uitgang') : T(`The lock on the door to room ${i + 2}`, `Het slot op de deur naar kamer ${i + 2}`)),
          types, lockBody(i)),
        notesBody(i));
    }
    const mins = [5, 8, 10, 12, 15, 20, 25, 30];
    if (!mins.includes(d.min)) mins.push(d.min), mins.sort((a, b) => a - b);
    const story = h('textarea', { class: 'input mk-er-text', rows: 2, maxlength: 300, placeholder: T('The door slams shut behind you…', 'De deur slaat achter je dicht…'), 'aria-label': T('Story', 'Verhaal'), oninput: () => { d.story = story.value; ed.change(); } }, d.story || '');
    const house = h('div', { class: 'mk-er-sec' },
      h('div', { class: 'g-row' }, ed.choice(mins.map((m) => [m, T(m + ' minutes', m + ' minuten')]), d.min, (v) => { d.min = +v; ed.change(); }, T('Time', 'Tijd'))),
      field(T('Story (optional)', 'Verhaal (optioneel)'), story),
      h('p', { class: 'pg-note' }, T('Players walk from room 1 to the exit. Every room has a lock that opens the next door. Custom rooms are played alone, on one device. Play it out with Test to share it.', 'Spelers lopen van kamer 1 naar de uitgang. Elke kamer heeft een slot dat de volgende deur opent. Eigen kamers speel je alleen, op één toestel. Speel hem uit met Testen om hem te delen.')));
    root.append(h('div', { class: 'mk-er' }, h('div', { class: 'mk-er-side' }, house, map), panel));
    renderMap(); renderPanel();
  }

  const CREATE = {
    check: 'beaten',
    sizes: [[2, T('2 rooms', '2 kamers')], [3, T('3 rooms', '3 kamers')], [4, T('4 rooms', '4 kamers')], [6, T('6 rooms', '6 kamers')]],
    blank: (n) => blankRoom(n),
    editor: roomEditor,
    validate: validateRoom,
    texts: (d) => [d.story || ''].concat(...(Array.isArray(d.rooms) ? d.rooms : []).map((r) => [].concat(
      r && r.lock && r.lock.t === 'word' ? [r.lock.q, r.lock.a] : [],
      ...((r && Array.isArray(r.notes) ? r.notes : []).map((x) => [x && x.title, x && x.text]))))).filter((x) => typeof x === 'string' && x.trim()),
    summary: (d) => { const n = Array.isArray(d.rooms) ? d.rooms.length : 0; return T(`${n} rooms · ${n} locks · ${d.min} min`, `${n} kamers · ${n} sloten · ${d.min} min`); },
    thumb: thumbRoom,
    css: `
    .mk-er { display: flex; flex-direction: column; gap: 12px; width: 100%; max-width: 560px; margin: 0 auto; }
    .mk-er-side, .mk-er-panel { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
    .mk-er-types { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
    @media (max-width: 420px) { .mk-er-types { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    .mk-er-types .btn { justify-content: center; margin: 0; padding-left: 8px; padding-right: 8px; }
    .mk-er-types .btn[aria-pressed="true"] { background: var(--ink); color: var(--surface); border-color: var(--ink); }
    .mk-er-two { display: flex; flex-wrap: wrap; gap: 10px 16px; }
    .mk-er-sec { border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
    .mk-er-sec h3 { margin: 0; font-size: 15px; }
    .mk-er-map { display: grid; gap: 6px; padding: 6px; border-radius: var(--r); background: var(--p-navy); }
    .mk-er-room { position: relative; display: flex; flex-direction: column; align-items: flex-start; gap: 3px; min-height: 92px; padding: 10px 10px 8px; border-radius: 8px; border: 3px solid var(--ill-ink); color: var(--ill-ink); font: inherit; text-align: left; cursor: pointer; min-width: 0; }
    .mk-er-room.fl-wood { background: color-mix(in srgb, var(--p-wood) 55%, var(--p-paper)); }
    .mk-er-room.fl-tile { background: var(--p-paper); }
    .mk-er-room.fl-stone { background: color-mix(in srgb, var(--ill-ink) 10%, var(--p-cream)); }
    .mk-er-room.on { outline: 3px solid var(--p-yellow); outline-offset: -1px; }
    .mk-er-room b { font-size: 14px; line-height: 1.2; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
    .mk-er-room small { display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; opacity: .8; }
    .mk-er-room small .er-ic { width: 13px; height: 13px; }
    .mk-er-no { position: absolute; right: 6px; top: 6px; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; background: var(--ill-ink); color: var(--p-paper); font-size: 12px; font-weight: 800; }
    .mk-er-field { display: flex; flex-direction: column; gap: 4px; }
    .mk-er-field > span { font-size: 13px; font-weight: 650; }
    .mk-er-field > small { color: var(--muted); font-size: 12px; line-height: 1.4; }
    .mk-er-field .input { margin: 0; }
    .mk-er-text { height: auto; padding: 10px 12px; resize: vertical; line-height: 1.4; }
    .mk-er-code { font-family: var(--mono); font-size: 20px; letter-spacing: 3px; max-width: 200px; }
    .mk-er-lock { display: flex; flex-direction: column; gap: 10px; }
    .mk-er-seq { display: flex; flex-wrap: wrap; gap: 6px; min-height: 52px; padding: 8px; border-radius: var(--r-sm); background: var(--p-navy); color: var(--p-cream); align-items: center; }
    .mk-er-step { display: flex; flex-direction: column; align-items: center; gap: 2px; min-width: 32px; }
    .mk-er-step small { font-size: 10px; opacity: .75; }
    .mk-er-empty { opacity: .75; }
    .mk-er-glyphs { display: grid; grid-template-columns: repeat(auto-fill, minmax(64px, 1fr)); gap: 6px; }
    .mk-er-fuse { display: flex; flex-direction: column; gap: 6px; }
    .mk-er-notes { display: flex; flex-direction: column; gap: 8px; }
    .mk-er-note { display: flex; flex-direction: column; gap: 6px; padding: 8px; border-radius: var(--r-sm); background: var(--surface-2); }
    .mk-er-nh { display: flex; align-items: center; gap: 6px; }
    .mk-er-nh .input { flex: 1; min-width: 0; margin: 0; height: 38px; }
    .mk-er-nh .icon-btn { flex: none; }
    `,
  };

  /* ---------- the game ---------- */
  App.register({
    id: 'escape-room',
    by: 'IAMichan', added: '2026-12-07',
    changes: [{ by: 'IAMichan', date: '2026-12-08', what: T('Make your own puzzles in the editor and share them in the gallery.', 'Maak je eigen puzzels in de editor en deel ze in de galerij.') }],
    name: T('Escape room', 'Escaperoom'),
    cat: 'logic',
    surprise: false, // needs 2 to 6 devices: not for 'Surprise me'
    desc: T('2 to 6 players, each on their own phone. Split up, share clues, escape in time. Is one of you a saboteur?', '2 tot 6 spelers, ieder op een eigen telefoon. Verspreid je, deel aanwijzingen en ontsnap op tijd. Is een van jullie een saboteur?'),
    tags: 'escape room escaperoom party multiplayer saboteur team coop nearby online verraders samen',
    badge: T('New', 'Nieuw'),
    icon: '<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17"/><path d="M3 21h18"/><circle cx="14.5" cy="12" r="1"/>',
    art: '<rect x="1" y="1" width="46" height="46" rx="11" fill="#7B5CC8" stroke="#231F2A" stroke-width="2"/>' +
      '<path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)" stroke="none"/>' +
      '<ellipse cx="24" cy="41" rx="14" ry="2.6" fill="rgba(35,31,42,.24)" stroke="none"/>' +
      '<path d="M13 40V11a3 3 0 0 1 3-3h16a3 3 0 0 1 3 3v29z" fill="#A8743F" stroke="#231F2A" stroke-width="2" stroke-linejoin="round"/>' +
      '<rect x="16.5" y="12" width="15" height="10" rx="1.5" fill="#D9A86C" stroke="#231F2A" stroke-width="1.5"/>' +
      '<path d="M20 30v-3.5a4.5 4.5 0 0 1 9 0V30" fill="none" stroke="#231F2A" stroke-width="2.2" stroke-linecap="round"/>' +
      '<rect x="17.5" y="29" width="14" height="10" rx="2" fill="#F2C641" stroke="#231F2A" stroke-width="2"/>' +
      '<circle cx="24.5" cy="33.2" r="1.5" fill="#231F2A" stroke="none"/><path d="M24.5 34.5v2" stroke="#231F2A" stroke-width="1.6" stroke-linecap="round"/>' +
      '<circle cx="37" cy="13" r="5" fill="#D6453D" stroke="#231F2A" stroke-width="2"/><path d="M37 10.5v3M37 15.6v.1" stroke="#FBF6EA" stroke-width="1.8" stroke-linecap="round"/>',
    help: T(
      '<p>An escape room for <b>2 to 6 players, each on their own device</b>. One player hosts, the others join: <b>Nearby</b> (scan QR codes, no internet needed) or <b>Online</b> (a room code).</p>' +
      '<p>You are locked in a house. The <b>map</b> shows in realtime where everyone is and who is walking where. Tap a room next to yours to walk there. You only see what is in <b>your</b> room, so split up and talk to each other.</p>' +
      '<p>Each lock needs clues from other rooms: notes with hints for a <b>safe</b>, a wiring diagram for the <b>fuse box</b>, a symbol sequence for a <b>code console</b>, or levers in different rooms that have to be held at the same time. Every opened lock gives a piece of the code for the <b>exit door</b>.</p>' +
      '<p>Everyone gets <b>gear</b>: the UV lamp reads invisible ink, the decoder translates diagrams, only the toolkit opens fuse boxes. Wrong codes cost time.</p>' +
      '<p>With the <b>saboteur</b> on, one player secretly works against you: lying about clues, causing blackouts, jamming doors. Sabotage leaves traces. Call an <b>emergency meeting</b> to vote someone out: right means +60 s, wrong means −60 s.</p>',
      '<p>Een escaperoom voor <b>2 tot 6 spelers, ieder op een eigen toestel</b>. Eén speler start, de rest doet mee: <b>Dichtbij</b> (QR-codes scannen, geen internet nodig) of <b>Online</b> (een kamercode).</p>' +
      '<p>Jullie zitten opgesloten in een huis. De <b>plattegrond</b> laat live zien waar iedereen is en wie waarheen loopt. Tik op een kamer naast de jouwe om erheen te lopen. Je ziet alleen wat er in <b>jouw</b> kamer is, dus verspreid je en praat met elkaar.</p>' +
      '<p>Elk slot heeft aanwijzingen uit andere kamers nodig: briefjes met hints voor een <b>kluis</b>, een schakelschema voor de <b>stroomkast</b>, een symbolenreeks voor een <b>codeconsole</b>, of hendels in verschillende kamers die tegelijk ingedrukt moeten worden. Elk geopend slot geeft een stukje van de code voor de <b>uitgang</b>.</p>' +
      '<p>Iedereen krijgt <b>uitrusting</b>: de UV-lamp leest onzichtbare inkt, de decoder vertaalt schema\'s, alleen met de gereedschapskist open je een stroomkast. Foute codes kosten tijd.</p>' +
      '<p>Met de <b>saboteur</b> aan werkt één speler stiekem tegen jullie: liegen over aanwijzingen, stroomstoringen, deuren blokkeren. Sabotage laat sporen na. Roep een <b>noodvergadering</b> uit om iemand weg te stemmen: goed is +60 s, fout is −60 s.</p>'),
    achievements: [
      { id: 'escaped', name: T('Out!', 'Buiten!'), desc: T('Escape from a house', 'Ontsnap uit een huis'), icon: 'lock', test: (ev) => ev.win && ev.data && !ev.data.sab && !ev.data.custom },
      { id: 'mansion', name: T('Lord of the manor', 'Heer van het landhuis'), desc: T('Escape from the Mansion', 'Ontsnap uit het Landhuis'), icon: 'crown', test: (ev) => ev.win && ev.data && !ev.data.sab && ev.data.sc === 'mansion' },
      { id: 'unmasked', name: T('Unmasked', 'Ontmaskerd'), desc: T('Vote out the saboteur', 'Stem de saboteur weg'), icon: 'users', test: (ev) => ev.data && ev.data.caught && !ev.data.sab },
      { id: 'saboteur', name: T('Perfect crime', 'De perfecte misdaad'), desc: T('Win as the saboteur without getting caught', 'Win als saboteur zonder gepakt te worden'), icon: 'bolt', test: (ev) => ev.win && ev.data && ev.data.sab && !ev.data.caught },
    ],
    css: CSS(),
    create: CREATE,
    mount,
  });

  function mount(root, ctx) {
    const me = App.profile.active();
    const meMeta = { n: me.name, a: me.avatar, g: 'escape-room', er: 1 };
    const wrap = h('div', { class: 'er' });
    root.appendChild(wrap);
    /* connection: host { kind, peers: [{ id, n, a, send, close }], all(m) } or guest { send, close, hostName } */
    let net = null;
    let game = null; // { W, seat, sab, players, host?, D, traces }
    let lobbyInfo = null; // guest: last roster from the host
    let addFlow = null; // host Nearby: pending code
    const sc = () => ctx.setting('sc', 'cellar'), sabOpt = () => ctx.setting('sab', 'maybe');

    const closeAll = () => {
      if (game && game.host) game.host.stop();
      if (addFlow) { try { addFlow.cancel(); } catch (e) {} addFlow = null; }
      if (!net) return;
      try {
        if (net.kind === 'host') { net.all({ t: 'bye' }); net.peers.forEach((p) => p.close && p.close()); net.room && net.room.close(); }
        else { net.send({ t: 'bye' }); net.close(); }
      } catch (e) {}
      net = null;
    };
    ctx.cleanup(closeAll);
    window.addEventListener('pagehide', closeAll);
    ctx.cleanup(() => window.removeEventListener('pagehide', closeAll));

    /** A player's round token: their colour and initial (the same as on the floor plan). */
    const ava = (i, n) => h('span', { class: 'er-ava', style: { '--sc': 'var(--p-' + SEAT[i % SEAT.length] + ')' } }, String(n || '?').trim().slice(0, 1).toUpperCase());

    /* ---------- start screen ---------- */
    function start() {
      game = null;
      const online = App.online && App.online.enabled();
      const pend = App.escapeJoin; App.escapeJoin = null; // handed over from the Nearby or Online screen
      if (pend) return pend.online ? guestOnline(pend.online) : guestNearby(pend.nearby);
      put(wrap,
        h('div', { class: 'er-hero' },
          h('div', { class: 'er-hero-art', html: '<svg viewBox="0 0 48 48" aria-hidden="true">' + App.byId['escape-room'].art + '</svg>' }),
          h('div', null, h('b', null, T('Escape together', 'Samen ontsnappen')), h('p', null, T('Everyone plays on their own device. Split up through the house, share what you find and get out before time runs out. But can you trust everyone?', 'Iedereen speelt op een eigen toestel. Verspreid je door het huis, deel wat je vindt en kom eruit voor de tijd op is. Maar kun je iedereen vertrouwen?')))),
        h('div', { class: 'er-sec' }, h('h3', null, T('Host a game', 'Start een spel')),
          h('div', { class: 'er-two' },
            h('button', { class: 'btn primary lg', onclick: () => hostLobby('nearby') }, App.icon('wifi'), T('Nearby', 'Dichtbij')),
            h('button', { class: 'btn lg', disabled: !online, title: online ? null : T('Not connected', 'Niet verbonden'), onclick: () => hostLobby('online') }, App.icon('globe'), 'Online')),
          h('p', { class: 'er-note' }, T('Nearby works without internet: every player scans a QR code. Online: everyone enters a room code.', 'Dichtbij werkt zonder internet: elke speler scant een QR-code. Online: iedereen vult een kamercode in.'))),
        h('div', { class: 'er-sec' }, h('h3', null, T('Join a game', 'Doe mee')),
          h('div', { class: 'er-joinrow' },
            h('button', { class: 'btn', onclick: joinNearby }, App.icon('scan'), T('Scan code', 'Scan code')),
            online ? joinOnlineRow() : null)),
      );
    }
    function joinOnlineRow() {
      const input = h('input', { class: 'input', placeholder: T('Room code', 'Kamercode'), inputmode: 'numeric', maxlength: 6, 'aria-label': T('Room code', 'Kamercode') });
      const go = async () => {
        const code = input.value.replace(/\D/g, '');
        if (code.length < 4) return App.toast(T('Enter the room code', 'Vul de kamercode in'));
        try { guestOnline(await App.online.party.join(code)); } catch (e) { App.toast(partyError(e)); }
      };
      input.addEventListener('keydown', (e) => e.key === 'Enter' && go());
      return h('div', { class: 'er-join' }, input, h('button', { class: 'btn primary', onclick: go }, T('Join', 'Doe mee')));
    }
    const partyError = (e) => (e && e.status === 404) || /function|schema/i.test((e && e.message) || '')
      ? T('Online escape rooms are not available on this server yet. Use Nearby.', 'Online escaperooms zijn nog niet beschikbaar op deze server. Gebruik Dichtbij.')
      : /not found|no room/i.test((e && e.message) || '') ? T("This room doesn't exist or has already started", 'Deze kamer bestaat niet of is al begonnen') : T('Could not connect', 'Verbinden mislukt');

    /* ---------- host: lobby ---------- */
    async function hostLobby(kind) {
      closeAll();
      net = { kind: 'host', via: kind, peers: [], all: (m) => net.peers.forEach((p) => p.send(m)) };
      if (kind === 'online') {
        try {
          const r = await App.online.party.create(App.byId['escape-room']);
          net.room = r.transport; net.code = r.info.code;
          net.all = (m) => r.transport.send(m, null);
          r.transport.onMessage((m, from) => {
            let p = net && net.peers.find((x) => x.id === from);
            if (m.t === 'hi' && !p) {
              if (game || net.peers.length >= MAX - 1) return r.transport.send({ t: 'full' }, from);
              p = { id: from, n: String(m.n || '?').slice(0, 20), a: String(m.a || '').slice(0, 8), send: (x) => r.transport.send(x, from) };
              net.peers.push(p); App.sfx.good(); sendLobby(); return lobby();
            }
            if (p) fromPeer(p, m);
          });
          r.transport.onClose(() => App.toast(T('Lost connection to the server', 'Verbinding met de server is weg')));
        } catch (e) { App.toast(partyError(e)); return start(); }
      }
      lobby();
    }
    function fromPeer(p, m) {
      if (m.t === 'bye') return peerGone(p);
      if (m.t === 'a' && game && game.host && p.seat != null) game.host.act(p.seat, m);
    }
    function peerGone(p) {
      if (!net || net.kind !== 'host' || !net.peers.includes(p)) return;
      if (game && game.host && p.seat != null && !(game.D && game.D.ph === 'end')) { game.host.leave(p.seat); return; }
      net.peers = net.peers.filter((x) => x !== p);
      App.toast(p.n + T(' left', ' is weg'));
      sendLobby(); lobby();
    }
    function sendLobby() {
      if (!net || net.kind !== 'host') return;
      net.all({ t: 'lob', pl: [{ n: me.name, a: me.avatar }].concat(net.peers.map((p) => ({ n: p.n, a: p.a }))), sc: sc(), so: sabOpt() });
    }
    function lobby() {
      if (!net || net.kind !== 'host' || game) return;
      const count = net.peers.length + 1;
      const list = h('div', { class: 'er-crew' },
        h('div', { class: 'er-pl' }, ava(0, me.name), h('b', null, me.name), h('small', null, T('host', 'host'))),
        net.peers.map((p, i) => h('div', { class: 'er-pl' }, ava(i + 1, p.n), h('b', null, p.n),
          h('button', { class: 'btn sm ghost', 'aria-label': T('Remove ', 'Verwijder ') + p.n, onclick: () => { try { p.send({ t: 'bye' }); p.close && p.close(); } catch (e) {} peerGone(p); } }, App.icon('x')))));
      const scen = ctx.choice(SCEN.map((s) => [s.id, s.name + ' · ' + s.level]), sc(), (v) => { ctx.setSetting('sc', v); sendLobby(); lobby(); }, T('House', 'Huis'));
      const sab = ctx.choice([['off', T('No saboteur', 'Geen saboteur')], ['maybe', T('Maybe a saboteur', 'Misschien een saboteur')], ['on', T('Always a saboteur', 'Altijd een saboteur')]], sabOpt(), (v) => { ctx.setSetting('sab', v); sendLobby(); lobby(); }, T('Saboteur', 'Saboteur'));
      const S0 = SCEN.find((s) => s.id === sc()) || SCEN[0];
      const add = net.via === 'nearby'
        ? h('div', { class: 'er-add' }, addFlow && addFlow.box ? addFlow.box : h('button', { class: 'btn block', disabled: count >= MAX, onclick: addNearby }, App.icon('plus'), T('Add a player', 'Speler toevoegen')))
        : h('div', { class: 'room-code' }, h('small', null, T('Room code', 'Kamercode')), h('b', null, net.code),
          h('button', { class: 'btn sm', onclick: () => App.share({ text: T(`Join my escape room in Playdeck! Code: ${net.code}`, 'Doe mee met mijn escaperoom in Playdeck! Code: ' + net.code), url: location.origin + location.pathname + '#/join/' + net.code }) }, App.icon('share'), T('Share invite', 'Deel uitnodiging')));
      put(wrap,
        h('div', { class: 'er-sec' }, h('h3', null, T(`Crew (${count} of ${MAX})`, `Team (${count} van ${MAX})`)), list, add),
        h('div', { class: 'er-sec' }, h('h3', null, T('House', 'Huis')), h('div', { class: 'g-row' }, scen, sab),
          h('p', { class: 'er-note' }, S0.story + ' ' + T(`${S0.min} minutes, ${S0.locks.length} locks.`, `${S0.min} minuten, ${S0.locks.length} sloten.`) + (sabOpt() !== 'off' && count < 3 ? ' ' + T('A saboteur needs at least 3 players.', 'Een saboteur kan pas vanaf 3 spelers.') : ''))),
        h('button', { class: 'btn primary block lg', disabled: count < 2, onclick: begin }, App.icon('play'), count < 2 ? T('Waiting for players…', 'Wachten op spelers…') : T('Start the escape', 'Start de ontsnapping')),
        h('button', { class: 'btn block', onclick: () => { closeAll(); start(); } }, T('Cancel', 'Annuleren')));
    }
    async function addNearby() {
      if (!App.net.supported()) return App.toast(T("This browser doesn't support direct connections between devices.", 'Deze browser ondersteunt geen rechtstreekse verbindingen tussen toestellen.'));
      let hst;
      try { hst = await App.net.webrtc.host(meMeta); } catch (e) { return App.toast(e.message); }
      const status = h('p', { class: 'er-note' }, T('Let the new player scan this code, then scan the code on their screen.', 'Laat de nieuwe speler deze code scannen en scan daarna de code op hun scherm.'));
      const scan = async () => {
        const code = await App.qr.scan({ title: T('Scan the reply', 'Scan het antwoord') });
        if (!code) return;
        status.textContent = T('Connecting…', 'Verbinden…');
        try {
          const t = await hst.accept(code);
          addFlow = null;
          const p = { n: String((t.peer && t.peer.n) || '?').slice(0, 20), a: String((t.peer && t.peer.a) || '').slice(0, 8), send: (m) => t.send(m), close: () => t.close() };
          net.peers.push(p);
          t.onMessage((m) => fromPeer(p, m));
          t.onClose(() => peerGone(p));
          App.sfx.good(); sendLobby(); lobby();
        } catch (e) { status.textContent = e.message; }
      };
      addFlow = { cancel: hst.cancel, box: h('div', { class: 'er-qr' },
        h('div', { class: 'qr-box', html: App.qr.svg(hst.code, 4) || '' }), status,
        h('div', { class: 'er-two' },
          h('button', { class: 'btn', onclick: () => App.share({ text: hst.code }) }, App.icon('copy'), T('Copy code', 'Kopieer code')),
          h('button', { class: 'btn primary', id: 'er-scan', onclick: scan }, App.icon('scan'), T('Scan reply', 'Scan antwoord'))),
        h('button', { class: 'btn sm ghost', onclick: () => { hst.cancel(); addFlow = null; lobby(); } }, T('Cancel', 'Annuleren'))) };
      lobby();
    }

    /* ---------- guest ---------- */
    async function joinNearby() {
      const code = await App.qr.scan({ title: T("Scan the host's code", 'Scan de code van de host') });
      if (!code) return;
      let j;
      try { j = await App.net.webrtc.join(code, meMeta); } catch (e) { return App.toast(e.message); }
      if (!j.meta || !j.meta.er) { j.cancel(); return App.toast(T('This code is for another game', 'Deze code is voor een ander spel')); }
      guestNearby(j);
    }
    async function guestNearby(j) {
      closeAll();
      net = { kind: 'guest', send: () => {}, close: j.cancel, hostName: j.meta.n };
      put(wrap, h('div', { class: 'er-sec' }, h('h3', null, T(`Let ${j.meta.n} scan this code`, `Laat ${j.meta.n} deze code scannen`)),
        h('div', { class: 'qr-box big', html: App.qr.svg(j.code, 4) || '' }),
        h('p', { class: 'er-note' }, T('Waiting for ', 'Wachten op ') + j.meta.n + '…')),
        h('button', { class: 'btn block', onclick: () => { closeAll(); start(); } }, T('Cancel', 'Annuleren')));
      let t;
      try { t = await j.ready; } catch (e) { App.toast(e.message); return start(); }
      if (!net) return t.close();
      net = { kind: 'guest', send: (m) => t.send(m), close: () => t.close(), hostName: j.meta.n, hostAvatar: j.meta.a };
      t.onMessage(fromHost);
      t.onClose(() => hostGone());
      App.sfx.good();
      waiting();
    }
    function guestOnline(r) {
      closeAll();
      const hostId = r.info.hostId;
      net = { kind: 'guest', send: (m) => r.transport.send(m, hostId), close: () => r.transport.close(), hostName: r.info.hostName, hostAvatar: r.info.hostAvatar };
      r.transport.onMessage((m, from) => { if (from === hostId) fromHost(m); });
      r.transport.onClose(() => hostGone());
      net.send({ t: 'hi', n: me.name, a: me.avatar });
      waiting();
    }
    function waiting() {
      if (game || !net) return;
      const L = lobbyInfo, S0 = L && SCEN.find((s) => s.id === L.sc);
      put(wrap, h('div', { class: 'er-sec' },
        h('h3', null, T('Connected', 'Verbonden')),
        h('p', { class: 'er-note' }, T(`Waiting for ${net.hostName} to start the game…`, `Wachten tot ${net.hostName} het spel start…`)),
        L ? h('div', { class: 'er-crew' }, L.pl.map((p, i) => h('div', { class: 'er-pl' }, ava(i, p.n), h('b', null, p.n), i === 0 ? h('small', null, 'host') : null))) : null,
        S0 ? h('p', { class: 'er-note' }, h('b', null, S0.name + ' · ' + S0.level), ' · ' + S0.story + ' ' + (L.so === 'off' ? T('No saboteur.', 'Geen saboteur.') : L.so === 'on' ? T('There is a saboteur among you.', 'Er zit een saboteur tussen jullie.') : T('There might be a saboteur among you…', 'Er zit misschien een saboteur tussen jullie…'))) : null),
        h('button', { class: 'btn block', onclick: () => { closeAll(); start(); } }, T('Leave', 'Verlaten')));
    }
    function fromHost(m) {
      if (!m || !net) return;
      if (m.t === 'lob') { lobbyInfo = m; if (!game || (game.D && game.D.ph === 'end')) { stopView(); game = null; waiting(); } }
      else if (m.t === 'go') begun(m);
      else if (m.t === 'st' && game) onState(m.s);
      else if (m.t === 'pv' && game) onPrivate(m);
      else if (m.t === 'full') { App.toast(T('This game is full or has already started', 'Dit spel is vol of al begonnen')); closeAll(); start(); }
      else if (m.t === 'bye') hostGone();
    }
    function hostGone() {
      if (!net || net.kind !== 'guest') return;
      net = null;
      if (game && game.D && game.D.ph === 'end') return;
      App.toast(T('The host left the game', 'De host heeft het spel verlaten'), 3000);
      if (game) { game = null; stopView(); }
      start();
    }

    /* ---------- Make: a room someone made themselves, played alone on this device ---------- */
    function solo() {
      if (validateRoom(ctx.custom).length) { put(wrap, h('div', { class: 'empty' }, h('p', null, T('This escape room is damaged.', 'Deze escaperoom is beschadigd.')))); return; }
      const cr = ctx.session.creation;
      const W = customWorld(ctx.custom, ctx.seed, cr && cr.title);
      const players = [{ n: me.name, a: me.avatar }];
      game = { W, seat: 0, sab: false, so: 'off', players, traces: [], D: null, solo: true };
      game.host = makeHost(W, players, -1, () => {}, (seat, m) => onPrivate(m), (m) => onState(m.s));
      view();
      game.host.flush();
    }

    /* ---------- starting a round ---------- */
    function begin() {
      if (!net || net.kind !== 'host' || net.peers.length < 1) return;
      if (addFlow) { try { addFlow.cancel(); } catch (e) {} addFlow = null; }
      const players = [{ n: me.name, a: me.avatar }].concat(net.peers.map((p) => ({ n: p.n, a: p.a })));
      net.peers.forEach((p, i) => (p.seat = i + 1));
      const n = players.length, so = n >= 3 ? sabOpt() : 'off';
      const sabSeat = so === 'on' || (so === 'maybe' && App.randomSeed() % 2) ? App.randomSeed() % n : -1;
      const seed = App.randomSeed(), scId = sc();
      net.peers.forEach((p) => p.send({ t: 'go', seed, sc: scId, so, seat: p.seat, sab: p.seat === sabSeat, pl: players }));
      const W = world(seed, scId, n);
      game = { W, seat: 0, sab: sabSeat === 0, so, players, traces: [], D: null };
      game.host = makeHost(W, players, sabSeat, (m) => net && net.all(m), (seat, m) => {
        if (seat === 0) return onPrivate(m);
        const p = net && net.peers.find((x) => x.seat === seat); if (p) p.send(m);
      }, (m) => onState(m.s));
      game.host.throttle = net.via === 'online' ? 300 : 60;
      view();
      game.host.flush();
    }
    function begun(m) {
      const W = world(m.seed, m.sc, m.pl.length);
      game = { W, seat: m.seat, sab: !!m.sab, so: m.so, players: m.pl, traces: [], D: null };
      view();
    }
    const send = (a) => {
      if (!game) return;
      if (game.host) game.host.act(game.seat, a);
      else if (net) net.send(Object.assign({ t: 'a' }, a));
    };

    /* ---------- the game view ---------- */
    let V = null; // DOM and local view state
    function stopView() { if (V) { clearInterval(V.timer); V.dark.remove(); V = null; } }
    ctx.cleanup(stopView);
    const seatColor = (i) => 'var(--p-' + SEAT[i % SEAT.length] + ')';
    const initial = (n) => String(n || '?').trim().slice(0, 1).toUpperCase() || '?';
    const name = (s) => (game && game.players[s] ? game.players[s].n : '?');
    /** Name with the player's colour from the floor plan. */
    const tag = (s) => h('span', { class: 'er-tag', style: { '--sc': seatColor(s) } }, h('i'), name(s));

    /* ---------- the floor plan (SVG) ---------- */
    const CW = 100, CH = 84, GAP = 15;
    /** Furniture per room, top-down, in room coordinates (CW x CH). Kept away from the label (top left),
        the centre (players) and the bottom row (things you can inspect). */
    const FURN = {
      stairs: '<rect class="f-stone" x="70" y="8" width="24" height="68" rx="1"/><path class="f-line" d="M70 18h24M70 28h24M70 38h24M70 48h24M70 58h24M70 68h24"/><path class="f-arrow" d="M82 70V14M78 18l4-4 4 4"/>',
      storage: '<g class="f-dark"><rect x="72" y="8" width="20" height="20"/><rect x="72" y="31" width="20" height="20"/><rect x="48" y="8" width="18" height="16"/></g><path class="f-line" d="M72 8l20 20M92 8L72 28M72 31l20 20M92 31L72 51M48 8l18 16M66 8L48 24"/>',
      boiler: '<path class="f-pipe" d="M63 26H40V4M78 41v14h18"/><circle class="f-red" cx="78" cy="26" r="15"/><circle class="f-metal" cx="78" cy="26" r="7"/>',
      wine: '<g class="f-wood"><ellipse cx="82" cy="15" rx="12" ry="8"/><ellipse cx="82" cy="35" rx="12" ry="8"/><ellipse cx="82" cy="55" rx="12" ry="8"/></g><path class="f-line" d="M74 15h16M74 35h16M74 55h16"/><rect class="f-dark" x="4" y="22" width="8" height="38"/>',
      lobby: '<path class="f-wood" d="M58 8h36v13H72v22H58z"/><circle class="f-metal" cx="80" cy="30" r="4"/><circle class="f-green" cx="90" cy="70" r="6"/>',
      office: '<rect class="f-wood" x="58" y="8" width="34" height="18" rx="2"/><circle class="f-metal" cx="75" cy="35" r="6"/><g class="f-metal"><rect x="4" y="22" width="10" height="14"/><rect x="4" y="38" width="10" height="14"/></g>',
      archive: '<g class="f-dark"><rect x="40" y="8" width="54" height="8"/><rect x="40" y="24" width="54" height="8"/><rect x="40" y="40" width="54" height="8"/></g><path class="f-books" d="M45 8v8M51 8v8M58 8v8M66 8v8M73 8v8M81 8v8M88 8v8M46 24v8M55 24v8M61 24v8M70 24v8M79 24v8M86 24v8M44 40v8M52 40v8M60 40v8M67 40v8M77 40v8M84 40v8"/>',
      lab: '<rect class="f-paper" x="54" y="6" width="40" height="15" rx="2"/><g class="f-teal"><circle cx="62" cy="13.5" r="3.5"/><circle cx="72" cy="13.5" r="3.5"/></g><circle class="f-purple" cx="84" cy="13.5" r="3.5"/><rect class="f-paper" x="80" y="25" width="14" height="32" rx="2"/>',
      server: '<g class="f-metal"><rect x="50" y="6" width="12" height="46"/><rect x="66" y="6" width="12" height="46"/><rect x="82" y="6" width="12" height="46"/></g><path class="f-led" d="M54 13h4M54 21h4M54 29h4M70 13h4M70 21h4M70 37h4M86 13h4M86 29h4M86 37h4"/>',
      vault: '<rect class="f-metal" x="62" y="8" width="32" height="32" rx="2"/><circle class="f-paper" cx="78" cy="24" r="8"/><path class="f-line" d="M78 18v12M72 24h12"/><g class="f-yellow"><rect x="6" y="24" width="11" height="6"/><rect x="6" y="32" width="11" height="6"/><rect x="19" y="32" width="11" height="6"/></g>',
      hall: '<rect class="f-red" x="28" y="22" width="44" height="30" rx="2"/><rect class="f-rug" x="32" y="26" width="36" height="22" rx="1"/><circle class="f-dark" cx="88" cy="12" r="5"/>',
      library: '<g class="f-dark"><rect x="40" y="4" width="56" height="8"/><rect x="88" y="14" width="8" height="48"/></g><path class="f-books" d="M44 4v8M48 4v8M53 4v8M58 4v8M63 4v8M69 4v8M74 4v8M80 4v8M88 20h8M88 27h8M88 35h8M88 44h8M88 52h8"/><rect class="f-red" x="64" y="24" width="16" height="16" rx="4"/>',
      study: '<rect class="f-wood" x="58" y="8" width="34" height="16" rx="2"/><circle class="f-metal" cx="75" cy="32" r="5"/><circle class="f-blue" cx="15" cy="36" r="7"/><path class="f-line" d="M8 36h14M15 29v14"/>',
      attic: '<path class="f-beam" d="M0 0l100 84M100 0L0 84"/><g class="f-dark"><rect x="76" y="8" width="16" height="14"/><rect x="6" y="46" width="14" height="12"/></g><path class="f-line" d="M76 8l16 14M92 8L76 22"/>',
      kitchen: '<path class="f-paper" d="M40 4h56v54H84V16H40z"/><g class="f-metal"><circle cx="54" cy="10" r="3.5"/><circle cx="64" cy="10" r="3.5"/></g><rect class="f-blue" x="86" y="30" width="8" height="12" rx="1"/>',
      dining: '<g class="f-dark"><rect x="32" y="16" width="8" height="7"/><rect x="48" y="16" width="8" height="7"/><rect x="64" y="16" width="8" height="7"/><rect x="32" y="49" width="8" height="7"/><rect x="48" y="49" width="8" height="7"/><rect x="64" y="49" width="8" height="7"/></g><rect class="f-wood" x="26" y="25" width="52" height="22" rx="3"/>',
      conserv: '<g class="f-green"><circle cx="84" cy="14" r="9"/><circle cx="88" cy="40" r="7"/><circle cx="12" cy="42" r="7"/><circle cx="64" cy="10" r="6"/></g><g class="f-green-d"><circle cx="84" cy="14" r="4"/><circle cx="88" cy="40" r="3"/><circle cx="12" cy="42" r="3"/><circle cx="64" cy="10" r="2.5"/></g>',
      basement: '<g class="f-wood"><circle cx="84" cy="16" r="9"/><circle cx="84" cy="38" r="9"/></g><path class="f-line" d="M75 16h18M75 38h18"/><g class="f-yellow"><circle cx="10" cy="30" r="2.5"/><circle cx="10" cy="44" r="2.5"/></g>',
    };
    const nest = (name, x, y, s, cls) => `<svg class="${cls || 'er-nic'}" x="${x}" y="${y}" width="${s}" height="${s}" viewBox="0 0 24 24">${IC[name] || App.ICONS[name] || ''}</svg>`;
    function floorPlan(W) {
      const C = W.sc.cols, R = W.sc.rows, w = C * CW, ht = R * CH, P = 5;
      const at = (x, y) => W.rooms.find((r) => r.x === x && r.y === y);
      const exitR = W.rooms[W.locks[W.locks.length - 1].room];
      const exitRight = exitR.x === C - 1;
      const doors = [];
      let s = `<svg class="er-plan" viewBox="${-P} ${-P} ${w + 2 * P} ${ht + 2 * P}" role="img" aria-label="${esc(T('Floor plan of ', 'Plattegrond van ') + W.sc.name)}">` +
        '<defs>' +
        '<pattern id="er-wood" width="40" height="16" patternUnits="userSpaceOnUse"><rect class="pf-wood" width="40" height="16"/><path class="pl" d="M0 8h40M0 16h40M14 0v8M34 8v8"/></pattern>' +
        '<pattern id="er-tile" width="16" height="16" patternUnits="userSpaceOnUse"><rect class="pf-tile" width="16" height="16"/><path class="pf-tile2" d="M0 0h8v8H0zM8 8h8v8H8z"/></pattern>' +
        '<pattern id="er-stone" width="24" height="16" patternUnits="userSpaceOnUse"><rect class="pf-stone" width="24" height="16"/><path class="pl" d="M0 8h24M0 16h24M8 0v8M20 8v8"/></pattern>' +
        '</defs>';
      s += `<rect class="er-ground" x="${-P}" y="${-P}" width="${w + 2 * P}" height="${ht + 2 * P}" rx="4"/>`;
      W.rooms.forEach((r) => {
        const x = r.x * CW, y = r.y * CH;
        s += `<rect x="${x}" y="${y}" width="${CW}" height="${CH}" fill="url(#er-${ROOM[r.k][2]})"/>`;
        s += `<g class="er-furn" transform="translate(${x} ${y})">${FURN[r.k] || ''}</g>`;
      });
      W.rooms.forEach((r) => (s += `<rect class="er-fog" data-fog="${r.i}" x="${r.x * CW}" y="${r.y * CH}" width="${CW}" height="${CH}"/>`));
      const line = (x1, y1, x2, y2, out) => `<line class="er-wall${out ? ' out' : ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
      /** A door in a wall: an opening, the door leaf with its swing (open) or a bar with a lock (closed). */
      const door = (cx, cy, vert, id) => {
        doors.push(id);
        const leaf = vert
          ? `<line x1="${cx}" y1="${cy - GAP}" x2="${cx + 2 * GAP}" y2="${cy - GAP}"/><path d="M${cx + 2 * GAP} ${cy - GAP}A${2 * GAP} ${2 * GAP} 0 0 1 ${cx} ${cy + GAP}"/>`
          : `<line x1="${cx - GAP}" y1="${cy}" x2="${cx - GAP}" y2="${cy + 2 * GAP}"/><path d="M${cx - GAP} ${cy + 2 * GAP}A${2 * GAP} ${2 * GAP} 0 0 0 ${cx + GAP} ${cy}"/>`;
        const bar = vert ? `<rect x="${cx - 3}" y="${cy - GAP}" width="6" height="${2 * GAP}" rx="1"/>` : `<rect x="${cx - GAP}" y="${cy - 3}" width="${2 * GAP}" height="6" rx="1"/>`;
        return `<g class="er-d shut" data-door="${id}"><g class="leaf">${leaf}</g><g class="bar">${bar}<circle cx="${cx}" cy="${cy}" r="7"/>${nest('lock', cx - 4.5, cy - 4.5, 9)}</g></g>`;
      };
      let walls = '', dr = '';
      for (let x = 0; x <= C; x++) for (let y = 0; y < R; y++) {
        const X = x * CW, Y = y * CH, out = x === 0 || x === C;
        let id = null;
        if (!out) { const d = doorBetween(W, at(x - 1, y).i, at(x, y).i); if (d) id = d.i; }
        else if (x === C && exitRight && exitR.y === y) id = 'exit';
        if (id == null) { walls += line(X, Y, X, Y + CH, out); continue; }
        walls += line(X, Y, X, Y + CH / 2 - GAP, out) + line(X, Y + CH / 2 + GAP, X, Y + CH, out);
        dr += door(X, Y + CH / 2, true, id);
      }
      for (let y = 0; y <= R; y++) for (let x = 0; x < C; x++) {
        const X = x * CW, Y = y * CH, out = y === 0 || y === R;
        let id = null;
        if (!out) { const d = doorBetween(W, at(x, y - 1).i, at(x, y).i); if (d) id = d.i; }
        else if (y === R && !exitRight && exitR.x === x) id = 'exit';
        if (id == null) { walls += line(X, Y, X + CW, Y, out); continue; }
        walls += line(X, Y, X + CW / 2 - GAP, Y, out) + line(X + CW / 2 + GAP, Y, X + CW, Y, out);
        dr += door(X + CW / 2, Y, false, id);
      }
      s += walls + dr;
      // the exit sign next to the way out
      const ex = exitRight ? (exitR.x + 1) * CW - 30 : exitR.x * CW + CW / 2 + GAP + 2, ey = exitRight ? exitR.y * CH + CH / 2 - GAP - 12 : (exitR.y + 1) * CH - 12;
      s += `<g class="er-sign" transform="translate(${ex} ${ey})"><rect width="26" height="9" rx="1.5"/><text x="13" y="6.8">${esc(T('EXIT', 'UIT'))}</text></g>`;
      W.rooms.forEach((r) => {
        const x = r.x * CW, y = r.y * CH;
        s += `<g class="er-lbl">${nest(ROOM[r.k][1], x + 5, y + 5, 10)}<text x="${x + 18}" y="${y + 13}">${esc(r.name)}</text></g>`;
        s += `<rect class="er-hl" data-hl="${r.i}" x="${x + 3}" y="${y + 3}" width="${CW - 6}" height="${CH - 6}" rx="3"/>`;
        s += `<rect class="er-hit" data-room="${r.i}" x="${x}" y="${y}" width="${CW}" height="${CH}"/>`;
      });
      s += '<g class="er-marks"></g><g class="er-toks"></g></svg>';
      const el = h('div', { class: 'er-plan-wrap', html: s });
      const svgEl = el.firstChild;
      return {
        el, svg: svgEl,
        doors: Object.fromEntries(doors.map((id) => [id, svgEl.querySelector(`[data-door="${id}"]`)])),
        fog: W.rooms.map((r) => svgEl.querySelector(`[data-fog="${r.i}"]`)),
        hl: W.rooms.map((r) => svgEl.querySelector(`[data-hl="${r.i}"]`)),
        marks: svgEl.querySelector('.er-marks'), toks: svgEl.querySelector('.er-toks'),
      };
    }

    function view() {
      stopView();
      const G = game, W = G.W;
      V = { open: '', typed: {}, ans: {}, lastLid: 0, sig: {}, holding: null };
      V.hud = h('div', { class: 'er-hud' });
      V.plan = floorPlan(W);
      V.map = h('div', { class: 'er-map', style: { maxWidth: Math.round(W.sc.cols * 150) + 'px' } }, V.plan.el);
      V.vote = h('div', { class: 'er-votebox' });
      V.room = h('div', { class: 'er-room' });
      V.gear = h('div', { class: 'er-gear' });
      V.log = h('div', { class: 'er-log', 'aria-live': 'polite' });
      V.over = h('div');
      V.dark = h('div', { class: 'er-dark', hidden: true });
      document.body.appendChild(V.dark);
      const moveLight = (e) => { const p = e.touches ? e.touches[0] : e; if (p) { V.dark.style.setProperty('--x', p.clientX + 'px'); V.dark.style.setProperty('--y', p.clientY + 'px'); } };
      ctx.on(window, 'pointermove', moveLight); ctx.on(window, 'pointerdown', moveLight); ctx.on(window, 'touchmove', moveLight, { passive: true });
      // tap a thing in your room to inspect it, or a room to walk there
      V.plan.svg.addEventListener('click', (e) => {
        const mk = e.target.closest('[data-obj]');
        if (mk) return openObj(mk.dataset.obj, true);
        const r = e.target.closest('[data-room]');
        if (r) goTo(+r.dataset.room);
      });
      V.toks = G.players.map((p, i) => {
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.setAttribute('class', 'er-tok' + (i === G.seat ? ' me' : ''));
        g.style.setProperty('--sc', seatColor(i));
        g.innerHTML = `<g class="er-tok-in"><circle r="9"/><text y="3.6">${esc(initial(p.n))}</text></g><title>${esc(p.n)}</title>`;
        V.plan.toks.appendChild(g);
        return g;
      });
      put(wrap, V.hud, V.map, V.vote, V.room, V.gear, V.log, V.over);
      V.timer = setInterval(tickView, 250);
      roleCard();
    }
    const clock = () => (game && game.D ? game.D.now + (performance.now() - game.D._at) / 1000 : 0);
    const left = () => (game && game.D ? Math.max(0, game.D.end - clock()) : 0);

    function roleCard() {
      const G = game;
      if (G.solo) {
        put(V.over, h('div', { class: 'er-overlay' }, h('div', { class: 'er-card' },
          h('div', { class: 'er-role-ico' }, icon('door')),
          h('h2', null, G.W.sc.name),
          h('p', null, G.W.sc.story),
          h('p', { class: 'er-note' }, T(`${G.W.locks.length} locks, ${G.W.sc.min} minutes. Wrong answers cost time.`, `${G.W.locks.length} sloten, ${G.W.sc.min} minuten. Foute antwoorden kosten tijd.`)),
          h('button', { class: 'btn primary block', onclick: () => put(V.over) }, T("Let's go", 'Aan de slag')))));
        return;
      }
      const sabTxt = G.sab
        ? T('You are the <b>saboteur</b>. Make sure the team does not escape in time. Lie about clues, cause power failures and jam doors (in the Sabotage panel below your gear), but don\'t get caught: every sabotage leaves a trace.', 'Jij bent de <b>saboteur</b>. Zorg dat het team niet op tijd ontsnapt. Lieg over aanwijzingen, veroorzaak stroomstoringen en blokkeer deuren (in het Sabotage-paneel onder je uitrusting), maar laat je niet pakken: elke sabotage laat een spoor na.')
        : G.so === 'off' ? T('You are part of the <b>crew</b>. Work together and get out in time.', 'Jij hoort bij het <b>team</b>. Werk samen en kom op tijd naar buiten.')
          : G.so === 'on' ? T('You are part of the <b>crew</b>. One of the others is a saboteur. Watch who is where when things go wrong.', 'Jij hoort bij het <b>team</b>. Een van de anderen is een saboteur. Let op wie waar is als er iets misgaat.')
            : T('You are part of the <b>crew</b>. There <i>might</i> be a saboteur among you. Or not.', 'Jij hoort bij het <b>team</b>. Er zit <i>misschien</i> een saboteur tussen jullie. Of niet.');
      put(V.over, h('div', { class: 'er-overlay' }, h('div', { class: 'er-card' + (G.sab ? ' sab' : '') },
        h('div', { class: 'er-role-ico' }, icon(G.sab ? 'spy' : 'crew')),
        h('h2', null, G.sab ? T('Saboteur', 'Saboteur') : T('Crew', 'Team')),
        h('p', { html: sabTxt }),
        h('p', { class: 'er-note' }, G.W.sc.name + ' · ' + G.W.sc.story),
        h('button', { class: 'btn primary block', onclick: () => put(V.over) }, T("Let's go", 'Aan de slag')))));
    }

    function onPrivate(m) {
      if (m.k === 'trace') {
        game.traces.push(m.c);
        App.sfx.good(); App.vibrate([10, 30, 10]);
        App.toast(h('span', { class: 'er-toast' }, icon('radar'), T('Sensor log: ', 'Sensorlog: ') + name(m.c) + T(' is not the saboteur', ' is niet de saboteur')), 4000);
        renderGear(true);
      }
    }

    function onState(s) {
      if (!game || !V) return;
      if (game.D && s.v <= game.D.v) return;
      s._at = performance.now();
      const prev = game.D;
      game.D = s;
      // news: new log lines become toasts and sounds
      s.log.forEach((e) => { if (e[0] > V.lastLid) { V.lastLid = e[0]; if (prev) news(e); } });
      if (s.ph === 'end') return ended(s);
      renderHud(); renderMap(); renderVote(); renderRoom(); renderGear(); renderLog();
    }

    /** [icon, text] for a log line. */
    function logLine(e) {
      const [, k, a, b, c] = e, W = game.W;
      switch (k) {
        case 'ok': return ['unlock', T('Opened: ', 'Open: ') + W.locks[a].name];
        case 'bad': return ['x', (W.locks[a].k === 'word' ? T(`Wrong answer at the ${W.locks[a].name} by `, `Fout antwoord bij het ${W.locks[a].name} door `) : T(`Wrong code at the ${W.locks[a].name} by `, `Foute code bij de ${W.locks[a].name} door `)) + name(b) + ` (−${PENALTY[W.locks[a].k]} s)`];
        case 'fbad': return ['x', T(`Fuse box: ${b} of ${c} rows correct`, `Stroomkast: ${b} van ${c} rijen goed`) + ` (−${PENALTY.fuse} s)`];
        case 'sbad': return ['x', T(`Wrong button in the ${W.rooms[b].name}, the console resets`, `Verkeerde knop in ${W.rooms[b].name}, de console begint opnieuw`) + ` (−${PENALTY.seq} s)`];
        case 'cool': return ['hourglass', T('Too slow: the code console reset', 'Te traag: de codeconsole begint opnieuw')];
        case 'sab':
          if (a === 'blk') return ['warn', T('Sabotage! Power failure', 'Sabotage! Stroomstoring')];
          if (a === 'alarm') return ['siren', T('Sabotage! The alarm went off (−20 s)', 'Sabotage! Het alarm gaat af (−20 s)')];
          if (a === 'jam') return ['noentry', T('Sabotage! Doors jammed around the ', 'Sabotage! Deuren geblokkeerd rond ') + W.rooms[b].name];
          return ['spin', T('Sabotage! Panels scrambled in the ', 'Sabotage! Panelen verstoord in ') + W.rooms[b].name];
        case 'meet': return ['megaphone', name(a) + T(' called an emergency meeting', ' roept een noodvergadering uit')];
        case 'skip': return ['minus', T('No majority: nobody was voted out', 'Geen meerderheid: niemand weggestemd')];
        case 'ej': return b ? ['target', name(a) + T(' was the saboteur! +60 s', ' was de saboteur! +60 s')] : ['snow', name(a) + T(' was innocent. −60 s, frozen for 30 s', ' was onschuldig. −60 s, 30 s bevroren')];
        case 'gone': return ['leave', name(a) + T(' left the game', ' heeft het spel verlaten')];
        case 'tool': return [TOOLS[a][0], name(b) + T(' now has the ', ' heeft nu de ') + TOOLS[a][1]];
      }
      return ['minus', ''];
    }
    const logEl = (e, cls) => { const [ic, text] = logLine(e); return h('span', { class: cls || 'er-toast' }, icon(ic), text); };
    function news(e) {
      const k = e[1];
      if (k === 'ok') { App.sfx.good(); App.vibrate([10, 40, 10]); }
      else if (k === 'sab') { App.sfx.bad(); App.vibrate([60, 40, 60]); }
      else if (k === 'bad' || k === 'fbad' || k === 'sbad' || k === 'cool') { App.sfx.bad(); App.vibrate(30); }
      else if (k === 'meet') { App.sfx.tap(); App.vibrate([30, 30, 30]); }
      else if (k === 'ej') { if (e[3]) App.sfx.win(); else App.sfx.bad(); }
      App.toast(logEl(e), 3000);
    }

    function tickView() {
      if (!game || !game.D || !V) return;
      const s = left();
      if (V.clock) { V.clock.textContent = App.fmtTime(Math.ceil(s)); V.clock.parentNode.classList.toggle('warn', s < 60); }
      const t = clock(), D = game.D;
      V.dark.hidden = !(D.blk > t);
      // things that run out on their own: re-render when a deadline passes
      const sig = [D.blk > t, D.cd > t && Math.ceil(D.cd - t), (D.frz[game.seat] || 0) > t, ...Object.values(D.jam).map((x) => x > t), ...Object.values(D.scr).map((x) => x > t), ...Object.values(D.sqd || {}).map((x) => Math.ceil(x - t)), ...Object.values(D.hs).map((x) => (x ? Math.floor((t - x) * 4) : 0)), D.vote && Math.ceil(D.vote.until - t)].join();
      if (sig !== V.tsig) { V.tsig = sig; renderMap(); renderRoom(); renderGear(); renderVote(); }
    }

    function renderHud() {
      const G = game, D = G.D, open = D.sol.filter(Boolean).length;
      const meetUsed = D.meet.includes(G.seat) || D.caught === G.seat;
      put(V.hud,
        h('div', { class: 'er-clock' }, App.icon('clock'), V.clock = h('b', null, App.fmtTime(Math.ceil(left())))),
        h('div', { class: 'er-locks', role: 'img', 'aria-label': T(`${open} of ${D.sol.length} locks open`, `${open} van ${D.sol.length} sloten open`) }, icon(open === D.sol.length ? 'unlock' : 'lock'), h('b', null, open + '/' + D.sol.length), h('span', { class: 'er-pips' }, D.sol.map((x, i) => h('i', { class: x ? 'on' : '', title: G.W.locks[i].name })))),
        h('button', { class: 'btn sm er-rolebtn', title: G.solo ? T('Story', 'Verhaal') : T('Your role', 'Jouw rol'), 'aria-label': G.solo ? T('Story', 'Verhaal') : T('Your role', 'Jouw rol'), onclick: () => { V.over.children.length ? put(V.over) : roleCard(); } }, icon(G.solo ? 'door' : G.sab ? 'spy' : 'crew')),
        G.solo ? null : h('button', { class: 'btn sm accent er-meetbtn', disabled: meetUsed || !!D.vote, 'aria-label': T('Emergency meeting', 'Noodvergadering'), title: T('Emergency meeting: vote someone out (once per player)', 'Noodvergadering: stem iemand weg (één keer per speler)'),
          onclick: () => App.modal((close) => [h('h2', null, T('Emergency meeting?', 'Noodvergadering?')), h('p', { class: 'sub' }, T('Everyone votes on who the saboteur is. The clock keeps running. You can call only one meeting per game.', 'Iedereen stemt wie de saboteur is. De klok loopt door. Je kunt maar één vergadering per spel uitroepen.')),
            h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: close }, T('Cancel', 'Annuleren')), h('button', { class: 'btn primary', onclick: () => { close(); send({ a: 'meet' }); } }, T('Call meeting', 'Uitroepen')))]) }, icon('megaphone'), h('span', { class: 'er-lbl' }, T('Meeting', 'Vergadering'))));
    }

    /** Where a player stands on the plan: spread out in the middle of the room, or in the doorway while walking. */
    function tokPos(i) {
      const G = game, D = G.D, W = G.W, r = W.rooms[D.pos[i]];
      if (D.mv[i] !== -1) {
        const to = W.rooms[D.mv[i]];
        return [((r.x + to.x + 1) / 2) * CW, ((r.y + to.y + 1) / 2) * CH];
      }
      const here = G.players.map((_, k) => k).filter((k) => D.pos[k] === D.pos[i] && D.mv[k] === -1 && !D.out.includes(k));
      const k = here.indexOf(i), cols = Math.min(4, here.length), row = Math.floor(k / 4);
      return [r.x * CW + CW / 2 + ((k % 4) - (cols - 1) / 2) * 20, r.y * CH + CH * 0.5 + row * 19];
    }
    /** Rooms you can get to with the doors that are open now. */
    function reachable() {
      const D = game.D, W = game.W, seen = new Set([0]), todo = [0];
      while (todo.length) {
        const r = todo.pop();
        W.doors.forEach((d) => {
          if (d.l >= 0 && !D.sol[d.l]) return;
          const o = d.a === r ? d.b : d.b === r ? d.a : -1;
          if (o >= 0 && !seen.has(o)) { seen.add(o); todo.push(o); }
        });
      }
      return seen;
    }
    function renderMap() {
      const G = game, D = G.D, W = G.W, t = clock(), mine = D.pos[G.seat], P = V.plan, reach = reachable();
      W.rooms.forEach((r, i) => {
        const d = doorBetween(W, mine, i);
        P.hl[i].setAttribute('class', 'er-hl' + (i === mine ? ' here' : '') + (d && i !== mine && canPass(d) && D.mv[G.seat] === -1 ? ' near' : '') + ((D.scr[i] || 0) > t ? ' scr' : ''));
        P.fog[i].classList.toggle('on', !reach.has(i));
      });
      W.doors.forEach((d) => {
        const el = P.doors[d.i];
        if (el) el.setAttribute('class', 'er-d ' + ((D.jam[d.i] || 0) > t ? 'jam' : d.l < 0 || D.sol[d.l] ? 'open' : 'shut'));
      });
      if (P.doors.exit) P.doors.exit.setAttribute('class', 'er-d exit ' + (D.sol[D.sol.length - 1] ? 'open' : 'shut'));
      G.players.forEach((_, i) => {
        const el = V.toks[i], [x, y] = tokPos(i);
        el.style.transform = `translate(${x}px, ${y}px)`;
        el.classList.toggle('walk', D.mv[i] !== -1);
        el.classList.toggle('gone', D.out.includes(i));
        el.classList.toggle('caught', D.caught === i);
        el.classList.toggle('frozen', (D.frz[i] || 0) > t);
      });
      // the things in your own room, as markers on the plan
      const sig = JSON.stringify([mine, D.mv[G.seat], V.open, D.sol, D.foc, D.pos]);
      if (sig !== V.sig.marks) {
        V.sig.marks = sig;
        const R = W.rooms[mine], objs = D.mv[G.seat] === -1 ? roomObjs(mine) : [];
        P.marks.innerHTML = objs.map((o, k) => {
          const x = R.x * CW + 12 + (k % 5) * 19, y = (R.y + 1) * CH - 12 - Math.floor(k / 5) * 19;
          const L = o.lock != null ? W.locks[o.lock] : null, done = L && D.sol[L.i] && o.kind !== 'frag';
          const w = G.players.map((_, j) => j).filter((j) => j !== G.seat && D.foc[j] === o.id && D.pos[j] === o.room && D.mv[j] === -1);
          return `<g class="er-mk${V.open === o.id ? ' on' : ''}${done ? ' done' : ''}" data-obj="${o.id}" transform="translate(${x} ${y})"><title>${esc(objTitle(o)[1])}</title><circle r="8.5"/>${nest(objTitle(o)[0], -5.5, -5.5, 11)}${w.length ? `<circle class="er-mk-w" cx="6.5" cy="-6.5" r="3.2" style="fill:${seatColor(w[0])}"/>` : ''}</g>`;
        }).join('');
      }
    }
    const canPass = (d) => { const D = game.D; return (d.l < 0 || D.sol[d.l]) && !((D.jam[d.i] || 0) > clock()); };
    const roomObjs = (r) => game.W.objs.filter((o) => o.room === r && (o.after == null || game.D.sol[o.after]));
    function goTo(r) {
      const G = game, D = G.D;
      if (!D || D.ph !== 'play') return;
      const from = D.pos[G.seat];
      if (r === from) return;
      const d = doorBetween(G.W, from, r);
      if (!d) return App.toast(T('Too far: walk through the rooms in between', 'Te ver: loop via de kamers ertussen'));
      if ((D.jam[d.i] || 0) > clock()) return App.toast(T('This door is jammed', 'Deze deur zit klem'));
      if (d.l >= 0 && !D.sol[d.l]) return App.toast(h('span', { class: 'er-toast' }, icon('lock'), T('Locked: open the ', 'Op slot: open eerst de ') + G.W.locks[d.l].name + T(' first', '')));
      if (D.mv[G.seat] !== -1) return;
      App.sfx.tap();
      V.open = '';
      send({ a: 'go', r });
    }
    function openObj(id, scroll) {
      V.open = V.open === id ? '' : id;
      send({ a: 'foc', o: V.open });
      App.sfx.tap();
      renderRoom(); renderMap();
      if (scroll && V.open) { const el = V.room.querySelector(`[data-card="${id}"]`); if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    }

    function renderVote() {
      const G = game, D = G.D, v = D.vote;
      if (!v) { put(V.vote); return; }
      const t = clock(), mine = v.v[G.seat];
      const voters = G.players.map((_, i) => i).filter((i) => !D.out.includes(i) && D.caught !== i);
      const done = Object.keys(v.v).length;
      const canVote = voters.includes(G.seat) && mine === undefined;
      put(V.vote, h('div', { class: 'er-vote' },
        h('b', null, icon('megaphone'), T('Emergency meeting', 'Noodvergadering') + ' · ' + Math.max(0, Math.ceil(v.until - t)) + ' s'),
        h('p', null, canVote ? T('Who is the saboteur? A majority is needed.', 'Wie is de saboteur? Er is een meerderheid nodig.') : T(`Voted: ${done} of ${voters.length}`, `Gestemd: ${done} van ${voters.length}`)),
        canVote ? h('div', { class: 'er-vbtns' },
          voters.filter((i) => i !== G.seat).map((i) => h('button', { class: 'btn sm', onclick: () => send({ a: 'vote', v: i }) }, tag(i))),
          h('button', { class: 'btn sm ghost', onclick: () => send({ a: 'vote', v: -1 }) }, T('Skip', 'Overslaan'))) : null));
    }

    /* ---------- the room you're in ---------- */
    function renderRoom() {
      const G = game, D = G.D, W = G.W, t = clock(), seat = G.seat;
      const here = D.pos[seat], R = W.rooms[here];
      if (V.holding != null) return updateLever();
      const sig = JSON.stringify([here, D.mv[seat], V.open, V.typed, D.sol, D.sw, D.sq, D.hold, D.tools, D.foc, D.pos, D.mv, D.caught, D.out, V.tsig]);
      if (sig === V.sig.room) return;
      V.sig.room = sig;
      if (D.caught === seat) { put(V.room, h('div', { class: 'er-stuck' }, icon('chain'), T('You were caught. You can only watch now.', 'Je bent gepakt. Je kunt nu alleen nog toekijken.'))); return; }
      if (D.mv[seat] !== -1) { put(V.room, h('div', { class: 'er-walking' }, icon('walk'), T('Walking to the ', 'Onderweg naar ') + W.rooms[D.mv[seat]].name + '…')); return; }
      const frozen = (D.frz[seat] || 0) > t;
      const others = G.players.map((_, i) => i).filter((i) => i !== seat && D.pos[i] === here && D.mv[i] === -1 && !D.out.includes(i));
      const exits = W.doors.filter((d) => d.a === here || d.b === here).map((d) => {
        const o = d.a === here ? d.b : d.a, jam = (D.jam[d.i] || 0) > t, locked = d.l >= 0 && !D.sol[d.l];
        return h('button', { class: 'btn sm er-exitbtn' + (locked || jam ? ' locked' : ''), onclick: () => goTo(o) }, icon(locked ? 'lock' : jam ? 'noentry' : 'arrowR'), icon(W.rooms[o].icon), W.rooms[o].name);
      });
      const objs = roomObjs(here);
      const typing = document.activeElement && document.activeElement.classList.contains('er-ans') && V.room.contains(document.activeElement);
      put(V.room,
        h('div', { class: 'er-rh' }, h('span', { class: 'er-ri' }, icon(R.icon)), h('div', null, h('b', null, R.name),
          h('small', null, others.length ? [T('Here with you: ', 'Hier bij jou: '), others.map(tag)] : T('You are alone here', 'Je bent hier alleen')))),
        frozen ? h('div', { class: 'er-stuck' }, icon('snow'), T(`Frozen for ${Math.ceil(D.frz[seat] - t)} s after the vote`, `Nog ${Math.ceil(D.frz[seat] - t)} s bevroren na de stemming`)) : null,
        (D.scr[here] || 0) > t ? h('div', { class: 'er-stuck scr' }, icon('spin'), T(`Panels in this room are scrambled: rebooting (${Math.ceil(D.scr[here] - t)} s)`, `De panelen in deze kamer zijn verstoord: herstarten (${Math.ceil(D.scr[here] - t)} s)`)) : null,
        h('div', { class: 'er-objs' }, objs.length ? objs.map(objCard) : h('p', { class: 'er-note' }, T('Nothing interesting here.', 'Niks interessants hier.'))),
        h('div', { class: 'er-exits' }, exits));
      if (typing) { const el = V.room.querySelector('.er-ans'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
    }
    /** While you hold a lever the button must stay the same element; only the status around it changes. */
    function updateLever() {
      const G = game, D = G.D, L = G.W.locks.find((x) => x.k === 'sync' && V.holding === x.i);
      if (!L) return;
      const bar = V.room.querySelector('.er-bar i'), holds = V.room.querySelector('.er-holds');
      if (bar) bar.style.width = (D.hs[L.i] ? Math.min(1, (clock() - D.hs[L.i]) / 4) : 0) * 100 + '%';
      if (holds) put(holds, D.hold[L.i].map((s, k) => h('span', { class: s >= 0 ? 'on' : '' }, (k + 1) + ': ', s >= 0 ? tag(s) : '—')));
      if (D.sol[L.i] || D.mv[G.seat] !== -1) { V.holding = null; renderRoom(); }
    }
    function watchers(o) {
      const D = game.D;
      return game.players.map((_, i) => i).filter((i) => i !== game.seat && D.foc[i] === o.id && D.pos[i] === o.room && D.mv[i] === -1)
        .map((i) => h('span', { class: 'er-watch', title: name(i), style: { '--sc': seatColor(i) } }, initial(name(i))));
    }
    function objTitle(o) {
      const L = o.lock != null ? game.W.locks[o.lock] : null;
      switch (o.kind) {
        case 'keypad': return L && L.k === 'code' ? ['lock', T('Code lock', 'Codeslot')] : ['safe', T('Safe', 'Kluis')];
        case 'riddle': return ['book', T('Riddle', 'Raadsel')];
        case 'exitpad': return ['door', T('Exit door', 'Uitgang')];
        case 'note': return ['note', o.title];
        case 'fuse': return ['bolt', T('Fuse box', 'Stroomkast')];
        case 'diagram': return ['diagram', T('Wiring diagram', 'Schakelschema') + (o.parts > 1 ? ' ' + (o.part + 1) + '/' + o.parts : '')];
        case 'console': return ['console', T('Code console', 'Codeconsole')];
        case 'display': return ['screen', T('Screen', 'Scherm') + (o.parts === 1 ? '' : ' ' + (o.part + 1) + '/2')];
        case 'lever': return ['lever', T('Lever ', 'Hendel ') + (o.n + 1) + '/' + L.levers.length];
        case 'frag': return ['tag', T('Metal tag', 'Metalen label')];
        case 'decoy': return [o.icon, o.title];
      }
      return ['minus', ''];
    }
    function objCard(o) {
      const [ic, title] = objTitle(o), open = V.open === o.id;
      const L = o.lock != null ? game.W.locks[o.lock] : null;
      const done = L && game.D.sol[L.i] && o.kind !== 'frag';
      return h('div', { class: 'er-obj' + (open ? ' open' : '') + (done ? ' done' : ''), dataset: { card: o.id } },
        h('button', { class: 'er-oh', 'aria-expanded': String(open), onclick: () => openObj(o.id) },
          h('span', { class: 'er-oi' }, icon(ic)), h('b', null, title), done ? h('small', { class: 'er-ok' }, T('open', 'open')) : null, h('span', { class: 'er-ws' }, watchers(o)), App.icon('chevD', 'er-chev')),
        open ? h('div', { class: 'er-ob' }, objBody(o)) : null);
    }
    const glyph = (g, big) => {
      const s = App.svg(SHAPE[GL[g][0]], 'er-g' + (big ? ' big' : ''));
      s.style.color = 'var(--p-' + GL[g][2] + ')';
      s.setAttribute('role', 'img'); s.setAttribute('aria-label', GL[g][1]);
      return s;
    };
    const toolName = (k) => h('span', { class: 'er-tn' }, icon(TOOLS[k][0]), TOOLS[k][1]);
    function objBody(o) {
      const G = game, D = G.D, W = G.W, L = o.lock != null ? W.locks[o.lock] : null, t = clock();
      const blocked = (D.scr[o.room] || 0) > t || (D.frz[G.seat] || 0) > t;
      switch (o.kind) {
        case 'note':
          if (o.uv && D.tools.uv !== G.seat) return h('p', { class: 'er-paper blank' }, T('The paper looks blank… but it smells faintly of lemon. Someone with the ', 'Het papier lijkt leeg… maar ruikt vaag naar citroen. Iemand met de '), toolName('uv'), T(' could read it.', ' kan het lezen.'));
          return h('div', { class: 'er-paper' + (o.uv ? ' uv' : '') }, L ? h('small', null, o.uv ? [icon('flashlight'), T('Invisible ink · ', 'Onzichtbare inkt · ')] : null, T('About the ', 'Over de ') + L.name + ' (' + W.rooms[L.room].name + ')') : null, h('p', null, o.text));
        case 'riddle': {
          if (D.sol[L.i]) return h('p', { class: 'er-note' }, T('Solved: the lock clicks open.', 'Opgelost: het slot klikt open.'));
          const input = h('input', { class: 'input er-ans', value: V.ans[L.i] || '', maxlength: 40, autocomplete: 'off', placeholder: T('Your answer', 'Jouw antwoord'), 'aria-label': T('Your answer', 'Jouw antwoord'), oninput: () => { V.ans[L.i] = input.value; } });
          const submit = () => { if (blocked || !input.value.trim()) return; App.sfx.tap(); send({ a: 'ans', l: L.i, c: input.value }); V.ans[L.i] = ''; input.value = ''; };
          input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
          return h('div', { class: 'er-riddle' + (blocked ? ' off' : '') },
            h('div', { class: 'er-paper' }, h('p', null, L.q)),
            h('div', { class: 'er-ansrow' }, input, h('button', { class: 'btn primary', onclick: submit }, T('Answer', 'Antwoord'))),
            h('p', { class: 'er-note' }, T(`A wrong answer costs ${PENALTY.word} s.`, `Een fout antwoord kost ${PENALTY.word} s.`)));
        }
        case 'decoy': return h('p', { class: 'er-note' }, o.text);
        case 'frag': return h('div', { class: 'er-paper' }, h('p', null, T('Behind the opened ', 'Achter de geopende ') + W.locks[o.lock].name + T(' hangs a tag:', ' hangt een label:')), h('div', { class: 'er-frag' }, String(o.digit)), h('small', null, T(`Digit ${o.n} of ${W.locks[W.locks.length - 1].frags} of the exit code`, `Cijfer ${o.n} van ${W.locks[W.locks.length - 1].frags} van de uitgangscode`)));
        case 'keypad': case 'exitpad': {
          if (D.sol[L.i]) return h('p', { class: 'er-note' }, T('Open!', 'Open!'));
          const len = L.code.length, cur = V.typed[L.i] || '';
          const press = (k) => {
            if (blocked) return;
            App.sfx.tap();
            let v = V.typed[L.i] || '';
            if (k === 'del') v = v.slice(0, -1);
            else if (k === 'ok') { if (v.length === len) { send({ a: 'key', l: L.i, c: v }); v = ''; } }
            else if (v.length < len) v += k;
            V.typed[L.i] = v; renderRoom();
          };
          return h('div', { class: 'er-pad' + (blocked ? ' off' : '') },
            h('div', { class: 'er-lcd' }, Array.from({ length: len }, (_, i) => h('span', null, cur[i] || '·'))),
            o.kind === 'exitpad' ? h('p', { class: 'er-note' }, T(`${len} digits: one from behind each opened lock, in the order of the locks.`, `${len} cijfers: één achter elk geopend slot, in de volgorde van de sloten.`)) : null,
            h('div', { class: 'er-keys' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map((k) => h('button', { class: 'er-key' + (k === 'ok' ? ' ok' : ''), 'aria-label': k === 'del' ? T('Delete', 'Wissen') : k === 'ok' ? 'OK' : k, onclick: () => press(k) }, k === 'del' ? App.icon('backspace') : k === 'ok' ? 'OK' : k))));
        }
        case 'fuse': {
          if (D.sol[L.i]) return h('p', { class: 'er-note' }, T('The power is back on.', 'De stroom is terug.'));
          const kit = D.tools.kit === G.seat, sw = D.sw[L.i];
          return h('div', { class: 'er-fuse' + (blocked ? ' off' : '') },
            kit ? null : h('p', { class: 'er-note' }, T('The box is screwed shut. Only ', 'De kast zit dichtgeschroefd. Alleen '), tag(D.tools.kit), T(' with the ', ' met de '), toolName('kit'), T(' can flip the switches.', ' kan de schakelaars omzetten.')),
            Array.from({ length: L.rows }, (_, r) => h('div', { class: 'er-swrow' }, h('small', null, T('Row ', 'Rij ') + (r + 1)),
              Array.from({ length: L.cols }, (_, c) => {
                const i = r * L.cols + c, link = L.links.find((x) => x[0] === i);
                return h('button', { class: 'er-sw' + (sw[i] ? ' on' : ''), disabled: !kit || blocked, 'aria-pressed': String(!!sw[i]), 'aria-label': T(`Row ${r + 1} switch ${c + 1}`, `Rij ${r + 1} schakelaar ${c + 1}`), onclick: () => { App.sfx.tap(); send({ a: 'sw', l: L.i, i }); } },
                  h('i'), link ? h('small', null, (Math.floor(link[1] / L.cols) + 1) + '.' + ((link[1] % L.cols) + 1)) : null);
              }))),
            L.links.length ? h('p', { class: 'er-note' }, T('A switch marked r.c also flips switch c in row r.', 'Een schakelaar met r.k zet ook schakelaar k in rij r om.')) : null,
            h('button', { class: 'btn primary block', disabled: blocked, onclick: () => send({ a: 'fuse', l: L.i }) }, App.icon('bolt'), T('Power up', 'Stroom aan') + ` (−${PENALTY.fuse} s ` + T('if wrong', 'bij fout') + ')'));
        }
        case 'diagram': {
          const dec = D.tools.dec === G.seat;
          return h('div', { class: 'er-diag' },
            h('small', null, T('For the fuse box in the ', 'Voor de stroomkast in ') + W.rooms[L.room].name),
            Array.from({ length: o.to - o.from + 1 }, (_, k) => {
              const r = o.from + k;
              return h('div', { class: 'er-drow' }, h('small', null, T('Row ', 'Rij ') + (r + 1)),
                Array.from({ length: L.cols }, (_, c) => { const g = L.sym[r * L.cols + c]; return h('span', { class: 'er-dc' }, glyph(g), dec ? h('small', null, L.on.includes(g) ? T('ON', 'AAN') : T('OFF', 'UIT')) : null); }));
            }),
            dec ? h('p', { class: 'er-note' }, T('Your decoder translates the symbols.', 'Je decoder vertaalt de symbolen.')) : h('p', { class: 'er-note' }, T('Strange symbols. ', 'Rare symbolen. '), tag(D.tools.dec), T(' has the decoder.', ' heeft de decoder.')));
        }
        case 'display': {
          if (D.sol[L.i]) return h('p', { class: 'er-note' }, T('The screen shows: ACCESS GRANTED', 'Op het scherm: TOEGANG VERLEEND'));
          const part = L.seq.slice(o.from, o.to);
          return h('div', { class: 'er-screen' },
            h('small', null, o.parts === 1 ? T('Press in this order, on the console', 'Druk in deze volgorde, op de console') : T(`Part ${o.part + 1} of 2 · press in this order, on the consoles`, `Deel ${o.part + 1} van 2 · druk in deze volgorde, op de consoles`)),
            h('div', { class: 'er-seq' }, part.map((g, k) => h('span', { class: 'er-step' }, h('small', null, o.from + k + 1), glyph(g, true), h('small', null, GL[g][1])))));
        }
        case 'console': {
          if (D.sol[L.i]) return h('p', { class: 'er-note' }, T('The console is quiet.', 'De console is stil.'));
          const p = D.sq[L.i] || 0, dl = D.sqd && D.sqd[L.i];
          return h('div', { class: 'er-console' + (blocked ? ' off' : '') },
            h('div', { class: 'er-prog' }, L.seq.map((_, i) => h('i', { class: i < p ? 'on' : '' })), dl ? h('small', null, icon('hourglass'), Math.max(0, Math.ceil(dl - t)) + ' s') : null),
            h('div', { class: 'er-btns' }, o.glyphs.map((g) => h('button', { class: 'er-gb', disabled: blocked, 'aria-label': GL[g][1], onclick: () => { App.sfx.tap(); App.vibrate(6); send({ a: 'btn', l: L.i, g }); } }, glyph(g, true), h('small', null, GL[g][1])))),
            h('p', { class: 'er-note' }, T(`The ${L.seq.length} symbols are spread over consoles in ${new Set(Object.values(L.where)).size} rooms. One wrong press and it starts over.`, `De ${L.seq.length} symbolen zitten verspreid over consoles in ${new Set(Object.values(L.where)).size} kamers. Eén verkeerde druk en het begint opnieuw.`) + (L.timed ? ' ' + T(`After the first symbol you have ${L.timed} s.`, `Na het eerste symbool heb je ${L.timed} s.`) : '')));
        }
        case 'lever': {
          if (D.sol[L.i]) return h('p', { class: 'er-note' }, T('The door is open.', 'De deur staat open.'));
          const holds = D.hold[L.i], mine = holds[o.n] === G.seat, need = (D.need && D.need[L.i]) || L.levers.length;
          const since = D.hs[L.i] ? Math.min(1, (t - D.hs[L.i]) / 4) : 0;
          const btn = h('button', { class: 'er-lever' + (mine ? ' on' : ''), disabled: blocked || (holds[o.n] >= 0 && !mine), 'aria-pressed': String(mine) }, icon('lever'), mine ? T('Holding…', 'Vasthouden…') : T('Hold to pull', 'Houd vast om te trekken'));
          const up = () => {
            window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
            btn.classList.remove('on'); V.holding = null;
            send({ a: 'hold', l: L.i, n: o.n, on: false });
            renderRoom();
          };
          btn.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            App.vibrate(10); V.holding = L.i; btn.classList.add('on');
            send({ a: 'hold', l: L.i, n: o.n, on: true });
            window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
          });
          btn.addEventListener('contextmenu', (e) => e.preventDefault());
          btn.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); send({ a: 'hold', l: L.i, n: o.n, on: true }); } });
          btn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') send({ a: 'hold', l: L.i, n: o.n, on: false }); });
          return h('div', { class: 'er-sync' },
            h('p', { class: 'er-note' }, T(`Hold ${need} levers at the same time for 4 seconds. They are in: `, `Houd ${need} hendels tegelijk 4 seconden vast. Ze zitten in: `) + L.levers.map((r) => W.rooms[r].name).join(', ') + '.'),
            btn,
            h('div', { class: 'er-holds' }, holds.map((s, k) => h('span', { class: s >= 0 ? 'on' : '' }, (k + 1) + ': ', s >= 0 ? tag(s) : '—'))),
            h('div', { class: 'er-bar' }, h('i', { style: { width: since * 100 + '%' } })));
        }
      }
      return null;
    }

    /* ---------- gear, sabotage and sensor logs ---------- */
    function renderGear(force) {
      const G = game, D = G.D, W = G.W, t = clock();
      const mineTools = Object.keys(D.tools).filter((k) => D.tools[k] === G.seat);
      const sig = JSON.stringify([mineTools, G.traces, G.sab && D.cd > t ? Math.ceil(D.cd - t) : 0, D.caught, D.tools]);
      if (sig === V.sig.gear && !force) return;
      V.sig.gear = sig;
      const others = Object.keys(D.tools).filter((k) => D.tools[k] !== G.seat);
      const fuses = W.locks.filter((L) => L.k === 'fuse');
      const sabs = [['blk', 'moon', T('Power failure', 'Stroomstoring'), T('All screens go dark for 12 s', 'Alle schermen 12 s donker')], ['jam', 'noentry', T('Jam doors', 'Deuren blokkeren'), T('Doors of your room stuck for 20 s', 'Deuren van jouw kamer 20 s dicht')],
        ['scr', 'spin', T('Scramble', 'Verstoren'), T('Panels in your room scramble', 'Panelen in jouw kamer raken verstoord')], ['alarm', 'siren', T('Alarm', 'Alarm'), T('−20 s off the clock', '−20 s van de klok')]];
      const cd = D.cd > t ? Math.ceil(D.cd - t) : 0;
      put(V.gear,
        h('div', { class: 'er-sec' }, h('h3', null, icon('bag'), T('Your gear', 'Jouw uitrusting')),
          mineTools.length ? mineTools.map((k) => h('div', { class: 'er-tool' }, h('span', null, icon(TOOLS[k][0])), h('div', null, h('b', null, TOOLS[k][1]), h('small', null, TOOLS[k][2])))) : h('p', { class: 'er-note' }, T('Empty pockets. Be the eyes and ears of the team.', 'Lege zakken. Wees de ogen en oren van het team.')),
          mineTools.includes('dec') ? fuses.map((L) => h('div', { class: 'er-legend' }, h('small', null, T('Decoder', 'Decoder') + ':'), L.on.concat(L.off).map((g) => h('span', null, glyph(g), L.on.includes(g) ? T('ON', 'AAN') : T('OFF', 'UIT'))))) : null,
          others.length ? h('div', { class: 'er-others' }, others.map((k) => h('span', { class: 'er-hold' }, h('span', { class: 'er-tn' }, icon(TOOLS[k][0]), TOOLS[k][1] + ':'), tag(D.tools[k])))) : null),
        G.traces.length ? h('div', { class: 'er-sec' }, h('h3', null, icon('radar'), T('Sensor log', 'Sensorlog')), G.traces.map((c) => h('p', { class: 'er-note' }, tag(c), T(' is not the saboteur.', ' is niet de saboteur.')))) : null,
        G.sab && D.caught !== G.seat ? h('div', { class: 'er-sec er-sab' }, h('h3', null, icon('spy'), T('Sabotage', 'Sabotage') + (cd ? ' · ' + T('ready in ', 'klaar over ') + cd + ' s' : '')),
          h('div', { class: 'er-sabs' }, sabs.map(([k, ic, nm, ds]) => h('button', { class: 'btn', disabled: !!cd, onclick: () => send({ a: 'sab', k }) }, icon(ic), h('div', null, h('b', null, nm), h('small', null, ds))))),
          h('p', { class: 'er-note' }, T('Tip: jams and scrambles reveal the room you are in. Don\'t forget to lie about your clues.', 'Tip: blokkeren en verstoren verraden in welke kamer je bent. En vergeet niet te liegen over je aanwijzingen.'))) : null);
    }
    function renderLog() {
      put(V.log, game.D.log.slice().reverse().slice(0, 4).map((e) => logEl(e, 'er-logl')));
    }

    /* ---------- the end ---------- */
    function ended(s) {
      const G = game;
      if (G.over) return;
      G.over = true;
      renderHud(); renderMap();
      V.dark.hidden = true;
      clearInterval(V.timer);
      const res = s.res, sab = res.sab, caught = s.caught >= 0;
      const win = G.sab ? !res.win : res.win;
      const who = sab >= 0 ? T('The saboteur was <b>', 'De saboteur was <b>') + esc(name(sab)) + '</b>' + (caught ? T(' (caught!)', ' (gepakt!)') : '') + '.' : G.so === 'off' ? '' : T('There was no saboteur this time.', 'Er was deze keer geen saboteur.');
      const title = res.win ? (G.sab ? T('They escaped…', 'Ze zijn ontsnapt…') : T('You escaped!', 'Jullie zijn ontsnapt!')) : (G.sab ? T('Sabotage succeeded!', 'Sabotage geslaagd!') : T('Time is up', 'De tijd is op'));
      const text = (res.win ? T(`Out with ${App.fmtTime(res.left)} to spare. `, `Buiten met nog ${App.fmtTime(res.left)} op de klok. `) : T(`${s.sol.filter(Boolean).length} of ${s.sol.length} locks opened. `, `${s.sol.filter(Boolean).length} van ${s.sol.length} sloten geopend. `)) + who;
      setTimeout(() => {
        if (G.solo) {
          ctx.finish({ win, title: res.win ? T('You escaped!', 'Je bent ontsnapt!') : title, text, data: { sc: 'custom', sab: false, caught: false, custom: true }, stats: [[T('Room', 'Kamer'), G.W.sc.name], [T('Time left', 'Tijd over'), App.fmtTime(res.left)]] });
          return;
        }
        ctx.finish({ win, title, text, data: { sc: G.W.sc.id, sab: G.sab, caught }, stats: [[T('House', 'Huis'), G.W.sc.name], [T('Time left', 'Tijd over'), App.fmtTime(res.left)]],
          again: G.host ? T('Back to the lobby', 'Terug naar de lobby') : T('Wait for the next round', 'Wacht op de volgende ronde'),
          onAgain: () => {
            ctx.finishedReset();
            stopView(); game = null;
            if (net && net.kind === 'host') { sendLobby(); lobby(); } else if (net) waiting(); else start();
          } });
      }, 700);
    }

    // for tests and debugging: what this device knows (never used by the game itself)
    App.escapeRoom.view = () => (game ? { W: game.W, D: game.D, seat: game.seat, sab: game.sab } : null);
    ctx.cleanup(() => (App.escapeRoom.view = () => null));
    if (ctx.custom) solo(); else start();
  }

  App.escapeRoom = { world, makeHost, SCEN, view: () => null };

  function CSS() {
    return `
.er { display: flex; flex-direction: column; gap: 12px; max-width: 640px; margin: 0 auto; width: 100%; }
.er-hero { display: flex; gap: 14px; align-items: center; padding: 14px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); }
.er-hero-art svg { width: 72px; height: 72px; display: block; }
.er-hero p { margin: 4px 0 0; color: var(--muted); font-size: 14px; line-height: 1.45; }
.er-sec { border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
.er-sec h3 { margin: 0; font-size: 15px; }
.er-note { margin: 0; color: var(--muted); font-size: 13px; line-height: 1.45; }
.er-two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.er-two .btn { justify-content: center; }
.er-joinrow { display: flex; align-items: center; gap: 8px; }
.er-joinrow .btn, .er-joinrow .input { height: 44px; margin: 0; }
.er-join { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; }
.er-join .input { min-width: 0; flex: 1; }
.er-crew { display: flex; flex-direction: column; gap: 6px; }
.er-pl { display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-radius: var(--r-sm); background: var(--surface-2); }
.er-pl b { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.er-pl small { color: var(--muted); }
.er-qr { display: flex; flex-direction: column; gap: 8px; align-items: stretch; }
.er-qr .qr-box { align-self: center; }
.er-hud { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; position: sticky; top: calc(var(--safe-t) + 56px); z-index: 5; background: var(--bg); padding: 4px 0; }
.er-clock { display: flex; align-items: center; gap: 6px; font-variant-numeric: tabular-nums; font-size: 22px; padding: 4px 10px; border-radius: var(--r-sm); background: var(--p-navy); color: var(--p-cream); }
.er-clock svg { width: 18px; height: 18px; }
.er-clock.warn { background: var(--p-red); animation: er-pulse 1s infinite; }
@keyframes er-pulse { 50% { opacity: .75; } }
.er-vote { border: 2px solid var(--p-red); border-radius: var(--r); padding: 10px 12px; background: var(--bad-soft); display: flex; flex-direction: column; gap: 6px; }
.er-vote p { margin: 0; font-size: 13px; }
.er-vbtns { display: flex; flex-wrap: wrap; gap: 6px; }
.er-room { display: flex; flex-direction: column; gap: 8px; }
.er-rh { display: flex; gap: 10px; align-items: center; }
.er-rh b { display: block; font-size: 17px; } .er-rh small { color: var(--muted); }
.er-walking, .er-stuck { padding: 14px; border-radius: var(--r); background: var(--surface-2); text-align: center; color: var(--ink-2); }
.er-stuck.scr { background: color-mix(in srgb, var(--p-purple) 18%, var(--surface)); }
.er-objs { display: flex; flex-direction: column; gap: 6px; }
.er-obj { border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); overflow: hidden; }
.er-obj.open { border-color: var(--line-2); }
.er-obj.done .er-oh b { color: var(--muted); }
.er-oh { display: flex; align-items: center; gap: 8px; width: 100%; padding: 10px 12px; background: none; border: 0; font: inherit; color: var(--ink); cursor: pointer; text-align: left; min-height: 44px; }
.er-oh b { flex: 1; font-weight: 600; min-width: 0; }
.er-ok { color: var(--ok); font-weight: 600; }
@keyframes er-pop { from { transform: scale(.3); } }
.er-chev { width: 16px; height: 16px; color: var(--muted); transition: transform .2s; }
.er-obj.open .er-chev { transform: rotate(180deg); }
.er-ob { padding: 0 12px 12px; display: flex; flex-direction: column; gap: 8px; }
.er-paper { background: var(--p-paper); color: var(--ill-ink); border-radius: var(--r-sm); padding: 10px 12px; font-family: "Bradley Hand", "Segoe Print", "Comic Sans MS", cursive; border: 1px solid var(--p-wood); }
.er-paper small { display: block; font-family: var(--font); font-size: 11px; opacity: .7; margin-bottom: 4px; }
.er-paper p { margin: 0; font-size: 17px; line-height: 1.35; }
.er-paper.blank { font-family: var(--font); font-size: 13px; color: var(--muted); background: var(--surface-2); border-style: dashed; }
.er-paper.uv { background: var(--p-navy); color: var(--p-cream); border-color: var(--p-purple); text-shadow: 0 0 8px var(--p-purple); }
.er-frag { font-size: 44px; font-weight: 800; text-align: center; font-family: var(--mono); }
.er-pad { display: flex; flex-direction: column; gap: 8px; align-items: center; }
.er-pad.off, .er-fuse.off, .er-console.off { opacity: .45; pointer-events: none; }
.er-lcd { display: flex; gap: 6px; padding: 8px 14px; border-radius: var(--r-sm); background: var(--p-navy); color: var(--p-green); font-family: var(--mono); font-size: 26px; letter-spacing: 2px; }
.er-keys { display: grid; grid-template-columns: repeat(3, 64px); gap: 6px; }
.er-key { height: 48px; border-radius: var(--r-sm); border: 1px solid var(--line-2); background: var(--surface-2); color: var(--ink); font: 600 20px var(--font); cursor: pointer; }
.er-key:active { transform: scale(.95); }
.er-key.ok { background: var(--ink); color: var(--surface); }
.er-fuse { display: flex; flex-direction: column; gap: 8px; }
.er-swrow, .er-drow { display: flex; align-items: center; gap: 6px; }
.er-swrow > small, .er-drow > small { width: 38px; color: var(--muted); font-size: 12px; }
.er-sw { position: relative; width: 48px; height: 56px; border-radius: var(--r-sm); border: 2px solid var(--ill-ink); background: var(--p-navy); cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; padding: 4px 0; }
.er-sw i { display: block; width: 18px; height: 22px; border-radius: 4px; background: var(--p-red); transition: transform .15s, background .15s; transform: translateY(18px); }
.er-sw.on i { background: var(--p-green); transform: translateY(0); }
.er-sw small { position: absolute; bottom: 1px; font-size: 9px; color: var(--p-yellow); }
.er-sw:disabled { cursor: not-allowed; opacity: .8; }
.er-diag { display: flex; flex-direction: column; gap: 6px; background: var(--p-navy); color: var(--p-cream); padding: 10px; border-radius: var(--r-sm); }
.er-diag .er-note { color: var(--p-cream); opacity: .8; }
.er-diag .er-drow > small, .er-diag > small { color: var(--p-cream); opacity: .7; }
.er-screen { background: var(--p-navy); color: var(--p-cream); padding: 10px; border-radius: var(--r-sm); display: flex; flex-direction: column; gap: 8px; }
.er-screen > small { opacity: .75; }
.er-seq { display: flex; flex-wrap: wrap; gap: 8px; }
.er-step { display: flex; flex-direction: column; align-items: center; gap: 2px; min-width: 48px; }
.er-step small { font-size: 10px; opacity: .8; }
.er-console { display: flex; flex-direction: column; gap: 8px; }
.er-prog { display: flex; gap: 4px; align-items: center; }
.er-prog i { width: 16px; height: 8px; border-radius: 4px; background: var(--surface-3); }
.er-prog i.on { background: var(--ok); }
.er-prog small { margin-left: auto; font-weight: 700; color: var(--warn); }
.er-btns { display: grid; grid-template-columns: repeat(auto-fill, minmax(72px, 1fr)); gap: 6px; }
.er-sync { display: flex; flex-direction: column; gap: 8px; }
.er-lever { height: 72px; border-radius: var(--r); border: 2px solid var(--ill-ink); background: var(--p-orange); color: var(--ill-ink); font: 700 16px var(--font); cursor: pointer; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.er-lever.on { background: var(--p-green); transform: translateY(3px); }
.er-lever:disabled { opacity: .5; }
.er-holds { display: flex; flex-wrap: wrap; gap: 6px; font-size: 12px; }
.er-holds span { padding: 3px 8px; border-radius: 99px; background: var(--surface-2); color: var(--muted); }
.er-holds span.on { background: var(--ok-soft); color: var(--ok); font-weight: 600; }
.er-bar { height: 8px; border-radius: 4px; background: var(--surface-3); overflow: hidden; }
.er-bar i { display: block; height: 100%; background: var(--ok); transition: width .25s linear; }
.er-tool { display: flex; gap: 10px; align-items: flex-start; }
.er-tool small { display: block; color: var(--muted); font-size: 12px; line-height: 1.4; }
.er-sab { border-color: var(--p-red); }
.er-sabs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.er-sabs .btn { height: auto; padding: 8px; align-items: flex-start; justify-content: flex-start; text-align: left; gap: 8px; white-space: normal; }
.er-sabs small { display: block; font-weight: 400; color: var(--muted); font-size: 11px; line-height: 1.3; }
.er-log { display: flex; flex-direction: column; gap: 2px; font-size: 12px; color: var(--muted); }
.er-overlay { position: fixed; inset: 0; z-index: 60; background: rgba(10, 10, 11, .55); display: grid; place-items: center; padding: 16px; }
.er-card { max-width: 380px; width: 100%; background: var(--surface); border-radius: var(--r); padding: 20px; text-align: center; display: flex; flex-direction: column; gap: 10px; border: 2px solid var(--line-2); }
.er-card.sab { border-color: var(--p-red); }
.er-card h2 { margin: 0; } .er-card p { margin: 0; line-height: 1.5; }
.er-dark { position: fixed; inset: 0; z-index: 50; pointer-events: none; --x: 50vw; --y: 50vh; background: radial-gradient(circle at var(--x) var(--y), transparent 0, transparent 70px, rgba(4, 4, 8, .97) 120px); }
.er-dark[hidden] { display: none; }
@media (max-width: 380px) { .er-keys { grid-template-columns: repeat(3, 58px); } .er-sw { width: 42px; } .er-dc { width: 34px; } .er-sabs { grid-template-columns: 1fr; } }
.er-ic { width: 18px; height: 18px; flex: none; vertical-align: -3px; }
.er-ava { width: 30px; height: 30px; flex: none; border-radius: 50%; display: grid; place-items: center; background: var(--sc); color: var(--p-paper); font-weight: 800; font-size: 14px; border: 2px solid var(--ill-ink); }
.er-tag { display: inline-flex; align-items: center; gap: 5px; margin-right: 6px; font-weight: 600; white-space: nowrap; }
.er-tag i { width: 10px; height: 10px; border-radius: 50%; background: var(--sc); border: 1.5px solid var(--ill-ink); }
.er-tn { display: inline-flex; align-items: center; gap: 4px; font-weight: 600; }
.er-tn .er-ic { width: 15px; height: 15px; }
.er-toast { display: inline-flex; align-items: center; gap: 8px; }
.er-logl { display: flex; align-items: center; gap: 6px; }
.er-logl .er-ic { width: 14px; height: 14px; }
.er-locks { display: flex; align-items: center; gap: 5px; flex: 1; color: var(--muted); font-size: 14px; }
.er-locks b { color: var(--ink); font-variant-numeric: tabular-nums; }
.er-pips { display: flex; gap: 3px; min-width: 0; }
.er-pips i { width: 7px; height: 14px; border-radius: 2px; background: var(--surface-2); border: 1.5px solid var(--ill-ink); }
.er-pips i.on { background: var(--ok); }
.er-hold { display: inline-flex; align-items: center; gap: 6px; }
@media (max-width: 440px) { .er-meetbtn .er-lbl { display: none; } .er-hud .er-meetbtn .er-ic { margin-right: 0; } .er-meetbtn { padding-left: 12px; padding-right: 12px; } }
.er-hud .btn .er-ic, .er-vote b .er-ic, .er-sec h3 .er-ic { margin-right: 4px; }
.er-sec h3 { display: flex; align-items: center; }
.er-vote > b { display: flex; align-items: center; gap: 6px; }
.er-rolebtn { padding-left: 10px; padding-right: 10px; }
.er-hud { flex-wrap: nowrap; }
.er-locks { min-width: 0; overflow: hidden; }
/* floor plan */
.er-map { width: 100%; margin: 0 auto; }
.er-plan { display: block; width: 100%; height: auto; user-select: none; -webkit-user-select: none; font-family: var(--font); }
.er-ground { fill: var(--p-navy); }
.er-plan .pf-wood { fill: color-mix(in srgb, var(--p-wood) 55%, var(--p-paper)); }
.er-plan .pf-tile { fill: var(--p-paper); } .er-plan .pf-tile2 { fill: color-mix(in srgb, var(--p-teal) 14%, var(--p-paper)); }
.er-plan .pf-stone { fill: color-mix(in srgb, var(--ill-ink) 10%, var(--p-cream)); }
.er-plan .pl { fill: none; stroke: var(--ill-ink); stroke-opacity: .13; stroke-width: 1; }
.er-furn * { stroke: var(--ill-ink); stroke-width: 1.2; stroke-linejoin: round; }
.er-furn .f-wood { fill: var(--p-wood); } .er-furn .f-dark, .er-furn .f-dark * { fill: var(--p-wood-d); }
.er-furn .f-metal, .er-furn .f-metal * { fill: color-mix(in srgb, var(--p-navy) 70%, var(--p-paper)); }
.er-furn .f-stone { fill: color-mix(in srgb, var(--ill-ink) 20%, var(--p-cream)); }
.er-furn .f-paper { fill: var(--p-paper); } .er-furn .f-rug { fill: color-mix(in srgb, var(--p-red) 40%, var(--p-cream)); }
.er-furn .f-red { fill: var(--p-red); } .er-furn .f-blue { fill: var(--p-blue); } .er-furn .f-purple { fill: var(--p-purple); }
.er-furn .f-teal, .er-furn .f-teal * { fill: var(--p-teal); } .er-furn .f-yellow, .er-furn .f-yellow * { fill: var(--p-yellow); }
.er-furn .f-green, .er-furn .f-green * { fill: var(--p-green); } .er-furn .f-green-d * { fill: var(--p-felt); stroke: none; }
.er-furn .f-line, .er-furn .f-books, .er-furn .f-arrow { fill: none; stroke-width: 1; stroke-opacity: .55; }
.er-furn .f-pipe { fill: none; stroke: var(--p-wood-d); stroke-width: 4; stroke-linecap: round; }
.er-furn .f-led { fill: none; stroke: var(--p-green); stroke-width: 2; stroke-linecap: round; }
.er-furn .f-beam { fill: none; stroke: var(--p-wood-d); stroke-width: 5; stroke-opacity: .35; }
.er-fog { fill: var(--p-navy); opacity: 0; transition: opacity .6s; pointer-events: none; }
.er-fog.on { opacity: .55; }
.er-wall { stroke: var(--ill-ink); stroke-width: 4.5; stroke-linecap: square; }
.er-wall.out { stroke-width: 6.5; }
.er-d .leaf { fill: none; stroke: var(--ill-ink); stroke-width: 1.4; }
.er-d .leaf path { stroke-dasharray: 2 2.5; stroke-width: 1; }
.er-d .bar rect { fill: var(--p-red); stroke: var(--ill-ink); stroke-width: 1.2; }
.er-d .bar circle { fill: var(--p-paper); stroke: var(--ill-ink); stroke-width: 1.2; }
.er-d .bar .er-nic { color: var(--p-red); }
.er-d.open .bar, .er-d.shut .leaf, .er-d.jam .leaf { display: none; }
.er-d.jam .bar rect { fill: var(--p-orange); } .er-d.jam .bar { animation: er-pulse .6s infinite; }
.er-d.exit.open .leaf { stroke: var(--p-green); }
.er-sign rect { fill: var(--ok); stroke: var(--ill-ink); stroke-width: 1; }
.er-sign text { fill: var(--p-paper); font-size: 6.5px; font-weight: 800; text-anchor: middle; letter-spacing: .5px; }
.er-nic { fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; overflow: visible; }
.er-lbl { color: var(--ill-ink); pointer-events: none; }
.er-lbl text { fill: var(--ill-ink); font-size: 8.5px; font-weight: 700; paint-order: stroke; stroke: var(--p-paper); stroke-width: 2.5px; stroke-linejoin: round; }
.er-hl { fill: none; stroke: transparent; stroke-width: 3; pointer-events: none; transition: stroke .2s; }
.er-hl.here { stroke: var(--p-yellow); }
.er-hl.near { stroke: var(--p-yellow); stroke-opacity: .7; stroke-dasharray: 5 4; stroke-width: 2; }
.er-hl.scr { stroke: var(--p-purple); animation: er-pulse .8s infinite; }
.er-hit { fill: transparent; cursor: pointer; }
.er-mk { cursor: pointer; color: var(--ill-ink); }
.er-mk circle { fill: var(--p-paper); stroke: var(--ill-ink); stroke-width: 1.4; }
.er-mk.on circle { fill: var(--p-yellow); }
.er-mk.done { opacity: .55; }
.er-mk .er-mk-w { stroke-width: 1; }
.er-mk:hover circle { stroke-width: 2.2; }
.er-tok { transition: transform .85s var(--ease); pointer-events: none; }
.er-tok circle { fill: var(--sc); stroke: var(--ill-ink); stroke-width: 1.8; }
.er-tok text { fill: var(--p-paper); font-size: 10px; font-weight: 800; text-anchor: middle; }
.er-tok.me circle { stroke: var(--p-yellow); stroke-width: 3; }
.er-tok.walk .er-tok-in { animation: er-bob .3s infinite alternate; }
@keyframes er-bob { to { transform: translateY(-2.5px); } }
.er-tok.gone { opacity: .2; }
.er-tok.caught circle { fill: var(--muted); }
.er-tok.frozen circle { stroke: var(--p-blue); stroke-width: 3.5; }
/* room view */
.er-ri { width: 40px; height: 40px; border-radius: var(--r-sm); background: var(--surface-2); display: grid; place-items: center; }
.er-ri .er-ic { width: 24px; height: 24px; }
.er-oi { display: grid; place-items: center; width: 30px; height: 30px; border-radius: var(--r-sm); background: var(--surface-2); }
.er-ws { display: flex; gap: 3px; }
.er-watch { width: 20px; height: 20px; border-radius: 50%; background: var(--sc); color: var(--p-paper); font-size: 10px; font-weight: 800; display: grid; place-items: center; border: 1.5px solid var(--ill-ink); animation: er-pop .25s var(--ease); }
.er-walking, .er-stuck { display: flex; align-items: center; justify-content: center; gap: 8px; }
.er-walking .er-ic { animation: er-bob .3s infinite alternate; }
.er-exitbtn .er-ic { width: 15px; height: 15px; }
.er-role-ico { display: grid; place-items: center; }
.er-role-ico .er-ic { width: 64px; height: 64px; stroke-width: 1.4; }
.er-card.sab .er-role-ico { color: var(--p-red); }
.er-g { width: 24px; height: 24px; fill: currentColor; stroke: var(--ill-ink); stroke-width: 1.3; stroke-linejoin: round; }
.er-g.big { width: 32px; height: 32px; }
.er-g .er-gc { fill: var(--p-yellow); }
.er-gb { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 10px 4px 8px; border-radius: var(--r-sm); border: 2px solid var(--ill-ink); background: var(--p-paper); cursor: pointer; }
.er-gb small { font-size: 11px; color: var(--ill-ink); }
.er-gb:active { transform: scale(.94); }
.er-dc { display: flex; flex-direction: column; align-items: center; gap: 2px; width: 40px; }
.er-dc small { font-size: 10px; font-weight: 700; color: var(--p-yellow); }
.er-legend { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; padding: 8px 10px; border-radius: var(--r-sm); background: var(--p-navy); color: var(--p-cream); font-size: 13px; font-weight: 600; }
.er-legend span { display: inline-flex; align-items: center; gap: 4px; }
.er-legend .er-g { width: 20px; height: 20px; }
.er-others { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 13px; color: var(--muted); }
.er-tool > span { display: grid; place-items: center; width: 34px; height: 34px; border-radius: var(--r-sm); background: var(--surface-2); }
.er-tool > span .er-ic { width: 22px; height: 22px; }
.er-sabs .btn > .er-ic { width: 22px; height: 22px; margin-top: 2px; }
.er-lever { display: flex; align-items: center; justify-content: center; gap: 10px; }
.er-lever .er-ic { width: 26px; height: 26px; }
.er-paper small .er-ic { width: 12px; height: 12px; margin-right: 3px; }
.er-prog small { display: inline-flex; align-items: center; gap: 3px; }
.er-prog small .er-ic { width: 13px; height: 13px; }
.er-riddle { display: flex; flex-direction: column; gap: 8px; }
.er-riddle.off { opacity: .45; pointer-events: none; }
.er-ansrow { display: flex; gap: 8px; }
.er-ansrow .input { flex: 1; min-width: 0; margin: 0; }
`;
  }
})();
