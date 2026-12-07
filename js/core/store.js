/* Storage: everything in localStorage under the prefix "speelkamer:" (the old name; do not change it, or existing progress is lost).
   Every change goes through App.store.onChange(key), so the cloud sync (js/core/cloud.js) knows what changed. */
(function (App) {
  'use strict';
  /* ---------- storage ---------- */
  const P = 'speelkamer:'; // old name, on purpose: existing progress stays readable
  const changed = (k) => { if (App.store.onChange) try { App.store.onChange(k); } catch (e) {} };
  App.store = {
    PREFIX: P,
    onChange: null,
    get(k, d) {
      try {
        const v = localStorage.getItem(P + k);
        return v == null ? d : JSON.parse(v);
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(P + k, JSON.stringify(v));
      } catch (e) {}
      changed(k);
    },
    del(k) {
      try {
        localStorage.removeItem(P + k);
      } catch (e) {}
      changed(k);
    },
    /** All keys (without prefix), optionally only those with a given start. */
    keys(start) {
      try {
        return Object.keys(localStorage).filter((k) => k.startsWith(P + (start || ''))).map((k) => k.slice(P.length));
      } catch (e) {
        return [];
      }
    },
    clearAll() {
      App.store.keys().forEach((k) => App.store.del(k));
    },
  };

})(window.App);
