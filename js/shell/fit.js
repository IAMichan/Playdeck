/* Fitting a game to a short screen: a phone on its side, or any game in full screen (js/shell/display-settings.js).
   Loaded with the first game that opens, or while the browser is idle (js/core/loader.js), not before the first screen.
   Its styles are here too, so they load with it. */
(function (App) {
  'use strict';
  const S = App.shell;
  const FS = App.fullscreen;
  const doc = document, html = document.documentElement;

  /* ---------- fit a game to a short screen ----------
     A phone on its side (or any game in full screen) has little height. Almost every game puts its play area (a
     board, a canvas) straight in its stage, with bars, buttons and keyboards around it, and follows the width of
     the stage. So on a screen wider than tall that doesn't fit, the stage splits in two (data-split): the play area
     on the left, as large as the height allows, and everything else in a column beside it. Upright in full screen,
     the stage gets the widest width at which the game still fits. Where neither helps (a setup menu, text, a
     canvas that sets its own height) nothing changes and the page scrolls as before. */
  const FIT_MIN = 300, SIDE = 320, SPLIT_MIN = 200;
  const SETUP = '[class*="setup"], .set-card';
  const shortScreen = () => innerWidth > innerHeight && innerHeight <= 600;
  let fitQueued = 0, fitting = false, fitObs = null, fitStageEl = null;
  function unfit(stage) {
    stage.removeAttribute('data-split');
    stage.removeAttribute('data-cols');
    stage.querySelectorAll(':scope > [data-main]').forEach((el) => el.removeAttribute('data-main'));
    stage.style.removeProperty('max-width');
    stage.style.removeProperty('--main-w');
    stage.style.removeProperty('--side-n');
  }
  /** The play area: the largest child of the stage, if it is shaped like a board or a playing field (not a long menu). */
  function mainOf(stage) {
    let best = null, area = 0, all = 0;
    for (const el of stage.children) {
      const r = el.getBoundingClientRect(), a = r.width * r.height;
      all += a;
      if (a > area) { area = a; best = el; }
    }
    if (!best || stage.children.length < 2) return null;
    const r = best.getBoundingClientRect();
    // not a setup menu: a list of choices reads best at full width
    const board = !best.matches(SETUP) && !best.querySelector(SETUP);
    return board && r.width >= SPLIT_MIN && r.height <= r.width * 1.7 && area >= all * 0.4 ? best : null;
  }
  function fitStage() {
    fitQueued = 0;
    const stage = doc.querySelector('.game-main:not(.has-sandbox) > .stage:not(.mk-stage)');
    if (stage !== fitStageEl) watchStage(stage);
    if (!stage) return;
    const on = !!S.current() && (FS.active() || shortScreen());
    const root = doc.scrollingElement || html, y = root.scrollTop;
    fitting = true;
    unfit(stage);
    if (on) fitOn(stage, root);
    root.scrollTop = y;
    // the size observer below should only see changes from the game itself, not from this fit
    requestAnimationFrame(() => { fitting = false; });
  }
  /** Wider than the screen: a layout that pushes the game sideways is worse than scrolling down. Checked a moment
      later, once a game that places its pieces itself (cards, tiles) has done so for the new size; that stage then
      keeps to the other layouts. */
  function checkWide(stage, mode) {
    setTimeout(() => {
      const root = doc.scrollingElement || html;
      if (stage.isConnected && stage.hasAttribute('data-' + mode) && root.scrollWidth > innerWidth + 1) {
        stage.dataset.fitNo = (stage.dataset.fitNo || '') + ' ' + mode;
        fitSoon();
      }
    }, 500);
  }
  const allowed = (stage, mode) => !(stage.dataset.fitNo || '').includes(mode);
  function fitOn(stage, root) {
    const avail = innerHeight + 1;
    const cs = getComputedStyle(stage);
    const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    const maxW = FS.active() ? Math.max(FIT_MIN, innerWidth) : 760;
    stage.style.maxWidth = maxW + 'px';
    if (root.scrollHeight <= avail) return;
    const main = innerWidth > innerHeight && allowed(stage, 'split') ? mainOf(stage) : null;
    if (main) {
      // side by side: the widest play area whose bottom stays on screen
      main.setAttribute('data-main', '');
      stage.style.setProperty('--side-n', String(stage.children.length - 1));
      stage.setAttribute('data-split', '');
      const room = Math.min(stage.clientWidth, innerWidth) - pad - SIDE - 20;
      const bottom = innerHeight - parseFloat(cs.paddingBottom);
      const set = (w) => stage.style.setProperty('--main-w', w + 'px');
      // never narrower than what the play area needs (wider content would spill over the column beside it)
      const spills = (w) => { set(w); return main.scrollWidth > main.clientWidth + 1; };
      const low = (w) => { set(w); return main.getBoundingClientRect().bottom + root.scrollTop <= bottom + 1; };
      if (room >= SPLIT_MIN && !spills(room)) {
        let a = SPLIT_MIN, b = room; // a spills (or is the floor), b doesn't
        if (!spills(a)) b = a;
        while (b - a > 6) { const mid = Math.round((a + b) / 2); if (spills(mid)) a = mid; else b = mid; }
        let lo = b, hi = room;
        if (low(lo)) { // (too tall even at its smallest: a narrow, tall play area is worse than scrolling)
          if (low(hi)) lo = hi;
          while (hi - lo > 6) { const mid = Math.round((lo + hi) / 2); if (low(mid)) lo = mid; else hi = mid; }
          stage.style.setProperty('--main-w', lo + 'px');
          return checkWide(stage, 'split');
        }
      }
      unfit(stage);
      stage.style.maxWidth = maxW + 'px';
    }
    // no single play area (a drawing and a keyboard, say): the parts in two balanced columns, if that saves room
    const hOne = root.scrollHeight;
    if (innerWidth > innerHeight && stage.children.length > 1 && allowed(stage, 'cols')) {
      stage.style.maxWidth = Math.max(maxW, Math.min(innerWidth, 1100)) + 'px';
      stage.setAttribute('data-cols', '');
      if (root.scrollHeight < hOne * 0.85) return checkWide(stage, 'cols');
      stage.removeAttribute('data-cols');
      stage.style.maxWidth = maxW + 'px';
    }
    // one column: the widest stage at which it all fits
    const minW = Math.min(maxW, FIT_MIN + pad);
    const tall = (w) => { stage.style.maxWidth = w + 'px'; return root.scrollHeight; };
    let best = maxW;
    const hMax = tall(maxW), hMin = tall(minW);
    if (hMin <= avail) {
      let lo = minW, hi = maxW; // lo fits, hi doesn't
      while (hi - lo > 6) { const mid = Math.round((lo + hi) / 2); if (tall(mid) <= avail) lo = mid; else hi = mid; }
      best = lo;
    } else if (hMin < hMax * 0.85) best = minW; // doesn't fit, but much less scrolling
    stage.style.maxWidth = best + 'px';
  }
  function fitSoon() {
    if (fitQueued) return;
    fitQueued = setTimeout(() => requestAnimationFrame(fitStage), 60);
  }
  function watchStage(stage) {
    if (fitObs) fitObs.disconnect();
    fitStageEl = stage;
    if (!stage || typeof ResizeObserver !== 'function') return;
    // a game that changes phase (a setup screen, then the board) changes the height of its stage
    let last = -1;
    fitObs = new ResizeObserver(() => {
      if (fitting) return;
      const hgt = Math.round(stage.getBoundingClientRect().height);
      if (hgt !== last) { last = hgt; fitSoon(); }
    });
    fitObs.observe(stage);
  }
  window.addEventListener('resize', fitSoon);
  window.addEventListener('orientationchange', fitSoon);
  S.fitStage = fitSoon;

  App.injectCss('shell-fit', `
/* On its side, a phone has width to spare and little height: a slimmer top bar and less room around the stage. */
@media (orientation: landscape) and (max-height: 600px) {
  .game-top .wrap { height: 48px; }
  .game-top .game-title small { display: none; }
  .game-main > .stage { padding-top: 4px; padding-bottom: calc(10px + var(--safe-b)); gap: 10px; }
  .game-main > .stage .mode-banner { padding-block: 6px; }
}
/* Full screen: only the game. The top bar steps aside for one small button in the corner (.fs-exit). */
.fs-exit { display: none; }
:root[data-fs] .fs-exit { display: inline-grid; position: fixed; z-index: 40; top: calc(8px + var(--safe-t)); right: calc(8px + env(safe-area-inset-right, 0px));
  width: 36px; height: 36px; opacity: .82; background: var(--surface); }
:root[data-fs] .fs-exit:hover, :root[data-fs] .fs-exit:focus-visible { opacity: 1; }
:root[data-fs] .game-top { display: none; }
:root[data-fs] .game-main > .stage { max-width: none; padding: calc(52px + var(--safe-t)) 12px calc(10px + var(--safe-b)); gap: 10px; }
:root[data-fs] .game-main > .stage > :is(.mode-banner.level, .mode-banner.surprise, .mode-banner.together) { display: none; }
/* on its side, the button sits in the room beside the game instead of above it */
@media (orientation: landscape) {
  :root[data-fs] .game-main > .stage { padding: calc(8px + var(--safe-t)) 56px calc(8px + var(--safe-b)); }
}
/* nothing to come back from outside a game (it leaves full screen on its own, this is only a safety net) */
:root[data-fs] body:not(:has(.game-main)) .fs-exit { display: none; }
/* Side by side (data-split, set by the shell when the game doesn't fit on a screen wider than tall): the play area
   ([data-main]) on the left at --main-w, every other part of the game in a column beside it, from the top. The last
   row takes what the play area needs beyond the column, so the parts in the column stay together. */
.game-main > .stage[data-split] { display: grid; justify-content: center; align-items: start; column-gap: 20px; row-gap: 8px;
  grid-template-columns: var(--main-w, 360px) minmax(0, 320px); grid-template-rows: repeat(var(--side-n, 1), auto) 1fr; }
.stage[data-split] > * { grid-column: 2; min-width: 0; width: 100%; max-width: 100%; margin-inline: 0; }
.stage[data-split] > [data-main] { grid-column: 1; grid-row: 1 / -1; width: 100%; max-width: 100%; justify-self: center; }
.stage[data-split] > .g-bar .stat { min-width: 0; }
/* Two balanced columns (data-cols): for a game without one large play area, its parts flow over two columns. */
.game-main > .stage[data-cols] { display: block; columns: 2; column-gap: 24px; }
.stage[data-cols] > * { break-inside: avoid; margin: 0 auto 10px; }
`);
  fitSoon();
})(window.App);
