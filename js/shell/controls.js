/* Controls in the shell: keyboard and game controller outside the game itself (see js/core/input.js).
   - Arrow keys and the d-pad move the focus between buttons on every screen and in dialogs (keyboard: once
     something has the focus; controller: always), and in games that don't read keys themselves. Enter/A presses.
   - Escape, B and Start in a game open the game menu (continue, how to play, settings, restart, leave), unless the
     game used the key itself. Outside a game Escape and B go back.
   - LB and RB press the game's Undo and Hint buttons (ctx.btn with the 'undo' or 'bulb' icon), unless the game
     maps those buttons itself.
   - S.controlsHelp(game): the 'Controls' section of the help, from the game's `controls` (js/core/registry.js). */
(function (App) {
  'use strict';
  const { h, icon } = App;
  const S = App.shell;
  const T = App.T;
  const I = App.input;
  const DIR = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

  // narrow: per control its action beside a line per device
  const compact = (w, c) => `@container (max-width:${w}px){${c}{display:block}${c} .ctl-row{grid-template-columns:minmax(6.5em,1fr) 2fr;gap:6px 12px;padding:12px 0}
${c} .ctl-row>*{padding:0;margin:0;background:none;grid-column:2;flex-wrap:wrap}${c} .ctl-do{grid-column:1;grid-row:1/span 3;align-self:start;padding-top:4px}
${c} .ctl-empty,${c} .ctl-row.ctl-head{display:none}${c} .ctl-lbl{display:flex;color:var(--muted);width:24px}${c} .ctl-head+.ctl-row{border:0}}`;
  App.injectCss('controls', `
  .ctl-help { margin-top: 4px; container: c / inline-size; }
  .ctl { display: grid; grid-template-columns: 1fr repeat(var(--cols), max-content); font-size: 14px; }
  .ctl-row { display: grid; grid-template-columns: subgrid; grid-column: 1/-1; border-top: 1px solid var(--line); }
  .ctl-row > * { padding: 10px 14px; margin-left: 8px; display: flex; gap: 6px; align-items: center; white-space: nowrap; font-weight: 650; }
  .ctl .ctl-do { padding-left: 0; margin: 0; white-space: normal; color: var(--ink); }
  .ctl-head { border: 0; } .ctl-head > * { padding-bottom: 8px; font-size: 11.5px; font-weight: 800; letter-spacing: .05em; text-transform: uppercase; color: var(--muted); }
  .ctl svg { width: 17px; height: 17px; flex: none; }
  .ctl-p { background: color-mix(in srgb, var(--ink) 5%, transparent); border-radius: 0; }
  .ctl-or { color: var(--muted); font-size: 12px; }
  .ctl kbd, .ctl-pad { font: 800 12.5px/1 Nunito, ui-rounded, system-ui, sans-serif; color: var(--ink); background: var(--surface); border: 2px solid var(--edge, var(--ink));
    border-bottom-width: 4px; border-radius: 6px; min-width: 28px; height: 28px; padding: 0 8px; display: inline-grid; place-items: center; box-sizing: border-box; }
  .ctl-pad { border-radius: 99px; background: var(--surface-2, var(--surface)); }
  .ctl .round { padding: 0; width: 28px; }
  .ctl-lbl { display: none; }
  ${compact(599, '.ctl[data-cols="3"]')}${compact(419, '.ctl[data-cols="2"]')}
  .gm-list { display: grid; gap: 10px; margin-top: 14px; }
  .gm-list .btn { justify-content: flex-start; }
  `);

  /* ---------- the Controls section in the help ---------- */
  const KEY_LABEL = () => ({ arrows: '↑ ↓ ← →', space: T('Space', 'Spatie'), enter: 'Enter', esc: 'Esc', escape: 'Esc', backspace: '⌫', delete: 'Delete', tab: 'Tab', shift: 'Shift',
    up: '↑', down: '↓', left: '←', right: '→' });
  const PAD_LABEL = () => ({ dpad: T('D-pad', 'D-pad'), stick: T('Stick', 'Stick') });
  const kbd = (k) => h('kbd', null, KEY_LABEL()[k.toLowerCase()] || (k.length === 1 ? k.toUpperCase() : k));
  const padChip = (p) => h('span', { class: 'ctl-pad' + (/^[ABXY]$/.test(p) ? ' round' : '') }, PAD_LABEL()[p] || p);
  const list = (items, make) => [].concat(items || []).flatMap((x, i) => (i ? [h('span', { class: 'ctl-or' }, '/'), make(x)] : [make(x)]));
  const COLS = () => [['k', 'keyboard', T('Keyboard', 'Toetsenbord')], ['p', 'gamepad', 'Controller'], ['t', 'phone', T('Touch', 'Aanraken')]];
  const lbl = (ic, name) => h('span', { class: 'ctl-lbl', title: name }, icon(ic));
  const cell = (k, c) => (k === 'k' ? list(c.keys, kbd) : k === 'p' ? list(c.pad, padChip) : c.touch ? [c.touch] : []);
  const row = (c, cols) => h('div', { class: 'ctl-row' }, h('span', { class: 'ctl-do' }, c.do),
    cols.map(([k, ic, name], v) => ((v = cell(k, c)), h('span', { class: 'ctl-' + k + (v.length ? '' : ' ctl-empty') }, v.length ? [lbl(ic, name)].concat(v) : null))));
  const head = (cols) => h('div', { class: 'ctl-row ctl-head', 'aria-hidden': 'true' }, h('span', null), cols.map(([k, ic, name]) => h('span', { class: 'ctl-' + k }, icon(ic), name)));

  /** The rows a game shows: its own `controls`, otherwise the general ones, plus Undo/Hint and the game menu. */
  S.controlsFor = function (game) {
    const own = Array.isArray(game.controls) ? game.controls : null;
    const rows = own ? own.slice() : [
      { keys: ['Arrows', 'Tab'], pad: 'dpad', do: T('Move between buttons', 'Tussen knoppen bewegen') },
      { keys: 'Enter', pad: 'A', touch: T('Tap', 'Tikken'), do: T('Press the button', 'Knop indrukken') },
    ];
    const pads = new Set(rows.flatMap((c) => [].concat(c.pad || [])));
    const stage = S.current && S.current() && S.current().game === game ? document.querySelector('.game-main .stage') : null;
    // the game's own buttons, or the shell's Undo and Hint in the top bar (contract fields undo and hints, js/shell/assist.js)
    if (!pads.has('LB') && (game.undo || (stage && stage.querySelector('[data-icon="undo"]')))) rows.push({ pad: 'LB', touch: T('Undo button', 'Knop Ongedaan'), do: T('Undo', 'Ongedaan maken') });
    if (!pads.has('RB') && (game.hints || (stage && stage.querySelector('[data-icon="bulb"]')))) rows.push({ pad: 'RB', touch: T('Hint button', 'Hintknop'), do: T('Hint', 'Hint') });
    rows.push({ keys: 'Esc', pad: ['Start', 'B'], do: T('Game menu', 'Spelmenu') });
    return rows;
  };
  S.controlsHelp = function (game) {
    const rows = S.controlsFor(game);
    // Touch only once the game says how its controls work on a touch screen
    const own = Array.isArray(game.controls) ? game.controls : null;
    const cols = COLS().filter(([k]) => (k === 't' ? !own || own.some((c) => c.touch) : rows.some((c) => cell(k, c).length)));
    return h('div', { class: 'help ctl-help' }, h('h3', null, T('Controls', 'Besturing')),
      h('div', { class: 'ctl', 'data-cols': cols.length, style: { '--cols': cols.length } }, [head(cols)].concat(rows.map((c) => row(c, cols)))));
  };

  /* ---------- the game menu (Escape, B or Start in a game) ---------- */
  const pinRing = () => setTimeout(() => {
    const a = document.activeElement;
    if (a && a !== document.body) I.showRing(() => (document.activeElement === a ? a : null), 'nav');
  }, 80);
  S.gameMenu = function () {
    const cur = S.current && S.current();
    if (!cur || document.querySelector('.modal-bg, .choice-menu')) return;
    const { game } = cur;
    const top = document.querySelector('#app .game-top');
    const restart = top && top.querySelector('[aria-label="' + T('Restart', 'Opnieuw') + '"]');
    const back = top && top.querySelector('.icon-btn.bordered');
    App.modal((close) => [
      h('div', { class: 'gs-head' }, S.gameIcon(game), h('div', null, h('h2', null, game.name), h('small', null, T('Game menu', 'Spelmenu')))),
      h('div', { class: 'gm-list' },
        h('button', { class: 'btn primary', onclick: close }, icon('play'), T('Continue', 'Verder spelen')),
        h('button', { class: 'btn', onclick: () => { close(); S.openHelp(game); } }, icon('help'), T('How to play', 'Uitleg')),
        h('button', { class: 'btn', onclick: () => { close(); S.openGameOptions(game, document.querySelector('.game-main .stage')); } }, icon('settings'), T('Settings', 'Instellingen')),
        restart ? h('button', { class: 'btn', onclick: () => { close(); restart.click(); } }, icon('restart'), T('Restart', 'Opnieuw')) : null,
        back ? h('button', { class: 'btn', onclick: () => { close(); back.click(); } }, icon('back'), T('Leave game', 'Spel verlaten')) : null),
    ], { wide: false });
    if (I.lastSource === 'pad') pinRing();
  };

  /** Back on a screen outside a game: the back button at the top, if there is one. */
  function back() {
    if (S.welcome && S.welcome.active && S.welcome.active()) return;
    const b = document.querySelector('#app .topbar .icon-btn.bordered');
    if (b) b.click();
  }
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };

  /* The shell reacts after the game: the capture listener adds `late` for this key press, and a listener added
     during the dispatch runs after every listener the game put on window. So `defaultPrevented` tells whether the
     game used the key. */
  let modalAtStart = false;
  window.addEventListener('keydown', (e) => {
    modalAtStart = !!document.querySelector('.modal-bg, .choice-menu');
    if (!e.fromPad && e.isTrusted) I.lastSource = 'keyboard';
    window.addEventListener('keydown', late, { once: true });
  }, true);
  function late(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const key = e.key, fromPad = !!e.fromPad, cur = S.current && S.current();
    if (I.isTyping(e.target)) { if (fromPad && key === 'Escape') e.target.blur(); return; }
    const dir = DIR[key];
    if (dir) {
      if (e.defaultPrevented) return;
      const open = document.querySelector('.modal-bg, .choice-menu');
      if (open) { if ((modalAtStart || fromPad) && I.nav(dir)) e.preventDefault(); return; }
      if (cur) {
        // a game that reads the arrows itself owns them
        if (cur.ctx.input && cur.ctx.input.usesKeys) return;
        if (I.nav(dir, document.getElementById('app'))) e.preventDefault();
        return;
      }
      if (fromPad || (document.activeElement && document.activeElement !== document.body)) { if (I.nav(dir)) e.preventDefault(); }
      return;
    }
    if (key === 'Escape' || key === 'GamepadStart') {
      if (modalAtStart) {
        // Start in a dialog closes it, like Escape
        if (key === 'GamepadStart') { const x = [...document.querySelectorAll('.modal-bg .modal-x')].pop(); if (x) x.click(); }
        return;
      }
      // a game that used Escape itself (deselect, close a picker) keeps it
      if (document.querySelector('.modal-bg, .choice-menu') || (key === 'Escape' && e.defaultPrevented)) return;
      if (cur) { e.preventDefault(); S.gameMenu(); }
      else if (key === 'Escape') back();
      return;
    }
    if (cur && !modalAtStart && !e.defaultPrevented && (key === 'GamepadLB' || key === 'GamepadRB')) {
      const action = key === 'GamepadLB' ? 'undo' : 'hint';
      if (cur.ctx.input && cur.ctx.input.handles(action)) return;
      const sel = '.game-main .stage [data-icon="' + (action === 'undo' ? 'undo' : 'bulb') + '"], .tb-' + action;
      const b = [...document.querySelectorAll(sel)].find((x) => !x.disabled && !x.hidden && visible(x));
      if (b) { e.preventDefault(); b.click(); }
    }
  }
})(window.App);
