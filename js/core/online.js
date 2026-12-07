/* Online: connection to the Playdeck server (Guard Hosting, PostgreSQL + Data API).
   Everything is optional: without a connection or configuration the app simply works offline.
   Accounts are anonymous: an id + secret per profile, stored locally; no email or password. */
(function (App) {
  'use strict';
  const T = App.T;
  const P = App.profile;
  const cfg = () => (App.config && App.config.online) || {};

  async function rpc(fn, args) {
    const c = cfg();
    if (!c.url || !c.key) throw new Error('offline');
    const res = await fetch(c.url.replace(/\/$/, '') + '/rpc/' + fn, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: c.key, Authorization: 'Bearer ' + c.key },
      body: JSON.stringify(args || {}),
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    if (!res.ok) {
      const msg = (data && (data.message || data.error)) || res.statusText;
      const err = new Error(msg); err.status = res.status;
      if (/unauthorized/.test(msg)) P.set('online', null); // account no longer exists: sign up again
      throw err;
    }
    return App.legacy.fromServer(data); // server data from before the rename may carry Dutch ids
  }

  async function account() {
    let a = P.get('online', null);
    if (a && a.id) return a;
    const p = P.active();
    a = await rpc('sk_register', { p_name: p.name, p_avatar: p.avatar });
    P.set('online', a);
    return a;
  }
  const auth = async () => { const a = await account(); return { p_id: a.id, p_secret: a.secret }; };

  /** Transport via the server (polling), same interface as App.net. */
  function roomTransport(room) {
    // poll fast during a round (moves then arrive within ~0.5 s), slowly afterwards;
    // even when polling fast, one player stays well below the Data API limit of 600 requests per minute
    let after = 0, alive = true, timer = null, fails = 0, busy = false, active = Date.now();
    const HOT = 250, CALM = 700, HOT_FOR = 60000;
    const t = App.net.makeTransport(async (s) => {
      active = Date.now();
      try { await rpc('sk_room_send', Object.assign(await auth(), { p_room: room, p_body: JSON.parse(s) })); }
      catch (e) { App.toast(T('Move not sent, check your connection', 'Zet niet verstuurd, controleer je verbinding')); }
    });
    async function poll() {
      if (!alive || busy) return;
      busy = true; clearTimeout(timer);
      try {
        const rows = await rpc('sk_room_poll', Object.assign(await auth(), { p_room: room, p_after: after }));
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
    t.close = () => { alive = false; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); auth().then((a) => rpc('sk_room_leave', Object.assign(a, { p_room: room }))).catch(() => {}); };
    return t;
  }

  App.online = {
    enabled: () => !!(cfg().url && cfg().key) && navigator.onLine,
    rpc, account,
    friendCode: () => (P.get('online', null) || {}).friend_code || null,

    async syncProfile() {
      if (!App.online.enabled()) return;
      const p = P.active(), lv = App.progress.levelInfo(App.progress.stats().xp);
      const r = await rpc('sk_update_profile', Object.assign(await auth(), { p_name: p.name, p_avatar: p.avatar, p_xp: lv.xp, p_level: lv.level }));
      return r;
    },
    async submitDaily(game, res) {
      if (!App.online.enabled()) return;
      await rpc('sk_submit_daily', Object.assign(await auth(), { p_game: game.id, p_day: App.today(), p_win: !!res.win, p_score: res.score == null ? null : Math.round(res.score), p_hints: res.hints || 0 }));
      App.online.syncProfile().catch(() => {});
    },
    dailyBoard: (game, day) => rpc('sk_daily_board', { p_game: game.id, p_day: day || App.today(), p_better: (game.score || {}).better || 'min', p_limit: 50 }),
    dailyCount: (game, day) => rpc('sk_daily_count', { p_game: game.id, p_day: day || App.today() }),
    async friends() { return rpc('sk_friends', Object.assign(await auth(), { p_day: App.today() })); },
    async addFriend(code) { return rpc('sk_add_friend', Object.assign(await auth(), { p_code: code })); },
    topPlayers: () => rpc('sk_top_players', { p_limit: 50 }),

    /** Rooms. Returns { info, transport }; info = { room, code, seed, options, host, opponent? } */
    async createRoom(game, options) {
      const info = await rpc('sk_room_create', Object.assign(await auth(), { p_game: game.id, p_options: options || {}, p_public: false }));
      return { info, transport: roomTransport(info.room) };
    },
    async joinRoom(code) {
      const info = await rpc('sk_room_join', Object.assign(await auth(), { p_code: String(code).trim() }));
      return { info, transport: roomTransport(info.room) };
    },
    async quickmatch(game, options) {
      const info = await rpc('sk_quickmatch', Object.assign(await auth(), { p_game: game.id, p_options: options || {} }));
      return { info, transport: roomTransport(info.room) };
    },

    /** At your pace: turn-based games each player plays whenever it suits them. The server stores the moves. */
    async: {
      /** friend = friend code, or empty for an invitation code. */
      async create(game, options, friend) { return rpc('sk_async_create', Object.assign(await auth(), { p_game: game.id, p_options: options || {}, p_friend: friend || '' })); },
      async join(code) { return rpc('sk_async_join', Object.assign(await auth(), { p_code: String(code || '').trim().toUpperCase() })); },
      async list() { return rpc('sk_async_list', await auth()); },
      async get(id, after) { return rpc('sk_async_get', Object.assign(await auth(), { p_game: id, p_after: after || 0 })); },
      async move(id, n, move, next, winner) { return rpc('sk_async_move', Object.assign(await auth(), { p_game: id, p_n: n, p_move: move, p_next: next, p_winner: winner == null ? null : winner })); },
      async resign(id) { return rpc('sk_async_resign', Object.assign(await auth(), { p_game: id })); },
      async inbox() { return rpc('sk_async_inbox', await auth()); },
    },
  };
})(window.App);
