/* Seeded random. All randomness in games goes through ctx.rng, so the same seed
   gives the same puzzle. The daily challenge and duels rely on this. */
(function (App) {
  'use strict';

  /** Fast 32-bit hash of a string (FNV-1a). */
  App.hash = function (str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  };

  /** Creates an rng object (mulberry32) with the same helpers as App.rand/pick/shuffle. */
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

  /** Local date as YYYY-MM-DD. */
  App.today = (d) => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  /** Day number since Playdeck launched (for "Moorddoku #142"). */
  App.dayNumber = (d) => Math.floor((Date.parse(App.today(d)) - Date.parse('2026-12-01')) / 864e5) + 1;
  /** Seeds use the old id and the old name 'speelkamer' as salt: changing either would change every puzzle. */
  App.dailySeed = (gameId, date) => App.hash('speelkamer:' + App.legacy.seedId(gameId) + ':' + (date || App.today()));
})(window.App);
