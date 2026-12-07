/* Storage: everything in localStorage under the prefix "playdeck:" (data under the old prefix is migrated by js/core/legacy.js). */
(function (App) {
  'use strict';
  /* ---------- storage ---------- */
  const P = App.legacy.PREFIX;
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
