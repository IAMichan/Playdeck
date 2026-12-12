/* Snack Tycoon: run a chain of snack stands for a season. Every morning you see the weather forecast and the news,
   then you buy stands, hire staff, set your prices and open up. The cash you have at the end is your score.
   The whole season (weather, events, how busy it is) is drawn from ctx.rng before the first day, so your choices
   never change what comes next: a daily challenge and a duel play the very same season for everyone.
   The rival stand, the health inspector and the supplier deals are drawn up front too, after the weather and the news,
   so a seed keeps the weather and news it always had.
   Career (solo): seasons in a row, kept per profile in App.records('snack-tycoon').get('career'). Every season earns
   stars to spend on permanent upgrades, and new snacks unlock as the career grows. Each career season has its own seed.
   Levels: 30 fixed scenarios (LEVELS) with their own goal; level n always plays the same season. */
(function (App) {
  'use strict';
  const T = App.T;

  /* ---------- the rules (pure, no DOM; App.snackTycoon exposes them for tests) ---------- */
  const PRODUCTS = [
    { id: 'lem', emoji: '🍋', name: T('Lemonade', 'Limonade'), cost: 0.3, price: 2, base: 40, stand: 120, rent: 4, w: { sun: 1.2, cloud: 0.8, rain: 0.45, heat: 1.9 } },
    { id: 'ice', emoji: '🍦', name: T('Ice cream', 'IJs'), cost: 0.8, price: 3.5, base: 36, stand: 300, rent: 8, w: { sun: 1.3, cloud: 0.7, rain: 0.3, heat: 2.1 } },
    { id: 'fry', emoji: '🍟', name: T('Fries', 'Friet'), cost: 1, price: 5, base: 34, stand: 600, rent: 15, w: { sun: 1, cloud: 1.1, rain: 1.3, heat: 0.8 } },
    { id: 'piz', emoji: '🍕', name: T('Pizza', 'Pizza'), cost: 2.5, price: 11, base: 28, stand: 1300, rent: 35, w: { sun: 0.9, cloud: 1.1, rain: 1.5, heat: 0.7 } },
    // only in the career (from season `from`) and in some levels
    { id: 'smo', emoji: '🥤', name: T('Smoothies', 'Smoothies'), cost: 1.2, price: 4.5, base: 32, stand: 450, rent: 10, w: { sun: 1.25, cloud: 0.85, rain: 0.5, heat: 1.8 }, from: 2 },
    { id: 'don', emoji: '🥙', name: T('Döner', 'Döner'), cost: 3, price: 12, base: 30, stand: 1800, rent: 40, w: { sun: 0.95, cloud: 1.1, rain: 1.35, heat: 0.8 }, from: 4 },
  ];
  const CLASSIC = 4; // the products of a normal season
  const WEATHER = {
    sun: { emoji: '☀️', name: T('Sunny', 'Zonnig') },
    cloud: { emoji: '☁️', name: T('Cloudy', 'Bewolkt') },
    rain: { emoji: '🌧️', name: T('Rain', 'Regen') },
    heat: { emoji: '🔥', name: T('Heatwave', 'Hittegolf') },
  };
  const W_ODDS = [['sun', 35], ['cloud', 30], ['rain', 25], ['heat', 10]];
  const ODDS = {
    normal: W_ODDS,
    summer: [['sun', 45], ['cloud', 20], ['rain', 10], ['heat', 25]],
    autumn: [['sun', 20], ['cloud', 35], ['rain', 40], ['heat', 5]],
    rainy: [['sun', 10], ['cloud', 25], ['rain', 62], ['heat', 3]],
  };
  const EVENTS = {
    festival: { emoji: '🎪', name: T('Festival', 'Festival'), text: T('Everything +50%', 'Alles +50%'), mult: 1.5 },
    bus: { emoji: '🚌', name: T('Tour buses', 'Touringcars'), text: T('Everything +30%', 'Alles +30%'), mult: 1.3 },
    roadworks: { emoji: '🚧', name: T('Roadworks', 'Wegwerkzaamheden'), text: T('Everything −40%', 'Alles −40%'), mult: 0.6 },
    craze: { emoji: '⭐', name: T('Trending', 'Hype'), text: null, mult: 2 }, // one product ×2
  };
  const E_ODDS = [['festival', 3], ['bus', 4], ['roadworks', 3], ['craze', 4]];
  // days with a choice: a rival next door (3 days in a row), the health inspector, a supplier deal
  const SPECIAL = {
    rival: { emoji: '🏪', name: T('Rival stand', 'Concurrent'), text: T('Your busiest snack −35%', 'Je drukste snack −35%') },
    inspect: { emoji: '📋', name: T('Health inspector', 'Keuringsdienst'), text: T('Clean up or risk a fine', 'Schoonmaken of een boete riskeren') },
    deal: { emoji: '📦', name: T('Supplier deal', 'Aanbieding leverancier'), text: T('Cheap ingredients for 5 days', '5 dagen goedkope inkoop') },
  };
  const RIVAL_HIT = 0.65, RIVAL_CHEAP = 0.9, FINE = 25, CLEAN_CAP = 0.8, DEAL_DAYS = 5;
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
  /** The whole season, drawn up front: [{ w, ev, evp, noise[], sp }] for days 1..n (+2 to look ahead).
      o = { np: products in play (4), odds: 'normal' | 'summer' | 'autumn' | 'rainy' }. */
  function season(rng, n, eventChance, o) {
    const np = (o && o.np) || CLASSIC, odds = ODDS[o && o.odds] || W_ODDS;
    const out = [];
    let w = 'sun';
    for (let i = 0; i < n + 2; i++) {
      w = i === 0 ? 'sun' : rng.chance(0.45) ? w : weighted(rng, odds);
      const ev = i > 0 && rng.chance(eventChance) ? weighted(rng, E_ODDS) : null;
      const evp = rng.int(np);
      out.push({ w, ev, evp, noise: PRODUCTS.slice(0, np).map(() => Math.round((0.88 + rng.next() * 0.24) * 100) / 100), sp: null });
    }
    // the days with a choice come last, so the weather and the news of a seed stay what they were
    if (eventChance > 0) {
      const rival = rng.chance(Math.min(0.8, eventChance * 2)), from = 3 + rng.int(Math.max(1, n - 5));
      for (let i = 0; i < n + 2; i++) { const x = rng.next(); out[i].sp = i > 0 && x < eventChance * 0.15 ? 'inspect' : i > 0 && x < eventChance * 0.3 ? 'deal' : null; }
      if (rival) for (let i = from; i < Math.min(n + 2, from + 3); i++) out[i].sp = 'rival';
    }
    return out;
  }
  const standCost = (p, owned) => Math.round(p.stand * Math.pow(1.35, owned) / 10) * 10;
  const staffCost = (staff) => 200 * (staff + 1);
  const adCost = (day) => 25 + 5 * day;
  const dealCost = (day) => 50 + 15 * day;
  const capacity = (n, staff, capMul) => Math.round(CAP * capMul * n * (1 + 0.25 * staff));
  const evMult = (d, i) => !d.ev ? 1 : d.ev === 'craze' ? (d.evp === i ? EVENTS.craze.mult : 1) : EVENTS[d.ev].mult;
  /** The snack a rival opens next to: the one with the most stands (the first on a tie), or -1. */
  const rivalTarget = (s) => { let b = -1; s.stands.forEach((n, i) => { if (n && (b < 0 || n > s.stands[b])) b = i; }); return b; };
  const totalStands = (s) => s.stands.reduce((a, b) => a + (b || 0), 0);

  /* Career upgrades: tiers cost stars; effects() turns the tiers into multipliers for playDay. */
  const UPGRADES = [
    { id: 'rec', emoji: '📖', name: T('Better recipes', 'Betere recepten'), desc: T('+8% customers per level', '+8% klanten per niveau'), cost: [2, 4, 6, 9, 13] },
    { id: 'cap', emoji: '🏗️', name: T('Bigger stands', 'Grotere kramen'), desc: T('Every stand serves 15% more per level', 'Elke kraam helpt 15% meer per niveau'), cost: [2, 4, 6, 9, 13] },
    { id: 'loyal', emoji: '💳', name: T('Loyalty card', 'Klantenpas'), desc: T('Reputation drops 20% slower per level', 'Je naam zakt 20% trager per niveau'), cost: [2, 4, 7, 10] },
    { id: 'supp', emoji: '🚛', name: T('Cheaper supplier', 'Goedkopere leverancier'), desc: T('Ingredients 10% cheaper per level', 'Inkoop 10% goedkoper per niveau'), cost: [2, 4, 7, 10] },
    { id: 'mkt', emoji: '📣', name: T('Marketing office', 'Marketingbureau'), desc: T('Ads bring 15% more and cost 15% less per level', 'Reclame brengt 15% meer en kost 15% minder per niveau'), cost: [3, 6, 10] },
  ];
  const UP = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));
  const tier = (up, id) => Math.max(0, Math.min(UP[id].cost.length, (up && up[id]) | 0));
  function effects(up) {
    return { demand: 1 + 0.08 * tier(up, 'rec'), cap: 1 + 0.15 * tier(up, 'cap'), loss: 1 - 0.2 * tier(up, 'loyal'), cost: 1 - 0.1 * tier(up, 'supp'), ad: AD_BOOST + 0.15 * tier(up, 'mkt'), adCost: 1 - 0.15 * tier(up, 'mkt') };
  }
  const NONE = effects({});
  const adPrice = (day, e) => Math.round(adCost(day) * (e || NONE).adCost);

  /** Plays one day. Returns the report; changes s (cash, rep, day). e = effects() of the career upgrades. */
  function playDay(s, sched, diff, k, e) {
    e = e || NONE;
    const d = sched[s.day - 1];
    const growth = 1 + 0.05 * (s.day - 1);
    const rt = d.sp === 'rival' ? rivalTarget(s) : -1;
    const clean = d.sp === 'inspect' && !!s.clean;
    const fee = d.sp === 'deal' && s.takeDeal ? dealCost(s.day) : 0;
    if (fee) s.deal = DEAL_DAYS;
    const supply = s.deal > 0 ? 0.5 : 1;
    const lines = [];
    let rev = 0, cogs = 0, rent = 0, sold = 0, demand = 0, repPrice = 0, open = 0;
    PRODUCTS.forEach((p, i) => {
      const n = s.stands[i];
      if (!n) return;
      const pr = PRICE[s.price[i]];
      const riv = i === rt ? (s.price[i] === 0 ? RIVAL_CHEAP : RIVAL_HIT) : 1;
      const dem = Math.round(p.base * diff.demand * k.demand * growth * Math.sqrt(n) * p.w[d.w] * evMult(d, i) * (s.ad ? e.ad : 1) * pr[1] * s.rep * d.noise[i] * e.demand * riv);
      const cap = capacity(n, s.staff, k.cap * e.cap * (clean ? CLEAN_CAP : 1));
      const sd = Math.min(dem, cap);
      const r = Math.round(sd * p.price * pr[0]);
      const c = Math.round(sd * p.cost * e.cost * supply);
      const re = Math.round(p.rent * n * diff.rent);
      rev += r; cogs += c; rent += re; sold += sd; demand += dem; repPrice += pr[2]; open++;
      lines.push({ i, demand: dem, cap, sold: sd, rev: r, cost: c + re, rival: i === rt });
    });
    const fine = d.sp === 'inspect' && !clean ? FINE * totalStands(s) : 0;
    const wages = s.staff * WAGE, ad = s.ad ? adPrice(s.day, e) : 0;
    const profit = rev - cogs - rent - wages - ad - fine - fee;
    const served = demand ? sold / demand : 1;
    const rep0 = s.rep;
    let dr = open ? repPrice / open : 0;
    if (served >= 0.95) dr += 0.04; else if (served < 0.7) dr -= 0.06;
    if (d.sp === 'inspect') dr += clean ? 0.06 : -0.1;
    if (dr < 0) dr *= e.loss;
    s.rep = Math.round(Math.min(1.4, Math.max(0.6, s.rep + dr)) * 100) / 100;
    s.cash += profit;
    s.best = Math.max(s.best || 0, profit);
    const rep = { day: s.day, w: d.w, ev: d.ev, evp: d.evp, sp: d.sp || null, lines, rev, cogs, rent, wages, ad, fine, fee, clean, profit, served, dRep: Math.round((s.rep - rep0) * 100) };
    s.day++;
    s.ad = false;
    s.clean = false;
    s.takeDeal = false;
    if (s.deal > 0) s.deal--;
    return rep;
  }

  /** A fresh season: o = { days, cash, events, np, odds, only: [product indices] | null, rep }. */
  function newSeason(rng, o) {
    const np = o.np || CLASSIC;
    const first = o.only ? o.only[0] : 0;
    const arr = (v) => PRODUCTS.slice(0, np).map(() => v);
    const stands = arr(0);
    stands[first] = 1;
    return {
      v: 2, days: o.days, np, only: o.only || null, odds: o.odds || 'normal',
      sched: season(rng, o.days, o.events, { np, odds: o.odds }),
      s: { day: 1, cash: o.cash, rep: o.rep || 1, staff: 0, stands, price: arr(1), ad: false, best: 0, sold: arr(0), clean: false, takeDeal: false, deal: 0 },
      last: null,
    };
  }

  /* ---------- career ---------- */
  const CAREER_DAYS = 20;
  const THEMES = [
    { id: 'spring', emoji: '🌷', name: T('Spring', 'Lente'), odds: 'normal' },
    { id: 'summer', emoji: '🏖️', name: T('Summer', 'Zomer'), odds: 'summer' },
    { id: 'autumn', emoji: '🍂', name: T('Autumn', 'Herfst'), odds: 'autumn' },
  ];
  const career = {
    fresh: () => ({ v: 1, season: 1, stars: 0, earned: 0, up: {}, best: 0, cur: null }),
    theme: (n) => THEMES[(n - 1) % THEMES.length],
    goal: (n) => Math.round(4000 * Math.pow(1.3, Math.min(14, n - 1)) / 100) * 100,
    cash: (n) => 150 + 100 * Math.min(5, n - 1),
    /** How many products are in play in season n (the new ones unlock along the way). */
    products: (n) => PRODUCTS.filter((p) => (p.from || 1) <= n).length,
    /** Stars for a finished season: one per €2,000 (at most 10), three more for reaching the goal; nothing when bankrupt. */
    stars: (cash, goal, broke) => broke || cash <= 0 ? 0 : Math.min(10, Math.floor(cash / 2000)) + (cash >= goal ? 3 : 0),
    valid: (c) => !!(c && c.v === 1 && c.season >= 1 && typeof c.stars === 'number' && c.up && typeof c.up === 'object'),
    /** Buys the next tier of an upgrade. Returns false when it is maxed out or too expensive. */
    buy(c, id) {
      const u = UP[id], t = tier(c.up, id);
      if (!u || t >= u.cost.length || c.stars < u.cost[t]) return false;
      c.stars -= u.cost[t];
      c.up[id] = t + 1;
      return true;
    },
    /** The season to play now (its own seed: a career is yours alone). */
    start(c, rng) {
      const n = c.season;
      c.cur = newSeason(rng, { days: CAREER_DAYS, cash: career.cash(n), events: 0.3, np: career.products(n), odds: career.theme(n).odds, rep: Math.round((1 + 0.03 * tier(c.up, 'loyal')) * 100) / 100 });
      return c.cur;
    },
    /** Ends the current season: stars, record, next season. Returns { season, stars, goal, win }. */
    end(c, cash, broke) {
      const goal = career.goal(c.season), st = career.stars(cash, goal, broke);
      const out = { season: c.season, stars: st, goal, win: !broke && cash >= goal };
      c.stars += st; c.earned += st;
      c.best = Math.max(c.best || 0, broke ? 0 : cash);
      c.season++;
      c.cur = null;
      return out;
    },
    maxed: (c) => UPGRADES.some((u) => tier(c.up, u.id) >= u.cost.length),
  };

  /* ---------- levels: fixed scenarios ----------
     win: ['cash', €] end with at least; ['stands', n] own at least n stands at the end; ['rep', r] end with at least
     this reputation; ['day', €] make this much profit on one day. Never bankrupt. s: cash for the 2nd and 3rd star. */
  const P = (...ids) => ids.map((id) => PRODUCTS.findIndex((p) => p.id === id));
  const LEVELS = [
    // Lemonade Street
    { goal: T('Earn €500 with only lemonade', 'Verdien €500 met alleen limonade'), days: 8, only: P('lem'), lv: 'easy', win: ['cash', 500], s: [650, 800] },
    { goal: T('Earn €1,000 with lemonade and ice cream', 'Verdien €1.000 met limonade en ijs'), days: 10, only: P('lem', 'ice'), lv: 'easy', win: ['cash', 1000], s: [1200, 1400] },
    { goal: T('Own 4 stands by day 10', 'Heb 4 kramen op dag 10'), days: 10, lv: 'easy', win: ['stands', 4], s: [900, 1300] },
    { goal: T('Survive a rainy week with €300', 'Overleef een regenweek met €300'), days: 8, odds: 'rainy', lv: 'easy', win: ['cash', 300], s: [500, 700] },
    { goal: T('Earn €2,500 with only lemonade', 'Verdien €2.500 met alleen limonade'), days: 20, only: P('lem'), lv: 'easy', win: ['cash', 2500], s: [3000, 3400] },
    { goal: T('End with a four-star reputation', 'Eindig met een naam van vier sterren'), days: 12, lv: 'easy', win: ['rep', 1.2], s: [400, 700] },
    { goal: T('Make €300 profit in one day', 'Maak €300 winst op één dag'), days: 12, lv: 'easy', win: ['day', 300], s: [1500, 2200] },
    { goal: T('Earn €2,500 in a hot summer', 'Verdien €2.500 in een hete zomer'), days: 15, odds: 'summer', lv: 'easy', win: ['cash', 2500], s: [3200, 3800] },
    { goal: T('Own 6 stands by day 20', 'Heb 6 kramen op dag 20'), days: 20, lv: 'normal', win: ['stands', 6], s: [5000, 7500] },
    { goal: T('Earn €4,000 in a full season', 'Verdien €4.000 in een heel seizoen'), days: 20, lv: 'normal', win: ['cash', 4000], s: [5000, 6000] },
    // Boulevard
    { goal: T('Earn €3,500 with only fries and pizza', 'Verdien €3.500 met alleen friet en pizza'), days: 15, cash: 600, only: P('fry', 'piz'), lv: 'normal', win: ['cash', 3500], s: [4500, 5500] },
    { goal: T('Survive a rainy summer with €2,000', 'Overleef een natte zomer met €2.000'), days: 20, odds: 'rainy', lv: 'normal', win: ['cash', 2000], s: [2800, 3400] },
    { goal: T('Earn €5,000 in a busy town', 'Verdien €5.000 in een drukke stad'), days: 20, events: 0.65, lv: 'normal', win: ['cash', 5000], s: [6000, 7000] },
    { goal: T('Start with €50 and earn €4,000', 'Begin met €50 en verdien €4.000'), days: 20, cash: 50, lv: 'normal', win: ['cash', 4000], s: [5500, 7000] },
    { goal: T('Earn €1,200 with only ice cream', 'Verdien €1.200 met alleen ijs'), days: 15, cash: 300, only: P('ice'), odds: 'summer', lv: 'normal', win: ['cash', 1200], s: [1600, 2000] },
    { goal: T('Own 10 stands by day 20', 'Heb 10 kramen op dag 20'), days: 20, lv: 'normal', win: ['stands', 10], s: [6000, 9000] },
    { goal: T('Make €1,000 profit in one day', 'Maak €1.000 winst op één dag'), days: 20, lv: 'normal', win: ['day', 1000], s: [5000, 7000] },
    { goal: T('Earn €5,000 on hard', 'Verdien €5.000 op moeilijk'), days: 20, lv: 'hard', win: ['cash', 5000], s: [6000, 7000] },
    { goal: T('Earn €900 in 10 days', 'Verdien €900 in 10 dagen'), days: 10, lv: 'normal', win: ['cash', 900], s: [1100, 1300] },
    { goal: T('Earn €5,000 in a wet autumn', 'Verdien €5.000 in een natte herfst'), days: 20, odds: 'autumn', lv: 'normal', win: ['cash', 5000], s: [6500, 7500] },
    // Snack Empire
    { goal: T('Earn €2,500 with only smoothies', 'Verdien €2.500 met alleen smoothies'), days: 15, cash: 450, only: P('smo'), odds: 'summer', lv: 'normal', win: ['cash', 2500], s: [3200, 3800] },
    { goal: T('Earn €5,000 with only döner', 'Verdien €5.000 met alleen döner'), days: 15, cash: 1800, only: P('don'), odds: 'autumn', lv: 'normal', win: ['cash', 5000], s: [6500, 7500] },
    { goal: T('Earn €7,000 with all six snacks', 'Verdien €7.000 met alle zes de snacks'), days: 20, all: true, lv: 'normal', win: ['cash', 7000], s: [8500, 10000] },
    { goal: T('Own 12 stands by day 25', 'Heb 12 kramen op dag 25'), days: 25, all: true, lv: 'normal', win: ['stands', 12], s: [15000, 22000] },
    { goal: T('Earn €5,000 with fries and döner in the rain', 'Verdien €5.000 met friet en döner in de regen'), days: 20, cash: 600, only: P('fry', 'don'), odds: 'rainy', lv: 'normal', win: ['cash', 5000], s: [6500, 7500] },
    { goal: T('Survive a rainy summer on hard with €2,500', 'Overleef een natte zomer op moeilijk met €2.500'), days: 20, odds: 'rainy', lv: 'hard', win: ['cash', 2500], s: [3500, 4200] },
    { goal: T('Make €2,500 profit in one day', 'Maak €2.500 winst op één dag'), days: 25, all: true, lv: 'normal', win: ['day', 2500], s: [15000, 22000] },
    { goal: T('Earn €30,000 in a long season', 'Verdien €30.000 in een lang seizoen'), days: 30, all: true, lv: 'normal', win: ['cash', 30000], s: [40000, 50000] },
    { goal: T('Earn €14,000 with all six snacks on hard', 'Verdien €14.000 met alle zes de snacks op moeilijk'), days: 25, all: true, lv: 'hard', win: ['cash', 14000], s: [17000, 20000] },
    { goal: T('Snack empire: earn €20,000 on hard', 'Snackimperium: verdien €20.000 op moeilijk'), days: 30, all: true, events: 0.5, lv: 'hard', win: ['cash', 20000], s: [25000, 30000] },
  ];
  /* Endless levels (n > 30): the Snack Empire scenarios in turn, their goal and star amounts rising from ×1 towards
     ×1.25 (still below the three-star amounts of the fixed levels, so every goal stays within reach). */
  const eu = (v) => { const g = (sep) => '€' + String(v).replace(/\B(?=(\d{3})+(?!\d))/g, sep); return T(g(','), g('.')); };
  const ENDLESS = [
    { days: 15, cash: 450, only: P('smo'), odds: 'summer', lv: 'normal', win: ['cash', 2500], s: [3200, 3800], g: (v) => T('Earn ' + eu(v) + ' with only smoothies', 'Verdien ' + eu(v) + ' met alleen smoothies') },
    { days: 15, cash: 1800, only: P('don'), odds: 'autumn', lv: 'normal', win: ['cash', 5000], s: [6500, 7500], g: (v) => T('Earn ' + eu(v) + ' with only döner', 'Verdien ' + eu(v) + ' met alleen döner') },
    { days: 20, all: true, lv: 'normal', win: ['cash', 7000], s: [8500, 10000], g: (v) => T('Earn ' + eu(v) + ' with all six snacks', 'Verdien ' + eu(v) + ' met alle zes de snacks') },
    { days: 25, all: true, lv: 'normal', win: ['stands', 12], s: [15000, 22000], g: (v) => T('Own ' + v + ' stands by day 25', 'Heb ' + v + ' kramen op dag 25') },
    { days: 20, cash: 600, only: P('fry', 'don'), odds: 'rainy', lv: 'normal', win: ['cash', 5000], s: [6500, 7500], g: (v) => T('Earn ' + eu(v) + ' with fries and döner in the rain', 'Verdien ' + eu(v) + ' met friet en döner in de regen') },
    { days: 20, odds: 'rainy', lv: 'hard', win: ['cash', 2500], s: [3500, 4200], g: (v) => T('Survive a rainy summer on hard with ' + eu(v), 'Overleef een natte zomer op moeilijk met ' + eu(v)) },
    { days: 25, all: true, lv: 'normal', win: ['day', 2500], s: [15000, 22000], g: (v) => T('Make ' + eu(v) + ' profit in one day', 'Maak ' + eu(v) + ' winst op één dag') },
    { days: 30, all: true, lv: 'normal', win: ['cash', 30000], s: [40000, 50000], g: (v) => T('Earn ' + eu(v) + ' in a long season', 'Verdien ' + eu(v) + ' in een lang seizoen') },
    { days: 25, all: true, lv: 'hard', win: ['cash', 14000], s: [17000, 20000], g: (v) => T('Earn ' + eu(v) + ' with all six snacks on hard', 'Verdien ' + eu(v) + ' met alle zes de snacks op moeilijk') },
    { days: 30, all: true, events: 0.5, lv: 'hard', win: ['cash', 20000], s: [25000, 30000], g: (v) => T('Snack empire: earn ' + eu(v) + ' on hard', 'Snackimperium: verdien ' + eu(v) + ' op moeilijk') },
  ];
  function endlessLevel(k) {
    const t = App.levels.cycle(k, ENDLESS), f = App.levels.grow(k, 1, 1.25, 30), r = (x) => Math.round((x * f) / 100) * 100;
    const v = t.win[0] === 'stands' ? Math.round(t.win[1] * f) : r(t.win[1]);
    return Object.assign({}, t, { win: [t.win[0], v], s: t.s.map(r), goal: t.g(v) });
  }
  /** Level n with every default filled in (after the fixed levels: endlessLevel). */
  function level(n) {
    const L = (n | 0) > LEVELS.length ? endlessLevel((n | 0) - LEVELS.length) : LEVELS[Math.max(1, Math.min(LEVELS.length, n | 0)) - 1];
    const np = L.all ? PRODUCTS.length : L.only ? Math.max(CLASSIC, ...L.only.map((i) => i + 1)) : CLASSIC;
    return Object.assign({ days: 20, cash: 150, odds: 'normal', events: 0.3, only: null, lv: 'normal' }, L, { np, n });
  }
  /** Did the level's goal hold? r = { cash, broke, stands, rep, bestDay }. */
  function levelWin(L, r) {
    if (r.broke) return false;
    const [kind, v] = L.win;
    return kind === 'stands' ? r.stands >= v : kind === 'rep' ? r.rep >= v : kind === 'day' ? r.bestDay >= v : r.cash >= v;
  }
  const levelStars = (L, cash) => 1 + (cash >= L.s[0] ? 1 : 0) + (cash >= L.s[1] ? 1 : 0);

  App.snackTycoon = { PRODUCTS, PRICE, DIFF, UPGRADES, LEVELS, SPECIAL, season, newSeason, playDay, effects, standCost, staffCost, adCost, adPrice, dealCost, capacity, rivalTarget, career, level, levelWin, levelStars, STAFF_MAX, CLASSIC };

  /* ---------- look ---------- */
  const css = `
  .sty { display: grid; gap: 10px; width: 100%; max-width: 640px; }
  .sty-card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r); padding: 10px 12px; }
  /* a phone on its side (the shell's own fitting steps aside, data-fit-self): the full width, so the stands sit three in a row */
  @media (orientation: landscape) and (max-height: 600px) {
    .game-main > .stage:has(> .sty) { max-width: none; }
    .sty { max-width: none; }
  }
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
  .sty-shop.rival { border: 2px dashed var(--bad); }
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
  .sty-sp, .sty-cta { display: grid; gap: 6px; }
  .sty-sp { border: 2px dashed var(--line); }
  .sty-sp b, .sty-cta b { font-size: 14px; }
  .sty-sp span, .sty-cta span { font-size: 12.5px; color: var(--muted); }
  .sty-cta .btn { justify-self: start; }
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
  .sty-banner { display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: baseline; justify-content: space-between; font-size: 13.5px; }
  .sty-banner b { font-size: 15px; }
  .sty-ups { display: grid; gap: 8px; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); }
  .sty-upg { display: grid; gap: 6px; align-content: start; }
  .sty-upg b { font-size: 14px; }
  .sty-upg span { font-size: 12.5px; color: var(--muted); }
  .sty-pips { display: flex; gap: 4px; align-items: center; font-size: 12.5px; font-weight: 700; }
  .sty-pips i { width: 16px; height: 8px; border-radius: 3px; background: var(--surface-3); border: 1px solid var(--line); }
  .sty-pips i.on { background: var(--accent); border-color: var(--accent); }
  .sty-pips em { font-style: normal; margin-left: 4px; }
  .sty-prods { display: flex; flex-wrap: wrap; gap: 6px; }
  .sty-prod { font-size: 13px; padding: 4px 8px; border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--surface-2); }
  .sty-prod.locked { color: var(--muted); border-style: dashed; }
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
    tags: 'tycoon business manager money shop strategy idle economy career upgrades zaak geld winkel kraam strategie ondernemer carriere',
    icon: '<path d="M4 10h16l-1.5-5h-13z"/><path d="M5 10v9h14v-9"/><path d="M10 19v-5h4v5"/><path d="M8 10a2 2 0 0 1-4 0M12 10a2 2 0 0 1-4 0M16 10a2 2 0 0 1-4 0M20 10a2 2 0 0 1-4 0"/>',
    art: '<rect x="1" y="1" width="46" height="46" rx="11" fill="#7B5CC8" stroke="#231F2A" stroke-width="2" stroke-linejoin="round"/><path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)"/>'
      + '<ellipse cx="24" cy="41.5" rx="18" ry="2.6" fill="rgba(35,31,42,.24)"/>'
      + '<path d="M10.5 15v25M37.5 15v25" stroke="#231F2A" stroke-width="2" stroke-linecap="round"/>'
      + '<rect x="7" y="29" width="34" height="11" rx="1.6" fill="#E9A15B" stroke="#231F2A" stroke-width="2" stroke-linejoin="round"/><path d="M7 32.5h34" stroke="#231F2A" stroke-width="1.6"/><path d="M13 36h7M28 36h7" stroke="#B86F35" stroke-width="1.6" stroke-linecap="round"/>'
      + '<path d="M9 5.5h30l3.5 7.5H5.5z" fill="#FBF6EA"/><path d="M15 5.5h6l-.8 7.5h-7.6zM27 5.5h6l3.3 7.5h-7.6z" fill="#D6453D"/><path d="M9 5.5h30l3.5 7.5H5.5z" fill="none" stroke="#231F2A" stroke-width="2" stroke-linejoin="round"/>'
      + '<path d="M5.5 13a3.1 3.1 0 0 0 6.2 0 3.1 3.1 0 0 0 6.2 0 3.1 3.1 0 0 0 6.1 0 3.1 3.1 0 0 0 6.1 0 3.1 3.1 0 0 0 6.2 0 3.1 3.1 0 0 0 6.2 0z" fill="#D6453D" stroke="#231F2A" stroke-width="2" stroke-linejoin="round"/>'
      + '<path d="M21.5 19.5l3-5" stroke="#231F2A" stroke-width="1.8" stroke-linecap="round"/><path d="M13.5 19l1.6 10h7.8l1.6-10z" fill="#F2C641" stroke="#231F2A" stroke-width="2" stroke-linejoin="round"/><path d="M14.3 22.5h9.4" stroke="#FBF6EA" stroke-width="1.4"/><circle cx="17.5" cy="25.5" r="1.2" fill="#FBF6EA"/>'
      + '<circle cx="32" cy="23.5" r="5.2" fill="#F2C641" stroke="#231F2A" stroke-width="2"/><path d="M33.7 21.4a2.6 2.6 0 1 0 0 4.2M29.2 22.9h3.2M29.2 24.3h3.2" fill="none" stroke="#231F2A" stroke-width="1.3" stroke-linecap="round"/><path d="M29.3 20.6l1-.8" stroke="rgba(255,255,255,.7)" stroke-width="1.3" stroke-linecap="round"/>',
    score: { unit: 'points', better: 'max' },
    daily: true,
    tune: TUNE,
    css,
    bestLabel: (rec) => { const v = rec.get('best:cash', null); return v ? T('Best €', 'Record €') + App.fmtNum(v) : null; },
    controls: [
      { keys: ['Tab', 'Arrows'], pad: 'dpad', do: T('Move between buttons', 'Tussen knoppen bewegen') },
      { keys: ['Enter', 'Space'], pad: 'A', touch: T('Tap a button', 'Tik op een knop'), do: T('Press the button', 'Op de knop drukken') },
      { keys: 'O', pad: 'Y', touch: T('Tap the Open for day button', 'Tik op Open voor dag'), do: T('Open for the day', 'Open de zaak voor vandaag') },
    ],
    help: T(`<p>You start with one lemonade stand and a little cash. The season lasts <b>20 days</b>; the cash you have at the end is your score. Reach the goal to win.</p>
      <p>Every morning you see today's <b>weather and news</b>, plus the next two days. Lemonade and ice cream sell best in the sun, fries and pizza when it rains.</p>
      <ul><li><b>Buy stands</b>: more stands serve more customers, and every stand costs rent each day.</li>
      <li><b>Price</b>: cheap brings more customers and a better name; pricey earns more per sale but people stay away.</li>
      <li><b>Staff</b> make every stand serve 25% more people, for a daily wage. <b>Advertising</b> brings 40% more customers for one day.</li>
      <li>Too many people in the queue who leave without a snack cost you <b>reputation</b>, and reputation brings customers.</li></ul>
      <p>Some days ask for a choice. A <b>rival stand</b> takes customers from your busiest snack for three days, unless you price it cheap. The <b>health inspector</b> fines dirty stands, but a deep clean means fewer customers that day. A <b>supplier deal</b> costs money now and halves your ingredient costs for five days.</p>
      <h3>Career</h3>
      <p>Pick <b>Career</b> to play season after season; you can stop any time and carry on later. Every season earns stars: one per €2,000 (up to 10) and three more for reaching the goal. Spend them on <b>upgrades</b> that last: better recipes, bigger stands, a loyalty card, a cheaper supplier and a marketing office. <b>Smoothies</b> unlock in season 2 and <b>döner</b> in season 4.</p>
      <p>Don't go below €0: then you are bankrupt. And remember: a stand bought on the last day never earns itself back.</p>`,
    `<p>Je begint met één limonadekraam en een beetje geld. Het seizoen duurt <b>20 dagen</b>; het geld dat je aan het eind hebt is je score. Haal het doel om te winnen.</p>
      <p>Elke ochtend zie je het <b>weer en het nieuws</b> van vandaag, en van de twee dagen erna. Limonade en ijs verkopen het best in de zon, friet en pizza als het regent.</p>
      <ul><li><b>Kramen kopen</b>: meer kramen helpen meer klanten, en elke kraam kost elke dag huur.</li>
      <li><b>Prijs</b>: goedkoop trekt meer klanten en een betere naam; duur verdient meer per verkoop maar mensen blijven weg.</li>
      <li><b>Personeel</b> laat elke kraam 25% meer mensen helpen, voor een dagloon. <b>Reclame</b> brengt één dag 40% meer klanten.</li>
      <li>Te veel mensen die zonder snack uit de rij weglopen kosten je <b>naam</b>, en een goede naam brengt klanten.</li></ul>
      <p>Op sommige dagen moet je kiezen. Een <b>concurrent</b> pikt drie dagen klanten van je drukste snack, tenzij je die goedkoop maakt. De <b>keuringsdienst</b> beboet vieze kramen, maar een grote schoonmaak kost die dag klanten. Een <b>aanbieding van de leverancier</b> kost nu geld en halveert vijf dagen je inkoop.</p>
      <h3>Carrière</h3>
      <p>Kies <b>Carrière</b> om seizoen na seizoen te spelen; je kunt altijd stoppen en later verder. Elk seizoen levert sterren op: één per €2.000 (hooguit 10) en drie extra als je het doel haalt. Koop er blijvende <b>verbeteringen</b> mee: betere recepten, grotere kramen, een klantenpas, een goedkopere leverancier en een marketingbureau. <b>Smoothies</b> komen erbij in seizoen 2 en <b>döner</b> in seizoen 4.</p>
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
    levels: {
      count: 30,
      worlds: [[T('Lemonade Street', 'Limonadestraat'), 1, 'fields'], [T('Boulevard', 'Boulevard'), 11, 'hall'], [T('Snack Empire', 'Snackimperium'), 21, 'arena']],
      get: (n) => { const L = level(n); return { options: { level: L.lv }, goal: L.goal, stars: (res) => levelStars(L, res.score || 0) }; },
      endless: (k, n) => {
        const L = level(n);
        return { options: { level: L.lv }, goal: L.goal, stars: (res) => levelStars(L, res.score || 0), starsText: T('Stars: 2★ from ' + eu(L.s[0]) + ' · 3★ from ' + eu(L.s[1]) + ' at the end', 'Sterren: 2★ vanaf ' + eu(L.s[0]) + ' · 3★ vanaf ' + eu(L.s[1]) + ' aan het eind') };
      },
    },
    achievements: [
      { id: 'four', name: T('Full menu', 'Volle kaart'), desc: T('Sell all four snacks in one season.', 'Verkoop alle vier de snacks in één seizoen.'), icon: 'star', test: (e) => e.data && e.data.lines >= 4 },
      { id: 'big', name: T('Big day', 'Topdag'), desc: T('Make €1,000 profit in a single day.', 'Maak op één dag €1.000 winst.'), icon: 'bolt', test: (e) => e.data && e.data.bestDay >= 1000 },
      { id: 'k10', name: T('Snack baron', 'Snackbaron'), desc: T('End a season with €10,000.', 'Eindig een seizoen met €10.000.'), icon: 'crown', test: (e) => e.score >= 10000 },
      { id: 'loved', name: T('Local favourite', 'Lievelingszaak'), desc: T('Reach the best possible reputation.', 'Haal de best mogelijke naam.'), icon: 'flame', test: (e) => e.data && e.data.rep >= 1.4 },
      { id: 'c3', name: T('Here to stay', 'Blijvertje'), desc: T('Finish three career seasons.', 'Speel drie carrièreseizoenen uit.'), icon: 'flag', test: (e) => e.data && e.data.career >= 3 },
      { id: 'cmax', name: T('Fully equipped', 'Helemaal uitgerust'), desc: T('Max out a career upgrade.', 'Haal een verbetering in je carrière naar het hoogste niveau.'), icon: 'star', test: (e) => e.data && e.data.maxed },
      { id: 'csix', name: T('Six on the menu', 'Zes op de kaart'), desc: T('Sell all six snacks in one career season.', 'Verkoop alle zes de snacks in één carrièreseizoen.'), icon: 'crown', test: (e) => e.data && e.data.career && e.data.lines >= 6 },
      { id: 'cstars', name: T('Star collector', 'Sterrenverzamelaar'), desc: T('Earn 50 stars in your career.', 'Verdien 50 sterren in je carrière.'), icon: 'trophy', test: (e) => e.data && e.data.earned >= 50 },
    ],
    changes: [
      { by: 'IAMichan', date: '2026-12-11', what: T('Career mode with upgrades and new snacks, 30 levels, and days with a rival, an inspector or a supplier deal.', 'Carrière met verbeteringen en nieuwe snacks, 30 levels, en dagen met een concurrent, de keuringsdienst of een aanbieding.') },
      { by: 'IAMichan', date: '2026-12-11', what: T('A drawn tile icon like the other games.', 'Een getekend icoon zoals de andere spellen.') },
      { by: 'IAMichan', date: '2026-12-11', what: T('Endless levels after the last level, each a little harder.', 'Eindeloze levels na het laatste level, telkens iets moeilijker.') },
      { by: 'IAMichan', date: '2026-12-12', what: T('Fits a phone on its side.', 'Past op een liggende telefoon.') }
    ],

    mount(root, ctx) {
      const { h } = ctx;
      const lvN = ctx.mode === 'level' ? ctx.session.level : 0;
      const L = lvN ? level(lvN) : null;
      const canCareer = ctx.mode === 'solo' && !ctx.sandbox && !ctx.session.tutorial;
      const isCareer = canCareer && ctx.option('mode', 'season') === 'career';
      const lv = L ? L.lv : isCareer ? 'normal' : ctx.option('level', 'normal');
      const diff = DIFF[lv] || DIFF.normal;
      const k = { get demand() { return ctx.tune('demand'); }, get cap() { return ctx.tune('cap'); } };
      const rec = App.records('snack-tycoon');

      const euro = (v) => '€' + v.toLocaleString(App.locale, { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
      const money = (v) => (v < 0 ? '−€' : '€') + App.fmtNum(Math.abs(Math.round(v)));
      const stars = (r) => { const n = Math.max(1, Math.min(5, Math.round((r - 0.6) / 0.8 * 4) + 1)); return '★'.repeat(n) + '☆'.repeat(5 - n); };

      // the mode row: season or career (solo only), and the difficulty of a normal season
      const rowKids = [];
      if (canCareer) rowKids.push(ctx.optionSeg('mode', [['season', T('Season', 'Seizoen')], ['career', T('Career', 'Carrière')]], 'season'));
      if (!isCareer && !L && (!ctx.locked || 'level' in ctx.session.options)) rowKids.push(ctx.optionSeg('level', [['easy', T('Easy', 'Makkelijk')], ['normal', T('Normal', 'Normaal')], ['hard', T('Hard', 'Moeilijk')]], 'normal'));

      /* ---------- career: the office between seasons ---------- */
      let C = null;
      if (isCareer) {
        C = rec.get('career', null);
        if (!career.valid(C)) C = career.fresh();
        if (!C.cur || !C.cur.sched || !C.cur.s) { C.cur = null; return hub(); }
      }

      function hub() {
        const saveC = () => rec.set('career', C);
        const n = C.season, th = career.theme(n);
        const bar = ctx.bar([
          { key: 'season', label: T('Season', 'Seizoen'), value: String(n) },
          { key: 'stars', label: T('Stars', 'Sterren'), value: C.stars + ' ★' },
          { key: 'best', label: T('Best', 'Record'), value: C.best ? money(C.best) : '–' },
        ]);
        const box = h('div', { class: 'sty' });
        const live = h('p', { class: 'sty-sr', 'aria-live': 'polite' });
        root.append(bar, h('div', { class: 'g-row' }, rowKids), box, live);
        const paint = (focus) => {
          bar.set('stars', C.stars + ' ★');
          const np = career.products(n);
          const ups = UPGRADES.map((u) => {
            const t = tier(C.up, u.id), max = u.cost.length, price = u.cost[t];
            const b = ctx.btn(t >= max ? T('Fully upgraded', 'Hoogste niveau') : T(`Upgrade · ${price} ★`, `Verbeteren · ${price} ★`), () => {
              if (!career.buy(C, u.id)) return;
              saveC(); ctx.sfx.good(); ctx.vibrate(10);
              live.textContent = T(`${u.name}: level ${tier(C.up, u.id)} of ${max}.`, `${u.name}: niveau ${tier(C.up, u.id)} van ${max}.`);
              paint('up-' + u.id);
            }, t < max && C.stars >= price ? 'primary' : '');
            b.disabled = t >= max || C.stars < price;
            b.dataset.k = 'up-' + u.id;
            return h('div', { class: 'sty-card sty-upg' },
              h('b', null, u.emoji + ' ' + u.name),
              h('span', null, u.desc),
              h('div', { class: 'sty-pips', role: 'img', 'aria-label': T(`Level ${t} of ${max}`, `Niveau ${t} van ${max}`) },
                Array.from({ length: max }, (_, j) => h('i', { class: j < t ? 'on' : '' })), h('em', { 'aria-hidden': 'true' }, t + '/' + max)),
              b);
          });
          const prods = PRODUCTS.map((p, i) => i < np
            ? h('span', { class: 'sty-prod' }, p.emoji + ' ' + p.name)
            : h('span', { class: 'sty-prod locked' }, '🔒 ' + p.emoji + ' ' + p.name + T(` · from season ${p.from}`, ` · vanaf seizoen ${p.from}`)));
          const start = h('button', { class: 'btn primary sty-go', onclick: () => {
            career.start(C, ctx.rng);
            saveC(); ctx.sfx.tap();
            ctx.restart();
          } }, T(`Start season ${n} →`, `Start seizoen ${n} →`));
          start.dataset.k = 'start';
          const fresh = ctx.btn(T('New career', 'Nieuwe carrière'), () => {
            if (!confirm(T('Start a new career? Your seasons, stars and upgrades are lost.', 'Een nieuwe carrière beginnen? Je seizoenen, sterren en verbeteringen gaan verloren.'))) return;
            C = career.fresh(); saveC(); ctx.restart();
          });
          box.replaceChildren(
            h('div', { class: 'sty-card sty-banner' },
              h('b', null, T(`Career · season ${n}`, `Carrière · seizoen ${n}`)),
              h('span', null, th.emoji + ' ' + th.name + ' · ' + T('goal ', 'doel ') + money(career.goal(n)) + ' · ' + T('start with ', 'start met ') + money(career.cash(n)))),
            h('div', { class: 'sty-card sty-banner' },
              h('span', null, T(`You have ${C.stars} ★ to spend. A season earns 1 ★ per €2,000 (up to 10), plus 3 ★ for the goal.`, `Je hebt ${C.stars} ★ te besteden. Een seizoen levert 1 ★ per €2.000 op (hooguit 10), plus 3 ★ voor het doel.`))),
            h('div', { class: 'sty-ups' }, ups),
            h('div', { class: 'sty-card', style: { display: 'grid', gap: '6px' } }, h('b', null, T('Snacks', 'Snacks')), h('div', { class: 'sty-prods' }, prods)),
            start,
            h('div', { class: 'sty-row' }, n > 1 || C.earned ? fresh : null,
              ctx.btn(T('Play a single season', 'Speel een los seizoen'), () => { ctx.setSetting('mode', 'season'); ctx.restart(); })));
          const el = focus && box.querySelector('[data-k="' + focus + '"]');
          (el && !el.disabled ? el : start).focus({ preventScroll: true });
        };
        paint();
        ctx.keys((e) => { if ((e.key === 'o' || e.key === 'O') && !e.repeat) { e.preventDefault(); box.querySelector('[data-k="start"]').click(); } });
        root.sty = { hub: true, get career() { return C; } };
      }

      /* ---------- state ---------- */
      let G, DAYS, goal;
      if (C) {
        G = C.cur; DAYS = G.days; goal = career.goal(C.season);
      } else if (L) {
        DAYS = L.days; goal = L.win[0] === 'cash' ? L.win[1] : 0;
        const saved = ctx.load();
        G = saved && saved.v === 2 && saved.days === DAYS && saved.s && saved.s.day <= DAYS ? saved
          : newSeason(ctx.rng, { days: DAYS, cash: L.cash, events: L.events, np: L.np, odds: L.odds, only: L.only });
      } else {
        DAYS = ctx.tune('days');
        goal = Math.round(diff.goal * DAYS / 20 / 100) * 100;
        const saved = ctx.load();
        const ok = saved && (saved.v === 1 || saved.v === 2) && saved.days === DAYS && Array.isArray(saved.sched) && saved.sched.length === DAYS + 2 && saved.s && saved.s.day <= DAYS;
        G = ok ? saved : newSeason(ctx.rng, { days: DAYS, cash: ctx.tune('cash'), events: ctx.tune('events') });
      }
      const s = G.s;
      const eff = C ? effects(C.up) : NONE;
      const np = G.np || CLASSIC;
      const avail = PRODUCTS.map((p, i) => i).filter((i) => i < np && (!G.only || G.only.includes(i)));
      const bestKey = C ? 'career' : lv === 'normal' ? 'cash' : 'cash:' + lv;
      let over = false;

      const bar = ctx.bar([
        { key: 'cash', label: T('Cash', 'Kas'), value: money(s.cash), hl: true },
        { key: 'day', label: T('Day', 'Dag'), value: s.day + '/' + DAYS },
        { key: 'rep', label: T('Reputation', 'Naam'), value: stars(s.rep) },
      ]);
      root.appendChild(bar);
      if (rowKids.length) root.appendChild(h('div', { class: 'g-row' }, rowKids));
      const main = h('div', { class: 'sty', dataset: { fitSelf: '' } });
      const live = h('p', { class: 'sty-sr', 'aria-live': 'polite' });
      root.append(main, live);

      const spText = (d) => {
        const sp = SPECIAL[d.sp];
        if (!sp) return null;
        if (d.sp !== 'rival') return sp.emoji + ' ' + sp.name;
        const t = rivalTarget(s);
        return sp.emoji + ' ' + sp.name + (t >= 0 ? ': ' + PRODUCTS[t].emoji + ' −35%' : '');
      };
      const dayCard = (i, now) => {
        const d = G.sched[i - 1];
        if (!d) return null;
        const ev = d.ev && EVENTS[d.ev];
        const evText = ev && (d.ev === 'craze' ? PRODUCTS[d.evp].emoji + ' ' + PRODUCTS[d.evp].name + ' ×2' : ev.text);
        const sp = spText(d);
        return h('div', { class: 'sty-day' + (now ? ' now' : '') },
          h('small', null, now ? T('Today · day ', 'Vandaag · dag ') + i : T('Day ', 'Dag ') + i),
          h('div', { class: 'w' }, WEATHER[d.w].emoji + ' ' + WEATHER[d.w].name),
          ev ? h('div', { class: 'ev' }, ev.emoji + ' ' + (now ? ev.name + ': ' : '') + evText) : (now && !sp ? h('div', { class: 'ev' }, T('A normal day in town', 'Een gewone dag in de stad')) : null),
          sp ? h('div', { class: 'ev' }, sp) : null);
      };

      function report(r) {
        const rows = r.lines.map((l) => h('div', { class: 'ln' },
          h('span', null, PRODUCTS[l.i].emoji + ' ' + l.sold + '/' + l.demand + T(' customers', ' klanten') + (l.rival ? T(' (rival)', ' (concurrent)') : '')),
          h('span', null, money(l.rev))));
        const costs = r.cogs + r.rent + r.wages + r.ad;
        return h('div', { class: 'sty-card sty-report sty-pop' },
          h('b', null, T('Day ', 'Dag ') + r.day + ': ' + WEATHER[r.w].emoji + ' ' + WEATHER[r.w].name + (r.ev ? ' · ' + EVENTS[r.ev].emoji + ' ' + EVENTS[r.ev].name : '')),
          rows,
          h('div', { class: 'ln' }, h('span', null, T('Ingredients, rent, wages', 'Inkoop, huur, lonen') + (r.ad ? T(', ads', ', reclame') : '')), h('span', null, money(-costs))),
          r.fine ? h('div', { class: 'ln' }, h('span', null, '📋 ' + T('Fine from the inspector', 'Boete van de keuringsdienst')), h('span', null, money(-r.fine))) : null,
          r.fee ? h('div', { class: 'ln' }, h('span', null, '📦 ' + T('Supplier deal', 'Aanbieding leverancier')), h('span', null, money(-r.fee))) : null,
          h('div', { class: 'ln tot' }, h('span', null, T('Profit', 'Winst')), h('span', { class: r.profit >= 0 ? 'sty-up' : 'sty-down' }, (r.profit >= 0 ? '+' : '') + money(r.profit))),
          r.sp === 'inspect' && r.clean ? h('div', { class: 'sty-up' }, T('The inspector was impressed.', 'De keuringsdienst was onder de indruk.')) : null,
          r.served < 0.7 ? h('div', { class: 'sty-down' }, T('Long queues: many people left without a snack.', 'Lange rijen: veel mensen gingen weg zonder snack.')) : null,
          r.dRep ? h('div', { class: r.dRep > 0 ? 'sty-up' : 'sty-down' }, (r.dRep > 0 ? T('Reputation up', 'Naam omhoog') : T('Reputation down', 'Naam omlaag'))) : null);
      }

      function shop(i) {
        const p = PRODUCTS[i];
        const n = s.stands[i] || 0;
        const d = G.sched[s.day - 1];
        const cost = standCost(p, n);
        const can = s.cash >= cost && !over;
        const buy = ctx.btn((n ? T('Stand +1 · ', 'Kraam +1 · ') : T('Open · ', 'Openen · ')) + money(cost), () => {
          if (s.cash < cost || over) return;
          s.cash -= cost; s.stands[i] = n + 1;
          ctx.sfx.good(); ctx.vibrate(10);
          live.textContent = T(`New stand: ${p.name}.`, `Nieuwe kraam: ${p.name}.`);
          save(); render(); focusKey('buy' + i);
        }, n ? '' : 'primary');
        buy.disabled = !can;
        buy.dataset.k = 'buy' + i;
        const last = G.last && G.last.lines.find((l) => l.i === i);
        const rivalHere = d && d.sp === 'rival' && rivalTarget(s) === i;
        const cap = capacity(n, s.staff, k.cap * eff.cap);
        const kids = [
          h('div', { class: 'sty-head' }, h('div', { class: 'sty-em', 'aria-hidden': 'true' }, p.emoji),
            h('div', null, h('b', null, p.name),
              h('span', null, n ? T(`${n} ${n === 1 ? 'stand' : 'stands'} · up to ${cap} a day`, `${n} ${n === 1 ? 'kraam' : 'kramen'} · tot ${cap} per dag`)
                : T('Not open yet', 'Nog niet open')))),
        ];
        if (rivalHere) kids.push(h('div', { class: 'sty-down' }, '🏪 ' + T('A rival opened next door. Cheap keeps most customers.', 'Er zit een concurrent naast je. Goedkoop houdt de meeste klanten.')));
        if (n) {
          if (last) {
            const short = last.sold < last.demand;
            kids.push(h('div', null,
              h('div', { class: 'sty-meter' + (short ? ' short' : ''), role: 'img', 'aria-label': T(`Yesterday ${last.sold} of ${last.demand} customers served`, `Gisteren ${last.sold} van ${last.demand} klanten geholpen`) },
                h('i', { style: { width: Math.round(last.sold / Math.max(1, last.demand) * 100) + '%' } })),
              h('div', { class: 'sty-last' }, h('span', null, T('Yesterday ', 'Gisteren ') + last.sold + '/' + last.demand + (short ? T(' (queue!)', ' (rij!)') : '')), h('span', null, money(last.rev)))));
          }
          const seg = ctx.seg(PRICE.map((pr, j) => [j, euro(Math.round(p.price * pr[0] * 100) / 100)]), s.price[i], (v) => { s.price[i] = v; save(); ctx.sfx.tap(); if (rivalHere) render(); });
          seg.setAttribute('aria-label', T(`Price for ${p.name}: cheap, fair or pricey`, `Prijs voor ${p.name}: goedkoop, normaal of duur`));
          kids.push(h('div', { class: 'sty-row' }, seg));
        } else {
          kids.push(h('div', { class: 'sty-last' }, h('span', null, T(`Sells for ${euro(p.price)}, costs ${euro(p.cost)} to make, rent ${euro(p.rent)} a day`, `Verkoop ${euro(p.price)}, inkoop ${euro(p.cost)}, huur ${euro(p.rent)} per dag`))));
        }
        kids.push(h('div', { class: 'sty-row' }, buy));
        return h('div', { class: 'sty-shop' + (n ? '' : ' locked') + (d && d.ev === 'craze' && d.evp === i ? ' craze' : '') + (rivalHere ? ' rival' : '') }, kids);
      }

      /** Today's choice: the inspector or a supplier deal. */
      function special() {
        const d = G.sched[s.day - 1];
        if (!d || over) return null;
        if (d.sp === 'inspect') {
          const fine = FINE * totalStands(s);
          return h('div', { class: 'sty-card sty-sp' },
            h('b', null, '📋 ' + T('The health inspector comes today', 'De keuringsdienst komt vandaag')),
            h('span', null, T(`Without a deep clean you pay a ${money(fine)} fine and lose reputation. Cleaning costs 20% of your customers today.`, `Zonder grote schoonmaak betaal je ${money(fine)} boete en zakt je naam. Schoonmaken kost vandaag 20% van je klanten.`)),
            ctx.toggle(T('Deep clean before opening', 'Grote schoonmaak voor opening'), !!s.clean, (v) => { s.clean = v; save(); ctx.sfx.tap(); }));
        }
        if (d.sp === 'deal') {
          const fee = dealCost(s.day);
          return h('div', { class: 'sty-card sty-sp' },
            h('b', null, '📦 ' + T('A supplier makes you an offer', 'Een leverancier doet je een aanbod')),
            h('span', null, T(`Pay ${money(fee)} today and your ingredients cost half for ${DEAL_DAYS} days.`, `Betaal vandaag ${money(fee)} en je inkoop kost ${DEAL_DAYS} dagen de helft.`)),
            ctx.toggle(T('Accept the deal · ', 'Aanbod aannemen · ') + money(fee), !!s.takeDeal, (v) => {
              if (v && s.cash < fee + (s.ad ? adPrice(s.day, eff) : 0)) { ctx.toast(T('Not enough cash', 'Niet genoeg geld')); render(); return; }
              s.takeDeal = v; save(); ctx.sfx.tap(); paintCash();
            }));
        }
        if (s.deal > 0) return h('div', { class: 'sty-card sty-sp' }, h('span', null, '📦 ' + T(`Cheap ingredients: ${s.deal} more ${s.deal === 1 ? 'day' : 'days'}`, `Goedkope inkoop: nog ${s.deal} ${s.deal === 1 ? 'dag' : 'dagen'}`)));
        return null;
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
        const ac = adPrice(s.day, eff);
        const boost = Math.round((eff.ad - 1) * 100);
        const ad = ctx.toggle(T('Advertise today · ', 'Reclame vandaag · ') + money(ac), s.ad, (v) => {
          if (v && s.cash < ac + (s.takeDeal ? dealCost(s.day) : 0)) { ctx.toast(T('Not enough cash', 'Niet genoeg geld')); render(); return; }
          s.ad = v; save(); ctx.sfx.tap(); paintCash();
        });
        return h('div', { class: 'sty-team' },
          h('div', { class: 'sty-card' }, h('b', null, '🧑‍🍳 ' + T('Staff: ', 'Personeel: ') + s.staff + '/' + STAFF_MAX),
            h('span', null, T(`+25% per stand each · €${WAGE} a day each`, `+25% per kraam elk · €${WAGE} per dag elk`)), hire),
          h('div', { class: 'sty-card' }, h('b', null, '📣 ' + T('Advertising', 'Reclame')), h('span', null, T(`+${boost}% customers for one day`, `+${boost}% klanten voor één dag`)), ad));
      }

      /** Progress to the goal: cash, or for a level its own goal. */
      function progress() {
        if (L && L.win[0] !== 'cash') {
          const [kind, v] = L.win;
          const f = kind === 'stands' ? totalStands(s) / v : kind === 'rep' ? (s.rep - 0.6) / (v - 0.6) : (s.best || 0) / v;
          return { f: Math.max(0, Math.min(1, f)), text: L.goal };
        }
        return { f: Math.max(0, Math.min(1, s.cash / goal)), text: T('Goal: ', 'Doel: ') + money(goal) + T(' by the end of day ', ' aan het eind van dag ') + DAYS };
      }
      function goalBar() {
        const pr = progress();
        return h('div', { class: 'sty-card', style: { display: 'grid', gap: '6px' } },
          h('div', { class: 'sty-last' }, h('span', null, pr.text), h('span', null, Math.round(pr.f * 100) + '%')),
          h('div', { class: 'sty-goal' + (pr.f >= 1 ? ' done' : ''), role: 'img', 'aria-label': Math.round(pr.f * 100) + '%' }, h('i', { style: { width: pr.f * 100 + '%' } })));
      }
      const banner = () => C ? h('div', { class: 'sty-card sty-banner' },
        h('b', null, T(`Career · season ${C.season}`, `Carrière · seizoen ${C.season}`)),
        h('span', null, career.theme(C.season).emoji + ' ' + career.theme(C.season).name + ' · ' + T('goal ', 'doel ') + money(goal))) : null;

      const go = h('button', { class: 'btn primary sty-go', onclick: () => openDay() });
      const pending = () => (s.ad ? adPrice(s.day, eff) : 0) + (s.takeDeal ? dealCost(s.day) : 0);
      function paintCash() {
        bar.set('cash', money(s.cash - pending()));
        bar.set('day', Math.min(s.day, DAYS) + '/' + DAYS);
        bar.set('rep', stars(s.rep));
      }
      function render() {
        paintCash();
        go.textContent = (s.day === DAYS ? T('Open for the last day', 'Open voor de laatste dag') : T('Open for day ', 'Open voor dag ') + s.day) + ' →';
        go.disabled = over;
        main.replaceChildren(...[
          banner(),
          h('div', { class: 'sty-fc' }, dayCard(s.day, true), s.day + 1 <= DAYS ? dayCard(s.day + 1) : null, s.day + 2 <= DAYS ? dayCard(s.day + 2) : null),
          G.last ? report(G.last) : null,
          special(),
          h('div', { class: 'sty-shops' }, avail.map(shop)),
          team(),
          goalBar(),
          go,
          canCareer && !isCareer ? h('div', { class: 'sty-card sty-cta' },
            h('b', null, '🏆 ' + T('Career', 'Carrière')),
            h('span', null, T('Play season after season, earn stars for upgrades and unlock new snacks.', 'Speel seizoen na seizoen, verdien sterren voor verbeteringen en ontdek nieuwe snacks.')),
            ctx.btn(T('Go to your career', 'Naar je carrière'), () => { ctx.setSetting('mode', 'career'); ctx.restart(); })) : null].filter(Boolean));
      }
      const focusKey = (key) => { const el = main.querySelector('[data-k="' + key + '"]'); (el && !el.disabled ? el : go).focus({ preventScroll: true }); };
      function save() {
        if (over) return;
        if (C) rec.set('career', C); else ctx.save(G);
      }

      function openDay() {
        if (over || ctx.finished) return;
        if (s.ad && s.cash < adPrice(s.day, eff)) s.ad = false;
        if (s.takeDeal && s.cash < dealCost(s.day) + (s.ad ? adPrice(s.day, eff) : 0)) s.takeDeal = false;
        const r = playDay(s, G.sched, diff, k, eff);
        r.lines.forEach((l) => { s.sold[l.i] = (s.sold[l.i] || 0) + l.sold; });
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
        const score = Math.max(0, Math.round(s.cash));
        const linesSold = s.sold.filter((x) => x > 0).length;
        const stands = totalStands(s);
        const data = { lines: linesSold, bestDay: s.best, rep: s.rep, stands };
        let win, title, text;
        const prev = ctx.best(bestKey) || 0;
        ctx.setBest(bestKey, score, 'max');
        if (C) {
          const out = career.end(C, score, broke);
          rec.set('career', C);
          Object.assign(data, { career: out.season, earned: C.earned, maxed: career.maxed(C) });
          win = out.win;
          title = broke ? T('Bankrupt', 'Failliet') : win ? T(`Season ${out.season} done!`, `Seizoen ${out.season} gehaald!`) : T(`Season ${out.season} over`, `Seizoen ${out.season} voorbij`);
          text = (broke ? T(`On day ${s.day - 1} your cash went below zero.`, `Op dag ${s.day - 1} zakte je kas onder nul.`)
            : T(`You ended season ${out.season} with ${money(score)} (goal ${money(out.goal)}).`, `Je sloot seizoen ${out.season} af met ${money(score)} (doel ${money(out.goal)}).`))
            + ' ' + T(`You earned ${out.stars} ★ for upgrades.`, `Je verdiende ${out.stars} ★ voor verbeteringen.`);
        } else if (L) {
          ctx.clearSave();
          win = levelWin(L, { cash: score, broke, stands, rep: s.rep, bestDay: s.best });
          title = broke ? T('Bankrupt', 'Failliet') : win ? T('Goal reached', 'Doel gehaald') : T('Not quite', 'Net niet');
          text = broke ? T(`On day ${s.day - 1} your cash went below zero.`, `Op dag ${s.day - 1} zakte je kas onder nul.`) : L.goal + ' · ' + T('you ended with ', 'je eindigde met ') + money(score);
        } else {
          ctx.clearSave();
          win = !broke && score >= goal;
          title = broke ? T('Bankrupt', 'Failliet') : win ? (score > prev && prev ? T('New record', 'Nieuw record') : T('Snack empire!', 'Snackimperium!')) : T('Season over', 'Seizoen voorbij');
          text = broke ? T(`On day ${s.day - 1} your cash went below zero.`, `Op dag ${s.day - 1} zakte je kas onder nul.`)
            : T(`You ended the season with ${money(score)} (goal ${money(goal)}).`, `Je sloot het seizoen af met ${money(score)} (doel ${money(goal)}).`);
        }
        ctx.timeout(() => ctx.finish({
          win, score, data, title, text,
          stats: [[T('Cash', 'Kas'), money(score)], [T('Stands', 'Kramen'), stands], [T('Best day', 'Beste dag'), money(s.best)], [T('Reputation', 'Naam'), stars(s.rep)]],
          shareGrid: [G.sched.slice(0, Math.min(DAYS, 20)).map((d) => WEATHER[d.w].emoji).join(''), PRODUCTS.map((p, i) => s.stands[i] ? p.emoji + '×' + s.stands[i] : '').join(' ').trim()],
        }), 700);
      }

      ctx.keys((e) => {
        if ((e.key === 'o' || e.key === 'O') && !e.repeat && !over) { e.preventDefault(); openDay(); }
      });
      render();
      // for tests: the running season
      root.sty = { get G() { return G; }, get career() { return C; }, level: L, openDay, render };
    },
  });
})(window.App);
