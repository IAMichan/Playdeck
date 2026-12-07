/* Storage: everything in localStorage under the prefix "speelkamer:" (the old name; do not change it, or existing progress is lost). */
(function (App) {
  'use strict';
  /* ---------- storage ---------- */
  const P = 'speelkamer:'; // old name, on purpose: existing progress stays readable
  App.store = {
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
    },
    del(k) {
      try {
        localStorage.removeItem(P + k);
      } catch (e) {}
    },
    clearAll() {
      Object.keys(localStorage).filter((k) => k.startsWith(P)).forEach((k) => localStorage.removeItem(k));
    },
  };

})(window.App);
