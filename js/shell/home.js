/* Startscherm: uitgelicht spel, verder spelen, filters, zoeken en het spellenraster.
   Alles komt uit de registry: er staat hier geen enkele spelnaam hardcoded. */
(function (App) {
  'use strict';
  const { h, icon, store } = App;
  const S = App.shell;
  let filter = store.get('filter', 'Alles');
  let query = '';

  function card(g, i, meta) {
    const fav = S.favs.has(g.id);
    const best = g.bestLabel ? safe(() => g.bestLabel(App.records(g.id))) : null;
    const m = meta[g.id];
    const favBtn = h('button', { class: 'fav' + (fav ? ' on' : ''), 'aria-label': fav ? 'Verwijder uit favorieten' : 'Voeg toe aan favorieten',
      onclick: (e) => { e.stopPropagation(); S.favs.toggle(g.id); S.render(); } }, icon(fav ? 'starFill' : 'star'));
    const lt = App.levels.has(g) ? App.levels.totals(g) : null;
    const metaLine = lt && lt.passed ? [h('span', null, 'Level'), h('b', null, lt.passed + '/' + lt.count), h('span', { class: 'lv-stars' }, icon('starFill', 'on')), h('b', null, lt.stars)]
      : best ? [h('span', null, 'Beste'), h('b', null, best)]
      : m && m.plays ? [h('b', null, m.plays), h('span', null, 'keer gespeeld')]
      : catTag(g.cat);
    return h('div', { class: 'card', role: 'button', tabindex: 0, style: { animationDelay: Math.min(i * 18, 300) + 'ms' },
      onclick: () => S.go('#/' + g.id), onkeydown: (e) => { if (e.key === 'Enter') S.go('#/' + g.id); } },
      favBtn,
      g.badge ? h('span', { class: 'badge' }, g.badge) : null,
      S.gameIcon(g),
      h('div', null, h('h3', null, g.name), h('p', null, g.desc)),
      h('div', { class: 'meta' }, metaLine));
  }
  const catTag = (cat) => h('span', { class: 'cat-tag', style: { '--c': App.CATS[cat].color } }, h('i', { class: 'sw' }), cat);
  function safe(fn) { try { return fn(); } catch (e) { return null; } }

  function matches(g, favs) {
    const q = query.trim().toLowerCase();
    if (filter === 'Favorieten' && !favs.includes(g.id)) return false;
    if (App.CATS[filter] && g.cat !== filter) return false;
    return !q || (g.name + ' ' + g.desc + ' ' + g.cat + ' ' + (g.tags || '')).toLowerCase().includes(q);
  }

  function featuredCard(g) {
    return h('button', { class: 'feature', onclick: () => S.go('#/' + g.id) },
      h('div', { class: 'f-body' },
        h('div', { class: 'f-tags' },
          catTag(g.cat),
          g.badge ? h('span', { class: 'badge' }, g.badge) : null),
        h('h3', null, g.name),
        h('p', null, g.desc),
        h('div', { class: 'f-cta' }, h('span', { class: 'btn primary' }, 'Speel nu', icon('arrowR')))),
      h('div', { class: 'f-art' }, g.preview ? safe(g.preview) : S.gameIcon(g)));
  }

  /** Profiel, dagelijkse uitdaging en speelvormen bovenaan het startscherm. */
  function playStrip() {
    const p = App.profile.active(), PR = App.progress;
    const st = PR.stats(), lv = PR.levelInfo(st.xp), streak = PR.currentStreak();
    const daily = PR.dailyGames(), done = PR.dailyDoneCount();
    const tile = (ic, title, sub, hash, color, n) => h('button', { class: 'mode-tile', onclick: () => S.go(hash) },
      S.art(ic, 'mt-art'), n ? h('span', { class: 'mt-badge', 'aria-label': n + ' keer aan zet' }, n) : null, h('b', null, title), h('small', null, sub));
    const turns = S.turns ? S.turns.count() : 0;
    return h('div', { class: 'play-strip' },
      h('div', { class: 'ps-top' },
        h('button', { class: 'ps-profile', onclick: () => S.go('#/profile') },
          App.profile.avatar(p, 44),
          h('div', { class: 'ps-main' },
            h('div', { class: 'ps-name' }, h('b', null, p.name), h('span', null, 'Niveau ' + lv.level + ' · ' + lv.title)),
            h('div', { class: 'progress' }, h('i', { style: { width: Math.round(lv.pct * 100) + '%' } }))),
          h('span', { class: 'ps-streak' + (streak ? ' on' : ''), title: 'Dagelijkse reeks' }, S.art('flame'), streak)),
        h('button', { class: 'ps-daily' + (done >= daily.length && daily.length ? ' done' : ''), onclick: () => S.go('#/daily') },
          S.art('calendar', 'mt-art'),
          h('div', null, h('b', null, 'Dagelijkse uitdaging #' + App.dayNumber()), h('small', null, done >= daily.length && daily.length ? 'Alles voltooid. Morgen weer!' : done + ' van ' + daily.length + ' voltooid · iedereen dezelfde puzzels')),
          h('div', { class: 'ps-dots' }, daily.map((g) => { const r = PR.dailyResult(g.id); return h('i', { class: r ? (r.win ? 'win' : 'lose') : '' }); })))),
      turns ? h('button', { class: 'turn-alert', onclick: () => S.go('#/beurten') }, S.art('bell', 'mt-art', '#F2C641'),
        h('div', null, h('b', null, 'Jij bent aan zet'), h('small', null, turns === 1 ? 'In 1 potje Op je gemak' : 'In ' + turns + ' potjes Op je gemak')), icon('arrowR', 'chev')) : null,
      h('div', { class: 'mode-tiles' },
        tile('trophy', 'Spelavond', '2 tot 8 spelers', '#/party', 'var(--c-kaart)'),
        tile('nearby', 'Dichtbij', 'Zonder internet', '#/nearby', 'var(--c-woord)'),
        tile('online', 'Online', App.online.enabled() ? 'Speel op afstand' : 'Niet verbonden', '#/online', 'var(--c-logica)'),
        tile('clock', 'Op je gemak', turns ? 'Jij bent aan zet' : 'Om de beurt, wanneer het uitkomt', '#/beurten', 'var(--c-bord)', turns),
        tile('friends', 'Vrienden', 'Ranglijsten', '#/friends', 'var(--c-arcade)')));
  }

  S.renderHome = function () {
    const games = App.games, meta = S.meta.all(), favs = S.favs.all();
    const counts = { Alles: games.length, Favorieten: favs.length };
    games.forEach((g) => (counts[g.cat] = (counts[g.cat] || 0) + 1));
    const cats = ['Alles', ...(favs.length ? ['Favorieten'] : []), ...Object.keys(App.CATS).filter((c) => counts[c])];
    if (!cats.includes(filter)) filter = 'Alles';

    const gridEl = h('div', { class: 'grid' });
    const fill = () => {
      const list = games.filter((g) => matches(g, favs));
      gridEl.replaceChildren(...(list.length ? list.map((g, i) => card(g, i, meta)) : [h('div', { class: 'empty', style: { gridColumn: '1/-1' } }, 'Geen spellen gevonden.')]));
    };
    fill();

    const chips = h('div', { class: 'chips' }, cats.map((c) =>
      h('button', { class: 'chip' + (filter === c ? ' active' : ''), style: App.CATS[c] ? { '--c': App.CATS[c].color } : null, onclick: () => { filter = c; store.set('filter', c); S.render(); } },
        App.CATS[c] ? h('span', { class: 'sw', style: { background: App.CATS[c].color } }) : null, c, h('span', { class: 'n' }, counts[c] || 0))));

    const recent = games.filter((g) => meta[g.id] && meta[g.id].last).sort((a, b) => meta[b.id].last - meta[a.id].last).slice(0, 8);
    const featured = games.find((g) => g.featured);
    const hr = new Date().getHours();
    const greet = hr < 6 ? 'Goedenacht' : hr < 12 ? 'Goedemorgen' : hr < 18 ? 'Goedemiddag' : 'Goedenavond';
    const showExtras = !query && filter === 'Alles';

    return h('main', { class: 'home' }, h('div', { class: 'wrap' },
      h('section', { class: 'hero' },
        navigator.onLine ? null : h('div', { class: 'pill' }, h('span', { class: 'dot-live' }), 'Offline, alles werkt gewoon'),
        h('h1', null, greet + '.', h('br'), h('span', { style: { color: 'var(--muted)' } }, 'Wat spelen we?')),
        h('p', null, games.length + ' spellen. Geen account, geen advertenties, geen internet nodig.')),
      showExtras ? playStrip() : null,
      h('div', { class: 'search' }, icon('search'),
        h('input', { type: 'search', placeholder: 'Zoek een spel…', value: query, 'aria-label': 'Zoek een spel', oninput: (e) => { query = e.target.value; fill(); } }),
        h('kbd', null, '/')),
      showExtras && featured ? [h('div', { class: 'section-h' }, h('h2', null, 'Uitgelicht')), featuredCard(featured)] : null,
      showExtras && recent.length ? [
        h('div', { class: 'section-h' }, h('h2', null, 'Verder spelen')),
        h('div', { class: 'recent' }, recent.map((g) => h('div', { class: 'recent-item', onclick: () => S.go('#/' + g.id) }, S.gameIcon(g), h('b', null, g.name)))),
      ] : null,
      h('div', { class: 'section-h' }, h('h2', null, 'Alle spellen')),
      chips,
      h('div', { style: { height: '12px' } }),
      gridEl,
      h('footer', { class: 'foot' },
        h('span', null, 'Playdeck · werkt volledig offline · voortgang blijft op dit apparaat'),
        h('span', { class: 'foot-links' },
          h('button', { onclick: () => S.go('#/welkom') }, 'Over Playdeck'),
          h('button', { onclick: S.openSettings }, 'Instellingen')))));
  };
})(window.App);
