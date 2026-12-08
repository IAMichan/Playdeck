/* Storage: everything in localStorage under the prefix "playdeck:" (data under the old prefix is migrated by js/core/legacy.js).
   Every change goes through App.store.onChange(key), so the cloud sync (js/core/cloud.js) knows what changed. */
(function (App) {
  'use strict';
  /* ---------- storage ---------- */
  const P = App.legacy.PREFIX;
  const changed = (k) => { if (App.store.onChange) try { App.store.onChange(k); } catch (e) {} };
  /** localStorage is full (usually about 5 MB per site): say so once, instead of silently losing progress. */
  let warned = false;
  const full = (e) => {
    if (!e || !/quota/i.test(e.name + ' ' + e.message)) return;
    App.store.full = true;
    console.error('[Playdeck] storage is full', e);
    if (warned) return;
    warned = true;
    setTimeout(() => App.toast && App.toast(App.T('The storage on this device is full: new progress can\'t be saved. Delete a player you no longer use (Profile) or free up space on the device.', 'De opslag op dit toestel is vol: nieuwe voortgang kan niet bewaard worden. Verwijder een speler die je niet meer gebruikt (Profiel) of maak ruimte vrij op het toestel.'), 8000), 0);
  };
  App.store = {
    PREFIX: P,
    onChange: null,
    full: false,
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
      } catch (e) {
        full(e);
        return; // nothing changed: don't sync an old value as if it were new
      }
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
