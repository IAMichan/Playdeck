/* Main: router, PWA install, service worker and startup. */
(function (App) {
  'use strict';
  const T = App.T;
  const S = App.shell;
  const root = document.getElementById('app');

  /* ---------- PWA ---------- */
  let deferred = null;
  S.pwa = {
    canInstall: () => !!deferred,
    async install() { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; S.render(); },
  };
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; S.render(); });
  window.addEventListener('appinstalled', () => { deferred = null; App.toast(T('Playdeck is installed', 'Playdeck is geïnstalleerd')); S.render(); });

  /* ---------- router ----------
     #/ home · #/<id> game · #/<id>/levels · #/<id>/level/<n> · #/daily[/<id>] · #/duel/<code> · #/profile · #/friends[/<code>]
     #/party · #/nearby[/<id>] · #/online[/<id>] · #/join/<code> · #/turns[/new[/<id>]|/join/<code>] · #/turn/<id>
     #/welcome (welcome page, see welcome.js) */
  const TITLES = { daily: T('Daily', 'Dagelijks'), duel: 'Duel', profile: T('Profile', 'Profiel'), friends: T('Friends', 'Vrienden'), party: T('Game night', 'Spelavond'), nearby: T('Nearby', 'Dichtbij'), online: 'Online', join: 'Online', turns: T('At your pace', 'Op je gemak'), turn: T('At your pace', 'Op je gemak') };
  S.go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };
  function route() {
    const old = App.legacy.route(location.hash); // links with old Dutch ids keep working
    if (old) history.replaceState(null, '', location.pathname + location.search + old);
    const path = location.hash.replace(/^#\/?/, '');
    const [head, ...rest] = path.split('/');
    const param = rest.join('/') || null;
    S.unmount();
    S.lobbyCleanup && S.lobbyCleanup();
    S.turnsCleanup && S.turnsCleanup();
    if (head === 'welcome') { S.welcome.show(); root.replaceChildren(S.topbar(null), S.renderHome()); return; }
    // the welcome page stays when opened without a hash; every other route goes to the app
    if (!(S.welcome.active() && path === '')) S.welcome.hide();
    const game = App.byId[head];
    const screen = head === 'friends' && param ? S.screens.friendlink : S.screens[head];
    document.title = (game ? game.name : TITLES[head] || '') + (game || TITLES[head] ? ' · ' : '') + 'Playdeck';
    try {
      if (game && rest[0] === 'levels' && App.levels.has(game)) S.screens.levels(root, game);
      else if (game && rest[0] === 'level' && App.levels.has(game)) {
        const n = Math.max(1, Math.min(game.levels.count, parseInt(rest[1], 10) || 1));
        if (n > App.levels.unlocked(game)) { App.toast(T('This level is still locked', 'Dit level is nog op slot')); S.go('#/' + game.id + '/levels'); }
        else S.mount(game, root, App.levels.session(game, n));
      } else if (game) S.mount(game, root);
      else if (screen && TITLES[head]) screen(root, param);
      else root.replaceChildren(S.topbar(null), S.renderHome());
    } catch (e) {
      console.error('[Playdeck] screen ' + head + ' failed', e);
      root.replaceChildren(S.topbar(null), S.renderHome());
    }
  }
  /** Redraw the home screen (does nothing while a game is open). */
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
    if (e.key === '/' && !S.current() && !S.welcome.active() && document.activeElement.tagName !== 'INPUT') {
      e.preventDefault();
      const i = document.querySelector('.search input');
      if (i) i.focus();
    }
  });

  /* ---------- start ---------- */
  S.theme.apply();
  App.ready.then(route);

  /* ---------- offline: is everything on this device? ----------
     ask('status') or ask('repair') (fetches what is missing) → Promise<{ total, missing: [urls] }>,
     or null without a service worker. Every start quietly fills any gaps while there is a connection,
     and asks the browser to keep the files (otherwise it may clear them when space runs low). */
  App.offline = {
    supported: () => 'serviceWorker' in navigator && location.protocol !== 'file:',
    async ask(kind) {
      if (!App.offline.supported()) return null;
      const reg = await navigator.serviceWorker.ready;
      const sw = reg.active;
      if (!sw) return null;
      return await new Promise((resolve) => {
        const ch = new MessageChannel();
        const t = setTimeout(() => resolve(null), kind === 'repair' ? 120000 : 10000);
        ch.port1.onmessage = (e) => { clearTimeout(t); resolve(e.data); };
        sw.postMessage({ offline: kind || 'status' }, [ch.port2]);
      });
    },
  };

  if (App.offline.supported()) {
    navigator.serviceWorker.ready.then(() => {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      if (navigator.onLine) setTimeout(() => App.offline.ask('repair').catch(() => {}), 4000);
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then((reg) => {
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          nw && nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) App.toast(T('New version loaded. Reload to update.', 'Nieuwe versie geladen. Herlaad om bij te werken.'), Infinity, { label: T('Reload', 'Herladen'), run: () => location.reload() });
          });
        });
      }).catch((e) => console.warn('[Playdeck] service worker not registered', e));
    });
  }
})(window.App);
