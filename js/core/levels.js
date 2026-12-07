/* Levels: een reeks vaste, steeds moeilijkere opdrachten per spel, met sterren en ontgrendelen.

   Een spel doet mee door in App.register({...}) het veld `levels` mee te geven:
     levels: {
       count: 60,                                   // aantal levels
       get(n) → {                                   // n = 1..count, moet voor dezelfde n altijd hetzelfde geven
         options: { level: 'hard', ... },           // vaste opties (zoals bij de dagelijkse uitdaging, via ctx.option)
         goal?: 'Los op binnen 3 minuten',          // korte opdracht, getoond in de balk en op de kaart
         pass?(res) → boolean,                      // gehaald? (standaard: res.win). res = { win, score, hints, draw, data }
                                                    // data = wat het spel als ctx.finish({ data }) meegaf
         stars?: [een, twee, drie] | (res) → 0..3,  // drempels voor res.score in de richting van game.score.better
       },
       worlds?: [['Begin', 1], ['Gevorderd', 21]],  // optionele hoofdstukken op de levelkaart
     }
   Het spel krijgt in een level ctx.mode === 'level', ctx.session.level = n en een vaste ctx.rng (seed per level),
   en rondt af met de gewone ctx.finish({ win, score, hints }). De shell regelt sterren, ontgrendelen en XP. */
(function (App) {
  'use strict';
  const P = App.profile;
  const key = (id) => 'lv:' + id;

  function cfg(game, n) {
    try { return Object.assign({ options: {} }, game.levels.get(n) || {}); } catch (e) { console.error('[Speelkamer] levels.get faalde', game.id, n, e); return { options: {} }; }
  }
  function stars(game, c, res) {
    const pass = c.pass ? !!safe(() => c.pass(res)) : !!res.win;
    if (!pass) return 0;
    if (typeof c.stars === 'function') return Math.max(1, Math.min(3, safe(() => c.stars(res)) | 0));
    if (Array.isArray(c.stars) && res.score != null && game.score) {
      const min = game.score.better === 'min';
      return Math.max(1, c.stars.filter((t) => (min ? res.score <= t : res.score >= t)).length);
    }
    return res.hints ? 2 : 3;
  }
  function safe(fn) { try { return fn(); } catch (e) { return null; } }

  App.levels = {
    has: (game) => !!(game && game.levels && game.levels.count > 0 && typeof game.levels.get === 'function'),
    cfg,
    /** { n: sterren } van het actieve profiel. */
    data: (id) => P.get(key(id), {}),
    starsOf: (id, n) => App.levels.data(id)[n] || 0,
    /** Hoogste speelbare level: één na het hoogst gehaalde. */
    unlocked(game) {
      const d = App.levels.data(game.id);
      let top = 0;
      Object.keys(d).forEach((n) => { if (d[n] > 0) top = Math.max(top, +n); });
      return Math.min(game.levels.count, top + 1);
    },
    totals(game) {
      const d = App.levels.data(game.id);
      const passed = Object.values(d).filter((s) => s > 0).length;
      const st = Object.values(d).reduce((a, b) => a + b, 0);
      const three = Object.values(d).filter((s) => s >= 3).length;
      return { passed, stars: st, three, count: game.levels.count };
    },
    totalsAll() {
      return App.games.filter(App.levels.has).reduce((acc, g) => { const t = App.levels.totals(g); acc.passed += t.passed; acc.stars += t.stars; acc.three += t.three; return acc; }, { passed: 0, stars: 0, three: 0 });
    },
    /** Sessie om level n te spelen (vaste seed en opties). */
    session(game, n) {
      const c = cfg(game, n);
      return { mode: 'level', level: n, seed: App.hash('speelkamer:level:' + game.id + ':' + n), options: c.options || {}, goal: c.goal || '' };
    },
    /** Beoordeelt een afgerond level en bewaart de beste score. Geeft { stars, prev, newStars, pass, next } terug. */
    grade(game, n, res) {
      const c = cfg(game, n), s = stars(game, c, res);
      const d = App.levels.data(game.id), prev = d[n] || 0;
      if (s > prev) { d[n] = s; P.set(key(game.id), d); }
      return { stars: s, prev, newStars: Math.max(0, s - prev), pass: s > 0, next: n < game.levels.count ? n + 1 : null, goal: c.goal };
    },
  };
})(window.App);
