/* Schermen buiten een spel: dagelijkse uitdaging, duel ontvangen, profiel, vrienden en ranglijsten.
   Elk scherm is een functie (root, param) die via S.screens geregistreerd wordt; main.js routeert. */
(function (App) {
  'use strict';
  const { h, icon } = App;
  const S = App.shell;
  const PR = App.progress;
  S.screens = S.screens || {};

  /** Basislayout voor een scherm met eigen bovenbalk. */
  S.page = function (root, title, sub, body, opts) {
    opts = opts || {};
    root.replaceChildren(
      h('header', { class: 'topbar game-top' }, h('div', { class: 'wrap' },
        h('button', { class: 'icon-btn bordered', 'aria-label': 'Terug', onclick: () => (opts.back ? opts.back() : S.go('#/')) }, icon('back')),
        h('div', { class: 'game-title' }, h('b', null, title), sub ? h('small', null, sub) : null),
        h('div', { class: 'spacer' }), opts.actions || null)),
      h('main', { class: 'page' }, h('div', { class: 'page-wrap' }, body)));
    window.scrollTo(0, 0);
  };
  /** Segmented control buiten een spel. */
  S.seg = function (options, value, onChange) {
    const el = h('div', { class: 'seg scroll' });
    options.forEach(([v, label]) => el.appendChild(h('button', { class: v === value ? 'active' : '', onclick: (e) => {
      el.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === e.currentTarget));
      onChange(v);
    } }, label)));
    return el;
  };
  const section = (title, ...kids) => h('section', { class: 'pg-sec' }, title ? h('h2', { class: 'pg-h' }, title) : null, ...kids);

  /* ---------- dagelijkse uitdaging ---------- */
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
        h('div', { class: 'dr-main' }, h('b', null, g.name), h('small', { class: 'dr-sub' }, r ? (r.win ? 'Voltooid · ' + PR.formatScore(g, r.score) : 'Niet gehaald') : levelText(PR.dailyOptions(g)))),
        r ? h('span', { class: 'dr-state ' + (r.win ? 'win' : 'lose') }, icon(r.win ? 'check' : 'x')) : h('span', { class: 'btn sm primary' }, 'Speel'));
      if (App.online.enabled()) App.online.dailyCount(g).then((c) => { if (c && c.players) row.querySelector('.dr-sub').append(' · ' + c.players + ' spelers vandaag'); }).catch(() => {});
      return row;
    }));
    S.page(root, 'Dagelijkse uitdaging', '#' + App.dayNumber() + ' · ' + new Date().toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' }), [
      h('div', { class: 'daily-hero' },
        h('div', { class: 'dh-streak' + (streak ? ' on' : '') }, S.art('flame'), h('b', null, streak), h('span', null, streak === 1 ? 'dag reeks' : 'dagen reeks')),
        h('div', { class: 'dh-main' },
          h('b', null, done + ' van ' + games.length + ' voltooid'),
          h('div', { class: 'progress' }, h('i', { style: { width: (done / Math.max(1, games.length)) * 100 + '%' } })),
          h('small', null, 'Nieuwe puzzels over ' + Math.floor(left / 60) + ' u ' + (left % 60) + ' min. Iedereen speelt dezelfde puzzels; alleen je eerste poging telt.'))),
      list,
      done ? h('button', { class: 'btn block', onclick: () => App.share({ text: dailySummary(), url: location.origin + location.pathname + '#/daily' }) }, icon('share'), 'Deel je dag') : null,
      App.online.enabled() ? section('Ranglijsten van vandaag', boardTabs(games)) : h('p', { class: 'pg-note' }, 'Ga online om de wereldranglijst van vandaag te zien.'),
    ]);
  };
  function levelText(o) { return Object.values(o || {}).map((v) => ({ easy: 'Makkelijk', normal: 'Normaal', medium: 'Normaal', hard: 'Moeilijk', expert: 'Expert' }[v] || (typeof v === 'number' && v > 4 ? v + '×' + v : v))).join(' · ') || 'Standaard'; }
  function dailySummary() {
    const games = PR.dailyGames();
    return 'Playdeck #' + App.dayNumber() + '\n' + games.map((g) => { const r = PR.dailyResult(g.id); return (r ? (r.win ? '🟩' : '🟥') : '⬜') + ' ' + g.name + (r && r.win ? ' ' + PR.formatScore(g, r.score) : ''); }).join('\n') + '\n🔥 ' + PR.currentStreak();
  }
  function boardTabs(games) {
    const wrap = h('div', { class: 'board-wrap' });
    const body = h('div', { class: 'lb' });
    const load = (g) => {
      body.replaceChildren(h('p', { class: 'pg-note' }, 'Laden…'));
      App.online.dailyBoard(g).then((rows) => {
        const me = App.online.friendCode();
        body.replaceChildren(...(rows && rows.length ? rows.map((r) => h('div', { class: 'lb-row' + (r.friend_code === me ? ' me' : '') }, h('span', { class: 'lb-rank' }, r.rank), h('span', { class: 'lb-av' }, r.avatar), h('b', null, r.name), h('span', { class: 'lb-sc' }, PR.formatScore(g, r.score)))) : [h('p', { class: 'pg-note' }, 'Nog niemand heeft deze uitdaging vandaag opgelost. Wees de eerste!')]));
      }).catch(() => body.replaceChildren(h('p', { class: 'pg-note' }, 'Ranglijst niet beschikbaar.')));
    };
    wrap.append(S.seg(games.map((g) => [g.id, g.name]), games[0] && games[0].id, (id) => load(App.byId[id])), body);
    if (games[0]) load(games[0]);
    return wrap;
  }

  /* ---------- duel ontvangen ---------- */
  S.screens.duel = function (root, code) {
    const d = App.duel.decode(decodeURIComponent(code || ''));
    if (!d) {
      return S.page(root, 'Duel', null, [h('div', { class: 'empty' }, h('p', null, 'Deze duelcode klopt niet of is beschadigd.'), h('button', { class: 'btn', onclick: () => S.go('#/') }, 'Naar het menu'))]);
    }
    const game = App.byId[d.game];
    const played = App.store.get('duel:played:' + d.code.slice(-12), null);
    S.page(root, 'Uitdaging', game.name, [
      h('div', { class: 'duel-card' },
        h('div', { class: 'duel-av' }, d.avatar),
        h('h1', null, d.name + ' daagt je uit'),
        h('p', null, 'voor ', h('b', null, game.name), levelText(d.options) !== 'Standaard' ? ' (' + levelText(d.options) + ')' : ''),
        h('div', { class: 'duel-score' }, h('span', null, d.win ? 'Te verslaan' : 'Resultaat'), h('b', null, d.win ? PR.formatScore(game, d.score) : 'Niet gehaald')),
        h('p', { class: 'sub' }, 'Je speelt exact dezelfde puzzel. ' + (game.score.better === 'min' ? 'Lager is beter.' : 'Hoger is beter.')),
        played ? h('p', { class: 'pg-note' }, 'Je hebt dit duel al gespeeld. Je kunt het opnieuw spelen, maar alleen de eerste keer telt voor de onderlinge stand.') : null,
        h('button', { class: 'btn primary block lg', onclick: () => {
          App.store.set('duel:played:' + d.code.slice(-12), Date.now());
          S.mount(game, root, { mode: played ? 'solo' : 'duel', seed: d.seed, options: d.options, duel: d });
        } }, icon('swords'), played ? 'Opnieuw spelen' : 'Accepteer de uitdaging')),
    ]);
  };

  /* ---------- profiel ---------- */
  S.screens.profile = function (root) {
    const p = App.profile.active(), st = PR.stats(), lv = PR.levelInfo(st.xp), got = PR.unlocked();
    const all = PR.allAchievements();
    const rivals = Object.entries(PR.rivals()).sort((a, b) => b[1].last - a[1].last);
    const fav = Object.entries(st.perGame).sort((a, b) => b[1].played - a[1].played).slice(0, 5);
    S.page(root, 'Profiel', lv.title, [
      h('div', { class: 'pf-head' },
        h('button', { class: 'pf-av', onclick: () => editProfile(p, () => S.screens.profile(root)), 'aria-label': 'Profiel bewerken' }, App.profile.avatar(p, 72)),
        h('div', { class: 'pf-main' },
          h('h1', null, p.name),
          h('div', { class: 'pf-lv' }, h('b', null, 'Niveau ' + lv.level), h('span', null, lv.title)),
          h('div', { class: 'progress' }, h('i', { style: { width: lv.pct * 100 + '%' } })),
          h('small', null, lv.into + ' / ' + lv.need + ' XP naar niveau ' + (lv.level + 1)))),
      h('div', { class: 'pf-stats' },
        stat('Potjes', st.played), stat('Gewonnen', st.wins), stat('Reeks', PR.currentStreak() + ' 🔥'), stat('Beste reeks', st.bestStreak), stat('Duels', st.duelWins + ' – ' + st.duelLosses), stat('Prestaties', Object.keys(got).length + '/' + all.length), stat('Levels', App.levels.totalsAll().passed), stat('Sterren', App.levels.totalsAll().stars + ' ★')),
      App.cloud && App.cloud.available() ? section('Account', S.cloudCard()) : null,
      profilesSection(root),
      section('Prestaties', achGrid(all.filter((a) => !a.game), got)),
      section('Prestaties per spel', h('div', { class: 'ach-games' }, App.games.map((g) => {
        const list = all.filter((a) => a.game === g.id);
        if (!list.length) return null;
        const n = list.filter((a) => got[a.id]).length;
        return h('details', { class: 'ach-game' },
          h('summary', null, S.gameIcon(g), h('b', null, g.name), h('small', null, n + '/' + list.length)),
          achGrid(list.map((a) => Object.assign({}, a, { name: a.name.replace(g.name + ': ', '') })), got));
      }))),
      rivals.length ? section('Rivalen', h('div', { class: 'rivals' }, rivals.map(([name, r]) => h('div', { class: 'rival' },
        h('b', null, name), h('span', { class: 'rv-score ' + (r.w > r.l ? 'win' : r.w < r.l ? 'lose' : '') }, r.w + ' – ' + r.l), h('small', null, Object.keys(r.games).map((g) => (App.byId[g] || {}).name).filter(Boolean).join(', ')))))) : null,
      fav.length ? section('Meest gespeeld', h('div', { class: 'rivals' }, fav.map(([id, x]) => App.byId[id] ? h('div', { class: 'rival', onclick: () => S.go('#/' + id), style: { cursor: 'pointer' } }, h('b', null, App.byId[id].name), h('span', { class: 'rv-score' }, x.played + '×'), h('small', null, x.wins + ' gewonnen')) : null))) : null,
    ]);
  };
  const stat = (l, v) => h('div', { class: 'stat' }, h('span', null, l), h('b', null, v));
  const achGrid = (list, got) => h('div', { class: 'ach-grid' }, list.map((a) => h('div', { class: 'ach' + (got[a.id] ? ' got' : '') },
    S.medal(a.icon || 'medal', !!got[a.id]), h('div', null, h('b', null, a.name), h('small', null, a.desc)))));

  function profilesSection(root) {
    const list = App.profile.list(), act = App.profile.active();
    return section('Spelers op dit toestel', h('div', { class: 'pf-list' },
      list.map((p) => h('button', { class: 'pf-chip' + (p.id === act.id ? ' active' : ''), onclick: () => { App.profile.setActive(p.id); App.toast('Gewisseld naar ' + p.name); S.screens.profile(root); } }, App.profile.avatar(p, 28), p.name)),
      h('button', { class: 'pf-chip add', onclick: () => editProfile(null, () => S.screens.profile(root)) }, icon('plus'), 'Speler toevoegen')));
  }

  /** Profiel aanmaken of bewerken (naam, avatar, kleur). */
  function editProfile(p, done) {
    const isNew = !p;
    let avatar = p ? p.avatar : App.pick(App.profile.AVATARS), color = p ? p.color : App.pick(App.profile.COLORS);
    const name = h('input', { class: 'input', value: p ? p.name : '', placeholder: 'Naam', maxlength: 20 });
    const preview = h('div', { class: 'pf-preview' });
    const upd = () => preview.replaceChildren(App.profile.avatar({ avatar, color }, 64));
    const avGrid = h('div', { class: 'av-grid' }, App.profile.AVATARS.map((a) => h('button', { class: 'av-opt', onclick: () => { avatar = a; upd(); } }, a)));
    const colGrid = h('div', { class: 'col-grid' }, App.profile.COLORS.map((c) => h('button', { class: 'col-opt', style: { background: c }, onclick: () => { color = c; upd(); }, 'aria-label': 'kleur' })));
    upd();
    App.modal((close) => [
      h('h2', null, isNew ? 'Nieuwe speler' : 'Profiel bewerken'),
      preview, name, avGrid, colGrid,
      h('div', { class: 'actions' },
        !isNew && App.profile.list().length > 1 ? h('button', { class: 'btn', style: { color: 'var(--bad)' }, onclick: () => { if (confirm('Speler ' + p.name + ' en alle voortgang verwijderen?')) { App.profile.remove(p.id); close(); done(); } } }, 'Verwijder') : null,
        h('button', { class: 'btn primary', onclick: () => {
          const n = name.value.trim() || 'Speler';
          if (isNew) { const np = App.profile.add(n, avatar, color); App.profile.setActive(np.id); } else App.profile.update(p.id, { name: n, avatar, color });
          App.online.enabled() && App.online.syncProfile().catch(() => {});
          close(); done();
        } }, 'Opslaan')),
    ]);
    setTimeout(() => name.focus(), 80);
  }
  S.editProfile = editProfile;

  /* ---------- vrienden & ranglijsten (online) ---------- */
  S.screens.friends = function (root) {
    if (!App.online.enabled()) {
      return S.page(root, 'Vrienden', 'Online', [h('div', { class: 'empty' }, icon('globe'), h('p', null, navigator.onLine ? 'Online spelen is nog niet ingesteld op deze installatie.' : 'Je bent offline. Vrienden en ranglijsten zijn zichtbaar zodra je weer internet hebt.'), h('p', { class: 'pg-note' }, 'Dagelijkse uitdagingen, duels via link, spelavond en Dichtbij werken wel gewoon.'))]);
    }
    const list = h('div', { class: 'friends' }, h('p', { class: 'pg-note' }, 'Laden…'));
    const top = h('div', { class: 'lb' });
    const codeEl = h('b', { class: 'fc' }, '······');
    const input = h('input', { class: 'input', placeholder: 'Vriendcode, bijv. K7QX2M', maxlength: 6, style: { textTransform: 'uppercase' } });
    const daily = PR.dailyGames();
    function loadFriends() {
      App.online.friends().then((rows) => {
        const me = App.online.friendCode();
        rows.sort((a, b) => b.xp - a.xp);
        list.replaceChildren(...rows.map((f) => h('div', { class: 'friend' + (f.friend_code === me ? ' me' : '') },
          h('span', { class: 'lb-av' }, f.avatar),
          h('div', { class: 'fr-main' }, h('b', null, f.name + (f.friend_code === me ? ' (jij)' : '')), h('small', null, 'Niveau ' + f.level + ' · ' + seen(f.last_seen))),
          h('div', { class: 'fr-daily' }, daily.map((g) => { const r = f.today && f.today[g.id]; return h('span', { class: 'fd ' + (r ? (r.win ? 'win' : 'lose') : ''), title: g.name + (r && r.win ? ': ' + PR.formatScore(g, r.score) : '') }); })))));
        if (rows.length <= 1) list.append(h('p', { class: 'pg-note' }, 'Nog geen vrienden. Deel je vriendcode of voeg iemand toe met diens code.'));
      }).catch((e) => list.replaceChildren(h('p', { class: 'pg-note' }, 'Kon vrienden niet laden: ' + e.message)));
    }
    App.online.account().then((a) => { codeEl.textContent = a.friend_code; App.online.syncProfile().catch(() => {}); loadFriends(); }).catch((e) => list.replaceChildren(h('p', { class: 'pg-note' }, 'Geen verbinding met de server.')));
    App.online.topPlayers().then((rows) => top.replaceChildren(...rows.slice(0, 20).map((r) => h('div', { class: 'lb-row' }, h('span', { class: 'lb-rank' }, r.rank), h('span', { class: 'lb-av' }, r.avatar), h('b', null, r.name), h('span', { class: 'lb-sc' }, 'Niv. ' + r.level))))).catch(() => {});
    S.page(root, 'Vrienden', 'Online', [
      h('div', { class: 'fc-card' }, h('div', null, h('small', null, 'Jouw vriendcode'), codeEl),
        h('button', { class: 'btn sm', onclick: () => App.share({ text: 'Speel mee in Playdeck! Mijn vriendcode: ' + codeEl.textContent, url: location.origin + location.pathname + '#/friends/' + codeEl.textContent }) }, icon('share'), 'Deel')),
      h('div', { class: 'g-row', style: { maxWidth: 'none' } }, input, h('button', { class: 'btn primary', onclick: () => {
        App.online.addFriend(input.value).then((f) => { App.toast(f.avatar + ' ' + f.name + ' is toegevoegd'); input.value = ''; loadFriends(); }).catch((e) => App.toast(/unknown/.test(e.message) ? 'Onbekende code' : /own/.test(e.message) ? 'Dat is je eigen code' : 'Toevoegen mislukt'));
      } }, 'Voeg toe')),
      section('Vrienden vandaag', list),
      section('Wereldranglijst', top),
    ]);
  };
  // #/friends/<code>: toevoegen via gedeelde link
  S.screens.friendlink = function (root, code) {
    S.screens.friends(root);
    if (App.online.enabled() && code) App.online.addFriend(code).then((f) => App.toast(f.avatar + ' ' + f.name + ' is nu je vriend')).catch(() => {});
  };
  function seen(t) {
    const m = (Date.now() - Date.parse(t)) / 60000;
    return m < 5 ? 'nu online' : m < 60 ? Math.round(m) + ' min geleden' : m < 1440 ? Math.round(m / 60) + ' uur geleden' : Math.round(m / 1440) + ' dagen geleden';
  }
})(window.App);
