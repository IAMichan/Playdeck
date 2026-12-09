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
  async function rpc(fn, args, auth, timeoutMs) {
    const c = cfg();
    if (!c.url || !c.key) throw new Error('offline');
    const bearer = auth ? (await App.cloud.onlineAuth()).token : c.key;
    const res = await App.fetch(c.url.replace(/\/$/, '') + '/rpc/' + fn, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: c.key, Authorization: 'Bearer ' + bearer },
      body: JSON.stringify(args || {}),
    }, timeoutMs);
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
  async function call(fn, args, timeoutMs) {
    const run = async () => rpc(fn, Object.assign({ p_id: (await account()).id }, args), true, timeoutMs);
    try { return await run(); } catch (e) {
      if (!/not owner/.test(e.message)) throw e;
      const a = P.get('online', null);
      if (a) P.set('online', Object.assign({}, a, { owner: null }));
      return run();
    }
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const isTerminal = (e) => !!(e && (/not in room|room not found|unauthorized/i.test(e.message || '') || (e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429)));
  async function sendReliable(fn, args) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try { return await call(fn, args, 10000); }
      catch (e) {
        if (attempt === 2 || isTerminal(e)) throw e;
        await wait(attempt === 0 ? 300 : 800);
      }
    }
  }

  let catching = null, flushing = null;

  function rankFriends(rows, game) {
    const better = (game.score || {}).better === 'max' ? -1 : 1, me = App.online.friendCode();
    const played = (rows || []).map((f) => Object.assign({}, f, { res: f.today && f.today[game.id], me: f.friend_code === me }));
    const done = played.filter((f) => f.res && f.res.win && f.res.score != null)
      .sort((a, b) => better * (a.res.score - b.res.score) || (a.res.hints || 0) - (b.res.hints || 0));
    let rank = 0, prev = null;
    done.forEach((f, i) => { const k = f.res.score + ':' + (f.res.hints || 0); if (k !== prev) rank = i + 1; prev = k; f.rank = rank; });
    return { done, total: played.length, waiting: played.filter((f) => !f.res) };
  }
  function reminderArgs(on, hour) {
    const s = App.progress.stats();
    return { p_on: on, p_hour: hour, p_tz: -new Date().getTimezoneOffset(), p_streak: App.progress.currentStreak(), p_last: s.lastDaily || null };
  }

  /** Realtime for a room (js/core/realtime.js): a new message or a change of the room (closed) fetches right away.
      While that works, polling is only a slow safety net. */
  const roomSignal = (room, table, poll) => (App.realtime ? App.realtime.listen('pd:' + table + ':' + room, [
    { event: 'INSERT', table: 'sk_messages', filter: 'room_id=eq.' + room },
    { event: 'UPDATE', table: 'sk_rooms', filter: 'id=eq.' + room },
  ], () => poll(true)) : { live: () => false, close() {} });

  /** Transport via the server, same interface as App.net. With Realtime a move arrives as soon as it is sent;
      without it the transport polls fast during a round (moves then arrive within ~0.5 s) and slowly afterwards.
      Sends are serialized with retry so rapid moves stay in order and survive brief network blips. */
  function roomTransport(room) {
    let after = 0, alive = true, timer = null, fails = 0, rateHits = 0, busy = false, again = false, active = Date.now(), chain = Promise.resolve();
    const HOT = 250, CALM = 700, HOT_FOR = 60000, SAFETY = 3000;
    const t = App.net.makeTransport((s) => {
      active = Date.now();
      const body = JSON.parse(s);
      chain = chain.then(() => sendReliable('sk_room_send', { p_room: room, p_body: body }))
        .catch((e) => { if (alive && !/not in room/i.test((e && e.message) || '')) App.toast(T('Move not sent, check your connection', 'Zet niet verstuurd, controleer je verbinding')); });
    });
    let signal = { live: () => false, close() {} };
    const stop = () => {
      alive = false; clearTimeout(timer); signal.close();
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
    };
    async function poll() {
      if (!alive) return;
      if (busy) { again = true; return; } // a signal during a fetch: fetch once more right after
      busy = true; again = false; clearTimeout(timer);
      try {
        const rows = await call('sk_room_poll', { p_room: room, p_after: after }, 8000);
        fails = 0; rateHits = 0;
        t._status('ok');
        (rows || []).forEach((r) => {
          if (r.id > after) after = r.id;
          if (r.body && alive) { active = Date.now(); t._receive(r.body); }
          if (r.status === 'closed' && alive) { stop(); t._closed(); }
        });
      } catch (e) {
        if (/not in room/i.test((e && e.message) || '')) { stop(); t._closed(); busy = false; return; }
        if (e && e.status === 429) rateHits = Math.min(4, rateHits + 1);
        else {
          fails++;
          if (fails >= 3) t._status('reconnecting');
          if (fails === 8) App.toast(T('Lost connection to the server', 'Verbinding met de server is weg'));
        }
      }
      busy = false;
      if (!alive) return;
      if (again) return poll();
      const delay = document.hidden ? 3000 : rateHits ? Math.min(5000, 1500 * rateHits) : fails ? Math.min(4000, 1000 * fails) : signal.live() ? SAFETY : Date.now() - active < HOT_FOR ? HOT : CALM;
      timer = setTimeout(poll, delay);
    }
    signal = roomSignal(room, 'room', poll);
    // back in the app or network restored: check right away instead of waiting for the slow timer
    const wake = () => { if (!document.hidden && navigator.onLine) { active = Date.now(); poll(); } };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    poll();
    t.close = () => {
      if (!alive) return;
      stop(); t._closed();
      chain.then(() => call('sk_room_leave', { p_room: room }, 5000)).catch(() => {});
    };
    return t;
  }

  /** Party room transport (2 to 8 players): like roomTransport, but every message has a sender and
      an optional recipient. send(obj, to) with to = player id, or null for everyone. onMessage(fn(body, from)).
      Sends go one after another with retry, so a quick series of moves arrives in order. */
  function partyTransport(room, after) {
    let alive = true, timer = null, fails = 0, rateHits = 0, busy = false, again = false, active = Date.now(), status = 'ok', chain = Promise.resolve();
    const HOT = 280, CALM = 800, HOT_FOR = 45000, SAFETY = 3000;
    const handlers = [], closers = [], statuses = [], queue = [];
    const setStatus = (next) => { if (next !== status) { status = next; statuses.slice().forEach((fn) => fn(next)); } };
    const deliver = (m, from) => { if (!handlers.length) queue.push([m, from]); else handlers.slice().forEach((fn) => fn(m, from)); };
    let signal = { live: () => false, close() {} };
    const stop = () => {
      alive = false; clearTimeout(timer); signal.close();
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
    };
    const closed = () => { if (!alive) return; stop(); setStatus('closed'); closers.slice().forEach((fn) => fn()); };
    async function poll() {
      if (!alive) return;
      if (busy) { again = true; return; }
      busy = true; again = false; clearTimeout(timer);
      try {
        const rows = await call('sk_party_poll', { p_room: room, p_after: after }, 8000);
        fails = 0; rateHits = 0;
        setStatus('ok');
        (rows || []).forEach((r) => {
          if (r.id > after) after = r.id;
          if (r.body && alive) { active = Date.now(); deliver(r.body, r.sender); }
          if (r.status === 'closed') closed();
        });
      } catch (e) {
        if (/not in room/i.test((e && e.message) || '')) { closed(); busy = false; return; }
        if (e && e.status === 429) rateHits = Math.min(4, rateHits + 1);
        else {
          fails++;
          if (fails >= 3) setStatus('reconnecting');
          if (fails === 8) App.toast(T('Lost connection to the server', 'Verbinding met de server is weg'));
        }
      }
      busy = false;
      if (!alive) return;
      if (again) return poll();
      const delay = document.hidden ? 3000 : rateHits ? Math.min(5000, 1500 * rateHits) : fails ? Math.min(4000, 1000 * fails) : signal.live() ? SAFETY : Date.now() - active < HOT_FOR ? HOT : CALM;
      timer = setTimeout(poll, delay);
    }
    signal = roomSignal(room, 'party', poll);
    const wake = () => { if (!document.hidden && navigator.onLine) { active = Date.now(); poll(); } };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    poll();
    return {
      get closed() { return !alive; },
      get status() { return status; },
      send(obj, to) {
        active = Date.now();
        // also after close(): a goodbye sent just before closing still goes out
        chain = chain.then(() => sendReliable('sk_party_send', { p_room: room, p_body: obj, p_to: to || null }))
          .catch((e) => { if (alive && !/not in room/i.test((e && e.message) || '')) App.toast(T('Move not sent, check your connection', 'Zet niet verstuurd, controleer je verbinding')); });
        return chain;
      },
      onMessage(fn) {
        handlers.push(fn);
        queue.splice(0).forEach(([m, f]) => fn(m, f));
        return () => { const i = handlers.indexOf(fn); if (i >= 0) handlers.splice(i, 1); };
      },
      onClose(fn) {
        if (!alive) { fn(); return () => {}; }
        closers.push(fn);
        return () => { const i = closers.indexOf(fn); if (i >= 0) closers.splice(i, 1); };
      },
      onStatus(fn) {
        statuses.push(fn);
        return () => { const i = statuses.indexOf(fn); if (i >= 0) statuses.splice(i, 1); };
      },
      close() {
        if (!alive) return;
        stop(); setStatus('closed');
        chain.then(() => call('sk_party_leave', { p_room: room }, 5000)).catch(() => {});
      },
    };
  }

  App.online = {
    /** Online play is set up on this installation (whether or not there is a connection right now). */
    configured: () => !!(cfg().url && cfg().key && App.cloud && App.cloud.available()),
    enabled: () => App.online.configured() && navigator.onLine,
    rpc, account, call,
    friendCode: () => (P.get('online', null) || {}).friend_code || null,

    /** Name, avatar and level of the active player to the server, where everyone you play with reads them. */
    async syncProfile() {
      if (!App.online.enabled()) return;
      const s = App.progress.stats(), p = P.active(), lv = App.progress.levelInfo(s.xp - (s.packXp || 0)); // community games' XP stays off the leaderboard
      const res = await call('sk_update_profile', { p_name: p.name, p_avatar: p.avatar, p_xp: lv.xp, p_level: lv.level });
      // remember what the others see now (this record syncs with your account, so your other devices know too)
      const a = P.get('online', null);
      if (a && a.id && P.active().id === p.id) P.set('online', Object.assign({}, a, { shown: { name: p.name, avatar: p.avatar, xp: lv.xp } }));
      return res;
    },
    /** Did the name or avatar change since the server last got it (offline, or on another device)? Then send it now.
        In a group your XP counts too, so the group's leaderboard stays current. Only for a player that is already
        online: no account is created for this. */
    nameOutdated() {
      const a = P.get('online', null), p = P.active();
      if (!a || !a.id) return false;
      if (!a.shown || a.shown.name !== p.name || a.shown.avatar !== p.avatar) return true;
      return !!(P.get('groups', null) || []).length && a.shown.xp !== App.progress.stats().xp;
    },
    catchUp() {
      if (!App.online.enabled() || !App.online.nameOutdated()) return Promise.resolve();
      if (!catching) catching = App.online.syncProfile().catch(() => {}).finally(() => { catching = null; });
      return catching;
    },
    /** Only signed-in players appear on leaderboards. Without an account you can still read them and
        see where you would stand (computed on this device), but nobody else sees you. */
    canRank: () => App.online.enabled() && !!(App.cloud && App.cloud.signedIn()),
    async submitDaily(game, res, date) {
      if (!App.online.canRank()) return;
      const day = date || App.today();
      await call('sk_submit_daily', { p_game: game.id, p_day: day, p_win: !!res.win, p_score: res.score == null ? null : Math.round(res.score), p_hints: res.hints || 0 });
      const r = App.progress.dailyResult(game.id, day);
      if (r && !r.sent) App.progress.setDailyResult(game.id, Object.assign({}, r, { sent: true }), day);
      App.online.syncProfile().catch(() => {});
      App.online.reminder.sync();
    },
    /** After signing in: send today's first attempts that were played without an account (once; the server
        keeps the first result per player and day anyway). */
    flushDaily() {
      if (flushing || !App.online.canRank()) return flushing || Promise.resolve();
      const todo = App.progress.dailyGames().filter((g) => { const r = App.progress.dailyResult(g.id); return r && !r.sent; });
      if (!todo.length) return Promise.resolve();
      flushing = todo.reduce((p, g) => p.then(() => App.online.submitDaily(g, App.progress.dailyResult(g.id)).catch(() => {})), Promise.resolve()).finally(() => { flushing = null; });
      return flushing;
    },
    dailyBoard: (game, day) => rpc('sk_daily_board', { p_game: game.id, p_day: day || App.today(), p_better: (game.score || {}).better || 'min', p_limit: 50 }),
    dailyCount: (game, day) => rpc('sk_daily_count', { p_game: game.id, p_day: day || App.today() }),
    friends: () => call('sk_friends', { p_day: App.today() }),
    /** Friends (yourself included) ranked by today's result in one daily game: only won rounds count, then the
        best score, then the fewest hints. Without an online player nothing is created: returns null. */
    async friendsDaily(game) {
      if (!App.online.enabled() || !P.get('online', null)) return null;
      return rankFriends(await App.online.friends(), game);
    },
    rankFriends,

    /** Streak reminder: a push notification in the evening while your streak is at risk (server: sk_reminder_set,
        sent by server/functions/turn-push). The setting lives in the profile; the server gets the latest streak. */
    reminder: {
      get: () => P.get('remind', null),
      async set(on, hour) {
        hour = hour == null ? ((P.get('remind', null) || {}).hour ?? 19) : hour;
        if (on) {
          if (!App.online.enabled()) throw new Error('offline');
          const perm = App.shell && App.shell.turns ? await App.shell.turns.ask() : 'unsupported';
          if (perm !== 'granted') throw new Error(perm === 'denied' ? 'denied' : 'unsupported');
        }
        await call('sk_reminder_set', reminderArgs(!!on, hour));
        P.set('remind', on ? { hour } : null);
        return on;
      },
      /** After a daily challenge and when the app opens: keep the server's streak up to date. */
      sync() {
        const r = P.get('remind', null);
        if (!r || !App.online.enabled()) return Promise.resolve();
        return call('sk_reminder_set', reminderArgs(true, r.hour)).catch(() => {});
      },
    },
    addFriend: (code) => call('sk_add_friend', { p_code: code }),

    /** Groups: your own leaderboards with family or friends, on every device (server: sk_group_*). The list of your
        groups is kept in the profile, so the profile shows it right away and offline; list() refreshes it. */
    groups: {
      cached: () => P.get('groups', null) || [],
      async list() {
        const rows = await call('sk_groups', {});
        P.set('groups', rows || []);
        return rows || [];
      },
      async create(name, icon) {
        await App.online.syncProfile(); // your name and XP are on the board right away
        const g = await call('sk_group_create', { p_name: name, p_icon: icon });
        App.online.groups.list().catch(() => {});
        return g;
      },
      async join(code) {
        await App.online.syncProfile();
        const g = await call('sk_group_join', { p_code: String(code || '').trim().toUpperCase() });
        App.online.groups.list().catch(() => {});
        return g;
      },
      async leave(id) {
        await call('sk_group_leave', { p_group: id });
        P.set('groups', App.online.groups.cached().filter((g) => g.id !== id));
      },
      /** One group: { id, code, name, icon, owner, members: [{ name, avatar, friend_code, xp, week_xp, level, last_seen, me, owner, today }] } */
      board: (id) => call('sk_group_board', { p_group: id, p_day: App.today() }),
      /** Today's result of one daily game within a group, ranked like friendsDaily. */
      daily: async (id, game) => rankFriends((await App.online.groups.board(id)).members, game),
      link: (code) => location.origin + location.pathname + '#/group/join/' + code,
    },
    topPlayers: () => rpc('sk_top_players', { p_limit: 50 }),

    /** Rooms (2 players). Returns { info, transport }; info = { room, code, seed, options, host, opponent? } */
    async createRoom(game, options) {
      const info = await call('sk_room_create', { p_game: game.id, p_options: options || {}, p_public: false });
      return { info, transport: roomTransport(info.room) };
    },
    async joinRoom(code) {
      const info = await call('sk_room_join', { p_code: String(code).trim() });
      if (!info || !info.room) throw new Error('room not found');
      return { info, transport: roomTransport(info.room) };
    },
    async quickmatch(game, options) {
      const info = await call('sk_quickmatch', { p_game: game.id, p_options: options || {} });
      return { info, transport: roomTransport(info.room) };
    },

    /** Party rooms (2 to 8 players). info = { room, code, game, seed, options, host, me, hostId?, hostName?, hostAvatar? } */
    party: {
      async create(game, options) {
        try {
          const info = await call('sk_party_create', { p_game: game.id, p_options: options || {} });
          if (!info || !info.room) throw new Error('room not created');
          return { info, transport: partyTransport(info.room, info.after || 0) };
        } catch (e) {
          if ((e && e.status === 404) || /function|schema/i.test((e && e.message) || '')) e.partyUnsupported = true;
          throw e;
        }
      },
      async join(code) {
        try {
          const info = await call('sk_party_join', { p_code: String(code).trim() });
          if (!info || !info.room) throw new Error('room not found');
          return { info, transport: partyTransport(info.room, info.after || 0) };
        } catch (e) {
          if ((e && e.status === 404) || /function|schema/i.test((e && e.message) || '')) e.partyUnsupported = true;
          throw e;
        }
      },
      /** Host: end another member's place in the room (a kicked player, a refused spectator); see sk_party_remove. */
      remove: (room, player) => call('sk_party_remove', { p_room: room, p_player: player }, 8000),
    },

    /** Join any open room by code (works for both 2-player rooms and 2–8 player party rooms). */
    async joinAny(code) {
      const clean = String(code || '').trim();
      try {
        const r = await App.online.joinRoom(clean);
        return Object.assign({ kind: 'room' }, r);
      } catch (e) {
        if (e && (e.network || e.name === 'AbortError' || /offline|network|failed to fetch|timed out|timeout/i.test(e.message || ''))) throw e;
        try {
          const r = await App.online.party.join(clean);
          return Object.assign({ kind: 'party' }, r);
        } catch (e2) {
          if (e2 && e2.partyUnsupported) throw e;
          throw e2;
        }
      }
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

  // a new name reaches the people you play with, also when you changed it offline or on another device
  // signed in: one call per start, so the server marks your player as signed in (sk_players.registered)
  // and you stay on the leaderboards; anonymous players are not listed
  let marked = false;
  const catchUp = () => {
    // only for a player that is already online: signing in alone creates no player on the server
    if (!marked && App.online.canRank() && P.get('online', null)) { marked = true; App.online.syncProfile().catch(() => { marked = false; }); }
    else App.online.catchUp();
    App.online.flushDaily();
  };
  (App.ready ? App.ready : Promise.resolve()).then(() => {
    setTimeout(() => {
      catchUp(); App.online.reminder.sync();
      // your groups (joined on another device too) for the daily boards, Together and Friends
      if (App.online.enabled() && P.get('online', null)) App.online.groups.list().catch(() => {});
    }, 1500);
    if (App.cloud) App.cloud.on(() => App.online.flushDaily()); // just signed in: your results of today go up
  });
  window.addEventListener('online', catchUp);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) catchUp(); });
  setInterval(() => { if (!document.hidden) catchUp(); }, 60000);
})(window.App);
