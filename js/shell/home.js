/* Home screen: featured game, continue playing, filters, search and the game grid.
   Everything comes from the registry: not a single game name is hardcoded here. */
(function (App) {
  'use strict';
  const { h, icon, store } = App;
  const S = App.shell;
  const T = App.T;
  let filter = store.get('filter', 'all');
  let query = '';
  let preloaded = false;

  /* The 'Best' line on a card comes from the game itself (bestLabel). A game that isn't loaded yet
     (js/core/loader.js) shows the line it had the last time it was loaded on this device. Kept per player and
     language, outside "playdeck:" so it isn't synced: records change only while the game itself runs. */
  const BEST = 'playdeck-cache:best';
  let bestCache = null, bestDirty = false;
  function bestLabel(g) {
    if (!bestCache) { try { bestCache = JSON.parse(localStorage.getItem(BEST)) || {}; } catch (e) { bestCache = {}; } }
    const k = App.profile.active().id + ':' + App.lang + ':' + g.id;
    if (!App.loaded(g)) return bestCache[k] || null;
    const best = g.bestLabel ? safe(() => g.bestLabel(App.records(g.id))) : null;
    if ((bestCache[k] || null) !== best) {
      if (best == null) delete bestCache[k]; else bestCache[k] = best;
      if (!bestDirty) { bestDirty = true; setTimeout(() => { bestDirty = false; try { localStorage.setItem(BEST, JSON.stringify(bestCache)); } catch (e) {} }, 500); }
    }
    return best;
  }

  function card(g, i, meta) {
    const fav = S.favs.has(g.id);
    const best = bestLabel(g);
    const m = meta[g.id];
    const favBtn = h('button', { class: 'fav' + (fav ? ' on' : ''), 'aria-label': fav ? T('Remove from favourites', 'Verwijder uit favorieten') : T('Add to favourites', 'Voeg toe aan favorieten'),
      onclick: (e) => { e.stopPropagation(); S.favs.toggle(g.id); S.render(); } }, icon(fav ? 'starFill' : 'star'));
    const lt = App.levels.has(g) ? App.levels.totals(g) : null;
    const metaLine = lt && lt.passed ? [h('span', null, 'Level'), h('b', null, lt.passed + '/' + lt.count), h('span', { class: 'lv-stars' }, icon('starFill', 'on')), h('b', null, lt.stars)]
      : best ? [h('span', null, T('Best', 'Beste')), h('b', null, best)]
      : m && m.plays ? [h('b', null, m.plays), h('span', null, T(m.plays === 1 ? 'play' : 'plays', 'keer gespeeld'))]
      : catTag(g.cat);
    // The card itself is no button: the favourite button may not sit inside another control.
    // The game name is the button; its ::after stretches over the whole card (css/app.css .card-link).
    return h('div', { class: 'card', style: { animationDelay: Math.min(i * 18, 300) + 'ms' } },
      favBtn,
      g.badge ? h('span', { class: 'badge' }, g.badge) : null,
      S.gameIcon(g),
      h('div', null, h('h3', null, h('button', { class: 'card-link', onclick: () => S.go('#/' + g.id) }, g.name)), h('p', null, g.desc)),
      h('div', { class: 'meta' }, metaLine));
  }
  /** Filter values ('all', 'favs', category keys) stay internal; this is the displayed text. */
  const chipLabel = (c) => (c === 'all' ? T('All', 'Alles') : c === 'favs' ? T('Favourites', 'Favorieten') : App.catLabel(c));
  const catTag = S.catTag;
  function safe(fn) { try { return fn(); } catch (e) { return null; } }

  function matches(g, favs) {
    const q = query.trim().toLowerCase();
    if (filter === 'favs' && !favs.includes(g.id)) return false;
    if (App.CATS[filter] && g.cat !== filter) return false;
    return !q || (g.name + ' ' + g.desc + ' ' + g.cat + ' ' + App.catLabel(g.cat) + ' ' + (g.tags || '')).toLowerCase().includes(q);
  }

  function featuredCard(g) {
    const art = h('div', { class: 'f-art' }, (typeof g.preview === 'function' && safe(g.preview)) || S.gameIcon(g));
    // not loaded yet: the icon now, the game's own illustration as soon as the game file is in
    if (!App.loaded(g)) App.loadGame(g).then((real) => { const p = real && typeof real.preview === 'function' && safe(real.preview); if (p && art.isConnected) art.replaceChildren(p); });
    return h('button', { class: 'feature', onclick: () => S.go('#/' + g.id) },
      h('div', { class: 'f-body' },
        h('div', { class: 'f-tags' },
          catTag(g.cat),
          g.badge ? h('span', { class: 'badge' }, g.badge) : null),
        h('h3', null, g.name),
        h('p', null, g.desc),
        h('div', { class: 'f-cta' }, h('span', { class: 'btn primary' }, T('Play now', 'Speel nu'), icon('arrowR')))),
      art);
  }

  /** One line with this week's tasks; opens the daily screen, where the full card is. */
  function weekRow() {
    const w = App.progress.weekState();
    const next = w.quests.find((q) => !q.done);
    return h('button', { class: 'ps-daily ps-week' + (w.allDone ? ' done' : ''), onclick: () => S.go('#/daily') },
      S.art('star', 'mt-art'),
      h('div', null, h('b', null, T('Week ', 'Week ') + w.number + T(' · tasks', ' · weektaken')), h('small', null, next ? next.label + ' · ' + next.count + '/' + next.n : T('All three done. New tasks on Monday!', 'Alle drie voltooid. Maandag nieuwe taken!'))),
      h('div', { class: 'ps-dots' }, w.quests.map((q) => h('i', { class: q.done ? 'win' : '' }))));
  }

  /** Profile, daily challenge and play modes at the top of the home screen. */
  function playStrip() {
    const p = App.profile.active(), PR = App.progress;
    const st = PR.stats(), lv = PR.levelInfo(st.xp), streak = PR.currentStreak();
    const daily = PR.dailyGames(), done = PR.dailyDoneCount();
    const tile = (ic, title, sub, hash, color, n) => h('button', { class: 'mode-tile', onclick: () => S.go(hash) },
      S.art(ic, 'mt-art'), n ? h('span', { class: 'mt-badge', 'aria-label': T(n === 1 ? '1 game waiting for your move' : `${n} games waiting for your move`, n + ' keer aan zet') }, n) : null, h('b', null, title), h('small', null, sub));
    const turns = S.turns ? S.turns.count() : 0;
    return h('div', { class: 'play-strip' },
      h('div', { class: 'ps-top' },
        h('button', { class: 'ps-profile', onclick: () => S.go('#/profile') },
          App.profile.avatar(p, 44),
          h('div', { class: 'ps-main' },
            h('div', { class: 'ps-name' }, h('b', null, p.name), h('span', null, T('Level ', 'Niveau ') + lv.level + ' · ' + lv.title)),
            h('div', { class: 'progress' }, h('i', { style: { width: Math.round(lv.pct * 100) + '%' } }))),
          h('span', { class: 'ps-streak' + (streak ? ' on' : ''), title: T('Daily streak', 'Dagelijkse reeks') }, S.art('flame'), streak)),
        h('button', { class: 'ps-daily' + (done >= daily.length && daily.length ? ' done' : ''), onclick: () => S.go('#/daily') },
          S.art('calendar', 'mt-art'),
          h('div', null, h('b', null, T('Daily challenge #', 'Dagelijkse uitdaging #') + App.dayNumber()), h('small', null, done >= daily.length && daily.length ? T('All done. See you tomorrow!', 'Alles voltooid. Morgen weer!') : T(`${done} of ${daily.length} done · same puzzles for everyone`, done + ' van ' + daily.length + ' voltooid · iedereen dezelfde puzzels'))),
          h('div', { class: 'ps-dots' }, daily.map((g) => { const r = PR.dailyResult(g.id); return h('i', { class: r ? (r.win ? 'win' : 'lose') : '' }); })))),
      weekRow(),
      h('button', { class: 'surprise-btn', onclick: () => S.surprise() }, S.art('dice', 'mt-art'),
        h('div', null, h('b', null, T('Surprise me', 'Verras me')), h('small', null, T(`A random game, +${PR.SURPRISE_XP} XP bonus`, `Een willekeurig spel, +${PR.SURPRISE_XP} XP bonus`))), icon('arrowR', 'chev')),
      turns ? h('button', { class: 'turn-alert', onclick: () => S.go('#/turns') }, S.art('bell', 'mt-art', '#F2C641'),
        h('div', null, h('b', null, T('Your move', 'Jij bent aan zet')), h('small', null, turns === 1 ? T('In 1 game at your pace', 'In 1 potje Op je gemak') : T(`In ${turns} games at your pace`, 'In ' + turns + ' potjes Op je gemak'))), icon('arrowR', 'chev')) : null,
      h('div', { class: 'mode-tiles' },
        tile('trophy', T('Game night', 'Spelavond'), T('2 to 8 players', '2 tot 8 spelers'), '#/party', 'var(--c-cards)'),
        tile('nearby', T('Nearby', 'Dichtbij'), T('No internet needed', 'Zonder internet'), '#/nearby', 'var(--c-words)'),
        tile('online', 'Online', App.online.enabled() ? T('Play remotely', 'Speel op afstand') : T('Not connected', 'Niet verbonden'), '#/online', 'var(--c-logic)'),
        tile('clock', T('At your pace', 'Op je gemak'), turns ? T('Your move', 'Jij bent aan zet') : T('Take turns, whenever it suits you', 'Om de beurt, wanneer het uitkomt'), '#/turns', 'var(--c-board)', turns),
        tile('friends', T('Friends', 'Vrienden'), T('Leaderboards', 'Ranglijsten'), '#/friends', 'var(--c-arcade)'),
        tile('star', T('Gallery', 'Galerij'), T('Made by players', 'Gemaakt door spelers'), '#/gallery', 'var(--c-puzzle)'),
        tile('pencil', T('Make', 'Maken'), T('Your own puzzles and maps', 'Je eigen puzzels en kaarten'), '#/make', 'var(--c-puzzle)')));
  }

  /** 'Surprise me': a random game you can play alone, games you rarely play more often, never the one you just played.
      The round earns a bonus (js/shell/view.js, js/core/progress.js). Math.random is fine here: it picks a game,
      not game content. */
  /** The game 'Surprise me' would open now: never a game that needs other players, never the game you are
      in or played last, and games you played less often have a better chance. */
  S.surprisePick = function () {
    const meta = S.meta.all();
    const last = Object.keys(meta).sort((a, b) => (meta[b].last || 0) - (meta[a].last || 0))[0];
    const cur = S.current && S.current() ? S.current().game.id : null;
    let pool = App.games.filter((g) => g.surprise !== false && g.id !== last && g.id !== cur);
    if (!pool.length) pool = App.games.filter((g) => g.surprise !== false);
    const w = pool.map((g) => 1 / (1 + ((meta[g.id] && meta[g.id].plays) || 0)));
    let r = Math.random() * w.reduce((a, b) => a + b, 0), i = 0;
    while (i < pool.length - 1 && (r -= w[i]) > 0) i++;
    return pool[i].id;
  };
  S.surprise = function () {
    const id = S.surprisePick();
    S.pendingSurprise = id;
    if (location.hash === '#/' + id) S.go('#/' + id); else location.hash = '#/' + id;
  };

  S.renderHome = function () {
    const games = App.games, meta = S.meta.all(), favs = S.favs.all();
    const counts = { all: games.length, favs: favs.length };
    games.forEach((g) => (counts[g.cat] = (counts[g.cat] || 0) + 1));
    const cats = ['all', ...(favs.length ? ['favs'] : []), ...Object.keys(App.CATS).filter((c) => counts[c])];
    if (!cats.includes(filter)) filter = 'all';

    const gridEl = h('div', { class: 'grid' });
    const fill = () => {
      const list = games.filter((g) => matches(g, favs));
      gridEl.replaceChildren(...(list.length ? list.map((g, i) => card(g, i, meta)) : [h('div', { class: 'empty', style: { gridColumn: '1/-1' } }, T('No games found.', 'Geen spellen gevonden.'))]));
    };
    fill();

    const chips = h('div', { class: 'chips' }, cats.map((c) =>
      h('button', { class: 'chip' + (filter === c ? ' active' : ''), style: App.CATS[c] ? { '--c': App.CATS[c].color } : null, onclick: () => { filter = c; store.set('filter', c); S.render(); } },
        App.CATS[c] ? h('span', { class: 'sw', style: { background: App.CATS[c].color } }) : null, chipLabel(c), h('span', { class: 'n' }, counts[c] || 0))));

    const recent = games.filter((g) => meta[g.id] && meta[g.id].last).sort((a, b) => meta[b.id].last - meta[a.id].last).slice(0, 8);
    const featured = games.find((g) => g.featured);
    // the games you played last open instantly: load them while the browser has nothing else to do
    if (App.lazy && !preloaded) { preloaded = true; App.preloadGames(recent.slice(0, 6).map((g) => g.id)); }
    const hr = new Date().getHours();
    const greet = hr < 6 ? T('Good night', 'Goedenacht') : hr < 12 ? T('Good morning', 'Goedemorgen') : hr < 18 ? T('Good afternoon', 'Goedemiddag') : T('Good evening', 'Goedenavond');
    const showExtras = !query && filter === 'all';
    // Sections between the search field and the grid. Hidden live while typing, so
    // results show right under the field (on phones they otherwise land below the fold).
    const extras = [];
    const extra = (node) => (extras.push(node), node);
    const onSearch = (e) => {
      query = e.target.value;
      fill();
      const hide = !!query.trim() || filter !== 'all';
      extras.forEach((el) => (el.hidden = hide));
      if (hide && matchMedia('(max-width: 720px)').matches) e.target.closest('.search').scrollIntoView({ block: 'start' });
    };

    return h('main', { class: 'home' }, h('div', { class: 'wrap' },
      h('section', { class: 'hero' },
        App.link.up() ? null : h('div', { class: 'pill' }, h('span', { class: 'dot-live' }), T('Offline, everything still works', 'Offline, alles werkt gewoon')),
        h('h1', null, greet + '.', h('br'), h('span', { style: { color: 'var(--muted)' } }, T('What shall we play?', 'Wat spelen we?'))),
        h('p', null, T(`${games.length} games. No account, no ads, no internet needed.`, games.length + ' spellen. Geen account, geen advertenties, geen internet nodig.'))),
      showExtras ? playStrip() : null,
      h('div', { class: 'search' }, icon('search'),
        h('input', { type: 'search', placeholder: T('Search for a game…', 'Zoek een spel…'), value: query, 'aria-label': T('Search for a game', 'Zoek een spel'), oninput: onSearch }),
        h('kbd', null, '/')),
      showExtras && featured ? extra(h('div', null, h('div', { class: 'section-h' }, h('h2', null, T('Featured', 'Uitgelicht'))), featuredCard(featured))) : null,
      showExtras && recent.length ? extra(h('div', null,
        h('div', { class: 'section-h' }, h('h2', null, T('Continue playing', 'Verder spelen'))),
        h('div', { class: 'recent' }, recent.map((g) => h('div', { class: 'recent-item', onclick: () => S.go('#/' + g.id) }, S.gameIcon(g), h('b', null, g.name)))))) : null,
      h('div', { class: 'section-h' }, h('h2', null, T('All games', 'Alle spellen'))),
      chips,
      h('div', { style: { height: '12px' } }),
      gridEl,
      h('footer', { class: 'foot' },
        h('span', null, T('Playdeck · works fully offline · progress stays on this device', 'Playdeck · werkt volledig offline · voortgang blijft op dit apparaat')),
        h('span', { class: 'foot-links' },
          h('button', { onclick: () => S.go('#/welcome') }, T('About Playdeck', 'Over Playdeck')),
          h('button', { onclick: S.openSettings }, T('Settings', 'Instellingen'))))));
  };
})(window.App);
