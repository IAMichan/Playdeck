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

  /* ---------- connection ----------
     navigator.onLine only says there is a network, not that it reaches the internet: on hotel or train Wi-Fi it is
     true while every request hangs. App.link keeps what the last requests showed: up = the server answered,
     down = a request failed or took too long. App.fetch is fetch with a time limit that keeps App.link up to date. */
  const watchers = new Set();
  let up = navigator.onLine;
  const setUp = (v) => { if (v === up) return; up = v; watchers.forEach((fn) => { try { fn(up); } catch (e) {} }); };
  App.link = {
    /** Can we reach the internet as far as we know? */
    up: () => up && navigator.onLine,
    on(fn) { watchers.add(fn); return () => watchers.delete(fn); },
    ok: () => setUp(true),
    fail: () => setUp(false),
  };
  addEventListener('online', () => setUp(true));
  addEventListener('offline', () => setUp(false));
  /** fetch that gives up after ms (default 12 s, also while reading the body). A network failure or time-out throws
      an Error with .network = true and message 'timeout' or 'offline'; an HTTP error status is an answer, not a failure. */
  App.fetch = function (url, opts, ms) {
    const ctl = new AbortController();
    setTimeout(() => ctl.abort(), ms || 12000);
    return fetch(url, Object.assign({}, opts, { signal: ctl.signal })).then((res) => { App.link.ok(); return res; }, (e) => {
      App.link.fail();
      const err = new Error(e && e.name === 'AbortError' ? 'timeout' : 'offline');
      err.network = true;
      throw err;
    });
  };

})(window.App);
