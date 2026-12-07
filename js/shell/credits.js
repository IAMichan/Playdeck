/* Changelog and credits: who added which game and when, and who else Playdeck builds on.
   Both come from the games themselves (by and added in App.register), so a new game needs no extra file.
   #/changelog · #/credits, opened from Settings; the help dialog of every game shows its maker (S.madeBy). */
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

  /** "Made by @name · added 7 December 2026", for the help dialog of a game. */
  S.madeBy = function (game) {
    const names = App.authors(game);
    if (!names.length && !game.added && !game.credits) return null;
    return h('div', { class: 'made-by' },
      names.length || game.added ? h('p', null,
        names.length ? [T('Made by ', 'Gemaakt door '), ...authorList(names)] : null,
        names.length && game.added ? ' · ' : null,
        game.added ? (names.length ? T('added ', 'toegevoegd op ') : T('Added ', 'Toegevoegd op ')) + day(game.added) : null) : null,
      game.credits ? h('p', null, game.credits) : null,
      h('p', null, h('button', { class: 'link-btn', onclick: () => { document.querySelectorAll('.modal-bg').forEach((m) => m.remove()); S.go('#/credits'); } }, T('All credits', 'Alle credits'))));
  };

  const tabs = (tab) => { const el = S.seg([['changelog', T('New games', 'Nieuwe spellen')], ['credits', 'Credits']], tab, (v) => S.go('#/' + v)); el.classList.add('cr-tabs'); return el; };
  /** Back to the home screen with Settings open again, where these screens are opened from. */
  const back = () => { S.go('#/'); setTimeout(() => { if (!location.hash.replace(/^#\/?/, '')) S.openSettings(); }, 60); };

  /** Changelog: every game by the date it was added, newest first, with who added it. */
  S.screens.changelog = function (root) {
    const dated = App.games.filter((g) => g.added);
    const byDay = {};
    dated.forEach((g) => { (byDay[g.added] = byDay[g.added] || []).push(g); });
    const days = Object.keys(byDay).sort().reverse();
    const row = (g) => h('div', { class: 'cl-row' },
      S.gameIcon(g),
      h('div', { class: 'cl-main' },
        h('button', { class: 'cl-name', onclick: () => S.go('#/' + g.id) }, g.name),
        h('small', null, App.authors(g).length ? [T('Added by ', 'Toegevoegd door '), ...authorList(App.authors(g))] : T('Added', 'Toegevoegd'))),
      S.catTag(g.cat));
    const groups = days.map((d) => {
      const list = byDay[d].sort((a, b) => a.name.localeCompare(b.name, App.locale));
      return h('section', { class: 'ach-group' },
        h('h3', { class: 'ach-gh' }, day(d) + ' · ' + T(list.length === 1 ? '1 game' : list.length + ' games', list.length === 1 ? '1 spel' : list.length + ' spellen')),
        h('div', { class: 'ach-rows' }, list.map(row)));
    });
    S.page(root, T('Changelog', 'Wijzigingen'), T('Who added which game', 'Wie welk spel heeft toegevoegd'), [
      tabs('changelog'),
      groups.length ? groups : h('p', { class: 'pg-note' }, T('No games with a date yet.', 'Nog geen spellen met een datum.')),
      h('p', { class: 'pg-note' }, T('Every change to the app is in the ', 'Alle wijzigingen aan de app staan in de '), ext(REPO + '/commits/main', T('history on GitHub', 'geschiedenis op GitHub')), '.'),
    ], { back });
  };

  /** Credits: the makers of the games, thanks per game and the code and word lists Playdeck builds on. */
  S.screens.credits = function (root) {
    const makers = {};
    App.games.forEach((g) => App.authors(g).forEach((n) => { (makers[n] = makers[n] || []).push(g); }));
    const names = Object.keys(makers).sort((a, b) => makers[b].length - makers[a].length || a.localeCompare(b));
    const thanks = App.games.filter((g) => g.credits);
    const maker = (n) => h('div', { class: 'cr-maker' },
      h('span', { class: 'cr-avatar', 'aria-hidden': 'true' }, n[0].toUpperCase()),
      h('div', { class: 'cr-main' },
        h('b', null, authorLink(n)),
        h('small', null, T(makers[n].length === 1 ? '1 game' : makers[n].length + ' games', makers[n].length === 1 ? '1 spel' : makers[n].length + ' spellen')),
        h('div', { class: 'cr-games' }, makers[n].map((g) => h('button', { class: 'cr-chip', onclick: () => S.go('#/' + g.id) }, g.name)))));
    S.page(root, 'Credits', T('The people behind Playdeck', 'De mensen achter Playdeck'), [
      tabs('credits'),
      h('p', { class: 'pg-note' }, T('Playdeck is open source under the MIT license. Every game is made by someone: thanks to everyone who builds along.', 'Playdeck is open source onder de MIT-licentie. Elk spel is door iemand gemaakt: dank aan iedereen die meebouwt.')),
      names.length ? h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, T('Game makers', 'Makers van de spellen')), h('div', { class: 'ach-rows' }, names.map(maker))) : null,
      thanks.length ? h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, T('With thanks to', 'Met dank aan')),
        h('div', { class: 'ach-rows' }, thanks.map((g) => h('div', { class: 'cl-row' }, S.gameIcon(g), h('div', { class: 'cl-main' }, h('b', null, g.name), h('small', null, g.credits)))))) : null,
      h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, T('Code and word lists by others', 'Code en woordenlijsten van anderen')),
        h('div', { class: 'ach-rows' }, THIRD_PARTY.map((p) => h('div', { class: 'cl-row cr-third' },
          h('div', { class: 'cl-main' }, h('b', null, ext(p.url, p.name)), h('small', null, p.what() + ' · ' + p.by + ' · ' + p.license)))))),
      h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, T('Build along', 'Bouw mee')),
        h('p', { class: 'pg-note' }, T('Made a game yourself? Add it with a pull request and your name appears here and with your game.', 'Zelf een spel gemaakt? Voeg het toe met een pull request, dan staat je naam hier en bij je spel.')),
        h('div', { class: 'cr-actions' },
          extBtn(REPO, icon('globe'), T('Source code', 'Broncode')),
          extBtn(REPO + '/blob/main/CONTRIBUTING.md', icon('plus'), T('Add a game', 'Spel toevoegen')))),
    ], { back });
  };
})(window.App);
