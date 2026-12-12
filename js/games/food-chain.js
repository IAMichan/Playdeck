/* Food Chain: start as a tiny ant in a big garden and eat your way up a food chain of sixteen animals to the bear.
   Seeds, berries and mushrooms make you grow; every creature at least one step below you on the chain is food too.
   Grow enough and you evolve. Every animal has its own power (E, right-click or the round button) and its own talent:

     ant       Scent trail   seeds and berries roll towards you          · plants give 50% more
     ladybird  Bad taste     whatever bites you spits you out, dazed     · flies over ponds
     bee       Sting         a quick dart: whatever bites you is stung   · flies over ponds
     beetle    Shell         nothing can eat you, bumpers bounce off     · dash recharges faster
     spider    Web           a sticky web: everything in it crawls       · walks over webs
     mouse     Burrow        dig in: untouchable and out of sight        · hides in tall grass
     frog      Tongue        snap up the first edible thing ahead        · swims fast
     lizard    Camouflage    hunters lose sight of you                   · drops its tail once to escape a bite
     bat       Screech       daze everything around, even bigger ones    · flies over ponds
     hedgehog  Spike ball    whatever bites you is pricked and bounced   · gets hungry more slowly
     snake     Strike        a long lunge; whatever bites you is venomed · swims fast
     rabbit    Big leap      jump clear over everything                  · the fastest runner
     fox       Pounce        jump onto the nearest prey ahead            · sees into the grass
     owl       Swoop         take off and grab everything around you     · sees into the grass, flies over ponds
     badger    Charge        an unstoppable rush                         · thick skin: spikes, stings and venom don't work
     bear      Roar          daze everything smaller around you          · big paws: bites from further

   The computer creatures live the same life: they graze, hunt, flee, use their powers, grow and evolve. The garden
   (ponds, tall grass, plants, who lives where) comes from the seed, so a daily challenge or a duel starts the same for
   everyone. The simulation (World) has no DOM: tests drive it directly through App.foodChain. */
