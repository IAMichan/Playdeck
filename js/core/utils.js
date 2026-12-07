/* Small, pure helper functions (random, time, numbers). */
(function (App) {
  'use strict';
  /* ---------- utils ---------- */
  App.rand = (n) => Math.floor(Math.random() * n);
  App.pick = (a) => a[Math.floor(Math.random() * a.length)];
  App.range = (n) => Array.from({ length: n }, (_, i) => i);
  App.shuffle = function (a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  App.seeded = function (seed) {
    let s = seed >>> 0 || 1;
    return function () {
      s += 0x6d2b79f5;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  App.fmtTime = function (sec) {
    sec = Math.max(0, Math.floor(sec));
    const m = Math.floor(sec / 60), s = sec % 60;
    if (m >= 60) return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    return m + ':' + String(s).padStart(2, '0');
  };
  App.fmtNum = (n) => Number(n).toLocaleString(App.locale);
  App.cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

})(window.App);
