/* Tutorials in the shell: offer a game's guided first round (the `tutorial` field, js/core/tutorial.js), play it and
   remember the outcome per profile (profile key 'tut:<game>' = { done } or { skipped }).

   - First open of a game with a tutorial (solo): "Show me" / "Skip" instead of the help dialog; the rules stay one tap
     away. Other modes (daily, duel, …) still show the help dialog as before.
   - "Show me" starts a practice round (session.tutorial: the tutorial's fixed options and seed, nothing is saved, the
     end of the round does not count for records or XP) and draws the steps over it.
   - The help dialog of a game with a tutorial has "Show me how" to play it again at any time.
   The coach marks themselves (js/core/tutorial.js) load the first time a tutorial starts, so they cost nothing at
   startup; the service worker caches the file, so tutorials work offline. */
(function (App) {
  'use strict';
  const { h, icon } = App;
  const S = App.shell;
  const T = App.T;
  const KEY = (id) => 'tut:' + id;
  let loading = null;
  /** Loads js/core/tutorial.js once; resolves to true when App.coach is there. */
  S.loadCoach = () => (App.coach ? Promise.resolve(true) : loading || (loading = new Promise((resolve) => {
    const s = h('script', { src: 'js/core/tutorial.js' });
    s.onload = () => resolve(!!App.coach);
    s.onerror = () => { s.remove(); resolve(false); };
    document.head.appendChild(s);
  }).then((ok) => { if (!ok) loading = null; return ok; })));

  /** { done } or { skipped } for the active profile, or null when the tutorial was never offered. */
  S.tutorialState = (game) => App.profile.get(KEY(game.id), null);
  const remember = (game, what) => App.profile.set(KEY(game.id), { [what]: Date.now() });

  /** Should the first open of this game offer its tutorial (instead of the help dialog)? */
  S.offersTutorial = (game, session) => !!(game.tutorial && (!session || session.mode === 'solo') && !(session && session.tutorial) && !S.tutorialState(game));

  /** "New to <game>?" with Show me / Skip. */
  S.offerTutorial = function (game) {
    let chosen = false;
    const steps = game.tutorial.steps.length;
    App.modal((close) => {
      const pick = (fn) => () => { chosen = true; close(); fn(); };
      return [
        S.gameIcon(game, 'ico-game'),
        h('h2', null, T(`New to ${game.name}?`, `Nieuw met ${game.name}?`)),
        h('p', { class: 'sub' }, T(`Learn it in ${steps} quick steps on a practice round. It takes about a minute.`, `Leer het in ${steps} korte stappen met een oefenpotje. Het duurt ongeveer een minuut.`)),
        h('div', { class: 'actions stack' },
          h('button', { class: 'btn lg primary tut-show', onclick: pick(() => S.startTutorial(game)) }, icon('play'), T('Show me', 'Laat zien')),
          game.help ? h('button', { class: 'btn lg tut-rules', onclick: pick(() => { remember(game, 'skipped'); S.openHelp(game); }) }, icon('help'), T('Just read the rules', 'Alleen de regels lezen')) : null,
          h('button', { class: 'btn tut-skip', onclick: pick(() => remember(game, 'skipped')) }, T('Skip', 'Overslaan'))),
      ];
    }, { wide: true, onClose: () => { if (!chosen) remember(game, 'skipped'); } });
  };

  /** Plays the practice round of a game and draws its steps over it. */
  S.startTutorial = async function (game) {
    if (!game.tutorial) return;
    if (!(await S.loadCoach())) { App.toast(T("The tutorial isn't on this device yet. Connect to the internet once.", 'De uitleg staat nog niet op dit toestel. Maak één keer verbinding met internet.'), 4000); return; }
    const cur = S.current && S.current();
    const root = (cur && cur.root) || document.getElementById('app');
    if (!root) return;
    const t = game.tutorial;
    let coach = null;
    const session = {
      mode: 'solo',
      tutorial: true,
      seed: t.seed != null ? t.seed : undefined,
      options: t.options || undefined,
      // the practice round ends without records or XP
      onFinish: (o, ctx) => {
        if (coach && !coach.ended) { coach.stop(); remember(game, 'done'); }
        if (o.win) { ctx.sfx.win(); App.confetti && App.confetti(); } else ctx.sfx.bad();
        App.modal((close) => [
          S.gameIcon(game, 'ico-game'),
          h('h2', null, o.win ? T('Nicely done!', 'Goed gedaan!') : T('Practice round over', 'Oefenpotje voorbij')),
          h('p', { class: 'sub' }, T('That was a practice round, so it does not count for your records. Ready for the real thing?', 'Dat was een oefenpotje, dus het telt niet mee voor je records. Klaar voor het echte werk?')),
          h('div', { class: 'actions' },
            h('button', { class: 'btn', onclick: () => { close(); S.go('#/'); } }, T('Menu', 'Menu')),
            h('button', { class: 'btn primary', onclick: () => { close(); S.playForReal(game); } }, T('Play for real', 'Echt spelen'))),
        ], { dismiss: false });
      },
    };
    if (session.seed === undefined) delete session.seed;
    if (!session.options) delete session.options;
    S.unmount();
    S.mount(game, root, session);
    const now = S.current && S.current();
    if (!now || !now.session.tutorial) return;
    coach = App.coach.run(t, {
      root: now.ctx.root,
      onEnd: (result) => {
        if (result === 'done') { remember(game, 'done'); App.toast(T('You have got it! Finish this practice round, or tap Play for real.', 'Je snapt het! Speel dit oefenpotje uit, of tik op Echt spelen.'), 3500); }
        else if (result === 'skipped' && !(S.tutorialState(game) || {}).done) remember(game, 'skipped');
      },
    });
    now.ctx.cleanup(() => coach.stop()); // leaving or restarting the game removes the coach marks
    S.tutorialBanner(now, game);
  };

  /** A practice round: a small banner with a way out to a real round. */
  S.tutorialBanner = function (cur, game) {
    const stage = cur.ctx.root;
    if (!stage || stage.querySelector('.mode-banner.tutorial')) return;
    stage.prepend(h('div', { class: 'mode-banner tutorial' }, S.art('star'),
      h('span', null, h('b', null, T('Practice round', 'Oefenpotje')), T(' · does not count for records', ' · telt niet mee voor records')),
      h('button', { class: 'btn sm', onclick: () => S.playForReal(game) }, T('Play for real', 'Echt spelen'))));
  };

  /** Leaves the practice round for a normal solo round. */
  S.playForReal = function (game) {
    const cur = S.current && S.current();
    const root = (cur && cur.root) || document.getElementById('app');
    S.unmount();
    S.mount(App.byId[game.id] || game, root, { mode: 'solo' });
  };

  /** Button for the help dialog: play the tutorial (again). */
  S.tutorialButton = function (game, closeHelp) {
    if (!game.tutorial) return null;
    const st = S.tutorialState(game);
    return h('button', { class: 'btn tut-replay', onclick: () => { closeHelp(); S.startTutorial(game); } }, icon('play'),
      st && st.done ? T('Show me again', 'Nog eens laten zien') : T('Show me how', 'Laat zien hoe'));
  };
})(window.App);
