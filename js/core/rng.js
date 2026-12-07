/* Seeded random. Alle toeval in spellen loopt via ctx.rng, zodat dezelfde seed
   dezelfde puzzel geeft. Daarop draaien de dagelijkse uitdaging en duels. */
(function (App) {
  'use strict';

  /** Snelle 32-bit hash van een string (FNV-1a). */
  App.hash = function (str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  };

  /** Maakt een rng-object (mulberry32) met dezelfde helpers als App.rand/pick/shuffle. */
  App.makeRng = function (seed) {
    let s = (seed >>> 0) || 1;
    const next = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const rng = {
      seed: seed >>> 0,
      next,
      int: (n) => Math.floor(next() * n),
      chance: (p) => next() < p,
      pick: (a) => a[Math.floor(next() * a.length)],
      shuffle(a) {
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
        return a;
      },
    };
    return rng;
  };

  App.randomSeed = () => (crypto.getRandomValues ? crypto.getRandomValues(new Uint32Array(1))[0] : Math.floor(Math.random() * 2 ** 32)) >>> 0;

  /** Lokale datum als YYYY-MM-DD. */
  App.today = (d) => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  /** Volgnummer van de dag sinds de start van Speelkamer (voor "Moorddoku #142"). */
  App.dayNumber = (d) => Math.floor((Date.parse(App.today(d)) - Date.parse('2026-12-01')) / 864e5) + 1;
  App.dailySeed = (gameId, date) => App.hash('speelkamer:' + gameId + ':' + (date || App.today()));
})(window.App);
