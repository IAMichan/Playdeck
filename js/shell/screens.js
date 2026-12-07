/* Screens outside a game: daily challenge, receiving a duel, profile, friends and leaderboards.
   Each screen is a function (root, param) registered via S.screens; main.js does the routing. */
(function (App) {
  'use strict';
  const { h, icon } = App;
  const S = App.shell;
  const PR = App.progress;
  const T = App.T;
  S.screens = S.screens || {};

  /** Base layout for a screen with its own top bar. */
  S.page = function (root, title, sub, body, opts) {
    opts = opts || {};
    root.replaceChildren(
      h('header', { class: 'topbar game-top' }, h('div', { class: 'wrap' },
        h('button', { class: 'icon-btn bordered', 'aria-label': T('Back', 'Terug'), onclick: () => (opts.back ? opts.back() : S.go('#/')) }, icon('back')),
        h('div', { class: 'game-title' }, h('b', null, title), sub ? h('small', null, sub) : null),
        h('div', { class: 'spacer' }), opts.actions || null)),
      h('main', { class: 'page' }, h('div', { class: 'page-wrap' }, body)));
    window.scrollTo(0, 0);
  };
  /** Segmented control outside a game. */
  S.seg = function (options, value, onChange) {
    const el = h('div', { class: 'seg scroll' });
    options.forEach(([v, label]) => el.appendChild(h('button', { class: v === value ? 'active' : '', onclick: (e) => {
      el.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === e.currentTarget));
      onChange(v);
    } }, label)));
    return el;
  };
  const section = (title, ...kids) => h('section', { class: 'pg-sec' }, title ? h('h2', { class: 'pg-h' }, title) : null, ...kids);

  /* ---------- daily challenge ---------- */
  S.screens.daily = function (root, id) {
    if (id && App.byId[id]) {
      const game = App.byId[id];
      if (!game.daily) return S.go('#/' + id);
      return S.mount(game, root, { mode: 'daily', date: App.today(), seed: App.dailySeed(game.id), options: PR.dailyOptions(game) });
    }
    const games = PR.dailyGames(), done = PR.dailyDoneCount(), streak = PR.currentStreak();
    const now = new Date(), midnight = new Date(now); midnight.setHours(24, 0, 0, 0);
    const left = Math.round((midnight - now) / 60000);
    const list = h('div', { class: 'daily-list' }, games.map((g) => {
      const r = PR.dailyResult(g.id);
      const row = h('button', { class: 'daily-row' + (r ? ' done' : ''), onclick: () => S.go('#/daily/' + g.id) },
        S.gameIcon(g),
        h('div', { class: 'dr-main' }, h('b', null, g.name), h('small', { class: 'dr-sub' }, r ? (r.win ? T('Done · ', 'Voltooid · ') + PR.formatScore(g, r.score) : T('Not completed', 'Niet gehaald')) : levelText(PR.dailyOptions(g)))),
        r ? h('span', { class: 'dr-state ' + (r.win ? 'win' : 'lose') }, icon(r.win ? 'check' : 'x')) : h('span', { class: 'btn sm primary' }, T('Play', 'Speel')));
      if (App.online.enabled()) App.online.dailyCount(g).then((c) => { if (c && c.players) row.querySelector('.dr-sub').append(T(` · ${c.players} ${c.players === 1 ? 'player' : 'players'} today`, ' · ' + c.players + ' spelers vandaag')); }).catch(() => {});
      return row;
    }));
    S.page(root, T('Daily challenge', 'Dagelijkse uitdaging'), '#' + App.dayNumber() + ' · ' + new Date().toLocaleDateString(App.locale, { weekday: 'long', day: 'numeric', month: 'long' }), [
      h('div', { class: 'daily-hero' },
        h('div', { class: 'dh-streak' + (streak ? ' on' : '') }, S.art('flame'), h('b', null, streak), h('span', null, streak === 1 ? T('day streak', 'dag reeks') : T('day streak', 'dagen reeks'))),
        h('div', { class: 'dh-main' },
          h('b', null, T(`${done} of ${games.length} done`, done + ' van ' + games.length + ' voltooid')),
          h('div', { class: 'progress' }, h('i', { style: { width: (done / Math.max(1, games.length)) * 100 + '%' } })),
          h('small', null, T(`New puzzles in ${Math.floor(left / 60)} h ${left % 60} min. Everyone plays the same puzzles; only your first attempt counts.`, 'Nieuwe puzzels over ' + Math.floor(left / 60) + ' u ' + (left % 60) + ' min. Iedereen speelt dezelfde puzzels; alleen je eerste poging telt.')))),
      S.weeklyCard(),
      list,
      done ? h('div', { class: 'actions daily-share' },
        h('button', { class: 'btn', onclick: () => App.share({ text: dailySummary(), url: location.origin + location.pathname + '#/daily' }) }, icon('share'), T('Share your day', 'Deel je dag')),
        h('button', { class: 'btn', onclick: () => App.shareCard.share(dailyCard()) }, icon('image'), T('As image', 'Als plaatje'))) : null,
      App.online.enabled() ? section(T("Today's leaderboards", 'Ranglijsten van vandaag'), boardTabs(games)) : h('p', { class: 'pg-note' }, T("Go online to see today's world leaderboard.", 'Ga online om de wereldranglijst van vandaag te zien.')),
    ]);
  };
  function levelText(o) { return Object.values(App.withoutLang(o)).map((v) => ({ easy: T('Easy', 'Makkelijk'), normal: T('Normal', 'Normaal'), medium: T('Normal', 'Normaal'), hard: T('Hard', 'Moeilijk'), expert: 'Expert' }[v] || (typeof v === 'number' && v > 4 ? v + '×' + v : v))).join(' · ') || STD; }
  const STD = T('Standard', 'Standaard');
  function dailySummary() {
    const games = PR.dailyGames();
    return 'Playdeck #' + App.dayNumber() + '\n' + games.map((g) => { const r = PR.dailyResult(g.id); return (r ? (r.win ? '🟩' : '🟥') : '⬜') + ' ' + g.name + (r && r.win ? ' ' + PR.formatScore(g, r.score) : ''); }).join('\n') + '\n🔥 ' + PR.currentStreak();
  }
  function dailyCard() {
    const games = PR.dailyGames(), streak = PR.currentStreak();
    return {
      kicker: T('Daily challenge #', 'Dagelijkse uitdaging #') + App.dayNumber(),
      title: new Date().toLocaleDateString(App.locale, { weekday: 'long', day: 'numeric', month: 'long' }),
      big: T(`${PR.dailyDoneCount()} of ${games.length}`, `${PR.dailyDoneCount()} van ${games.length}`),
      sub: streak ? T(`${streak} day streak`, `Reeks van ${streak} ${streak === 1 ? 'dag' : 'dagen'}`) : '',
      lines: games.filter((g) => PR.dailyResult(g.id)).map((g) => { const r = PR.dailyResult(g.id); return [(r.win ? '🟩 ' : '🟥 ') + g.name, r.win ? PR.formatScore(g, r.score) : '–']; }),
      text: dailySummary(),
    };
  }

  /* ---------- weekly theme ---------- */
  /** Card with this week's three tasks (daily screen and home screen). */
  S.weeklyCard = function (opts) {
    opts = opts || {};
    const w = PR.weekState();
    const days = Math.max(0, Math.floor(w.msLeft / 864e5)), hours = Math.max(0, Math.floor((w.msLeft % 864e5) / 36e5));
    const left = days ? T(`${days} ${days === 1 ? 'day' : 'days'} left`, `nog ${days} ${days === 1 ? 'dag' : 'dagen'}`) : T(`${hours} h left`, `nog ${hours} u`);
    const done = w.quests.filter((q) => q.done).length;
    return h('section', { class: 'week-card' + (w.allDone ? ' all' : '') + (opts.compact ? ' compact' : '') },
      h('div', { class: 'wk-head' }, S.art('calendar'),
        h('div', null, h('b', null, T('Week ', 'Week ') + w.number + T(' · tasks', ' · weektaken')), h('small', null, (w.allDone ? T('All done! ', 'Alles voltooid! ') : done + T(' of 3 done · ', ' van 3 voltooid · ')) + left))),
      h('div', { class: 'wk-list' }, w.quests.map((q) => h(q.link && !q.done ? 'button' : 'div', { class: 'wk-q' + (q.done ? ' done' : ''), onclick: q.link && !q.done ? () => S.go(q.link) : null },
        h('span', { class: 'wk-ic' }, icon(q.done ? 'check' : 'star')),
        h('div', { class: 'wk-main' }, h('span', null, q.label), h('div', { class: 'progress' }, h('i', { style: { width: (q.count / q.n) * 100 + '%' } }))),
        h('small', { class: 'wk-n' }, q.count + '/' + q.n)))),
      opts.compact ? null : h('p', { class: 'pg-note' }, T(`Every task gives +${w.xp} XP, all three another +${w.bonus} XP. Everyone gets the same tasks; new ones every Monday.`, `Elke taak geeft +${w.xp} XP, alle drie samen nog eens +${w.bonus} XP. Iedereen krijgt dezelfde taken; elke maandag nieuwe.`)));
  };

  function boardTabs(games) {
    const wrap = h('div', { class: 'board-wrap' });
    const body = h('div', { class: 'lb' });
    const load = (g) => {
      body.replaceChildren(h('p', { class: 'pg-note' }, T('Loading…', 'Laden…')));
      App.online.dailyBoard(g).then((rows) => {
        const me = App.online.friendCode();
        body.replaceChildren(...(rows && rows.length ? rows.map((r) => h('div', { class: 'lb-row' + (r.friend_code === me ? ' me' : '') }, h('span', { class: 'lb-rank' }, r.rank), h('span', { class: 'lb-av' }, r.avatar), h('b', null, r.name), h('span', { class: 'lb-sc' }, PR.formatScore(g, r.score)))) : [h('p', { class: 'pg-note' }, T('Nobody has solved this challenge yet today. Be the first!', 'Nog niemand heeft deze uitdaging vandaag opgelost. Wees de eerste!'))]));
      }).catch(() => body.replaceChildren(h('p', { class: 'pg-note' }, T('Leaderboard unavailable.', 'Ranglijst niet beschikbaar.'))));
    };
    wrap.append(S.seg(games.map((g) => [g.id, g.name]), games[0] && games[0].id, (id) => load(App.byId[id])), body);
    if (games[0]) load(games[0]);
    return wrap;
  }

  /* ---------- receiving a duel ---------- */
  S.screens.duel = function (root, code) {
    const d = App.duel.decode(decodeURIComponent(code || ''));
    if (!d) {
      return S.page(root, 'Duel', null, [h('div', { class: 'empty' }, h('p', null, T('This duel code is invalid or damaged.', 'Deze duelcode klopt niet of is beschadigd.')), h('button', { class: 'btn', onclick: () => S.go('#/') }, T('Back to menu', 'Naar het menu')))]);
    }
    const game = App.byId[d.game];
    const played = App.store.get('duel:played:' + d.code.slice(-12), null);
    S.page(root, T('Challenge', 'Uitdaging'), game.name, [
      h('div', { class: 'duel-card' },
        h('div', { class: 'duel-av' }, d.avatar),
        h('h1', null, T(`${d.name} challenges you`, d.name + ' daagt je uit')),
        h('p', null, T('to ', 'voor '), h('b', null, game.name), levelText(d.options) !== STD ? ' (' + levelText(d.options) + ')' : ''),
        h('div', { class: 'duel-score' }, h('span', null, d.win ? T('To beat', 'Te verslaan') : T('Result', 'Resultaat')), h('b', null, d.win ? PR.formatScore(game, d.score) : T('Not completed', 'Niet gehaald'))),
        h('p', { class: 'sub' }, T('You play exactly the same puzzle. ', 'Je speelt exact dezelfde puzzel. ') + (game.score.better === 'min' ? T('Lower is better.', 'Lager is beter.') : T('Higher is better.', 'Hoger is beter.'))),
        played ? h('p', { class: 'pg-note' }, T('You already played this duel. You can play it again, but only the first time counts for the head-to-head score.', 'Je hebt dit duel al gespeeld. Je kunt het opnieuw spelen, maar alleen de eerste keer telt voor de onderlinge stand.')) : null,
        h('button', { class: 'btn primary block lg', onclick: () => {
          App.store.set('duel:played:' + d.code.slice(-12), Date.now());
          S.mount(game, root, { mode: played ? 'solo' : 'duel', seed: d.seed, options: d.options, duel: d });
        } }, icon('swords'), played ? T('Play again', 'Opnieuw spelen') : T('Accept the challenge', 'Accepteer de uitdaging'))),
    ]);
  };

  /* ---------- profile ---------- */
  S.screens.profile = function (root) {
    const p = App.profile.active(), st = PR.stats(), lv = PR.levelInfo(st.xp), got = PR.unlocked();
    const all = PR.allAchievements();
    const rivals = Object.entries(PR.rivals()).sort((a, b) => b[1].last - a[1].last);
    const fav = Object.entries(st.perGame).sort((a, b) => b[1].played - a[1].played).slice(0, 5);
    S.page(root, T('Profile', 'Profiel'), lv.title, [
      h('div', { class: 'pf-head' },
        h('button', { class: 'pf-av', onclick: () => editProfile(p, () => S.screens.profile(root)), 'aria-label': T('Edit profile', 'Profiel bewerken') }, App.profile.avatar(p, 72)),
        h('div', { class: 'pf-main' },
          h('h1', null, p.name),
          h('div', { class: 'pf-lv' }, h('b', null, T('Level ', 'Niveau ') + lv.level), h('span', null, lv.title)),
          h('div', { class: 'progress' }, h('i', { style: { width: lv.pct * 100 + '%' } })),
          h('small', null, lv.into + ' / ' + lv.need + T(' XP to level ', ' XP naar niveau ') + (lv.level + 1)))),
      h('div', { class: 'pf-stats' },
        stat(T('Games', 'Potjes'), st.played), stat(T('Won', 'Gewonnen'), st.wins), stat(T('Streak', 'Reeks'), PR.currentStreak() + ' 🔥'), stat(T('Best streak', 'Beste reeks'), st.bestStreak), stat('Duels', st.duelWins + ' – ' + st.duelLosses), stat(T('Achievements', 'Prestaties'), Object.keys(got).length + '/' + all.length), stat('Levels', App.levels.totalsAll().passed), stat(T('Stars', 'Sterren'), App.levels.totalsAll().stars + ' ★')),
      App.cloud && App.cloud.available() ? section('Account', S.cloudCard()) : null,
      profilesSection(root),
      App.profile.list().length > 1 ? section(T('Family leaderboard', 'Familieranglijst'), S.familyBoard(root)) : null,
      section(T('Achievements', 'Prestaties'), achGrid(all.filter((a) => !a.game), got)),
      section(T('Achievements per game', 'Prestaties per spel'), h('div', { class: 'ach-games' }, App.games.map((g) => {
        const list = all.filter((a) => a.game === g.id);
        if (!list.length) return null;
        const n = list.filter((a) => got[a.id]).length;
        return h('details', { class: 'ach-game' },
          h('summary', null, S.gameIcon(g), h('b', null, g.name), h('small', null, n + '/' + list.length)),
          achGrid(list.map((a) => Object.assign({}, a, { name: a.name.replace(g.name + ': ', '') })), got));
      }))),
      rivals.length ? section(T('Rivals', 'Rivalen'), h('div', { class: 'rivals' }, rivals.map(([name, r]) => h('div', { class: 'rival' },
        h('b', null, name), h('span', { class: 'rv-score ' + (r.w > r.l ? 'win' : r.w < r.l ? 'lose' : '') }, r.w + ' – ' + r.l), h('small', null, Object.keys(r.games).map((g) => (App.byId[g] || {}).name).filter(Boolean).join(', ')))))) : null,
      fav.length ? section(T('Most played', 'Meest gespeeld'), h('div', { class: 'rivals' }, fav.map(([id, x]) => App.byId[id] ? h('div', { class: 'rival', onclick: () => S.go('#/' + id), style: { cursor: 'pointer' } }, h('b', null, App.byId[id].name), h('span', { class: 'rv-score' }, x.played + '×'), h('small', null, x.wins + T(' won', ' gewonnen'))) : null))) : null,
    ]);
  };
  const stat = (l, v) => h('div', { class: 'stat' }, h('span', null, l), h('b', null, v));
  const achGrid = (list, got) => h('div', { class: 'ach-grid' }, list.map((a) => h('div', { class: 'ach' + (got[a.id] ? ' got' : '') },
    S.medal(a.icon || 'medal', !!got[a.id]), h('div', null, h('b', null, a.name), h('small', null, a.desc)))));

  /** All players on this device, ranked by XP. Tap a player to switch to them. */
  S.familyBoard = function (root) {
    const rows = PR.familyBoard();
    const medal = ['🥇', '🥈', '🥉'];
    return h('div', { class: 'fam' },
      rows.map((r, i) => h('button', { class: 'fam-row' + (r.me ? ' me' : ''), onclick: () => { if (r.me) return; App.profile.setActive(r.profile.id); App.toast(T('Switched to ', 'Gewisseld naar ') + r.profile.name); S.screens.profile(root); } },
        h('span', { class: 'fam-rank' }, medal[i] || String(i + 1)),
        App.profile.avatar(r.profile, 34),
        h('div', { class: 'fam-main' }, h('b', null, r.profile.name), h('small', null, T('Level ', 'Niveau ') + r.level + ' · ' + r.wins + T(' won', ' gewonnen') + ' · 🔥 ' + r.streak + ' · ' + T('week ', 'week ') + r.week + '/3')),
        h('span', { class: 'fam-xp' }, App.fmtNum(r.xp) + ' XP'))),
      h('p', { class: 'pg-note' }, T('Everyone who plays on this device. Tap a player to switch.', 'Iedereen die op dit toestel speelt. Tik op een speler om te wisselen.')));
  };

  function profilesSection(root) {
    const list = App.profile.list(), act = App.profile.active();
    return section(T('Players on this device', 'Spelers op dit toestel'), h('div', { class: 'pf-list' },
      list.map((p) => h('button', { class: 'pf-chip' + (p.id === act.id ? ' active' : ''), onclick: () => { App.profile.setActive(p.id); App.toast(T('Switched to ', 'Gewisseld naar ') + p.name); S.screens.profile(root); } }, App.profile.avatar(p, 28), p.name)),
      h('button', { class: 'pf-chip add', onclick: () => editProfile(null, () => S.screens.profile(root)) }, icon('plus'), T('Add player', 'Speler toevoegen'))));
  }

  /** Create or edit a profile (name, avatar, colour). */
  function editProfile(p, done) {
    const isNew = !p;
    let avatar = p ? p.avatar : App.pick(App.profile.AVATARS), color = p ? p.color : App.pick(App.profile.COLORS);
    const name = h('input', { class: 'input', value: p ? p.name : '', placeholder: T('Name', 'Naam'), maxlength: 20 });
    const preview = h('div', { class: 'pf-preview' });
    const upd = () => preview.replaceChildren(App.profile.avatar({ avatar, color }, 64));
    const avGrid = h('div', { class: 'av-grid' }, App.profile.AVATARS.map((a) => h('button', { class: 'av-opt', onclick: () => { avatar = a; upd(); } }, a)));
    const colGrid = h('div', { class: 'col-grid' }, App.profile.COLORS.map((c) => h('button', { class: 'col-opt', style: { background: c }, onclick: () => { color = c; upd(); }, 'aria-label': T('colour', 'kleur') })));
    upd();
    App.modal((close) => [
      h('h2', null, isNew ? T('New player', 'Nieuwe speler') : T('Edit profile', 'Profiel bewerken')),
      preview, name, avGrid, colGrid,
      h('div', { class: 'actions' },
        !isNew && App.profile.list().length > 1 ? h('button', { class: 'btn', style: { color: 'var(--bad)' }, onclick: () => { if (confirm(T(`Delete player ${p.name} and all their progress?`, 'Speler ' + p.name + ' en alle voortgang verwijderen?'))) { App.profile.remove(p.id); close(); done(); } } }, T('Delete', 'Verwijder')) : null,
        h('button', { class: 'btn primary', onclick: () => {
          const n = name.value.trim() || T('Player', 'Speler');
          if (isNew) { const np = App.profile.add(n, avatar, color); App.profile.setActive(np.id); } else App.profile.update(p.id, { name: n, avatar, color });
          App.online.enabled() && App.online.syncProfile().catch(() => {});
          close(); done();
        } }, T('Save', 'Opslaan'))),
    ]);
    setTimeout(() => name.focus(), 80);
  }
  S.editProfile = editProfile;

  /* ---------- friends & leaderboards (online) ---------- */
  S.screens.friends = function (root) {
    if (!App.online.enabled()) {
      return S.page(root, T('Friends', 'Vrienden'), 'Online', [h('div', { class: 'empty' }, icon('globe'), h('p', null, navigator.onLine ? T("Online play hasn't been set up on this installation yet.", 'Online spelen is nog niet ingesteld op deze installatie.') : T("You're offline. Friends and leaderboards appear once you're back online.", 'Je bent offline. Vrienden en ranglijsten zijn zichtbaar zodra je weer internet hebt.')), h('p', { class: 'pg-note' }, T('Daily challenges, duels via link, game night and Nearby still work.', 'Dagelijkse uitdagingen, duels via link, spelavond en Dichtbij werken wel gewoon.')))]);
    }
    const list = h('div', { class: 'friends' }, h('p', { class: 'pg-note' }, T('Loading…', 'Laden…')));
    const top = h('div', { class: 'lb' });
    const codeEl = h('b', { class: 'fc' }, '······');
    const input = h('input', { class: 'input', placeholder: T('Friend code, e.g. K7QX2M', 'Vriendcode, bijv. K7QX2M'), maxlength: 6, style: { textTransform: 'uppercase' } });
    const daily = PR.dailyGames();
    function loadFriends() {
      App.online.friends().then((rows) => {
        const me = App.online.friendCode();
        rows.sort((a, b) => b.xp - a.xp);
        list.replaceChildren(...rows.map((f) => h('div', { class: 'friend' + (f.friend_code === me ? ' me' : '') },
          h('span', { class: 'lb-av' }, f.avatar),
          h('div', { class: 'fr-main' }, h('b', null, f.name + (f.friend_code === me ? T(' (you)', ' (jij)') : '')), h('small', null, T('Level ', 'Niveau ') + f.level + ' · ' + seen(f.last_seen))),
          h('div', { class: 'fr-daily' }, daily.map((g) => { const r = f.today && f.today[g.id]; return h('span', { class: 'fd ' + (r ? (r.win ? 'win' : 'lose') : ''), title: g.name + (r && r.win ? ': ' + PR.formatScore(g, r.score) : '') }); })))));
        if (rows.length <= 1) list.append(h('p', { class: 'pg-note' }, T('No friends yet. Share your friend code or add someone with theirs.', 'Nog geen vrienden. Deel je vriendcode of voeg iemand toe met diens code.')));
      }).catch((e) => list.replaceChildren(h('p', { class: 'pg-note' }, T('Could not load friends: ', 'Kon vrienden niet laden: ') + e.message)));
    }
    App.online.account().then((a) => { codeEl.textContent = a.friend_code; App.online.syncProfile().catch(() => {}); loadFriends(); }).catch((e) => list.replaceChildren(h('p', { class: 'pg-note' }, T('No connection to the server.', 'Geen verbinding met de server.'))));
    App.online.topPlayers().then((rows) => top.replaceChildren(...rows.slice(0, 20).map((r) => h('div', { class: 'lb-row' }, h('span', { class: 'lb-rank' }, r.rank), h('span', { class: 'lb-av' }, r.avatar), h('b', null, r.name), h('span', { class: 'lb-sc' }, T('Lvl ', 'Niv. ') + r.level))))).catch(() => {});
    S.page(root, T('Friends', 'Vrienden'), 'Online', [
      h('div', { class: 'fc-card' }, h('div', null, h('small', null, T('Your friend code', 'Jouw vriendcode')), codeEl),
        h('button', { class: 'btn sm', onclick: () => App.share({ text: T('Play with me on Playdeck! My friend code: ', 'Speel mee in Playdeck! Mijn vriendcode: ') + codeEl.textContent, url: location.origin + location.pathname + '#/friends/' + codeEl.textContent }) }, icon('share'), T('Share', 'Deel'))),
      h('div', { class: 'g-row', style: { maxWidth: 'none' } }, input, h('button', { class: 'btn primary', onclick: () => {
        App.online.addFriend(input.value).then((f) => { App.toast(f.avatar + ' ' + f.name + T(' has been added', ' is toegevoegd')); input.value = ''; loadFriends(); }).catch((e) => App.toast(/unknown/.test(e.message) ? T('Unknown code', 'Onbekende code') : /own/.test(e.message) ? T("That's your own code", 'Dat is je eigen code') : T('Adding failed', 'Toevoegen mislukt')));
      } }, T('Add', 'Voeg toe'))),
      section(T('Friends today', 'Vrienden vandaag'), list),
      section(T('World leaderboard', 'Wereldranglijst'), top),
    ]);
  };
  // #/friends/<code>: add via a shared link
  S.screens.friendlink = function (root, code) {
    S.screens.friends(root);
    if (App.online.enabled() && code) App.online.addFriend(code).then((f) => App.toast(f.avatar + ' ' + f.name + T(' is now your friend', ' is nu je vriend'))).catch(() => {});
  };
  function seen(t) {
    const m = (Date.now() - Date.parse(t)) / 60000;
    const ago = (n, one, many, nl) => n + T(n === 1 ? one : many, nl);
    return m < 5 ? T('online now', 'nu online') : m < 60 ? ago(Math.round(m), ' min ago', ' min ago', ' min geleden') : m < 1440 ? ago(Math.round(m / 60), ' hour ago', ' hours ago', ' uur geleden') : ago(Math.round(m / 1440), ' day ago', ' days ago', ' dagen geleden');
  }
})(window.App);
