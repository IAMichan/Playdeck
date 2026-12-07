/* Online: connection to the Playdeck server (Guard Hosting, PostgreSQL + Data API).
   Everything is optional: without a connection or configuration the app simply works offline.
   Identity: an Infaris Auth token (your own account if you are signed in, otherwise an anonymous account for this
   device, see js/core/cloud.js). Each profile is a player that belongs to that user. Per profile we store
   locally { id, secret, friend_code, owner }: with the secret another user takes over the player (sk_claim),
   for example after signing in or on a second device. No email or password needed. */
(function (App) {
  'use strict';
  const T = App.T;
  const P = App.profile;
  const cfg = () => (App.config && App.config.online) || {};

  /** Call an sk_* function. With auth: as the player (Infaris Auth token), otherwise anonymously (read only). */
  async function rpc(fn, args, auth) {
    const c = cfg();
    if (!c.url || !c.key) throw new Error('offline');
    const bearer = auth ? (await App.cloud.onlineAuth()).token : c.key;
    const res = await fetch(c.url.replace(/\/$/, '') + '/rpc/' + fn, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: c.key, Authorization: 'Bearer ' + bearer },
      body: JSON.stringify(args || {}),
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    if (!res.ok) {
      const msg = (data && (data.message || data.error)) || res.statusText;
      const err = new Error(msg); err.status = res.status;
      throw err;
    }
    return App.legacy.fromServer(data); // server data from before the rename may carry Dutch ids
  }

  /** The player of the active profile, owned by the current user: create or take it over if needed. */
  let pending = null;
  async function account() {
    const { user } = await App.cloud.onlineAuth();
    let a = P.get('online', null);
    if (a && a.id && a.owner === user) return a;
    if (pending) return pending;
    pending = (async () => {
      if (a && a.id && a.secret) {
        try {
          const r = await rpc('sk_claim', { p_id: a.id, p_secret: a.secret }, true);
          a = Object.assign({}, a, { owner: user, friend_code: r.friend_code || a.friend_code });
          P.set('online', a);
          return a;
        } catch (e) {
          if (!/unauthorized/.test(e.message)) throw e; // player no longer exists: create a new one below
        }
      }
      const p = P.active();
      a = Object.assign(await rpc('sk_register', { p_name: p.name, p_avatar: p.avatar }, true), { owner: user });
      P.set('online', a);
      return a;
    })().finally(() => { pending = null; });
    return pending;
  }
  /** Call as the player; if it now belongs to another user, take it over again first. */
  async function call(fn, args) {
    const run = async () => rpc(fn, Object.assign({ p_id: (await account()).id }, args), true);
    try { return await run(); } catch (e) {
      if (!/not owner/.test(e.message)) throw e;
      const a = P.get('online', null);
      if (a) P.set('online', Object.assign({}, a, { owner: null }));
      return run();
    }
  }

  /** Transport via the server (polling), same interface as App.net. */
  function roomTransport(room) {
    // poll fast during a round (moves then arrive within ~0.5 s), slowly afterwards;
    // even when polling fast, one player stays well below the Data API limit of 600 requests per minute
    let after = 0, alive = true, timer = null, fails = 0, busy = false, active = Date.now();
    const HOT = 250, CALM = 700, HOT_FOR = 60000;
    const t = App.net.makeTransport(async (s) => {
      active = Date.now();
      try { await call('sk_room_send', { p_room: room, p_body: JSON.parse(s) }); }
      catch (e) { App.toast(T('Move not sent, check your connection', 'Zet niet verstuurd, controleer je verbinding')); }
    });
    async function poll() {
      if (!alive || busy) return;
      busy = true; clearTimeout(timer);
      try {
        const rows = await call('sk_room_poll', { p_room: room, p_after: after });
        fails = 0;
        (rows || []).forEach((r) => {
          if (r.id > after) after = r.id;
          if (r.body) { active = Date.now(); t._receive(r.body); }
          if (r.status === 'closed' && alive) { alive = false; t._closed(); }
        });
      } catch (e) { if (++fails === 8) App.toast(T('Lost connection to the server', 'Verbinding met de server is weg')); }
      busy = false;
      if (alive) timer = setTimeout(poll, document.hidden ? 3000 : fails ? 2000 : Date.now() - active < HOT_FOR ? HOT : CALM);
    }
    // back in the app: check right away instead of waiting for the slow background timer
    const wake = () => { if (!document.hidden) { active = Date.now(); poll(); } };
    document.addEventListener('visibilitychange', wake);
    poll();
    t.close = () => { alive = false; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); call('sk_room_leave', { p_room: room }).catch(() => {}); };
    return t;
  }

  App.online = {
    enabled: () => !!(cfg().url && cfg().key && App.cloud && App.cloud.available()) && navigator.onLine,
    rpc, account, call,
    friendCode: () => (P.get('online', null) || {}).friend_code || null,

    async syncProfile() {
      if (!App.online.enabled()) return;
      const p = P.active(), lv = App.progress.levelInfo(App.progress.stats().xp);
      return call('sk_update_profile', { p_name: p.name, p_avatar: p.avatar, p_xp: lv.xp, p_level: lv.level });
    },
    async submitDaily(game, res) {
      if (!App.online.enabled()) return;
      await call('sk_submit_daily', { p_game: game.id, p_day: App.today(), p_win: !!res.win, p_score: res.score == null ? null : Math.round(res.score), p_hints: res.hints || 0 });
      App.online.syncProfile().catch(() => {});
    },
    dailyBoard: (game, day) => rpc('sk_daily_board', { p_game: game.id, p_day: day || App.today(), p_better: (game.score || {}).better || 'min', p_limit: 50 }),
    dailyCount: (game, day) => rpc('sk_daily_count', { p_game: game.id, p_day: day || App.today() }),
    friends: () => call('sk_friends', { p_day: App.today() }),
    addFriend: (code) => call('sk_add_friend', { p_code: code }),
    topPlayers: () => rpc('sk_top_players', { p_limit: 50 }),

    /** Rooms. Returns { info, transport }; info = { room, code, seed, options, host, opponent? } */
    async createRoom(game, options) {
      const info = await call('sk_room_create', { p_game: game.id, p_options: options || {}, p_public: false });
      return { info, transport: roomTransport(info.room) };
    },
    async joinRoom(code) {
      const info = await call('sk_room_join', { p_code: String(code).trim() });
      return { info, transport: roomTransport(info.room) };
    },
    async quickmatch(game, options) {
      const info = await call('sk_quickmatch', { p_game: game.id, p_options: options || {} });
      return { info, transport: roomTransport(info.room) };
    },

    /** At your pace: turn-based games each player plays whenever it suits them. The server stores the moves. */
    async: {
      /** friend = friend code, or empty for an invitation code. */
      create: (game, options, friend) => call('sk_async_create', { p_game: game.id, p_options: options || {}, p_friend: friend || '' }),
      join: (code) => call('sk_async_join', { p_code: String(code || '').trim().toUpperCase() }),
      list: () => call('sk_async_list', {}),
      get: (id, after) => call('sk_async_get', { p_game: id, p_after: after || 0 }),
      move: (id, n, move, next, winner) => call('sk_async_move', { p_game: id, p_n: n, p_move: move, p_next: next, p_winner: winner == null ? null : winner }),
      resign: (id) => call('sk_async_resign', { p_game: id }),
      /** With id and secret, without a token: so the service worker can do it too (js/shell/turns.js, sw.js). */
      async inbox() { const a = await account(); return rpc('sk_async_inbox', { p_id: a.id, p_secret: a.secret }); },
    },
  };
})(window.App);
