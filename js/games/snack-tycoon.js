/* Snack Tycoon: run a chain of snack stands for a season. Every morning you see the weather forecast and the news,
   then you buy stands, hire staff, set your prices and open up. The cash you have at the end is your score.
   The whole season (weather, events, how busy it is) is drawn from ctx.rng before the first day, so your choices
   never change what comes next: a daily challenge and a duel play the very same season for everyone. */
(function (App) {
  'use strict';
  const T = App.T;

  /* ---------- the rules (pure, no DOM; App.snackTycoon exposes them for tests) ---------- */
  const PRODUCTS = [
    { id: 'lem', emoji: '🍋', name: T('Lemonade', 'Limonade'), cost: 0.3, price: 2, base: 40, stand: 120, rent: 4, w: { sun: 1.2, cloud: 0.8, rain: 0.45, heat: 1.9 } },
    { id: 'ice', emoji: '🍦', name: T('Ice cream', 'IJs'), cost: 0.8, price: 3.5, base: 36, stand: 300, rent: 8, w: { sun: 1.3, cloud: 0.7, rain: 0.3, heat: 2.1 } },
    { id: 'fry', emoji: '🍟', name: T('Fries', 'Friet'), cost: 1, price: 5, base: 34, stand: 600, rent: 15, w: { sun: 1, cloud: 1.1, rain: 1.3, heat: 0.8 } },
    { id: 'piz', emoji: '🍕', name: T('Pizza', 'Pizza'), cost: 2.5, price: 11, base: 28, stand: 1300, rent: 35, w: { sun: 0.9, cloud: 1.1, rain: 1.5, heat: 0.7 } },
  ];
  const WEATHER = {
    sun: { emoji: '☀️', name: T('Sunny', 'Zonnig') },
    cloud: { emoji: '☁️', name: T('Cloudy', 'Bewolkt') },
    rain: { emoji: '🌧️', name: T('Rain', 'Regen') },
    heat: { emoji: '🔥', name: T('Heatwave', 'Hittegolf') },
  };
  const W_ODDS = [['sun', 35], ['cloud', 30], ['rain', 25], ['heat', 10]];
  const EVENTS = {
    festival: { emoji: '🎪', name: T('Festival', 'Festival'), text: T('Everything +50%', 'Alles +50%'), mult: 1.5 },
    bus: { emoji: '🚌', name: T('Tour buses', 'Touringcars'), text: T('Everything +30%', 'Alles +30%'), mult: 1.3 },
    roadworks: { emoji: '🚧', name: T('Roadworks', 'Wegwerkzaamheden'), text: T('Everything −40%', 'Alles −40%'), mult: 0.6 },
    craze: { emoji: '⭐', name: T('Trending', 'Hype'), text: null, mult: 2 }, // one product ×2
  };
  const E_ODDS = [['festival', 3], ['bus', 4], ['roadworks', 3], ['craze', 4]];
  // [price ×, demand ×, reputation change per day]
  const PRICE = [[0.75, 1.35, 0.02], [1, 1, 0], [1.35, 0.68, -0.03]];
  const CAP = 30, STAFF_MAX = 4, WAGE = 20, AD_BOOST = 1.4;
  const DIFF = {
    easy: { demand: 1.2, rent: 0.8, goal: 4000 },
    normal: { demand: 1, rent: 1, goal: 5500 },
    hard: { demand: 0.85, rent: 1.25, goal: 6000 },
  };

  const weighted = (rng, list) => {
    let r = rng.next() * list.reduce((a, x) => a + x[1], 0);
    for (const [v, wt] of list) { r -= wt; if (r < 0) return v; }
    return list[list.length - 1][0];
  };
  /** The whole season, drawn up front: [{ w, ev, evp, noise[] }] for days 1..n (+2 to look ahead). */
  function season(rng, n, eventChance) {
    const out = [];
    let w = 'sun';
    for (let i = 0; i < n + 2; i++) {
      w = i === 0 ? 'sun' : rng.chance(0.45) ? w : weighted(rng, W_ODDS);
      const ev = i > 0 && rng.chance(eventChance) ? weighted(rng, E_ODDS) : null;
      const evp = rng.int(PRODUCTS.length);
      out.push({ w, ev, evp, noise: PRODUCTS.map(() => Math.round((0.88 + rng.next() * 0.24) * 100) / 100) });
    }
    return out;
  }
  const standCost = (p, owned) => Math.round(p.stand * Math.pow(1.35, owned) / 10) * 10;
  const staffCost = (staff) => 200 * (staff + 1);
  const adCost = (day) => 25 + 5 * day;
  const capacity = (n, staff, capMul) => Math.round(CAP * capMul * n * (1 + 0.25 * staff));
  const evMult = (d, i) => !d.ev ? 1 : d.ev === 'craze' ? (d.evp === i ? EVENTS.craze.mult : 1) : EVENTS[d.ev].mult;

  /** Plays one day. Returns the report; changes s (cash, rep, day). */
  function playDay(s, sched, diff, k) {
    const d = sched[s.day - 1];
    const growth = 1 + 0.05 * (s.day - 1);
    const lines = [];
    let rev = 0, cogs = 0, rent = 0, sold = 0, demand = 0, repPrice = 0, open = 0;
    PRODUCTS.forEach((p, i) => {
      const n = s.stands[i];
      if (!n) return;
      const pr = PRICE[s.price[i]];
      const dem = Math.round(p.base * diff.demand * k.demand * growth * Math.sqrt(n) * p.w[d.w] * evMult(d, i) * (s.ad ? AD_BOOST : 1) * pr[1] * s.rep * d.noise[i]);
      const cap = capacity(n, s.staff, k.cap);
      const sd = Math.min(dem, cap);
      const r = Math.round(sd * p.price * pr[0]);
      const c = Math.round(sd * p.cost);
      const re = Math.round(p.rent * n * diff.rent);
      rev += r; cogs += c; rent += re; sold += sd; demand += dem; repPrice += pr[2]; open++;
      lines.push({ i, demand: dem, cap, sold: sd, rev: r, cost: c + re });
    });
    const wages = s.staff * WAGE, ad = s.ad ? adCost(s.day) : 0;
    const profit = rev - cogs - rent - wages - ad;
    const served = demand ? sold / demand : 1;
    const rep0 = s.rep;
    let dr = open ? repPrice / open : 0;
    if (served >= 0.95) dr += 0.04; else if (served < 0.7) dr -= 0.06;
    s.rep = Math.round(Math.min(1.4, Math.max(0.6, s.rep + dr)) * 100) / 100;
    s.cash += profit;
    s.best = Math.max(s.best || 0, profit);
    const rep = { day: s.day, w: d.w, ev: d.ev, evp: d.evp, lines, rev, cogs, rent, wages, ad, profit, served, dRep: Math.round((s.rep - rep0) * 100) };
    s.day++;
    s.ad = false;
    return rep;
  }
  App.snackTycoon = { PRODUCTS, PRICE, DIFF, season, playDay, standCost, staffCost, adCost, capacity, STAFF_MAX };

  /* ---------- look ---------- */
  const css = `
  .sty { display: grid; gap: 10px; width: 100%; max-width: 640px; }
  .sty-card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r); padding: 10px 12px; }
  .sty-fc { display: grid; grid-template-columns: 1.6fr 1fr 1fr; gap: 6px; }
  .sty-day { border: 1px solid var(--line); border-radius: var(--r-sm); padding: 8px; background: var(--surface-2); min-width: 0; }
  .sty-day.now { background: var(--p-paper); color: var(--ill-ink); border: 2px solid var(--ill-ink); box-shadow: 0 3px 0 var(--ill-shadow); }
  .sty-day small { display: block; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; opacity: .7; }
  .sty-day .w { font-size: 15px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sty-day .ev { font-size: 12.5px; margin-top: 2px; }
  .sty-day:not(.now) .w, .sty-day:not(.now) .ev { font-size: 12.5px; }
  .sty-shops { display: grid; gap: 8px; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); }
  .sty-shop { display: grid; gap: 8px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r); padding: 10px 12px; }
  .sty-shop.locked { background: var(--surface-2); }
  .sty-shop.craze { border: 2px solid var(--p-yellow); }
  .sty-head { display: flex; align-items: center; gap: 10px; }
  .sty-em { font-size: 30px; line-height: 1; width: 44px; height: 44px; display: grid; place-items: center; background: var(--p-cream); border: 2px solid var(--ill-ink); border-radius: 12px; flex: none; }
  .sty-shop.locked .sty-em { filter: grayscale(1); opacity: .6; }
  .sty-head b { display: block; font-size: 15px; }
  .sty-head span { display: block; font-size: 12.5px; color: var(--muted); }
  .sty-meter { height: 8px; border-radius: 4px; background: var(--surface-3); overflow: hidden; }
  .sty-meter i { display: block; height: 100%; background: var(--p-green); border-radius: 4px; transition: width .5s var(--ease); }
  .sty-meter.short i { background: var(--p-orange); }
  .sty-last { font-size: 12.5px; color: var(--muted); display: flex; justify-content: space-between; gap: 8px; }
  .sty-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .sty-row .seg { flex: 1 1 auto; }
  .sty-row .seg button { flex: 1; padding-inline: 6px; }
  .sty-row .btn { flex: 1 1 auto; }
  .sty-team { display: grid; gap: 8px; grid-template-columns: 1fr 1fr; }
  .sty-team .sty-card { display: grid; gap: 6px; align-content: start; }
  .sty-team b { font-size: 14px; }
  .sty-team span { font-size: 12.5px; color: var(--muted); }
  .sty-go { font-size: 17px; padding: 14px; width: 100%; }
  .sty-report { display: grid; gap: 4px; font-size: 13.5px; }
  .sty-report .ln { display: flex; justify-content: space-between; gap: 8px; }
  .sty-report .tot { font-weight: 800; font-size: 15px; border-top: 1px solid var(--line); padding-top: 4px; margin-top: 2px; }
  .sty-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .sty-up { color: var(--ok); } .sty-down { color: var(--bad); }
  .sty-pop { animation: pop .35s var(--ease); }
  .sty-goal { height: 10px; border-radius: 5px; background: var(--surface-3); overflow: hidden; border: 1px solid var(--line); }
  .sty-goal i { display: block; height: 100%; background: var(--c-logic); transition: width .6s var(--ease); }
  .sty-goal.done i { background: var(--ok); }
  @media (max-width: 420px) {
    .sty-fc { grid-template-columns: 1fr 1fr; }
    .sty-fc .sty-day.now { grid-column: 1 / -1; }
    .sty-team { grid-template-columns: 1fr; }
  }
  @media (prefers-reduced-motion: reduce) { .sty-pop { animation: none; } .sty-meter i, .sty-goal i { transition: none; } }
  `;

  /* Sandbox values (docs/game-contract.md). Every value only scales money and customers, so no combination can
     freeze the game: a day always ends, and going broke ends the season. */
  const pct = (v) => Math.round(v * 100) + '%';
  const TUNE = [
    { key: 'days', name: T('Days in the season', 'Dagen in het seizoen'), min: 8, max: 40, step: 1, def: 20, restart: true },
    { key: 'cash', name: T('Starting cash', 'Startgeld'), min: 50, max: 2000, step: 50, def: 150, restart: true, fmt: (v) => '€' + v },
    { key: 'demand', name: T('Customers', 'Klanten'), desc: T('How many people want a snack.', 'Hoeveel mensen trek hebben.'), min: 0.5, max: 2, step: 0.05, def: 1, fmt: pct },
    { key: 'cap', name: T('Stand size', 'Grootte van een kraam'), desc: T('How many customers one stand can serve.', 'Hoeveel klanten één kraam kan helpen.'), min: 0.5, max: 2, step: 0.05, def: 1, fmt: pct },
    { key: 'events', name: T('News', 'Nieuws'), desc: T('How often something happens in town.', 'Hoe vaak er iets gebeurt in de stad.'), min: 0, max: 0.8, step: 0.05, def: 0.3, restart: true, fmt: pct },
  ];

  App.register({
    id: 'snack-tycoon',
    name: T('Snack Tycoon', 'Snacktycoon'),
    cat: 'logic',
    by: 'IAMichan',
    added: '2026-12-10',
    desc: T('Grow a lemonade stand into a snack empire: read the forecast, set your prices and expand in time.', 'Bouw een limonadekraampje uit tot snackimperium: lees het weerbericht, kies je prijzen en breid op tijd uit.'),
    tags: 'tycoon business manager money shop strategy idle economy zaak geld winkel kraam strategie ondernemer',
    icon: '<path d="M4 10h16l-1.5-5h-13z"/><path d="M5 10v9h14v-9"/><path d="M10 19v-5h4v5"/><path d="M8 10a2 2 0 0 1-4 0M12 10a2 2 0 0 1-4 0M16 10a2 2 0 0 1-4 0M20 10a2 2 0 0 1-4 0"/>',
    score: { unit: 'points', better: 'max' },
    daily: true,
    tune: TUNE,
    css,
    bestLabel: (rec) => { const v = rec.get('best:cash', null); return v ? T('Best €', 'Record €') + App.fmtNum(v) : null; },
    controls: [
      { keys: ['Tab', 'Arrows'], pad: 'dpad', do: T('Move between buttons', 'Tussen knoppen bewegen') },
      { keys: ['Enter', 'Space'], pad: 'A', do: T('Press the button', 'Op de knop drukken') },
      { keys: 'O', pad: 'Y', do: T('Open for the day', 'Open de zaak voor vandaag') },
    ],
    help: T(`<p>You start with one lemonade stand and a little cash. The season lasts <b>20 days</b>; the cash you have at the end is your score. Reach the goal to win.</p>
      <p>Every morning you see today's <b>weather and news</b>, plus the next two days. Lemonade and ice cream sell best in the sun, fries and pizza when it rains.</p>
      <ul><li><b>Buy stands</b>: more stands serve more customers, and every stand costs rent each day.</li>
      <li><b>Price</b>: cheap brings more customers and a better name; pricey earns more per sale but people stay away.</li>
      <li><b>Staff</b> make every stand serve 25% more people, for a daily wage. <b>Advertising</b> brings 40% more customers for one day.</li>
      <li>Too many people in the queue who leave without a snack cost you <b>reputation</b>, and reputation brings customers.</li></ul>
      <p>Don't go below €0: then you are bankrupt. And remember: a stand bought on the last day never earns itself back.</p>`,
    `<p>Je begint met één limonadekraam en een beetje geld. Het seizoen duurt <b>20 dagen</b>; het geld dat je aan het eind hebt is je score. Haal het doel om te winnen.</p>
      <p>Elke ochtend zie je het <b>weer en het nieuws</b> van vandaag, en van de twee dagen erna. Limonade en ijs verkopen het best in de zon, friet en pizza als het regent.</p>
      <ul><li><b>Kramen kopen</b>: meer kramen helpen meer klanten, en elke kraam kost elke dag huur.</li>
      <li><b>Prijs</b>: goedkoop trekt meer klanten en een betere naam; duur verdient meer per verkoop maar mensen blijven weg.</li>
      <li><b>Personeel</b> laat elke kraam 25% meer mensen helpen, voor een dagloon. <b>Reclame</b> brengt één dag 40% meer klanten.</li>
      <li>Te veel mensen die zonder snack uit de rij weglopen kosten je <b>naam</b>, en een goede naam brengt klanten.</li></ul>
      <p>Zak niet onder €0: dan ben je failliet. En onthoud: een kraam die je op de laatste dag koopt verdien je nooit terug.</p>`),
    tutorial: {
      options: { level: 'easy' },
      seed: 2026,
      steps: [
        { target: '.sty-fc', text: T('This is the forecast: the weather and news for today and the next two days.', 'Dit is het weerbericht: het weer en het nieuws voor vandaag en de twee dagen erna.') },
        { target: '.sty-shop', text: T('Your lemonade stand. Pick a price here: cheap brings more customers, pricey earns more per cup.', 'Je limonadekraam. Kies hier een prijs: goedkoop trekt meer klanten, duur verdient meer per beker.') },
        { target: '.sty-go', waitFor: 'open', text: T('Open up for the day and see how it goes.', 'Open je zaak voor vandaag en kijk hoe het gaat.') },
        { target: '.sty-report', text: T('Here is how your day went. Save up for a second stand or ice cream, and plan ahead for rain!', 'Zo ging je dag. Spaar voor een tweede kraam of voor ijs, en denk vooruit aan regen!') },
      ],
    },
    achievements: [
      { id: 'four', name: T('Full menu', 'Volle kaart'), desc: T('Sell all four snacks in one season.', 'Verkoop alle vier de snacks in één seizoen.'), icon: 'star', test: (e) => e.data && e.data.lines >= 4 },
      { id: 'big', name: T('Big day', 'Topdag'), desc: T('Make €1,000 profit in a single day.', 'Maak op één dag €1.000 winst.'), icon: 'bolt', test: (e) => e.data && e.data.bestDay >= 1000 },
      { id: 'k10', name: T('Snack baron', 'Snackbaron'), desc: T('End a season with €10,000.', 'Eindig een seizoen met €10.000.'), icon: 'crown', test: (e) => e.score >= 10000 },
      { id: 'loved', name: T('Local favourite', 'Lievelingszaak'), desc: T('Reach the best possible reputation.', 'Haal de best mogelijke naam.'), icon: 'flame', test: (e) => e.data && e.data.rep >= 1.4 },
    ],

    mount(root, ctx) {
      const { h } = ctx;
      const lv = ctx.option('level', 'normal');
      const diff = DIFF[lv] || DIFF.normal;
      const DAYS = ctx.tune('days');
      const k = { get demand() { return ctx.tune('demand'); }, get cap() { return ctx.tune('cap'); } };
      const goal = Math.round(diff.goal * DAYS / 20 / 100) * 100;
      const bestKey = lv === 'normal' ? 'cash' : 'cash:' + lv;

      /* ---------- state ---------- */
      const saved = ctx.load();
      const ok = saved && saved.v === 1 && saved.days === DAYS && Array.isArray(saved.sched) && saved.sched.length === DAYS + 2 && saved.s && saved.s.day <= DAYS;
      const G = ok ? saved : {
        v: 1, days: DAYS,
        sched: season(ctx.rng, DAYS, ctx.tune('events')),
        s: { day: 1, cash: ctx.tune('cash'), rep: 1, staff: 0, stands: [1, 0, 0, 0], price: [1, 1, 1, 1], ad: false, best: 0, sold: [0, 0, 0, 0] },
        last: null,
      };
      const s = G.s;
      let over = false;

      const euro = (v) => '€' + v.toLocaleString(App.locale, { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
      const money = (v) => (v < 0 ? '−€' : '€') + App.fmtNum(Math.abs(Math.round(v)));
      const stars = (r) => { const n = Math.max(1, Math.min(5, Math.round((r - 0.6) / 0.8 * 4) + 1)); return '★'.repeat(n) + '☆'.repeat(5 - n); };

      const bar = ctx.bar([
        { key: 'cash', label: T('Cash', 'Kas'), value: money(s.cash), hl: true },
        { key: 'day', label: T('Day', 'Dag'), value: s.day + '/' + DAYS },
        { key: 'rep', label: T('Reputation', 'Naam'), value: stars(s.rep) },
      ]);
      root.appendChild(bar);
      if (!ctx.locked || 'level' in ctx.session.options) root.appendChild(h('div', { class: 'g-row' }, ctx.optionSeg('level', [['easy', T('Easy', 'Makkelijk')], ['normal', T('Normal', 'Normaal')], ['hard', T('Hard', 'Moeilijk')]], 'normal')));
      const main = h('div', { class: 'sty' });
      const live = h('p', { class: 'sty-sr', 'aria-live': 'polite' });
      root.append(main, live);

      const dayCard = (i, now) => {
        const d = G.sched[i - 1];
        if (!d) return null;
        const ev = d.ev && EVENTS[d.ev];
        const evText = ev && (d.ev === 'craze' ? PRODUCTS[d.evp].emoji + ' ' + PRODUCTS[d.evp].name + ' ×2' : ev.text);
        return h('div', { class: 'sty-day' + (now ? ' now' : '') },
          h('small', null, now ? T('Today · day ', 'Vandaag · dag ') + i : T('Day ', 'Dag ') + i),
          h('div', { class: 'w' }, WEATHER[d.w].emoji + ' ' + WEATHER[d.w].name),
          ev ? h('div', { class: 'ev' }, ev.emoji + ' ' + (now ? ev.name + ': ' : '') + evText) : (now ? h('div', { class: 'ev' }, T('A normal day in town', 'Een gewone dag in de stad')) : null));
      };

      function report(r) {
        const rows = r.lines.map((l) => h('div', { class: 'ln' },
          h('span', null, PRODUCTS[l.i].emoji + ' ' + l.sold + '/' + l.demand + T(' customers', ' klanten')),
          h('span', null, money(l.rev))));
        const costs = r.cogs + r.rent + r.wages + r.ad;
        return h('div', { class: 'sty-card sty-report sty-pop' },
          h('b', null, T('Day ', 'Dag ') + r.day + ': ' + WEATHER[r.w].emoji + ' ' + WEATHER[r.w].name + (r.ev ? ' · ' + EVENTS[r.ev].emoji + ' ' + EVENTS[r.ev].name : '')),
          rows,
          h('div', { class: 'ln' }, h('span', null, T('Ingredients, rent, wages', 'Inkoop, huur, lonen') + (r.ad ? T(', ads', ', reclame') : '')), h('span', null, money(-costs))),
          h('div', { class: 'ln tot' }, h('span', null, T('Profit', 'Winst')), h('span', { class: r.profit >= 0 ? 'sty-up' : 'sty-down' }, (r.profit >= 0 ? '+' : '') + money(r.profit))),
          r.served < 0.7 ? h('div', { class: 'sty-down' }, T('Long queues: many people left without a snack.', 'Lange rijen: veel mensen gingen weg zonder snack.')) : null,
          r.dRep ? h('div', { class: r.dRep > 0 ? 'sty-up' : 'sty-down' }, (r.dRep > 0 ? T('Reputation up', 'Naam omhoog') : T('Reputation down', 'Naam omlaag'))) : null);
      }

      function shop(p, i) {
        const n = s.stands[i];
        const d = G.sched[s.day - 1];
        const cost = standCost(p, n);
        const can = s.cash >= cost && !over;
        const buy = ctx.btn((n ? T('Stand +1 · ', 'Kraam +1 · ') : T('Open · ', 'Openen · ')) + money(cost), () => {
          if (s.cash < cost || over) return;
          s.cash -= cost; s.stands[i]++;
          ctx.sfx.good(); ctx.vibrate(10);
          live.textContent = T(`New stand: ${p.name}.`, `Nieuwe kraam: ${p.name}.`);
          save(); render(); focusKey('buy' + i);
        }, n ? '' : 'primary');
        buy.disabled = !can;
        buy.dataset.k = 'buy' + i;
        const last = G.last && G.last.lines.find((l) => l.i === i);
        const kids = [
          h('div', { class: 'sty-head' }, h('div', { class: 'sty-em', 'aria-hidden': 'true' }, p.emoji),
            h('div', null, h('b', null, p.name),
              h('span', null, n ? T(`${n} ${n === 1 ? 'stand' : 'stands'} · up to ${capacity(n, s.staff, k.cap)} a day`, `${n} ${n === 1 ? 'kraam' : 'kramen'} · tot ${capacity(n, s.staff, k.cap)} per dag`)
                : T('Not open yet', 'Nog niet open')))),
        ];
        if (n) {
          if (last) {
            const short = last.sold < last.demand;
            kids.push(h('div', null,
              h('div', { class: 'sty-meter' + (short ? ' short' : ''), role: 'img', 'aria-label': T(`Yesterday ${last.sold} of ${last.demand} customers served`, `Gisteren ${last.sold} van ${last.demand} klanten geholpen`) },
                h('i', { style: { width: Math.round(last.sold / Math.max(1, last.demand) * 100) + '%' } })),
              h('div', { class: 'sty-last' }, h('span', null, T('Yesterday ', 'Gisteren ') + last.sold + '/' + last.demand + (short ? T(' (queue!)', ' (rij!)') : '')), h('span', null, money(last.rev)))));
          }
          const seg = ctx.seg(PRICE.map((pr, j) => [j, euro(Math.round(p.price * pr[0] * 100) / 100)]), s.price[i], (v) => { s.price[i] = v; save(); ctx.sfx.tap(); });
          seg.setAttribute('aria-label', T(`Price for ${p.name}: cheap, fair or pricey`, `Prijs voor ${p.name}: goedkoop, normaal of duur`));
          kids.push(h('div', { class: 'sty-row' }, seg));
        } else {
          kids.push(h('div', { class: 'sty-last' }, h('span', null, T(`Sells for ${euro(p.price)}, costs ${euro(p.cost)} to make, rent ${euro(p.rent)} a day`, `Verkoop ${euro(p.price)}, inkoop ${euro(p.cost)}, huur ${euro(p.rent)} per dag`))));
        }
        kids.push(h('div', { class: 'sty-row' }, buy));
        return h('div', { class: 'sty-shop' + (n ? '' : ' locked') + (d && d.ev === 'craze' && d.evp === i ? ' craze' : '') }, kids);
      }

      function team() {
        const sc = staffCost(s.staff);
        const hire = ctx.btn(s.staff >= STAFF_MAX ? T('Full team', 'Team is vol') : T('Hire · ', 'Aannemen · ') + money(sc), () => {
          if (s.staff >= STAFF_MAX || s.cash < sc || over) return;
          s.cash -= sc; s.staff++;
          ctx.sfx.good();
          live.textContent = T('Hired someone.', 'Iemand aangenomen.');
          save(); render(); focusKey('hire');
        });
        hire.disabled = s.staff >= STAFF_MAX || s.cash < sc || over;
        hire.dataset.k = 'hire';
        const ac = adCost(s.day);
        const ad = ctx.toggle(T('Advertise today · ', 'Reclame vandaag · ') + money(ac), s.ad, (v) => {
          if (v && s.cash < ac) { ctx.toast(T('Not enough cash', 'Niet genoeg geld')); render(); return; }
          s.ad = v; save(); ctx.sfx.tap(); paintCash();
        });
        return h('div', { class: 'sty-team' },
          h('div', { class: 'sty-card' }, h('b', null, '🧑‍🍳 ' + T('Staff: ', 'Personeel: ') + s.staff + '/' + STAFF_MAX),
            h('span', null, T(`+25% per stand each · €${WAGE} a day each`, `+25% per kraam elk · €${WAGE} per dag elk`)), hire),
          h('div', { class: 'sty-card' }, h('b', null, '📣 ' + T('Advertising', 'Reclame')), h('span', null, T('+40% customers for one day', '+40% klanten voor één dag')), ad));
      }

      function goalBar() {
        const f = Math.max(0, Math.min(1, s.cash / goal));
        return h('div', { class: 'sty-card', style: { display: 'grid', gap: '6px' } },
          h('div', { class: 'sty-last' }, h('span', null, T('Goal: ', 'Doel: ') + money(goal) + T(' by the end of day ', ' aan het eind van dag ') + DAYS), h('span', null, Math.round(f * 100) + '%')),
          h('div', { class: 'sty-goal' + (f >= 1 ? ' done' : ''), role: 'img', 'aria-label': Math.round(f * 100) + '%' }, h('i', { style: { width: f * 100 + '%' } })));
      }

      const go = h('button', { class: 'btn primary sty-go', onclick: () => openDay() });
      function paintCash() {
        bar.set('cash', money(s.cash - (s.ad ? adCost(s.day) : 0)));
        bar.set('day', Math.min(s.day, DAYS) + '/' + DAYS);
        bar.set('rep', stars(s.rep));
      }
      function render() {
        paintCash();
        go.textContent = (s.day === DAYS ? T('Open for the last day', 'Open voor de laatste dag') : T('Open for day ', 'Open voor dag ') + s.day) + ' →';
        go.disabled = over;
        main.replaceChildren(...[
          h('div', { class: 'sty-fc' }, dayCard(s.day, true), s.day + 1 <= DAYS ? dayCard(s.day + 1) : null, s.day + 2 <= DAYS ? dayCard(s.day + 2) : null),
          G.last ? report(G.last) : null,
          h('div', { class: 'sty-shops' }, PRODUCTS.map(shop)),
          team(),
          goalBar(),
          go].filter(Boolean));
      }
      const focusKey = (key) => { const el = main.querySelector('[data-k="' + key + '"]'); (el && !el.disabled ? el : go).focus({ preventScroll: true }); };
      function save() { if (!over) ctx.save(G); }

      function openDay() {
        if (over || ctx.finished) return;
        if (s.ad && s.cash < adCost(s.day)) s.ad = false;
        const r = playDay(s, G.sched, diff, k);
        r.lines.forEach((l) => { s.sold[l.i] += l.sold; });
        G.last = r;
        ctx.tutorialStep('open');
        if (r.profit >= 0) ctx.tone(520 + Math.min(r.profit, 1500) / 5, 0.1, 'triangle', 0.06); else ctx.sfx.bad();
        live.textContent = T(`Day ${r.day}: profit ${money(r.profit)}. Cash ${money(s.cash)}.`, `Dag ${r.day}: winst ${money(r.profit)}. Kas ${money(s.cash)}.`);
        if (s.cash < 0) return end(true);
        if (s.day > DAYS) return end(false);
        save(); render();
        if (!App.reducedMotion()) main.scrollIntoView({ block: 'nearest' });
        go.focus({ preventScroll: true });
      }

      function end(broke) {
        over = true;
        render();
        ctx.clearSave();
        const score = Math.max(0, Math.round(s.cash));
        const win = !broke && score >= goal;
        const prev = ctx.best(bestKey) || 0;
        ctx.setBest(bestKey, score, 'max');
        const linesSold = s.sold.filter((x) => x > 0).length;
        ctx.timeout(() => ctx.finish({
          win, score,
          data: { lines: linesSold, bestDay: s.best, rep: s.rep },
          title: broke ? T('Bankrupt', 'Failliet') : win ? (score > prev && prev ? T('New record', 'Nieuw record') : T('Snack empire!', 'Snackimperium!')) : T('Season over', 'Seizoen voorbij'),
          text: broke ? T(`On day ${s.day - 1} your cash went below zero.`, `Op dag ${s.day - 1} zakte je kas onder nul.`)
            : T(`You ended the season with ${money(score)} (goal ${money(goal)}).`, `Je sloot het seizoen af met ${money(score)} (doel ${money(goal)}).`),
          stats: [[T('Cash', 'Kas'), money(score)], [T('Stands', 'Kramen'), s.stands.reduce((a, b) => a + b, 0)], [T('Best day', 'Beste dag'), money(s.best)], [T('Reputation', 'Naam'), stars(s.rep)]],
          shareGrid: [G.sched.slice(0, Math.min(DAYS, 20)).map((d) => WEATHER[d.w].emoji).join(''), PRODUCTS.map((p, i) => s.stands[i] ? p.emoji + '×' + s.stands[i] : '').join(' ').trim()],
        }), 700);
      }

      ctx.keys((e) => {
        if ((e.key === 'o' || e.key === 'O') && !e.repeat && !over) { e.preventDefault(); openDay(); }
      });
      render();
    },
  });
})(window.App);
