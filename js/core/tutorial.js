/* Tutorials: a short guided first round, drawn as coach marks (a spotlight on part of the board and a speech bubble).

   A game describes its tutorial with the optional `tutorial` field of the contract (docs/game-contract.md):
     tutorial: {
       options: { level: 'easy' },   // optional: fixed options for the practice round (as in a daily challenge)
       seed: 7,                      // optional: fixed seed, so the practice puzzle (and every step) is the same each time
       steps: [                      // 1 to 12 steps, in order
         { text: T('…', '…') },                                   // just an explanation: a Next button
         { text: T('…', '…'), target: '.my-board' },              // with a spotlight on an element inside the game
         { text: T('…', '…'), target: '.cell:not(.given)', waitFor: 'select' }, // waits for ctx.tutorialStep('select')
         { text: T('…', '…'), target: (root) => root.querySelector('…'), waitFor: (root) => root.querySelector('.won') },
       ],
     }
   - text: plain text (no HTML), bilingual through App.T.
   - target: a CSS selector inside the game's root (the first match), or a function (root) → Element. Missing = no spotlight.
   - waitFor: an event name the game reports with ctx.tutorialStep(name) (a no-op outside a tutorial), or a
     predicate (root) → truthy, polled a few times per second. The step moves on once the player has done it.

   App.coach.run(spec, { root, onEnd }) draws the steps; js/shell/tutorial.js offers the tutorial on a game's first
   open, runs the practice round and remembers per profile that the player finished or skipped it.
   Accessible: the bubble is a labelled, non-modal dialog; every step is announced in a polite live region; focus moves
   to the Next button (or into the spotlighted control) and goes back where it was at the end; Escape skips; no motion
   with prefers-reduced-motion. */