(function (App) {
  'use strict';
  const T = App.T;
  const TAU = Math.PI * 2, INK = '#231F2A';
  const STEP = 1 / 60; // simulation sub-step

  /* The food chain, smallest first. r: radius, v: speed, xp: what you need to become it, col: for effects. */
  const SP = [
    { id: 'ant', name: T('Ant', 'Mier'), r: 9, xp: 0, col: '#5C3A2A' },
    { id: 'ladybird', name: T('Ladybird', 'Lieveheersbeestje'), r: 11, xp: 35, col: '#D6453D' },
    { id: 'bee', name: T('Bee', 'Bij'), r: 12, xp: 75, col: '#F2C641' },
    { id: 'beetle', name: T('Beetle', 'Kever'), r: 14, xp: 125, col: '#2E7D6B' },
    { id: 'spider', name: T('Spider', 'Spin'), r: 17, xp: 185, col: '#5B4A6B' },
    { id: 'mouse', name: T('Mouse', 'Muis'), r: 19, xp: 260, col: '#9A8F94' },
    { id: 'frog', name: T('Frog', 'Kikker'), r: 22, xp: 350, col: '#4E9F5E' },
    { id: 'lizard', name: T('Lizard', 'Hagedis'), r: 25, xp: 460, col: '#E8A33D' },
    { id: 'bat', name: T('Bat', 'Vleermuis'), r: 27, xp: 590, col: '#4A3B5C' },
    { id: 'hedgehog', name: T('Hedgehog', 'Egel'), r: 30, xp: 740, col: '#8A6748' },
    { id: 'snake', name: T('Snake', 'Slang'), r: 33, xp: 910, col: '#6E9A3A' },
    { id: 'rabbit', name: T('Rabbit', 'Konijn'), r: 35, xp: 1105, col: '#C9A27A' },
    { id: 'fox', name: T('Fox', 'Vos'), r: 38, xp: 1325, col: '#E07A2E' },
    { id: 'owl', name: T('Owl', 'Uil'), r: 41, xp: 1575, col: '#B08A6A' },
    { id: 'badger', name: T('Badger', 'Das'), r: 45, xp: 1855, col: '#6B6670' },
    { id: 'bear', name: T('Bear', 'Beer'), r: 52, xp: 2175, col: '#7A5236' },
  ];
  SP.forEach((s, k) => { s.v = 172 - k * 1.6; }); // the bigger, the slower
  const TOP = SP.length - 1;
  const ANT = 0, LADYBIRD = 1, BEE = 2, BEETLE = 3, SPIDER = 4, MOUSE = 5, FROG = 6, LIZARD = 7, BAT = 8, HEDGEHOG = 9,
    SNAKE = 10, RABBIT = 11, FOX = 12, OWL = 13, BADGER = 14, BEAR = 15;
  const FLIERS = [LADYBIRD, BEE, BAT, OWL], SWIMMERS = [FROG, SNAKE], SEERS = [FOX, OWL];
  /* Every animal's power (cd: cooldown in s, dur: how long it lasts) and its talent. */
  const POW = [
    { key: 'scent', cd: 10, dur: 6, name: T('Scent trail', 'Geurspoor'), icon: 'M5 18c3-1 3-5 6-6s4-5 8-6',
      desc: T('For 6 s seeds and berries around you roll towards you.', '6 s lang rollen zaadjes en bessen om je heen naar je toe.'),
      talent: T('Plants give you 50% more.', 'Planten leveren je 50% meer op.') },
    { key: 'yuck', cd: 12, dur: 4, name: T('Bad taste', 'Vieze smaak'), icon: 'M12 4l9 16H3z M12 10v4 M12 17v.5',
      desc: T('For 4 s whatever bites you spits you out and is dazed.', '4 s lang spuugt alles wat je bijt je weer uit en raakt even versuft.'),
      talent: T('Flies over ponds without slowing down.', 'Vliegt zonder vertraging over vijvers.') },
    { key: 'sting', cd: 8, dur: 0.6, name: T('Sting', 'Angel'), icon: 'M4 12h11 M15 8l6 4-6 4z',
      desc: T('Dart forward. Whatever tries to bite you during the dart is stung and dazed for 2 s, however big.', 'Schiet vooruit. Wat je tijdens die sprong probeert te bijten, wordt gestoken en is 2 s versuft, hoe groot ook.'),
      talent: T('Flies over ponds without slowing down.', 'Vliegt zonder vertraging over vijvers.') },
    { key: 'shell', cd: 11, dur: 3, name: T('Shell', 'Schild'), icon: 'M4 15a8 8 0 0 1 16 0z M12 7v8 M3 15h18',
      desc: T('Pull in under your shell: for 3 s nothing can eat you, and whatever bumps into you bounces off.', 'Trek je terug onder je schild: 3 s kan niets je opeten, en wat tegen je aan botst kaatst terug.'),
      talent: T('Your dash recharges faster.', 'Je sprint laadt sneller op.') },
    { key: 'web', cd: 7, dur: 7, name: T('Web', 'Web'), icon: 'M12 3v18 M3 12h18 M5.6 5.6l12.8 12.8 M18.4 5.6L5.6 18.4 M12 7a5 5 0 1 1 0 10a5 5 0 1 1 0-10',
      desc: T('Throw a sticky web ahead of you. Everything in it crawls, except spiders.', 'Gooi een plakkerig web voor je uit. Alles erin kruipt, behalve spinnen.'),
      talent: T('Walks over webs at full speed.', 'Loopt op volle snelheid over webben.') },
    { key: 'burrow', cd: 10, dur: 3, name: T('Burrow', 'Ingraven'), icon: 'M3 17h18 M6 17c0-4 3-6 6-6s6 2 6 6 M10 8l2-3 2 3',
      desc: T('Dig in for 3 s: nothing can see or eat you, and you can still crawl on. You can\'t eat while you are underground.', 'Graaf je 3 s in: niets kan je zien of opeten, en je kruipt gewoon verder. Onder de grond kun je niet eten.'),
      talent: T('Hides in tall grass, like the small insects.', 'Verstopt zich in hoog gras, net als de kleine insecten.') },
    { key: 'tongue', cd: 3.5, dur: 0, name: T('Tongue', 'Tong'), icon: 'M3 12h13 M16 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
      desc: T('Lash out your tongue and snap up the first thing ahead of you that you can eat.', 'Schiet je tong uit en hap het eerste weg dat je voor je kunt eten.'),
      talent: T('Swims fast in ponds.', 'Zwemt snel in vijvers.') },
    { key: 'camo', cd: 12, dur: 5, name: T('Camouflage', 'Schutkleur'), icon: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z M4 4l16 16',
      desc: T('Blend in for 5 s: hunters lose sight of you, unless they bump into you.', 'Val 5 s weg tegen de achtergrond: jagers zien je niet meer, tenzij ze tegen je aan lopen.'),
      talent: T('Drops its tail once to escape a bite. It grows back in 25 s.', 'Laat één keer zijn staart vallen om aan een beet te ontsnappen. Die groeit in 25 s terug.') },
    { key: 'screech', cd: 9, dur: 0, name: T('Screech', 'Krijs'), icon: 'M8 12a2 2 0 1 0 0.1 0 M12 8a6 6 0 0 1 0 8 M15 5a10 10 0 0 1 0 14 M18 3a13 13 0 0 1 0 18',
      desc: T('A piercing screech: everything close around you, up to two steps bigger, is dazed for 1.8 s.', 'Een snerpende krijs: alles vlak om je heen, tot twee stappen groter, is 1,8 s versuft.'),
      talent: T('Flies over ponds without slowing down.', 'Vliegt zonder vertraging over vijvers.') },
    { key: 'spikes', cd: 10, dur: 3.5, name: T('Spike ball', 'Stekelbal'), icon: 'M12 2v4 M12 18v4 M2 12h4 M18 12h4 M5 5l3 3 M16 16l3 3 M19 5l-3 3 M8 16l-3 3 M12 9a3 3 0 1 1 0 6a3 3 0 1 1 0-6',
      desc: T('Roll up for 3.5 s: whatever bites you is pricked, dazed and bounced away.', 'Rol je 3,5 s op: wat je bijt prikt zich, raakt versuft en kaatst weg.'),
      talent: T('Gets hungry more slowly.', 'Krijgt minder snel honger.') },
    { key: 'strike', cd: 5, dur: 0.4, name: T('Strike', 'Uithaal'), icon: 'M3 17c3 0 3-4 6-4s3 4 6 4 M15 17l6-10 M17 7h4v4',
      desc: T('A long, lightning lunge that bites from further away. Whatever bites you during it is venomed and dazed.', 'Een lange bliksemsnelle uithaal die van verder bijt. Wat jou dan bijt, krijgt gif en raakt versuft.'),
      talent: T('Swims fast in ponds.', 'Zwemt snel in vijvers.') },
    { key: 'leap', cd: 6, dur: 0.8, name: T('Big leap', 'Grote sprong'), icon: 'M3 19c4-12 14-12 18 0 M18 15l3 4-4 1',
      desc: T('Jump high and far: in the air nothing can catch you, and you land well away.', 'Spring hoog en ver: in de lucht kan niets je pakken, en je landt een flink eind verder.'),
      talent: T('The fastest runner of the garden.', 'De snelste loper van de tuin.') },
    { key: 'pounce', cd: 4, dur: 0, name: T('Pounce', 'Besprong'), icon: 'M4 18c2-8 8-12 14-12 M14 4l4 2-2 4 M16 14a3 3 0 1 0 0.1 0',
      desc: T('Jump straight onto the nearest prey ahead of you and grab it. With nothing in reach you leap forward.', 'Spring recht op de dichtstbijzijnde prooi voor je en grijp hem. Is er niets binnen bereik, dan spring je vooruit.'),
      talent: T('Sees creatures hiding in the grass.', 'Ziet beestjes die zich in het gras verstoppen.') },
    { key: 'swoop', cd: 7, dur: 1.3, name: T('Swoop', 'Duikvlucht'), icon: 'M2 9c4 0 6 2 10 6 4-4 6-6 10-6 M12 15v6',
      desc: T('Take off for a moment and dive: when you land you grab everything around you that you can eat, even in the grass.', 'Stijg even op en duik: bij de landing grijp je alles om je heen dat je kunt eten, ook in het gras.'),
      talent: T('Sees creatures hiding in the grass and flies over ponds.', 'Ziet beestjes die zich in het gras verstoppen en vliegt over vijvers.') },
    { key: 'charge', cd: 9, dur: 1.6, name: T('Charge', 'Stormloop'), icon: 'M3 12h12 M11 7l5 5-5 5 M18 6v12',
      desc: T('Rush ahead for 1.6 s: much faster, and nothing can daze, stop or knock you back.', 'Storm 1,6 s vooruit: veel sneller, en niets kan je versuffen, stoppen of terugkaatsen.'),
      talent: T('Thick skin: spikes, bad taste, stings and venom don\'t bother it.', 'Dikke huid: stekels, vieze smaak, angels en gif deren hem niet.') },
    { key: 'roar', cd: 10, dur: 0, name: T('Roar', 'Brul'), icon: 'M4 9v6h4l5 4V5L8 9z M16 9a4 4 0 0 1 0 6 M19 6a8 8 0 0 1 0 12',
      desc: T('A thundering roar: everything smaller around you freezes for 1.6 s.', 'Een donderende brul: alles wat kleiner is om je heen bevriest 1,6 s.'),
      talent: T('Big paws: bites from further away.', 'Grote klauwen: bijt van verder weg.') },
  ];
  const HIDE_MAX = MOUSE; // the insects, the spider and the mouse can hide in tall grass
  const PREY_XP = SP.map((_, k) => Math.round(7 * (k + 1) ** 1.35)); // what a creature of tier k is worth
  const PLANT = [ // seed, berry, mushroom, golden berry
    { xp: 3, food: 5, w: 0.6 },
    { xp: 6, food: 8, w: 0.32 },
    { xp: 14, food: 15, w: 0.08 },
    { xp: 60, food: 40, w: 0 },
  ];
  const GOLD = 3, GOLD_EVERY = 40;
  const WEIGHTS = [10, 10, 9, 9, 8, 8, 7, 6, 5, 5, 4, 3, 3, 2, 2, 1]; // the computer creatures at the start, per tier
  const RESPAWN = [10, 9, 9, 8, 7, 6, 5, 4, 3, 2.5, 2, 1.5, 1, 0.8, 0.5, 0.3]; // new creatures are mostly small
  const DIFF = {
    easy: { react: 0.6, sight: 0.7, spd: 0.84, hunt: 0.55, dash: 0, tire: 2, pow: 0.25 },
    normal: { react: 0.34, sight: 1, spd: 0.91, hunt: 0.85, dash: 0.25, tire: 3, pow: 0.55 },
    hard: { react: 0.22, sight: 1.1, spd: 0.94, hunt: 1, dash: 0.5, tire: 4, pow: 0.75 },
  };
  const NAMES = ['Pip', 'Mossy', 'Bramble', 'Clover', 'Nibbles', 'Hazel', 'Pebble', 'Thistle', 'Sprout', 'Juniper', 'Fern',
    'Acorn', 'Willow', 'Biscuit', 'Maple', 'Rusty', 'Poppy', 'Sorrel', 'Bean', 'Twig', 'Nettle', 'Daisy', 'Hopper', 'Crumb',
    'Basil', 'Tansy', 'Burdock', 'Nutmeg', 'Rowan', 'Quill', 'Moss', 'Saffron', 'Bilbo', 'Truffle', 'Dewdrop', 'Gizmo',
    'Pickle', 'Waffles', 'Olive', 'Ziggy', 'Ripple', 'Scout', 'Mango', 'Tumble', 'Sesame', 'Puddle', 'Wren', 'Echo'];
  const GRID = 140;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const fmt = (n) => Math.round(n).toLocaleString(App.locale);
  /** 'a frog', 'an owl' (the English texts only: the Dutch ones say 'een'). */
  const aName = (t) => (/^[aeiou]/i.test(SP[t].name) ? 'an ' : 'a ') + SP[t].name.toLowerCase();
  const low = (t) => SP[t].name.toLowerCase();
  const bits = (n) => { let c = 0; while (n) { c += n & 1; n >>= 1; } return c; };

  /* ======================================================================================================
     The world: the whole simulation, without any DOM.
     o: { seed, size, diff, start (tier), tune(key) → number (crowd, plants, speed, hunger, dash, pcd), golden }
     W.step(dt, input) with input { dx, dy (−1..1), dash, power (true once when pressed) }; W.ev collects events.
     ====================================================================================================== */
  function World(o) {
    const WS = o.size || 3200, D = DIFF[o.diff] || DIFF.normal;
    const tune = (k, d) => { const v = o.tune ? o.tune(k) : null; return typeof v === 'number' && Number.isFinite(v) ? v : d; };
    const rs = App.makeRng((o.seed >>> 0) || 1);
    const wr = App.makeRng(rs.int(2 ** 30)); // the garden and the plants
    const ar = App.makeRng(rs.int(2 ** 30)); // the creatures
    const W = {
      size: WS, diff: o.diff || 'normal', time: 0, ponds: [], grass: [], tufts: [], plants: [], webs: [], all: [], me: null,
      ev: [], over: false, eatenBy: null, energy: 100, starve: 0, grace: 2.5, golden: null, nextGold: GOLD_EVERY * 0.5,
      kills: 0, peak: 0, start: 0, powers: 0, tongue: 0, swoop: 0, roar: 0, pounce: 0, saves: 0, shrinks: 0,
    };
    const emit = (k, d) => { W.ev.push(Object.assign({ k }, d)); if (W.ev.length > 400) W.ev.splice(0, 200); };
    const R = (c) => SP[c.t].r;
    const inPond = (x, y) => W.ponds.some((p) => (x - p.x) ** 2 + (y - p.y) ** 2 < (p.r * 0.95) ** 2);
    const inGrass = (x, y) => W.grass.some((p) => (x - p.x) ** 2 + (y - p.y) ** 2 < p.r * p.r);
    const inWeb = (c) => W.webs.some((w) => w.fly <= 0 && (c.x - w.x) ** 2 + (c.y - w.y) ** 2 < w.r * w.r);
    W.inPond = inPond; W.inGrass = inGrass; W.R = R;

    /* ---------- the garden ---------- */
    const area = (WS / 2600) ** 2;
    const nPonds = Math.max(1, Math.round(3 * area));
    for (let i = 0; i < nPonds * 8 && W.ponds.length < nPonds; i++) {
      const r = 130 + wr.next() * 150, x = r + 60 + wr.next() * (WS - 2 * r - 120), y = r + 60 + wr.next() * (WS - 2 * r - 120);
      if (W.ponds.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r + 120)) continue;
      W.ponds.push({ x, y, r, blob: Array.from({ length: 12 }, () => 0.9 + wr.next() * 0.16), lily: Array.from({ length: 3 }, () => [wr.next() * TAU, 0.3 + wr.next() * 0.5, wr.next() * TAU]) });
    }
    const nGrass = Math.max(2, Math.round(9 * area));
    for (let i = 0; i < nGrass * 8 && W.grass.length < nGrass; i++) {
      const r = 90 + wr.next() * 90, x = r + wr.next() * (WS - 2 * r), y = r + wr.next() * (WS - 2 * r);
      if (W.ponds.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r)) continue;
      if (W.grass.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r + 40)) continue;
      const blades = [];
      for (let k = 0, n = Math.round((r * r) / 260); k < n; k++) {
        const a = wr.next() * TAU, d = Math.sqrt(wr.next()) * r * 0.95;
        blades.push([x + Math.cos(a) * d, y + Math.sin(a) * d, (wr.next() - 0.5) * 8, 8 + wr.next() * 8]);
      }
      W.grass.push({ x, y, r, blades });
    }
    for (let i = 0, n = Math.round(500 * area); i < n; i++) W.tufts.push([wr.next() * WS, wr.next() * WS, wr.next()]);

    /* ---------- plants, in a grid so finding and eating them is cheap ---------- */
    const cols = Math.ceil(WS / GRID);
    const cells = Array.from({ length: cols * cols }, () => []);
    const cellOf = (x, y) => clamp((x / GRID) | 0, 0, cols - 1) + clamp((y / GRID) | 0, 0, cols - 1) * cols;
    function placePlant(p, kind) {
      for (let k = 0; k < 10; k++) {
        p.x = 20 + wr.next() * (WS - 40); p.y = 20 + wr.next() * (WS - 40);
        if (!inPond(p.x, p.y)) break;
      }
      if (kind == null) { const u = wr.next(); p.k = u < PLANT[0].w ? 0 : u < PLANT[0].w + PLANT[1].w ? 1 : 2; } else p.k = kind;
      p.alive = true; p.re = 0; p.born = W.time;
      p.c = cellOf(p.x, p.y);
      cells[p.c].push(p);
    }
    function movePlant(p, x, y) {
      const c = cellOf(x, y);
      p.x = x; p.y = y;
      if (c !== p.c) { const a = cells[p.c], k = a.indexOf(p); if (k >= 0) a.splice(k, 1); p.c = c; cells[c].push(p); }
    }
    function removePlant(p) {
      p.alive = false; p.re = 6 + wr.next() * 8;
      const a = cells[p.c], k = a.indexOf(p);
      if (k >= 0) a.splice(k, 1);
      if (p === W.golden) W.golden = null;
    }
    for (let i = 0, n = Math.round(420 * area * tune('plants', 1)); i < n; i++) { const p = {}; placePlant(p); p.born = -9; W.plants.push(p); }
    /** Calls fn for every plant in the grid cells around (x, y). */
    W.plantsNear = (x, y, rad, fn) => {
      const x0 = clamp(((x - rad) / GRID) | 0, 0, cols - 1), x1 = clamp(((x + rad) / GRID) | 0, 0, cols - 1);
      const y0 = clamp(((y - rad) / GRID) | 0, 0, cols - 1), y1 = clamp(((y + rad) / GRID) | 0, 0, cols - 1);
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const a = cells[i + j * cols]; for (let q = a.length - 1; q >= 0; q--) fn(a[q]); }
    };

    /* ---------- creatures ---------- */
    const pickFrom = (w) => { const sum = w.reduce((a, b) => a + b, 0); let u = ar.next() * sum; for (let k = 0; k < w.length; k++) { u -= w[k]; if (u < 0) return k; } return 0; };
    const names = NAMES.slice();
    for (let i = names.length - 1; i > 0; i--) { const j = ar.int(i + 1); [names[i], names[j]] = [names[j], names[i]]; }
    let nameN = 0;
    function fresh(c, t) {
      Object.assign(c, {
        t, xp: SP[t].xp, vx: 0, vy: 0, a: ar.next() * TAU, alive: true, dash: 0, cd: 0, pcd: 0, walk: ar.next() * 10,
        scent: 0, yuck: 0, shell: 0, camo: 0, spikes: 0, air: 0, stun: 0, bump: 0, tail: 0, tongue: null, born: W.time,
        burrow: 0, sting: 0, strike: 0, charge: 0, pounce: null,
        think: ar.next() * 0.4, goal: null, mode: 'wander', wa: ar.next() * TAU, chase: 0, bored: 0, run: 0, tired: 0,
      });
      if (!c.me && t < TOP) c.xp += Math.floor(ar.next() * (SP[t + 1].xp - SP[t].xp) * 0.4);
      return c;
    }
    const me = fresh({ me: true, name: T('You', 'Jij') }, clamp(o.start | 0, 0, TOP));
    for (let k = 0; k < 30; k++) {
      me.x = 300 + wr.next() * (WS - 600); me.y = 300 + wr.next() * (WS - 600);
      if (!inPond(me.x, me.y)) break;
    }
    W.me = me; W.start = W.peak = me.t;
    W.all.push(me);
    function spawn(c, far, weights) {
      let t = pickFrom(weights);
      while (t > 0 && W.all.filter((x) => x.alive && !x.me && x.t === t).length >= CAP[t]) t--; // keep the pyramid
      fresh(c, t);
      for (let k = 0; k < 14; k++) {
        c.x = 40 + ar.next() * (WS - 80); c.y = 40 + ar.next() * (WS - 80);
        if (Math.hypot(c.x - me.x, c.y - me.y) > far + R(c) * 4 && !inPond(c.x, c.y)) break;
      }
      c.name = names[nameN++ % names.length];
      return c;
    }
    const crowd = clamp(tune('crowd', 60) | 0, 0, 200), wsum = WEIGHTS.reduce((a, b) => a + b, 0);
    const CAP = WEIGHTS.map((w) => Math.ceil((crowd * w * 1.4) / wsum) + 1);
    for (let i = 0, n = crowd; i < n; i++) { const c = spawn({ me: false }, 450, WEIGHTS); c.born = -9; W.all.push(c); }

    /** Can v not see c? Small creatures in tall grass and a lizard in camouflage are hidden; owls see into the grass. */
    function hiddenFrom(c, v) {
      if (c.camo > 0 || c.burrow > 0) return true;
      return c.t <= HIDE_MAX && !SEERS.includes(v.t) && inGrass(c.x, c.y);
    }
    W.hiddenFrom = hiddenFrom;
    W.hidden = (c) => c.camo > 0 || c.burrow > 0 || (c.t <= HIDE_MAX && inGrass(c.x, c.y));

    /* ---------- growing ---------- */
    function gain(c, xp, food) {
      c.xp += c.me ? xp : xp * 0.6;
      if (c.me) W.energy = Math.min(100, W.energy + food);
      while (c.t < TOP && c.xp >= SP[c.t + 1].xp) {
        // the computer creatures keep the garden a pyramid: a step up only while that step isn't crowded
        if (!c.me && W.all.filter((x) => x.alive && !x.me && x.t === c.t + 1).length >= CAP[c.t + 1]) { c.xp = SP[c.t + 1].xp - 1; break; }
        c.t++;
        c.scent = c.yuck = c.shell = c.camo = c.spikes = c.air = c.burrow = c.sting = c.strike = c.charge = 0; c.tail = 0; c.pcd = Math.min(c.pcd, 1);
        if (c.me) { W.peak = Math.max(W.peak, c.t); W.energy = 100; W.grace = Math.max(W.grace, 1); W.starve = 0; }
        emit('evolve', { c });
      }
    }
    W.gain = (xp) => gain(me, xp, 0);

    /* ---------- eating ---------- */
    /** Dazes c for s seconds, unless it is charging. */
    function daze(c, s) { if (c.charge <= 0) c.stun = Math.max(c.stun, s); }
    function knock(c, from, f) {
      if (c.charge > 0) return;
      const dx = c.x - from.x, dy = c.y - from.y, d = Math.hypot(dx, dy) || 1;
      c.vx = (dx / d) * f; c.vy = (dy / d) * f;
      c.x = clamp(c.x + (dx / d) * 6, R(c), WS - R(c)); c.y = clamp(c.y + (dy / d) * 6, R(c), WS - R(c));
    }
    function eatPlant(c, p) {
      if (!p.alive) return;
      removePlant(p);
      let xp = PLANT[p.k].xp;
      if (c.t === ANT && p.k !== GOLD) xp = Math.round(xp * 1.5);
      gain(c, xp, PLANT[p.k].food);
      emit('plant', { c, x: p.x, y: p.y, xp, kind: p.k });
    }
    /** big bites small (how: bite, tongue, swoop). The small one's defences go first. Returns true when it was eaten. */
    function bite(big, small, how) {
      if (!big.alive || !small.alive || big.t <= small.t) return false;
      if (small.air > 0 || small.burrow > 0 || big.burrow > 0) return false; // in the air or under the ground
      if (small.me && (W.grace > 0 || W.over)) return false;
      if (big.me && W.over) return false;
      const thick = big.t === BADGER; // spikes, bad taste, stings and venom don't work on a badger
      if (small.shell > 0) { big.bump = 0.6; daze(big, 0.35); knock(big, small, 260); emit('bounce', { big, small }); return false; }
      if (!thick && (small.sting > 0 || small.strike > 0)) {
        const k = small.sting > 0 ? 'sting' : 'venom';
        big.bump = 1; daze(big, k === 'sting' ? 2 : 1.5); knock(big, small, 300);
        if (small.me) W.saves++;
        emit(k, { big, small });
        return false;
      }
      if (small.spikes > 0 && !thick) {
        big.bump = 1; daze(big, 2); knock(big, small, 380);
        if (big.me) big.xp = Math.max(SP[big.t].xp, big.xp - Math.round((SP[big.t].xp - SP[big.t - 1].xp) * 0.08));
        if (small.me) W.saves++;
        emit('prick', { big, small });
        return false;
      }
      if (small.yuck > 0 && !thick) {
        small.yuck = 0; big.bump = 1; daze(big, 1.6); knock(small, big, 320); small.dash = 0.4;
        if (small.me) W.saves++;
        emit('spit', { big, small });
        return false;
      }
      if (small.t === LIZARD && small.tail <= 0) {
        small.tail = 25; small.dash = 0.9; big.bump = 0.8; daze(big, 0.7); knock(small, big, 300);
        gain(big, Math.round(PREY_XP[LIZARD] * 0.15), 8);
        if (small.me) W.saves++;
        emit('tail', { big, small });
        return false;
      }
      small.alive = false;
      small.re = 2.5 + ar.next() * 3;
      gain(big, PREY_XP[small.t], 25 + 5 * small.t);
      if (big.me) { W.kills++; if (how === 'tongue') W.tongue++; if (how === 'pounce') W.pounce++; }
      else if (big.goal === small) { big.goal = null; big.mode = 'wander'; }
      emit('eat', { big, small, how });
      if (small.me) { W.over = true; W.eatenBy = big; emit('end', { by: big }); }
      return true;
    }
    W.bite = bite;

    /* ---------- powers ---------- */
    function power(c) {
      if (!c.alive || c.pcd > 0 || c.stun > 0 || c.air > 0 || c.burrow > 0 || W.over) return false;
      const P = POW[c.t];
      c.pcd = P.cd * (c.me ? tune('pcd', 1) : 1.25);
      switch (P.key) {
        case 'scent': c.scent = P.dur; break;
        case 'yuck': c.yuck = P.dur; break;
        case 'shell': c.shell = P.dur; break;
        case 'camo': c.camo = P.dur; for (const x of W.all) if (x.goal === c) { x.goal = null; x.mode = 'wander'; } break;
        case 'spikes': c.spikes = P.dur; break;
        case 'swoop': case 'leap': c.air = P.dur; c.dash = 0; break;
        case 'burrow': c.burrow = P.dur; c.dash = 0; for (const x of W.all) if (x.goal === c) { x.goal = null; x.mode = 'wander'; } break;
        case 'sting': c.sting = P.dur; break;
        case 'strike': c.strike = P.dur; break;
        case 'charge': c.charge = P.dur; c.stun = 0; break;
        case 'pounce': pounce(c); break;
        case 'screech': case 'roar': {
          // the bat dazes what is close, up to two steps bigger; the bear everything smaller in a wide circle
          const bat = P.key === 'screech', reach = bat ? R(c) * 5 : 320, len = bat ? 1.8 : 1.6;
          let n = 0;
          for (const x of W.all) {
            if (x === c || !x.alive || x.air > 0 || x.burrow > 0 || x.t === c.t || (bat ? x.t > c.t + 2 : x.t > c.t)) continue;
            if (Math.hypot(x.x - c.x, x.y - c.y) > reach + R(x)) continue;
            if (x.me && W.grace > 0) continue;
            daze(x, len); n++;
            if (x.goal === c && !x.me) { x.goal = null; x.mode = 'wander'; }
          }
          if (c.me && !bat) W.roar = Math.max(W.roar, n);
          emit(P.key, { c, n, reach });
          break;
        }
        case 'web': {
          // ahead of you, or (for a creature on the run) right where it stands
          const d = !c.me && c.mode === 'flee' ? -20 : 120 + R(c) * 2;
          const tx = clamp(c.x + Math.cos(c.a) * d, 30, WS - 30), ty = clamp(c.y + Math.sin(c.a) * d, 30, WS - 30);
          W.webs.push({ x: c.x, y: c.y, sx: c.x, sy: c.y, tx, ty, fly: 0.3, life: P.dur, r: 62, by: c });
          if (W.webs.length > 14) W.webs.shift();
          break;
        }
        case 'tongue': lash(c); break;
      }
      if (c.me) W.powers |= 1 << c.t;
      emit('power', { c, key: P.key });
      return true;
    }
    W.power = power;
    function lash(c) {
      const r = R(c), len = r * 4.6, ax = Math.cos(c.a), ay = Math.sin(c.a);
      const mx = c.x + ax * r * 0.7, my = c.y + ay * r * 0.7;
      let hit = null, at = len;
      for (const x of W.all) {
        if (x === c || !x.alive || x.t >= c.t || x.air > 0) continue;
        const along = (x.x - mx) * ax + (x.y - my) * ay;
        if (along < -R(x) || along > at) continue;
        if (Math.abs((x.x - mx) * ay - (x.y - my) * ax) < R(x) + 7) { hit = x; at = Math.max(0, along); }
      }
      W.plantsNear(mx + (ax * len) / 2, my + (ay * len) / 2, len / 2 + 10, (p) => {
        const along = (p.x - mx) * ax + (p.y - my) * ay;
        if (along < 0 || along > at) return;
        if (Math.abs((p.x - mx) * ay - (p.y - my) * ax) < 9) { hit = p; at = along; }
      });
      c.tongue = { t: 0.28, len: hit ? at + 4 : len };
      if (!hit) return;
      if (hit.t != null) bite(c, hit, 'tongue');
      else eatPlant(c, hit);
    }
    /** The fox: jump onto the nearest prey ahead within reach and bite it, or leap forward. */
    function pounce(c) {
      const r = R(c), reach = r * 7;
      let best = null, bd = Infinity;
      for (const x of W.all) {
        if (x === c || !x.alive || x.t >= c.t || x.air > 0 || x.burrow > 0 || hiddenFrom(x, c)) continue;
        if (x.me && W.grace > 0) continue;
        const dx = x.x - c.x, dy = x.y - c.y, d = Math.hypot(dx, dy);
        if (d < 1 || d > reach + R(x) || Math.cos(Math.atan2(dy, dx) - c.a) < 0.45) continue;
        if (d < bd) { bd = d; best = x; }
      }
      const fx = c.x, fy = c.y;
      if (best) { const k = Math.max(0, bd - r * 0.6) / bd; c.a = Math.atan2(best.y - fy, best.x - fx); c.x += (best.x - fx) * k; c.y += (best.y - fy) * k; }
      else { c.x += Math.cos(c.a) * r * 3.5; c.y += Math.sin(c.a) * r * 3.5; }
      c.x = clamp(c.x, r, WS - r); c.y = clamp(c.y, r, WS - r);
      c.pounce = { t: 0.3, fx, fy };
      emit('pounce', { c, fx, fy, hit: !!best });
      if (best) bite(c, best, 'pounce');
    }
    function land(c) {
      if (c.t !== OWL) { emit('land', { c, n: 0 }); return; } // the rabbit just lands
      const reach = R(c) * 1.8;
      let n = 0;
      for (const x of W.all) {
        if (x === c || !x.alive || x.t >= c.t) continue;
        if (Math.hypot(x.x - c.x, x.y - c.y) < reach + R(x) && bite(c, x, 'swoop')) n++;
      }
      W.plantsNear(c.x, c.y, reach, (p) => { if (Math.hypot(p.x - c.x, p.y - c.y) < reach) eatPlant(c, p); });
      if (c.me) W.swoop = Math.max(W.swoop, n);
      emit('land', { c, n });
    }

    /* ---------- the creatures' minds ---------- */
    function think(c) {
      const r = R(c), sight = (240 + r * 6) * D.sight;
      let threat = null, td = Infinity, prey = null, pd = Infinity, pdist = Infinity;
      for (const x of W.all) {
        if (x === c || !x.alive) continue;
        const d = Math.hypot(x.x - c.x, x.y - c.y);
        if (d > sight) continue;
        if (x.t > c.t) { if (x.stun <= 0 && x.burrow <= 0 && d < td) { td = d; threat = x; } }
        else if (x.t < c.t) {
          if (hiddenFrom(x, c) && d > r + 26) continue;
          if (x.me && W.grace > 0) continue;
          if (x.shell > 0 || x.spikes > 0 || x.air > 0 || x.burrow > 0 || x.sting > 0) continue; // nobody bites armour
          if (x.t < c.t - 4 && d > r + 40) continue; // big hunters don't bother with crumbs, unless right under their nose
          const w = d / (1 + x.t * 0.25);
          if (w < pd) { pd = w; pdist = d; prey = x; }
        }
      }
      c.goal = null;
      const key = POW[c.t].key, usePow = c.pcd <= 0 && ar.next() < D.pow;
      if (threat && td < (150 + R(threat) * 4) * D.sight) {
        c.mode = 'flee'; c.goal = threat;
        const close = td < R(threat) + r + 70;
        if (usePow && close && (['yuck', 'shell', 'camo', 'spikes', 'web', 'burrow', 'leap', 'sting'].includes(key) || (key === 'screech' && threat.t <= c.t + 2))) power(c);
        else if (close && c.cd <= 0 && ar.next() < D.dash) { c.dash = 0.35; c.cd = 3; }
        return;
      }
      if (prey && c.bored <= 0 && ar.next() < D.hunt) {
        c.mode = 'chase'; c.goal = prey;
        if (usePow) {
          const cos = Math.cos(Math.atan2(prey.y - c.y, prey.x - c.x) - c.a), ahead = cos > 0.85;
          if (key === 'tongue' && ahead && pdist < r * 4.4) power(c);
          else if (key === 'swoop' && pdist < 200) power(c);
          else if (key === 'web' && ahead && pdist < 220 && pdist > 60) power(c);
          else if (key === 'pounce' && cos > 0.5 && pdist < r * 6.5) power(c);
          else if (key === 'strike' && ahead && pdist < r * 3.5) power(c);
          else if (key === 'charge' && ahead && pdist < 320) power(c);
          else if (key === 'roar' && pdist < 260) power(c);
          else if (key === 'screech' && pdist < r * 4) power(c);
          else if (key === 'sting' && ahead && pdist < r + 80) power(c);
        }
        if (pdist < r + 70 && c.cd <= 0 && ar.next() < D.dash * 0.6) { c.dash = 0.3; c.cd = 3.5; }
        return;
      }
      // the nearest plant around (the small ones graze; everyone goes for a golden berry)
      let best = null, bd = 260 * 260;
      if (W.golden && (W.golden.x - c.x) ** 2 + (W.golden.y - c.y) ** 2 < 420 * 420) best = W.golden;
      else if (c.t <= LIZARD) {
        W.plantsNear(c.x, c.y, 260, (p) => { const d = (p.x - c.x) ** 2 + (p.y - c.y) ** 2; if (d < bd) { bd = d; best = p; } });
      }
      if (best) { c.mode = 'graze'; c.goal = best; return; }
      c.mode = 'wander';
      c.wa += (ar.next() - 0.5) * 1.4;
    }
    function steer(c) {
      let dx, dy;
      const g = c.goal;
      if (c.mode === 'flee' && g) { dx = c.x - g.x; dy = c.y - g.y; }
      else if ((c.mode === 'chase' || c.mode === 'graze') && g && g.alive) { dx = g.x - c.x; dy = g.y - c.y; }
      else { dx = Math.cos(c.wa); dy = Math.sin(c.wa); }
      const m = 120; // away from the edges
      if (c.x < m) dx += ((m - c.x) / m) * 2;
      if (c.x > WS - m) dx -= ((c.x - (WS - m)) / m) * 2;
      if (c.y < m) dy += ((m - c.y) / m) * 2;
      if (c.y > WS - m) dy -= ((c.y - (WS - m)) / m) * 2;
      const l = Math.hypot(dx, dy) || 1, k = c.mode === 'wander' ? 0.55 : 1;
      return [(dx / l) * k, (dy / l) * k];
    }

    /* ---------- moving ---------- */
    function speedOf(c) {
      let sp = SP[c.t].v * (c.t === RABBIT ? 1.08 : 1) * (c.me ? tune('speed', 1) * (W.energy <= 0 ? 0.6 : 1) : D.spd * (c.tired > 0 ? 0.72 : 1));
      if (c.air > 0) return sp * (c.t === RABBIT ? 2.3 : 1.9);
      if (inPond(c.x, c.y)) sp *= SWIMMERS.includes(c.t) ? 1.25 : FLIERS.includes(c.t) ? 1 : 0.55;
      if (c.t !== SPIDER && c.charge <= 0 && inWeb(c)) sp *= 0.25;
      if (c.shell > 0) sp *= 0.45;
      if (c.spikes > 0) sp *= 0.5;
      if (c.camo > 0) sp *= 0.85;
      if (c.burrow > 0) sp *= 0.75;
      if (c.dash > 0) sp *= 2.1;
      if (c.sting > 0) sp *= 2.6;
      if (c.strike > 0) sp *= 3;
      if (c.charge > 0) sp *= 1.6;
      if (c.stun > 0 && c.charge <= 0) sp = 0;
      return sp;
    }
    W.speedOf = speedOf;
    const TIMERS = ['dash', 'cd', 'pcd', 'scent', 'yuck', 'shell', 'camo', 'spikes', 'stun', 'bump', 'tail', 'burrow', 'sting', 'strike', 'charge'];
    function move(c, dir, dt) {
      // a dart, a lunge, a charge or a jump always goes somewhere: straight ahead when you don't steer
      if ((c.sting > 0 || c.strike > 0 || c.charge > 0 || (c.air > 0 && c.t === RABBIT)) && Math.hypot(dir[0], dir[1]) < 0.3) dir = [Math.cos(c.a), Math.sin(c.a)];
      const sp = speedOf(c), k = Math.min(1, dt * (c.stun > 0 ? 3 : 9));
      c.vx += (dir[0] * sp - c.vx) * k; c.vy += (dir[1] * sp - c.vy) * k;
      const r = R(c);
      c.x = clamp(c.x + c.vx * dt, r, WS - r); c.y = clamp(c.y + c.vy * dt, r, WS - r);
      const v = Math.hypot(c.vx, c.vy);
      if (v > 12 && c.stun <= 0) {
        let d = Math.atan2(c.vy, c.vx) - c.a;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        c.a += d * Math.min(1, dt * 12);
      }
      c.walk += (v * dt) / Math.max(6, r);
      for (const f of TIMERS) if (c[f] > 0) c[f] = Math.max(0, c[f] - dt);
      if (c.tongue) { c.tongue.t -= dt; if (c.tongue.t <= 0) c.tongue = null; }
      if (c.pounce) { c.pounce.t -= dt; if (c.pounce.t <= 0) c.pounce = null; }
      if (c.air > 0) { c.air -= dt; if (c.air <= 0) { c.air = 0; land(c); } }
    }
    function graze(c) {
      const r = R(c) + 4;
      W.plantsNear(c.x, c.y, r, (p) => { if ((p.x - c.x) ** 2 + (p.y - c.y) ** 2 <= r * r) eatPlant(c, p); });
      if (c.scent > 0) { // the scent trail: plants within reach roll towards you
        W.plantsNear(c.x, c.y, 130, (p) => {
          if (p.k === GOLD) return;
          const dx = c.x - p.x, dy = c.y - p.y, d = Math.hypot(dx, dy);
          if (d < 130 && d > 1) movePlant(p, p.x + (dx / d) * 4, p.y + (dy / d) * 4);
        });
      }
    }

    /* ---------- one step ---------- */
    W.step = (dt, inp) => {
      inp = inp || {};
      W.time += dt;
      if (W.grace > 0) W.grace -= dt;
      // you
      if (me.alive && !W.over) {
        if (inp.dash && me.cd <= 0 && me.stun <= 0 && me.air <= 0) {
          me.dash = 0.32; me.cd = tune('dash', 2.5) * (me.t === BEETLE ? 0.6 : 1); W.energy = Math.max(0, W.energy - 2);
          emit('dash', { c: me });
        }
        if (inp.power) power(me);
        const ix = inp.dx || 0, iy = inp.dy || 0, l = Math.hypot(ix, iy), m = Math.min(1, l);
        move(me, l > 0.01 ? [(ix / l) * m, (iy / l) * m] : [0, 0], dt);
        const drain = (1.3 + me.t * 0.22) * tune('hunger', 1) * (me.t === HEDGEHOG ? 0.75 : 1);
        W.energy = clamp(W.energy - drain * dt + (inPond(me.x, me.y) && me.air <= 0 ? 3 * dt : 0), 0, 100);
        if (W.energy <= 0) {
          W.starve += dt;
          me.xp = Math.max(SP[me.t].xp, me.xp - 6 * dt);
          if (W.starve > 12 && me.t > 0) { // too long without food: you shrink back one step
            me.t--; me.xp = SP[me.t].xp + Math.round((SP[me.t + 1].xp - SP[me.t].xp) * 0.6);
            W.energy = 50; W.starve = 0; W.shrinks++;
            emit('shrink', { c: me });
          }
        } else W.starve = 0;
      }
      // the others
      for (const c of W.all) {
        if (c.me) continue;
        if (!c.alive) { c.re -= dt; if (c.re <= 0) spawn(c, 650, RESPAWN); continue; }
        c.think -= dt;
        if (c.mode === 'chase') { c.chase += dt; if (c.chase > 6) { c.bored = 3; c.chase = 0; c.mode = 'wander'; c.goal = null; } }
        else c.chase = 0;
        if (c.bored > 0) c.bored -= dt;
        // running away tires a creature out for a moment: that is when you catch it
        if (c.mode === 'flee') { c.run += dt; if (c.run > D.tire && c.tired <= 0) { c.tired = 2; c.run = 0; } }
        else c.run = Math.max(0, c.run - dt);
        if (c.tired > 0) c.tired -= dt;
        if (c.goal && c.goal.alive === false) { c.goal = null; c.think = 0; }
        if (c.goal && c.mode === 'chase' && (c.goal.camo > 0 || c.goal.burrow > 0 || c.goal.shell > 0 || c.goal.spikes > 0 || c.goal.air > 0)) { c.goal = null; c.think = 0; }
        if (c.think <= 0 && c.stun <= 0) { c.think = D.react * (0.7 + ar.next() * 0.6); think(c); }
        move(c, steer(c), dt);
      }
      // eating
      for (const c of W.all) if (c.alive && c.air <= 0 && c.burrow <= 0) graze(c);
      const all = W.all;
      for (let i = 0; i < all.length; i++) {
        const a = all[i];
        if (!a.alive || a.air > 0) continue;
        for (let j = i + 1; j < all.length; j++) {
          const b = all[j];
          if (!b.alive || b.air > 0 || a.t === b.t) continue;
          const big = a.t > b.t ? a : b, small = big === a ? b : a;
          if (big.bump > 0 || big.stun > 0) continue;
          const reach = R(big) + R(small) * 0.3 + (big.strike > 0 ? R(big) * 0.7 : 0) + (big.t === BEAR ? R(big) * 0.25 : 0);
          if ((big.x - small.x) ** 2 + (big.y - small.y) ** 2 < reach * reach) { bite(big, small, 'bite'); if (!a.alive) break; }
        }
      }
      // webs land and wear out; plants grow back; now and then a golden berry
      for (const w of W.webs) {
        if (w.fly > 0) { w.fly -= dt; const k = 1 - Math.max(0, w.fly) / 0.3; w.x = w.sx + (w.tx - w.sx) * k; w.y = w.sy + (w.ty - w.sy) * k; }
        else w.life -= dt;
      }
      for (let i = W.webs.length - 1; i >= 0; i--) if (W.webs[i].life <= 0) W.webs.splice(i, 1);
      for (const p of W.plants) if (!p.alive) { p.re -= dt; if (p.re <= 0) placePlant(p); }
      if (o.golden !== false) {
        W.nextGold -= dt;
        if (!W.golden && W.nextGold <= 0) {
          const p = {}; placePlant(p, GOLD); W.golden = p; W.nextGold = GOLD_EVERY;
          emit('golden', { x: p.x, y: p.y });
        }
      }
    };
    /** The top five by growth, and your own place. */
    W.ranking = () => {
      const list = W.all.filter((c) => c.alive).sort((a, b) => b.xp - a.xp);
      return { top: list.slice(0, 5), place: list.indexOf(me) + 1, n: list.length };
    };
    return W;
  }

  /* ---------- levels: 30 in four worlds ----------
     [goal, need, seconds, start tier, difficulty, creatures]. Goals: tier (become it), eat (creatures), score, survive. */
  const LV = [
    ['tier', 1, 90, 0, 'easy', 60], ['tier', 3, 180, 0, 'easy', 60], ['eat', 3, 180, 0, 'easy', 60], ['score', 150, 150, 0, 'easy', 60],
    ['tier', 4, 210, 0, 'normal', 60], ['survive', 0, 90, 0, 'normal', 80], ['eat', 5, 240, 0, 'normal', 60], ['tier', 6, 300, 0, 'normal', 60],
    ['eat', 3, 180, 4, 'normal', 60], ['tier', 6, 150, 4, 'normal', 60], ['survive', 0, 120, 3, 'hard', 70], ['eat', 4, 180, 6, 'normal', 60],
    ['tier', 8, 210, 6, 'normal', 60], ['score', 600, 300, 0, 'normal', 60], ['survive', 0, 150, 7, 'hard', 70], ['tier', 9, 300, 5, 'normal', 60],
    ['eat', 4, 210, 9, 'normal', 60], ['tier', 11, 240, 9, 'hard', 60], ['eat', 6, 180, 10, 'hard', 65], ['survive', 0, 180, 0, 'hard', 80],
    ['tier', 12, 300, 10, 'normal', 60], ['eat', 5, 180, 12, 'hard', 60], ['tier', 7, 330, 0, 'hard', 60],
    ['tier', 14, 210, 12, 'normal', 60], ['eat', 8, 240, 13, 'hard', 65], ['survive', 0, 180, 11, 'hard', 80], ['score', 1000, 420, 0, 'normal', 60],
    ['tier', 15, 360, 13, 'normal', 60], ['tier', 12, 600, 0, 'normal', 60], ['eat', 10, 480, 0, 'normal', 70],
  ];
  function goalText(goal, n, len, start) {
    const m = mmss(len), as = start ? T(` as ${aName(start)}`, ` als ${low(start)}`) : '';
    if (goal === 'tier') return T(`Become ${aName(n)} within ${m}${as}`, `Word een ${low(n)} binnen ${m}${as}`);
    if (goal === 'eat') return T(`Eat ${n} creatures within ${m}${as}`, `Eet ${n} beestjes binnen ${m}${as}`);
    if (goal === 'score') return T(`Score ${fmt(n)} within ${m}${as}`, `Haal ${fmt(n)} punten binnen ${m}${as}`);
    return T(`Survive ${m}${as}`, `Overleef ${m}${as}`);
  }

  const pct = (d) => (v) => `${Math.round((v / d) * 100)}%`;
  const TUNE = [
    { key: 'time', name: T('Round length', 'Duur van een ronde'), min: 1, max: 10, step: 1, def: 5, restart: true, fmt: (v) => `${v} min` },
    { key: 'crowd', name: T('Creatures', 'Beestjes'), desc: T('How many computer creatures live in the garden.', 'Hoeveel computerbeestjes er in de tuin wonen.'), min: 20, max: 100, step: 1, def: 60, restart: true },
    { key: 'world', name: T('Garden size', 'Grootte van de tuin'), min: 2000, max: 4800, step: 100, def: 3200, restart: true, fmt: pct(3200) },
    { key: 'plants', name: T('Plants', 'Planten'), desc: T('How many seeds, berries and mushrooms grow.', 'Hoeveel zaadjes, bessen en paddenstoelen er groeien.'), min: 0.3, max: 2, step: 0.05, def: 1, restart: true, fmt: pct(1) },
    { key: 'hunger', name: T('Hunger', 'Honger'), desc: T('How fast your energy runs out.', 'Hoe snel je energie opraakt.'), min: 0, max: 2, step: 0.05, def: 1, fmt: pct(1) },
    { key: 'speed', name: T('Your speed', 'Jouw snelheid'), min: 0.6, max: 1.6, step: 0.05, def: 1, fmt: pct(1) },
    { key: 'dash', name: T('Dash cooldown', 'Wachttijd sprint'), min: 0.8, max: 6, step: 0.1, def: 2.5, fmt: (v) => `${String(v).replace('.', App.lang === 'nl' ? ',' : '.')} s` },
    { key: 'pcd', name: T('Power cooldown', 'Wachttijd kracht'), desc: T('How long your power takes to recharge.', 'Hoe lang je kracht nodig heeft om op te laden.'), min: 0.2, max: 2, step: 0.05, def: 1, fmt: pct(1) },
  ];

  const css = `
  .fch { display: flex; flex-direction: column; gap: 10px; width: 100%; align-items: center; }
  .fch-wrap { position: relative; width: 100%; max-width: 1000px; height: min(66vh, 640px); min-height: 360px; border: 2px solid var(--ill-ink); border-radius: 14px; overflow: hidden; background: #5E8C45; box-shadow: 0 4px 0 var(--fch-sh); --fch-sh: var(--ill-shadow); touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  [data-theme="dark"] .fch-wrap { --fch-sh: rgba(0, 0, 0, .6); }
  .fch-wrap canvas { display: block; width: 100%; height: 100%; touch-action: none; cursor: crosshair; }
  .fch-wrap .overlay { background: rgba(20, 40, 20, .3); backdrop-filter: none; }
  .fch-wrap .overlay > div { background: var(--p-paper); color: var(--ill-ink); border: 2px solid var(--ill-ink); border-radius: 14px; padding: 14px 22px; box-shadow: 0 4px 0 rgba(0, 0, 0, .4); animation: pop .3s; max-width: 84%; }
  .fch-wrap .overlay p { color: #5b5560; }
  .fch-btns { position: absolute; right: 12px; bottom: 12px; display: flex; gap: 10px; align-items: flex-end; }
  .fch-btns button { --cd: 0; position: relative; padding: 0; border-radius: 50%; border: 2px solid var(--ill-ink); color: var(--ill-ink); font: 700 11px/1.05 var(--font); box-shadow: 0 4px 0 rgba(0, 0, 0, .45); touch-action: none; cursor: pointer; display: grid; place-items: center; align-content: center; gap: 2px; text-align: center; overflow: hidden; }
  .fch-btns button::after { content: ''; position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(rgba(35, 31, 42, .55) calc(var(--cd) * 360deg), transparent 0); pointer-events: none; }
  .fch-btns button:active { transform: translateY(3px); box-shadow: 0 1px 0 rgba(0, 0, 0, .45); }
  .fch-btns svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
  .fch-dash { width: 58px; height: 58px; background: #FBF6EA; }
  .fch-pow { width: 78px; height: 78px; background: var(--p-yellow); }
  .fch-pow span { max-width: 68px; }
  .fch-hint { font-size: 13px; color: var(--muted); text-align: center; max-width: 620px; margin: 0; }
  .fch-card { display: flex; gap: 10px; align-items: flex-start; max-width: 620px; width: 100%; box-sizing: border-box; padding: 10px 12px; border: 2px solid var(--ill-ink); border-radius: 12px; background: var(--surface); box-shadow: 0 3px 0 var(--ill-shadow); font-size: 13px; line-height: 1.35; }
  .fch-card b { font-size: 14px; }
  .fch-card p { margin: 2px 0 0; color: var(--muted); }
  .fch-ico { flex: none; width: 34px; height: 34px; border-radius: 50%; border: 2px solid var(--ill-ink); background: var(--p-yellow); color: var(--ill-ink); display: grid; place-items: center; }
  .fch-ico svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
  @media (max-width: 520px) { .fch-wrap { height: min(62vh, 560px); } .fch-pow { width: 70px; height: 70px; } .fch-dash { width: 52px; height: 52px; } }
  `;

  /* The tile: a frog lashing its tongue at a ladybird, an ant behind it. */
  const ART = (() => {
    const O = `stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
    const S = `stroke="${INK}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"`;
    return `<rect x="1" y="1" width="46" height="46" rx="11" fill="#8CC063" ${O}/>` +
      `<circle cx="37" cy="37" r="7.5" fill="#5BC0EB" ${S}/>` +
      `<path d="M7 41l2-6M11 42l1-5M14 41l-1-5" fill="none" stroke="#4E7F3A" stroke-width="1.6" stroke-linecap="round"/>` +
      `<path d="M25 20l8-6" fill="none" stroke="#E0679A" stroke-width="2.6" stroke-linecap="round"/>` +
      `<ellipse cx="19" cy="27" rx="11.5" ry="9.5" fill="#4E9F5E" ${O}/>` +
      `<path d="M11 33c-3 3-5 5-3 7M27 33c3 3 5 5 3 7" fill="none" ${O}/>` +
      `<circle cx="13" cy="19.5" r="4.2" fill="#4E9F5E" ${O}/><circle cx="24.5" cy="19.5" r="4.2" fill="#4E9F5E" ${O}/>` +
      `<circle cx="13" cy="19" r="2.3" fill="#FBF6EA" ${S}/><circle cx="24.5" cy="19" r="2.3" fill="#FBF6EA" ${S}/>` +
      `<circle cx="13.6" cy="18.5" r="1.1" fill="${INK}"/><circle cx="25.1" cy="18.5" r="1.1" fill="${INK}"/>` +
      `<circle cx="36" cy="11.5" r="5" fill="#D6453D" ${O}/><path d="M36 6.5v10" ${S}/>` +
      `<circle cx="34" cy="10.5" r="1" fill="${INK}"/><circle cx="38" cy="13" r="1" fill="${INK}"/>` +
      `<circle cx="7" cy="9" r="1.6" fill="#4A2E22" ${S}/><circle cx="10" cy="9" r="1.2" fill="#4A2E22" ${S}/><circle cx="12.6" cy="9" r="1" fill="#4A2E22" ${S}/>`;
  })();
  const svgIcon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

  App.register({
    id: 'food-chain',
    name: T('Food Chain', 'Voedselketen'),
    cat: 'arcade',
    by: 'IAMichan',
    added: '2026-12-11',
    badge: T('New', 'Nieuw'),
    desc: T('Start as a tiny ant and eat your way up a food chain of 16 animals to the bear, with a power for every animal.', 'Begin als piepkleine mier en eet je een weg omhoog door een voedselketen van 16 dieren tot de beer, met een eigen kracht voor elk dier.'),
    tags: 'animals dieren evolve evolueren eat eten grow groeien io arena insects insecten ant mier owl uil frog kikker spider spin hedgehog egel lizard hagedis bee bij mouse muis bat vleermuis snake slang rabbit konijn fox vos badger das bear beer survival overleven powers krachten',
    icon: '<circle cx="5" cy="18" r="2"/><circle cx="11" cy="13.5" r="3"/><circle cx="18" cy="7.5" r="4"/><path d="M7 16.4l1.6-1.2M13.6 11.6l1.4-1.2"/>',
    art: ART,
    score: { unit: 'points', better: 'max' },
    daily: true,
    css,
    tune: TUNE,
    bestLabel: (rec) => { const v = rec.get('best:score', null); return v ? T(`Best ${v}`, `Record ${v}`) : null; },
    controls: [
      { keys: ['Arrows', 'WASD'], pad: 'stick', touch: T('Hold your finger where to go', 'Houd je vinger waar je heen wilt'), do: T('Move', 'Bewegen') },
      { keys: 'E', pad: 'X', touch: T('Tap the big round button', 'Tik op de grote ronde knop'), do: T("Your animal's power", 'De kracht van je dier') },
      { keys: 'Space', pad: 'A', touch: T('Tap Dash', 'Tik op Sprint'), do: T('Dash', 'Sprinten') },
      { keys: 'P', pad: 'Y', touch: T('Tap How to play or Settings', 'Tik op Uitleg of Instellingen'), do: T('Pause', 'Pauze') },
    ],
    levels: {
      count: LV.length,
      worlds: [[T('Garden Path', 'Tuinpad'), 1], [T('Pond Side', 'Vijverrand'), 9], [T('Wild Meadow', 'Wilde wei'), 17], [T('Deep Woods', 'Diep bos'), 24]],
      get(n) {
        const [goal, need, len, start, diff, crowd] = LV[clamp(n, 1, LV.length) - 1];
        return {
          options: { level: diff, goal, need, len, start, crowd },
          goal: goalText(goal, need, len, start),
          pass: (res) => !!(res.data && res.data.goalMet),
          stars: (res) => {
            const d = res.data;
            if (!d || !d.goalMet) return 0;
            if (goal === 'survive') return d.peak - start >= 2 ? 3 : d.peak - start >= 1 ? 2 : 1;
            return d.left >= 0.45 ? 3 : d.left >= 0.2 ? 2 : 1;
          },
          starsText: goal === 'survive'
            ? T('Stars: grow one step for 2★, two steps for 3★', 'Sterren: groei één stap voor 2★, twee stappen voor 3★')
            : T('Stars: the sooner, the more (3★ with almost half the time left)', 'Sterren: hoe sneller, hoe meer (3★ met nog bijna de helft van de tijd over)'),
        };
      },
    },
    tutorial: {
      options: { level: 'easy' },
      seed: 7,
      steps: [
        { target: '.fch-wrap', text: T('You are the little ant with the yellow ring. Steer with the mouse, a finger or the arrow keys, and eat seeds and berries to grow.', 'Jij bent het miertje met de gele ring. Stuur met de muis, een vinger of de pijltjes, en eet zaadjes en bessen om te groeien.') },
        { target: '.fch-wrap', text: T('A dashed ring: you can eat it. A red ring with !: it can eat you. Keep away!', 'Een gestippelde ring: die kun jij opeten. Een rode ring met !: die kan jou opeten. Blijf uit de buurt!') },
        { target: '.fch-pow', text: T('Every animal has its own power. The ant smells food: seeds and berries roll towards you. Press E or tap here.', 'Elk dier heeft een eigen kracht. De mier ruikt eten: zaadjes en bessen rollen naar je toe. Druk op E of tik hier.') },
        { target: '.fch-dash', text: T('Dash for a quick burst of speed (Space). Grow, evolve and get a new power with every step. Good luck!', 'Sprint voor een korte uitbarsting van snelheid (spatie). Groei, evolueer en krijg bij elke stap een nieuwe kracht. Succes!') },
      ],
    },
    help: T(`<p>You start as a tiny <b>ant</b> in a big garden. Eat, grow and climb a food chain of sixteen animals, from ant to <b>bear</b>.</p>
      <ul><li><b>Steer</b> with the mouse, by dragging a finger anywhere, or with the arrow keys.</li>
      <li>Seeds, berries and mushrooms make you grow. Every creature at least one step <b>below</b> you is food too, and worth a lot more. Now and then a <b>golden berry</b> appears: look for it on the map.</li>
      <li>Everything <b>above</b> you eats you: a red ring with an <b>!</b>. What you can eat has a dashed ring. Arrows at the edge show who is hunting you.</li>
      <li><b>Dash</b> (Space) for a quick burst of speed. Creatures that run away for long get tired: that is your chance.</li>
      <li>Your <b>energy</b> runs down, faster the bigger you are. A sip from a pond helps a little. Starve too long and you shrink back a step.</li>
      <li>Small creatures (up to the mouse) <b>hide</b> in tall grass; the fox and the owl see them anyway. Ponds slow down everyone who can't swim or fly.</li>
      <li>The round ends when you are eaten or when the time is up. Your score is how much you have grown. In the <b>levels</b> you play for a goal.</li>
      <li>Every animal has its own <b>power</b> (E, right-click or the yellow button) and a talent:</li></ul>`,
    `<p>Je begint als piepkleine <b>mier</b> in een grote tuin. Eet, groei en klim omhoog in een voedselketen van zestien dieren, van mier tot <b>beer</b>.</p>
      <ul><li><b>Sturen</b> doe je met de muis, door ergens met een vinger te slepen, of met de pijltjes.</li>
      <li>Zaadjes, bessen en paddenstoelen laten je groeien. Elk beestje dat minstens één stap <b>onder</b> je staat is ook eten, en veel meer waard. Af en toe verschijnt er een <b>gouden bes</b>: zoek hem op de kaart.</li>
      <li>Alles <b>boven</b> je eet jou op: een rode ring met een <b>!</b>. Wat jij kunt eten heeft een gestippelde ring. Pijlen aan de rand tonen wie op je jaagt.</li>
      <li><b>Sprint</b> (spatie) voor een korte uitbarsting van snelheid. Beestjes die lang vluchten raken moe: dat is je kans.</li>
      <li>Je <b>energie</b> raakt op, sneller naarmate je groter bent. Een slokje uit een vijver helpt een beetje. Te lang honger en je krimpt een stap terug.</li>
      <li>Kleine beestjes (tot en met de muis) <b>verstoppen</b> zich in hoog gras; de vos en de uil zien ze toch. Vijvers vertragen iedereen die niet kan zwemmen of vliegen.</li>
      <li>De ronde is voorbij als je wordt opgegeten of als de tijd om is. Je score is hoeveel je bent gegroeid. In de <b>levels</b> speel je voor een doel.</li>
      <li>Elk dier heeft een eigen <b>kracht</b> (E, rechtermuisknop of de gele knop) en een talent:</li></ul>`) +
      '<ol>' + SP.map((a, k) => `<li><b>${a.name}</b> · ${POW[k].name}: ${POW[k].desc} <i>${POW[k].talent}</i></li>`).join('') + '</ol>',
    achievements: [
      { id: 'frog', name: T('Leap Year', 'Sprongjaar'), desc: T('Grow into a frog.', 'Groei uit tot kikker.'), icon: 'star', test: (e) => e.data && e.data.peak >= FROG },
      { id: 'fox', name: T('Sly Fox', 'Sluwe vos'), desc: T('Grow into a fox.', 'Groei uit tot vos.'), icon: 'star', test: (e) => e.data && e.data.peak >= FOX },
      { id: 'bear', name: T('Top of the Chain', 'Top van de keten'), desc: T('Grow into a bear.', 'Groei uit tot beer.'), icon: 'crown', test: (e) => e.data && e.data.peak >= BEAR },
      { id: 'hunter', name: T('Hungry Hunter', 'Hongerige jager'), desc: T('Eat 25 creatures in one round.', 'Eet 25 beestjes in één ronde.'), icon: 'flame', test: (e) => e.data && e.data.kills >= 25 },
      { id: 'survivor', name: T('Survivor', 'Overlever'), desc: T('Make it to the end of a round without being eaten.', 'Haal het eind van een ronde zonder opgegeten te worden.'), icon: 'medal', test: (e) => e.data && e.data.survived },
      { id: 'p2000', name: T('Big Appetite', 'Flinke trek'), desc: T('Score 2,000 points in one round.', 'Haal 2.000 punten in één ronde.'), icon: 'trophy', test: (e) => e.score >= 2000 },
      { id: 'powers', name: T('Jack of All Trades', 'Duizendpoot'), desc: T('Use the powers of 8 different animals in one round.', 'Gebruik de krachten van 8 verschillende dieren in één ronde.'), icon: 'bolt', test: (e) => e.data && e.data.powers >= 8 },
      { id: 'tongue', name: T('Sticky Tongue', 'Plakkerige tong'), desc: T('Snap up 5 creatures with your tongue in one round.', 'Hap 5 beestjes weg met je tong in één ronde.'), icon: 'target', test: (e) => e.data && e.data.tongue >= 5 },
      { id: 'swoop', name: T('Triple Swoop', 'Drie in één duik'), desc: T('Grab 3 creatures in one swoop.', 'Grijp 3 beestjes in één duikvlucht.'), icon: 'bolt', test: (e) => e.data && e.data.swoop >= 3 },
      { id: 'escape', name: T('Not on the Menu', 'Niet op het menu'), desc: T('Escape a bite with bad taste, a sting, venom, spikes or your tail.', 'Ontsnap aan een beet met een vieze smaak, een angel, gif, stekels of je staart.'), icon: 'shield', test: (e) => e.data && e.data.saves >= 1 },
      { id: 'roar', name: T('Thunder Roar', 'Donderbrul'), desc: T('Freeze 5 creatures with one roar.', 'Laat 5 beestjes bevriezen met één brul.'), icon: 'flame', test: (e) => e.data && e.data.roar >= 5 },
      { id: 'pounce', name: T('Pounce Master', 'Springkampioen'), desc: T('Catch 5 creatures with a pounce in one round.', 'Vang 5 beestjes met een besprong in één ronde.'), icon: 'target', test: (e) => e.data && e.data.pounce >= 5 },
    ],

    mount(root, ctx) {
      const { h } = ctx;
      const isLevel = ctx.mode === 'level';
      const diff = ctx.option('level', 'normal');
      const goal = isLevel ? ctx.option('goal', 'tier') : null;
      const need = isLevel ? +ctx.option('need', 1) : 0;
      const LEN = isLevel ? +ctx.option('len', 120) : ctx.tune('time') * 60;
      const start = isLevel ? clamp(+ctx.option('start', 0) | 0, 0, TOP) : 0;
      const best = isLevel ? 0 : ctx.best('score') || 0;
      const rm = () => App.reducedMotion();

      const W = World({
        seed: ctx.rng.int(2 ** 30), size: ctx.tune('world'), diff, start,
        tune: (k) => (k === 'crowd' && isLevel ? +ctx.option('crowd', 60) : ctx.tune(k)),
      });
      const me = W.me;
      const fxr = App.makeRng(ctx.rng.int(2 ** 30)); // only looks

      /* ---------- the page ---------- */
      const box = h('div', { class: 'fch' });
      root.appendChild(box);
      const bar = ctx.bar([
        { key: 's', label: 'Score', value: fmt(me.xp), hl: true },
        { key: 'a', label: T('Animal', 'Dier'), value: SP[me.t].name },
        { key: 't', label: T('Time', 'Tijd'), value: mmss(LEN) },
        isLevel ? { key: 'g', label: T('Goal', 'Doel'), value: '–' } : { key: 'b', label: T('Best', 'Record'), value: best ? fmt(best) : '–' },
      ]);
      box.appendChild(bar);
      if (!isLevel && (!ctx.locked || 'level' in ((ctx.session && ctx.session.options) || {}))) {
        box.appendChild(h('div', { class: 'g-row' }, ctx.optionSeg('level', [['easy', T('Easy', 'Makkelijk')], ['normal', T('Normal', 'Normaal')], ['hard', T('Hard', 'Moeilijk')]], 'normal')));
      }
      const cv = h('canvas', { role: 'img', 'aria-label': T('The garden, seen from above', 'De tuin, van bovenaf gezien') });
      const powBtn = h('button', { type: 'button', class: 'fch-pow' });
      const dashBtn = h('button', { type: 'button', class: 'fch-dash', 'aria-label': T('Dash', 'Sprinten') }, h('span', { html: svgIcon('M13 2L4 14h7l-1 8 9-12h-7z') }), h('span', null, T('Dash', 'Sprint')));
      const wrap = h('div', { class: 'fch-wrap' }, cv, h('div', { class: 'fch-btns' }, dashBtn, powBtn));
      wrap.fc = W; // for tests
      box.appendChild(wrap);
      const card = h('div', { class: 'fch-card', 'aria-live': 'polite' });
      box.appendChild(card);
      const touch = matchMedia('(pointer: coarse)').matches;
      box.appendChild(h('p', { class: 'fch-hint' }, touch
        ? T('Drag anywhere to steer · the yellow button is your power', 'Sleep ergens om te sturen · de gele knop is je kracht')
        : T('Mouse or arrows to steer · E or right-click: power · Space: dash · P: pause', 'Muis of pijltjes om te sturen · E of rechtermuisknop: kracht · spatie: sprint · P: pauze')));
      let shownTier = -1;
      function showAnimal() {
        if (shownTier === me.t) return;
        shownTier = me.t;
        const P = POW[me.t];
        powBtn.replaceChildren(h('span', { html: svgIcon(P.icon) }), h('span', null, P.name));
        powBtn.setAttribute('aria-label', T(`Power: ${P.name}`, `Kracht: ${P.name}`));
        card.replaceChildren(h('span', { class: 'fch-ico', html: svgIcon(P.icon) }),
          h('div', null, h('b', null, `${SP[me.t].name} · ${P.name}`), h('p', null, P.desc), h('p', null, T(`Talent: ${P.talent}`, `Talent: ${P.talent}`))));
        bar.set('a', SP[me.t].name);
      }
      showAnimal();

      const g = cv.getContext('2d');
      let VW = 600, VH = 400, dpr = 1;
      function fit() {
        const r = wrap.getBoundingClientRect();
        VW = Math.max(200, r.width || 600); VH = Math.max(200, r.height || 400);
        dpr = Math.min(2.5, devicePixelRatio || 1);
        cv.width = Math.round(VW * dpr); cv.height = Math.round(VH * dpr);
      }
      fit();
      if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(fit);
        ro.observe(wrap);
        ctx.cleanup(() => ro.disconnect());
      } else ctx.on(window, 'resize', fit);

      /* ---------- input ---------- */
      let state = 'ready', ended = false;
      const keys = ctx.input ? ctx.input.buttons({ left: ['ArrowLeft', 'a'], right: ['ArrowRight', 'd'], up: ['ArrowUp', 'w'], down: ['ArrowDown', 's'], dash: [' ', 'Shift'], power: ['e', 'q'], pause: ['p'] }) : null;
      const held = (k) => !!(keys && keys.held(k));
      const aim = { on: false, x: 0, y: 0, down: null };
      let wantPower = false, wantDash = false;
      const local = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      ctx.on(cv, 'pointerdown', (e) => {
        e.preventDefault();
        if (state === 'ready' || state === 'paused') { begin(); return; }
        if (e.button === 2) { wantPower = true; return; }
        try { cv.setPointerCapture(e.pointerId); } catch (_e) { /* not supported */ }
        aim.down = e.pointerId;
        const p = local(e); aim.x = p.x; aim.y = p.y; aim.on = true;
      });
      ctx.on(cv, 'pointermove', (e) => {
        if (e.pointerType === 'mouse') aim.on = true;
        else if (e.pointerId !== aim.down) return;
        const p = local(e); aim.x = p.x; aim.y = p.y;
      });
      const up = (e) => { if (e.pointerId === aim.down) { aim.down = null; if (e.pointerType !== 'mouse') aim.on = false; } };
      ctx.on(cv, 'pointerup', up);
      ctx.on(cv, 'pointercancel', up);
      ctx.on(cv, 'pointerleave', (e) => { if (e.pointerType === 'mouse' && aim.down == null) aim.on = false; });
      ctx.on(cv, 'contextmenu', (e) => e.preventDefault());
      const press = (fn) => (e) => { e.preventDefault(); e.stopPropagation(); if (state === 'play') fn(); else begin(); };
      const doPower = press(() => { wantPower = true; }), doDash = press(() => { wantDash = true; });
      ctx.on(powBtn, 'pointerdown', doPower);
      ctx.on(dashBtn, 'pointerdown', doDash);
      ctx.on(powBtn, 'click', (e) => { if (e.detail === 0) doPower(e); });
      ctx.on(dashBtn, 'click', (e) => { if (e.detail === 0) doDash(e); });
      let camS = 1, camX = me.x, camY = me.y;
      function steerInput() {
        const dx = (held('right') ? 1 : 0) - (held('left') ? 1 : 0), dy = (held('down') ? 1 : 0) - (held('up') ? 1 : 0);
        if (dx || dy) return [dx, dy];
        if (!aim.on) return [0, 0];
        // the aim is relative to where you are drawn: about the middle of the view
        const sx = aim.x - (VW / 2 + (me.x - camX) * camS), sy = aim.y - (VH / 2 + (me.y - camY) * camS), d = Math.hypot(sx, sy), r = W.R(me) * camS;
        if (d < r * 0.7) return [0, 0];
        const m = Math.min(1, (d - r * 0.7) / Math.max(40, r * 2));
        return [(sx / d) * m, (sy / d) * m];
      }

      /* ---------- overlay, pause, the end ---------- */
      const ov = h('div', { class: 'overlay' });
      const showOverlay = (title, text) => { ov.replaceChildren(h('div', null, h('h3', null, title), h('p', null, text))); if (!ov.parentNode) wrap.appendChild(ov); };
      showOverlay(isLevel ? `Level ${ctx.session.level}` : T('Tap to start', 'Tik om te starten'),
        isLevel ? goalText(goal, need, LEN, start) : T('Eat what is smaller, flee from what is bigger. Every animal has its own power.', 'Eet wat kleiner is, vlucht voor wat groter is. Elk dier heeft een eigen kracht.'));
      ctx.on(ov, 'pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); begin(); });
      function begin() {
        if (state === 'ready') {
          state = 'play'; ov.remove(); ctx.sfx.tap();
          banner(T(`You are ${aName(me.t)}`, `Je bent een ${low(me.t)}`), isLevel ? goalText(goal, need, LEN, start) : T('Eat seeds and berries to grow', 'Eet zaadjes en bessen om te groeien'));
        } else if (state === 'paused') { state = 'play'; ov.remove(); }
      }
      function pause() {
        if (state !== 'play' || W.over || ended) return;
        state = 'paused'; aim.on = false; aim.down = null;
        showOverlay(T('Paused', 'Pauze'), T('Tap to continue', 'Tik om verder te gaan'));
      }
      ctx.on(document, 'visibilitychange', () => { if (document.hidden) pause(); });
      ctx.on(window, 'blur', pause);
      const unhold = App.wake && App.wake.hold ? App.wake.hold() : null;
      if (unhold) ctx.cleanup(unhold);

      function goalMet() {
        if (!isLevel) return false;
        if (goal === 'tier') return me.t >= need;
        if (goal === 'eat') return W.kills >= need;
        if (goal === 'score') return me.xp >= need;
        return W.time >= LEN && me.alive;
      }
      function goalValue() {
        if (goal === 'tier') return `${SP[Math.min(me.t, need)].name} / ${SP[need].name}`;
        if (goal === 'eat') return `${Math.min(W.kills, need)} / ${need}`;
        if (goal === 'score') return `${fmt(Math.min(me.xp, need))} / ${fmt(need)}`;
        return mmss(Math.max(0, LEN - W.time));
      }
      function end(why) {
        if (ended) return;
        ended = true;
        const score = Math.round(me.xp), survived = why !== 'eaten', met = isLevel && survived && goalMet();
        if (why === 'eaten') { banner(T(`Eaten by ${aName(W.eatenBy.t)}`, `Opgegeten door een ${low(W.eatenBy.t)}`), W.eatenBy.name || ''); ctx.sfx.bad(); ctx.vibrate([30, 40, 30]); }
        else if (why === 'goal') { banner(T('Goal reached!', 'Doel gehaald!'), ''); ctx.sfx.good(); }
        else { banner(T('Time is up!', 'De tijd is om!'), T(`You made it as ${aName(me.t)}`, `Je hebt het gehaald als ${low(me.t)}`)); ctx.sfx.good(); }
        const rank = W.ranking();
        ctx.timeout(() => {
          state = 'over';
          let title;
          if (isLevel) title = met ? T('Level done!', 'Level gehaald!') : why === 'eaten' ? T('Eaten!', 'Opgegeten!') : T('Not quite', 'Net niet');
          else if (best && score > best) title = T('New best', 'Nieuw record');
          else title = why === 'eaten' ? T('Eaten!', 'Opgegeten!') : me.t === TOP ? T('Top of the chain!', 'Top van de keten!') : T('You survived!', 'Je hebt het overleefd!');
          ctx.finish({
            win: isLevel ? met : survived, score, title,
            text: T(`You grew into ${aName(W.peak)} and ate ${W.kills} ${W.kills === 1 ? 'creature' : 'creatures'}.`,
              `Je groeide uit tot ${low(W.peak)} en at ${W.kills} ${W.kills === 1 ? 'beestje' : 'beestjes'}.`),
            stats: [['Score', fmt(score)], [T('Biggest animal', 'Grootste dier'), SP[W.peak].name], [T('Creatures eaten', 'Beestjes gegeten'), String(W.kills)],
              [T('Place', 'Plek'), survived ? `${rank.place} / ${rank.n}` : '–'], [T('Time', 'Tijd'), mmss(W.time)]],
            data: { peak: W.peak, tier: me.t, kills: W.kills, survived, time: Math.round(W.time), powers: bits(W.powers), tongue: W.tongue, swoop: W.swoop, roar: W.roar, pounce: W.pounce, saves: W.saves, goalMet: met, left: Math.max(0, (LEN - W.time) / LEN) },
          });
        }, 1600);
      }

      /* ---------- feedback from the world's events ---------- */
      const parts = [], pops = [], rings = [];
      let ban = { text: '', sub: '', t: 0 }, shake = 0;
      function banner(text, sub) { ban = { text, sub: sub || '', t: 2.4 }; }
      function burst(x, y, n, cols, sp) {
        if (rm() || parts.length > 400) return;
        for (let i = 0; i < n; i++) {
          const a = fxr.next() * TAU, s = sp * (0.4 + fxr.next());
          parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.55, max: 0.55, col: cols[i % cols.length], s: 2 + fxr.next() * 3 });
        }
      }
      const near = (x, y) => Math.abs(x - me.x) < VW / camS && Math.abs(y - me.y) < VH / camS;
      const POW_TONE = { scent: 520, yuck: 300, sting: 940, shell: 200, web: 640, burrow: 170, tongue: 880, camo: 420, screech: 1250, spikes: 260, strike: 600, leap: 560, pounce: 680, swoop: 740, charge: 230, roar: 110 };
      function events() {
        for (const e of W.ev) {
          const c = e.c || e.big;
          switch (e.k) {
            case 'plant':
              if (c.me) {
                pops.push({ x: e.x, y: e.y, text: '+' + e.xp, life: 0.8, big: e.kind === GOLD });
                ctx.tone(700 + e.kind * 160, 0.04, 'sine', 0.022);
                if (e.kind === GOLD) { burst(e.x, e.y, 18, ['#F2C641', '#FBF6EA'], 200); banner(T('Golden berry!', 'Gouden bes!'), '+' + e.xp); }
              }
              break;
            case 'eat':
              if (near(e.small.x, e.small.y)) burst(e.small.x, e.small.y, 10, ['#FBF6EA', '#D6453D', '#F2C641'], 160);
              if (e.big.me) {
                pops.push({ x: e.small.x, y: e.small.y, text: '+' + PREY_XP[e.small.t], life: 1, big: true });
                ctx.tone(220, 0.1, 'square', 0.04); ctx.timeout(() => ctx.tone(330, 0.1, 'square', 0.04), 70);
              }
              break;
            case 'evolve':
              if (c.me) {
                burst(me.x, me.y, 26, ['#F2C641', '#FBF6EA', '#6CCB7A'], 240);
                rings.push({ x: me.x, y: me.y, r: W.R(me), max: W.R(me) * 4, life: 0.6 });
                banner(T(`You are ${aName(me.t)}!`, `Je bent een ${low(me.t)}!`), T(`New power: ${POW[me.t].name}`, `Nieuwe kracht: ${POW[me.t].name}`));
                [523, 659, 784, 1047].forEach((fq, i) => ctx.timeout(() => ctx.tone(fq, 0.12, 'triangle', 0.05), i * 80));
                ctx.vibrate(25);
              }
              break;
            case 'shrink':
              banner(T('Too hungry: you shrank!', 'Te veel honger: je bent gekrompen!'), T(`Back to ${aName(me.t)}`, `Terug naar ${low(me.t)}`));
              ctx.sfx.bad();
              break;
            case 'power':
              if (c.me) { ctx.tone(POW_TONE[e.key] || 500, 0.12, 'triangle', 0.05); ctx.tutorialStep('power'); }
              break;
            case 'spit': case 'prick': case 'bounce': case 'tail': case 'sting': case 'venom':
              if (near(e.small.x, e.small.y)) burst(e.small.x, e.small.y, 8, e.k === 'prick' ? ['#5C4330', '#FBF6EA'] : e.k === 'venom' ? ['#8CC063', '#4F7A2A'] : ['#F2C641', '#D6453D'], 150);
              if (e.small.me) {
                const msg = { spit: T('Spat out! Yuck!', 'Uitgespuugd! Bah!'), prick: T('Ouch, spikes!', 'Au, stekels!'), bounce: T('Bounced off your shell', 'Afgeketst op je schild'), tail: T('You dropped your tail!', 'Je liet je staart vallen!'), sting: T('Stung it!', 'Gestoken!'), venom: T('Venomed it!', 'Gif uitgedeeld!') }[e.k];
                pops.push({ x: me.x, y: me.y - W.R(me) - 10, text: msg, life: 1.4, big: true });
                ctx.tone(480, 0.1, 'triangle', 0.05); ctx.timeout(() => ctx.tone(720, 0.12, 'triangle', 0.05), 90);
              } else if (e.big.me) {
                pops.push({ x: me.x, y: me.y - W.R(me) - 10, text: { spit: T('Yuck!', 'Bah!'), prick: T('Ouch!', 'Au!'), bounce: T('Bonk!', 'Boink!'), tail: T('Only the tail…', 'Alleen de staart…'), sting: T('Ouch, a sting!', 'Au, een angel!'), venom: T('Venom!', 'Gif!') }[e.k], life: 1.2, big: true });
                ctx.tone(150, 0.15, 'sawtooth', 0.04);
                if (e.k === 'prick') shake = 10;
              }
              break;
            case 'land':
              if (near(c.x, c.y)) { rings.push({ x: c.x, y: c.y, r: W.R(c), max: W.R(c) * 2.2, life: 0.4 }); if (c.me) { shake = 6; ctx.tone(160, 0.18, 'sine', 0.06); } }
              break;
            case 'screech': case 'roar':
              if (near(c.x, c.y)) {
                const roar = e.k === 'roar';
                rings.push({ x: c.x, y: c.y, r: W.R(c), max: e.reach, life: 0.55, col: roar ? '#F2C641' : '#CDB8F0', w: roar ? 5 : 3 });
                if (!roar) rings.push({ x: c.x, y: c.y, r: W.R(c), max: e.reach * 0.6, life: 0.45, col: '#CDB8F0' });
                if (roar) shake = Math.max(shake, c.me ? 9 : 4);
              }
              if (c.me && e.n) pops.push({ x: me.x, y: me.y - W.R(me) - 10, text: T(`${e.n} dazed!`, `${e.n} versuft!`), life: 1.2, big: true });
              else if (!c.me && me.stun > 0 && near(c.x, c.y)) pops.push({ x: me.x, y: me.y - W.R(me) - 10, text: T('Dazed!', 'Versuft!'), life: 1.2, big: true });
              break;
            case 'pounce':
              if (near(c.x, c.y)) burst(c.x, c.y, 10, ['#E07A2E', '#FBF6EA'], 160);
              break;
            case 'golden':
              banner(T('A golden berry!', 'Een gouden bes!'), T('Look for the gold dot on the map', 'Zoek de gouden stip op de kaart'));
              ctx.tone(988, 0.1, 'sine', 0.04); ctx.timeout(() => ctx.tone(1319, 0.14, 'sine', 0.04), 100);
              break;
            case 'dash':
              ctx.tone(380, 0.08, 'triangle', 0.035);
              break;
            case 'end':
              burst(me.x, me.y, 20, [SP[me.t].col, '#FBF6EA'], 200);
              break;
          }
        }
        W.ev.length = 0;
      }

      /* ---------- the loop ---------- */
      let shownLeft = -1, shownXp = -1, shownGoal = '', lastCd = -1, lastDcd = -1;
      ctx.loop((dt) => {
        if (state === 'play' && document.querySelector('.modal-bg')) pause(); // the game menu or the gear is open
        if (keys) {
          if (keys.pressed('pause')) { if (state === 'play') pause(); else begin(); }
          else {
            const pw = keys.pressed('power'), da = keys.pressed('dash'); // read both every frame, so neither is lost
            if (state === 'play') { if (pw) wantPower = true; if (da) wantDash = true; }
            else if ((pw || da) && (state === 'ready' || state === 'paused')) begin();
          }
        }
        dt = Math.min(dt, 0.1);
        if (state === 'play') {
          const n = Math.max(1, Math.ceil(dt / STEP));
          const [dx, dy] = steerInput();
          for (let i = 0; i < n; i++) {
            W.step(dt / n, { dx, dy, dash: wantDash && i === 0, power: wantPower && i === 0 });
            if (i === 0) { wantDash = false; wantPower = false; }
          }
          events();
          if (!ended) {
            if (W.over) end('eaten');
            else if (isLevel && goal !== 'survive' && goalMet()) end('goal');
            else if (W.time >= LEN) end('time');
          }
          const left = Math.ceil(LEN - W.time);
          if (left !== shownLeft) { shownLeft = left; bar.set('t', mmss(left)); }
          const xp = Math.round(me.xp);
          if (xp !== shownXp) { shownXp = xp; bar.set('s', fmt(xp)); if (!isLevel && best && xp > best) bar.set('b', fmt(xp)); }
          if (isLevel) { const gv = goalValue(); if (gv !== shownGoal) { shownGoal = gv; bar.set('g', gv); } }
          showAnimal();
        }
        // cooldown rings on the buttons
        const cd = me.pcd > 0 ? Math.round((me.pcd / (POW[me.t].cd * ctx.tune('pcd'))) * 50) / 50 : 0;
        if (cd !== lastCd) { lastCd = cd; powBtn.style.setProperty('--cd', String(cd)); powBtn.setAttribute('aria-disabled', cd > 0 ? 'true' : 'false'); }
        const dcd = me.cd > 0 ? Math.round((me.cd / (ctx.tune('dash') * (me.t === BEETLE ? 0.6 : 1))) * 50) / 50 : 0;
        if (dcd !== lastDcd) { lastDcd = dcd; dashBtn.style.setProperty('--cd', String(dcd)); dashBtn.setAttribute('aria-disabled', dcd > 0 ? 'true' : 'false'); }
        for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; p.life -= dt; }
        for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
        for (const p of pops) { p.y -= 30 * dt; p.life -= dt; }
        for (let i = pops.length - 1; i >= 0; i--) if (pops[i].life <= 0) pops.splice(i, 1);
        for (const r of rings) { r.life -= dt; r.r += (r.max - r.r) * Math.min(1, dt * 10); }
        for (let i = rings.length - 1; i >= 0; i--) if (rings[i].life <= 0) rings.splice(i, 1);
        if (ban.t > 0) ban.t -= dt;
        shake = Math.max(0, shake - dt * 30);
        draw(dt);
      });

      /* ---------- drawing ---------- */
      const circle = (x, y, r) => { g.beginPath(); g.arc(x, y, Math.max(0.1, r), 0, TAU); };
      const ell = (x, y, rx, ry) => { g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU); };
      const fillStroke = (fill, lw) => { g.fillStyle = fill; g.fill(); g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); };
      const line = (x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
      function legs(r, n, len, wig, lw) {
        g.strokeStyle = INK; g.lineWidth = lw; g.lineCap = 'round';
        for (let i = 0; i < n; i++) {
          const px = (i - (n - 1) / 2) * r * 0.42, sw = Math.sin(wig + i * 2.1) * r * 0.18;
          line(px, 0, px + sw + r * 0.1, -r * len); line(px, 0, px - sw + r * 0.1, r * len);
        }
      }
      function spikeBall(r, lw, n, inner, outer, col) {
        g.beginPath();
        for (let i = 0; i <= n * 2; i++) { const a = (i / (n * 2)) * TAU, rr = i % 2 ? r * outer : r * inner; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
        g.closePath(); fillStroke(col, lw);
      }
      /** Draws creature c facing +x at the origin, with radius r. */
      function animal(c, r, wig) {
        const lw = Math.max(1.2, r * 0.09);
        g.lineJoin = 'round'; g.lineCap = 'round';
        switch (SP[c.t].id) {
          case 'ant':
            legs(r, 3, 1.05, wig, lw * 0.8);
            ell(-r * 0.55, 0, r * 0.5, r * 0.38); fillStroke('#4A2E22', lw);
            ell(0, 0, r * 0.28, r * 0.22); fillStroke('#5C3A2A', lw);
            ell(r * 0.5, 0, r * 0.3, r * 0.28); fillStroke('#4A2E22', lw);
            g.lineWidth = lw * 0.7; line(r * 0.7, -r * 0.1, r * 1.1, -r * 0.5); line(r * 0.7, r * 0.1, r * 1.1, r * 0.5);
            break;
          case 'ladybird': {
            const open = c.yuck > 0 ? 0.35 + Math.sin(wig * 3) * 0.1 : 0;
            legs(r, 3, 0.95, wig, lw * 0.8);
            circle(r * 0.62, 0, r * 0.38); fillStroke(INK, lw);
            for (const s of [-1, 1]) {
              g.save(); g.rotate(s * open);
              g.beginPath(); g.moveTo(r * 0.77, 0); g.arc(-r * 0.05, 0, r * 0.82, 0, s * Math.PI, s < 0); g.closePath();
              fillStroke(c.yuck > 0 ? '#F2715F' : '#D6453D', lw);
              g.fillStyle = INK;
              for (const [x, y, sz] of [[0.2, 0.42, 0.16], [-0.4, 0.36, 0.15], [-0.08, 0.18, 0.1]]) { circle(x * r, s * y * r, sz * r); g.fill(); }
              g.restore();
            }
            g.fillStyle = '#FBF6EA'; circle(r * 0.82, -r * 0.16, r * 0.08); g.fill(); circle(r * 0.82, r * 0.16, r * 0.08); g.fill();
            break;
          }
          case 'beetle':
            if (c.shell <= 0) {
              legs(r, 3, 1, wig, lw * 0.9);
              g.lineWidth = lw * 0.8; line(r * 0.95, -r * 0.12, r * 1.2, -r * 0.3); line(r * 0.95, r * 0.12, r * 1.2, r * 0.3);
              ell(r * 0.72, 0, r * 0.3, r * 0.3); fillStroke('#1F4F45', lw);
              ell(-r * 0.1, 0, r * 0.82, r * 0.64); fillStroke('#2E7D6B', lw);
            } else { // tucked in under the shell
              ell(0, 0, r * 0.92, r * 0.82); fillStroke('#245F52', lw * 1.3);
              g.strokeStyle = 'rgba(191,227,242,.9)'; g.lineWidth = lw; circle(0, 0, r * 1.05); g.stroke();
            }
            g.strokeStyle = INK; g.lineWidth = lw * 0.8; line(-r * 0.9, 0, r * 0.38, 0);
            g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = lw; g.beginPath(); g.ellipse(-r * 0.15, -r * 0.3, r * 0.4, r * 0.14, 0, Math.PI, TAU); g.stroke();
            break;
          case 'spider': {
            g.strokeStyle = INK; g.lineWidth = lw; g.lineCap = 'round';
            for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
              const a = -0.95 + i * 0.6 + Math.sin(wig + i * 1.7) * 0.12;
              const kx = Math.cos(a) * r * 0.75, ky = s * (Math.abs(Math.sin(a)) * r * 0.5 + r * 0.55);
              g.beginPath(); g.moveTo(r * 0.1, 0); g.lineTo(kx + r * 0.1, ky); g.lineTo(kx * 1.3 + r * 0.1, ky * 1.45); g.stroke();
            }
            circle(-r * 0.38, 0, r * 0.55); fillStroke('#5B4A6B', lw);
            circle(r * 0.36, 0, r * 0.32); fillStroke('#433650', lw);
            g.fillStyle = '#E8A33D'; circle(-r * 0.38, 0, r * 0.16); g.fill(); circle(-r * 0.7, 0, r * 0.09); g.fill();
            g.fillStyle = '#FBF6EA'; for (const y of [-0.12, 0.12]) { circle(r * 0.55, y * r, r * 0.07); g.fill(); }
            break;
          }
          case 'frog': {
            const k = Math.sin(wig) * 0.12;
            for (const s of [-1, 1]) {
              g.beginPath(); g.moveTo(-r * 0.4, s * r * 0.4); g.quadraticCurveTo(-r * (1.05 + k), s * r * 0.9, -r * (0.6 - k), s * r * 0.95); g.lineTo(-r * 0.2, s * r * 0.55);
              fillStroke('#3E8A4E', lw);
              ell(r * 0.45, s * r * 0.62, r * 0.2, r * 0.12); fillStroke('#3E8A4E', lw);
            }
            ell(0, 0, r * 0.82, r * 0.66); fillStroke('#4E9F5E', lw);
            g.fillStyle = '#6CCB7A'; ell(-r * 0.2, 0, r * 0.35, r * 0.25); g.fill();
            for (const s of [-1, 1]) {
              circle(r * 0.45, s * r * 0.36, r * 0.22); fillStroke('#4E9F5E', lw);
              g.fillStyle = '#FBF6EA'; circle(r * 0.5, s * r * 0.36, r * 0.14); g.fill();
              g.fillStyle = INK; circle(r * 0.55, s * r * 0.36, r * 0.07); g.fill();
            }
            break;
          }
          case 'lizard': {
            const sw = Math.sin(wig) * r * 0.25, tl = c.tail > 0 ? 0.62 : 1.65; // a stub while the tail grows back
            const skin = c.camo > 0 ? '#8CC063' : '#E8A33D';
            g.beginPath(); g.moveTo(-r * 0.4, -r * 0.16); g.quadraticCurveTo(-r * Math.min(1.1, tl), -r * 0.1 + sw, -r * tl, sw * 1.6 * (tl / 1.65)); g.quadraticCurveTo(-r * Math.min(1.1, tl), r * 0.1 + sw, -r * 0.4, r * 0.16);
            fillStroke(c.camo > 0 ? '#7DB357' : '#D9922E', lw);
            for (const [x, s] of [[0.3, -1], [0.3, 1], [-0.35, -1], [-0.35, 1]]) {
              const f = Math.sin(wig + x * 4 + s) * r * 0.12;
              g.lineWidth = lw * 1.6; g.strokeStyle = INK; line(x * r, 0, x * r + f, s * r * 0.55);
            }
            ell(0, 0, r * 0.62, r * 0.3); fillStroke(skin, lw);
            ell(r * 0.72, 0, r * 0.32, r * 0.23); fillStroke(skin, lw);
            g.fillStyle = c.camo > 0 ? '#5E9A45' : '#B5702A'; for (const x of [-0.35, -0.05, 0.25]) { circle(x * r, 0, r * 0.08); g.fill(); }
            g.fillStyle = INK; circle(r * 0.82, -r * 0.13, r * 0.05); g.fill(); circle(r * 0.82, r * 0.13, r * 0.05); g.fill();
            break;
          }
          case 'hedgehog': {
            if (c.spikes > 0) { // rolled up: spikes all round, the face tucked away
              g.rotate(wig * 0.6);
              spikeBall(r, lw, 14, 0.72, 1.08, '#5C4330');
              circle(0, 0, r * 0.62); fillStroke('#7A5A3E', lw);
              g.strokeStyle = 'rgba(35,31,42,.4)'; g.lineWidth = lw * 0.8;
              for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; line(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2, Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5); }
              break;
            }
            g.beginPath();
            for (let i = 0, n = 22; i <= n; i++) {
              const a = Math.PI * 0.32 + (i / n) * Math.PI * 1.36, rr = i % 2 ? r * 0.98 : r * 0.72;
              const x = Math.cos(a) * rr - r * 0.05, y = Math.sin(a) * rr;
              if (i) g.lineTo(x, y); else g.moveTo(x, y);
            }
            g.closePath(); fillStroke('#5C4330', lw);
            circle(-r * 0.05, 0, r * 0.66); fillStroke('#8A6748', lw);
            ell(r * 0.55, 0, r * 0.4, r * 0.32); fillStroke('#E8C9A0', lw);
            g.fillStyle = INK; circle(r * 0.95, 0, r * 0.08); g.fill();
            circle(r * 0.62, -r * 0.14, r * 0.05); g.fill(); circle(r * 0.62, r * 0.14, r * 0.05); g.fill();
            break;
          }
          case 'bee': {
            g.beginPath(); g.moveTo(-r * 0.8, -r * 0.12); g.lineTo(-r * 1.18, 0); g.lineTo(-r * 0.8, r * 0.12); g.closePath(); fillStroke(INK, lw * 0.6);
            legs(r * 0.8, 3, 0.9, wig, lw * 0.7);
            ell(-r * 0.15, 0, r * 0.75, r * 0.5); fillStroke(c.sting > 0 ? '#FFD95A' : '#F2C641', lw);
            g.save(); ell(-r * 0.15, 0, r * 0.75, r * 0.5); g.clip(); g.fillStyle = INK; for (const x of [-0.62, -0.28]) g.fillRect(x * r, -r, r * 0.17, r * 2); g.restore();
            ell(-r * 0.15, 0, r * 0.75, r * 0.5); g.strokeStyle = INK; g.lineWidth = lw; g.stroke();
            circle(r * 0.62, 0, r * 0.3); fillStroke('#3A3036', lw);
            g.lineWidth = lw * 0.7; line(r * 0.82, -r * 0.1, r * 1.1, -r * 0.36); line(r * 0.82, r * 0.1, r * 1.1, r * 0.36);
            const fl = Math.sin(wig * 7) * 0.3;
            g.fillStyle = 'rgba(225,242,255,.78)'; g.strokeStyle = INK; g.lineWidth = lw * 0.6;
            for (const s of [-1, 1]) { g.save(); g.rotate(s * (0.45 + fl)); ell(-r * 0.05, s * r * 0.62, r * 0.46, r * 0.26); g.fill(); g.stroke(); g.restore(); }
            break;
          }
          case 'mouse': {
            if (c.burrow > 0) { // a heap of earth crawling along
              ell(0, 0, r * 0.95, r * 0.8); fillStroke('#7A5A3E', lw);
              g.fillStyle = '#5C4330';
              for (const [x, y, z] of [[-0.3, -0.2, 0.18], [0.25, 0.15, 0.15], [0.05, -0.35, 0.1], [-0.1, 0.3, 0.12], [0.45, -0.25, 0.08]]) { circle(x * r, y * r, z * r); g.fill(); }
              break;
            }
            const sw = Math.sin(wig) * r * 0.4;
            g.beginPath(); g.moveTo(-r * 0.7, 0); g.quadraticCurveTo(-r * 1.3, sw, -r * 1.8, -sw * 0.6);
            g.lineWidth = lw * 2.4; g.strokeStyle = INK; g.stroke(); g.lineWidth = lw * 1.1; g.strokeStyle = '#E8A3AE'; g.stroke();
            for (const [x, s] of [[0.35, -1], [0.35, 1], [-0.4, -1], [-0.4, 1]]) { ell(x * r + Math.sin(wig + x * 5 + s) * r * 0.1, s * r * 0.5, r * 0.13, r * 0.09); fillStroke('#E8A3AE', lw * 0.6); }
            ell(-r * 0.1, 0, r * 0.78, r * 0.55); fillStroke('#9A8F94', lw);
            ell(r * 0.55, 0, r * 0.42, r * 0.34); fillStroke('#A89DA2', lw);
            for (const s of [-1, 1]) { circle(r * 0.32, s * r * 0.4, r * 0.24); fillStroke('#A89DA2', lw); g.fillStyle = '#E8A3AE'; circle(r * 0.34, s * r * 0.4, r * 0.13); g.fill(); }
            g.fillStyle = INK; circle(r * 0.72, -r * 0.15, r * 0.06); g.fill(); circle(r * 0.72, r * 0.15, r * 0.06); g.fill();
            circle(r * 0.97, 0, r * 0.08); fillStroke('#E0679A', lw * 0.5);
            g.strokeStyle = 'rgba(35,31,42,.55)'; g.lineWidth = lw * 0.5;
            for (const s of [-1, 1]) for (const k of [-0.15, 0.15]) line(r * 0.9, s * r * 0.08, r * 1.25, s * r * (0.25 + k));
            break;
          }
          case 'bat': {
            const f = Math.sin(wig * 3) * 0.22;
            for (const s of [-1, 1]) {
              g.beginPath(); g.moveTo(r * 0.25, s * r * 0.15);
              g.lineTo(r * 0.15, s * r * (1.3 + f));
              g.quadraticCurveTo(-r * 0.1, s * r * 0.95, -r * 0.35, s * r * (1.15 + f * 0.6));
              g.quadraticCurveTo(-r * 0.45, s * r * 0.75, -r * 0.72, s * r * (0.85 + f * 0.4));
              g.quadraticCurveTo(-r * 0.55, s * r * 0.4, -r * 0.4, s * r * 0.15);
              g.closePath(); fillStroke('#5E4C72', lw);
              g.strokeStyle = 'rgba(35,31,42,.45)'; g.lineWidth = lw * 0.6;
              line(r * 0.2, s * r * 0.2, -r * 0.35, s * r * (1.15 + f * 0.6)); line(r * 0.2, s * r * 0.2, -r * 0.72, s * r * (0.85 + f * 0.4));
            }
            ell(-r * 0.12, 0, r * 0.48, r * 0.33); fillStroke('#4A3B5C', lw);
            for (const s of [-1, 1]) { g.beginPath(); g.moveTo(r * 0.3, s * r * 0.08); g.lineTo(r * 0.62, s * r * 0.32); g.lineTo(r * 0.5, s * r * 0.04); fillStroke('#4A3B5C', lw * 0.8); }
            circle(r * 0.4, 0, r * 0.24); fillStroke('#56466A', lw);
            g.fillStyle = '#F2C641'; circle(r * 0.52, -r * 0.1, r * 0.05); g.fill(); circle(r * 0.52, r * 0.1, r * 0.05); g.fill();
            break;
          }
          case 'snake': {
            const len = c.strike > 0 ? 3.3 : 2.6, n = 16, amp = r * (c.strike > 0 ? 0.1 : 0.32);
            const pts = [];
            for (let i = 0; i <= n; i++) { const u = i / n; pts.push([r * 0.6 - u * r * len, Math.sin(wig * 1.5 - u * 6) * amp * Math.min(1, u * 3)]); }
            const path = () => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };
            path(); g.strokeStyle = INK; g.lineWidth = r * 0.6 + lw * 2; g.stroke();
            path(); g.strokeStyle = '#6E9A3A'; g.lineWidth = r * 0.6; g.stroke();
            path(); g.setLineDash([r * 0.18, r * 0.22]); g.strokeStyle = '#4F7A2A'; g.lineWidth = r * 0.2; g.stroke(); g.setLineDash([]);
            if (c.strike > 0 || Math.sin(wig * 2.3) > 0.5) {
              g.strokeStyle = '#D6453D'; g.lineWidth = lw * 0.8;
              line(r * 1.1, 0, r * 1.45, 0); line(r * 1.45, 0, r * 1.6, -r * 0.1); line(r * 1.45, 0, r * 1.6, r * 0.1);
            }
            ell(r * 0.8, 0, r * 0.42, r * 0.32); fillStroke('#7DAA45', lw);
            for (const s of [-1, 1]) { circle(r * 0.92, s * r * 0.17, r * 0.09); fillStroke('#F2C641', lw * 0.5); g.fillStyle = INK; ell(r * 0.92, s * r * 0.17, r * 0.025, r * 0.07); g.fill(); }
            break;
          }
          case 'rabbit': {
            const up = c.air > 0, hop = Math.abs(Math.sin(wig)) * r * 0.08;
            for (const s of [-1, 1]) { ell(-r * 0.4 - hop, s * r * 0.48, r * 0.36, r * 0.14); fillStroke('#B48D66', lw); }
            ell(-r * 0.1, 0, r * 0.72, r * 0.54); fillStroke('#C9A27A', lw);
            circle(-r * 0.82, 0, r * 0.22); fillStroke('#FBF6EA', lw);
            circle(r * 0.55, 0, r * 0.36); fillStroke('#D2AE87', lw);
            for (const s of [-1, 1]) {
              g.save(); g.translate(r * 0.42, s * r * 0.14); g.rotate(Math.PI + s * (up ? 0.75 : 0.22));
              ell(r * 0.48, 0, r * 0.52, r * 0.14); fillStroke('#D2AE87', lw);
              g.fillStyle = '#EDB0B8'; ell(r * 0.5, 0, r * 0.38, r * 0.07); g.fill();
              g.restore();
            }
            g.fillStyle = INK; circle(r * 0.7, -r * 0.18, r * 0.06); g.fill(); circle(r * 0.7, r * 0.18, r * 0.06); g.fill();
            circle(r * 0.9, 0, r * 0.07); fillStroke('#E0679A', lw * 0.5);
            break;
          }
          case 'fox': {
            const sw = Math.sin(wig) * r * 0.25;
            g.beginPath(); g.moveTo(-r * 0.5, -r * 0.2); g.quadraticCurveTo(-r * 1.15, -r * 0.5 + sw, -r * 1.65, sw); g.quadraticCurveTo(-r * 1.15, r * 0.5 + sw, -r * 0.5, r * 0.2);
            fillStroke('#E07A2E', lw);
            ell(-r * 1.47, sw * 0.98, r * 0.2, r * 0.15); fillStroke('#FBF6EA', lw * 0.8);
            for (const [x, s] of [[0.35, -1], [0.35, 1], [-0.35, -1], [-0.35, 1]]) { ell(x * r + Math.sin(wig + x * 5 + s) * r * 0.12, s * r * 0.4, r * 0.14, r * 0.1); fillStroke('#3A2A26', lw * 0.7); }
            ell(-r * 0.05, 0, r * 0.66, r * 0.4); fillStroke('#E07A2E', lw);
            g.beginPath(); g.moveTo(r * 1.08, 0); g.lineTo(r * 0.55, -r * 0.34); g.lineTo(r * 0.32, 0); g.lineTo(r * 0.55, r * 0.34); g.closePath(); fillStroke('#E8873A', lw);
            g.fillStyle = '#FBF6EA'; g.beginPath(); g.moveTo(r * 1.04, 0); g.lineTo(r * 0.7, -r * 0.18); g.lineTo(r * 0.62, 0); g.lineTo(r * 0.7, r * 0.18); g.closePath(); g.fill();
            for (const s of [-1, 1]) { g.beginPath(); g.moveTo(r * 0.55, s * r * 0.16); g.lineTo(r * 0.3, s * r * 0.5); g.lineTo(r * 0.36, s * r * 0.12); fillStroke('#3A2A26', lw * 0.8); }
            g.fillStyle = INK; circle(r * 1.08, 0, r * 0.07); g.fill(); circle(r * 0.72, -r * 0.12, r * 0.05); g.fill(); circle(r * 0.72, r * 0.12, r * 0.05); g.fill();
            break;
          }
          case 'badger': {
            for (const [x, s] of [[0.4, -1], [0.4, 1], [-0.4, -1], [-0.4, 1]]) { ell(x * r + Math.sin(wig + x * 5 + s) * r * 0.1, s * r * 0.55, r * 0.16, r * 0.12); fillStroke('#2E2A30', lw * 0.8); }
            ell(-r * 0.1, 0, r * 0.8, r * 0.58); fillStroke('#6B6670', lw);
            g.fillStyle = '#8A8590'; ell(-r * 0.25, 0, r * 0.5, r * 0.2); g.fill();
            ell(r * 0.62, 0, r * 0.4, r * 0.3); fillStroke('#FBF6EA', lw);
            g.save(); ell(r * 0.62, 0, r * 0.4, r * 0.3); g.clip(); g.fillStyle = INK;
            for (const s of [-1, 1]) { ell(r * 0.62, s * r * 0.17, r * 0.5, r * 0.07); g.fill(); }
            g.restore();
            for (const s of [-1, 1]) { circle(r * 0.3, s * r * 0.3, r * 0.09); fillStroke('#FBF6EA', lw * 0.7); }
            g.fillStyle = INK; circle(r * 1.0, 0, r * 0.07); g.fill();
            break;
          }
          case 'bear': {
            for (const [x, s] of [[0.45, -1], [0.45, 1], [-0.45, -1], [-0.45, 1]]) { circle(x * r + Math.sin(wig + x * 5 + s) * r * 0.09, s * r * 0.55, r * 0.2); fillStroke('#5E3E28', lw); }
            ell(-r * 0.1, 0, r * 0.76, r * 0.64); fillStroke('#7A5236', lw);
            g.fillStyle = '#8C6242'; ell(-r * 0.2, 0, r * 0.45, r * 0.32); g.fill();
            for (const s of [-1, 1]) { circle(r * 0.35, s * r * 0.34, r * 0.13); fillStroke('#7A5236', lw); g.fillStyle = '#5E3E28'; circle(r * 0.35, s * r * 0.34, r * 0.06); g.fill(); }
            circle(r * 0.55, 0, r * 0.38); fillStroke('#86603F', lw);
            ell(r * 0.86, 0, r * 0.18, r * 0.15); fillStroke('#D8B48A', lw * 0.8);
            g.fillStyle = INK; circle(r * 0.99, 0, r * 0.06); g.fill(); circle(r * 0.64, -r * 0.16, r * 0.05); g.fill(); circle(r * 0.64, r * 0.16, r * 0.05); g.fill();
            break;
          }
          default: { // owl
            const fly = c.air > 0, f = fly ? Math.sin(wig * 4) * 0.35 : Math.sin(wig) * 0.08;
            for (const s of [-1, 1]) {
              g.save(); g.rotate(s * ((fly ? 0.9 : 0.25) + f));
              ell(-r * 0.2, s * r * (fly ? 0.85 : 0.6), r * (fly ? 0.75 : 0.62), r * (fly ? 0.38 : 0.3)); fillStroke('#7A5A3E', lw);
              g.restore();
            }
            circle(0, 0, r * 0.8); fillStroke('#B08A6A', lw);
            for (const s of [-1, 1]) {
              g.beginPath(); g.moveTo(r * 0.45, s * r * 0.45); g.lineTo(r * 0.75, s * r * 0.62); g.lineTo(r * 0.55, s * r * 0.25); fillStroke('#8A6748', lw * 0.8);
              circle(r * 0.28, s * r * 0.3, r * 0.3); fillStroke('#F2E3C6', lw * 0.8);
              circle(r * 0.32, s * r * 0.3, r * 0.16); fillStroke('#F2C641', lw * 0.6);
              g.fillStyle = INK; circle(r * 0.36, s * r * 0.3, r * 0.08); g.fill();
            }
            g.beginPath(); g.moveTo(r * 0.52, -r * 0.08); g.lineTo(r * 0.72, 0); g.lineTo(r * 0.52, r * 0.08); g.closePath(); fillStroke('#EE8E33', lw * 0.7);
            g.strokeStyle = 'rgba(35,31,42,.35)'; g.lineWidth = lw * 0.7;
            for (const x of [-0.45, -0.2]) for (const y of [-0.2, 0.2]) { g.beginPath(); g.arc(x * r, y * r, r * 0.08, 0.3, Math.PI - 0.3); g.stroke(); }
          }
        }
      }
      function drawPlant(p) {
        const s = Math.min(1, (W.time - p.born) * 3);
        if (s <= 0.02) return;
        g.save(); g.translate(p.x, p.y); g.scale(s, s);
        g.lineJoin = 'round';
        if (p.k === 0) { ell(0, 0, 4, 2.8); fillStroke('#E8C45A', 1.2); }
        else if (p.k === 1) {
          g.strokeStyle = '#3E7A38'; g.lineWidth = 1.6; line(0, -2, 3, -7);
          circle(-2.6, 0, 3.6); fillStroke('#C2357A', 1.3); circle(2.6, 0.6, 3.6); fillStroke('#C2357A', 1.3);
          g.fillStyle = 'rgba(255,255,255,.6)'; circle(-3.4, -1, 1); g.fill();
        } else if (p.k === 2) {
          g.fillStyle = '#F2E3C6'; g.fillRect(-2.2, -1, 4.4, 6); g.strokeStyle = INK; g.lineWidth = 1.2; g.strokeRect(-2.2, -1, 4.4, 6);
          g.beginPath(); g.arc(0, 0, 7, Math.PI, TAU); g.closePath(); fillStroke('#D6453D', 1.4);
          g.fillStyle = '#FBF6EA'; circle(-3, -3, 1.3); g.fill(); circle(2.4, -4.2, 1.1); g.fill();
        } else { // the golden berry
          const pulse = rm() ? 1 : 1 + Math.sin(W.time * 5) * 0.12;
          g.fillStyle = 'rgba(242,198,65,.35)'; circle(0, 0, 16 * pulse); g.fill();
          g.strokeStyle = '#3E7A38'; g.lineWidth = 2; line(0, -6, 4, -11);
          circle(0, 0, 7.5); fillStroke('#F2C641', 1.8);
          g.fillStyle = '#FBF6EA'; circle(-2.5, -2.5, 2); g.fill();
        }
        g.restore();
      }
      function drawWeb(w) {
        g.save();
        if (w.fly > 0) { circle(w.x, w.y, 8); fillStroke('#FBF6EA', 1.4); g.restore(); return; }
        g.globalAlpha = Math.min(1, w.life) * 0.85;
        g.strokeStyle = '#FBF6EA'; g.lineWidth = 1.6;
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; line(w.x, w.y, w.x + Math.cos(a) * w.r, w.y + Math.sin(a) * w.r); }
        for (const k of [0.33, 0.66, 1]) {
          g.beginPath();
          for (let i = 0; i <= 8; i++) { const a = (i / 8) * TAU, x = w.x + Math.cos(a) * w.r * k, y = w.y + Math.sin(a) * w.r * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
          g.stroke();
        }
        g.restore();
      }
      function drawGround(x0, y0, x1, y1) {
        g.fillStyle = '#8CC063'; g.fillRect(0, 0, W.size, W.size);
        g.strokeStyle = '#4E7F3A'; g.lineWidth = 10; g.strokeRect(0, 0, W.size, W.size);
        g.strokeStyle = 'rgba(78,127,58,.5)'; g.lineWidth = 2; g.lineCap = 'round';
        for (const [x, y, k] of W.tufts) {
          if (x < x0 - 10 || x > x1 + 10 || y < y0 - 10 || y > y1 + 10) continue;
          line(x, y, x - 3 - k * 2, y - 7); line(x, y, x + 2, y - 8 - k * 3); line(x, y, x + 5, y - 5);
        }
        for (const p of W.ponds) {
          if (p.x + p.r < x0 || p.x - p.r > x1 || p.y + p.r < y0 || p.y - p.r > y1) continue;
          // a smooth outline through the midpoints of the wobbly polygon
          const n = p.blob.length, pt = (i) => { const k = ((i % n) + n) % n, a = (k / n) * TAU; return [p.x + Math.cos(a) * p.r * p.blob[k], p.y + Math.sin(a) * p.r * p.blob[k]]; };
          g.beginPath();
          for (let i = 0; i <= n; i++) { const [ax, ay] = pt(i), [bx, by] = pt(i + 1), mx = (ax + bx) / 2, my = (ay + by) / 2; if (i) g.quadraticCurveTo(ax, ay, mx, my); else g.moveTo(mx, my); }
          g.closePath();
          g.fillStyle = '#5BC0EB'; g.fill(); g.lineJoin = 'round'; g.strokeStyle = '#3A8FBF'; g.lineWidth = 6; g.stroke();
          g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2;
          for (let i = 0; i < 3; i++) { const ox = Math.sin(i * 2.3) * p.r * 0.45, oy = Math.cos(i * 1.7) * p.r * 0.4, w = rm() ? 0 : Math.sin(W.time * 1.5 + i) * 4; g.beginPath(); g.arc(p.x + ox, p.y + oy, 12 + i * 4 + w, Math.PI * 1.1, Math.PI * 1.7); g.stroke(); }
          for (const [a, d, rot] of p.lily) { // lily pads
            const lx = p.x + Math.cos(a) * p.r * d, ly = p.y + Math.sin(a) * p.r * d;
            g.beginPath(); g.moveTo(lx, ly); g.arc(lx, ly, 16, rot + 0.4, rot + TAU - 0.1); g.closePath(); fillStroke('#4E9F5E', 1.6);
          }
        }
        for (const p of W.grass) {
          if (p.x + p.r < x0 || p.x - p.r > x1 || p.y + p.r < y0 || p.y - p.r > y1) continue;
          circle(p.x, p.y, p.r); g.fillStyle = 'rgba(62,122,56,.35)'; g.fill();
        }
        for (const w of W.webs) drawWeb(w);
        for (const p of W.plants) if (p.alive && p.x > x0 - 20 && p.x < x1 + 20 && p.y > y0 - 20 && p.y < y1 + 20) drawPlant(p);
      }
      function drawGrassTop(x0, y0, x1, y1) {
        g.strokeStyle = '#3E7A38'; g.lineWidth = 2.4; g.lineCap = 'round';
        const sway = rm() ? 0 : Math.sin(W.time * 1.8) * 2;
        g.globalAlpha = 0.85;
        for (const p of W.grass) {
          if (p.x + p.r < x0 || p.x - p.r > x1 || p.y + p.r < y0 || p.y - p.r > y1) continue;
          for (const [x, y, lean, len] of p.blades) { g.beginPath(); g.moveTo(x, y + 3); g.quadraticCurveTo(x + lean * 0.5, y - len * 0.5, x + lean + sway, y - len); g.stroke(); }
        }
        g.globalAlpha = 1;
      }
      function star(x, y, r) {
        g.beginPath();
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * TAU, rr = i % 2 ? r * 0.45 : r; if (i) g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
        g.closePath(); g.fill(); g.stroke();
      }
      function drawCreature(c) {
        const cr = W.R(c), lift = c.air > 0 ? Math.sin((1 - c.air / POW[c.t].dur) * Math.PI) : 0;
        g.save();
        let alpha = 1;
        if (c.camo > 0) alpha = c.me ? 0.5 : 0.22;
        else if (!c.me && c.burrow > 0) alpha = 0;
        else if (!c.me && W.hidden(c) && !SEERS.includes(me.t)) alpha = 0.5;
        if (c.me && W.grace > 0 && !rm() && Math.floor(W.time * 8) % 2) alpha = 0.55;
        g.globalAlpha = alpha;
        g.fillStyle = 'rgba(35,31,42,.18)'; ell(c.x + 2 + lift * 18, c.y + 3 + lift * 22, cr * (0.95 - lift * 0.3), cr * (0.8 - lift * 0.25)); g.fill();
        g.translate(c.x, c.y - lift * 26);
        const sc = 1 + lift * 0.25;
        g.scale(sc, sc);
        g.rotate(c.a);
        if (c.tongue) { // the frog's tongue
          g.strokeStyle = INK; g.lineWidth = 6; line(cr * 0.7, 0, cr * 0.7 + c.tongue.len, 0);
          g.strokeStyle = '#E0679A'; g.lineWidth = 3.6; line(cr * 0.7, 0, cr * 0.7 + c.tongue.len, 0);
          circle(cr * 0.7 + c.tongue.len, 0, 4.5); fillStroke('#E0679A', 1.4);
        }
        if ((c.sting > 0 || c.strike > 0 || c.charge > 0 || (c.air > 0 && c.t === RABBIT)) && !rm()) { // speed lines
          g.strokeStyle = 'rgba(251,246,234,.65)'; g.lineWidth = 2.5;
          for (const y of [-0.5, 0, 0.5]) line(-cr * 1.3, y * cr, -cr * (2 + Math.abs(y)), y * cr);
        }
        animal(c, cr, rm() ? 0 : c.walk);
        g.restore();
        if (c.pounce) { // the fox's jump
          g.save(); g.globalAlpha = Math.max(0, c.pounce.t / 0.3) * 0.7; g.setLineDash([6, 6]); g.strokeStyle = '#FBF6EA'; g.lineWidth = 3;
          line(c.pounce.fx, c.pounce.fy, c.x, c.y); g.restore();
        }
        if (c.yuck > 0) { // warning stripes: whoever bites gets a nasty taste
          g.save(); g.lineWidth = 3; g.setLineDash([5, 5]); g.lineDashOffset = rm() ? 0 : -W.time * 20;
          g.strokeStyle = '#F2C641'; circle(c.x, c.y, cr + 7); g.stroke();
          g.lineDashOffset += 5; g.strokeStyle = INK; circle(c.x, c.y, cr + 7); g.stroke(); g.restore();
        }
        if (c.stun > 0) { // dazed: little stars circling
          g.fillStyle = '#F2C641'; g.strokeStyle = INK; g.lineWidth = 1;
          for (let i = 0; i < 3; i++) { const a = W.time * 5 + (i / 3) * TAU; star(c.x + Math.cos(a) * cr * 0.8, c.y - cr * 0.9 + Math.sin(a) * cr * 0.3, 4); }
        }
        if (c.me) {
          g.strokeStyle = '#F2C641'; g.lineWidth = 2.5; circle(c.x, c.y - lift * 26, cr * (1 + lift * 0.25) + 6); g.stroke();
          if (c.scent > 0) { g.save(); g.setLineDash([4, 8]); g.strokeStyle = 'rgba(251,246,234,.7)'; g.lineWidth = 2; g.lineDashOffset = rm() ? 0 : W.time * 30; circle(c.x, c.y, 130); g.stroke(); g.restore(); }
        }
      }
      function drawRing(c) {
        if (c.me || !me.alive || c.t === me.t || c.camo > 0 || c.burrow > 0) return;
        const r = W.R(c) + 5, y = c.y - (c.air > 0 ? 20 : 0);
        if (c.t > me.t) {
          g.strokeStyle = '#D6453D'; g.lineWidth = 3; circle(c.x, y, r); g.stroke();
          const bx = c.x + r * 0.72, by = y - r * 0.72;
          circle(bx, by, 8); g.fillStyle = '#D6453D'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.6; g.stroke();
          g.fillStyle = '#FBF6EA'; g.font = '800 11px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', bx, by + 0.5);
        } else if (c.shell <= 0 && c.spikes <= 0) {
          g.save(); g.strokeStyle = 'rgba(251,246,234,.9)'; g.lineWidth = 2; g.setLineDash([5, 5]); circle(c.x, y, r); g.stroke(); g.restore();
        }
      }
      function text(s, x, y, size, fill) {
        g.font = `800 ${size}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
        g.lineWidth = Math.max(3, size / 4.5); g.strokeStyle = INK; g.strokeText(s, x, y);
        g.fillStyle = fill; g.fillText(s, x, y);
      }
      const rrect = (x, y, w, hh, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, hh, r); else g.rect(x, y, w, hh); };
      function meter(x, y, w, label, frac, col) {
        rrect(x, y, w, 15, 7.5); g.fillStyle = 'rgba(35,31,42,.55)'; g.fill();
        if (frac > 0) { rrect(x + 2, y + 2, Math.max(11, (w - 4) * clamp(frac, 0, 1)), 11, 5.5); g.fillStyle = col; g.fill(); }
        rrect(x, y, w, 15, 7.5); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke();
        g.font = '700 11px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#FBF6EA';
        g.lineWidth = 3; g.strokeStyle = INK; g.strokeText(label, x + 7, y + 8); g.fillText(label, x + 7, y + 8);
      }
      function drawHud() {
        const w = Math.min(230, VW * 0.48);
        const next = me.t < TOP ? SP[me.t + 1] : null;
        const fr = next ? (me.xp - SP[me.t].xp) / (next.xp - SP[me.t].xp) : 1;
        meter(10, 10, w, next ? `${SP[me.t].name} → ${next.name}` : SP[me.t].name, fr, '#F2C641');
        const hungry = W.energy < 25;
        meter(10, 31, w, T('Energy', 'Energie') + (hungry ? ' !' : ''), W.energy / 100, hungry ? '#D6453D' : '#6CCB7A');
        // the ranking
        if (VW >= 330) {
          const rk = W.ranking(), lw = Math.min(170, VW * 0.36), x = VW - lw - 10;
          const rows = rk.top.slice(0, VW < 520 ? 3 : 5), showMe = rk.place > rows.length;
          const hh = 22 + (rows.length + (showMe ? 1 : 0)) * 16;
          rrect(x, 10, lw, hh, 10); g.fillStyle = 'rgba(20,34,20,.62)'; g.fill();
          g.font = '700 10px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(251,246,234,.8)';
          g.fillText(T('BIGGEST IN THE GARDEN', 'GROOTSTE VAN DE TUIN'), x + 9, 21);
          const row = (c, i, y) => {
            g.font = `${c.me ? '800' : '600'} 11.5px system-ui, sans-serif`;
            g.fillStyle = c.me ? '#F2C641' : '#FBF6EA'; g.textAlign = 'left';
            g.fillText(`${i}. ${c.name}`, x + 9, y);
            g.textAlign = 'right'; g.fillText(SP[c.t].name, x + lw - 9, y);
          };
          rows.forEach((c, i) => row(c, i + 1, 38 + i * 16));
          if (showMe) row(me, rk.place, 38 + rows.length * 16);
        }
        // the map
        const m = Math.min(90, VW * 0.22), mx = 10, my = VH - m - 10, k = m / W.size;
        rrect(mx, my, m, m, 8); g.fillStyle = 'rgba(62,110,50,.78)'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke();
        g.fillStyle = 'rgba(91,192,235,.9)'; for (const p of W.ponds) { circle(mx + p.x * k, my + p.y * k, Math.max(2, p.r * k)); g.fill(); }
        g.fillStyle = 'rgba(40,90,36,.8)'; for (const p of W.grass) { circle(mx + p.x * k, my + p.y * k, Math.max(1.5, p.r * k)); g.fill(); }
        if (W.golden) { const p = W.golden, b = rm() ? 1 : 0.6 + Math.abs(Math.sin(W.time * 4)) * 0.4; circle(mx + p.x * k, my + p.y * k, 4 * b + 1); g.fillStyle = '#F2C641'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1; g.stroke(); }
        g.strokeStyle = 'rgba(251,246,234,.7)'; g.lineWidth = 1;
        g.strokeRect(mx + (camX - VW / 2 / camS) * k, my + (camY - VH / 2 / camS) * k, (VW / camS) * k, (VH / camS) * k);
        circle(mx + me.x * k, my + me.y * k, 3.5); g.fillStyle = '#F2C641'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.4; g.stroke();
        // who is hunting you, from beyond the edge of the screen
        for (const c of W.all) {
          if (!c.alive || c.me || c.goal !== me || c.mode !== 'chase') continue;
          const sx = (c.x - camX) * camS, sy = (c.y - camY) * camS;
          if (Math.abs(sx) < VW / 2 - 10 && Math.abs(sy) < VH / 2 - 10) continue;
          const ex = VW / 2 + clamp(sx, -VW / 2 + 22, VW / 2 - 22), ey = VH / 2 + clamp(sy, -VH / 2 + 22, VH / 2 - 22);
          g.save(); g.translate(ex, ey); g.rotate(Math.atan2(sy, sx));
          g.beginPath(); g.moveTo(12, 0); g.lineTo(-8, -9); g.lineTo(-4, 0); g.lineTo(-8, 9); g.closePath();
          g.fillStyle = '#D6453D'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.6; g.stroke();
          g.restore();
        }
        if (ban.t > 0) {
          g.globalAlpha = Math.min(1, ban.t * 2);
          text(ban.text, VW / 2, VH * 0.26, Math.min(26, VW / 16), '#F2C641');
          if (ban.sub) text(ban.sub, VW / 2, VH * 0.26 + 24, 14, '#FBF6EA');
          g.globalAlpha = 1;
        }
        if (me.alive && W.energy <= 0 && state === 'play' && Math.floor(W.time * 2) % 2 === 0) text(T('Hungry! Eat something', 'Honger! Eet iets'), VW / 2, VH - 26, 15, '#FBF6EA');
      }
      function draw(dt) {
        const want = clamp(Math.min(VW, VH) / (300 + W.R(me) * 10), 0.35, 2.2), d = dt || 0.016;
        camS += (want - camS) * Math.min(1, d * 3);
        if (me.alive) { const k = Math.min(1, d * 8); camX += (me.x - camX) * k; camY += (me.y - camY) * k; }
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.fillStyle = '#5E8C45'; g.fillRect(0, 0, VW, VH);
        const s = camS, x0 = camX - VW / 2 / s, y0 = camY - VH / 2 / s, x1 = camX + VW / 2 / s, y1 = camY + VH / 2 / s;
        g.save();
        const sh = shake && !rm() ? shake : 0;
        g.translate(VW / 2 + (sh ? (fxr.next() - 0.5) * sh : 0), VH / 2 + (sh ? (fxr.next() - 0.5) * sh : 0)); g.scale(s, s); g.translate(-camX, -camY);
        drawGround(x0, y0, x1, y1);
        const vis = W.all.filter((c) => c.alive && c.x + 80 > x0 && c.x - 80 < x1 && c.y + 80 > y0 && c.y - 80 < y1)
          .sort((a, b) => (a.air > 0) - (b.air > 0) || a.t - b.t || (a.me ? 1 : 0) - (b.me ? 1 : 0));
        for (const c of vis) if (c.air <= 0) drawCreature(c);
        drawGrassTop(x0, y0, x1, y1);
        for (const c of vis) if (c.air > 0) drawCreature(c); // owls in the air fly over the grass
        for (const c of vis) drawRing(c);
        for (const r of rings) { g.globalAlpha = Math.min(1, Math.max(0, r.life) * 1.4); g.strokeStyle = r.col || '#FBF6EA'; g.lineWidth = r.w || 3; circle(r.x, r.y, r.r); g.stroke(); }
        g.globalAlpha = 1;
        for (const p of parts) { g.globalAlpha = Math.max(0, p.life / p.max); g.fillStyle = p.col; circle(p.x, p.y, p.s); g.fill(); }
        g.globalAlpha = 1;
        for (const p of pops) { g.globalAlpha = Math.min(1, p.life * 2); text(p.text, p.x, p.y - 12, (p.big ? 16 : 12) / s, p.big ? '#F2C641' : '#FBF6EA'); }
        g.globalAlpha = 1;
        g.restore();
        drawHud();
      }
      draw(0);
    },
  });

  App.foodChain = { World, SP, POW, LV, PREY_XP, PLANT };
})(window.App);
