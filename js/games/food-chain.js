/* Food Chain: start as a tiny ant in a big garden and eat your way up the food chain. Seeds, berries and mushrooms make
   you grow; every creature at least one step below you on the chain is food too. Grow enough and you evolve: ladybird,
   beetle, spider, frog, lizard, hedgehog and at last the owl, the top of the chain. Everything bigger than you is out to
   eat you. Small creatures can hide in tall grass, ponds slow down everyone but the frog, and the bigger you get the
   hungrier you are, so the top of the chain has to keep hunting.

   The world (ponds, grass, plants, where the creatures start) comes from ctx.rng, so a daily challenge or a duel starts
   in the same garden for everyone. The creatures' choices use their own seeded random numbers too. */
(function (App) {
  'use strict';
  const T = App.T;
  const TAU = Math.PI * 2, INK = '#231F2A';
  const STEP = 1 / 60; // simulation sub-step

  /* The food chain, smallest first. r: radius, v: speed, xp: what you need to become it. */
  const SP = [
    { id: 'ant', name: T('Ant', 'Mier'), r: 9, v: 170, xp: 0 },
    { id: 'ladybird', name: T('Ladybird', 'Lieveheersbeestje'), r: 12, v: 168, xp: 30 },
    { id: 'beetle', name: T('Beetle', 'Kever'), r: 15, v: 166, xp: 90 },
    { id: 'spider', name: T('Spider', 'Spin'), r: 19, v: 164, xp: 190 },
    { id: 'frog', name: T('Frog', 'Kikker'), r: 24, v: 162, xp: 350 },
    { id: 'lizard', name: T('Lizard', 'Hagedis'), r: 29, v: 160, xp: 580 },
    { id: 'hedgehog', name: T('Hedgehog', 'Egel'), r: 35, v: 158, xp: 900 },
    { id: 'owl', name: T('Owl', 'Uil'), r: 42, v: 156, xp: 1350 },
  ];
  const TOP = SP.length - 1;
  const HIDE_MAX = 2; // ant, ladybird and beetle can hide in tall grass
  const PREY_XP = SP.map((_, k) => Math.round(12 * (k + 1) ** 1.7)); // what a creature of tier k is worth
  const PLANT = [ // seed, berry, mushroom
    { xp: 3, food: 5, w: 0.6 },
    { xp: 6, food: 8, w: 0.32 },
    { xp: 14, food: 15, w: 0.08 },
  ];
  const WEIGHTS = [10, 9, 8, 7, 6, 4, 3, 2]; // how many computer creatures of each tier
  const DIFF = {
    easy: { react: 0.6, sight: 0.7, spd: 0.84, hunt: 0.55, dash: 0, tire: 2 },
    normal: { react: 0.34, sight: 1, spd: 0.91, hunt: 0.85, dash: 0.25, tire: 3 },
    hard: { react: 0.2, sight: 1.15, spd: 0.96, hunt: 1, dash: 0.6, tire: 4.5 },
  };
  const GRID = 140;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const fmt = (n) => Math.round(n).toLocaleString(App.locale);
  /** 'a frog', 'an owl' (English only: the Dutch texts use 'een'). */
  const aName = (t) => (/^[aeiou]/i.test(SP[t].name) ? 'an ' : 'a ') + SP[t].name.toLowerCase();

  const pct = (d) => (v) => `${Math.round((v / d) * 100)}%`;
  const TUNE = [
    { key: 'time', name: T('Round length', 'Duur van een ronde'), min: 1, max: 10, step: 1, def: 5, restart: true, fmt: (v) => T(`${v} min`, `${v} min`) },
    { key: 'crowd', name: T('Creatures', 'Beestjes'), desc: T('How many computer creatures live in the garden.', 'Hoeveel computerbeestjes er in de tuin wonen.'), min: 10, max: 80, step: 1, def: 40, restart: true },
    { key: 'world', name: T('Garden size', 'Grootte van de tuin'), min: 1600, max: 4000, step: 100, def: 2600, restart: true, fmt: pct(2600) },
    { key: 'plants', name: T('Plants', 'Planten'), desc: T('How many seeds, berries and mushrooms grow.', 'Hoeveel zaadjes, bessen en paddenstoelen er groeien.'), min: 0.3, max: 2, step: 0.05, def: 1, restart: true, fmt: pct(1) },
    { key: 'hunger', name: T('Hunger', 'Honger'), desc: T('How fast your energy runs out.', 'Hoe snel je energie opraakt.'), min: 0, max: 2, step: 0.05, def: 1, fmt: pct(1) },
    { key: 'speed', name: T('Your speed', 'Jouw snelheid'), min: 0.6, max: 1.6, step: 0.05, def: 1, fmt: pct(1) },
    { key: 'dash', name: T('Dash cooldown', 'Wachttijd sprint'), min: 0.8, max: 6, step: 0.1, def: 2.5, fmt: (v) => T(`${v} s`, `${String(v).replace('.', ',')} s`) },
  ];

  const css = `
  .fch { display: flex; flex-direction: column; gap: 10px; width: 100%; align-items: center; }
  .fch-wrap { position: relative; width: 100%; max-width: 980px; height: min(64vh, 620px); min-height: 340px; border: 2px solid var(--ill-ink); border-radius: 14px; overflow: hidden; background: #5E8C45; box-shadow: 0 4px 0 var(--fch-sh); --fch-sh: var(--ill-shadow); touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  [data-theme="dark"] .fch-wrap { --fch-sh: rgba(0, 0, 0, .6); }
  .fch-wrap canvas { display: block; width: 100%; height: 100%; touch-action: none; cursor: crosshair; }
  .fch-wrap .overlay { background: rgba(20, 40, 20, .3); backdrop-filter: none; }
  .fch-wrap .overlay > div { background: var(--p-paper); color: var(--ill-ink); border: 2px solid var(--ill-ink); border-radius: 14px; padding: 14px 22px; box-shadow: 0 4px 0 rgba(0, 0, 0, .4); animation: pop .3s; max-width: 84%; }
  .fch-wrap .overlay p { color: #5b5560; }
  .fch-dash { position: absolute; right: 12px; bottom: 12px; width: 70px; height: 70px; padding: 0; border-radius: 50%; border: 2px solid var(--ill-ink); background: var(--p-yellow); color: var(--ill-ink); font: 700 12px/1.1 var(--font); box-shadow: 0 4px 0 rgba(0, 0, 0, .45); touch-action: none; cursor: pointer; }
  .fch-dash:active { transform: translateY(3px); box-shadow: 0 1px 0 rgba(0, 0, 0, .45); }
  .fch-dash[aria-disabled="true"] { opacity: .5; }
  .fch-hint { font-size: 13px; color: var(--muted); text-align: center; max-width: 560px; margin: 0; }
  `;

  /* The tile: a frog eyeing a ladybird, with a little ant behind it. */
  const ART = (() => {
    const O = `stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
    const S = `stroke="${INK}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"`;
    return `<rect x="1" y="1" width="46" height="46" rx="11" fill="#8CC063" ${O}/>` +
      `<circle cx="36" cy="36" r="8" fill="#5BC0EB" ${S}/>` +
      `<path d="M8 40l2-6M12 41l1-5M15 40l-1-5" fill="none" stroke="#4E7F3A" stroke-width="1.6" stroke-linecap="round"/>` +
      `<ellipse cx="21" cy="25" rx="12" ry="10" fill="#4E9F5E" ${O}/>` +
      `<path d="M12 31c-3 3-5 6-3 8M30 31c3 3 5 6 3 8" fill="none" ${O}/>` +
      `<circle cx="15" cy="17" r="4.4" fill="#4E9F5E" ${O}/><circle cx="27" cy="17" r="4.4" fill="#4E9F5E" ${O}/>` +
      `<circle cx="15" cy="16.6" r="2.4" fill="#FBF6EA" ${S}/><circle cx="27" cy="16.6" r="2.4" fill="#FBF6EA" ${S}/>` +
      `<circle cx="15.6" cy="16" r="1.1" fill="${INK}"/><circle cx="27.6" cy="16" r="1.1" fill="${INK}"/>` +
      `<path d="M16 26q5 3 10 0" fill="none" ${S}/>` +
      `<circle cx="38" cy="11" r="5" fill="#D6453D" ${O}/><path d="M38 6v10" ${S}/>` +
      `<circle cx="36" cy="10" r="1" fill="${INK}"/><circle cx="40" cy="12.6" r="1" fill="${INK}"/>` +
      `<circle cx="7" cy="10" r="1.6" fill="#4A2E22" ${S}/><circle cx="10" cy="10" r="1.2" fill="#4A2E22" ${S}/><circle cx="12.6" cy="10" r="1" fill="#4A2E22" ${S}/>`;
  })();

  App.register({
    id: 'food-chain',
    name: T('Food Chain', 'Voedselketen'),
    cat: 'arcade',
    by: 'IAMichan',
    added: '2026-12-11',
    badge: T('New', 'Nieuw'),
    desc: T('Start as a tiny ant and eat your way up the food chain to the owl, before something bigger eats you.', 'Begin als piepkleine mier en eet je een weg omhoog in de voedselketen tot de uil, voordat iets groters jou opeet.'),
    tags: 'animals dieren evolve evolueren eat eten grow groeien io arena insects insecten ant mier owl uil frog kikker survival overleven',
    icon: '<circle cx="5" cy="18" r="2"/><circle cx="11" cy="13.5" r="3"/><circle cx="18" cy="7.5" r="4"/><path d="M7 16.4l1.6-1.2M13.6 11.6l1.4-1.2"/>',
    art: ART,
    score: { unit: 'points', better: 'max' },
    daily: true,
    css,
    tune: TUNE,
    bestLabel: (rec) => { const v = rec.get('best:score', null); return v ? T(`Best ${v}`, `Record ${v}`) : null; },
    controls: [
      { keys: ['Arrows', 'WASD'], pad: 'stick', do: T('Move', 'Bewegen') },
      { keys: 'Space', pad: 'A', do: T('Dash', 'Sprinten') },
      { keys: 'P', pad: 'X', do: T('Pause', 'Pauze') },
    ],
    help: T(`<p>You start as a tiny <b>ant</b> in a big garden. Eat and grow, and climb the food chain: ant, ladybird, beetle, spider, frog, lizard, hedgehog and at the top the <b>owl</b>.</p>
      <ul><li><b>Steer</b> with the mouse, by dragging a finger anywhere, or with the arrow keys.</li>
      <li>Seeds, berries and mushrooms make you grow. Every creature at least one step <b>below</b> you on the chain is food too, and worth a lot more.</li>
      <li>Everything <b>above</b> you eats you. Those creatures have a red ring with an <b>!</b>; creatures you can eat have a dashed ring.</li>
      <li><b>Dash</b> (Space or the button) for a quick burst of speed, to escape or to catch something.</li>
      <li>Your <b>energy</b> runs down, faster the bigger you are. Keep eating, or you slow down and shrink back.</li>
      <li>Small creatures (up to the beetle) <b>hide</b> in tall grass. Ponds slow everyone down, except the frog: it swims.</li>
      <li>The round ends when you are eaten or when the time is up. Your score is what you have grown.</li></ul>`,
    `<p>Je begint als piepkleine <b>mier</b> in een grote tuin. Eet en groei, en klim omhoog in de voedselketen: mier, lieveheersbeestje, kever, spin, kikker, hagedis, egel en bovenaan de <b>uil</b>.</p>
      <ul><li><b>Sturen</b> doe je met de muis, door ergens met een vinger te slepen, of met de pijltjes.</li>
      <li>Zaadjes, bessen en paddenstoelen laten je groeien. Elk beestje dat minstens één stap <b>onder</b> je staat in de keten is ook eten, en veel meer waard.</li>
      <li>Alles <b>boven</b> je eet jou op. Die beestjes hebben een rode ring met een <b>!</b>; beestjes die jij kunt eten hebben een gestippelde ring.</li>
      <li><b>Sprint</b> (spatie of de knop) voor een korte uitbarsting van snelheid, om te ontsnappen of iets te vangen.</li>
      <li>Je <b>energie</b> raakt op, sneller naarmate je groter bent. Blijf eten, anders word je trager en krimp je terug.</li>
      <li>Kleine beestjes (tot en met de kever) <b>verstoppen</b> zich in hoog gras. Vijvers maken iedereen trager, behalve de kikker: die zwemt.</li>
      <li>De ronde is voorbij als je wordt opgegeten of als de tijd om is. Je score is hoeveel je bent gegroeid.</li></ul>`),
    achievements: [
      { id: 'frog', name: T('Leap Year', 'Sprongjaar'), desc: T('Grow into a frog.', 'Groei uit tot kikker.'), icon: 'star', test: (e) => e.data && e.data.tier >= 4 },
      { id: 'owl', name: T('Top of the Chain', 'Top van de keten'), desc: T('Grow into an owl.', 'Groei uit tot uil.'), icon: 'crown', test: (e) => e.data && e.data.tier >= TOP },
      { id: 'hunter', name: T('Hungry Hunter', 'Hongerige jager'), desc: T('Eat 25 creatures in one round.', 'Eet 25 beestjes in één ronde.'), icon: 'flame', test: (e) => e.data && e.data.kills >= 25 },
      { id: 'survivor', name: T('Survivor', 'Overlever'), desc: T('Make it to the end of a round without being eaten.', 'Haal het eind van een ronde zonder opgegeten te worden.'), icon: 'medal', test: (e) => e.data && e.data.survived },
      { id: 'p2000', name: T('Big Appetite', 'Flinke trek'), desc: T('Score 2,000 points in one round.', 'Haal 2.000 punten in één ronde.'), icon: 'trophy', test: (e) => e.score >= 2000 },
    ],

    mount(root, ctx) {
      const { h } = ctx;
      const lv = ctx.option('level', 'normal');
      const D = DIFF[lv] || DIFF.normal;
      const best = ctx.best('score') || 0;
      const LEN = ctx.tune('time') * 60;
      const WS = ctx.tune('world');
      const rm = () => App.reducedMotion();

      const box = h('div', { class: 'fch' });
      root.appendChild(box);
      const bar = ctx.bar([
        { key: 's', label: 'Score', value: 0, hl: true },
        { key: 'a', label: T('Animal', 'Dier'), value: SP[0].name },
        { key: 't', label: T('Time', 'Tijd'), value: mmss(LEN) },
        { key: 'b', label: T('Best', 'Record'), value: best || '–' },
      ]);
      box.appendChild(bar);
      const levelSeg = !ctx.locked || 'level' in (ctx.session && ctx.session.options || {})
        ? ctx.optionSeg('level', [['easy', T('Easy', 'Makkelijk')], ['normal', T('Normal', 'Normaal')], ['hard', T('Hard', 'Moeilijk')]], 'normal') : null;
      if (levelSeg) box.appendChild(h('div', { class: 'g-row' }, levelSeg));

      const cv = h('canvas', { role: 'img', 'aria-label': T('The garden, seen from above', 'De tuin, van bovenaf gezien') });
      const dashBtn = h('button', { type: 'button', class: 'fch-dash', 'aria-label': T('Dash', 'Sprinten') }, T('Dash', 'Sprint'));
      const wrap = h('div', { class: 'fch-wrap' }, cv, dashBtn);
      box.appendChild(wrap);
      const touch = matchMedia('(pointer: coarse)').matches;
      box.appendChild(h('p', { class: 'fch-hint' }, touch
        ? T('Drag anywhere to steer · tap Dash to sprint', 'Sleep ergens om te sturen · tik op Sprint om te sprinten')
        : T('Mouse or arrow keys to steer · Space to dash · P pauses', 'Muis of pijltjes om te sturen · spatie om te sprinten · P pauzeert')));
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

      /* ---------- the garden: all from ctx.rng ---------- */
      const wr = App.makeRng(ctx.rng.int(2 ** 30)); // the world
      const ar = App.makeRng(ctx.rng.int(2 ** 30)); // the creatures' choices and respawns
      const fxr = App.makeRng(ctx.rng.int(2 ** 30)); // only looks
      const area = (WS / 2600) ** 2;
      const ponds = [], grass = [], tufts = [];
      const inPond = (x, y) => ponds.some((p) => (x - p.x) ** 2 + (y - p.y) ** 2 < p.r * p.r);
      const inGrass = (x, y) => grass.some((p) => (x - p.x) ** 2 + (y - p.y) ** 2 < p.r * p.r);
      const nPonds = Math.max(1, Math.round(3 * area));
      for (let i = 0; i < nPonds * 6 && ponds.length < nPonds; i++) {
        const r = 130 + wr.next() * 150, x = r + 60 + wr.next() * (WS - 2 * r - 120), y = r + 60 + wr.next() * (WS - 2 * r - 120);
        if (ponds.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r + 120)) continue;
        const blob = Array.from({ length: 12 }, () => 0.9 + wr.next() * 0.16);
        ponds.push({ x, y, r, blob });
      }
      const nGrass = Math.max(2, Math.round(9 * area));
      for (let i = 0; i < nGrass * 6 && grass.length < nGrass; i++) {
        const r = 90 + wr.next() * 90, x = r + wr.next() * (WS - 2 * r), y = r + wr.next() * (WS - 2 * r);
        if (ponds.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r)) continue;
        if (grass.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r + 40)) continue;
        const blades = [];
        for (let k = 0, n = Math.round(r * r / 260); k < n; k++) {
          const a = wr.next() * TAU, d = Math.sqrt(wr.next()) * r * 0.95;
          blades.push([x + Math.cos(a) * d, y + Math.sin(a) * d, (wr.next() - 0.5) * 8, 8 + wr.next() * 8]);
        }
        grass.push({ x, y, r, blades });
      }
      for (let i = 0, n = Math.round(500 * area); i < n; i++) tufts.push([wr.next() * WS, wr.next() * WS, wr.next()]);

      /* ---------- plants, in a grid so eating them is cheap ---------- */
      const cols = Math.ceil(WS / GRID);
      const cells = Array.from({ length: cols * cols }, () => []);
      const cellOf = (x, y) => clamp((x / GRID) | 0, 0, cols - 1) + clamp((y / GRID) | 0, 0, cols - 1) * cols;
      const plants = [];
      function placePlant(p) {
        for (let k = 0; k < 8; k++) {
          p.x = 20 + wr.next() * (WS - 40); p.y = 20 + wr.next() * (WS - 40);
          if (!inPond(p.x, p.y)) break;
        }
        const u = wr.next();
        p.k = u < PLANT[0].w ? 0 : u < PLANT[0].w + PLANT[1].w ? 1 : 2;
        p.alive = true; p.re = 0; p.born = time;
        p.c = cellOf(p.x, p.y);
        cells[p.c].push(p);
      }
      let time = 0;
      for (let i = 0, n = Math.round(420 * area * ctx.tune('plants')); i < n; i++) { const p = {}; placePlant(p); p.born = -9; plants.push(p); }
      function eatPlant(p) {
        p.alive = false; p.re = 6 + wr.next() * 8;
        const c = cells[p.c], k = c.indexOf(p);
        if (k >= 0) c.splice(k, 1);
      }

      /* ---------- creatures ---------- */
      const wsum = WEIGHTS.reduce((a, b) => a + b, 0);
      const pickTier = () => { let u = ar.next() * wsum; for (let k = 0; k < WEIGHTS.length; k++) { u -= WEIGHTS[k]; if (u < 0) return k; } return 0; };
      const all = [];
      const me = { me: true, t: 0, x: WS / 2, y: WS / 2, vx: 0, vy: 0, a: 0, alive: true, dash: 0, cd: 0, walk: 0 };
      // the player starts somewhere away from the ponds
      for (let k = 0; k < 20; k++) {
        me.x = 300 + wr.next() * (WS - 600); me.y = 300 + wr.next() * (WS - 600);
        if (!inPond(me.x, me.y)) break;
      }
      all.push(me);
      function spawn(c, far) {
        c.t = pickTier();
        for (let k = 0; k < 14; k++) {
          c.x = 40 + ar.next() * (WS - 80); c.y = 40 + ar.next() * (WS - 80);
          if (Math.hypot(c.x - me.x, c.y - me.y) > far) break;
        }
        Object.assign(c, { vx: 0, vy: 0, a: ar.next() * TAU, alive: true, dash: 0, cd: 0, walk: ar.next() * 10, think: ar.next() * 0.4, goal: null, mode: 'wander', wa: ar.next() * TAU, chase: 0, bored: 0, run: 0, tired: 0, born: time });
      }
      for (let i = 0, n = ctx.tune('crowd'); i < n; i++) { const c = { me: false }; spawn(c, 500); c.born = -9; all.push(c); }

      /* ---------- state ---------- */
      let state = 'ready', over = false, xp = 0, energy = 100, kills = 0, peak = 0, grace = 2.5, survived = false;
      let cam = { x: me.x, y: me.y, s: 1 }, banner = { text: '', sub: '', t: 0 };
      const parts = [], pops = [];
      const R = (c) => SP[c.t].r;
      const hidden = (c) => c.t <= HIDE_MAX && inGrass(c.x, c.y);

      function burst(x, y, n, cols2, sp) {
        if (rm() || parts.length > 300) return;
        for (let i = 0; i < n; i++) {
          const a = fxr.next() * TAU, s = sp * (0.4 + fxr.next());
          parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5, max: 0.5, col: cols2[i % cols2.length], s: 2 + fxr.next() * 3 });
        }
      }
      function pop(x, y, text, big) { pops.push({ x, y, text, life: 0.9, big }); }
      function showBanner(text, sub) { banner = { text, sub: sub || '', t: 2.2 }; }

      function gain(n, fd, x, y) {
        xp += n; energy = Math.min(100, energy + fd);
        bar.set('s', fmt(xp));
        if (best && xp > best) bar.set('b', fmt(xp));
        pop(x, y, '+' + n, n >= 30);
        while (me.t < TOP && xp >= SP[me.t + 1].xp) evolve();
      }
      function evolve() {
        me.t++;
        peak = Math.max(peak, me.t);
        energy = 100; grace = Math.max(grace, 1);
        bar.set('a', SP[me.t].name);
        burst(me.x, me.y, 22, ['#F2C641', '#FBF6EA', '#6CCB7A'], 220);
        showBanner(T(`You are ${aName(me.t)}!`, `Je bent een ${SP[me.t].name.toLowerCase()}!`),
          me.t === TOP ? T('The top of the food chain', 'De top van de voedselketen') : T(`Next: ${SP[me.t + 1].name}`, `Hierna: ${SP[me.t + 1].name.toLowerCase()}`));
        [523, 659, 784].forEach((fq, i) => ctx.timeout(() => ctx.tone(fq, 0.12, 'triangle', 0.05), i * 80));
        ctx.vibrate(25);
      }

      /* ---------- the creatures' minds ---------- */
      function think(c) {
        const r = R(c), sight = (240 + r * 6) * D.sight;
        let threat = null, td = Infinity, prey = null, pd = Infinity;
        for (const o of all) {
          if (o === c || !o.alive) continue;
          const d = Math.hypot(o.x - c.x, o.y - c.y);
          if (d > sight) continue;
          if (o.t > c.t) { if (d < td) { td = d; threat = o; } }
          else if (o.t < c.t) {
            if (hidden(o) && d > r + 26) continue;
            if (o.me && grace > 0) continue;
            const w = d / (1 + o.t * 0.25);
            if (w < pd) { pd = w; prey = o; }
          }
        }
        c.goal = null;
        if (threat && td < (150 + R(threat) * 4) * D.sight) {
          c.mode = 'flee'; c.goal = threat;
          if (td < R(threat) + r + 50 && c.cd <= 0 && ar.next() < D.dash) { c.dash = 0.35; c.cd = 3; }
          return;
        }
        if (prey && c.bored <= 0 && ar.next() < D.hunt) {
          c.mode = 'chase'; c.goal = prey;
          if (pd < r + 70 && c.cd <= 0 && ar.next() < D.dash * 0.6) { c.dash = 0.3; c.cd = 3.5; }
          return;
        }
        // the nearest plant around
        let bestP = null, bd = 260 * 260;
        const cx = clamp((c.x / GRID) | 0, 0, cols - 1), cy = clamp((c.y / GRID) | 0, 0, cols - 1);
        for (let j = cy - 2; j <= cy + 2; j++) for (let i = cx - 2; i <= cx + 2; i++) {
          if (i < 0 || j < 0 || i >= cols || j >= cols) continue;
          for (const p of cells[i + j * cols]) { const d = (p.x - c.x) ** 2 + (p.y - c.y) ** 2; if (d < bd) { bd = d; bestP = p; } }
        }
        if (bestP && c.t <= 4) { c.mode = 'graze'; c.goal = bestP; return; }
        c.mode = 'wander';
        c.wa += (ar.next() - 0.5) * 1.4;
      }
      function steer(c) {
        let dx = 0, dy = 0;
        const g2 = c.goal;
        if (c.mode === 'flee' && g2) { dx = c.x - g2.x; dy = c.y - g2.y; }
        else if ((c.mode === 'chase' || c.mode === 'graze') && g2 && (g2.alive !== false)) { dx = g2.x - c.x; dy = g2.y - c.y; }
        else { dx = Math.cos(c.wa); dy = Math.sin(c.wa); }
        // stay away from the edges
        const m = 120;
        if (c.x < m) dx += (m - c.x) / m * 2; if (c.x > WS - m) dx -= (c.x - (WS - m)) / m * 2;
        if (c.y < m) dy += (m - c.y) / m * 2; if (c.y > WS - m) dy -= (c.y - (WS - m)) / m * 2;
        const l = Math.hypot(dx, dy) || 1;
        const k = c.mode === 'wander' ? 0.55 : 1;
        return [dx / l * k, dy / l * k];
      }

      /* ---------- input ---------- */
      const keys = ctx.input ? ctx.input.buttons({ left: ['ArrowLeft', 'a'], right: ['ArrowRight', 'd'], up: ['ArrowUp', 'w'], down: ['ArrowDown', 's'], dash: [' ', 'Shift'], pause: ['p'] }) : null;
      const held = (k) => !!(keys && keys.held(k));
      const aim = { on: false, x: 0, y: 0, down: null, mouse: false };
      const local = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      ctx.on(cv, 'pointerdown', (e) => {
        e.preventDefault();
        if (state === 'ready' || state === 'paused') { begin(); }
        try { cv.setPointerCapture(e.pointerId); } catch (_e) { /* not supported */ }
        aim.down = e.pointerId; aim.mouse = e.pointerType === 'mouse';
        const p = local(e); aim.x = p.x; aim.y = p.y; aim.on = true;
      });
      ctx.on(cv, 'pointermove', (e) => {
        if (e.pointerType === 'mouse') { aim.mouse = true; aim.on = true; }
        else if (e.pointerId !== aim.down) return;
        const p = local(e); aim.x = p.x; aim.y = p.y;
      });
      const up = (e) => { if (e.pointerId === aim.down) { aim.down = null; if (e.pointerType !== 'mouse') aim.on = false; } };
      ctx.on(cv, 'pointerup', up);
      ctx.on(cv, 'pointercancel', up);
      ctx.on(cv, 'pointerleave', (e) => { if (e.pointerType === 'mouse' && aim.down == null) aim.on = false; });
      ctx.on(cv, 'contextmenu', (e) => e.preventDefault());
      ctx.on(dashBtn, 'pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (state === 'play') doDash(); else begin(); });
      ctx.on(dashBtn, 'click', (e) => { if (e.detail === 0) { if (state === 'play') doDash(); else begin(); } });

      function doDash() {
        if (!me.alive || me.cd > 0) return;
        me.dash = 0.32; me.cd = ctx.tune('dash');
        energy = Math.max(0, energy - 2);
        ctx.tone(380, 0.08, 'triangle', 0.04);
      }
      function control() {
        const dx = (held('right') ? 1 : 0) - (held('left') ? 1 : 0), dy = (held('down') ? 1 : 0) - (held('up') ? 1 : 0);
        if (dx || dy) { const l = Math.hypot(dx, dy); return [dx / l, dy / l]; }
        if (!aim.on) return [0, 0];
        // aim is relative to where the player is drawn: the middle of the view
        const sx = aim.x - VW / 2, sy = aim.y - VH / 2, d = Math.hypot(sx, sy), r = R(me) * cam.s;
        if (d < r * 0.7) return [0, 0];
        const m = Math.min(1, (d - r * 0.7) / Math.max(40, r * 2));
        return [sx / d * m, sy / d * m];
      }

      /* ---------- overlay and pause ---------- */
      const ov = h('div', { class: 'overlay' });
      const showOverlay = (title, text) => { ov.replaceChildren(h('div', null, h('h3', null, title), h('p', null, text))); if (!ov.parentNode) wrap.appendChild(ov); };
      showOverlay(T('Tap to start', 'Tik om te starten'), touch
        ? T('Drag to steer. Eat what is smaller, flee from what is bigger.', 'Sleep om te sturen. Eet wat kleiner is, vlucht voor wat groter is.')
        : T('Mouse or arrows to steer, Space to dash. Eat what is smaller, flee from what is bigger.', 'Muis of pijltjes om te sturen, spatie om te sprinten. Eet wat kleiner is, vlucht voor wat groter is.'));
      ctx.on(ov, 'pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); begin(); });
      function begin() {
        if (state === 'ready') { state = 'play'; ov.remove(); ctx.sfx.tap(); showBanner(T('You are an ant', 'Je bent een mier'), T('Eat seeds and berries to grow', 'Eet zaadjes en bessen om te groeien')); }
        else if (state === 'paused') { state = 'play'; ov.remove(); }
      }
      function pause() {
        if (state !== 'play' || over) return;
        state = 'paused'; aim.on = false; aim.down = null;
        showOverlay(T('Paused', 'Pauze'), T('Tap to continue', 'Tik om verder te gaan'));
      }
      ctx.on(document, 'visibilitychange', () => { if (document.hidden) pause(); });
      ctx.on(window, 'blur', pause);
      const unhold = App.wake && App.wake.hold ? App.wake.hold() : null;
      if (unhold) ctx.cleanup(unhold);

      function end(eatenBy) {
        if (over) return;
        over = true;
        survived = !eatenBy;
        const score = Math.round(xp);
        if (eatenBy) {
          showBanner(T(`Eaten by ${aName(eatenBy.t)}`, `Opgegeten door een ${SP[eatenBy.t].name.toLowerCase()}`), '');
          ctx.sfx.bad(); ctx.vibrate([30, 40, 30]);
        } else {
          showBanner(T('Time is up!', 'De tijd is om!'), T(`You made it as ${aName(me.t)}`, `Je hebt het gehaald als ${SP[me.t].name.toLowerCase()}`));
          ctx.sfx.good();
        }
        ctx.timeout(() => {
          state = 'over';
          const title = eatenBy ? T('Eaten!', 'Opgegeten!') : me.t === TOP ? T('Top of the chain!', 'Top van de keten!') : T('You survived!', 'Je hebt het overleefd!');
          ctx.finish({
            win: survived, score,
            title: best && score > best ? T('New best', 'Nieuw record') : title,
            text: T(`You grew into ${aName(me.t)} and ate ${kills} ${kills === 1 ? 'creature' : 'creatures'}.`,
              `Je groeide uit tot ${SP[me.t].name.toLowerCase()} en at ${kills} ${kills === 1 ? 'beestje' : 'beestjes'}.`),
            stats: [['Score', fmt(score)], [T('Animal', 'Dier'), SP[me.t].name], [T('Creatures eaten', 'Beestjes gegeten'), String(kills)], [T('Time', 'Tijd'), mmss(time)]],
            data: { tier: peak, kills, survived, time: Math.round(time) },
          });
        }, 1600);
      }

      /* ---------- one simulation step ---------- */
      function move(c, dir, dt) {
        const base = SP[c.t].v;
        let sp = base * (c.me ? ctx.tune('speed') * (energy <= 0 ? 0.6 : 1) : D.spd * (c.tired > 0 ? 0.72 : 1));
        if (inPond(c.x, c.y)) sp *= c.t === 4 ? 1.25 : c.t === TOP ? 1 : 0.55;
        if (c.dash > 0) sp *= 2.1;
        const tx = dir[0] * sp, ty = dir[1] * sp, k = Math.min(1, dt * 9);
        c.vx += (tx - c.vx) * k; c.vy += (ty - c.vy) * k;
        const r = R(c);
        c.x = clamp(c.x + c.vx * dt, r, WS - r); c.y = clamp(c.y + c.vy * dt, r, WS - r);
        const v = Math.hypot(c.vx, c.vy);
        if (v > 12) {
          let d = Math.atan2(c.vy, c.vx) - c.a;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          c.a += d * Math.min(1, dt * 12);
        }
        c.walk += v * dt / Math.max(6, r);
        if (c.dash > 0) c.dash -= dt;
        if (c.cd > 0) c.cd -= dt;
      }
      function eatPlants(c) {
        const r = R(c) + 4;
        const cx = clamp((c.x / GRID) | 0, 0, cols - 1), cy = clamp((c.y / GRID) | 0, 0, cols - 1);
        for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
          if (i < 0 || j < 0 || i >= cols || j >= cols) continue;
          const cell = cells[i + j * cols];
          for (let q = cell.length - 1; q >= 0; q--) {
            const p = cell[q];
            if ((p.x - c.x) ** 2 + (p.y - c.y) ** 2 > r * r) continue;
            eatPlant(p);
            if (c.me) { gain(PLANT[p.k].xp, PLANT[p.k].food, p.x, p.y); ctx.tone(700 + p.k * 160, 0.04, 'sine', 0.025); }
          }
        }
      }
      function eatCreature(big, small) {
        small.alive = false;
        burst(small.x, small.y, 10, ['#FBF6EA', '#D6453D', '#F2C641'], 160);
        if (small.me) { end(big); return; }
        small.re = 2.5 + ar.next() * 3;
        if (big.me) {
          kills++;
          gain(PREY_XP[small.t], 25 + 5 * small.t, small.x, small.y);
          ctx.tone(220, 0.1, 'square', 0.04); ctx.timeout(() => ctx.tone(330, 0.1, 'square', 0.04), 70);
        } else if (big.goal === small) { big.goal = null; big.mode = 'wander'; }
      }
      function step(dt) {
        time += dt;
        if (grace > 0) grace -= dt;
        // the player
        if (me.alive && !over) {
          if (keys && keys.pressed('dash')) doDash();
          move(me, control(), dt);
          const drain = (1.3 + me.t * 0.45) * ctx.tune('hunger');
          energy = Math.max(0, energy - drain * dt);
          if (energy <= 0 && xp > SP[me.t].xp) { xp = Math.max(SP[me.t].xp, xp - 6 * dt); bar.set('s', fmt(xp)); }
        }
        // the others
        for (const c of all) {
          if (c.me) continue;
          if (!c.alive) { c.re -= dt; if (c.re <= 0) spawn(c, 650); continue; }
          c.think -= dt;
          if (c.mode === 'chase') { c.chase += dt; if (c.chase > 6) { c.bored = 3; c.chase = 0; c.mode = 'wander'; c.goal = null; } }
          else c.chase = 0;
          // running away tires a creature out for a moment: that is when you catch it
          if (c.mode === 'flee') { c.run += dt; if (c.run > D.tire && c.tired <= 0) { c.tired = 2; c.run = 0; } }
          else c.run = Math.max(0, c.run - dt);
          if (c.tired > 0) c.tired -= dt;
          if (c.bored > 0) c.bored -= dt;
          if (c.goal && c.goal.alive === false) { c.goal = null; c.think = 0; }
          if (c.think <= 0) { c.think = D.react * (0.7 + ar.next() * 0.6); think(c); }
          move(c, steer(c), dt);
        }
        // eating
        for (const c of all) if (c.alive) eatPlants(c);
        for (let i = 0; i < all.length; i++) {
          const a = all[i];
          if (!a.alive) continue;
          for (let j = i + 1; j < all.length; j++) {
            const b = all[j];
            if (!b.alive || a.t === b.t) continue;
            const big = a.t > b.t ? a : b, small = big === a ? b : a;
            if (small.me && (grace > 0 || over)) continue;
            if (big.me && over) continue;
            const reach = R(big) + R(small) * 0.3;
            if ((big.x - small.x) ** 2 + (big.y - small.y) ** 2 < reach * reach) {
              eatCreature(big, small);
              if (!a.alive) break;
            }
          }
        }
        // plants grow back
        for (const p of plants) if (!p.alive) { p.re -= dt; if (p.re <= 0) placePlant(p); }
        for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; p.life -= dt; }
        for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
        for (const p of pops) { p.y -= 30 * dt; p.life -= dt; }
        for (let i = pops.length - 1; i >= 0; i--) if (pops[i].life <= 0) pops.splice(i, 1);
        if (banner.t > 0) banner.t -= dt;
        if (!over && time >= LEN) end(null);
      }

      let shown = -1;
      ctx.loop((dt) => {
        if (state === 'play' && document.querySelector('.modal-bg')) pause(); // the game menu or the gear is open
        if (keys) {
          if (keys.pressed('pause')) { if (state === 'play') pause(); else begin(); }
          else if (keys.pressed('dash') && (state === 'ready' || state === 'paused')) begin();
        }
        if (state === 'play') {
          dt = Math.min(dt, 0.1);
          const n = Math.max(1, Math.ceil(dt / STEP));
          for (let i = 0; i < n; i++) step(dt / n);
          const left = Math.ceil(LEN - time);
          if (left !== shown) { shown = left; bar.set('t', mmss(left)); }
        } else if (over) {
          for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
          if (banner.t > 0) banner.t -= dt;
        }
        dashBtn.setAttribute('aria-disabled', me.cd > 0 ? 'true' : 'false');
        draw(dt);
      });

      /* ---------- drawing ---------- */
      const circle = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
      const ell = (x, y, rx, ry) => { g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU); };
      const fillStroke = (fill, lw) => { g.fillStyle = fill; g.fill(); g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); };
      function line(x1, y1, x2, y2) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
      function legs(r, n, len, wig, lw) {
        g.strokeStyle = INK; g.lineWidth = lw; g.lineCap = 'round';
        for (let i = 0; i < n; i++) {
          const px = (i - (n - 1) / 2) * r * 0.42, sw = Math.sin(wig + i * 2.1) * r * 0.18;
          line(px, 0, px + sw + r * 0.1, -r * len); line(px, 0, px - sw + r * 0.1, r * len);
        }
      }
      /** Draws a creature of tier t facing +x with radius r. */
      function animal(t, r, wig) {
        const lw = Math.max(1.2, r * 0.09);
        g.lineJoin = 'round'; g.lineCap = 'round';
        switch (SP[t].id) {
          case 'ant':
            legs(r, 3, 1.05, wig, lw * 0.8);
            ell(-r * 0.55, 0, r * 0.5, r * 0.38); fillStroke('#4A2E22', lw);
            ell(0, 0, r * 0.28, r * 0.22); fillStroke('#5C3A2A', lw);
            ell(r * 0.5, 0, r * 0.3, r * 0.28); fillStroke('#4A2E22', lw);
            g.lineWidth = lw * 0.7; line(r * 0.7, -r * 0.1, r * 1.1, -r * 0.5); line(r * 0.7, r * 0.1, r * 1.1, r * 0.5);
            break;
          case 'ladybird':
            legs(r, 3, 0.95, wig, lw * 0.8);
            circle(r * 0.62, 0, r * 0.38); fillStroke(INK, lw);
            circle(-r * 0.05, 0, r * 0.82); fillStroke('#D6453D', lw);
            g.lineWidth = lw * 0.8; line(-r * 0.86, 0, r * 0.7, 0);
            g.fillStyle = INK;
            for (const [x, y, s] of [[0.2, 0.42, 0.16], [0.2, -0.42, 0.16], [-0.4, 0.36, 0.15], [-0.4, -0.36, 0.15], [-0.08, 0.18, 0.1], [-0.08, -0.18, 0.1]]) { circle(x * r, y * r, s * r); g.fill(); }
            g.fillStyle = '#FBF6EA'; circle(r * 0.82, -r * 0.16, r * 0.08); g.fill(); circle(r * 0.82, r * 0.16, r * 0.08); g.fill();
            break;
          case 'beetle':
            legs(r, 3, 1, wig, lw * 0.9);
            g.lineWidth = lw * 0.8; line(r * 0.95, -r * 0.12, r * 1.2, -r * 0.3); line(r * 0.95, r * 0.12, r * 1.2, r * 0.3);
            ell(r * 0.72, 0, r * 0.3, r * 0.3); fillStroke('#1F4F45', lw);
            ell(-r * 0.1, 0, r * 0.82, r * 0.64); fillStroke('#2E7D6B', lw);
            g.lineWidth = lw * 0.8; line(-r * 0.9, 0, r * 0.38, 0);
            g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = lw; g.beginPath(); g.ellipse(-r * 0.15, -r * 0.3, r * 0.4, r * 0.14, 0, Math.PI, TAU); g.stroke();
            break;
          case 'spider': {
            g.strokeStyle = INK; g.lineWidth = lw; g.lineCap = 'round';
            for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
              const a = (-0.95 + i * 0.6) + Math.sin(wig + i * 1.7) * 0.12;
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
            const sw = Math.sin(wig) * r * 0.25;
            g.beginPath(); g.moveTo(-r * 0.4, -r * 0.16); g.quadraticCurveTo(-r * 1.1, -r * 0.1 + sw, -r * 1.65, sw * 1.6); g.quadraticCurveTo(-r * 1.1, r * 0.1 + sw, -r * 0.4, r * 0.16);
            fillStroke('#D9922E', lw);
            for (const [x, s] of [[0.3, -1], [0.3, 1], [-0.35, -1], [-0.35, 1]]) {
              const f = Math.sin(wig + x * 4 + s) * r * 0.12;
              g.lineWidth = lw * 1.6; g.strokeStyle = INK; line(x * r, 0, x * r + f, s * r * 0.55);
            }
            ell(0, 0, r * 0.62, r * 0.3); fillStroke('#E8A33D', lw);
            ell(r * 0.72, 0, r * 0.32, r * 0.23); fillStroke('#E8A33D', lw);
            g.fillStyle = '#B5702A'; for (const x of [-0.35, -0.05, 0.25]) { circle(x * r, 0, r * 0.08); g.fill(); }
            g.fillStyle = INK; circle(r * 0.82, -r * 0.13, r * 0.05); g.fill(); circle(r * 0.82, r * 0.13, r * 0.05); g.fill();
            break;
          }
          case 'hedgehog': {
            g.beginPath();
            const n = 22;
            for (let i = 0; i <= n; i++) {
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
          default: { // owl
            const f = Math.sin(wig) * 0.08;
            for (const s of [-1, 1]) {
              g.save(); g.rotate(s * (0.25 + f)); ell(-r * 0.25, s * r * 0.6, r * 0.62, r * 0.3); fillStroke('#7A5A3E', lw); g.restore();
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
        const age = time - p.born, s = Math.min(1, age * 3);
        if (s <= 0.02) return;
        g.save(); g.translate(p.x, p.y); g.scale(s, s);
        g.lineJoin = 'round';
        if (p.k === 0) { ell(0, 0, 4, 2.8); fillStroke('#E8C45A', 1.2); }
        else if (p.k === 1) {
          g.strokeStyle = '#3E7A38'; g.lineWidth = 1.6; line(0, -2, 3, -7);
          circle(-2.6, 0, 3.6); fillStroke('#C2357A', 1.3); circle(2.6, 0.6, 3.6); fillStroke('#C2357A', 1.3);
          g.fillStyle = 'rgba(255,255,255,.6)'; circle(-3.4, -1, 1); g.fill();
        } else {
          g.fillStyle = '#F2E3C6'; g.fillRect(-2.2, -1, 4.4, 6); g.strokeStyle = INK; g.lineWidth = 1.2; g.strokeRect(-2.2, -1, 4.4, 6);
          g.beginPath(); g.arc(0, 0, 7, Math.PI, TAU); g.closePath(); fillStroke('#D6453D', 1.4);
          g.fillStyle = '#FBF6EA'; circle(-3, -3, 1.3); g.fill(); circle(2.4, -4.2, 1.1); g.fill();
        }
        g.restore();
      }
      function drawWorld(x0, y0, x1, y1) {
        g.fillStyle = '#8CC063'; g.fillRect(0, 0, WS, WS);
        g.strokeStyle = '#4E7F3A'; g.lineWidth = 10; g.strokeRect(0, 0, WS, WS);
        g.strokeStyle = 'rgba(78,127,58,.5)'; g.lineWidth = 2; g.lineCap = 'round';
        for (const [x, y, k] of tufts) {
          if (x < x0 - 10 || x > x1 + 10 || y < y0 - 10 || y > y1 + 10) continue;
          line(x, y, x - 3 - k * 2, y - 7); line(x, y, x + 2, y - 8 - k * 3); line(x, y, x + 5, y - 5);
        }
        for (const p of ponds) {
          if (p.x + p.r < x0 || p.x - p.r > x1 || p.y + p.r < y0 || p.y - p.r > y1) continue;
          // a smooth outline through the midpoints of the wobbly polygon
          const n = p.blob.length, pt = (i) => { const k = ((i % n) + n) % n, a = (k / n) * TAU; return [p.x + Math.cos(a) * p.r * p.blob[k], p.y + Math.sin(a) * p.r * p.blob[k]]; };
          g.beginPath();
          for (let i = 0; i <= n; i++) {
            const [ax, ay] = pt(i), [bx, by] = pt(i + 1), mx = (ax + bx) / 2, my = (ay + by) / 2;
            if (i) g.quadraticCurveTo(ax, ay, mx, my); else g.moveTo(mx, my);
          }
          g.closePath();
          g.fillStyle = '#5BC0EB'; g.fill(); g.lineJoin = 'round'; g.strokeStyle = '#3A8FBF'; g.lineWidth = 6; g.stroke();
          g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2;
          for (let i = 0; i < 3; i++) { const ox = Math.sin(i * 2.3) * p.r * 0.45, oy = Math.cos(i * 1.7) * p.r * 0.4, w = rm() ? 0 : Math.sin(time * 1.5 + i) * 4; g.beginPath(); g.arc(p.x + ox, p.y + oy, 12 + i * 4 + w, Math.PI * 1.1, Math.PI * 1.7); g.stroke(); }
        }
        for (const p of grass) {
          if (p.x + p.r < x0 || p.x - p.r > x1 || p.y + p.r < y0 || p.y - p.r > y1) continue;
          circle(p.x, p.y, p.r); g.fillStyle = 'rgba(62,122,56,.35)'; g.fill();
        }
        for (const p of plants) if (p.alive && p.x > x0 - 10 && p.x < x1 + 10 && p.y > y0 - 10 && p.y < y1 + 10) drawPlant(p);
      }
      function drawGrassTop(x0, y0, x1, y1) {
        g.strokeStyle = '#3E7A38'; g.lineWidth = 2.4; g.lineCap = 'round';
        const sway = rm() ? 0 : Math.sin(time * 1.8) * 2;
        for (const p of grass) {
          if (p.x + p.r < x0 || p.x - p.r > x1 || p.y + p.r < y0 || p.y - p.r > y1) continue;
          g.globalAlpha = 0.85;
          for (const [x, y, lean, len] of p.blades) { g.beginPath(); g.moveTo(x, y + 3); g.quadraticCurveTo(x + lean * 0.5, y - len * 0.5, x + lean + sway, y - len); g.stroke(); }
          g.globalAlpha = 1;
        }
      }
      function drawRing(c) {
        if (c.me || !me.alive || c.t === me.t) return;
        const r = R(c) + 5;
        if (c.t > me.t) {
          g.strokeStyle = '#D6453D'; g.lineWidth = 3; g.setLineDash([]); circle(c.x, c.y, r); g.stroke();
          const bx = c.x + r * 0.72, by = c.y - r * 0.72;
          circle(bx, by, 8); g.fillStyle = '#D6453D'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.6; g.stroke();
          g.fillStyle = '#FBF6EA'; g.font = '800 11px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', bx, by + 0.5);
        } else {
          g.strokeStyle = 'rgba(251,246,234,.9)'; g.lineWidth = 2; g.setLineDash([5, 5]); circle(c.x, c.y, r); g.stroke(); g.setLineDash([]);
        }
      }
      function text(s, x, y, size, fill) {
        g.font = `800 ${size}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
        g.lineWidth = Math.max(3, size / 4.5); g.strokeStyle = INK; g.strokeText(s, x, y);
        g.fillStyle = fill; g.fillText(s, x, y);
      }
      function rrect(x, y, w, hh, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, hh, r); else g.rect(x, y, w, hh); }
      function meter(x, y, w, label, frac, col) {
        rrect(x, y, w, 14, 7); g.fillStyle = 'rgba(35,31,42,.55)'; g.fill();
        if (frac > 0) { rrect(x + 2, y + 2, Math.max(10, (w - 4) * clamp(frac, 0, 1)), 10, 5); g.fillStyle = col; g.fill(); }
        rrect(x, y, w, 14, 7); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke();
        g.font = '700 11px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#FBF6EA';
        g.lineWidth = 3; g.strokeStyle = INK; g.strokeText(label, x + 6, y + 7.5); g.fillText(label, x + 6, y + 7.5);
      }
      function drawHud() {
        const w = Math.min(220, VW * 0.46);
        const next = me.t < TOP ? SP[me.t + 1] : null;
        const fr = next ? (xp - SP[me.t].xp) / (next.xp - SP[me.t].xp) : 1;
        meter(10, 10, w, next ? T(`${SP[me.t].name} → ${next.name}`, `${SP[me.t].name} → ${next.name.toLowerCase()}`) : SP[me.t].name, fr, '#F2C641');
        meter(10, 30, w, T('Energy', 'Energie'), energy / 100, energy < 25 ? '#D6453D' : '#6CCB7A');
        // the mini map
        const m = Math.min(84, VW * 0.2), mx = 10, my = VH - m - 10, k = m / WS;
        rrect(mx, my, m, m, 8); g.fillStyle = 'rgba(62,110,50,.75)'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke();
        g.fillStyle = 'rgba(91,192,235,.9)'; for (const p of ponds) { circle(mx + p.x * k, my + p.y * k, Math.max(2, p.r * k)); g.fill(); }
        g.fillStyle = 'rgba(40,90,36,.8)'; for (const p of grass) { circle(mx + p.x * k, my + p.y * k, Math.max(1.5, p.r * k)); g.fill(); }
        circle(mx + me.x * k, my + me.y * k, 3.5); g.fillStyle = '#F2C641'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.4; g.stroke();
        if (banner.t > 0) {
          g.globalAlpha = Math.min(1, banner.t * 2);
          text(banner.text, VW / 2, VH * 0.24, Math.min(26, VW / 16), '#F2C641');
          if (banner.sub) text(banner.sub, VW / 2, VH * 0.24 + 24, 14, '#FBF6EA');
          g.globalAlpha = 1;
        }
        if (me.alive && energy <= 0 && state === 'play' && Math.floor(time * 2) % 2 === 0) text(T('Hungry! Eat something', 'Honger! Eet iets'), VW / 2, VH - 24, 15, '#FBF6EA');
      }
      function draw(dt) {
        const r = R(me);
        const want = clamp(Math.min(VW, VH) / (300 + r * 10), 0.35, 2.2);
        const k = Math.min(1, (dt || 0.016) * 3);
        cam.s += (want - cam.s) * k;
        if (me.alive) { cam.x += (me.x - cam.x) * Math.min(1, (dt || 0.016) * 8); cam.y += (me.y - cam.y) * Math.min(1, (dt || 0.016) * 8); }
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.fillStyle = '#5E8C45'; g.fillRect(0, 0, VW, VH);
        const s = cam.s, x0 = cam.x - VW / 2 / s, y0 = cam.y - VH / 2 / s, x1 = cam.x + VW / 2 / s, y1 = cam.y + VH / 2 / s;
        g.save();
        g.translate(VW / 2, VH / 2); g.scale(s, s); g.translate(-cam.x, -cam.y);
        drawWorld(x0, y0, x1, y1);
        const vis = all.filter((c) => c.alive && c.x + 60 > x0 && c.x - 60 < x1 && c.y + 60 > y0 && c.y - 60 < y1).sort((a, b) => a.t - b.t || (a.me ? 1 : 0) - (b.me ? 1 : 0));
        for (const c of vis) {
          const cr = R(c);
          g.save();
          g.globalAlpha = hidden(c) && !c.me ? 0.5 : 1;
          if (c.me && grace > 0 && !rm() && Math.floor(time * 8) % 2) g.globalAlpha = 0.55;
          g.fillStyle = 'rgba(35,31,42,.18)'; ell(c.x + 2, c.y + 3, cr * 0.95, cr * 0.8); g.fill();
          g.translate(c.x, c.y); g.rotate(c.a);
          animal(c.t, cr, rm() ? 0 : c.walk);
          g.restore();
          if (c.me) {
            g.strokeStyle = '#F2C641'; g.lineWidth = 2.5; circle(c.x, c.y, cr + 6); g.stroke();
          }
        }
        drawGrassTop(x0, y0, x1, y1);
        for (const c of vis) drawRing(c);
        for (const p of parts) { g.globalAlpha = Math.max(0, p.life / p.max); g.fillStyle = p.col; circle(p.x, p.y, p.s); g.fill(); }
        g.globalAlpha = 1;
        for (const p of pops) { g.globalAlpha = Math.min(1, p.life * 2); text(p.text, p.x, p.y - 12, p.big ? 16 / s : 12 / s, p.big ? '#F2C641' : '#FBF6EA'); }
        g.globalAlpha = 1;
        g.restore();
        drawHud();
      }
      draw(0);
    },
  });
})(window.App);
