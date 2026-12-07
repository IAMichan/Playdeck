/* Opslag: alles in localStorage onder het voorvoegsel "speelkamer:" (de oude naam; niet wijzigen, anders is bestaande voortgang weg).
   Elke wijziging gaat langs App.store.onChange(key), zodat de cloudsync (js/core/cloud.js) weet wat er veranderd is. */
(function (App) {
  'use strict';
  /* ---------- storage ---------- */
  const P = 'speelkamer:'; // oude naam, bewust: bestaande voortgang blijft leesbaar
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
    /** Alle sleutels (zonder voorvoegsel), eventueel alleen die met een bepaald begin. */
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
