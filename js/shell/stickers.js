/* Sticker book on screen: #/stickers (a grid per category, the rewards and what unlocks them), the note on the end
   screen and the toast after a round without one. The model (tiers, unlocks, the hook in App.progress.record) is
   js/core/collection.js. Also the card on the home screen and the profile (S.stickerCard), which appears once this is in.
   Loaded after js/core/collection.js while idle after the start (App.loadStickers in js/core/loader.js) and at the
   latest when #/stickers opens (js/shell/screens.js). */
(function (App) {
  'use strict';
  const { h, icon } = App;
  const S = App.shell;
  const T = App.T;
  const C = App.collection;
  if (!C) return;
  if (!document.querySelector('link[data-stickers]')) document.head.appendChild(h('link', { rel: 'stylesheet', href: 'css/stickers.css', 'data-stickers': '' }));

  /** A tier as pips (one to three) and its name: the tier never rests on colour alone. */
  const badge = (t) => h('span', { class: 'stk-tier t' + t },
    h('span', { class: 'stk-pips', 'aria-hidden': 'true' }, [1, 2, 3].map((i) => h('i', { class: i <= t ? 'on' : '' }))), C.TIERS[t].name);

  /** What earns the next tier of game g. */
  function hint(g, t, s) {
    if (!t) return T('Play a round', 'Speel een potje');
    const lv = C.hasLevels(g);
    if (t === 1) return lv ? T('Win a round or clear a level', 'Win een potje of haal een level') : T('Win a round', 'Win een potje');
    const p = C.goldProgress(g, s);
    return lv ? T(`Clear ${p.need} levels (${p.have}/${p.need})`, `Haal ${p.need} levels (${p.have}/${p.need})`) : T(`Win ${p.need} rounds (${p.have}/${p.need})`, `Win ${p.need} potjes (${p.have}/${p.need})`);
  }

  /** One sticker: the game's art (greyed while not earned), its name, the tier and how to get the next. Opens the game. */
  const sticker = (x, s) => h('li', { class: 'stk' + (x.tier ? ' t' + x.tier : ' off') },
    h('button', { class: 'stk-btn', dataset: { warm: x.game.id }, onclick: () => S.go('#/' + x.game.id) },
      h('span', { class: 'stk-art' }, S.gameIcon(x.game)),
      h('b', { class: 'stk-name' }, x.game.name),
      x.tier ? badge(x.tier) : h('span', { class: 'stk-tier t0' }, icon('lock'), T('Not yet', 'Nog niet')),
      x.tier < 3 ? h('small', { class: 'stk-hint' }, (x.tier ? T('Next: ', 'Volgende: ') : '') + hint(x.game, x.tier, s)) : null));

  /** A category: its stickers, how many you have and the set it completes (every game at least bronze, silver or gold). */
  function category(cat, list, s) {
    const n = list.filter((x) => x.tier).length, set = Math.min(...list.map((x) => x.tier));
    return h('section', { class: 'pg-sec stk-cat', 'aria-labelledby': 'stk-c-' + cat },
      h('div', { class: 'stk-cat-h' },
        h('h2', { class: 'pg-h', id: 'stk-c-' + cat }, h('i', { class: 'stk-sw', style: { background: App.CATS[cat].color } }), App.catLabel(cat)),
        h('span', { class: 'stk-cat-n' }, n + ' / ' + list.length),
        set ? h('span', { class: 'stk-set' }, icon('check'), T('Full set: ', 'Complete set: ') + C.TIERS[set].name) : null),
      h('ul', { class: 'stk-grid' }, list.map((x) => sticker(x, s))));
  }

  /** The rewards: frames and colours, each with the count that unlocks it. Picking one applies it at once. */
  function rewards(st) {
    const box = h('section', { class: 'pg-sec stk-rewards', 'aria-labelledby': 'stk-rw-h' });
    const draw = (focusKey) => {
      const p = App.profile.active();
      const opt = (kind, u) => {
        const id = u ? u.id : null, open = !u || st.count >= u.at, on = C.chosen(kind) === id, key = kind + '-' + (id || 'none');
        const preview = kind === 'frame' ? h('span', { class: 'stk-prev' }, C.frame(App.profile.avatar(p, 34), id))
          : h('span', { class: 'stk-swatch', 'aria-hidden': 'true', style: { background: 'var(--acc-' + (id || 'sun') + ')' } }, icon('star'));
        return h('button', { class: 'stk-opt' + (on ? ' on' : '') + (open ? '' : ' locked'), 'aria-pressed': String(on), 'aria-disabled': open ? null : 'true', dataset: { key },
          onclick: () => {
            if (!open) return App.toast(T(`Collect ${u.at} stickers to unlock this.`, `Verzamel ${u.at} stickers om dit vrij te spelen.`));
            C.choose(kind, id);
            draw(key);
          } },
          preview,
          h('b', null, u ? u.name : kind === 'frame' ? T('No frame', 'Geen kader') : T('Sunshine colour', 'Zonnegeel')),
          h('small', null, on ? [icon('check'), T('In use', 'In gebruik')] : open ? (u ? T(`Unlocked at ${u.at}`, `Vrij bij ${u.at}`) : T('Default', 'Standaard')) : [icon('lock'), T(`At ${u.at} stickers`, `Bij ${u.at} stickers`)]));
      };
      const group = (kind, title) => h('div', { class: 'stk-group' }, h('h3', { id: 'stk-g-' + kind }, title),
        h('div', { class: 'stk-opts', role: 'group', 'aria-labelledby': 'stk-g-' + kind }, [null].concat(C.UNLOCKS.filter((u) => u.kind === kind)).map((u) => opt(kind, u))));
      box.replaceChildren(
        h('h2', { class: 'pg-h', id: 'stk-rw-h' }, T('Rewards', 'Beloningen')),
        h('p', { class: 'pg-note' }, T('More stickers unlock frames for your avatar and colours for the app. They change how things look, nothing else.', 'Meer stickers spelen kaders voor je avatar en kleuren voor de app vrij. Ze veranderen alleen hoe het eruitziet.')),
        group('frame', T('Avatar frame', 'Avatarkader')),
        group('theme', T('App colour', 'Appkleur')));
      const f = focusKey && box.querySelector('[data-key="' + focusKey + '"]');
      if (f) f.focus();
    };
    draw();
    return box;
  }

  /* ---------- #/stickers ---------- */
  S.screens.stickers = function (root) {
    const s = App.progress.stats(), st = C.state(s);
    const per = [3, 2, 1].map((t) => [t, st.games.filter((x) => x.tier === t).length]);
    const cats = Object.keys(App.CATS).map((c) => [c, st.games.filter((x) => x.game.cat === c).sort((a, b) => a.game.name.localeCompare(b.game.name, App.locale))]).filter(([, l]) => l.length);
    const back = S.stickersBack || '#/';
    S.page(root, T('Sticker book', 'Stickerboek'), T(`${st.count} / ${st.total} stickers`, `${st.count} / ${st.total} stickers`), [
      h('div', { class: 'stk-head' },
        h('div', { class: 'ach-sum-n' }, h('b', null, st.count), h('span', null, ' / ' + st.total), h('small', null, T(' stickers', ' stickers'))),
        h('div', { class: 'progress', 'aria-hidden': 'true' }, h('i', { style: { width: (st.total ? (st.count / st.total) * 100 : 0) + '%' } })),
        h('ul', { class: 'stk-legend', 'aria-label': T('Your stickers per tier', 'Je stickers per niveau') }, per.map(([t, n]) => h('li', null, badge(t), h('b', null, n)))),
        h('p', { class: 'stk-next' }, st.next ? T(`Next reward at ${st.next.at} stickers: ${st.next.name}`, `Volgende beloning bij ${st.next.at} stickers: ${st.next.name}`) : T('You unlocked every reward.', 'Je hebt alle beloningen vrijgespeeld.')),
        h('p', { class: 'pg-note' }, T(`Every game has a sticker. Bronze: play a round. Silver: win a round or clear a level. Gold: win ${C.GOLD_WINS} rounds, or clear ${C.GOLD_LEVELS} levels in a game with levels. Tap a sticker to play.`,
          `Elk spel heeft een sticker. Brons: speel een potje. Zilver: win een potje of haal een level. Goud: win ${C.GOLD_WINS} potjes, of haal ${C.GOLD_LEVELS} levels in een spel met levels. Tik op een sticker om te spelen.`))),
      rewards(st),
      cats.map(([c, list]) => category(c, list, s)),
    ], { back: () => { S.stickersBack = null; S.go(back); } });
  };

  /* ---------- after a round ---------- */
  const open = () => { document.querySelectorAll('.modal-bg').forEach((m) => m.remove()); S.stickersBack = location.hash; S.go('#/stickers'); };
  const lines = (x) => x.got.map((g) => (g.was ? T('Sticker upgraded: ', 'Sticker verbeterd: ') : T('New sticker: ', 'Nieuwe sticker: ')) + g.game.name + ' · ' + C.TIERS[g.tier].name)
    .concat(x.unlocks.map((u) => T('Unlocked: ', 'Vrijgespeeld: ') + u.name));
  /** A reward unlocked: a fanfare and confetti (none with reduced motion, see App.confetti) once the XP has counted up. */
  function celebrate() {
    setTimeout(() => { App.sfx.levelUp(); App.confetti(); App.vibrate([12, 30, 12, 30, 24]); }, 1100);
  }
  /** Note on the end screen: the new or better sticker, rewards it unlocked (with a button to use them) and the count. */
  S.stickerNote = function (prog) {
    const x = prog && prog.stickers;
    if (!x) return null;
    if (x.unlocks.length) celebrate();
    const use = x.unlocks.length ? h('button', { class: 'btn sm', onclick: (e) => {
      x.unlocks.forEach((u) => C.choose(u.kind, u.id));
      e.currentTarget.replaceChildren(icon('check'), T('In use', 'In gebruik'));
      e.currentTarget.disabled = true;
    } }, x.unlocks.length > 1 ? T('Use them', 'Gebruik ze') : T('Use it', 'Gebruik het')) : null;
    return h('div', { class: 'week-note stk-note' + (x.unlocks.length ? ' unlock' : '') },
      x.got.length ? h('span', { class: 'stk-note-art t' + x.got[0].tier }, S.gameIcon(x.got[0].game)) : S.art('star'),
      h('div', null,
        lines(x).map((l) => h('b', null, l)),
        h('small', null, T(`${x.count} of ${x.total} stickers`, `${x.count} van ${x.total} stickers`) + (x.next ? T(` · next reward at ${x.next.at}`, ` · volgende beloning bij ${x.next.at}`) : '')),
        h('span', { class: 'stk-note-act' }, use, h('button', { class: 'btn sm', onclick: open }, T('Sticker book', 'Stickerboek')))));
  };
  /** The same as a toast, for rounds without an end screen of their own (online, nearby, game night). */
  S.stickerToast = function (prog) {
    const x = prog && prog.stickers;
    if (!x) return;
    if (x.unlocks.length) celebrate();
    setTimeout(() => App.toast(lines(x).join(' · '), 4000, { label: T('Sticker book', 'Stickerboek'), run: open }), 2400);
  };

  /* ---------- home screen and profile ---------- */
  /** Stickers so far and the next reward. Opens #/stickers. */
  S.stickerCard = function () {
    const st = C.state(), nx = st.next;
    return h('button', { class: 'stk-card', style: { '--m': 'var(--hi)' }, onclick: () => { S.stickersBack = location.hash || '#/'; S.go('#/stickers'); } },
      S.art('star', 'ev-art'),
      h('span', { class: 'ev-txt' }, h('b', null, T('Sticker book', 'Stickerboek')),
        h('small', null, T(`${st.count} / ${st.total} stickers`, `${st.count} / ${st.total} stickers`) + (nx ? T(` · next reward at ${nx.at}`, ` · volgende beloning bij ${nx.at}`) : T(' · every reward unlocked', ' · alle beloningen vrijgespeeld')))),
      icon('arrowR', 'chev'));
  };
  // the card appears as soon as this file is in: draw the home screen again, unless someone is typing or in a dialog
  const typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
  if (document.querySelector('main.home .home-side') && !typing && !document.querySelector('.modal-bg') && S.render) S.render();

  // rounds finished before js/core/collection.js was in: their stickers and collecting achievements, as a toast
  const missed = C.missed;
  C.missed = null;
  if (missed) {
    if (missed.stickers) S.stickerToast(missed);
    if (missed.newAch.length) setTimeout(() => App.toast(T('Achievement: ', 'Prestatie: ') + missed.newAch.map((a) => a.name).join(', '), 4000), 1200);
  }

})(window.App);