(function (App) {
  'use strict';
  const T = App.T;
  const MAX_STEPS = 12;
  const EVENT = /^[A-Za-z0-9:_-]{1,40}$/;
  const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

  /** Errors in a tutorial spec (empty = OK). Used by App.validateGame and tools/check.mjs (through registration). */
  function specErrors(t) {
    if (!t || typeof t !== 'object' || Array.isArray(t)) return ['"tutorial" must be { steps: [...], options?, seed? }'];
    const errors = [];
    for (const k of Object.keys(t)) if (!['steps', 'options', 'seed'].includes(k)) errors.push(`"tutorial" has an unknown field "${k}"`);
    if (t.options != null && (typeof t.options !== 'object' || Array.isArray(t.options))) errors.push('"tutorial.options" must be an object of option values');
    if (t.seed != null && !(Number.isInteger(t.seed) && t.seed >= 0)) errors.push('"tutorial.seed" must be a whole number >= 0');
    if (!Array.isArray(t.steps) || !t.steps.length) { errors.push('"tutorial.steps" must be a list of 1 to ' + MAX_STEPS + ' steps'); return errors; }
    if (t.steps.length > MAX_STEPS) errors.push(`"tutorial.steps" has ${t.steps.length} steps; keep it to ${MAX_STEPS} or fewer`);
    t.steps.forEach((s, i) => {
      const at = `"tutorial.steps"[${i}]`;
      if (!s || typeof s !== 'object') { errors.push(`${at} must be { text, target?, waitFor? }`); return; }
      if (typeof s.text !== 'string' || !s.text.trim()) errors.push(`${at}.text must be a short sentence (App.T)`);
      if (s.target != null && typeof s.target !== 'string' && typeof s.target !== 'function') errors.push(`${at}.target must be a CSS selector or a function (root) → element`);
      if (s.waitFor != null && typeof s.waitFor !== 'function' && !(typeof s.waitFor === 'string' && EVENT.test(s.waitFor))) errors.push(`${at}.waitFor must be an event name (letters, digits, - _ :) or a function (root) → boolean`);
      for (const k of Object.keys(s)) if (!['text', 'target', 'waitFor'].includes(k)) errors.push(`${at} has an unknown field "${k}"`);
    });
    return errors;
  }

  const CSS = `
.coach { position: fixed; inset: 0; z-index: 90; pointer-events: none; }
.coach.dim { background: rgba(35, 31, 42, .42); }
.coach-spot { position: fixed; border: 2.5px solid var(--edge); border-radius: 14px; box-shadow: 0 0 0 3px var(--hi, #F2C641), 0 0 0 200vmax rgba(35, 31, 42, .42);
  transition: top .22s ease, left .22s ease, width .22s ease, height .22s ease; }
.coach-spot[hidden] { display: none; }
.coach-spot::after { content: ""; position: absolute; inset: -9px; border: 3px solid var(--hi, #F2C641); border-radius: 18px; animation: coach-pulse 1.6s ease-out infinite; }
@keyframes coach-pulse { from { opacity: .9; transform: scale(.97); } to { opacity: 0; transform: scale(1.06); } }
.coach-bubble { position: fixed; pointer-events: auto; width: min(340px, calc(100vw - 24px)); box-sizing: border-box; padding: 12px 14px 12px;
  background: var(--surface); color: var(--ink); border: 2.5px solid var(--edge); border-radius: 16px; box-shadow: var(--shadow-lg);
  transition: top .22s ease, left .22s ease; outline: none; }
.coach-bubble:focus-visible { box-shadow: 0 0 0 4px var(--accent-soft), var(--shadow-lg); }
.coach-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
.coach-count { font-family: var(--round); font-weight: 850; font-size: 12.5px; color: var(--muted); font-variant-numeric: tabular-nums; }
.coach-dots { display: inline-flex; gap: 4px; margin-left: 8px; vertical-align: middle; }
.coach-dots i { width: 7px; height: 7px; border-radius: 99px; border: 1.5px solid var(--edge); background: var(--surface-2); }
.coach-dots i.on { background: var(--hi, #F2C641); }
.coach-text { margin: 2px 0 8px; font-size: 15px; line-height: 1.45; }
.coach-wait { display: flex; align-items: center; gap: 6px; margin: 0 0 6px; font-family: var(--round); font-weight: 800; font-size: 13px; color: var(--ink-2); }
.coach-wait::before { content: ""; width: 9px; height: 9px; border-radius: 99px; background: var(--hi, #F2C641); border: 2px solid var(--edge); animation: coach-blink 1.2s ease-in-out infinite; }
@keyframes coach-blink { 50% { opacity: .35; } }
.coach-actions { display: flex; justify-content: flex-end; gap: 8px; }
.coach-skip { font-size: 13px; }
.coach-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; }
@media (prefers-reduced-motion: reduce) {
  .coach-spot, .coach-bubble { transition: none; }
  .coach-spot::after, .coach-wait::before { animation: none; }
}`;

  let active = null; // the coach run on screen (one at a time)

  /** Shows the steps of a tutorial over `root`. Returns { stop(), signal(name), get step() }. */
  function run(spec, o) {
    o = o || {};
    if (active) active.stop();
    App.injectCss('coach', CSS);
    const { h } = App;
    const root = o.root || document.body;
    const steps = spec.steps;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const back = document.activeElement;
    let i = -1, ended = false, poll = null, target = null, advancing = null;

    const spot = h('div', { class: 'coach-spot', 'aria-hidden': 'true', hidden: true });
    const live = h('p', { class: 'coach-sr', role: 'status', 'aria-live': 'polite' });
    const count = h('span', { class: 'coach-count' });
    const dots = h('span', { class: 'coach-dots', 'aria-hidden': 'true' }, steps.map(() => h('i')));
    const text = h('p', { class: 'coach-text', id: 'coach-text' });
    const wait = h('p', { class: 'coach-wait', hidden: true }, T('Your turn: try it on the board', 'Jij bent: probeer het op het bord'));
    const next = h('button', { type: 'button', class: 'btn sm primary coach-next', onclick: () => go(i + 1) });
    const skip = h('button', { type: 'button', class: 'btn sm ghost coach-skip', onclick: () => end('skipped') }, T('Skip tutorial', 'Uitleg overslaan'));
    const bubble = h('div', { class: 'coach-bubble', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'coach-title', 'aria-describedby': 'coach-text', tabindex: '-1' },
      h('div', { class: 'coach-head' }, h('span', null, h('span', { class: 'coach-count', id: 'coach-title' }, count), dots), skip),
      text, wait, h('div', { class: 'coach-actions' }, next));
    const layer = h('div', { class: 'coach', 'data-step': '0' }, spot, bubble, live);
    document.body.appendChild(layer);

    const find = (s) => {
      if (!s || s.target == null) return null;
      try { return typeof s.target === 'function' ? s.target(root) || null : root.querySelector(s.target); } catch { return null; }
    };
    function place() {
      if (ended) return;
      const s = steps[i];
      if (!s) return;
      if (!target || !target.isConnected) target = find(s); // games redraw their board: look the target up again
      const vw = innerWidth, vh = innerHeight, bw = bubble.offsetWidth, bh = bubble.offsetHeight, gap = 12, pad = 6;
      const r = target && target.getBoundingClientRect();
      const visible = r && r.width > 0 && r.height > 0;
      spot.hidden = !visible;
      layer.classList.toggle('dim', !visible);
      let top, left;
      if (visible) {
        Object.assign(spot.style, { top: r.top - pad + 'px', left: r.left - pad + 'px', width: r.width + 2 * pad + 'px', height: r.height + 2 * pad + 'px' });
        if (vh - r.bottom - pad >= bh + gap * 2) top = r.bottom + pad + gap;
        else if (r.top - pad >= bh + gap * 2) top = r.top - pad - gap - bh;
        else top = vh - bh - gap; // a big target (the whole board): the bubble sits at the bottom of the screen
        left = r.left + r.width / 2 - bw / 2;
      } else { top = vh - bh - gap - 8; left = (vw - bw) / 2; }
      bubble.style.top = Math.max(gap, Math.min(vh - bh - gap, top)) + 'px';
      bubble.style.left = Math.max(gap, Math.min(vw - bw - gap, left)) + 'px';
    }
    function go(n) {
      if (ended) return;
      if (n >= steps.length) { end('done'); return; }
      clearInterval(poll); poll = null; clearTimeout(advancing); advancing = null;
      i = n;
      const s = steps[i], last = i === steps.length - 1, waits = s.waitFor != null;
      layer.dataset.step = String(i + 1);
      count.textContent = T(`Step ${i + 1} of ${steps.length}`, `Stap ${i + 1} van ${steps.length}`);
      Array.from(dots.children).forEach((d, k) => d.classList.toggle('on', k <= i));
      text.textContent = s.text;
      wait.hidden = !waits;
      next.hidden = waits;
      next.textContent = last ? T('Done', 'Klaar') : T('Next', 'Volgende');
      live.textContent = count.textContent + ': ' + s.text;
      target = find(s);
      if (target && target.scrollIntoView) {
        const r = target.getBoundingClientRect();
        if (r.top < 0 || r.bottom > innerHeight) target.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
      }
      place();
      requestAnimationFrame(place);
      // focus: the Next button, or the control the player has to use (keyboard players go straight to it)
      const into = waits && target ? (target.matches(FOCUSABLE) ? target : target.querySelector(FOCUSABLE)) : null;
      (waits ? into || bubble : next).focus({ preventScroll: true });
      if (typeof s.waitFor === 'function') {
        poll = setInterval(() => { let ok = false; try { ok = !!s.waitFor(root); } catch {} if (ok) done(); }, 250);
      }
    }
    /** The player did what the step asked: a short moment to see the result, then the next step. */
    function done() {
      if (ended || advancing) return;
      clearInterval(poll); poll = null;
      const at = i;
      advancing = setTimeout(() => { advancing = null; if (i === at) go(i + 1); }, reduced ? 150 : 450);
    }
    const onKey = (e) => {
      if (e.key !== 'Escape' || ended || document.querySelector('.modal-bg')) return;
      e.preventDefault(); e.stopPropagation();
      end('skipped');
    };
    const tick = setInterval(place, 250);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    window.addEventListener('keydown', onKey, true);

    function end(result) {
      if (ended) return;
      ended = true;
      clearInterval(poll); clearInterval(tick); clearTimeout(advancing);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('keydown', onKey, true);
      layer.remove();
      if (active === api) active = null;
      if (result !== 'stopped' && back && back.isConnected && back.focus) { try { back.focus({ preventScroll: true }); } catch {} }
      if (o.onEnd) o.onEnd(result);
    }
    const api = {
      stop: () => end('stopped'),
      skip: () => end('skipped'),
      signal(name) {
        const s = steps[i];
        if (!ended && s && typeof s.waitFor === 'string' && s.waitFor === name) done();
      },
      get step() { return i; },
      get ended() { return ended; },
    };
    active = api;
    go(0);
    return api;
  }

  App.coach = {
    specErrors,
    run,
    /** A game reported a step (ctx.tutorialStep): passed to the tutorial on screen, if any. */
    signal(name) { if (active) active.signal(String(name)); },
    get active() { return active; },
  };
})(window.App);
