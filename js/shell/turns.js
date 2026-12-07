/* Op je gemak: beurtspellen die je elk op je eigen moment speelt, met een melding als je aan zet bent.
   - #/beurten                    overzicht: jouw beurt, wachten op de ander, uitnodigingen, afgelopen
   - #/beurten/nieuw[/<spel>]     nieuw potje tegen een vriend of met een uitnodigingslink
   - #/beurten/doe-mee/<code>     meedoen via een gedeelde link
   - #/beurt/<id>                 een potje spelen
   De server (sk_async_*) bewaart alleen de zetten; de bordspelmotor (js/core/turnbased.js) speelt ze af.
   Meldingen: in de app (startscherm, toast), als systeemmelding zolang de app op de achtergrond open is,
   en via periodieke achtergrondsynchronisatie (sw.js) waar de browser dat ondersteunt. */
(function (App) {
  'use strict';
  const { h, icon, store } = App;
  const S = App.shell;
  let live = null; // het open potje: { id, m, timer, ... }

  const asyncGames = () => App.games.filter((g) => g.async);
  const link = (code) => location.origin + location.pathname + '#/beurten/doe-mee/' + code;
  const err = (e) => App.toast(/too many/.test(e && e.message) ? 'Je hebt al 50 lopende potjes' : /unknown/.test(e && e.message) ? 'Onbekende vriendcode' : /own code/.test(e && e.message) ? 'Dat is je eigen code' : 'Geen verbinding met de server');
  const ago = (t) => {
    const m = (Date.now() - Date.parse(t)) / 60000;
    return m < 1 ? 'zojuist' : m < 60 ? Math.round(m) + ' min geleden' : m < 1440 ? Math.round(m / 60) + ' uur geleden' : Math.round(m / 1440) + (m < 2880 ? ' dag geleden' : ' dagen geleden');
  };
  const opp = (r) => r.players[1 - r.seat] || null;

  S.turnsCleanup = function () {
    if (!live) return;
    clearTimeout(live.timer);
    document.removeEventListener('visibilitychange', live.wake);
    live = null;
  };

  /* ---------- meldingen ---------- */
  const N = S.turns = {
    /** Laatst bekende inbox (uit de cache, zodat het startscherm direct kan tekenen). */
    cached: () => App.profile.get('turns:inbox', null),
    count: () => { const i = N.cached(); return (i && i.my_turn) || 0; },
    can: () => 'Notification' in window && 'serviceWorker' in navigator,
    state: () => (N.can() ? Notification.permission : 'unsupported'),
    async ask() {
      if (!N.can()) return 'unsupported';
      let p = Notification.permission;
      if (p === 'default') p = await Notification.requestPermission();
      if (p === 'granted') await N.background();
      return p;
    },
    /** Gegevens voor de service worker (die kan niet bij localStorage) en periodieke sync aanmelden. */
    async background() {
      const a = App.profile.get('online', null), c = (App.config && App.config.online) || {};
      if (!a || !a.id || !c.url || !('caches' in window)) return;
      try {
        const cache = await caches.open('sk-meta');
        const prev = await cache.match('beurten').then((r) => (r ? r.json() : {})).catch(() => ({}));
        await cache.put('beurten', new Response(JSON.stringify({ url: c.url, key: c.key, id: a.id, secret: a.secret, seen: prev.seen || {}, names: gameNames() })));
        const reg = await navigator.serviceWorker.ready;
        if (reg.periodicSync && Notification.permission === 'granted') await reg.periodicSync.register('beurten', { minInterval: 15 * 60 * 1000 }).catch(() => {});
        await N.subscribe(reg);
      } catch (e) {}
    },
    /** Web Push: dit toestel aanmelden bij de pushdienst (server/functions/beurtpush), ook voor als de app dicht is.
        Op een iPhone kan dat alleen vanuit Playdeck op het beginscherm (iOS 16.4 of nieuwer). */
    async subscribe(reg) {
      const key = ((App.config && App.config.online) || {}).vapid;
      if (!key || !reg || !reg.pushManager || Notification.permission !== 'granted' || N._subscribed) return;
      let sub = await reg.pushManager.getSubscription();
      const want = key.replace(/=+$/, '');
      const has = sub && sub.options && sub.options.applicationServerKey ? b64(sub.options.applicationServerKey) : want;
      if (sub && has !== want) { await sub.unsubscribe().catch(() => {}); sub = null; } // nieuwe serversleutel
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64(key) });
      const j = sub.toJSON();
      await App.online.rpc('sk_push_subscribe', Object.assign(await App.online.auth(), { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth }));
      N._subscribed = true;
    },
    /** iPhone of iPad in Safari (niet vanaf het beginscherm): meldingen kunnen pas na 'Zet op beginscherm'. */
    iosBrowser: () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches,
    /** Inbox ophalen; meldt nieuwe beurten (systeemmelding als de app op de achtergrond staat, anders een toast). */
    async poll() {
      if (!App.online.enabled() || !App.profile.get('online', null)) return null;
      let box;
      try { box = await App.online.async.inbox(); } catch (e) { return null; }
      const before = N.cached();
      const known = {};
      ((before && before.games) || []).forEach((g) => (known[g.id] = g.updated_at));
      App.profile.set('turns:inbox', box);
      const fresh = (box.games || []).filter((g) => known[g.id] !== g.updated_at && !(live && live.id === g.id));
      if (before && fresh.length) fresh.forEach((g) => notify(g));
      if ((before && before.my_turn) !== box.my_turn) { S.render(); badge(box.my_turn); }
      return box;
    },
  };
  function b64(buf) { let s = ''; new Uint8Array(buf).forEach((b) => (s += String.fromCharCode(b))); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64(str) { const s = str.replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(s + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0)); }
  function gameNames() { const o = {}; App.games.forEach((g) => (o[g.id] = g.name)); return o; }
  function notify(g) {
    const game = App.byId[g.game], title = 'Jij bent aan zet', body = (g.from || 'Je tegenstander') + ' heeft gezet in ' + (game ? game.name : 'een potje');
    if (document.hidden && N.state() === 'granted') {
      navigator.serviceWorker.ready.then((reg) => reg.showNotification(title, { body, tag: 'beurt-' + g.id, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: '#/beurt/' + g.id } })).catch(() => {});
      markSeen(g);
    } else if (!document.hidden) {
      App.toast(body + '. Jij bent aan zet.', 3500);
      App.sfx.good && App.sfx.good();
    }
  }
  /** De service worker hoeft een beurt die de app al meldde niet nog eens te melden. */
  function markSeen(g) {
    if (!('caches' in window)) return;
    caches.open('sk-meta').then(async (c) => {
      const r = await c.match('beurten'); if (!r) return;
      const d = await r.json(); d.seen = d.seen || {}; d.seen[g.id] = g.updated_at;
      await c.put('beurten', new Response(JSON.stringify(d)));
    }).catch(() => {});
  }
  function badge(n) { try { if (navigator.setAppBadge) n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } catch (e) {} }

  // achtergrondcontrole: elke minuut zolang de app open is, en meteen bij terugkomen
  let pollTimer = null;
  function loop() {
    clearTimeout(pollTimer);
    N.poll().finally(() => { pollTimer = setTimeout(loop, document.hidden ? 120000 : 60000); });
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loop(); });
  App.ready.then(() => { if (App.profile.get('online', null)) { loop(); if (N.state() === 'granted') N.background(); } });

  /** Kaartje om meldingen aan te zetten (alleen als dat nog kan). */
  function notifyCard() {
    const st = N.state();
    if (st === 'granted') return null;
    if (N.iosBrowser()) return h('div', { class: 'tn-card' }, S.art('bell', 'tn-art', '#F2C641'),
      h('div', null, h('b', null, 'Meldingen op je iPhone'), h('small', null, 'Tik in Safari op Deel en kies Zet op beginscherm. Open Playdeck daarna vanaf je beginscherm en zet hier meldingen aan.')));
    if (st === 'unsupported') return h('p', { class: 'pg-note' }, 'Deze browser kan geen meldingen tonen. Je ziet op het startscherm wanneer je aan zet bent. Op een iPhone werkt het als je Playdeck op je beginscherm zet.');
    if (st === 'denied') return h('p', { class: 'pg-note' }, 'Meldingen staan uit voor Playdeck. Zet ze aan in de instellingen van je browser om te horen wanneer je aan zet bent.');
    return h('div', { class: 'tn-card' }, S.art('bell', 'tn-art', '#F2C641'),
      h('div', null, h('b', null, 'Melding als je aan zet bent'), h('small', null, 'Dan hoef je niet steeds te kijken.')),
      h('button', { class: 'btn primary sm', onclick: async (e) => { const p = await N.ask(); e.target.closest('.tn-card').replaceWith(notifyCard() || h('span')); if (p === 'granted') App.toast('Meldingen staan aan'); } }, 'Zet aan'));
  }

  /* ---------- overzicht ---------- */
  function offline(root) {
    S.page(root, 'Op je gemak', null, [h('div', { class: 'empty' }, icon('clock'),
      h('p', null, navigator.onLine ? 'Online spelen is nog niet ingesteld op deze installatie.' : 'Je bent offline. Je potjes staan op de server; zodra je weer internet hebt, kun je verder.'))]);
  }

  S.screens.beurten = function (root, param) {
    if (!App.online.enabled()) return offline(root);
    const [sub, arg] = String(param || '').split('/');
    if (sub === 'nieuw') return newScreen(root, arg && App.byId[arg]);
    if (sub === 'doe-mee') return joinScreen(root, arg);
    const list = h('div', { class: 'tn-list' }, h('p', { class: 'pg-note' }, 'Laden…'));
    S.page(root, 'Op je gemak', 'Spelen wanneer het jou uitkomt', [
      h('div', { class: 'party-hero' }, S.art('clock', 'ph-art'),
        h('div', null, h('b', null, 'Om de beurt, op je eigen moment'), h('small', null, 'Doe je zet wanneer het uitkomt. De ander krijgt een melding en speelt verder wanneer het uitkomt.'))),
      h('button', { class: 'btn accent block lg', onclick: () => S.go('#/beurten/nieuw') }, icon('plus'), 'Nieuw potje'),
      notifyCard(),
      list,
    ]);
    // terug in de app: lijst verversen
    const again = () => { if (!document.hidden && location.hash.replace(/\/$/, '') === '#/beurten') S.screens.beurten(root); };
    document.removeEventListener('visibilitychange', S.turns._again || again);
    S.turns._again = again;
    document.addEventListener('visibilitychange', again);
    App.online.async.list().then((rows) => {
      const mine = rows.filter((r) => r.my_turn), wait = rows.filter((r) => r.status === 'active' && !r.my_turn),
        open = rows.filter((r) => r.status === 'open'), done = rows.filter((r) => r.status === 'done');
      App.profile.set('turns:inbox', { my_turn: mine.length, games: mine.map((r) => ({ id: r.id, game: r.game, updated_at: r.updated_at, from: (opp(r) || {}).name })) });
      badge(mine.length);
      const sec = (title, items) => (items.length ? h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, title), h('div', { class: 'tn-rows' }, items.map(row))) : null);
      list.replaceChildren(...[
        sec('Jij bent aan zet', mine), sec('Wachten op de ander', wait), sec('Uitnodigingen', open), sec('Afgelopen', done.slice(0, 10)),
      ].filter(Boolean));
      if (!rows.length) list.replaceChildren(h('p', { class: 'pg-note' }, 'Nog geen potjes. Begin er een tegen een vriend; je ziet hier wanneer je aan zet bent.'));
    }).catch((e) => list.replaceChildren(h('p', { class: 'pg-note' }, 'Kon je potjes niet laden. Controleer je verbinding.')));
  };

  function row(r) {
    const g = App.byId[r.game], o = opp(r);
    const status = r.status === 'open' ? 'Code ' + r.code + ' · wacht tot iemand meedoet'
      : r.status === 'done' ? (r.winner === -1 ? 'Gelijkspel' : r.winner === r.seat ? 'Gewonnen' : 'Verloren') + (r.resigned != null ? (r.resigned === r.seat ? ', opgegeven' : ', ' + (o ? o.name : 'de ander') + ' gaf op') : '')
      : (r.my_turn ? 'Jij bent aan zet' : (o ? o.name : 'De ander') + ' is aan zet') + ' · ' + ago(r.updated_at);
    const open = () => (r.status === 'open' ? shareInvite(g, r) : S.go('#/beurt/' + r.id));
    return h('button', { class: 'tn-row' + (r.my_turn ? ' mine' : '') + (r.status === 'done' ? ' done' : ''), onclick: open },
      g ? S.gameIcon(g, 'sm') : h('span'),
      h('div', { class: 'tn-main' }, h('b', null, (g ? g.name : r.game) + (o ? ' · ' + (o.avatar || '') + ' ' + o.name : '')), h('small', null, status)),
      r.unseen && r.status !== 'open' ? h('span', { class: 'tn-dot', 'aria-label': 'Nieuwe zet' }) : null,
      icon('arrowR', 'chev'));
  }

  function shareInvite(game, r) {
    App.modal((close) => [
      S.gameIcon(game, 'ico-game'),
      h('h2', null, 'Uitnodiging voor ' + game.name),
      h('p', { class: 'sub' }, 'Stuur deze link naar wie je wilt uitdagen. Zodra die meedoet, begin jij.'),
      h('div', { class: 'room-code' }, h('small', null, 'Code'), h('b', null, r.code)),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: () => App.online.async.resign(r.id).then(() => { close(); S.go('#/beurten'); App.toast('Uitnodiging ingetrokken'); }).catch(err) }, 'Intrekken'),
        h('button', { class: 'btn primary', onclick: () => App.share({ text: 'Speel ' + game.name + ' tegen me in Playdeck, op je eigen moment.', url: link(r.code) }) }, icon('share'), 'Deel link')),
    ]);
  }

  /* ---------- nieuw potje ---------- */
  function newScreen(root, game) {
    if (!game || !game.async) {
      return S.page(root, 'Nieuw potje', 'Kies een spel', [
        h('div', { class: 'party-games' }, asyncGames().map((g) => h('button', { class: 'party-g', onclick: () => S.go('#/beurten/nieuw/' + g.id) },
          S.gameIcon(g, 'sm'), h('div', null, h('b', null, g.name), h('small', null, g.desc)), icon('arrowR', 'chev')))),
      ], { back: () => S.go('#/beurten') });
    }
    const friends = h('div', { class: 'tn-rows' }, h('p', { class: 'pg-note' }, 'Vrienden laden…'));
    const input = h('input', { class: 'input', placeholder: 'Vriendcode, bijv. K7QX2M', maxlength: 6, style: { textTransform: 'uppercase' } });
    const options = S.gamePrefs ? S.gamePrefs(game) : {};
    async function start(code) {
      try {
        const r = await App.online.async.create(game, options, code);
        firstTime();
        if (r.status === 'open') { S.go('#/beurten'); setTimeout(() => shareInvite(game, r), 60); }
        else S.go('#/beurt/' + r.id);
      } catch (e) { err(e); }
    }
    S.page(root, 'Nieuw potje', game.name, [
      h('div', { class: 'pn-game big' }, S.gameIcon(game), h('div', null, h('b', null, game.name), h('small', null, 'Jij begint. De ander krijgt een melding.'))),
      h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, 'Tegen een vriend'), friends),
      h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, 'Met een vriendcode'),
        h('div', { class: 'g-row', style: { maxWidth: 'none' } }, input, h('button', { class: 'btn primary', onclick: () => input.value.trim().length >= 6 ? start(input.value) : App.toast('Vul een vriendcode in') }, 'Daag uit'))),
      h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, 'Of stuur een link'),
        h('button', { class: 'btn block lg', onclick: () => start('') }, icon('share'), 'Maak een uitnodigingslink')),
    ], { back: () => S.go('#/beurten/nieuw') });
    App.online.account().then(() => App.online.friends()).then((rows) => {
      const me = App.online.friendCode();
      const fr = rows.filter((f) => f.friend_code !== me);
      friends.replaceChildren(...(fr.length ? fr.map((f) => h('button', { class: 'tn-row', onclick: () => start(f.friend_code) },
        h('span', { class: 'lb-av' }, f.avatar), h('div', { class: 'tn-main' }, h('b', null, f.name), h('small', null, 'Niveau ' + f.level)), icon('arrowR', 'chev')))
        : [h('p', { class: 'pg-note' }, 'Nog geen vrienden. Gebruik een vriendcode of stuur een link.')]));
    }).catch(() => friends.replaceChildren(h('p', { class: 'pg-note' }, 'Kon vrienden niet laden.')));
  }

  /** Eerste potje: vraag of meldingen aan mogen (moet vanuit een klik, dus via een knop). */
  function firstTime() {
    if (N.state() !== 'default' || store.get('turns:asked')) { N.background(); loop(); return; }
    store.set('turns:asked', true);
    setTimeout(() => App.modal((close) => [
      S.art('bell', 'ico-art', '#F2C641'),
      h('h2', null, 'Melding als je aan zet bent?'),
      h('p', { class: 'sub' }, 'Dan zie je meteen wanneer de ander gezet heeft, ook als Playdeck op de achtergrond staat.'),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: close }, 'Niet nu'),
        h('button', { class: 'btn primary', onclick: () => { close(); N.ask().then(() => loop()); } }, 'Zet aan')),
    ]), 400);
  }

  function joinScreen(root, code) {
    S.page(root, 'Op je gemak', 'Meedoen', [h('p', { class: 'pg-note' }, 'Meedoen…')], { back: () => S.go('#/beurten') });
    App.online.async.join(code).then((r) => {
      if (!App.byId[r.game]) { App.toast('Dit spel staat niet op dit toestel. Werk de app bij.'); return S.go('#/beurten'); }
      firstTime();
      if (r.status === 'open') { App.toast('Dit is je eigen uitnodiging'); return S.go('#/beurten'); }
      S.go('#/beurt/' + r.id);
    }).catch(() => { App.toast('Deze uitnodiging bestaat niet meer'); S.go('#/beurten'); });
  }

  /* ---------- een potje ---------- */
  S.screens.beurt = function (root, id) {
    if (!App.online.enabled()) return offline(root);
    S.page(root, 'Op je gemak', null, [h('p', { class: 'pg-note' }, 'Potje laden…')], { back: () => S.go('#/beurten') });
    App.online.async.get(id, 0).then((a) => {
      const game = App.byId[a.game];
      if (!game) { App.toast('Dit spel staat niet op dit toestel. Werk de app bij.'); return S.go('#/beurten'); }
      if (location.hash !== '#/beurt/' + id) return; // intussen weggeklikt
      play(root, game, a);
    }).catch(() => { App.toast('Kon het potje niet laden'); S.go('#/beurten'); });
  };

  function play(root, game, a) {
    S.turnsCleanup();
    const L = live = { id: a.id, a, game, m: null, timer: null, queue: [], sending: false, warned: false, markDone: () => {} };
    const reload = () => { if (live === L) S.go('#/beurt/' + a.id); };
    const hooks = {
      attach(m, markDone) { L.m = m; L.markDone = markDone; schedule(1500); },
      send(mv, n, next, winner) {
        L.queue.push({ mv, n, next, winner });
        if (winner != null) L.markDone();
        flush();
      },
      rematch() {
        const o = a.players[1 - a.seat];
        if (!o || !o.friend_code) return S.go('#/beurten/nieuw/' + game.id);
        App.online.async.create(game, a.options, o.friend_code).then((r) => S.go('#/beurt/' + r.id)).catch(err);
      },
    };
    async function flush() {
      if (L.sending || !L.queue.length || live !== L) return;
      L.sending = true;
      const q = L.queue[0];
      try {
        await App.online.async.move(a.id, q.n, q.mv, q.next, q.winner);
        L.queue.shift(); L.warned = false;
        if (!L.queue.length && q.winner == null) App.toast(((a.players[1 - a.seat] || {}).name || 'De ander') + ' krijgt een melding', 1800);
      } catch (e) {
        if (/out of sync|not your turn|not active|not found/.test(e.message)) { L.queue = []; App.toast('Dit potje is intussen veranderd'); L.sending = false; return reload(); }
        if (!L.warned) { L.warned = true; App.toast('Zet nog niet verstuurd. Hij gaat zodra je weer verbinding hebt.', 3500); }
        L.sending = false;
        return void setTimeout(flush, 5000);
      }
      L.sending = false;
      flush();
      schedule(4000);
    }
    // nieuwe zetten van de ander ophalen zolang dit potje open is
    async function check() {
      if (live !== L || !L.m) return;
      if (!L.m.over && !L.queue.length) {
        try {
          const d = await App.online.async.get(a.id, L.m.played);
          if (live !== L) return;
          const before = L.m.played;
          for (const mv of d.moves || []) if (!L.m.receive(mv)) return reload();
          if (d.resigned != null && !L.m.over) L.m.resign(d.resigned);
          if (L.m.over) L.markDone();
          if (L.m.played > before && !L.m.over) { App.vibrate && App.vibrate(30); }
        } catch (e) {}
      }
      schedule();
    }
    function schedule(ms) {
      clearTimeout(L.timer);
      if (live !== L || (L.m && L.m.over)) return;
      L.timer = setTimeout(check, ms || (document.hidden ? 30000 : 5000));
    }
    L.wake = () => { if (!document.hidden) schedule(200); };
    document.addEventListener('visibilitychange', L.wake);
    S.mount(game, root, { mode: 'async', seed: a.seed, options: a.options || {}, async: a, asyncHooks: hooks, opponent: (a.players[1 - a.seat] || {}).name, opponentAvatar: (a.players[1 - a.seat] || {}).avatar });
  }

  /** Opgeven vanuit de balk boven het potje. */
  S.turns.resign = function () {
    const L = live;
    if (!L || !L.m || L.m.over) return;
    App.modal((close) => [
      S.art('flag', 'ico-art'),
      h('h2', null, 'Opgeven?'),
      h('p', { class: 'sub' }, 'Dan wint ' + ((L.a.players[1 - L.a.seat] || {}).name || 'de ander') + ' dit potje.'),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: close }, 'Verder spelen'),
        h('button', { class: 'btn primary', onclick: () => {
          close();
          App.online.async.resign(L.a.id).then(() => { L.markDone(); if (live === L) L.m.resign(L.a.seat); }).catch(err);
        } }, 'Opgeven')),
    ]);
  };
})(window.App);
// een melding aangeklikt terwijl de app al open was (als de service worker niet zelf kan navigeren)
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => {
  const url = e.data && e.data.go;
  if (typeof url === 'string' && url.startsWith(location.origin)) location.href = url;
});
