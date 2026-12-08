/* Profiles: several players on one device (handy for families).
   All progress (records, XP, achievements) belongs to the active profile.
   With an account the list syncs between devices (js/core/cloud.js). Every player carries "updated", and a removed
   player leaves a tombstone in "profilesRemoved", so a rename on one device and a new player on another are merged
   instead of one overwriting the other. */
(function (App) {
  'use strict';
  const { store } = App;
  const T = App.T;
  const COLORS = ['#2B59FF', '#6E56CF', '#0E9F6E', '#D97706', '#E0383E', '#0891B2', '#DB2777', '#65A30D'];
  const AVATARS = ['🦊', '🐼', '🦉', '🐙', '🦁', '🐸', '🐧', '🦄', '🐯', '🐨', '🐳', '🦖', '🐝', '🐢', '🦜', '🐺'];

  function list() {
    let p = store.get('profiles', null);
    if (!p || !p.length) {
      p = [{ id: 'p1', name: T('Player', 'Speler'), avatar: AVATARS[0], color: COLORS[0], created: Date.now() }];
      store.set('profiles', p);
      store.set('activeProfile', 'p1');
    }
    return p;
  }

  /** Merge two player lists: per player the newest version wins, removed players stay removed. */
  function merge(local, remote, removed) {
    const gone = removed || {}, byId = new Map();
    const stamp = (p) => p.updated || p.created || 0;
    [...(remote || []), ...(local || [])].forEach((p) => {
      if (!p || !p.id || (gone[p.id] && gone[p.id] >= stamp(p))) return;
      const had = byId.get(p.id);
      if (!had || stamp(p) >= stamp(had)) byId.set(p.id, p);
    });
    // keep the order of the local list, new players from elsewhere at the end
    const order = (local || []).map((p) => p && p.id);
    return [...byId.values()].sort((a, b) => {
      const ia = order.indexOf(a.id), ib = order.indexOf(b.id);
      return (ia < 0 ? 1e9 + (a.created || 0) : ia) - (ib < 0 ? 1e9 + (b.created || 0) : ib);
    });
  }

  App.profile = {
    merge,
    COLORS, AVATARS,
    list,
    active() { const l = list(), id = store.get('activeProfile', l[0].id); return l.find((x) => x.id === id) || l[0]; },
    setActive(id) { store.set('activeProfile', id); if (App.online) App.online.catchUp(); },
    /** Key within the active profile. */
    key(k) { return 'p:' + App.profile.active().id + ':' + k; },
    get(k, d) { return store.get(App.profile.key(k), d); },
    set(k, v) { store.set(App.profile.key(k), v); },
    /** Reads a key of any profile on this device (for the family leaderboard). */
    getFor(id, k, d) { return store.get('p:' + id + ':' + k, d); },
    update(id, patch) { const l = list(); const p = l.find((x) => x.id === id); if (p) Object.assign(p, patch, { updated: Date.now() }); store.set('profiles', l); return p; },
    add(name, avatar, color) {
      const l = list();
      let id = 'p' + Date.now().toString(36);
      while (l.some((x) => x.id === id)) id += 'x'; // two profiles in the same millisecond must not share their progress
      const p = { id, name: (name || T('Player', 'Speler')).slice(0, 20), avatar: avatar || AVATARS[l.length % AVATARS.length], color: color || COLORS[l.length % COLORS.length], created: Date.now(), updated: Date.now() };
      l.push(p); store.set('profiles', l);
      return p;
    },
    remove(id) {
      const l = list().filter((x) => x.id !== id);
      if (!l.length) return;
      store.set('profilesRemoved', Object.assign({}, store.get('profilesRemoved', {}), { [id]: Date.now() }));
      store.set('profiles', l);
      store.keys('p:' + id + ':').forEach((k) => store.del(k));
      if (store.get('activeProfile') === id) store.set('activeProfile', l[0].id);
    },
    /** Avatar element (emoji in a coloured circle). */
    avatar(p, size) {
      p = p || App.profile.active();
      return App.h('span', { class: 'avatar', style: { background: p.color, width: (size || 32) + 'px', height: (size || 32) + 'px', fontSize: Math.round((size || 32) * 0.55) + 'px' } }, p.avatar);
    },
  };

  /** Per-game storage within the active profile: App.records(gameId).get('best:normal'). */
  App.records = (gameId) => ({
    get: (k, d) => App.profile.get('g:' + gameId + ':' + k, d),
    set: (k, v) => App.profile.set('g:' + gameId + ':' + k, v),
    del: (k) => store.del(App.profile.key('g:' + gameId + ':' + k)),
  });
})(window.App);
