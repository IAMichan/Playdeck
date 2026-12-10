/* Changelog and credits: who added which game and when, who changed it later, and who else Playdeck builds on.
   All of it comes from the games themselves (by, added and changes in App.register), so no extra file is needed.
   #/changelog · #/credits, opened from Settings; the settings of every game show its makers and its changes
   (S.gameCredits). Not needed for the first screen: S.lazy('credits') in js/shell/party.js loads it with
   css/credits.css. */
(function (App) {
  'use strict';
  const { h, icon, T } = App;
  const S = App.shell;
  S.screens = S.screens || {};

  const REPO = 'https://github.com/IAMichan/playdeck';
  /** Code and content from others that ships with Playdeck (also in THIRD_PARTY_NOTICES.md). */
  const THIRD_PARTY = [
    { name: 'QR Code Generator', by: 'Kazuhiko Arase', license: 'MIT', url: 'https://github.com/kazuhikoarase/qrcode-generator', what: () => T('Draws the QR codes for Nearby', 'Tekent de QR-codes voor Dichtbij') },
    { name: 'jsQR', by: 'Cosmo Wolfe', license: 'Apache 2.0', url: 'https://github.com/cozmo/jsQR', what: () => T('Reads QR codes with the camera', 'Leest QR-codes met de camera') },
    { name: 'wordfreq', by: 'Robyn Speer', license: 'MIT, CC BY-SA 4.0', url: 'https://github.com/rspeer/wordfreq', what: () => T('Frequency list behind the Dutch word lists', 'Frequentielijst achter de Nederlandse woordenlijsten') },
    { name: 'OpenTaal', by: 'Stichting OpenTaal', license: 'BSD, CC BY 3.0', url: 'https://www.opentaal.org', what: () => T('Checks the Dutch word lists', 'Controleert de Nederlandse woordenlijsten') },
  ];

  const day = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString(App.locale, { day: 'numeric', month: 'long', year: 'numeric' });
  const ext = (href, ...kids) => h('a', { href, target: '_blank', rel: 'noopener' }, ...kids);
  const extBtn = (href, ...kids) => h('a', { class: 'btn', href, target: '_blank', rel: 'noopener' }, ...kids);
  const authorLink = (name) => ext(App.authorUrl(name), '@' + name);
  /** "@a, @b and @c" as links. */
  const authorList = (names) => names.flatMap((n, i) => [i ? (i === names.length - 1 ? T(' and ', ' en ') : ', ') : null, authorLink(n)]).filter(Boolean);

  const allCredits = () => h('button', { class: 'link-btn', onclick: () => { document.querySelectorAll('.modal-bg').forEach((m) => m.remove()); S.go('#/credits'); } }, T('All credits', 'Alle credits'));
  const nChanges = (n) => T(n === 1 ? '1 change' : n + ' changes', n === 1 ? '1 aanpassing' : n + ' aanpassingen');

  /** Makers section in the settings of a game: who made it and everyone who changed it since (compact chips,
      the makers first; a long list folds after PEOPLE), then every change as a timeline grouped by day, newest
      first. A long history opens STEP changes at a time and folds back. */
  const PEOPLE = 6, FOLD = 4, STEP = 10;
  S.gameCredits = function (game) {
    const people = App.contributors(game), changes = App.changes(game);
    const person = (c) => h('div', { class: 'gc-person' + (c.maker ? ' maker' : '') },
      h('span', { class: 'cr-avatar', 'aria-hidden': 'true' }, c.name[0].toUpperCase()),
      h('b', null, authorLink(c.name)),
      c.maker ? h('span', { class: 'gc-tag' }, T('Maker', 'Maker')) : null,
      c.changes ? h('span', { class: 'gc-n', title: nChanges(c.changes) }, h('span', { class: 'gc-sr' }, ' · '), String(c.changes), h('span', { class: 'gc-sr' }, ' ' + T(c.changes === 1 ? 'change' : 'changes', c.changes === 1 ? 'aanpassing' : 'aanpassingen'))) : null);
    const crowd = h('div', { class: 'gc-people' });
    const drawPeople = (all) => {
      const fold = !all && people.length > PEOPLE + 1; // never fold away just one
      crowd.replaceChildren();
      App.append(crowd, [(fold ? people.slice(0, PEOPLE) : people).map(person),
        fold ? h('button', { type: 'button', class: 'gc-person gc-all', 'aria-label': T(`Show all ${people.length} people`, `Toon alle ${people.length} mensen`), onclick: () => drawPeople(true) },
          '+' + (people.length - PEOPLE)) : null]);
    };
    drawPeople(false);

    // the changes by day, and the day the game was added at the bottom
    const entry = (c) => h('li', { class: 'gc-change' }, h('p', null, c.what), h('div', { class: 'gc-meta' }, ...authorList(c.by)));
    const day1 = (date, kids, cls) => h('li', { class: 'gc-day' + (cls ? ' ' + cls : '') },
      h('time', { class: 'gc-date', datetime: date }, day(date)), h('ol', { class: 'gc-changes' }, kids));
    const list = h('ol', { class: 'gc-timeline' });
    const foot = h('div', { class: 'gc-fold' });
    let shown = Math.min(FOLD, changes.length);
    const draw = () => {
      const days = [];
      changes.slice(0, shown).forEach((c) => { const last = days[days.length - 1]; if (last && last.date === c.date) last.items.push(c); else days.push({ date: c.date, items: [c] }); });
      const left = changes.length - shown;
      list.replaceChildren();
      App.append(list, [days.map((d) => day1(d.date, d.items.map(entry))),
        left > 0 ? h('li', { class: 'gc-gap', 'aria-hidden': 'true' }) : null,
        game.added ? day1(game.added, h('li', { class: 'gc-change' }, h('p', null, T('Added the game to Playdeck', 'Heeft het spel aan Playdeck toegevoegd')),
          h('div', { class: 'gc-meta' }, ...authorList(App.authors(game)))), 'gc-birth') : null]);
      foot.replaceChildren();
      App.append(foot, [
        left > 0 ? h('button', { type: 'button', class: 'btn sm', onclick: () => { shown = Math.min(changes.length, shown + STEP); draw(); } },
          App.icon('chevD'), left > STEP ? T(`Show ${STEP} more · ${left} left`, `Toon er ${STEP} meer · nog ${left}`) : T(`Show the other ${left}`, `Toon de andere ${left}`)) : null,
        shown > FOLD ? h('button', { type: 'button', class: 'btn sm ghost', onclick: () => { shown = FOLD; draw(); list.scrollIntoView({ block: 'nearest' }); } },
          T('Show fewer', 'Minder tonen')) : null]);
      foot.hidden = !foot.childNodes.length;
    };
    draw();
    return h('section', { class: 'gc', 'aria-label': T('Makers', 'Makers') },
      h('div', { class: 'gc-head' },
        h('span', { class: 'opt-label' }, T('Makers', 'Makers')),
        changes.length ? h('span', { class: 'gc-count' }, nChanges(changes.length)) : null),
      people.length ? crowd : null,
      changes.length || game.added ? [list, foot] : null,
      game.credits ? h('p', { class: 'gc-thanks' }, h('b', null, T('With thanks to ', 'Met dank aan ')), game.credits) : null,
      h('p', { class: 'gc-foot' },
        T('Improved this game? Add yourself to ', 'Dit spel verbeterd? Zet jezelf in '), h('code', null, 'changes'),
        T(' in your pull request. ', ' in je pull request. '), allCredits()));
  };

  const tabs = (tab) => S.tabs([['changelog', T('New games', 'Nieuwe spellen')], ['credits', 'Credits']], tab, (v) => S.go('#/' + v));
  /** Back to Settings, where these screens are opened from. */
  const back = () => S.go('#/settings');

  /** Changelog: new games and changes to games by date, newest first, with who made them. */
  S.screens.changelog = function (root) {
    const byDay = {};
    const add = (d, item) => { (byDay[d] = byDay[d] || []).push(item); };
    App.games.forEach((g) => {
      if (g.added) add(g.added, { g, by: App.authors(g) });
      App.changes(g).forEach((c) => add(c.date, { g, by: c.by, what: c.what }));
    });
    const days = Object.keys(byDay).sort().reverse();
    const row = (it) => h('div', { class: 'cl-row' + (it.what ? ' cl-change' : '') },
      S.gameIcon(it.g),
      h('div', { class: 'cl-main' },
        h('button', { class: 'cl-name', onclick: () => S.go('#/' + it.g.id) }, it.g.name),
        it.what ? h('span', { class: 'cl-what' }, it.what) : null,
        h('small', null, it.by.length ? [it.what ? T('Changed by ', 'Aangepast door ') : T('Added by ', 'Toegevoegd door '), ...authorList(it.by)] : T('Added', 'Toegevoegd'))),
      it.what ? h('span', { class: 'cl-tag' }, T('Update', 'Update')) : S.catTag(it.g.cat));
    const groups = days.map((d) => {
      const list = byDay[d].sort((a, b) => !!a.what - !!b.what || a.g.name.localeCompare(b.g.name, App.locale));
      const nNew = list.filter((it) => !it.what).length, nUpd = list.length - nNew;
      const parts = [nNew ? T(nNew === 1 ? '1 game' : nNew + ' games', nNew === 1 ? '1 spel' : nNew + ' spellen') : null, nUpd ? nChanges(nUpd) : null].filter(Boolean);
      return h('section', { class: 'ach-group' },
        h('h3', { class: 'ach-gh' }, day(d) + ' · ' + parts.join(' · ')),
        h('div', { class: 'ach-rows' }, list.map(row)));
    });
    S.page(root, T('Changelog', 'Wijzigingen'), T('Who added or changed which game', 'Wie welk spel heeft toegevoegd of aangepast'), [
      tabs('changelog'),
      groups.length ? groups : S.placeholder({ art: 'calendar', text: T('No games with a date yet.', 'Nog geen spellen met een datum.') }),
      h('p', { class: 'pg-note' }, T('Every change to the app is in the ', 'Alle wijzigingen aan de app staan in de '), ext(REPO + '/commits/main', T('history on GitHub', 'geschiedenis op GitHub')), '.'),
    ], { back });
  };

  /** Credits: the makers of the games, thanks per game and the code and word lists Playdeck builds on.
      Stays readable with many people: a person's games fold after CHIPS, every list after ROWS, and from SEARCH
      people on a search field filters them by name or game. */
  const CHIPS = 8, ROWS = 8, SEARCH = 10;
  S.screens.credits = function (root) {
    const makers = {}, edits = {}, touched = {};
    App.games.forEach((g) => {
      App.authors(g).forEach((n) => { (makers[n] = makers[n] || []).push(g); });
      App.changes(g).forEach((c) => c.by.forEach((n) => {
        edits[n] = (edits[n] || 0) + 1;
        if (!(makers[n] || []).includes(g) && !(touched[n] = touched[n] || []).includes(g)) touched[n].push(g);
      }));
    });
    const names = Object.keys(makers).sort((a, b) => makers[b].length - makers[a].length || a.localeCompare(b));
    const helpers = Object.keys(edits).filter((n) => !makers[n]).sort((a, b) => edits[b] - edits[a] || a.localeCompare(b));
    const nGames = (n) => T(n === 1 ? '1 game' : n + ' games', n === 1 ? '1 spel' : n + ' spellen');

    /** The games of one person as chips, folded after CHIPS behind a +N chip (and back). */
    const chips = (games) => {
      const box = h('div', { class: 'cr-games' });
      const fold = games.length > CHIPS + 1; // never fold away just one
      const draw = (all) => {
        box.replaceChildren();
        App.append(box, [(fold && !all ? games.slice(0, CHIPS) : games).map((g) => h('button', { class: 'cr-chip', onclick: () => S.go('#/' + g.id) }, g.name)),
          fold ? h('button', { type: 'button', class: 'cr-chip cr-more', 'aria-expanded': String(all), onclick: () => draw(!all) },
            all ? T('Show fewer', 'Minder tonen') : T(`+${games.length - CHIPS} more`, `+${games.length - CHIPS} meer`)) : null]);
      };
      draw(false);
      return box;
    };
    /** One person: avatar, name, counts and their games. data-find is what the search field matches. */
    const person = (n, stats, games) => h('div', { class: 'cr-maker', 'data-find': [n].concat(games.map((g) => g.name)).join(' ').toLowerCase() },
      h('span', { class: 'cr-avatar', 'aria-hidden': 'true' }, n[0].toUpperCase()),
      h('div', { class: 'cr-main' }, h('b', null, authorLink(n)), h('small', null, stats), games.length ? chips(games) : null));
    const maker = (n) => person(n, [nGames(makers[n].length), edits[n] ? nChanges(edits[n]) : null].filter(Boolean).join(' · '), makers[n]);
    const helper = (n) => person(n, nChanges(edits[n]), touched[n] || []);

    /** A section whose rows fold after ROWS and follow the search field (filter() returns the number of hits). */
    const filters = [];
    const section = (title, rows) => {
      if (!rows.length) return null;
      const box = h('div', { class: 'ach-rows' }), foot = h('div', { class: 'cr-fold' });
      const sec = h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, title, h('span', { class: 'cr-n' }, String(rows.length))), box, foot);
      let all = false, q = '';
      const draw = () => {
        const hits = q ? rows.filter((r) => r.dataset.find.includes(q)) : rows;
        const fold = !q && !all && rows.length > ROWS + 1;
        box.replaceChildren(...(fold ? rows.slice(0, ROWS) : hits));
        sec.hidden = !hits.length;
        foot.replaceChildren();
        if (!q && rows.length > ROWS + 1) foot.append(all
          ? h('button', { type: 'button', class: 'btn sm ghost', onclick: () => { all = false; draw(); sec.scrollIntoView({ block: 'nearest' }); } }, T('Show fewer', 'Minder tonen'))
          : h('button', { type: 'button', class: 'btn sm', onclick: () => { all = true; draw(); } }, icon('chevD'), T(`Show all ${rows.length}`, `Toon alle ${rows.length}`)));
        foot.hidden = !foot.childNodes.length;
        return hits.length;
      };
      filters.push((query) => { q = query; return draw(); });
      draw();
      return sec;
    };
    const thanks = App.games.filter((g) => g.credits);
    const people = names.length + helpers.length;
    const none = h('p', { class: 'pg-note cr-none', hidden: true }, T('Nobody found with that name or game.', 'Niemand gevonden met die naam of dat spel.'));
    const search = people >= SEARCH ? h('div', { class: 'search cr-search' }, icon('search'),
      h('input', { type: 'search', placeholder: T(`Search ${people} people or a game…`, `Zoek in ${people} mensen of een spel…`), 'aria-label': T('Search makers', 'Zoek makers'),
        oninput: (e) => { const q = e.target.value.trim().toLowerCase(); none.hidden = filters.reduce((n, f) => n + f(q), 0) > 0; } })) : null;
    const stats = h('div', { class: 'cr-stats' },
      [[App.games.length, T('games', 'spellen')], [names.length, T('makers', 'makers')], [helpers.length, T('improvers', 'verbeteraars')]]
        .filter(([n], i) => n || i < 2).map(([n, l]) => h('div', null, h('b', null, String(n)), h('span', null, l))));
    S.page(root, 'Credits', T('The people behind Playdeck', 'De mensen achter Playdeck'), [
      tabs('credits'),
      h('p', { class: 'pg-note' }, T('Playdeck is open source under the MIT license. Every game is made by someone: thanks to everyone who builds along.', 'Playdeck is open source onder de MIT-licentie. Elk spel is door iemand gemaakt: dank aan iedereen die meebouwt.')),
      stats,
      search,
      none,
      section(T('Game makers', 'Makers van de spellen'), names.map(maker)),
      section(T('Improved by', 'Verbeterd door'), helpers.map(helper)),
      section(T('With thanks to', 'Met dank aan'), thanks.map((g) => h('div', { class: 'cl-row', 'data-find': (g.name + ' ' + g.credits).toLowerCase() }, S.gameIcon(g),
        h('div', { class: 'cl-main' }, h('b', null, g.name), h('small', null, g.credits))))),
      h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, T('Code and word lists by others', 'Code en woordenlijsten van anderen')),
        h('div', { class: 'ach-rows' }, THIRD_PARTY.map((p) => h('div', { class: 'cl-row cr-third' },
          h('div', { class: 'cl-main' }, h('b', null, ext(p.url, p.name)), h('small', null, p.what() + ' · ' + p.by + ' · ' + p.license)))))),
      h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, T('Build along', 'Bouw mee')),
        h('p', { class: 'pg-note' }, T('Made a game yourself, or improved one? Add it with a pull request and your name appears here and with the game.', 'Zelf een spel gemaakt of er een verbeterd? Voeg het toe met een pull request, dan staat je naam hier en bij het spel.')),
        h('div', { class: 'cr-actions' },
          extBtn(REPO, icon('globe'), T('Source code', 'Broncode')),
          extBtn(REPO + '/blob/main/CONTRIBUTING.md', icon('plus'), T('Add a game', 'Spel toevoegen')))),
    ], { back });
  };
  S.credits = { game: S.gameCredits }; // tells S.lazy that it loaded
})(window.App);
