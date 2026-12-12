/* Moorddoku: murder deduction puzzle on the floor plan of a country house.
   Rules: every row and every column contains exactly one person. Furniture either blocks
   (table, plant, cabinet) or can be stood on (chair, rug). The murderer is the only
   suspect in the same room as the victim.
   Look: flat illustration. Each room has its own floor, walls are thick,
   furniture and portraits are small drawings with a dark outline. */
(function () {
  const T = App.T;
  const EN = App.lang !== 'nl';
  // every name has a different first letter: that letter is shown on the tile on the board
  const NAMES = ['Anna', 'Bram', 'Cato', 'Daan', 'Eva', 'Floor', 'Gijs', 'Hugo', 'Iris', 'Jesse', 'Kees', 'Lotte', 'Mila', 'Noor', 'Otto', 'Pien', 'Ruben', 'Sanne', 'Tess', 'Wout'];
  const VICTIMS = ['Victor', 'Vera', 'Valentijn', 'Vivian', 'Vincent', 'Veerle', 'Valerie', 'Volkert', 'Vita', 'Vos'];
  const ROOMS = ['Keuken', 'Bibliotheek', 'Salon', 'Hal', 'Serre', 'Eetkamer', 'Studeerkamer', 'Wijnkelder', 'Biljartkamer', 'Balzaal',
    'Zolder', 'Kapel', 'Muziekkamer', 'Badkamer', 'Kinderkamer', 'Rookkamer', 'Bijkeuken', 'Wapenkamer', 'Orangerie', 'Galerij', 'Torenkamer', 'Theekamer', 'Washok', 'Atelier'];
  // each room always has the same floor; [class, colour for the label in the clues]
  const FLOOR = {
    Keuken: ['checker', '#E3A28E'], Bibliotheek: ['darkwood', '#C99560'], Salon: ['wood', '#E7C595'],
    Hal: ['tiles', '#F3E1A9'], Serre: ['garden', '#A9D4B5'], Eetkamer: ['parquet', '#DDB582'],
    Studeerkamer: ['carpet', '#AFC1DA'], Wijnkelder: ['stone', '#CFC2B2'], Biljartkamer: ['mint', '#B9DDD7'],
    Balzaal: ['marble', '#DCCFEA'],
    Zolder: ['herring', '#D9B98C'], Kapel: ['stone', '#D5CBBE'], Muziekkamer: ['plum', '#D7B4CF'], Badkamer: ['azure', '#A8CCE8'],
    Kinderkamer: ['carpet', '#BFD0E6'], Rookkamer: ['darkwood', '#C49A6C'], Bijkeuken: ['checker', '#EAB5A3'], Wapenkamer: ['stone', '#C9BBA8'],
    Orangerie: ['garden', '#B6DCC0'], Galerij: ['marble', '#E2D7EE'], Torenkamer: ['herring', '#E0C49A'], Theekamer: ['mint', '#C3E4DE'],
    Washok: ['azure', '#B4D5EE'], Atelier: ['plum', '#DFC0D8'],
  };
  const LET = 'ABCDEFGH';
  /* English display. Names and rooms stay Dutch internally (keys for appearance and floor);
     the English names share the first letter, so the tile on the board is correct in both languages. */
  const NAME_EN = { Bram: 'Ben', Cato: 'Chloe', Daan: 'Dan', Floor: 'Flora', Gijs: 'George', Jesse: 'Jack', Kees: 'Keith', Lotte: 'Lucy',
    Noor: 'Nora', Otto: 'Oscar', Pien: 'Poppy', Sanne: 'Sophie', Wout: 'Will', Valentijn: 'Valentine', Veerle: 'Violet', Volkert: 'Vernon', Vos: 'Vaughn' };
  const ROOM_EN = { Keuken: 'Kitchen', Bibliotheek: 'Library', Salon: 'Drawing room', Hal: 'Hall', Serre: 'Conservatory', Eetkamer: 'Dining room',
    Studeerkamer: 'Study', Wijnkelder: 'Wine cellar', Biljartkamer: 'Billiard room', Balzaal: 'Ballroom', Zolder: 'Attic', Kapel: 'Chapel',
    Muziekkamer: 'Music room', Badkamer: 'Bathroom', Kinderkamer: 'Nursery', Rookkamer: 'Smoking room', Bijkeuken: 'Scullery', Wapenkamer: 'Armoury',
    Orangerie: 'Orangery', Galerij: 'Gallery', Torenkamer: 'Tower room', Theekamer: 'Tea room', Washok: 'Laundry room', Atelier: 'Studio' };
  const nm = (name) => (EN ? NAME_EN[name] || name : name);
  const rn = (room) => (EN ? ROOM_EN[room] || room : room);
  const floorOf = (name) => FLOOR[name] || ['wood', '#E7C595'];

  /* ---------- characters: flat faceless portraits, each with its own silhouette ---------- */
  const INK = '#231F2A';
  const LOOK = {
    Anna: { bg: '#D6453D', shirt: '#F6EBD3', skin: '#F1C7A5', hair: '#5A3522', style: 'long' },
    Bram: { bg: '#3A78C9', shirt: '#22324F', skin: '#D9A27A', hair: '#2B2420', style: 'beard' },
    Cato: { bg: '#F2C641', shirt: '#2E9C9A', skin: '#A86B47', hair: '#1E1A1A', style: 'bun' },
    Daan: { bg: '#4E9F5E', shirt: '#F6EBD3', skin: '#F5D5BC', hair: '#C7782E', style: 'glasses' },
    Eva: { bg: '#E0679A', shirt: '#22324F', skin: '#E8B48E', hair: '#E3B85C', style: 'bob' },
    Floor: { bg: '#2E9C9A', shirt: '#F2C641', skin: '#8C5538', hair: '#1E1A1A', style: 'curly' },
    Gijs: { bg: '#EE8E33', shirt: '#7B5CC8', skin: '#F1C7A5', hair: '#8A5A35', style: 'mustache' },
    Hugo: { bg: '#7B5CC8', shirt: '#F6EBD3', skin: '#C68B62', hair: '#B5B5B5', style: 'bald' },
    Iris: { bg: '#2E9C9A', shirt: '#F6EBD3', skin: '#F1C7A5', hair: '#C7782E', style: 'long' },
    Jesse: { bg: '#D6453D', shirt: '#22324F', skin: '#8C5538', hair: '#1E1A1A', style: 'short' },
    Kees: { bg: '#F2C641', shirt: '#3A78C9', skin: '#F5D5BC', hair: '#D8D2C4', style: 'mustache' },
    Lotte: { bg: '#7B5CC8', shirt: '#F2C641', skin: '#E8B48E', hair: '#5A3522', style: 'bun' },
    Mila: { bg: '#4E9F5E', shirt: '#E0679A', skin: '#C68B62', hair: '#2B2420', style: 'curly' },
    Noor: { bg: '#E0679A', shirt: '#F6EBD3', skin: '#F1C7A5', hair: '#1E1A1A', style: 'bob' },
    Otto: { bg: '#3A78C9', shirt: '#EE8E33', skin: '#D9A27A', hair: '#8A5A35', style: 'beard' },
    Pien: { bg: '#EE8E33', shirt: '#2E9C9A', skin: '#F5D5BC', hair: '#E3B85C', style: 'long' },
    Ruben: { bg: '#22324F', shirt: '#F6EBD3', skin: '#A86B47', hair: '#1E1A1A', style: 'glasses' },
    Sanne: { bg: '#A9D4B5', shirt: '#D6453D', skin: '#F1C7A5', hair: '#8A5A35', style: 'bob' },
    Tess: { bg: '#F6EBD3', shirt: '#7B5CC8', skin: '#8C5538', hair: '#2B2420', style: 'bun' },
    Wout: { bg: '#C8643B', shirt: '#4E9F5E', skin: '#F1C7A5', hair: '#E3B85C', style: 'short' },
  };
  const VICTIM_STYLE = { Victor: 'mustache', Vera: 'bob', Valentijn: 'short', Vivian: 'long', Vincent: 'bald', Veerle: 'bun', Valerie: 'curly', Volkert: 'beard', Vita: 'long', Vos: 'glasses' };
  const look = (name, victim) => victim
    ? { bg: '#ECE6DA', shirt: '#9B948A', skin: '#DCD6CC', hair: '#8F887F', style: VICTIM_STYLE[name] || 'short', victim: true }
    : LOOK[name] || Object.values(LOOK)[(App.hash('look:' + name) >>> 0) % Object.keys(LOOK).length]; // names of your own (Make) get one of the looks
  /** Portrait in viewBox 0 0 40 40: background, shoulders, head and hair. */
  function portrait(lk) {
    const s = `stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"`;
    const hair = (d) => `<path d="${d}" fill="${lk.hair}" ${s}/>`;
    const back = {
      long: hair('M11.5 17c0-7 3.5-10.5 8.5-10.5S28.5 10 28.5 17v13h-17z'),
      bob: hair('M11.5 18c0-7.5 3.5-11 8.5-11s8.5 3.5 8.5 11v6h-17z'),
      curly: `<g fill="${lk.hair}" ${s}><circle cx="13" cy="14" r="4"/><circle cx="27" cy="14" r="4"/><circle cx="12.5" cy="20" r="3.6"/><circle cx="27.5" cy="20" r="3.6"/></g>`,
    }[lk.style] || '';
    const front = {
      short: hair('M13 16.5c0-6 3-8.5 7-8.5s7 2.5 7 8.5c-2-2.5-4.5-3.5-7-3.5s-5 1-7 3.5z'),
      beard: hair('M13 16.5c0-6 3-8.5 7-8.5s7 2.5 7 8.5c-2-2.5-4.5-3.5-7-3.5s-5 1-7 3.5z') + hair('M13.2 18.5c.5 5 3 7.5 6.8 7.5s6.3-2.5 6.8-7.5c-1.5 2-3.8 2.6-6.8 2.6s-5.3-.6-6.8-2.6z'),
      mustache: hair('M13 16.5c0-6 3-8.5 7-8.5s7 2.5 7 8.5c-2-2.5-4.5-3.5-7-3.5s-5 1-7 3.5z') + hair('M15.5 21.3c1.6-1.4 3-1.5 4.5-.5 1.5-1 2.9-.9 4.5.5-1.6.8-3 .9-4.5.2-1.5.7-2.9.6-4.5-.2z'),
      glasses: hair('M13 16.5c0-6 3-8.5 7-8.5s7 2.5 7 8.5c-2-2.5-4.5-3.5-7-3.5s-5 1-7 3.5z') + `<g fill="rgba(255,255,255,.55)" ${s}><circle cx="16.6" cy="18" r="2.3"/><circle cx="23.4" cy="18" r="2.3"/></g><path d="M18.9 18h2.2" ${s}/>`,
      bun: `<circle cx="20" cy="6.8" r="3.4" fill="${lk.hair}" ${s}/>` + hair('M13 17c0-6 3-9 7-9s7 3 7 9c-1.5-3-4-4.5-7-4.5S14.5 14 13 17z'),
      long: hair('M13 17c0-6 3-9 7-9s7 3 7 9c-3-1-5-3-6.5-5.5C19 14 16 16 13 17z'),
      bob: hair('M12.8 18c0-6.5 3.2-9.5 7.2-9.5s7.2 3 7.2 9.5c-2.5-1-4.5-2.8-5.5-5-1.8 2.6-5 4.3-8.9 5z'),
      curly: `<g fill="${lk.hair}" ${s}><circle cx="15" cy="10.5" r="3.6"/><circle cx="20" cy="8.6" r="3.8"/><circle cx="25" cy="10.5" r="3.6"/></g>`,
      bald: `<path d="M13.3 15.5c-1.4 1-1.6 4.2-.2 5.4M26.7 15.5c1.4 1 1.6 4.2.2 5.4" stroke="${lk.hair}" stroke-width="3" stroke-linecap="round" fill="none"/>` + `<g fill="rgba(255,255,255,.55)" ${s}><circle cx="16.6" cy="18" r="2.3"/><circle cx="23.4" cy="18" r="2.3"/></g><path d="M18.9 18h2.2" ${s}/>`,
    }[lk.style] || '';
    return `<rect x="0" y="0" width="40" height="40" fill="${lk.bg}"/>` +
      (lk.victim ? '' : `<path d="M0 40V30l40-14v24z" fill="rgba(255,255,255,.12)"/>`) + back +
      `<path d="M7 41c0-8 5.5-12.5 13-12.5S33 33 33 41z" fill="${lk.shirt}" ${s}/>` +
      `<path d="M17 23h6v6.5c-1 1-2 1.4-3 1.4s-2-.4-3-1.4z" fill="${lk.skin}" ${s}/>` +
      `<ellipse cx="20" cy="17.5" rx="7" ry="8" fill="${lk.skin}" ${s}/>` + front;
  }

  /* ---------- furniture, drawn from above (viewBox 0 0 40 40) ---------- */
  const st = `stroke="${INK}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"`;
  const FURN = {
    chair: { stand: true, de: 'een stoel', on: ['zat op een stoel', 'werd gevonden op een stoel'], en: 'a chair', onEn: ['was sitting on a chair', 'was found on a chair'], art: `<rect x="7" y="7" width="26" height="27" rx="5" fill="#F3E6C8" ${st}/><rect x="7" y="7" width="26" height="8" rx="4" fill="#E9D6AE" ${st}/><rect x="7" y="13" width="6" height="21" rx="3" fill="#E9D6AE" ${st}/><rect x="27" y="13" width="6" height="21" rx="3" fill="#E9D6AE" ${st}/><path d="M15 19h10" stroke="rgba(35,31,42,.25)" stroke-width="1.4" stroke-linecap="round"/>` },
    rug: { stand: true, de: 'een tapijt', on: ['stond op een tapijt', 'werd gevonden op een tapijt'], en: 'a rug', onEn: ['was standing on a rug', 'was found on a rug'], art: `<rect x="5" y="7" width="30" height="26" rx="1.5" fill="#B9483F" ${st}/><rect x="8.5" y="10.5" width="23" height="19" fill="none" stroke="#F3D9A4" stroke-width="1.4" stroke-dasharray="2.2 1.6"/><path d="M20 13.5l5.5 6.5-5.5 6.5-5.5-6.5z" fill="#F2C641" ${st}/><path d="M7 7V4.5M11 7V4.5M15 7V4.5M19 7V4.5M23 7V4.5M27 7V4.5M31 7V4.5M7 33v2.5M11 33v2.5M15 33v2.5M19 33v2.5M23 33v2.5M27 33v2.5M31 33v2.5" stroke="${INK}" stroke-width="1.2" stroke-linecap="round"/>` },
    table: { stand: false, de: 'een tafel', en: 'a table', art: `<circle cx="20" cy="20.5" r="15" fill="#E2B77A" ${st}/><circle cx="20" cy="20.5" r="11" fill="none" stroke="rgba(122,78,36,.35)" stroke-width="1.3"/><path d="M11 17c3-1 5-1 7 0M23 26c3 1 5 0 6.5-1.5" stroke="rgba(122,78,36,.35)" stroke-width="1.2" stroke-linecap="round" fill="none"/><circle cx="20" cy="20.5" r="5" fill="#F6EBD3" ${st}/><g fill="#E0679A" ${st} stroke-width="1.2"><circle cx="18.2" cy="19.2" r="1.9"/><circle cx="21.9" cy="19.4" r="1.9"/><circle cx="20" cy="22.3" r="1.9"/></g>` },
    plant: { stand: false, de: 'een plant', en: 'a plant', art: `<g fill="#9CC9B0" ${st}><path d="M20 22C16 16 9.5 14 5 15c3 1.5 7 4 10 8z"/><path d="M20 22c4-6 10.5-8 15-7-3 1.5-7 4-10 8z"/><path d="M20 22c-3.5-6-3-12.5 0-17 3 4.5 3.5 11 0 17z"/><path d="M20 22c-5-4-10-10-9.5-15 3.5 2.5 7 8 9.5 15z"/><path d="M20 22c5-4 10-10 9.5-15-3.5 2.5-7 8-9.5 15z"/></g><path d="M11.5 23h17l-2.2 12h-12.6z" fill="#C8643B" ${st}/><rect x="10.5" y="21" width="19" height="4" rx="1.2" fill="#DE7C52" ${st}/>` },
    bookcase: { stand: false, de: 'een kast', en: 'a bookcase', art: `<rect x="5" y="5" width="30" height="30" rx="1.5" fill="#8A5A35" ${st}/><rect x="8" y="8" width="24" height="10.5" fill="#5E3B22"/><rect x="8" y="21.5" width="24" height="10.5" fill="#5E3B22"/><g ${st} stroke-width="1.1"><rect x="9" y="9.5" width="3" height="9" fill="#D6453D"/><rect x="12" y="10.5" width="3" height="8" fill="#F6EBD3"/><rect x="15" y="9.5" width="2.6" height="9" fill="#3A78C9"/><rect x="17.6" y="11" width="3" height="7.5" fill="#F2C641"/><rect x="24" y="10" width="3" height="8.5" fill="#4E9F5E"/><rect x="27" y="9.5" width="3" height="9" fill="#F6EBD3"/><rect x="9" y="23" width="3" height="9" fill="#F2C641"/><rect x="12" y="23.5" width="3" height="8.5" fill="#4E9F5E"/><rect x="18" y="22.5" width="3" height="9.5" fill="#D6453D"/><rect x="21" y="23.5" width="3" height="8.5" fill="#F6EBD3"/><rect x="24" y="22.5" width="3" height="9.5" fill="#3A78C9"/></g><path d="M8 18.5h24M8 32h24" ${st}/>` },
    piano: { stand: false, de: 'een piano', en: 'a piano', art: `<rect x="5" y="6" width="30" height="28" rx="2" fill="#2B2420" ${st}/><path d="M9 10h22" stroke="rgba(255,255,255,.25)" stroke-width="1.6" stroke-linecap="round"/><rect x="7" y="23" width="26" height="9" fill="#F6EBD3" ${st} stroke-width="1.3"/><g fill="${INK}"><rect x="10" y="23" width="2" height="5"/><rect x="14" y="23" width="2" height="5"/><rect x="20" y="23" width="2" height="5"/><rect x="24" y="23" width="2" height="5"/><rect x="28" y="23" width="2" height="5"/></g><path d="M13 23v9M17.5 23v9M22.5 23v9M27 23v9" stroke="${INK}" stroke-width=".9"/><circle cx="14" cy="16" r="2.2" fill="#F2C641" ${st} stroke-width="1.2"/>` },
    sofa: { stand: true, de: 'een bank', on: ['zat op een bank', 'werd gevonden op een bank'], en: 'a sofa', onEn: ['was sitting on a sofa', 'was found on a sofa'], art: `<rect x="3.5" y="9" width="33" height="24" rx="5" fill="#9C7FD6" ${st}/><rect x="3.5" y="9" width="33" height="7" rx="3.5" fill="#7B5CC8" ${st}/><rect x="3.5" y="14" width="6" height="19" rx="3" fill="#7B5CC8" ${st}/><rect x="30.5" y="14" width="6" height="19" rx="3" fill="#7B5CC8" ${st}/><path d="M20 17v14" stroke="${INK}" stroke-width="1.4"/><path d="M13 21h3M24 21h3" stroke="rgba(255,255,255,.35)" stroke-width="1.6" stroke-linecap="round"/>` },
  };
  const LEVELS = {
    easy: { n: 5, rooms: 4, min: 0, label: T('Easy', 'Makkelijk') },
    normal: { n: 6, rooms: 5, min: 0.55, label: T('Normal', 'Normaal') },
    hard: { n: 7, rooms: 6, min: 1, label: T('Hard', 'Moeilijk') },
    xl: { n: 8, rooms: 7, min: 1, label: T('Manor', 'Landhuis') },
  };
  const BLOCK = { easy: ['table', 'plant', 'bookcase'], normal: ['table', 'plant', 'bookcase', 'piano'], hard: ['table', 'plant', 'bookcase', 'piano'], xl: ['table', 'plant', 'bookcase', 'piano'] };
  const STAND = { easy: ['chair', 'rug'], normal: ['chair', 'rug'], hard: ['chair', 'rug', 'sofa'], xl: ['chair', 'rug', 'sofa'] };

  /* ---------- stories: each case gets its own short story (gives away no place or murderer) ---------- */
  const OCCASION = ['Tijdens het jaarlijkse zomerfeest', 'Op een stormachtige herfstavond', 'Na het kerstdiner', 'Tijdens een verjaardagsfeest', 'Op de avond van de grote veiling',
    'Tijdens een spelletjesavond', 'Na de voorlezing van het testament', 'Tijdens een stroomstoring', 'Op de avond van het gemaskerd bal', 'Tijdens het afscheidsdiner',
    'Na een lange wandeling door de tuin', 'Op de eerste avond van het nieuwe jaar', 'Tijdens de proeverij van oude wijnen', 'Op de avond dat de sneeuw het huis insloot',
    'Tijdens de repetitie van het toneelstuk', 'Na het concert op het gazon', 'Tijdens de theevisite van de buren', 'Op een avond met volle maan', 'Tijdens een flinke onweersbui',
    'Na de jaarvergadering van de schaakclub', 'Tijdens het oogstfeest', 'Op de avond van de bruiloft', 'Tijdens een etentje met oude studievrienden', 'Na de vossenjacht'];
  const FOUND = ['werd {v} levenloos aangetroffen', 'vond de butler {v} roerloos op de grond', 'klonk er een gil: {v} was dood', 'bleek {v} niet meer te ademen', 'werd {v} gevonden, koud en stil', 'zag de huishoudster {v} plotseling liggen'];
  const CLUE = [['de kandelaar', 'Naast het lichaam lag een kandelaar.'], ['het theekopje', 'Op de vloer lag een gebroken theekopje.'], ['de briefopener', 'Een zilveren briefopener was verdwenen.'],
    ['de bittere amandelen', 'Er hing een vage geur van bittere amandelen.'], ['het touw', 'Achter de deur lag een stuk touw.'], ['de wandelstok', 'De wandelstok van de oude heer was zoek.'],
    ['de gebroken vaas', 'Een kostbare vaas lag in scherven.'], ['de modderige schoen', 'Op de vloer stond een modderige schoenafdruk.'], ['het glas port', 'Op een bijzettafel stond een half leeg glas port.'],
    ['de sleutelbos', 'Op de grond lag een sleutelbos.'], ['het gifflesje', 'Er werd een leeg flesje zonder etiket gevonden.'], ['de stilgezette klok', 'Iemand had de klok stilgezet op 23:17.'],
    ['de verscheurde brief', 'In de prullenbak zaten snippers van een brief.'], ['de verdwenen parels', 'De parelketting van de gastvrouw was weg.'], ['de natte paraplu', 'Bij de deur stond een natte paraplu, terwijl het niet had geregend.'],
    ['het zakhorloge', 'Een gouden zakhorloge was blijven stilstaan.']];
  const MOTIVE = ['{v} wist van een groot geheim.', '{v} wilde het testament laten wijzigen.', '{v} had schulden bij bijna iedereen.', '{v} had stiekem een schilderij verkocht.',
    '{v} dreigde iemand te ontmaskeren.', '{v} droeg die avond een kostbaar sieraad.', '{v} had die middag een vreemde brief gekregen.', '{v} had ruzie gehad over de erfenis.',
    '{v} had een nieuw recept voor de familiezaak bedacht.', '{v} kende het wachtwoord van de kluis.', '{v} had iedereen die avond beledigd.', '{v} wilde het landhuis verkopen.'];
  /* English stories: same order and length as above, so the same seed gives the same story. */
  const OCCASION_EN = ['During the annual summer party', 'On a stormy autumn evening', 'After Christmas dinner', 'During a birthday party', 'On the night of the big auction',
    'During a games night', 'After the reading of the will', 'During a power cut', 'On the night of the masked ball', 'During the farewell dinner',
    'After a long walk through the garden', 'On the first evening of the new year', 'During a tasting of old wines', 'On the night the snow shut the house in',
    'During the rehearsal of the play', 'After the concert on the lawn', 'During the neighbours’ afternoon tea', 'On a night with a full moon', 'During a fierce thunderstorm',
    'After the chess club’s annual meeting', 'During the harvest festival', 'On the night of the wedding', 'During a dinner with old university friends', 'After the fox hunt'];
  const FOUND_EN = ['{v} was found lifeless', 'the butler found {v} motionless on the floor', 'a scream rang out: {v} was dead', '{v} was no longer breathing', '{v} was found, cold and still', 'the housekeeper suddenly saw {v} lying there'];
  const CLUE_EN = [['the candlestick', 'A candlestick lay beside the body.'], ['the teacup', 'A broken teacup lay on the floor.'], ['the letter opener', 'A silver letter opener had disappeared.'],
    ['the bitter almonds', 'There was a faint smell of bitter almonds.'], ['the rope', 'A piece of rope lay behind the door.'], ['the walking stick', 'The old gentleman’s walking stick was missing.'],
    ['the broken vase', 'A precious vase lay in pieces.'], ['the muddy shoe', 'There was a muddy footprint on the floor.'], ['the glass of port', 'A half-empty glass of port stood on a side table.'],
    ['the bunch of keys', 'A bunch of keys lay on the floor.'], ['the poison bottle', 'An empty, unlabelled bottle was found.'], ['the stopped clock', 'Someone had stopped the clock at 23:17.'],
    ['the torn letter', 'Scraps of a letter were in the wastepaper basket.'], ['the missing pearls', 'The hostess’s pearl necklace was gone.'], ['the wet umbrella', 'A wet umbrella stood by the door, even though it hadn’t rained.'],
    ['the pocket watch', 'A gold pocket watch had stopped.']];
  const MOTIVE_EN = ['{v} knew a big secret.', '{v} wanted to change the will.', '{v} owed money to almost everyone.', '{v} had secretly sold a painting.',
    '{v} was threatening to expose someone.', '{v} was wearing a precious piece of jewellery that evening.', '{v} had received a strange letter that afternoon.', '{v} had argued about the inheritance.',
    '{v} had come up with a new recipe for the family business.', '{v} knew the code to the safe.', '{v} had insulted everyone that evening.', '{v} wanted to sell the manor.'];
  function story(rng, victim, guests) {
    // draw indices (same rng use as pick), then the text in the active language
    const ix = (a) => rng.pick(range(a.length));
    const ci = ix(CLUE), oi = ix(OCCASION), fi = ix(FOUND), mi = ix(MOTIVE);
    const fill = (t) => t.replace('{v}', nm(victim));
    if (EN) return { title: 'The case of ' + CLUE_EN[ci][0], text: OCCASION_EN[oi] + ', ' + fill(FOUND_EN[fi]) + '. ' + CLUE_EN[ci][1] + ' ' + fill(MOTIVE_EN[mi]) + ' There were ' + guests + ' guests in the house.' };
    return { title: 'De zaak van ' + CLUE[ci][0], text: OCCASION[oi] + ' ' + fill(FOUND[fi]) + '. ' + CLUE[ci][1] + ' ' + fill(MOTIVE[mi]) + ' Er waren ' + guests + ' gasten in huis.' };
  }

  const { range } = App;
  let R = App.makeRng(App.randomSeed());
  const rand = (n) => R.int(n), pick = (a) => R.pick(a), shuffle = (a) => R.shuffle(a), random = () => R.next();

  function nb4(c, N) {
    const r = (c / N) | 0, k = c % N, o = [];
    if (r > 0) o.push(c - N);
    if (r < N - 1) o.push(c + N);
    if (k > 0) o.push(c - 1);
    if (k < N - 1) o.push(c + 1);
    return o;
  }
  function regions(N, R) {
    const NN = N * N, reg = Array(NN).fill(-1);
    const seeds = shuffle(range(NN)).slice(0, R);
    seeds.forEach((s, i) => (reg[s] = i));
    const front = seeds.slice();
    while (front.length) {
      const i = rand(front.length), c = front[i];
      const open = nb4(c, N).filter((n) => reg[n] < 0);
      if (!open.length) { front.splice(i, 1); continue; }
      const n = pick(open);
      reg[n] = reg[c];
      front.push(n);
    }
    const size = Array(R).fill(0);
    reg.forEach((r) => size[r]++);
    if (size.some((s) => s < 3 || s > (NN / R) * 1.9)) return null;
    return reg;
  }

  /* ---------- clue evaluation ---------- */
  function evaluator(pz) {
    const { N, reg, furn } = pz;
    const row = (c) => (c / N) | 0, col = (c) => c % N;
    const edge = (c) => row(c) === 0 || col(c) === 0 || row(c) === N - 1 || col(c) === N - 1;
    const corner = (c) => (row(c) === 0 || row(c) === N - 1) && (col(c) === 0 || col(c) === N - 1);
    const near = (c, t) => nb4(c, N).some((n) => furn[n] === t);
    const unary = {
      room: (c, k) => reg[c] === k, nroom: (c, k) => reg[c] !== k,
      row: (c, k) => row(c) === k, col: (c, k) => col(c) === k,
      on: (c, k) => furn[c] === k, near: (c, k) => near(c, k), nnear: (c, k) => !near(c, k),
      edge: (c) => edge(c), nedge: (c) => !edge(c), corner: (c) => corner(c),
    };
    const rel = {
      same: (a, b) => reg[a] === reg[b], diff: (a, b) => reg[a] !== reg[b],
      north: (a, b) => row(a) < row(b), west: (a, b) => col(a) < col(b),
    };
    return {
      isRel: (cl) => cl.q != null,
      u: (cl) => (c) => unary[cl.t](c, cl.k),
      r: (cl) => (a, b) => rel[cl.t](a, b),
      test: (cl, pos) => (cl.q != null ? rel[cl.t](pos[cl.p], pos[cl.q]) : unary[cl.t](pos[cl.p], cl.k)),
      edge, corner, near, row, col,
    };
  }

  function solve(pz, clues, limit) {
    const { N, P, furn } = pz, NN = N * N, ev = evaluator(pz);
    const un = range(P).map(() => []), relBy = range(P).map(() => []);
    clues.forEach((cl) => {
      if (ev.isRel(cl)) { const f = ev.r(cl); const o = { p: cl.p, q: cl.q, f }; relBy[cl.p].push(o); relBy[cl.q].push(o); }
      else un[cl.p].push(ev.u(cl));
    });
    const dom = range(P).map((p) => range(NN).filter((c) => !(furn[c] && !FURN[furn[c]].stand) && un[p].every((f) => f(c))));
    const pos = Array(P).fill(-1), ru = Array(N).fill(0), cu = Array(N).fill(0);
    let count = 0; const sols = [];
    const fits = (p, c) => {
      if (ru[(c / N) | 0] || cu[c % N]) return false;
      for (const o of relBy[p]) {
        const a = o.p === p ? c : pos[o.p], b = o.q === p ? c : pos[o.q];
        if (a >= 0 && b >= 0 && !o.f(a, b)) return false;
      }
      return true;
    };
    // search 'smallest domain first' (recomputed at every depth): much faster on large boards
    (function dfs(depth) {
      if (count >= limit) return;
      if (depth === P) { count++; sols.push(pos.slice()); return; }
      let bp = -1, bc = null;
      for (let p = 0; p < P; p++) {
        if (pos[p] >= 0) continue;
        const cs = [];
        for (const c of dom[p]) if (fits(p, c)) cs.push(c);
        if (!cs.length) return;
        if (!bc || cs.length < bc.length) { bp = p; bc = cs; if (cs.length === 1) break; }
      }
      for (const c of bc) {
        const r = (c / N) | 0, k = c % N;
        pos[bp] = c; ru[r] = cu[k] = 1;
        dfs(depth + 1);
        ru[r] = cu[k] = 0; pos[bp] = -1;
        if (count >= limit) return;
      }
    })(0);
    return { count, sols };
  }

  function candidates(pz) {
    const { N, P, sol, reg, furn, victim, murderer, rooms } = pz, ev = evaluator(pz), out = [];
    const add = (cl, w) => { cl.w = w; out.push(cl); };
    for (let p = 0; p < P; p++) {
      const c = sol[p], k = reg[c];
      add({ t: 'room', p, k }, 3);
      for (let k2 = 0; k2 < rooms.length; k2++) if (k2 !== k) add({ t: 'nroom', p, k: k2 }, 0.8);
      add({ t: 'row', p, k: ev.row(c) }, 0.9);
      add({ t: 'col', p, k: ev.col(c) }, 0.9);
      if (furn[c] && FURN[furn[c]].stand) add({ t: 'on', p, k: furn[c] }, 3.2);
      for (const t of Object.keys(FURN)) {
        if (ev.near(c, t)) add({ t: 'near', p, k: t }, 2.6);
        else add({ t: 'nnear', p, k: t }, 0.5);
      }
      if (ev.corner(c)) add({ t: 'corner', p }, 2);
      else if (ev.edge(c)) add({ t: 'edge', p }, 1.4);
      else add({ t: 'nedge', p }, 1.2);
      for (let q = 0; q < P; q++) {
        if (q === p) continue;
        const d = sol[q];
        if (q > p && reg[c] === reg[d] && p !== victim && q !== victim) add({ t: 'same', p, q }, 2);
        if (q > p && reg[c] !== reg[d] && !(p === victim && q === murderer) && !(q === victim && p === murderer)) add({ t: 'diff', p, q }, 1);
        if (ev.row(c) < ev.row(d)) add({ t: 'north', p, q }, 1.3);
        if (ev.col(c) < ev.col(d)) add({ t: 'west', p, q }, 1.3);
      }
    }
    return out;
  }

  /** opt (only the Sandbox): { rooms, furn } instead of the level's number of rooms and 1× its furniture. */
  function generate(level, rng, opt) {
    if (rng) R = rng;
    const L = Object.assign({}, LEVELS[level], opt && opt.rooms ? { rooms: opt.rooms } : null), N = L.n, P = N, NN = N * N;
    const furnK = opt && opt.furn != null ? opt.furn : 1;
    for (let attempt = 0; attempt < 400; attempt++) {
      const rp = shuffle(range(N)), cp = shuffle(range(N));
      const sol = range(P).map((p) => rp[p] * N + cp[p]);
      const victim = P - 1;
      const reg = regions(N, L.rooms);
      if (!reg) continue;
      const vr = reg[sol[victim]];
      const inRoom = range(P - 1).filter((p) => reg[sol[p]] === vr);
      if (inRoom.length !== 1) continue;
      const murderer = inRoom[0];
      const furn = Array(NN).fill(null);
      const occ = new Set(sol);
      const free = shuffle(range(NN).filter((c) => !occ.has(c)));
      const nBlock = Math.round(Math.round(N * 1.1) * furnK) + rand(3);
      for (let i = 0; i < nBlock && i < free.length; i++) furn[free[i]] = pick(BLOCK[level]);
      const open = shuffle(range(NN).filter((c) => !furn[c]));
      const nStand = Math.round(Math.round(N * 0.9) * furnK) + rand(2);
      for (let i = 0; i < nStand && i < open.length; i++) furn[open[i]] = STAND[level].length > 2 && random() < 0.25 ? 'sofa' : random() < 0.55 ? 'chair' : 'rug';
      // the murderer's room must have at least one more free cell, else trivial
      const names = shuffle(NAMES.slice()).slice(0, P - 1).sort();
      names.push(pick(VICTIMS));
      const rooms = [], floors = new Set();
      for (const r of shuffle(ROOMS.slice())) { if (rooms.length >= L.rooms) break; if (!floors.has(floorOf(r)[0])) { rooms.push(r); floors.add(floorOf(r)[0]); } }
      const pz = { N, P, sol, reg, furn, victim, murderer, names, rooms, level };

      // greedy clue selection
      const cands = candidates(pz), ev = evaluator(pz), clues = [], per = Array(P).fill(0);
      let res = solve(pz, clues, 2), guard = 0;
      while (res.count > 1 && guard++ < 60) {
        const alt = res.sols.find((s) => s.some((c, i) => c !== sol[i]));
        const elim = cands.filter((cl) => !clues.includes(cl) && !ev.test(cl, alt));
        if (!elim.length) break;
        const ws = elim.map((cl) => cl.w / (1 + per[cl.p] * 1.6 + (cl.q != null ? per[cl.q] * 0.6 : 0)));
        let t = random() * ws.reduce((a, b) => a + b, 0), chosen = elim[0];
        for (let i = 0; i < elim.length; i++) { t -= ws[i]; if (t <= 0) { chosen = elim[i]; break; } }
        clues.push(chosen);
        per[chosen.p]++;
        res = solve(pz, clues, 2);
      }
      if (res.count !== 1) continue;
      // minimise
      if (L.min > 0) {
        for (const cl of shuffle(clues.slice())) {
          if (random() > L.min) continue;
          const rest = clues.filter((x) => x !== cl);
          if (solve(pz, rest, 2).count === 1) clues.splice(clues.indexOf(cl), 1);
        }
      }
      if (clues.length < P - 1) continue; // keep it interesting
      pz.clues = clues.map(({ t, p, q, k }) => ({ t, p, q, k })).sort((a, b) => a.p - b.p || (a.q == null) - (b.q == null));
      pz.story = story(R, names[victim], P - 1);
      return pz;
    }
    throw new Error('generation failed');
  }

  /** English clues: own sentence structure (not a word-for-word translation of the Dutch fragments). */
  function cluePartsEn(pz, cl) {
    const v = cl.p === pz.victim;
    const P = (p) => ({ person: p });
    const was = v ? 'was found' : 'was', wasNot = v ? 'was not found' : 'was not';
    const F = FURN[cl.k] || {};
    switch (cl.t) {
      case 'room': return [P(cl.p), ` ${was} in the `, { room: cl.k }, '.'];
      case 'nroom': return [P(cl.p), ` ${wasNot} in the `, { room: cl.k }, '.'];
      case 'row': return [P(cl.p), ` ${was} in row ${cl.k + 1}.`];
      case 'col': return [P(cl.p), ` ${was} in column ${LET[cl.k]}.`];
      case 'on': return [P(cl.p), ' ' + (F.onEn || ['was on ' + F.en, 'was found on ' + F.en])[v ? 1 : 0] + '.'];
      case 'near': return [P(cl.p), ` ${was} right next to ${F.en}.`];
      case 'nnear': return [P(cl.p), ` ${wasNot} next to ${F.en}.`];
      case 'edge': return [P(cl.p), ` ${was} against an outside wall.`];
      case 'nedge': return [P(cl.p), ` ${wasNot} against an outside wall.`];
      case 'corner': return [P(cl.p), ` ${was} in a corner of the house.`];
      case 'same': return [P(cl.p), ' and ', P(cl.q), ' were in the same room.'];
      case 'diff': return [P(cl.p), ' was not in the same room as ', P(cl.q), '.'];
      case 'north': return [P(cl.p), ` ${was} somewhere above `, P(cl.q), ' (in a higher row).'];
      case 'west': return [P(cl.p), ` ${was} somewhere to the left of `, P(cl.q), '.'];
    }
    return ['?'];
  }

  function clueParts(pz, cl) {
    if (EN) return cluePartsEn(pz, cl);
    const isV = (p) => p === pz.victim;
    const P = (p) => ({ person: p });
    const st = isV(cl.p) ? 'werd gevonden' : 'stond';
    const was = isV(cl.p) ? 'werd gevonden' : 'was';
    switch (cl.t) {
      case 'room': return [P(cl.p), ` ${was} in de `, { room: cl.k }, '.'];
      case 'nroom': return [P(cl.p), ` ${was} niet in de `, { room: cl.k }, '.'];
      case 'row': return [P(cl.p), ` ${st} in rij ${cl.k + 1}.`];
      case 'col': return [P(cl.p), ` ${st} in kolom ${LET[cl.k]}.`];
      case 'on': return [P(cl.p), ' ' + (FURN[cl.k].on || ['stond op ' + FURN[cl.k].de, 'werd gevonden op ' + FURN[cl.k].de])[isV(cl.p) ? 1 : 0] + '.'];
      case 'near': return [P(cl.p), ` ${st} direct naast ${FURN[cl.k].de}.`];
      case 'nnear': return [P(cl.p), ` ${st} niet naast ${FURN[cl.k].de}.`];
      case 'edge': return [P(cl.p), ` ${st} tegen een buitenmuur.`];
      case 'nedge': return [P(cl.p), ` ${st} niet tegen een buitenmuur.`];
      case 'corner': return [P(cl.p), ` ${st} in een hoek van het huis.`];
      case 'same': return [P(cl.p), ' en ', P(cl.q), ' waren in dezelfde kamer.'];
      case 'diff': return [P(cl.p), ' was niet in dezelfde kamer als ', P(cl.q), '.'];
      case 'north': return [P(cl.p), ` ${st} ergens boven `, P(cl.q), ' (in een hogere rij).'];
      case 'west': return [P(cl.p), ` ${st} ergens links van `, P(cl.q), '.'];
    }
    return ['?'];
  }

  const css = `
  .md { width: 100%; display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; align-items: start; justify-items: center; }
  @media (min-width: 760px) { .md { grid-template-columns: minmax(0, 1fr) 300px; justify-items: stretch; } .md .md-side { position: sticky; top: 76px; } }
  .md-left { display: flex; flex-direction: column; gap: 14px; align-items: center; width: 100%; min-width: 0; }
  .md-boardwrap { display: grid; grid-template-columns: 16px 1fr; grid-template-rows: 16px 1fr; gap: 5px; width: min(100%, 500px); }
  /* phone: shrink the board on short screens so the suspects and their dossier fit without scrolling */
  @media (max-width: 759px) {
    .md-left { gap: 9px; }
    .md-boardwrap { width: min(100%, 500px, max(280px, 100vh - 390px)); width: min(100%, 500px, max(280px, 100dvh - 390px)); }
  }
  /* a phone on its side (the shell's own fitting steps aside, data-fit-self): the board as tall as the screen
     allows with suspects and buttons beside it, and the bars and case file in a column to the right */
  @media (orientation: landscape) and (max-height: 600px) {
    .game-main > .stage:has(> .md) { display: grid; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: auto auto 1fr; grid-auto-flow: row dense; align-items: start; max-width: none; column-gap: 16px; row-gap: 0; }
    .game-main > .stage:has(> .md) > * { grid-column: 2; width: 100%; max-width: none; margin: 0 0 8px; }
    .game-main > .stage > .md { display: contents; }
    .md-left { grid-column: 1; grid-row: 1 / span 3; display: grid; grid-template-columns: auto 176px; gap: 8px 10px; align-items: start; }
    .md-left > * { grid-column: 2; }
    .md-left > .md-boardwrap { grid-column: 1; grid-row: 1 / span 4; width: max(220px, min(500px, 100dvh - 96px)); }
    .md-roster { flex-wrap: wrap; justify-content: center; overflow: visible; gap: 2px; }
    .md-roster .md-p { width: 56px; }
    .md-left > .g-row { flex-wrap: wrap; gap: 6px; }
    .md-left > .g-msg { min-height: 0; }
    .md-dossier { display: none; }
    .md .md-side { grid-column: 2; max-height: calc(100dvh - 170px); overflow-y: auto; overscroll-behavior: contain; }
  }
  .md-lbl { display: grid; font-size: 11px; color: var(--muted); font-weight: 650; text-align: center; }
  .md-lbl span { display: grid; place-items: center; }
  .md-board { position: relative; display: grid; gap: 0; background: ${INK}; border: 6px solid ${INK}; border-radius: 8px; aspect-ratio: 1; box-shadow: 0 6px 0 var(--ill-shadow); }
  .md-cell { position: relative; display: grid; place-items: center; cursor: pointer; overflow: hidden; }
  .md-cell > * { grid-area: 1 / 1; }
  .md-cell::before { content: ""; position: absolute; inset: 0; pointer-events: none; z-index: 1; transition: background .15s; }
  .md-cell:hover:not(.block)::before { background: rgba(255, 255, 255, .22); }
  .md-cell.block { cursor: not-allowed; }
  .md-cell.dim::before { background: repeating-linear-gradient(135deg, transparent 0 6px, rgba(35, 31, 42, .1) 6px 7.5px), linear-gradient(rgba(35, 31, 42, .16), rgba(35, 31, 42, .16)); }
  .md-cell.crime::before { background: rgba(214, 69, 61, .22); animation: md-crime 1.4s ease-in-out infinite alternate; }
  @keyframes md-crime { from { opacity: .4; } to { opacity: 1; } }
  .md-cell .fu { width: 90%; height: 90%; color: ${INK}; }
  .md-cell .x { width: 46%; height: 46%; color: ${INK}; opacity: .75; z-index: 2; stroke-width: 3; }
  .md-pt { position: relative; z-index: 2; width: 76%; aspect-ratio: 1; border: 2px solid ${INK}; border-radius: 4px; overflow: hidden; background: #fff; box-shadow: 0 3px 0 rgba(35, 31, 42, .4); animation: pop .25s var(--ease); }
  .md-pt svg { display: block; width: 100%; height: 100%; }
  .md-pt b { position: absolute; right: -1px; bottom: -1px; background: #fff; color: ${INK}; border-top: 2px solid ${INK}; border-left: 2px solid ${INK}; border-top-left-radius: 4px; font-size: clamp(8px, 2.1vw, 11px); line-height: 1.25; padding: 0 3px 0 4px; font-weight: 800; }
  .md-pt.victim b { background: #D6453D; color: #fff; }
  .md-pt.wrong { outline: 3px solid var(--bad); outline-offset: 1px; animation: shake .35s; }
  .md-rooms { position: absolute; inset: 0; pointer-events: none; z-index: 3; }
  .md-rl { position: absolute; transform: translate(-50%, -50%); background: #fff; color: ${INK}; border: 1.6px solid ${INK}; border-radius: 99px; padding: 1px 7px; font: 800 clamp(7.5px, 1.9vw, 10.5px)/1.3 var(--font); letter-spacing: .05em; text-transform: uppercase; white-space: nowrap; box-shadow: 0 2px 0 rgba(35, 31, 42, .35); }
  .md-rl.bottom { transform: translate(-50%, calc(-100% - 3px)); }

  /* floors: patterns per cell, seamless because every cell is the same size */
  .fl-wood { background-color: #E7C595; background-image: repeating-linear-gradient(90deg, transparent 0 calc(33.333% - 1px), rgba(122, 78, 36, .42) calc(33.333% - 1px) 33.333%), repeating-linear-gradient(90deg, transparent 0 4px, rgba(122, 78, 36, .07) 4px 5px), linear-gradient(transparent 62%, rgba(122, 78, 36, .35) 62% calc(62% + 1px), transparent 0); }
  .fl-darkwood { background-color: #C99560; background-image: repeating-linear-gradient(180deg, transparent 0 calc(25% - 1px), rgba(80, 48, 20, .45) calc(25% - 1px) 25%), repeating-linear-gradient(180deg, transparent 0 3px, rgba(80, 48, 20, .08) 3px 4px); }
  .fl-checker { background: conic-gradient(#C8705A 0 25%, #EDB9A6 0 50%, #C8705A 0 75%, #EDB9A6 0) 0 0 / 50% 50%; }
  .fl-garden { background: #A9D4B5 url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'><g fill='none' stroke='%2378AE8A' stroke-width='1.6' stroke-linecap='round'><path d='M6 12c2-3 4-4 7-4M9 13c0-3 1-6 3-8'/><path d='M26 30c2-3 4-4 7-4M29 31c0-3 1-6 3-8'/><path d='M27 9c1.5 1 3 1 4.5 0M29 6v4'/><path d='M8 31c1.5 1 3 1 4.5 0M10 28v4'/></g><g fill='%238EC09E'><ellipse cx='20' cy='20' rx='2.6' ry='1.2' transform='rotate(-30 20 20)'/><ellipse cx='36' cy='18' rx='2.2' ry='1' transform='rotate(25 36 18)'/><ellipse cx='17' cy='36' rx='2.2' ry='1' transform='rotate(-10 17 36)'/></g></svg>") 0 0 / 100% 100%; }
  .fl-tiles { background-color: #F3E1A9; background-image: linear-gradient(rgba(176, 135, 62, .5) 1px, transparent 1px), linear-gradient(90deg, rgba(176, 135, 62, .5) 1px, transparent 1px), radial-gradient(circle at 50% 50%, #E5C072 0 10%, transparent 11%); background-size: 50% 50%; }
  .fl-parquet { background-color: #DDB582; background-image: repeating-linear-gradient(90deg, rgba(110, 70, 35, .22) 0 1px, transparent 1px 12.5%), conic-gradient(#D3A46B 0 25%, #E7C79B 0 50%, #D3A46B 0 75%, #E7C79B 0); background-size: 100% 50%, 50% 50%; }
  .fl-carpet { background-color: #AFC1DA; background-image: radial-gradient(circle, rgba(34, 50, 79, .28) 0 1.3px, transparent 1.8px); background-size: 25% 25%; }
  .fl-stone { background: linear-gradient(rgba(100, 82, 62, .45) 1px, transparent 1px) 0 0 / 100% 50%, linear-gradient(90deg, rgba(100, 82, 62, .45) 1px, transparent 1px) 0 0 / 50% 100%, conic-gradient(#CFC2B2 0 25%, #C2B3A0 0 50%, #CFC2B2 0 75%, #C2B3A0 0) 0 0 / 50% 50%; }
  .fl-mint { background-color: #BCE0DA; background-image: linear-gradient(rgba(46, 120, 110, .4) 1px, transparent 1px), linear-gradient(90deg, rgba(46, 120, 110, .4) 1px, transparent 1px), linear-gradient(45deg, transparent 42%, #9ACFC6 42% 58%, transparent 58%), linear-gradient(-45deg, transparent 42%, #9ACFC6 42% 58%, transparent 58%); background-size: 50% 50%; }
  .fl-herring { background-color: #D9B98C; background-image: repeating-linear-gradient(45deg, transparent 0 7px, rgba(110, 70, 35, .28) 7px 8px), repeating-linear-gradient(-45deg, transparent 0 7px, rgba(110, 70, 35, .16) 7px 8px); }
  .fl-azure { background-color: #CFE3F3; background-image: linear-gradient(rgba(58, 120, 201, .35) 1px, transparent 1px), linear-gradient(90deg, rgba(58, 120, 201, .35) 1px, transparent 1px), radial-gradient(circle, #A8CCE8 0 22%, transparent 23%); background-size: 33.333% 33.333%; }
  .fl-plum { background-color: #D7B4CF; background-image: radial-gradient(circle at 25% 25%, rgba(123, 60, 110, .3) 0 2px, transparent 2.5px), radial-gradient(circle at 75% 75%, rgba(123, 60, 110, .3) 0 2px, transparent 2.5px); background-size: 50% 50%; }
  .fl-marble { background-color: #EDE5F5; background-image: linear-gradient(45deg, #CDBDE2 25%, transparent 25% 75%, #CDBDE2 75%), linear-gradient(-45deg, #CDBDE2 25%, transparent 25% 75%, #CDBDE2 75%); background-size: 50% 50%; }

  /* suspects: a strip of portraits; on a phone it scrolls sideways so the dossier stays in view */
  .md-roster { display: flex; flex-wrap: nowrap; gap: 6px; width: 100%; min-width: 0; max-width: 500px; overflow-x: auto; scroll-snap-type: x proximity; scrollbar-width: none; padding: 3px 2px 4px; margin: -3px 0 -4px; }
  .md-roster::-webkit-scrollbar { display: none; }
  @media (min-width: 760px) { .md-roster { flex-wrap: wrap; justify-content: center; overflow: visible; } }
  .md-p { flex: none; display: flex; flex-direction: column; align-items: center; gap: 4px; width: 60px; padding: 4px 2px 3px; border-radius: 10px; border: 1px solid transparent; background: none; color: var(--ink); cursor: pointer; font-size: 12.5px; font-weight: 600; scroll-snap-align: start; transition: border-color .15s, opacity .15s, transform .15s, background .15s; }
  .md-p:active { transform: translateY(1px); }
  .md-p .mini { width: 42px; height: 42px; border: 2px solid ${INK}; border-radius: 6px; overflow: hidden; flex: none; background: #fff; box-shadow: 0 2px 0 rgba(35, 31, 42, .25); }
  .md-p .mini svg { display: block; width: 100%; height: 100%; }
  .md-p .nm { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.2; }
  .md-p.victim .nm { color: #B23A33; }
  .md-p.sel { border-color: var(--line); background: var(--surface); }
  .md-p.sel .mini { outline: 2.5px solid var(--ink); outline-offset: 2px; }
  .md-dossier { width: 100%; max-width: 500px; background: var(--p-paper); color: ${INK}; border: 2px solid ${INK}; border-radius: 8px; box-shadow: 0 4px 0 var(--ill-shadow); overflow: hidden; }
  @media (min-width: 760px) { .md-dossier { display: none; } }
  .md-dossier .md-clue { font-size: 14.5px; }
  .md-none { padding: 10px 14px; font-size: 13.5px; color: rgba(35, 31, 42, .6); }
  .md-clues .md-clue.mine { background: color-mix(in srgb, #F2C641 20%, transparent); }
  .md-p.placed { opacity: .42; }
  .md-p.placed.sel { opacity: 1; }
  .md-side { width: 100%; max-width: 500px; display: flex; flex-direction: column; gap: 12px; }
  .md-clues { background: var(--p-paper); color: ${INK}; border: 2px solid ${INK}; border-radius: 8px; box-shadow: 0 5px 0 var(--ill-shadow); overflow: hidden; }
  .md-clues h4 { margin: 0; padding: 12px 14px 10px; display: flex; justify-content: space-between; align-items: center; font-size: 15px; font-weight: 800; letter-spacing: -.01em; border-bottom: 2px solid ${INK}; }
  .md-clues h4 small { font-size: 11px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #B23A33; border: 1.6px solid #B23A33; border-radius: 4px; padding: 1px 6px; transform: rotate(-3deg); }
  .md-clue { display: flex; gap: 10px; padding: 9px 14px; border-bottom: 1px dashed rgba(35, 31, 42, .2); cursor: pointer; font-size: 14px; line-height: 21px; transition: opacity .15s, background .15s; align-items: flex-start; }
  .md-clue:last-child { border-bottom: 0; }
  .md-clue:hover { background: rgba(35, 31, 42, .045); }
  .md-clue .num { flex: none; width: 18px; font-size: 11px; font-weight: 800; color: rgba(35, 31, 42, .45); line-height: 21px; font-variant-numeric: tabular-nums; }
  .md-clue.done { opacity: .4; }
  .md-clue.done span.t { text-decoration: line-through; text-decoration-thickness: 1.5px; }
  .md-who { display: inline; font-weight: 750; white-space: nowrap; }
  .md-who i { display: inline-block; width: 1.15em; height: 1.15em; margin-right: .28em; border: 1.3px solid ${INK}; border-radius: 3px; overflow: hidden; vertical-align: -.2em; }
  .md-who i svg { display: block; width: 100%; height: 100%; }
  .md-who.victim { color: #B23A33; }
  .md-room { display: inline; font-weight: 700; padding: .05em .4em; border: 1.3px solid ${INK}; border-radius: 4px; white-space: nowrap; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
  .md-story { padding: 10px 14px 11px; border-bottom: 2px solid ${INK}; background: color-mix(in srgb, #F2C641 16%, var(--p-paper)); font-size: 13.5px; line-height: 1.45; }
  .md-story b { display: block; font-size: 14px; margin-bottom: 2px; font-family: Georgia, 'Times New Roman', serif; font-style: italic; }
  .g-bar .stat.warn b { color: var(--p-red); }
  .md-rule { font-size: 12.5px; color: var(--muted); padding: 2px 4px; line-height: 1.5; }
  .md-mini { display: grid; grid-template-columns: repeat(5, 1fr); width: min(220px, 72%); aspect-ratio: 1; background: ${INK}; border: 4px solid ${INK}; border-radius: 6px; box-shadow: 0 4px 0 var(--ill-shadow); }
  .md-mini > div { position: relative; display: grid; place-items: center; }
  .md-mini > div > * { grid-area: 1 / 1; }
  .md-mini .fu { width: 88%; height: 88%; color: ${INK}; }
  .md-mini .md-pt { width: 74%; border-width: 1.5px; border-radius: 3px; box-shadow: 0 2px 0 rgba(35, 31, 42, .4); animation: none; }
  /* Dark mode: the case file becomes a dim sheet instead of bright paper. Room chips keep their floor colour, so their text stays dark. */
  [data-theme="dark"] .md-clues, [data-theme="dark"] .md-dossier { background: #1A181F; color: var(--ink-2); border-color: var(--line-2); box-shadow: 0 5px 0 rgba(0, 0, 0, .55); }
  [data-theme="dark"] .md-clues h4, [data-theme="dark"] .md-story { border-bottom-color: var(--line-2); }
  [data-theme="dark"] .md-clues h4 { color: var(--ink); }
  [data-theme="dark"] .md-story { background: color-mix(in srgb, #F2C641 9%, #1A181F); }
  [data-theme="dark"] .md-story b { color: #F2D98A; }
  [data-theme="dark"] .md-clue { border-bottom-color: rgba(255, 255, 255, .09); }
  [data-theme="dark"] .md-clue:hover { background: rgba(255, 255, 255, .04); }
  [data-theme="dark"] .md-clue .num { color: rgba(255, 255, 255, .38); }
  [data-theme="dark"] .md-clues .md-clue.mine { background: color-mix(in srgb, #F2C641 13%, transparent); }
  [data-theme="dark"] .md-who { color: var(--ink); }
  [data-theme="dark"] .md-who.victim, [data-theme="dark"] .md-p.victim .nm { color: #F0837B; }
  [data-theme="dark"] .md-clues h4 small { color: #F0837B; border-color: #F0837B; }
  [data-theme="dark"] .md-room { color: ${INK}; }
  [data-theme="dark"] .md-none { color: var(--muted); }
  `;

  const LETTER = (name) => name[0];
  /** Walls: thick inner shadow on the sides where the neighbour is in another room. */
  function walls(reg, N, i) {
    const r = reg[i], x = i % N, y = (i / N) | 0, sh = [], W = '2.5px', C = INK;
    if (y > 0 && reg[i - N] !== r) sh.push(`inset 0 ${W} 0 ${C}`);
    if (x > 0 && reg[i - 1] !== r) sh.push(`inset ${W} 0 0 ${C}`);
    if (y < N - 1 && reg[i + N] !== r) sh.push(`inset 0 -${W} 0 ${C}`);
    if (x < N - 1 && reg[i + 1] !== r) sh.push(`inset -${W} 0 0 ${C}`);
    // thin seam between cells within the same room
    if (x < N - 1 && reg[i + 1] === r) sh.push('inset -1px 0 0 rgba(35,31,42,.12)');
    if (y < N - 1 && reg[i + N] === r) sh.push('inset 0 -1px 0 rgba(35,31,42,.12)');
    return sh.join(',');
  }
  function tile(name, victim, extra) {
    const el = App.h('div', { class: 'md-pt' + (victim ? ' victim' : '') + (extra || '') });
    el.appendChild(App.svg(portrait(look(name, victim)), null, '0 0 40 40'));
    el.appendChild(App.h('b', null, victim ? '†' : LETTER(name)));
    return el;
  }

  /* Variants and levels */
  const VARS = [['std', T('Classic', 'Klassiek')], ['race', T('Time race', 'Tijdrace')], ['nocross', T('No crosses', 'Geen kruisjes')]];
  const RACE = { easy: 180, normal: 360, hard: 600, xl: 900 };
  const PAR = { easy: 90, normal: 180, hard: 360, xl: 600 };
  /* Sandbox values (docs/game-contract.md, "Tune"). Rooms are an offset on the level: one more is the most a 5×5 house
     reliably takes (the generator must find a case where exactly one suspect shares the victim's room). Extra clues are
     true statements added after generating, so the case stays the same, just easier. */
  const sign = (v) => (v > 0 ? '+' + v : String(v));
  const TUNE = [
    { key: 'rooms', name: T('Extra rooms', 'Extra kamers'), desc: T('More or fewer rooms than the level.', 'Meer of minder kamers dan het niveau.'), min: -1, max: 1, step: 1, def: 0, restart: true, fmt: sign },
    { key: 'furn', name: T('Furniture', 'Meubels'), desc: T('How much furniture stands in the house.', 'Hoeveel meubels er in het huis staan.'), min: 0, max: 2, step: 0.25, def: 1, restart: true, fmt: (v) => Math.round(v * 100) + '%' },
    { key: 'extra', name: T('Extra clues', 'Extra aanwijzingen'), desc: T('More true clues than needed: easier.', 'Meer ware aanwijzingen dan nodig: makkelijker.'), min: 0, max: 6, step: 1, def: 0, restart: true },
    { key: 'limit', name: T('Time limit', 'Tijdslimiet'), desc: T('0: as in the variant (only Time race has one).', '0: zoals in de variant (alleen Tijdrace heeft er een).'), min: 0, max: 1800, step: 30, def: 0, restart: true, fmt: (v) => (v ? App.fmtTime(v) : T('Variant', 'Variant')) },
  ];
  const vOpt = (ctx, k, d) => { const v = ctx.locked ? ((ctx.session.options || {})[k] ?? d) : ctx.setting(k, d); if (v !== d) ctx.option(k, v); return v; };
  const lvOpt = (ctx, k, d) => (ctx.locked && k in (ctx.session.options || {}) ? ctx.option(k, d) : d);
  const CASES = (() => {
    const out = [], add = (level, x) => out.push(Object.assign({ level }, x || {}));
    for (let i = 0; i < 20; i++) add('easy', i === 14 || i === 19 ? { nocross: 1 } : i === 17 ? { limit: 240 } : {});
    for (let i = 0; i < 25; i++) add(i < 3 ? 'easy' : 'normal', i % 8 === 7 ? { nocross: 1 } : i % 6 === 5 ? { limit: 420 } : {});
    for (let i = 0; i < 25; i++) add(i < 2 ? 'normal' : 'hard', i % 7 === 6 ? { nocross: 1 } : i % 6 === 4 ? { limit: 720 } : {});
    for (let i = 0; i < 20; i++) add('xl', i % 6 === 5 ? { nocross: 1 } : i % 7 === 3 ? { limit: 1080 } : {});
    ['hard', 'xl', 'hard', 'xl', 'xl', 'hard', 'xl', 'xl', 'xl', 'xl'].forEach((lv, i) => add(lv, i % 2 ? { limit: lv === 'xl' ? 900 : 540, nocross: i > 5 ? 1 : 0 } : { nocross: 1 }));
    return out;
  })();

  /* Endless levels (after the fixed 100): the cases come from the level seed, like the fixed ones. In turn a manor case,
     a hard case against the clock, a manor case without crosses and a manor case against the clock without crosses; the
     time limits drop from 9:00 towards 7:00 on Hard and from 15:00 towards 12:00 in the manor. */
  function endlessCase(k) {
    const G = App.levels, lim = (from, to) => Math.round(G.grow(k, from, to, 40) / 30) * 30;
    return G.cycle(k, [{ level: 'xl' }, { level: 'hard', limit: lim(540, 420) }, { level: 'xl', nocross: 1 }, { level: 'xl', limit: lim(900, 720), nocross: 1 }]);
  }
  function caseLevel(C) {
    const t3 = PAR[C.level], t2 = t3 * 2;
    const options = { level: C.level };
    if (C.limit) options.limit = C.limit;
    if (C.nocross) options.nocross = 1;
    return {
      options,
      goal: T('Solve the case' + (C.level === 'xl' ? ' in the manor' : '') + (C.limit ? ' within ' + App.fmtTime(C.limit) : '') + (C.nocross ? ', without crosses' : ''),
        'Los de zaak op' + (C.level === 'xl' ? ' in het landhuis' : '') + (C.limit ? ' binnen ' + App.fmtTime(C.limit) : '') + (C.nocross ? ', zonder kruisjes' : '')),
      stars: (r) => (r.hints ? 1 : r.score <= t3 ? 3 : r.score <= t2 ? 2 : 1),
      starsText: T('Stars without hints: ', 'Sterren zonder hints: ') + '3★ ≤ ' + App.fmtTime(t3) + ' · 2★ ≤ ' + App.fmtTime(t2),
    };
  }

  /* ---------- Make: a case of your own (js/core/creator.js) ----------
     data: { v: 1, N, reg: [room per cell], rooms: [room keys], furn: [furniture per cell or null],
             names: [N names, the last is the victim], sol: [cell per person, -1 = not placed], clues: [{ t, p, q?, k? }],
             story?: { title, text } }
     The check: the floor plan and the people follow the rules, every clue is true, and the solver finds exactly one solution. */
  const SIZE_LV = { 5: 'easy', 6: 'normal', 7: 'hard', 8: 'xl' };
  const CLUE_T = ['room', 'nroom', 'row', 'col', 'on', 'near', 'nnear', 'edge', 'nedge', 'corner', 'same', 'diff', 'north', 'west'];
  const NAME_OK = /^[\p{L}][\p{L}' .-]{0,11}$/u;
  function fromData(d) {
    const P = d.names.length, victim = P - 1, vr = d.reg[d.sol[victim]];
    const murderer = range(P - 1).find((p) => d.reg[d.sol[p]] === vr);
    const story = d.story && (d.story.title || d.story.text) ? { title: String(d.story.title || ''), text: String(d.story.text || '') } : null;
    return { N: d.N, P, sol: d.sol.slice(), reg: d.reg.slice(), furn: d.furn.slice(), victim, murderer: murderer == null ? -1 : murderer,
      names: d.names.slice(), rooms: d.rooms.slice(), level: SIZE_LV[d.N] || 'easy', clues: d.clues.map(({ t, p, q, k }) => ({ t, p, q, k })), story };
  }
  function blankCase(N) {
    N = [5, 6, 7, 8].includes(+N) ? +N : 6;
    const L = LEVELS[SIZE_LV[N]];
    let reg = null;
    for (let i = 0; i < 200 && !reg; i++) reg = regions(N, L.rooms);
    if (!reg) reg = range(N * N).map((c) => Math.min(L.rooms - 1, ((c % N) / (N / L.rooms)) | 0));
    const rooms = [], floors = new Set();
    for (const r of ROOMS) { if (rooms.length >= L.rooms) break; if (!floors.has(floorOf(r)[0])) { rooms.push(r); floors.add(floorOf(r)[0]); } }
    const names = NAMES.slice(0, N - 1).map((n) => nm(n));
    names.push(nm(VICTIMS[0]));
    return { v: 1, N, reg, rooms, furn: Array(N * N).fill(null), names, sol: Array(N).fill(-1), clues: [], story: { title: '', text: '' } };
  }
  function contiguous(reg, N, r) {
    const cells = range(N * N).filter((c) => reg[c] === r);
    if (!cells.length) return false;
    const seen = new Set([cells[0]]), todo = [cells[0]];
    while (todo.length) { const c = todo.pop(); for (const n of nb4(c, N)) if (reg[n] === r && !seen.has(n)) { seen.add(n); todo.push(n); } }
    return seen.size === cells.length;
  }
  function validateCase(d) {
    const e = [];
    if (!d || ![5, 6, 7, 8].includes(d.N)) return [T('The board must be 5×5 to 8×8.', 'Het bord moet 5×5 tot 8×8 zijn.')];
    const N = d.N, NN = N * N;
    if (!Array.isArray(d.reg) || d.reg.length !== NN || !Array.isArray(d.furn) || d.furn.length !== NN || !Array.isArray(d.rooms) || !Array.isArray(d.names) || !Array.isArray(d.sol) || !Array.isArray(d.clues))
      return [T('This case is damaged.', 'Deze zaak is beschadigd.')];
    const R = d.rooms.length;
    if (R < 3 || R > N + 1) e.push(T(`Use 3 to ${N + 1} rooms.`, `Gebruik 3 tot ${N + 1} kamers.`));
    if (d.rooms.some((r) => !ROOMS.includes(r)) || new Set(d.rooms).size !== R) e.push(T('Every room needs a different name.', 'Elke kamer heeft een andere naam nodig.'));
    if (d.reg.some((r) => !Number.isInteger(r) || r < 0 || r >= R)) e.push(T('Every square must belong to a room.', 'Elk vakje moet bij een kamer horen.'));
    else range(R).forEach((r) => {
      const n = d.reg.filter((x) => x === r).length;
      if (n < 2) e.push(T(`The ${rn(d.rooms[r]).toLowerCase()} needs at least 2 squares.`, `De ${rn(d.rooms[r]).toLowerCase()} heeft minstens 2 vakjes nodig.`));
      else if (!contiguous(d.reg, N, r)) e.push(T(`The ${rn(d.rooms[r]).toLowerCase()} is split in parts: a room must be one piece.`, `De ${rn(d.rooms[r]).toLowerCase()} is in stukken gesplitst: een kamer moet één geheel zijn.`));
    });
    if (d.furn.some((f) => f != null && !FURN[f])) e.push(T('Unknown furniture.', 'Onbekend meubel.'));
    if (d.names.length !== N) e.push(T(`There must be ${N} people.`, `Er moeten ${N} personen zijn.`));
    const bad = d.names.filter((n) => !NAME_OK.test(String(n || '')) || String(n).length < 2);
    if (bad.length) e.push(T('Names must be 2 to 12 letters.', 'Namen moeten 2 tot 12 letters zijn.'));
    const first = d.names.map((n) => String(n || '?')[0].toUpperCase());
    if (new Set(first.slice(0, -1)).size !== first.length - 1) e.push(T('Every suspect needs a name with a different first letter (that letter is shown on the board).', 'Elke verdachte heeft een naam met een andere beginletter nodig (die letter staat op het bord).'));
    if (d.sol.length !== N || d.sol.some((c) => !Number.isInteger(c) || c < -1 || c >= NN)) return e.concat(T('This case is damaged.', 'Deze zaak is beschadigd.'));
    const missing = d.sol.filter((c) => c < 0).length;
    if (missing) { e.push(T(`Place everyone on the board (${missing} still to go).`, `Zet iedereen op het bord (nog ${missing}).`)); return e; }
    const rows = new Set(d.sol.map((c) => (c / N) | 0)), cols = new Set(d.sol.map((c) => c % N));
    if (rows.size !== N || cols.size !== N) e.push(T('Every row and every column must hold exactly one person.', 'In elke rij en elke kolom moet precies één persoon staan.'));
    if (d.sol.some((c) => d.furn[c] && FURN[d.furn[c]] && !FURN[d.furn[c]].stand)) e.push(T('Someone is standing on a table, plant, bookcase or piano.', 'Iemand staat op een tafel, plant, kast of piano.'));
    const vr = d.reg[d.sol[N - 1]], inRoom = range(N - 1).filter((p) => d.reg[d.sol[p]] === vr).length;
    if (!e.length && inRoom !== 1) e.push(inRoom ? T('Only one suspect may be in the same room as the victim: that is the murderer.', 'Er mag maar één verdachte in dezelfde kamer als het slachtoffer zijn: dat is de dader.')
      : T('Put exactly one suspect in the victim’s room: that is the murderer.', 'Zet precies één verdachte in de kamer van het slachtoffer: dat is de dader.'));
    if (d.clues.length > N * 4) e.push(T('Use at most ' + N * 4 + ' clues.', 'Gebruik maximaal ' + N * 4 + ' aanwijzingen.'));
    if (d.story && (String(d.story.title || '').length > 60 || String(d.story.text || '').length > 400)) e.push(T('The story is too long.', 'Het verhaal is te lang.'));
    if (e.length) return e;
    const pz = fromData(d), ev = evaluator(pz);
    d.clues.forEach((cl, i) => {
      const ok = cl && CLUE_T.includes(cl.t) && Number.isInteger(cl.p) && cl.p >= 0 && cl.p < N && (cl.q == null || (Number.isInteger(cl.q) && cl.q >= 0 && cl.q < N && cl.q !== cl.p))
        && (!['room', 'nroom'].includes(cl.t) || (Number.isInteger(cl.k) && cl.k >= 0 && cl.k < R)) && (!['row', 'col'].includes(cl.t) || (Number.isInteger(cl.k) && cl.k >= 0 && cl.k < N))
        && (!['on', 'near', 'nnear'].includes(cl.t) || FURN[cl.k]) && (['same', 'diff', 'north', 'west'].includes(cl.t) === (cl.q != null));
      if (!ok) e.push(T(`Clue ${i + 1} is damaged.`, `Aanwijzing ${i + 1} is beschadigd.`));
      else if (!ev.test(cl, pz.sol)) e.push(T(`Clue ${i + 1} does not match where the people are.`, `Aanwijzing ${i + 1} klopt niet met waar de personen staan.`));
    });
    return e;
  }
  function solveCase(d) {
    const pz = fromData(d), r = solve(pz, pz.clues, 2);
    if (r.count < 2) return { count: r.count };
    const loose = range(pz.P).filter((p) => r.sols[0][p] !== r.sols[1][p]);
    return { count: 2, at: loose.map((p) => pz.sol[p]),
      msg: T('More than one solution: ' + loose.map((p) => nm(pz.names[p])).join(', ') + ' could also stand somewhere else. Add a clue about them.',
        'Meer dan één oplossing: ' + loose.map((p) => pz.names[p]).join(', ') + ' kunnen ook ergens anders staan. Voeg een aanwijzing over hen toe.') };
  }
  /** Add clues until there is one solution (like the generator), keeping the maker's own clues. */
  function autoClues(d) {
    const pz = fromData(d), cands = candidates(pz), ev = evaluator(pz), clues = pz.clues.slice(), per = Array(pz.P).fill(0);
    clues.forEach((cl) => per[cl.p]++);
    const key = (cl) => [cl.t, cl.p, cl.q, cl.k].join(':');
    let res = solve(pz, clues, 2), guard = 0;
    while (res.count > 1 && guard++ < 80) {
      const alt = res.sols.find((s) => s.some((c, i) => c !== pz.sol[i]));
      const have = new Set(clues.map(key));
      const elim = cands.filter((cl) => !have.has(key(cl)) && !ev.test(cl, alt));
      if (!elim.length) break;
      const ws = elim.map((cl) => cl.w / (1 + per[cl.p] * 1.6 + (cl.q != null ? per[cl.q] * 0.6 : 0)));
      let t = random() * ws.reduce((a, b) => a + b, 0), chosen = elim[0];
      for (let i = 0; i < elim.length; i++) { t -= ws[i]; if (t <= 0) { chosen = elim[i]; break; } }
      clues.push(chosen); per[chosen.p]++;
      res = solve(pz, clues, 2);
    }
    return clues.map(({ t, p, q, k }) => ({ t, p, q, k }));
  }
  /** Remove clues that are not needed for a unique solution (last added first). */
  function trimClues(d) {
    const pz = fromData(d), clues = pz.clues.slice();
    if (solve(pz, clues, 2).count !== 1) return clues;
    for (let i = clues.length - 1; i >= 0; i--) {
      const rest = clues.filter((_, j) => j !== i);
      if (solve(pz, rest, 2).count === 1) clues.splice(i, 1);
    }
    return clues;
  }
  function thumbCase(d) {
    const N = d.N, s = 48 / N;
    let out = '';
    for (let c = 0; c < N * N; c++) {
      const x = (c % N) * s, y = ((c / N) | 0) * s;
      out += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(s + 0.05).toFixed(2)}" height="${(s + 0.05).toFixed(2)}" fill="${floorOf(d.rooms[d.reg[c]])[1]}"/>`;
      if (d.furn[c]) out += `<rect x="${(x + s * 0.25).toFixed(2)}" y="${(y + s * 0.25).toFixed(2)}" width="${(s / 2).toFixed(2)}" height="${(s / 2).toFixed(2)}" rx="1" fill="${FURN[d.furn[c]] && FURN[d.furn[c]].stand ? 'rgba(35,31,42,.25)' : 'rgba(35,31,42,.55)'}"/>`;
    }
    let walls = '';
    for (let c = 0; c < N * N; c++) {
      const x = (c % N) * s, y = ((c / N) | 0) * s;
      if (c % N < N - 1 && d.reg[c] !== d.reg[c + 1]) walls += `M${(x + s).toFixed(2)} ${y.toFixed(2)}v${s.toFixed(2)}`;
      if (c + N < N * N && d.reg[c] !== d.reg[c + N]) walls += `M${x.toFixed(2)} ${(y + s).toFixed(2)}h${s.toFixed(2)}`;
    }
    out += `<path d="${walls}" stroke="${INK}" stroke-width="1.6" fill="none" stroke-linecap="square"/>`;
    d.sol.forEach((c, p) => { if (c >= 0) out += `<circle cx="${((c % N) * s + s / 2).toFixed(2)}" cy="${(((c / N) | 0) * s + s / 2).toFixed(2)}" r="${(s * 0.26).toFixed(2)}" fill="${p === N - 1 ? '#D6453D' : INK}"/>`; });
    return out + `<rect x="0.8" y="0.8" width="46.4" height="46.4" fill="none" stroke="${INK}" stroke-width="1.6"/>`;
  }

  function caseEditor(root, ed) {
    const { h, svg } = ed;
    const d = ed.data;
    const N = d.N, NN = N * N;
    let tab = ed.setting('mk-tab', 'rooms'), room = 0, furn = 'table', person = 0, painting = false, loose = [];
    const board = h('div', { class: 'md-board board mk-md-board' });
    board.style.gridTemplateColumns = `repeat(${N}, 1fr)`;
    const tools = h('div', { class: 'mk-md-tools' });
    const cells = range(NN).map((i) => {
      const el = h('div', { class: 'md-cell', role: 'button', tabindex: '0', 'aria-label': LET[i % N] + ((i / N | 0) + 1) });
      ed.on(el, 'pointerdown', (e) => { e.preventDefault(); painting = true; tap(i, true); });
      ed.on(el, 'keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(i, true); } });
      return el;
    });
    ed.on(window, 'pointerup', () => { painting = false; });
    // drag to paint rooms or furniture (also with a finger: the pointer stays captured by the first cell, so look it up)
    ed.on(board, 'pointermove', (e) => {
      if (!painting || (tab !== 'rooms' && tab !== 'furn')) return;
      const el = document.elementFromPoint(e.clientX, e.clientY), cell = el && el.closest('.md-cell'), i = cells.indexOf(cell);
      if (i >= 0) tap(i, false);
    });
    cells.forEach((c) => board.appendChild(c));
    const tabs = ed.seg([['rooms', T('Rooms', 'Kamers')], ['furn', T('Furniture', 'Meubels')], ['people', T('People', 'Personen')], ['clues', T('Clues', 'Aanwijzingen')], ['story', T('Story', 'Verhaal')]], tab, (v) => { tab = v; ed.setSetting('mk-tab', v); renderTools(); renderBoard(); });
    tabs.classList.add('scroll');

    function tap(i, first) {
      if (tab === 'rooms') {
        if (d.reg[i] === room) return;
        d.reg[i] = room;
      } else if (tab === 'furn') {
        const cur = d.furn[i];
        if (first && cur === furn) d.furn[i] = null;
        else if (furn === '_erase') d.furn[i] = null;
        else {
          d.furn[i] = furn;
          const p = d.sol.indexOf(i);
          if (p >= 0 && !FURN[furn].stand) d.sol[p] = -1;
        }
      } else if (tab === 'people') {
        if (!first) return;
        const at = d.sol.indexOf(i);
        if (at === person) d.sol[person] = -1;
        else {
          if (d.furn[i] && !FURN[d.furn[i]].stand) { App.toast(T('Nobody can stand on that.', 'Daar kan niemand op staan.')); return; }
          if (at >= 0) d.sol[at] = -1;
          d.sol[person] = i;
          const next = range(N).map((k) => (person + 1 + k) % N).find((k) => d.sol[k] < 0);
          if (next != null) person = next;
          renderTools();
        }
      } else return;
      App.sfx.tap();
      ed.change();
      renderBoard();
    }
    function renderBoard() {
      const rows = new Set(), cols = new Set();
      d.sol.forEach((c) => { if (c >= 0) { rows.add((c / N) | 0); cols.add(c % N); } });
      cells.forEach((el, i) => {
        const r = d.reg[i];
        el.className = 'md-cell fl-' + floorOf(d.rooms[r] || d.rooms[0])[0] + (d.furn[i] && !FURN[d.furn[i]].stand ? ' block' : '') + (loose.includes(i) ? ' mk-loose' : '')
          + (tab === 'rooms' && r === room ? ' mk-sel' : '') + (tab === 'people' && d.sol.indexOf(i) < 0 && (rows.has((i / N) | 0) || cols.has(i % N)) ? ' dim' : '');
        el.style.boxShadow = walls(d.reg, N, i);
        el.replaceChildren();
        if (d.furn[i]) el.appendChild(svg(FURN[d.furn[i]].art, 'fu', '0 0 40 40'));
        const p = d.sol.indexOf(i);
        if (p >= 0) el.appendChild(tile(d.names[p] || '?', p === N - 1));
      });
    }
    const swatch = (r) => h('i', { class: 'mk-sw', style: { background: floorOf(d.rooms[r])[1] } });
    function renderTools() {
      if (tab === 'rooms') {
        tools.replaceChildren(ed.panel(T('Rooms', 'Kamers'),
          ed.hint(T('Pick a room and paint its squares. Every room must be one piece of at least 2 squares.', 'Kies een kamer en schilder zijn vakjes. Elke kamer moet één geheel van minstens 2 vakjes zijn.')),
          h('div', { class: 'mk-md-pal mk-md-rooms' }, d.rooms.map((name, r) => h('div', { class: 'mk-md-room' + (r === room ? ' on' : '') },
            h('button', { class: 'mk-md-pick', 'aria-pressed': String(r === room), onclick: () => { room = r; renderTools(); renderBoard(); } }, swatch(r), rn(name)),
            h('select', { class: 'mk-md-rename', 'aria-label': T('Room', 'Kamer'), onchange: (e) => { d.rooms[r] = e.target.value; ed.change(); renderTools(); renderBoard(); } },
              ROOMS.filter((x) => x === name || !d.rooms.includes(x)).map((x) => h('option', { value: x, selected: x === name }, rn(x))))))),
          ed.tools(
            ed.btn(T('Add room', 'Kamer erbij'), () => {
              if (d.rooms.length >= N + 1) { App.toast(T('That is the maximum', 'Dat is het maximum')); return; }
              const next = ROOMS.find((x) => !d.rooms.includes(x));
              d.rooms.push(next); room = d.rooms.length - 1; ed.change(); renderTools(); renderBoard();
            }, '', 'plus'),
            ed.btn(T('Remove room', 'Kamer weg'), () => {
              if (d.rooms.length <= 3) { App.toast(T('A house needs at least 3 rooms', 'Een huis heeft minstens 3 kamers nodig')); return; }
              const gone = d.rooms.length - 1;
              d.reg = d.reg.map((r) => (r === gone ? 0 : r)); ed.data.reg = d.reg;
              d.clues = d.clues.filter((cl) => !(['room', 'nroom'].includes(cl.t) && cl.k === gone)); ed.data.clues = d.clues;
              d.rooms.pop(); room = Math.min(room, d.rooms.length - 1); ed.change(); renderTools(); renderBoard();
            }, 'ghost', 'x')),
          ed.tools(
            ed.btn(T('New floor plan', 'Nieuwe plattegrond'), () => {
              let reg = null;
              for (let i = 0; i < 200 && !reg; i++) reg = regions(N, d.rooms.length);
              if (!reg) return;
              d.reg = reg; ed.data.reg = reg; ed.change(); renderBoard();
            }, '', 'restart'))));
      } else if (tab === 'furn') {
        tools.replaceChildren(ed.panel(T('Furniture', 'Meubels'),
          ed.hint(T('Tables, plants, bookcases and pianos block a square. Chairs, rugs and sofas can be stood on (and make good clues).', 'Tafels, planten, kasten en piano’s blokkeren een vakje. Op stoelen, tapijten en banken kun je staan (en ze geven goede aanwijzingen).')),
          h('div', { class: 'mk-md-pal mk-md-furns' }, Object.keys(FURN).map((k) => h('button', { class: 'mk-md-furn' + (k === furn ? ' on' : ''), 'aria-pressed': String(k === furn), title: T(FURN[k].en, FURN[k].de), onclick: () => { furn = k; renderTools(); } },
            svg(FURN[k].art, null, '0 0 40 40'), h('span', null, T(FURN[k].en.replace(/^an? /, ''), FURN[k].de.replace(/^een /, ''))))).concat(
            h('button', { class: 'mk-md-furn' + (furn === '_erase' ? ' on' : ''), 'aria-pressed': String(furn === '_erase'), onclick: () => { furn = '_erase'; renderTools(); } }, App.icon('erase'), h('span', null, T('Eraser', 'Gum')))))));
      } else if (tab === 'people') {
        const placed = d.sol.filter((c) => c >= 0).length;
        tools.replaceChildren(ed.panel(T('People', 'Personen'),
          h('p', { class: 'mk-md-status' }, T(`${placed} of ${N} on the board`, `${placed} van ${N} op het bord`)),
          ed.hint(T('Pick a person and tap a square. One person per row and column; exactly one suspect shares the room of the victim (†): the murderer. Give them names of your own if you like.', 'Kies een persoon en tik op een vakje. Eén persoon per rij en kolom; precies één verdachte deelt de kamer met het slachtoffer (†): de dader. Geef ze gerust je eigen namen.')),
          h('div', { class: 'mk-md-people' }, d.names.map((name, p) => {
            const input = h('input', { class: 'input', value: name, maxlength: 12, 'aria-label': T('Name', 'Naam'), oninput: () => { d.names[p] = input.value.trim(); ed.change(); renderBoard(); } });
            return h('div', { class: 'mk-md-person' + (p === person ? ' on' : '') },
              h('button', { class: 'mk-md-pick', 'aria-pressed': String(p === person), onclick: () => { person = p; renderTools(); } }, tile(name || '?', p === N - 1), d.sol[p] >= 0 ? App.icon('check') : null),
              input);
          })),
          ed.tools(ed.btn(T('Clear people', 'Personen wissen'), () => { d.sol.fill(-1); person = 0; ed.change(); renderTools(); renderBoard(); }, 'ghost', 'erase'))));
      } else if (tab === 'clues') {
        const pz = fromData(d), ready = validateCase(Object.assign({}, d, { clues: [] })).length === 0;
        const list = h('ol', { class: 'mk-md-clues' }, d.clues.map((cl, i) => h('li', null, h('span', null, clueText(pz, cl)),
          h('button', { class: 'icon-btn', 'aria-label': T('Remove clue', 'Aanwijzing weg'), onclick: () => { d.clues.splice(i, 1); ed.change(); renderTools(); } }, App.icon('x')))));
        const btns = ed.tools(
          ed.btn(T('Add clue', 'Toevoegen'), () => ready && pickClue(pz), '', 'plus'),
          ed.btn(T('Fill in', 'Aanvullen'), () => { if (!ready) return; d.clues = autoClues(d); ed.data.clues = d.clues; ed.change(); renderTools(); App.sfx.good(); }, '', 'bulb'),
          ed.btn(T('Remove unneeded', 'Overbodige weg'), () => { if (!ready) return; const before = d.clues.length; d.clues = trimClues(d); ed.data.clues = d.clues; ed.change(); renderTools(); App.toast(T((before - d.clues.length) + ' removed', (before - d.clues.length) + ' weggehaald')); }, '', 'erase'));
        btns.querySelectorAll('.btn').forEach((b) => { b.disabled = !ready; });
        tools.replaceChildren(ed.panel(T('Clues', 'Aanwijzingen'),
          h('p', { class: 'mk-md-status' }, T(`${d.clues.length} ${d.clues.length === 1 ? 'clue' : 'clues'}`, `${d.clues.length} ${d.clues.length === 1 ? 'aanwijzing' : 'aanwijzingen'}`)),
          ed.hint(ready ? T('Clues must be true and together leave exactly one solution. Add them yourself, or let Playdeck fill in what is missing.', 'Aanwijzingen moeten kloppen en samen precies één oplossing overlaten. Voeg ze zelf toe, of laat Playdeck aanvullen wat er nog mist.')
            : T('First finish the rooms and the people; then you can add clues.', 'Maak eerst de kamers en de personen af; daarna kun je aanwijzingen toevoegen.')),
          d.clues.length ? list : null,
          btns));
      } else if (tab === 'story') {
        d.story = d.story || { title: '', text: '' };
        const ti = h('input', { class: 'input', id: 'mk-md-title', value: d.story.title || '', maxlength: 60, placeholder: T('The case of the missing pearls', 'De zaak van de verdwenen parels'), oninput: () => { d.story.title = ti.value; ed.change(); } });
        const tx = h('textarea', { class: 'input mk-textarea', id: 'mk-md-text', maxlength: 400, rows: 5, placeholder: T('During the summer party, the butler found the victim in the library…', 'Tijdens het zomerfeest vond de butler het slachtoffer in de bibliotheek…'), oninput: () => { d.story.text = tx.value; ed.change(); } }, d.story.text || '');
        tools.replaceChildren(ed.panel(T('Story', 'Verhaal'),
          ed.hint(T('Optional: without a story Playdeck writes one. Don’t give away the murderer!', 'Optioneel: zonder verhaal schrijft Playdeck er een. Verraad de dader niet!')),
          h('label', { class: 'mk-md-label', for: 'mk-md-title' }, T('Title', 'Titel')), ti,
          h('label', { class: 'mk-md-label', for: 'mk-md-text' }, T('What happened', 'Wat er gebeurde')), tx));
      }
    }
    function clueText(pz, cl) {
      return clueParts(pz, cl).map((x) => (typeof x === 'string' ? x : x.person != null ? nm(pz.names[x.person]) : rn(pz.rooms[x.room]))).join('');
    }
    function pickClue(pz) {
      const have = new Set(d.clues.map((cl) => [cl.t, cl.p, cl.q, cl.k].join(':')));
      const all = candidates(pz).filter((cl) => !have.has([cl.t, cl.p, cl.q, cl.k].join(':')));
      let who = person;
      App.modal((close) => {
        const listEl = h('div', { class: 'mk-md-pick-list' });
        const draw = () => listEl.replaceChildren(...all.filter((cl) => cl.p === who).map((cl) => h('button', { class: 'btn block', onclick: () => {
          d.clues.push({ t: cl.t, p: cl.p, q: cl.q, k: cl.k }); ed.change(); close(); renderTools(); App.sfx.tap();
        } }, clueText(pz, cl))));
        const sel = h('select', { class: 'input', onchange: () => { who = +sel.value; draw(); } }, d.names.map((n, p) => h('option', { value: p, selected: p === who }, n + (p === N - 1 ? ' †' : ''))));
        draw();
        return [h('h2', null, T('Add a clue', 'Aanwijzing toevoegen')), h('p', { class: 'sub' }, T('Only true clues are listed. About:', 'Alleen kloppende aanwijzingen staan erbij. Over:')), sel, listEl];
      }, { wide: true });
    }
    ed.onCheck((res) => {
      loose = res.solve && res.solve.count === 2 && res.solve.at ? res.solve.at : [];
      renderBoard();
    });
    root.append(h('div', { class: 'mk-md' },
      h('div', { class: 'mk-md-main' }, tabs, h('div', { class: 'md-boardwrap mk-md-wrap' }, board)),
      tools));
    renderTools(); renderBoard();
  }

  const CREATE = {
    check: 'unique',
    sizes: [[5, T('5×5 · 4 suspects', '5×5 · 4 verdachten')], [6, T('6×6 · 5 suspects', '6×6 · 5 verdachten')], [7, T('7×7 · 6 suspects', '7×7 · 6 verdachten')], [8, T('8×8 · 7 suspects', '8×8 · 7 verdachten')]],
    blank: (n) => blankCase(n),
    editor: caseEditor,
    validate: validateCase,
    solve: solveCase,
    texts: (d) => (d.names || []).concat(d.story ? [d.story.title || '', d.story.text || ''] : []).filter(Boolean),
    summary: (d) => T(`${d.N}×${d.N} · ${d.N - 1} suspects · ${d.clues.length} clues`, `${d.N}×${d.N} · ${d.N - 1} verdachten · ${d.clues.length} aanwijzingen`),
    thumb: thumbCase,
    css: `
    .mk-md { display: flex; flex-direction: column; gap: 16px; align-items: center; width: 100%; }
    .mk-md-main { display: flex; flex-direction: column; align-items: center; gap: 12px; width: 100%; max-width: 470px; min-width: 0; }
    .mk-md-wrap { grid-template-columns: 1fr; grid-template-rows: 1fr; width: 100%; }
    .mk-md-board { touch-action: none; }
    .mk-md-board .md-cell.mk-sel::after { content: ""; position: absolute; inset: 0; box-shadow: inset 0 0 0 3px rgba(255, 255, 255, .7); pointer-events: none; z-index: 2; }
    .mk-md-board .md-cell.mk-loose::before { background: rgba(214, 69, 61, .28); }
    .mk-md-tools { display: flex; flex-direction: column; gap: 14px; width: 100%; max-width: 470px; }
    @container mk-stage (min-width: 740px) {
      .mk-md { display: grid; grid-template-columns: minmax(0, 470px) minmax(240px, 300px); justify-content: center; align-items: start; gap: 22px; }
    }
    .mk-md-status { margin: 0; font: 850 15px/1.35 var(--round); color: var(--ink); font-variant-numeric: tabular-nums; }
    .mk-md-label { margin: 2px 0 -4px; font: 800 12.5px/1.2 var(--round); color: var(--ink-2); }
    .mk-md-pal { display: flex; flex-wrap: wrap; gap: 6px; }
    .mk-md-rooms { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); }
    .mk-md-room { display: flex; align-items: center; justify-content: space-between; gap: 2px; min-width: 0; border-radius: 10px; background: var(--surface-2); padding: 2px; }
    .mk-md-room .mk-md-pick { flex: 1; min-width: 0; justify-content: flex-start; }
    .mk-md-room.on, .mk-md-person.on { outline: 2px solid var(--ink); }
    .mk-md-pick { display: inline-flex; align-items: center; gap: 6px; padding: 6px 8px; border: 0; background: none; color: var(--ink); font: inherit; font-size: 13px; font-weight: 650; cursor: pointer; }
    .mk-md-rename { appearance: none; -webkit-appearance: none; width: 24px; height: 28px; border: 0; border-radius: 7px; color: transparent; cursor: pointer; font: inherit; font-size: 14px;
      background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23999' stroke-width='2.5' stroke-linecap='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E") center / 14px no-repeat; }
    .mk-md-rename:hover { background-color: var(--surface-3); }
    .mk-md-rename option { color: var(--ink); background: var(--surface); }
    .mk-sw { width: 16px; height: 16px; border-radius: 5px; border: 1.5px solid ${INK}; display: inline-block; }
    .mk-md-furn { display: flex; flex-direction: column; align-items: center; gap: 2px; width: 70px; padding: 6px 4px; border-radius: 10px; border: 2px solid transparent; background: var(--surface-2); color: var(--ink); font: inherit; font-size: 11.5px; cursor: pointer; }
    .mk-md-furn svg { width: 34px; height: 34px; }
    .mk-md-furn.on { border-color: var(--ink); }
    .mk-md-people { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
    .mk-md-person { display: flex; align-items: center; gap: 4px; border-radius: 10px; background: var(--surface-2); padding: 3px; }
    .mk-md-person .md-pt { width: 34px; flex: none; animation: none; }
    .mk-md-person .md-pt b { font-size: 9px; }
    .mk-md-person .mk-md-pick { padding: 2px; position: relative; }
    .mk-md-person .mk-md-pick > svg { position: absolute; right: -4px; top: -4px; width: 14px; height: 14px; color: var(--ok); background: var(--surface); border-radius: 50%; }
    .mk-md-person .input { height: 34px; padding: 0 8px; font-size: 14px; min-width: 0; }
    .mk-md-clues { margin: 0; padding: 0; list-style: none; counter-reset: clue; display: flex; flex-direction: column; gap: 6px; font-size: 13.5px; line-height: 1.35; }
    .mk-md-clues li { counter-increment: clue; display: flex; align-items: center; gap: 8px; padding: 4px 4px 4px 10px; border-radius: 10px; background: var(--surface-2); }
    .mk-md-clues li::before { content: counter(clue); flex: none; min-width: 14px; font: 850 13px var(--round); color: var(--muted); font-variant-numeric: tabular-nums; }
    .mk-md-clues li > span { flex: 1; min-width: 0; }
    .mk-md-clues .icon-btn { flex: none; width: 28px; height: 28px; }
    .mk-md-pick-list { display: flex; flex-direction: column; gap: 6px; margin-top: 10px; max-height: 50vh; overflow: auto; }
    .mk-md-pick-list .btn { justify-content: flex-start; text-align: left; white-space: normal; height: auto; padding: 8px 12px; }
    .mk-textarea { height: auto; padding: 10px 14px; resize: vertical; }
    `,
  };

  App.register({
    id: 'murderdoku',
    by: 'IAMichan', added: '2026-12-07',
    changes: [{ by: 'IAMichan', date: '2026-12-08', what: T('Make your own cases in the editor and share them in the gallery.', 'Maak je eigen zaken in de editor en deel ze in de galerij.') },
      { by: 'IAMichan', date: '2026-12-09', what: T('A guided first round.', 'Een begeleid eerste potje.') },
      { by: 'IAMichan', date: '2026-12-09', what: T('Sandbox: play with the rooms, furniture, extra clues and a time limit.', 'Zandbak: speel met de kamers, meubels, extra aanwijzingen en een tijdslimiet.') },
      { by: 'IAMichan', date: '2026-12-11', what: T('Endless levels after the last level, each a little harder.', 'Eindeloze levels na het laatste level, telkens iets moeilijker.') },
      { by: 'IAMichan', date: '2026-12-12', what: T('Fits a phone on its side.', 'Past op een liggende telefoon.') }
    ],
    tutorial: {
      options: { level: 'easy', var: 'std' },
      seed: 1313,
      steps: [
        { target: '.md-boardwrap', text: T('A murder in the house! This is the floor plan: thick walls separate the rooms. Put every person on the right square.', 'Een moord in huis! Dit is de plattegrond: dikke muren scheiden de kamers. Zet iedere persoon op het juiste vakje.') },
        { target: '.md-clues', text: T('The clues tell you where everyone stood. Every row and every column holds exactly one person.', 'De aanwijzingen vertellen waar iedereen stond. In elke rij en elke kolom staat precies één persoon.') },
        { target: '.md-roster', waitFor: 'pick', text: T('Choose a person here.', 'Kies hier een persoon.') },
        { target: '.md-board', waitFor: 'place', text: T('Now tap a square to put them there. Tap them again to take them off. Nobody can stand on a table, plant or bookcase.', 'Tik nu op een vakje om die persoon daar te zetten. Tik nog eens om weg te halen. Op een tafel, plant of kast kan niemand staan.') },
        { target: '.md-clues .md-clue', waitFor: 'clue', text: T('Tap a clue to tick it off once you have used it.', 'Tik op een aanwijzing om hem af te strepen als je hem gebruikt hebt.') },
        { target: '.md-rule', text: T('The murderer is the only suspect in the same room as the victim. Now solve the case!', 'De dader is de enige verdachte in dezelfde kamer als het slachtoffer. Los nu de zaak op!') },
      ],
    },
    tune: TUNE,
    name: T('Murderdoku', 'Moorddoku'),
    cat: 'logic',
    badge: T('New', 'Nieuw'),
    /** Illustration for the home screen suggestion: a small floor plan with rooms, suspects and the victim. */
    preview() {
      const h = App.h;
      App.injectCss('murderdoku', css);
      const reg = [0, 0, 1, 1, 1, 0, 0, 1, 2, 2, 3, 3, 4, 2, 2, 3, 3, 4, 4, 2, 3, 4, 4, 4, 2];
      const fl = ['wood', 'garden', 'checker', 'tiles', 'marble'];
      const furn = { 0: 'plant', 7: 'bookcase', 11: 'chair', 14: 'table', 20: 'rug', 22: 'plant' };
      const who = { 1: 'Anna', 8: 'Daan', 12: 'Eva', 15: 'Gijs', 23: 'Floor' };
      return h('div', { class: 'md-mini' }, reg.map((r, i) => {
        const cell = h('div', { class: 'fl-' + fl[r], style: { boxShadow: walls(reg, 5, i).replace(/2\.5px/g, '1.8px') } });
        if (furn[i]) cell.appendChild(App.svg(FURN[furn[i]].art, 'fu', '0 0 40 40'));
        if (who[i]) cell.appendChild(tile(who[i], false));
        if (i === 19) cell.appendChild(tile('Victor', true));
        return cell;
      }));
    },
    daily: true,
    score: { unit: 'time', better: 'min' },
    desc: T('Place every suspect and unmask the murderer.', 'Plaats elke verdachte en ontmasker de dader.'),
    tags: 'moord detective murder deductie sudoku',
    icon: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.6-4.6"/><circle cx="10.5" cy="9" r="1.8"/><path d="M7.3 13.6c.7-1.3 1.8-2 3.2-2s2.5.7 3.2 2"/>',
    bestLabel: (s) => { const v = s.get('stat:solved', 0); return v ? T(v + ' solved', v + ' opgelost') : null; },
    controls: [
      { keys: 'Arrows', pad: 'dpad', do: T('Choose a square', 'Kies een vak') },
      { keys: ['Enter', 'Space'], pad: 'A', touch: T('Tap a square', 'Tik op een vak'), do: T('Place the chosen person', 'Gekozen persoon neerzetten') },
      { keys: 'X', pad: 'X', touch: T('Tap Cross, then a square', 'Tik op Kruisje, dan op een vak'), do: T('Cross out a square', 'Vak wegkruisen') },
      { keys: '1-9', pad: ['LT', 'RT'], touch: T('Tap a person below the plan', 'Tik op een persoon onder de plattegrond'), do: T('Choose a person', 'Kies een persoon') },
    ],
    help: T(`<p>A murder has been committed in the manor. You see the floor plan from above: thick walls separate the rooms. Put every person on the right square using the clues.</p>
      <h3>Rules</h3><ul>
      <li>Every <b>row</b> and every <b>column</b> holds exactly one person.</li>
      <li>Nobody can stand on a <b>table</b>, <b>plant</b>, <b>bookcase</b> or <b>piano</b>. A <b>chair</b>, <b>rug</b> or <b>sofa</b> is fine.</li>
      <li>"Next to" means directly above, below, left or right.</li>
      <li>All clues are true and there is exactly one solution.</li>
      <li>The <b>murderer</b> is the only suspect who was in the same room as the victim (†).</li></ul>
      <h3>Controls</h3><ul>
      <li>Choose a person below the floor plan and tap a square to place them. Tap again to remove them.</li>
      <li>Switch to <b>Cross</b> to rule out squares.</li>
      <li>Tap a clue to tick it off.</li></ul>
      <h3>Variants</h3><ul>
      <li><b>Manor</b>: a big 8×8 house with seven suspects and seven rooms.</li>
      <li><b>Time race</b>: solve the case before time runs out (3 minutes on Easy up to 15 minutes in the Manor).</li>
      <li><b>No crosses</b>: you can’t cross off squares and the helper shading is off. It’s all in your head.</li></ul>
      <p>In the <b>levels</b> you solve 100 fixed cases, each with its own story. Fast and without hints earns three stars.</p>`, `<p>Er is een moord gepleegd in het landhuis. Je ziet de plattegrond van bovenaf: dikke muren scheiden de kamers. Zet iedere persoon op het juiste vakje met behulp van de aanwijzingen.</p>
      <h3>Regels</h3><ul>
      <li>In elke <b>rij</b> en elke <b>kolom</b> staat precies één persoon.</li>
      <li>Op een <b>tafel</b>, <b>plant</b>, <b>kast</b> of <b>piano</b> kan niemand staan. Op een <b>stoel</b>, <b>tapijt</b> of <b>bank</b> wel.</li>
      <li>"Naast" betekent direct boven, onder, links of rechts.</li>
      <li>Alle aanwijzingen zijn waar en er is precies één oplossing.</li>
      <li>De <b>dader</b> is de enige verdachte die in dezelfde kamer stond als het slachtoffer (†).</li></ul>
      <h3>Bediening</h3><ul>
      <li>Kies een persoon onder de plattegrond en tik op een vakje om die persoon te plaatsen. Tik nog eens om weg te halen.</li>
      <li>Schakel naar <b>Kruisje</b> om vakjes uit te sluiten.</li>
      <li>Tik op een aanwijzing om hem af te strepen.</li></ul>
      <h3>Varianten</h3><ul>
      <li><b>Landhuis</b>: een groot huis van 8×8 met zeven verdachten en zeven kamers.</li>
      <li><b>Tijdrace</b>: los de zaak op voor de tijd om is (3 minuten op Makkelijk tot 15 minuten in het Landhuis).</li>
      <li><b>Geen kruisjes</b>: je kunt geen vakjes afstrepen en de hulparcering staat uit. Alles in je hoofd.</li></ul>
      <p>In de <b>levels</b> los je 100 vaste zaken op, elk met een eigen verhaal. Snel en zonder hints levert drie sterren op.</p>`),
    levels: {
      count: CASES.length,
      get: (k) => caseLevel(CASES[k - 1]),
      endless: (k) => caseLevel(endlessCase(k)),
      worlds: [[T('The summer house', 'Het tuinhuis'), 1], [T('The vicarage', 'De pastorie'), 21], [T('The castle', 'Het kasteel'), 46], [T('The grand manor', 'Het grote landhuis'), 71], [T('Chief inspector', 'Hoofdinspecteur'), 91]],
    },
    achievements: [
      { id: 'xl', name: T('Lord of the manor', 'Heer van het landhuis'), desc: T('Solve a case in the grand manor.', 'Los een zaak op in het grote landhuis.'), icon: 'crown', test: (e) => e.win && e.data && e.data.level === 'xl' },
      { id: 'race', name: T('Swift justice', 'Snelrecht'), desc: T('Solve a case in a time race.', 'Los een zaak op in een tijdrace.'), icon: 'clock', test: (e) => e.win && e.data && e.data.limit > 0 },
      { id: 'nocross', name: T('All in your head', 'Alles in je hoofd'), desc: T('Solve a case without crosses.', 'Los een zaak op zonder kruisjes.'), icon: 'bulb', test: (e) => e.win && e.data && e.data.nocross },
      { id: 'sherlock', name: 'Sherlock', desc: T('Solve Hard or the Manor without hints.', 'Los Moeilijk of het Landhuis op zonder hints.'), icon: 'search', test: (e) => e.win && e.hints === 0 && e.data && (e.data.level === 'hard' || e.data.level === 'xl') },
      { id: 'fast', name: T('Quick sleuth', 'Vlotte speurneus'), desc: T('Solve an easy case within 1 minute.', 'Los een makkelijke zaak op binnen 1 minuut.'), icon: 'bolt', test: (e) => e.win && e.data && e.data.level === 'easy' && e.score <= 60 },
      { id: 'cases25', name: T('Detective', 'Rechercheur'), desc: T('Solve 25 cases.', 'Los 25 zaken op.'), icon: 'medal', test: () => App.records('murderdoku').get('stat:solved', 0) >= 25 },
      { id: 'cases100', name: T('Chief inspector', 'Hoofdinspecteur'), desc: T('Solve 100 cases.', 'Los 100 zaken op.'), icon: 'trophy', test: () => App.records('murderdoku').get('stat:solved', 0) >= 100 },
    ],
    css,
    create: CREATE,
    mount(root, ctx) {
      const { h, svg } = ctx;
      const isLevel = ctx.mode === 'level';
      const custom = ctx.custom ? fromData(ctx.custom) : null; // Make: a case someone made themselves
      const fixed = isLevel || !!custom;
      let level = custom ? custom.level : isLevel ? lvOpt(ctx, 'level', 'easy') : ctx.option('level', 'easy');
      if (!LEVELS[level]) level = 'easy';
      const v = fixed ? 'std' : vOpt(ctx, 'var', 'std');
      const limit = custom ? 0 : isLevel ? lvOpt(ctx, 'limit', 0) : ctx.tune('limit') || (v === 'race' ? RACE[level] : 0);
      // the Sandbox's own values; a saved Sandbox case only continues while they stay the same
      const tk = ctx.sandbox ? ['rooms', 'furn', 'extra', 'limit'].map((k) => ctx.tune(k)).join() : undefined;
      const nocross = custom ? false : isLevel ? !!lvOpt(ctx, 'nocross', 0) : v === 'nocross';
      let pz, place, marks, done, hints, mode = 'place', sel = 0, finished = false, caseNo;
      const saved = ctx.load();
      const resume = saved && saved.pz && !saved.finished && saved.pz.level === level && (saved.v || 'std') === v && saved.tk === tk;
      if (resume) {
        ({ pz, place, marks, done, hints, caseNo } = saved);
        level = pz.level;
      } else newCase();

      function newCase() {
        if (custom) {
          pz = JSON.parse(JSON.stringify(custom));
          if (!pz.story) pz.story = story(ctx.rng, pz.names[pz.victim], pz.P - 1);
        } else if (!ctx.sandbox) pz = generate(level, ctx.rng);
        else {
          try { pz = generate(level, ctx.rng, { rooms: LEVELS[level].rooms + ctx.tune('rooms'), furn: ctx.tune('furn') }); } catch { pz = generate(level, ctx.rng); } // never seen, but a case is always better than none
          const k = ctx.tune('extra');
          if (k) { // extra clues: true ones that are not on the list yet
            const has = new Set(pz.clues.map((c) => [c.t, c.p, c.q, c.k].join())), more = [];
            for (const c of ctx.shuffle(candidates(pz))) {
              const key = [c.t, c.p, c.q, c.k].join();
              if (more.length >= k) break;
              if (!has.has(key)) { has.add(key); more.push({ t: c.t, p: c.p, q: c.q, k: c.k }); }
            }
            pz.clues = pz.clues.concat(more).sort((a, b) => a.p - b.p || (a.q == null) - (b.q == null));
          }
        }
        place = Array(pz.P).fill(-1);
        marks = [];
        done = [];
        hints = 0;
        if (custom) caseNo = '★';
        else if (isLevel) caseNo = ctx.session.level;
        else if (ctx.session.tutorial) caseNo = 1; // a practice round does not count as a case of its own
        else { caseNo = ctx.stat('case', 0) + 1; ctx.setStat('case', caseNo); }
      }
      const persist = () => ctx.save({ pz, place, marks, done, hints, caseNo, time: timer.get(), finished, v, tk });

      const bar = ctx.bar([
        { key: 'case', label: T('Case', 'Zaak'), value: custom ? caseNo : '#' + caseNo },
        { key: 'time', label: limit ? T('Left', 'Nog') : T('Time', 'Tijd'), value: limit ? ctx.fmtTime(limit) : '0:00' },
        { key: 'left', label: T('To place', 'Te plaatsen'), value: '' },
      ]);
      let ready = false;
      const timer = ctx.timer((s) => {
        if (!limit) { bar.set('time', ctx.fmtTime(s)); return; }
        bar.set('time', ctx.fmtTime(Math.max(0, limit - s)));
        bar.querySelectorAll('.stat')[1].classList.toggle('warn', limit - s <= 20);
        if (s >= limit && ready && !finished) timeUp();
      });
      timer.reset(resume ? saved.time || 0 : 0);

      const seg = fixed ? null : ctx.optionSeg('level', Object.entries(LEVELS).map(([k, x]) => [k, x.label]), 'easy');
      const vseg = fixed || ctx.locked ? null : ctx.choice(VARS, v, (nv) => { ctx.setSetting('var', nv); ctx.clearSave(); ctx.restart(); }, 'var');
      const modeSeg = ctx.seg([['place', T('Place', 'Plaatsen')], ['cross', T('Cross', 'Kruisje')]], mode, (x) => (mode = x));

      const boardEl = h('div', { class: 'md-board board' });
      const colLbl = h('div', { class: 'md-lbl' });
      const rowLbl = h('div', { class: 'md-lbl' });
      const roster = h('div', { class: 'md-roster' });
      const clueBox = h('div', { class: 'md-clues' });
      const dossier = h('div', { class: 'md-dossier', 'aria-live': 'polite' });
      const msg = h('div', { class: 'g-msg' });

      const N = pz.N;
      boardEl.style.gridTemplateColumns = `repeat(${N}, 1fr)`;
      colLbl.style.gridTemplateColumns = `repeat(${N}, 1fr)`;
      rowLbl.style.gridTemplateRows = `repeat(${N}, 1fr)`;
      for (let i = 0; i < N; i++) { colLbl.appendChild(h('span', null, LET[i])); rowLbl.appendChild(h('span', null, i + 1)); }

      const isVictim = (p) => p === pz.victim;
      const cells = range(N * N).map((i) => {
        const r = pz.reg[i], f = pz.furn[i];
        const el = h('div', {
          class: 'md-cell fl-' + floorOf(pz.rooms[r])[0] + (f && !FURN[f].stand ? ' block' : ''),
          style: { boxShadow: walls(pz.reg, N, i) },
          onclick: () => tapCell(i),
          role: 'button',
          'aria-label': rn(pz.rooms[r]) + ', ' + LET[i % N] + ((i / N | 0) + 1) + (f ? ', ' + T(FURN[f].en.replace(/^an? /, ''), FURN[f].de.replace(/^een /, '')) : ''),
        });
        el.title = rn(pz.rooms[r]) + (f ? ' · ' + T(FURN[f].en.replace(/^an? /, ''), FURN[f].de.replace(/^een /, '')) : '');
        return el;
      });
      cells.forEach((c) => boardEl.appendChild(c));

      // room labels: middle of the longest contiguous strip in the bottom row of each room,
      // on the wall if there is a room below, otherwise just inside the outer wall
      const labels = h('div', { class: 'md-rooms' });
      pz.rooms.forEach((name, r) => {
        let maxY = -1;
        pz.reg.forEach((rr, i) => { if (rr === r) maxY = Math.max(maxY, (i / N) | 0); });
        let best = null, run = null;
        for (let x = 0; x <= N; x++) {
          const inRoom = x < N && pz.reg[maxY * N + x] === r;
          if (inRoom) run = run ? [run[0], x] : [x, x];
          if ((!inRoom || x === N) && run) { if (!best || run[1] - run[0] > best[1] - best[0]) best = run; run = null; }
        }
        const bottom = maxY === N - 1;
        labels.appendChild(h('span', {
          class: 'md-rl' + (bottom ? ' bottom' : ''),
          style: { left: ((best[0] + best[1] + 1) / 2 / N) * 100 + '%', top: ((maxY + 1) / N) * 100 + '%' },
        }, rn(name)));
      });
      boardEl.appendChild(labels);

      function renderCells() {
        const usedR = new Set(), usedC = new Set();
        place.forEach((c) => { if (c >= 0) { usedR.add((c / N) | 0); usedC.add(c % N); } });
        const assist = !nocross && ctx.setting('assist', true);
        cells.forEach((el, i) => {
          el.replaceChildren();
          const f = pz.furn[i];
          const p = place.indexOf(i);
          if (f) el.appendChild(svg(FURN[f].art, 'fu', '0 0 40 40'));
          if (p >= 0) el.appendChild(tile(pz.names[p], isVictim(p), el._wrong ? ' wrong' : ''));
          else if (marks.includes(i)) el.appendChild(svg('<path d="M6 6l12 12M18 6L6 18"/>', 'x'));
          el.classList.toggle('dim', assist && p < 0 && !(f && !FURN[f].stand) && (usedR.has((i / N) | 0) || usedC.has(i % N)));
        });
        bar.set('left', place.filter((c) => c < 0).length);
      }

      const mini = (p) => { const m = h('span', { class: 'mini' }); m.appendChild(svg(portrait(look(pz.names[p], isVictim(p))), null, '0 0 40 40')); return m; };
      function renderRoster() {
        roster.replaceChildren(...range(pz.P).map((p) => h('button', {
          class: 'md-p' + (p === sel ? ' sel' : '') + (place[p] >= 0 ? ' placed' : '') + (isVictim(p) ? ' victim' : ''),
          'aria-pressed': p === sel ? 'true' : 'false',
          onclick: () => { sel = p; mode = 'place'; modeSeg.querySelectorAll('button').forEach((b, i) => b.classList.toggle('active', i === 0)); renderRoster(); ctx.tutorialStep('pick'); },
        }, mini(p), h('span', { class: 'nm' }, nm(pz.names[p]) + (isVictim(p) ? ' †' : '')))));
        // keep the chosen person in view in the horizontal strip, without moving the page
        const b = roster.children[sel];
        if (b && roster.scrollWidth > roster.clientWidth) {
          const l = b.offsetLeft - roster.offsetLeft, r = l + b.offsetWidth;
          if (l < roster.scrollLeft) roster.scrollTo({ left: l - 8, behavior: 'smooth' });
          else if (r > roster.scrollLeft + roster.clientWidth) roster.scrollTo({ left: r - roster.clientWidth + 8, behavior: 'smooth' });
        }
        renderClues();
      }

      const toggleDone = (idx) => { const j = done.indexOf(idx); if (j >= 0) done.splice(j, 1); else done.push(idx); ctx.sfx.tap(); renderClues(); persist(); ctx.tutorialStep('clue'); };
      const about = (cl, p) => cl.p === p || cl.q === p;
      function renderClues() {
        const who = (p) => { const i = h('i'); i.appendChild(svg(portrait(look(pz.names[p], isVictim(p))), null, '0 0 40 40')); return h('span', { class: 'md-who' + (isVictim(p) ? ' victim' : '') }, i, nm(pz.names[p])); };
        const room = (k) => h('span', { class: 'md-room', style: { background: floorOf(pz.rooms[k])[1] } }, rn(pz.rooms[k]));
        clueBox.replaceChildren(
          pz.story ? h('div', { class: 'md-story' }, h('b', null, pz.story.title), pz.story.text) : '',
          h('h4', null, h('span', null, T('Clues ', 'Aanwijzingen '), h('span', { style: { opacity: .45, fontWeight: 700 } }, done.length + '/' + pz.clues.length)), h('small', null, custom ? '' : T('Case #', 'Zaak #') + caseNo)),
          ...pz.clues.map((cl, idx) => row(cl, idx, about(cl, sel) ? ' mine' : '')));
        // dossier: everything known about the chosen person, right below the strip
        const mine = pz.clues.map((cl, idx) => [cl, idx]).filter(([cl]) => about(cl, sel));
        dossier.setAttribute('aria-label', T('Clues about ', 'Aanwijzingen over ') + nm(pz.names[sel]));
        dossier.replaceChildren(
          ...(mine.length ? mine.map(([cl, idx]) => row(cl, idx, '')) : [h('div', { class: 'md-none' }, T('No clues mention this person directly.', 'Geen aanwijzingen gaan direct over deze persoon.'))]));
        function row(cl, idx, extra) {
          const parts = clueParts(pz, cl).map((x) => (typeof x === 'string' ? x : x.person != null ? who(x.person) : room(x.room)));
          return h('div', { class: 'md-clue' + (done.includes(idx) ? ' done' : '') + extra, onclick: () => toggleDone(idx) },
            h('span', { class: 'num' }, idx + 1), h('span', { class: 't' }, parts));
        }
      }

      function tapCell(i) {
        if (finished) return;
        const f = pz.furn[i];
        if (f && !FURN[f].stand) { cells[i].classList.remove('shake'); void cells[i].offsetWidth; cells[i].classList.add('shake'); ctx.sfx.bad(); return; }
        timer.start();
        cells.forEach((c) => (c._wrong = false));
        const p = place.indexOf(i);
        if (mode === 'cross') {
          if (p >= 0) return;
          const j = marks.indexOf(i);
          if (j >= 0) marks.splice(j, 1); else marks.push(i);
          ctx.sfx.tap();
        } else if (p >= 0) {
          place[p] = -1;
          sel = p;
          ctx.sfx.soft();
        } else {
          place[sel] = i;
          ctx.tutorialStep('place');
          const m = marks.indexOf(i);
          if (m >= 0) marks.splice(m, 1);
          ctx.sfx.tap(); ctx.vibrate(6);
          const next = range(pz.P).map((k) => (sel + 1 + k) % pz.P).find((k) => place[k] < 0);
          if (next != null) sel = next;
        }
        renderCells(); renderRoster(); persist();
        check();
      }

      function check() {
        if (place.some((c) => c < 0)) { msg.textContent = ''; return; }
        const ok = place.every((c, p) => c === pz.sol[p]);
        if (!ok) {
          msg.replaceChildren(T('Everyone is placed, but not everything adds up yet. ', 'Iedereen staat, maar nog niet alles klopt. '), h('b', null, T('Check the clues.', 'Controleer de aanwijzingen.')));
          ctx.sfx.bad();
          return;
        }
        finished = true;
        timer.stop();
        const t = timer.get();
        const solved = ctx.stat('solved', 0) + 1;
        ctx.setStat('solved', solved);
        const isBest = !fixed && v === 'std' && !hints && ctx.setBest('time:' + level, t, 'min');
        persist();
        ctx.clearSave();
        const m = pz.murderer, crime = pz.reg[pz.sol[pz.victim]], room = rn(pz.rooms[crime]);
        msg.replaceChildren(T('The murderer is ', 'De dader is '), h('b', null, nm(pz.names[m])), '.');
        cells.forEach((c, i) => c.classList.toggle('crime', pz.reg[i] === crime));
        setTimeout(() => ctx.finish({
          win: true, score: t, hints, data: { level, var: v, limit, nocross, n: pz.N },
          title: T('Case solved', 'Zaak opgelost'),
          text: T(`<b style="color:var(--ink)">${nm(pz.names[m])}</b> was the only one in the ${room.toLowerCase()} with ${nm(pz.names[pz.victim])}. The murderer has been unmasked.`,
            `<b style="color:var(--ink)">${pz.names[m]}</b> was als enige samen met ${pz.names[pz.victim]} in de ${room}. De dader is ontmaskerd.`),
          stats: [[T('Time', 'Tijd'), ctx.fmtTime(t), isBest], ['Hints', hints], [T('Solved', 'Opgelost'), solved]],
          again: T('New case', 'Nieuwe zaak'),
        }), 900);
      }

      function timeUp() {
        finished = true; timer.stop();
        ctx.clearSave();
        ctx.finish({ win: false, score: limit, hints, data: { level, var: v, limit, nocross, n: pz.N }, title: T('Time’s up', 'De tijd is om'), text: T('The murderer got away. You had ' + ctx.fmtTime(limit) + ' for this case.', 'De dader is ontsnapt. Je had ' + ctx.fmtTime(limit) + ' voor deze zaak.'), stats: [[T('Placed', 'Geplaatst'), place.filter((c) => c >= 0).length + '/' + pz.P]] });
      }

      function hint() {
        if (finished) return;
        // first point out a misplaced person, otherwise place someone who is still missing
        let p = range(pz.P).find((k) => place[k] >= 0 && place[k] !== pz.sol[k]);
        if (p != null) {
          cells[place[p]]._wrong = true;
          renderCells();
          ctx.toast(T(nm(pz.names[p]) + ' isn’t in the right place yet', pz.names[p] + ' staat nog niet goed'));
          hints++; persist();
          return;
        }
        const missing = range(pz.P).filter((k) => place[k] < 0);
        if (!missing.length) return;
        p = ctx.pick(missing);
        const occupant = place.indexOf(pz.sol[p]);
        if (occupant >= 0) place[occupant] = -1;
        place[p] = pz.sol[p];
        hints++;
        timer.start();
        ctx.toast(T(nm(pz.names[p]) + ' has been placed', pz.names[p] + ' is geplaatst'));
        renderCells(); renderRoster(); persist(); check();
      }

      root.append(
        bar,
        seg || vseg ? h('div', { class: 'g-row' }, seg, vseg) : '',
        h('div', { class: 'md', dataset: { fitSelf: '' } },
          h('div', { class: 'md-left' },
            h('div', { class: 'md-boardwrap' }, h('span'), colLbl, rowLbl, boardEl),
            roster,
            dossier,
            h('div', { class: 'g-row' }, nocross ? null : modeSeg,
              ctx.btn('Hint', hint, '', 'bulb'),
              ctx.btn(T('Clear', 'Wissen'), () => { if (finished) return; place.fill(-1); marks = []; sel = 0; renderCells(); renderRoster(); persist(); msg.textContent = ''; }, 'ghost', 'erase')),
            msg),
          h('div', { class: 'md-side' },
            clueBox,
            h('div', { class: 'md-rule' }, T('One person per row and column. The murderer is the only suspect in the same room as ', 'Eén persoon per rij en kolom. De dader is de enige verdachte in dezelfde kamer als '), h('b', null, nm(pz.names[pz.victim])), '.'),
            nocross ? null : h('div', { class: 'g-row', style: { justifyContent: 'flex-start' } }, ctx.toggle(T('Helper shading', 'Hulparcering'), ctx.setting('assist', true), (x) => { ctx.setSetting('assist', x); renderCells(); })))));

      sel = Math.max(0, place.findIndex((c) => c < 0));
      renderCells(); renderRoster();
      // keys and controller: Enter/A places the chosen person, X crosses a square, 1-9 or LT/RT choose the person
      ctx.input.grid(boardEl, '.md-cell', { cols: N, secondary: nocross ? null : (cell) => { const m = mode; mode = 'cross'; cell.click(); mode = m; } });
      const pick = (p) => { const b = roster.children[(p + pz.P) % pz.P]; if (b) b.click(); };
      const keys = {};
      for (let k = 1; k <= Math.min(9, pz.P); k++) keys[k] = 'p' + k;
      ctx.input.on((a) => {
        if (a.action === 'prev' || a.action === 'next') return pick(sel + (a.action === 'next' ? 1 : -1));
        if (/^p\d$/.test(a.action)) return pick(+a.action.slice(1) - 1);
        return false;
      }, { keys });
      ready = true;
      if (place.some((c) => c >= 0) || limit) timer.start();
      persist();
    },
  });

  App.murderdoku = { generate, solve }; // exposed for tests
})();
