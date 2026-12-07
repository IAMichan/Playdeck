/* Loader: laadt alle spellen uit js/games/registry.js en start daarna de shell.
   Een spel dat niet laadt of het contract breekt, wordt overgeslagen: de rest blijft werken. */
(function (App) {
  'use strict';
  const list = self.SPEELKAMER_GAMES || [];

  function load(id) {
    return new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'js/games/' + id + '.js';
      s.async = false; // behoudt de volgorde uit registry.js
      s.onload = () => resolve({ id, ok: true });
      s.onerror = () => { console.error('[Speelkamer] kon js/games/' + id + '.js niet laden'); resolve({ id, ok: false }); };
      document.head.appendChild(s);
    });
  }

  App.ready = Promise.all(list.map(load)).then((results) => {
    // sorteer op registry-volgorde, ongeacht laadvolgorde
    const rank = Object.fromEntries(list.map((id, i) => [id, i]));
    App.games.sort((a, b) => (a.order ?? rank[a.id] ?? 999) - (b.order ?? rank[b.id] ?? 999));
    const missing = list.filter((id) => !App.byId[id]);
    if (missing.length) console.warn('[Speelkamer] niet geregistreerd:', missing.join(', '));
    return results;
  });
})(window.App);
