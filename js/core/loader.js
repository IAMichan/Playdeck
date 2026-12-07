/* Loader: loads all games from js/games/registry.js and then starts the shell.
   A game that fails to load or breaks the contract is skipped: the rest keeps working. */
(function (App) {
  'use strict';
  const list = self.PLAYDECK_GAMES || [];

  function load(id) {
    return new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'js/games/' + id + '.js';
      s.async = false; // keeps the order from registry.js
      s.onload = () => resolve({ id, ok: true });
      s.onerror = () => { console.error('[Playdeck] could not load js/games/' + id + '.js'); resolve({ id, ok: false }); };
      document.head.appendChild(s);
    });
  }

  App.ready = Promise.all(list.map(load)).then((results) => {
    // sort by registry order, regardless of load order
    const rank = Object.fromEntries(list.map((id, i) => [id, i]));
    App.games.sort((a, b) => (a.order ?? rank[a.id] ?? 999) - (b.order ?? rank[b.id] ?? 999));
    const missing = list.filter((id) => !App.byId[id]);
    if (missing.length) console.warn('[Playdeck] not registered:', missing.join(', '));
    return results;
  });
})(window.App);
