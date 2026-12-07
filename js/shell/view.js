/* Game view: mount, unmount and restart of a game, plus the help dialog.
   A game only gets an empty 'stage' and a ctx; the shell handles the rest. */
(function (App) {
  'use strict';
  const { h, store } = App;
  const S = App.shell;
  const T = App.T;
  let current = null; // { game, ctx }

  S.current = () => current;

  /** session: { mode, seed?, options?, date?, duel?, players?, net? } (solo by default) */
  S.mount = function (game, root, session) {
    session = rankedAttempt(game, session || { mode: 'solo' });
    App.injectCss(game.id, game.css);
    const stage = h('div', { class: 'stage' });
    root.replaceChildren(S.topbar(game, session), h('main', { class: 'game-main' }, stage));
    const hooks = {
      session,
      restart: S.remount,
      home: () => S.go('#/'),
      played: (win) => S.meta.played(game.id, win),
      finish: (o) => S.finish(game, ctx, o, hooks),
      // daily: remember the clock of the attempt, so leaving and resuming never gives back time
      onTime: session.ranked && session.mode === 'daily' ? trackTime(game, session) : null,
    };
    const ctx = App.makeContext(game, stage, hooks);
    current = { game, ctx, root, session };
    if (session.mode === 'level') stage.appendChild(S.levelBar(game, session));
    else if (session.mode !== 'solo') stage.appendChild(S.modeBanner(game, session));
    else if (App.levels.has(game)) { stage.appendChild(S.levelBar(game, session)); trackOptions(stage, ctx); }
    if (session.mode === 'solo' && game.players && game.players.max >= 2 && !game.setup)
      stage.appendChild(h('div', { class: 'mode-banner together' }, S.art('friends'), h('span', null, T('Play with ' + (game.players.max > 2 ? 'up to ' + game.players.max + ' players' : 'two players') + ' on this device', 'Speel met ' + (game.players.max > 2 ? 'maximaal ' + game.players.max : 'z\'n tweeën') + ' op dit toestel')),
        h('button', { class: 'btn sm', onclick: () => S.pickPlayers(game, (players) => { S.unmount(); S.mount(game, root, { mode: 'local', players }); }) }, T('Play together', 'Samen spelen'))));
    S.meta.touch(game.id);
    try {
      game.mount(stage, ctx);
    } catch (e) {
      console.error('[Playdeck] error in ' + game.id + '.mount()', e);
      stage.replaceChildren(h('div', { class: 'empty' }, h('p', null, T("This game couldn't start.", 'Dit spel kon niet starten.')), h('button', { class: 'btn', onclick: () => S.go('#/') }, T('Back to menu', 'Terug naar menu'))));
    }
    window.scrollTo(0, 0);
    if (game.help && !store.get('seen:' + game.id)) {
      store.set('seen:' + game.id, true);
      setTimeout(() => S.openHelp(game), 250);
    }
  };

  /** Daily and duel results go on leaderboards and the head-to-head score, so only the first attempt
      counts. Opening the puzzle is that attempt: quit it and come back without a saved position (or
      restart it) and it counts as not completed; whatever you play after that is practice. Games that
      save their progress continue the same attempt, with the clock where you left it.
      Solo, levels and records are for yourself: there you can retry as often as you like. */
  function rankedAttempt(game, session) {
    const s = Object.assign({}, session);
    delete s.ranked; delete s.timeFloor;
    if (s.probe) return s;
    if (s.mode === 'duel') { s.ranked = true; return s; } // the duel screen marks it played on start
    if (s.mode !== 'daily') return s;
    const PR = App.progress, date = s.date;
    if (PR.dailyResult(game.id, date)) return s; // already counted: this is practice
    const att = PR.dailyAttempt(game.id, date);
    if (!att) {
      PR.setDailyAttempt(game.id, { at: Date.now(), time: 0 }, date);
      s.ranked = true;
      return s;
    }
    if (store.get(App.profile.key('g:' + game.id + ':save:daily:' + date), null) != null) {
      s.ranked = true;
      s.timeFloor = att.time || 0;
      return s;
    }
    PR.forfeitDaily(game, date);
    setTimeout(() => App.toast(T('You had already started this challenge. It counts as not completed; this round is practice.', 'Je was al aan deze uitdaging begonnen. Die telt als niet gehaald; dit potje is oefenen.')), 400);
    return s;
  }
  function trackTime(game, session) {
    let last = -1;
    return (sec) => {
      if (sec === last) return;
      last = sec;
      const PR = App.progress, att = PR.dailyAttempt(game.id, session.date);
      if (att && !PR.dailyResult(game.id, session.date)) PR.setDailyAttempt(game.id, Object.assign({}, att, { time: sec }), session.date);
    };
  }

  S.unmount = function () {
    if (current) { current.ctx._cleanup(); current = null; }
    document.querySelectorAll('.modal-bg').forEach((m) => m.remove());
  };

  S.remount = function () {
    if (!current) return;
    const { game, root, session } = current;
    S.unmount();
    // a daily/duel puzzle restarts with the same seed; solo gets a new one
    S.mount(game, root, session);
  };

  /* ---------- settings behind the gear ---------- */
  /** Rows that consist only of choice buttons (ctx.choice/optionSeg). */
  const optionRows = (stage) => Array.from(stage.querySelectorAll('.g-row')).filter((r) => r.children.length && Array.from(r.children).every((c) => c.classList.contains('choice')));
  /** With a level bar the settings live behind the gear: hide their rows in the game,
      also when a game (re)draws them later. No settings, no gear. */
  function trackOptions(stage, ctx) {
    stage.classList.add('opts-in-menu');
    const scan = () => {
      const rows = optionRows(stage);
      rows.forEach((r) => r.classList.add('opt-row'));
      stage.classList.toggle('has-opts', rows.length > 0);
    };
    const mo = new MutationObserver(scan);
    mo.observe(stage, { childList: true, subtree: true });
    ctx.cleanup(() => mo.disconnect());
    queueMicrotask(scan);
  }

  /** Settings dialog: each setting as a group of buttons, all options visible at once.
      A choice restarts the game, which closes the dialog. */
  S.openGameOptions = function (game, stage) {
    if (!stage) return;
    const choices = [];
    optionRows(stage).forEach((r) => choices.push(...Array.from(r.children).filter((c) => c.choose)));
    if (!choices.length) return;
    App.modal((close) => [
      h('h2', null, T('Settings', 'Instellingen')),
      h('p', { class: 'sub' }, T('Changing a setting starts a new game.', 'Een andere keuze start een nieuw potje.')),
      h('div', { class: 'opt-list' }, choices.map((c) => h('div', { class: 'opt-group', role: 'group', 'aria-label': c.dataset.label || null },
        c.dataset.label ? h('span', { class: 'opt-label' }, c.dataset.label) : null,
        h('div', { class: 'opt-pills' }, c.options.map(([v, label]) => h('button', { type: 'button', class: v === c.value ? 'on' : '', 'aria-pressed': String(v === c.value),
          onclick: () => { if (v === c.value) return; close(); c.choose(v); } }, label)))))),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: close }, T('Done', 'Klaar'))),
    ]);
  };

  /** Bar above the game showing which mode you are playing in. */
  S.modeBanner = function (game, s) {
    const lv = Object.values(s.options || {}).join(' · ');
    if (s.mode === 'daily') return h('div', { class: 'mode-banner daily' }, S.art('calendar'), h('span', null, h('b', null, T('Daily challenge #', 'Dagelijkse uitdaging #') + App.dayNumber()),
      s.ranked ? T(' · everyone plays this puzzle today; only your first attempt counts', ' · iedereen speelt vandaag deze puzzel; alleen je eerste poging telt') : T(' · practice, your first attempt already counts', ' · oefenen, je eerste poging telt al')));
    if (s.mode === 'duel') return h('div', { class: 'mode-banner duel' }, S.art('swords'), h('span', null, h('b', null, s.duel.avatar + ' ' + s.duel.name), T(' challenges you: ', ' daagt je uit: '), h('b', null, s.duel.win ? App.progress.formatScore(game, s.duel.score) : T('not solved', 'niet gehaald'))));
    if (s.mode === 'nearby') return h('div', { class: 'mode-banner net' }, S.art('nearby'), h('span', null, h('b', null, T('Nearby', 'Dichtbij')), T(' · connected to ', ' · verbonden met ') + (s.opponent || T('opponent', 'tegenstander'))));
    if (s.mode === 'async') return h('div', { class: 'mode-banner net async' }, S.art('clock'), h('span', null, h('b', null, T('At your pace', 'Op je gemak')), T(' · against ', ' · tegen ') + (s.opponentAvatar || '') + ' ' + (s.opponent || T('opponent', 'tegenstander'))),
      s.async && s.async.status !== 'done' ? h('button', { class: 'btn sm', onclick: () => S.turns.resign() }, T('Resign', 'Opgeven')) : null);
    if (s.mode === 'online') return h('div', { class: 'mode-banner net' }, S.art('online'), h('span', null, h('b', null, 'Online'), T(' · against ', ' · tegen ') + (s.opponent || T('opponent', 'tegenstander'))));
    if (s.mode === 'party') return h('div', { class: 'mode-banner party' }, S.art('trophy'), h('span', null, h('b', null, T('Game night', 'Spelavond')), ' · ' + (s.player ? s.player.avatar + ' ' + s.player.name + T("'s turn", ' is aan de beurt') : '')));
    if (s.mode === 'race') return h('div', { class: 'mode-banner net' }, S.art('bolt'), h('span', null, h('b', null, 'Race'), T(' · against ', ' · tegen ') + (s.opponentAvatar || '') + ' ' + (s.opponent || T('opponent', 'tegenstander')) + T(', same puzzle', ', dezelfde puzzel')));
    if (s.mode === 'local') return h('div', { class: 'mode-banner' }, S.art('friends'), h('span', null, h('b', null, T('Together', 'Samen')), ' · ' + (s.players || []).map((p) => p.name).join(', ')));
    return h('div', { class: 'mode-banner' }, lv);
  };

  S.openHelp = function (game) {
    App.modal((close) => [
      S.gameIcon(game, 'ico-game'),
      h('h2', null, game.name),
      h('div', { class: 'help', html: game.help || '<p>' + game.desc + '</p>' }),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: close }, T('Got it', 'Begrepen'))),
    ], { wide: true });
  };
})(window.App);
