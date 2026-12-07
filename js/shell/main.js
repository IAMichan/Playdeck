/* Main: router, PWA-installatie, service worker en opstarten. */
(function (App) {
  'use strict';
  const S = App.shell;
  const root = document.getElementById('app');

  /* ---------- PWA ---------- */
  let deferred = null;
  S.pwa = {
    canInstall: () => !!deferred,
    async install() { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; S.render(); },
  };
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; S.render(); });
  window.addEventListener('appinstalled', () => { deferred = null; App.toast('Playdeck is geïnstalleerd'); S.render(); });

  /* ---------- router ----------
     #/ home · #/<id> spel · #/<id>/levels · #/<id>/level/<n> · #/daily[/<id>] · #/duel/<code> · #/profile · #/friends[/<code>]
     #/party · #/nearby[/<id>] · #/online[/<id>] · #/join/<code> · #/beurten[/nieuw[/<id>]|/doe-mee/<code>] · #/beurt/<id>
     #/welkom (welkomstpagina, zie welkom.js) */
  const TITLES = { daily: 'Dagelijks', duel: 'Duel', profile: 'Profiel', friends: 'Vrienden', party: 'Spelavond', nearby: 'Dichtbij', online: 'Online', join: 'Online', beurten: 'Op je gemak', beurt: 'Op je gemak' };
  S.go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };
  function route() {
    const path = location.hash.replace(/^#\/?/, '');
    const [head, ...rest] = path.split('/');
    const param = rest.join('/') || null;
    S.unmount();
    S.lobbyCleanup && S.lobbyCleanup();
    S.turnsCleanup && S.turnsCleanup();
    if (head === 'welkom') { S.welkom.show(); root.replaceChildren(S.topbar(null), S.renderHome()); return; }
    // de welkomstpagina blijft staan bij het openen zonder hash; elke andere route gaat naar de app
    if (!(S.welkom.active() && path === '')) S.welkom.hide();
    const game = App.byId[head];
    const screen = head === 'friends' && param ? S.screens.friendlink : S.screens[head];
    document.title = (game ? game.name : TITLES[head] || '') + (game || TITLES[head] ? ' · ' : '') + 'Playdeck';
    try {
      if (game && rest[0] === 'levels' && App.levels.has(game)) S.screens.levels(root, game);
      else if (game && rest[0] === 'level' && App.levels.has(game)) {
        const n = Math.max(1, Math.min(game.levels.count, parseInt(rest[1], 10) || 1));
        if (n > App.levels.unlocked(game)) { App.toast('Dit level is nog op slot'); S.go('#/' + game.id + '/levels'); }
        else S.mount(game, root, App.levels.session(game, n));
      } else if (game) S.mount(game, root);
      else if (screen && TITLES[head]) screen(root, param);
      else root.replaceChildren(S.topbar(null), S.renderHome());
    } catch (e) {
      console.error('[Playdeck] scherm ' + head + ' faalde', e);
      root.replaceChildren(S.topbar(null), S.renderHome());
    }
  }
  /** Herteken het startscherm (doet niets als er een spel open is). */
  S.render = function () {
    if (S.current() || !/^#?\/?$/.test(location.hash)) return;
    const y = scrollY;
    root.replaceChildren(S.topbar(null), S.renderHome());
    window.scrollTo(0, y);
  };
  App.go = S.go;

  window.addEventListener('hashchange', route);
  window.addEventListener('online', S.render);
  window.addEventListener('offline', S.render);
  window.addEventListener('scroll', () => { document.querySelectorAll('.topbar').forEach((t) => t.classList.toggle('scrolled', scrollY > 4)); }, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (e.key === '/' && !S.current() && !S.welkom.active() && document.activeElement.tagName !== 'INPUT') {
      e.preventDefault();
      const i = document.querySelector('.search input');
      if (i) i.focus();
    }
  });

  /* ---------- start ---------- */
  S.theme.apply();
  App.ready.then(route);

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then((reg) => {
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          nw && nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) App.toast('Nieuwe versie geladen. Herstart de app om bij te werken.', 4000);
          });
        });
      }).catch((e) => console.warn('[Playdeck] service worker niet geregistreerd', e));
    });
  }
})(window.App);
