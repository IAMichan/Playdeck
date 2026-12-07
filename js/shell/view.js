/* Spelweergave: mount, unmount en herstart van een spel, plus het uitlegvenster.
   Een spel krijgt alleen een lege 'stage' en een ctx; de shell regelt de rest. */
(function (App) {
  'use strict';
  const { h, store } = App;
  const S = App.shell;
  let current = null; // { game, ctx }

  S.current = () => current;

  /** session: { mode, seed?, options?, date?, duel?, players?, net? } (standaard solo) */
  S.mount = function (game, root, session) {
    session = session || { mode: 'solo' };
    App.injectCss(game.id, game.css);
    const stage = h('div', { class: 'stage' });
    root.replaceChildren(S.topbar(game, session), h('main', { class: 'game-main' }, stage));
    const hooks = {
      session,
      restart: S.remount,
      home: () => S.go('#/'),
      played: (win) => S.meta.played(game.id, win),
      finish: (o) => S.finish(game, ctx, o, hooks),
    };
    const ctx = App.makeContext(game, stage, hooks);
    current = { game, ctx, root, session };
    if (session.mode === 'level') stage.appendChild(S.levelBar(game, session));
    else if (session.mode !== 'solo') stage.appendChild(S.modeBanner(game, session));
    else if (App.levels.has(game)) { stage.appendChild(S.levelBar(game, session)); trackOptions(stage, ctx); }
    if (session.mode === 'solo' && game.players && game.players.max >= 2 && !game.setup)
      stage.appendChild(h('div', { class: 'mode-banner together' }, S.art('friends'), h('span', null, 'Speel met ' + (game.players.max > 2 ? 'maximaal ' + game.players.max : 'z\'n tweeën') + ' op dit toestel'),
        h('button', { class: 'btn sm', onclick: () => S.pickPlayers(game, (players) => { S.unmount(); S.mount(game, root, { mode: 'local', players }); }) }, 'Samen spelen')));
    S.meta.touch(game.id);
    try {
      game.mount(stage, ctx);
    } catch (e) {
      console.error('[Playdeck] fout in ' + game.id + '.mount()', e);
      stage.replaceChildren(h('div', { class: 'empty' }, h('p', null, 'Dit spel kon niet starten.'), h('button', { class: 'btn', onclick: () => S.go('#/') }, 'Terug naar menu')));
    }
    window.scrollTo(0, 0);
    if (game.help && !store.get('seen:' + game.id)) {
      store.set('seen:' + game.id, true);
      setTimeout(() => S.openHelp(game), 250);
    }
  };

  S.unmount = function () {
    if (current) { current.ctx._cleanup(); current = null; }
    document.querySelectorAll('.modal-bg').forEach((m) => m.remove());
  };

  S.remount = function () {
    if (!current) return;
    const { game, root, session } = current;
    S.unmount();
    // een dagelijkse/duelpuzzel herstart met dezelfde seed; solo krijgt een nieuwe
    S.mount(game, root, session);
  };

  /* ---------- instellingen achter het tandwiel ---------- */
  /** Rijen die alleen uit keuzeknoppen (ctx.choice/optionSeg) bestaan. */
  const optionRows = (stage) => Array.from(stage.querySelectorAll('.g-row')).filter((r) => r.children.length && Array.from(r.children).every((c) => c.classList.contains('choice')));
  /** Met een levelbalk staan de instellingen achter het tandwiel: verberg hun rijen in het spel,
      ook als een spel ze later (opnieuw) tekent. Zonder instellingen geen tandwiel. */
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

  /** Instellingenvenster: elke instelling als groep knoppen, alle opties direct zichtbaar.
      Een keuze herstart het spel en sluit zo het venster. */
  S.openGameOptions = function (game, stage) {
    if (!stage) return;
    const choices = [];
    optionRows(stage).forEach((r) => choices.push(...Array.from(r.children).filter((c) => c.choose)));
    if (!choices.length) return;
    App.modal((close) => [
      h('h2', null, 'Instellingen'),
      h('p', { class: 'sub' }, 'Een andere keuze start een nieuw potje.'),
      h('div', { class: 'opt-list' }, choices.map((c) => h('div', { class: 'opt-group', role: 'group', 'aria-label': c.dataset.label || null },
        c.dataset.label ? h('span', { class: 'opt-label' }, c.dataset.label) : null,
        h('div', { class: 'opt-pills' }, c.options.map(([v, label]) => h('button', { type: 'button', class: v === c.value ? 'on' : '', 'aria-pressed': String(v === c.value),
          onclick: () => { if (v === c.value) return; close(); c.choose(v); } }, label)))))),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: close }, 'Klaar')),
    ]);
  };

  /** Balk boven het spel die laat zien in welke modus je speelt. */
  S.modeBanner = function (game, s) {
    const lv = Object.values(s.options || {}).join(' · ');
    if (s.mode === 'daily') return h('div', { class: 'mode-banner daily' }, S.art('calendar'), h('span', null, h('b', null, 'Dagelijkse uitdaging #' + App.dayNumber()), ' · iedereen speelt vandaag deze puzzel'));
    if (s.mode === 'duel') return h('div', { class: 'mode-banner duel' }, S.art('swords'), h('span', null, h('b', null, s.duel.avatar + ' ' + s.duel.name), ' daagt je uit: ', h('b', null, s.duel.win ? App.progress.formatScore(game, s.duel.score) : 'niet gehaald')));
    if (s.mode === 'nearby') return h('div', { class: 'mode-banner net' }, S.art('nearby'), h('span', null, h('b', null, 'Dichtbij'), ' · verbonden met ' + (s.opponent || 'tegenstander')));
    if (s.mode === 'async') return h('div', { class: 'mode-banner net async' }, S.art('clock'), h('span', null, h('b', null, 'Op je gemak'), ' · tegen ' + (s.opponentAvatar || '') + ' ' + (s.opponent || 'tegenstander')),
      s.async && s.async.status !== 'done' ? h('button', { class: 'btn sm', onclick: () => S.turns.resign() }, 'Opgeven') : null);
    if (s.mode === 'online') return h('div', { class: 'mode-banner net' }, S.art('online'), h('span', null, h('b', null, 'Online'), ' · tegen ' + (s.opponent || 'tegenstander')));
    if (s.mode === 'party') return h('div', { class: 'mode-banner party' }, S.art('trophy'), h('span', null, h('b', null, 'Spelavond'), ' · ' + (s.player ? s.player.avatar + ' ' + s.player.name + ' is aan de beurt' : '')));
    if (s.mode === 'race') return h('div', { class: 'mode-banner net' }, S.art('bolt'), h('span', null, h('b', null, 'Race'), ' · tegen ' + (s.opponentAvatar || '') + ' ' + (s.opponent || 'tegenstander') + ', dezelfde puzzel'));
    if (s.mode === 'local') return h('div', { class: 'mode-banner' }, S.art('friends'), h('span', null, h('b', null, 'Samen'), ' · ' + (s.players || []).map((p) => p.name).join(', ')));
    return h('div', { class: 'mode-banner' }, lv);
  };

  S.openHelp = function (game) {
    App.modal((close) => [
      S.gameIcon(game, 'ico-game'),
      h('h2', null, game.name),
      h('div', { class: 'help', html: game.help || '<p>' + game.desc + '</p>' }),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: close }, 'Begrepen')),
    ], { wide: true });
  };
})(window.App);
