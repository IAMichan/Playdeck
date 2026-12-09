/* Changelog and credits: who added which game and when, who changed it later, and who else Playdeck builds on.
   All of it comes from the games themselves (by, added and changes in App.register), so no extra file is needed.
   #/changelog · #/credits, opened from Settings; the settings of every game show its makers and its changes
   (S.gameCredits), and the help dialog a short line (S.madeBy). */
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

  /** "Made by @name · added 7 December 2026 · improved by @b", for the help dialog of a game. */
  S.madeBy = function (game) {
    const names = App.authors(game);
    const helpers = App.contributors(game).filter((c) => !c.maker).map((c) => c.name);
    if (!names.length && !game.added && !game.credits) return null;
    return h('div', { class: 'made-by' },
      names.length || game.added ? h('p', null,
        names.length ? [T('Made by ', 'Gemaakt door '), ...authorList(names)] : null,
        names.length && game.added ? ' · ' : null,
        game.added ? (names.length ? T('added ', 'toegevoegd op ') : T('Added ', 'Toegevoegd op ')) + day(game.added) : null,
        helpers.length ? [T(' · improved by ', ' · verbeterd door '), ...authorList(helpers)] : null) : null,
      game.credits ? h('p', null, game.credits) : null,
      h('p', null, allCredits()));
  };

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

  const tabs = (tab) => { const el = S.seg([['changelog', T('New games', 'Nieuwe spellen')], ['credits', 'Credits']], tab, (v) => S.go('#/' + v)); el.classList.add('cr-tabs'); return el; };
  /** Back to the home screen with Settings open again, where these screens are opened from. */
  const back = () => { S.go('#/'); setTimeout(() => { if (!location.hash.replace(/^#\/?/, '')) S.openSettings(); }, 60); };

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
      groups.length ? groups : h('p', { class: 'pg-note' }, T('No games with a date yet.', 'Nog geen spellen met een datum.')),
      h('p', { class: 'pg-note' }, T('Every change to the app is in the ', 'Alle wijzigingen aan de app staan in de '), ext(REPO + '/commits/main', T('history on GitHub', 'geschiedenis op GitHub')), '.'),
    ], { back });
  };

  /** Credits: the makers of the games, thanks per game and the code and word lists Playdeck builds on. */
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
    const helper = (n) => h('div', { class: 'cr-maker' },
      h('span', { class: 'cr-avatar', 'aria-hidden': 'true' }, n[0].toUpperCase()),
      h('div', { class: 'cr-main' },
        h('b', null, authorLink(n)),
        h('small', null, nChanges(edits[n])),
        h('div', { class: 'cr-games' }, (touched[n] || []).map((g) => h('button', { class: 'cr-chip', onclick: () => S.go('#/' + g.id) }, g.name)))));
    const thanks = App.games.filter((g) => g.credits);
    const maker = (n) => h('div', { class: 'cr-maker' },
      h('span', { class: 'cr-avatar', 'aria-hidden': 'true' }, n[0].toUpperCase()),
      h('div', { class: 'cr-main' },
        h('b', null, authorLink(n)),
        h('small', null, [T(makers[n].length === 1 ? '1 game' : makers[n].length + ' games', makers[n].length === 1 ? '1 spel' : makers[n].length + ' spellen'), edits[n] ? nChanges(edits[n]) : null].filter(Boolean).join(' · ')),
        h('div', { class: 'cr-games' }, makers[n].map((g) => h('button', { class: 'cr-chip', onclick: () => S.go('#/' + g.id) }, g.name)))));
    S.page(root, 'Credits', T('The people behind Playdeck', 'De mensen achter Playdeck'), [
      tabs('credits'),
      h('p', { class: 'pg-note' }, T('Playdeck is open source under the MIT license. Every game is made by someone: thanks to everyone who builds along.', 'Playdeck is open source onder de MIT-licentie. Elk spel is door iemand gemaakt: dank aan iedereen die meebouwt.')),
      names.length ? h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, T('Game makers', 'Makers van de spellen')), h('div', { class: 'ach-rows' }, names.map(maker))) : null,
      helpers.length ? h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, T('Improved by', 'Verbeterd door')), h('div', { class: 'ach-rows' }, helpers.map(helper))) : null,
      thanks.length ? h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, T('With thanks to', 'Met dank aan')),
        h('div', { class: 'ach-rows' }, thanks.map((g) => h('div', { class: 'cl-row' }, S.gameIcon(g), h('div', { class: 'cl-main' }, h('b', null, g.name), h('small', null, g.credits)))))) : null,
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
})(window.App);
