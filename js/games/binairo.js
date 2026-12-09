(function () {
  const { range } = App;
  const T = App.T;
  let R = App.makeRng(App.randomSeed());
  const rand = (n) => R.int(n), pick = (a) => R.pick(a), shuffle = (a) => R.shuffle(a), random = () => R.next();

  // g: array n*n of -1 | 0 | 1
  function lineOk(vals, n, full) {
    let c0 = 0, c1 = 0;
    for (let i = 0; i < n; i++) {
      const v = vals[i];
      if (v === 0) c0++; else if (v === 1) c1++;
      if (i >= 2 && v >= 0 && v === vals[i - 1] && v === vals[i - 2]) return false;
    }
    return c0 <= n / 2 && c1 <= n / 2;
  }
  const rowOf = (g, n, r) => g.slice(r * n, r * n + n);
  const colOf = (g, n, c) => range(n).map((r) => g[r * n + c]);
  function cellOk(g, n, i) {
    const r = (i / n) | 0, c = i % n;
    const row = rowOf(g, n, r), col = colOf(g, n, c);
    if (!lineOk(row, n) || !lineOk(col, n)) return false;
    if (!row.includes(-1)) for (let k = 0; k < n; k++) if (k !== r) { const o = rowOf(g, n, k); if (!o.includes(-1) && o.every((v, j) => v === row[j])) return false; }
    if (!col.includes(-1)) for (let k = 0; k < n; k++) if (k !== c) { const o = colOf(g, n, k); if (!o.includes(-1) && o.every((v, j) => v === col[j])) return false; }
    return true;
  }
  function propagate(g, n) {
    let changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < n * n; i++) {
        if (g[i] !== -1) continue;
        g[i] = 0; const a = cellOk(g, n, i);
        g[i] = 1; const b = cellOk(g, n, i);
        g[i] = -1;
        if (!a && !b) return false;
        if (a !== b) { g[i] = a ? 0 : 1; changed = true; }
      }
    }
    return true;
  }
  /** Counts solutions up to `limit`. Make (the editor's check): `out` collects them, and with a node budget
      the count is -1 when the budget runs out. */
  function count(grid, n, limit, out, budget) {
    let found = 0, nodes = 0;
    (function rec(g) {
      if (found >= limit) return;
      if (budget && ++nodes > budget) return;
      if (!propagate(g, n)) return;
      const i = g.indexOf(-1);
      if (i < 0) { found++; if (out) out.push(g); return; }
      for (const v of [0, 1]) { const c = g.slice(); c[i] = v; if (cellOk(c, n, i)) rec(c); if (found >= limit || (budget && nodes > budget)) return; }
    })(grid.slice());
    return budget && nodes > budget && found < limit ? -1 : found;
  }
  function full(n) {
    const g = Array(n * n).fill(-1);
    let steps = 0;
    const ok = (function rec(i) {
      if (++steps > 20000) return false;
      if (i === n * n) return true;
      for (const v of shuffle([0, 1])) { g[i] = v; if (cellOk(g, n, i) && rec(i + 1)) return true; }
      g[i] = -1;
      return false;
    })(0);
    return ok ? g : null;
  }
  function generate(n, rng) {
    if (rng) R = rng;
    let sol = null;
    while (!sol) sol = full(n);
    const p = sol.slice();
    for (const i of shuffle(range(n * n))) {
      const v = p[i]; p[i] = -1;
      if (count(p, n, 2) !== 1) p[i] = v;
    }
    return { puzzle: p, solution: sol };
  }

  const css = `
  .bn { --bn-sh: var(--ill-shadow); display: grid; gap: 4px; width: min(100%, 460px); aspect-ratio: 1; padding: 8px; box-sizing: border-box; border: 2px solid var(--ill-ink); border-radius: 8px;
    background: var(--p-cream); box-shadow: 0 4px 0 var(--bn-sh); }
  [data-theme="dark"] .bn { --bn-sh: rgba(0, 0, 0, .55); }
  .bn button { position: relative; border: 1.5px solid color-mix(in srgb, var(--ill-ink) 22%, var(--p-paper)); background: var(--p-paper); border-radius: 5px; cursor: pointer; display: grid; place-items: center; padding: 0; transition: background .15s, border-color .15s; }
  .bn button:hover { border-color: color-mix(in srgb, var(--ill-ink) 45%, var(--p-paper)); }
  .bn i { position: relative; display: block; width: 66%; aspect-ratio: 1; border-radius: 50%; border: 2px solid var(--ill-ink); box-sizing: border-box; animation: pop .2s var(--ease); box-shadow: 0 3px 0 var(--ill-ink); margin-top: -3px; }
  .bn i::after { content: ""; position: absolute; left: 20%; top: 14%; width: 26%; height: 18%; border-radius: 50%; background: rgba(255, 255, 255, .7); transform: rotate(-30deg); }
  .bn .v0 i { background: var(--p-yellow); }
  .bn .v0 i::before { content: ""; position: absolute; inset: 24%; border-radius: 50%; border: 2px solid color-mix(in srgb, var(--ill-ink) 70%, var(--p-yellow)); background: color-mix(in srgb, var(--p-orange) 35%, var(--p-yellow)); }
  .bn .v1 i { background: var(--p-navy); }
  .bn .v1 i::after { background: rgba(255, 255, 255, .35); }
  .bn .given { background: color-mix(in srgb, var(--p-wood) 22%, var(--p-paper)); cursor: default; border-color: color-mix(in srgb, var(--ill-ink) 30%, var(--p-paper)); }
  .bn .given i { animation: none; box-shadow: 0 2px 0 var(--ill-ink); margin-top: -2px; }
  .bn .given::after { content: ""; position: absolute; right: 4px; top: 4px; width: 4px; height: 4px; border-radius: 50%; background: color-mix(in srgb, var(--ill-ink) 45%, transparent); }
  .bn .bad { border-color: var(--p-red); background: color-mix(in srgb, var(--p-red) 18%, var(--p-paper)); }
  .bn .bad i { box-shadow: 0 3px 0 var(--ill-ink), 0 0 0 3px color-mix(in srgb, var(--p-red) 55%, transparent); }
  .bn-note { font-size: 12.5px; color: var(--muted); text-align: center; }
  .g-bar .stat.warn b { color: var(--p-red); }
  `;

  /* Variants: classic, time race (within a time limit) and no safety net (no error marking, no hints). */
  const VARS = [['std', T('Classic', 'Klassiek')], ['race', T('Time race', 'Tijdrace')], ['blind', T('No safety net', 'Zonder vangnet')]];
  const RACE = { 4: 30, 6: 90, 8: 240, 10: 480 };
  const BASE = { 4: 20, 6: 60, 8: 150, 10: 300 };
  /* Sandbox values (docs/game-contract.md, "Tune"). Free squares are filled in from the solution after generating, like
     in the levels, so the puzzle stays unique; the generator itself is untouched. */
  const TUNE = [
    { key: 'extra', name: T('Free squares', 'Gratis vakjes'), desc: T('Part of the empty squares filled in for you at the start.', 'Deel van de lege vakjes dat al voor je is ingevuld.'), min: 0, max: 0.8, step: 0.05, def: 0, restart: true, fmt: (v) => Math.round(v * 100) + '%' },
    { key: 'limit', name: T('Time limit', 'Tijdslimiet'), desc: T('0: as in the variant (only Time race has one).', '0: zoals in de variant (alleen Tijdrace heeft er een).'), min: 0, max: 900, step: 15, def: 0, restart: true, fmt: (v) => (v ? App.fmtTime(v) : T('Variant', 'Variant')) },
    { key: 'hints', name: T('Hints', 'Hints'), desc: T('How many hints you can use.', 'Hoeveel hints je mag gebruiken.'), min: 0, max: 11, step: 1, def: 11, fmt: (v) => (v >= 11 ? '∞' : String(v)) },
  ];
  const vOpt = (ctx, k, d) => { const v = ctx.locked ? ((ctx.session.options || {})[k] ?? d) : ctx.setting(k, d); if (v !== d) ctx.option(k, v); return v; };
  const lvOpt = (ctx, k, d) => (ctx.locked && k in (ctx.session.options || {}) ? ctx.option(k, d) : d);
  const LEVELS = (() => {
    const out = [];
    const add = (size, extra, extraOpt) => out.push(Object.assign({ size, extra }, extraOpt || {}));
    [[4, 0.5], [4, 0.3], [4, 0.15], [4, 0], [4, 0], [6, 0.6], [6, 0.5], [6, 0.4], [6, 0.35], [6, 0.3]].forEach(([n, e]) => add(n, e));
    [0.3, 0.25, 0.2, 0.2, 0.15, 0.1, 0.1, 0.05, 0, 0].forEach((e) => add(6, e));
    [0.5, 0.45, 0.4, 0.35, 0.3, 0.25, 0.2, 0.15, 0.1, 0.05].forEach((e) => add(8, e));
    [[6, 0.1, 75], [6, 0, 60], [8, 0.3, 200], [8, 0.2, 180], [8, 0.1, 170], [6, 0, 0, 1], [8, 0.2, 0, 1], [8, 0, 0, 1], [8, 0, 200], [8, 0, 0]].forEach(([n, e, lim, blind]) => add(n, e, { limit: lim || 0, blind: !!blind }));
    [0.4, 0.35, 0.3, 0.25, 0.2, 0.15, 0.1, 0.05, 0, 0].forEach((e) => add(10, e));
    [[10, 0.2, 420], [10, 0.1, 0, 1], [10, 0, 450], [10, 0.1, 400, 1], [10, 0, 0, 1], [10, 0, 420], [10, 0, 360], [10, 0, 0, 1], [10, 0, 330], [10, 0, 300, 1]].forEach(([n, e, lim, blind]) => add(n, e, { limit: lim || 0, blind: !!blind }));
    return out;
  })();

  /* ---------- Make: a binairo of your own (js/core/creator.js) ----------
     data: { v: 1, n: 4 | 6 | 8 | 10, givens: [n×n of -1 (empty), 0 (open) or 1 (filled)] }
     The check: the givens break no rule, and the solver finds exactly one solution. */
  const SIZES = [4, 6, 8, 10];
  const BUDGET = 4000;
  /** Givens that break a rule, by kind: three in a row, too many of one kind in a line, two equal full lines. */
  function ruleBreaks(n, g) {
    const three = new Set(), many = new Set(), twin = new Set();
    const lines = [];
    for (let k = 0; k < n; k++) { lines.push(range(n).map((j) => k * n + j)); lines.push(range(n).map((j) => j * n + k)); }
    for (const line of lines) {
      const vals = line.map((i) => g[i]);
      for (let j = 2; j < n; j++) if (vals[j] >= 0 && vals[j] === vals[j - 1] && vals[j] === vals[j - 2]) [j - 2, j - 1, j].forEach((x) => three.add(line[x]));
      for (const v of [0, 1]) if (vals.filter((x) => x === v).length > n / 2) line.forEach((i) => { if (g[i] === v) many.add(i); });
    }
    for (let a = 0; a < lines.length; a++) for (let b = a + 2; b < lines.length; b += 2) { // rows with rows, columns with columns
      const A = lines[a], B = lines[b];
      if (A.every((i) => g[i] >= 0) && A.every((i, j) => g[i] === g[B[j]])) A.concat(B).forEach((i) => twin.add(i));
    }
    return { three, many, twin, all: new Set([...three, ...many, ...twin]) };
  }
  function validBinairo(d) {
    if (!d || typeof d !== 'object' || !SIZES.includes(d.n)) return [T('The grid must be 4×4, 6×6, 8×8 or 10×10.', 'Het raster moet 4×4, 6×6, 8×8 of 10×10 zijn.')];
    const n = d.n;
    if (!Array.isArray(d.givens) || d.givens.length !== n * n || !d.givens.every((x) => x === -1 || x === 0 || x === 1)) return [T('This binairo is damaged.', 'Deze binairo is beschadigd.')];
    const b = ruleBreaks(n, d.givens), e = [];
    if (b.three.size) e.push(T('Three equal circles in a row (marked in red).', 'Drie gelijke rondjes op een rij (rood gemarkeerd).'));
    if (b.many.size) e.push(T(`A row or column has more than ${n / 2} of one kind.`, `Een rij of kolom heeft meer dan ${n / 2} van één soort.`));
    if (b.twin.size) e.push(T('Two rows or two columns are the same.', 'Twee rijen of twee kolommen zijn gelijk.'));
    return e;
  }
  function solveBinairo(d) {
    const sols = [], c = count(d.givens, d.n, 2, sols, BUDGET);
    if (c < 0) return { count: -1 };
    if (c < 2) return { count: c, solution: sols[0] || null };
    const [a, b] = sols, at = range(d.n * d.n).filter((i) => a[i] !== b[i]);
    return { count: 2, solution: a, at,
      msg: T(`More than one solution: the ${at.length} marked squares can go either way. Add a given there (or tap “Add a given”).`,
        `Meer dan één oplossing: de ${at.length} gemarkeerde vakjes kunnen allebei. Zet daar een gegeven neer (of tik op “Gegeven erbij”).`) };
  }
  function fromData(d) {
    if (validBinairo(d).length) return null;
    const r = solveBinairo(d);
    return r.count === 1 ? { n: d.n, puzzle: d.givens.slice(), solution: r.solution } : null;
  }

  function binairoEditor(root, ed) {
    const { h } = ed;
    const d = ed.data, n = d.n, NN = n * n;
    let tool = ed.setting('mk-tool', 0), amb = [], solution = null, showSol = !!ed.setting('mk-sol', false), paint = null;
    const undo = [];
    const board = h('div', { class: 'bn board bn-mk-board', style: { gridTemplateColumns: `repeat(${n}, 1fr)`, gridTemplateRows: `repeat(${n}, 1fr)`, gap: n > 8 ? '3px' : '5px' } });
    const cells = range(NN).map((i) => { const b = h('button', { 'aria-label': T('square', 'vak') + ' ' + (i + 1), dataset: { i } }); board.appendChild(b); return b; });
    const status = h('p', { class: 'pg-note bn-mk-status', 'aria-live': 'polite' });
    const snap = () => { undo.push(d.givens.slice()); if (undo.length > 200) undo.shift(); };
    const changed = () => { amb = []; solution = null; ed.change(); render(); };
    function set(i) {
      if (d.givens[i] === paint) return;
      d.givens[i] = paint;
      render();
    }
    ed.on(board, 'pointerdown', (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      e.preventDefault();
      const i = +t.dataset.i;
      snap();
      paint = tool === -1 ? -1 : d.givens[i] === tool ? -1 : tool;
      set(i); App.sfx.tap();
    });
    ed.on(window, 'pointermove', (e) => {
      if (paint == null) return;
      const el = document.elementFromPoint(e.clientX, e.clientY), t = el && el.closest && el.closest('.bn-mk-board button');
      if (t) set(+t.dataset.i);
    });
    const up = () => { if (paint == null) return; paint = null; if (undo.length && undo[undo.length - 1].join() === d.givens.join()) undo.pop(); else changed(); };
    ed.on(window, 'pointerup', up);
    ed.on(window, 'pointercancel', up);
    ed.on(board, 'keydown', (e) => {
      const t = e.target.closest('button');
      if (!t || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      const i = +t.dataset.i;
      snap(); d.givens[i] = d.givens[i] === -1 ? 0 : d.givens[i] === 0 ? 1 : -1; changed();
    });
    function edit(fn) { snap(); fn(); changed(); }
    function addGiven() {
      if (validBinairo(d).length) { App.toast(T('First fix the rules in the checklist.', 'Los eerst de regels in de controle op.')); return; }
      const r = solveBinairo(d);
      if (r.count === 1) { App.toast(T('There is already exactly one solution.', 'Er is al precies één oplossing.')); return; }
      if (r.count !== 2) { App.toast(T('There is no solution: remove a given first.', 'Er is geen oplossing: haal eerst een gegeven weg.')); return; }
      const i = r.at[App.rand(r.at.length)];
      edit(() => { d.givens[i] = r.solution[i]; });
      App.sfx.good();
    }
    function trim() {
      const r = validBinairo(d).length ? null : solveBinairo(d);
      if (!r || r.count !== 1) { App.toast(T('This only works when there is exactly one solution.', 'Dit kan alleen als er precies één oplossing is.')); return; }
      const g = d.givens.slice();
      let gone = 0;
      for (const i of App.shuffle(range(NN).filter((k) => g[k] >= 0))) {
        const v = g[i]; g[i] = -1;
        if (count(g, n, 2, null, BUDGET) !== 1) g[i] = v; else gone++;
      }
      edit(() => { d.givens = g; });
      App.toast(T(gone + ' removed', gone + ' weggehaald'));
    }
    function render() {
      const bad = ruleBreaks(n, d.givens).all;
      cells.forEach((b, i) => {
        const x = d.givens[i], ghost = x < 0 && showSol && solution ? solution[i] : -1;
        b.className = (x >= 0 ? 'given v' + x : ghost >= 0 ? 'bn-mk-sol v' + ghost : '') + (bad.has(i) ? ' bad' : '') + (amb.includes(i) ? ' bn-mk-amb' : '');
        const v = x >= 0 ? x : ghost;
        if (b._v !== v) { b.replaceChildren(v >= 0 ? h('i') : ''); b._v = v; }
        b.setAttribute('aria-label', T('square', 'vak') + ' ' + (i + 1) + ': ' + (x === 0 ? T('open', 'open') : x === 1 ? T('filled', 'dicht') : T('empty', 'leeg')));
      });
      const k = d.givens.filter((x) => x >= 0).length;
      status.textContent = T(`${k} givens of ${NN} squares`, `${k} gegeven van ${NN} vakjes`);
    }
    ed.onCheck((res) => {
      const s = res.solve;
      amb = s && s.count === 2 && s.at ? s.at : [];
      solution = s && s.count >= 1 ? s.solution : null;
      render();
    });
    ed.keys((e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'z') doUndo();
    });
    function doUndo() { const u = undo.pop(); if (!u) return; d.givens = u; changed(); }
    const tools = ed.seg([[0, T('Open', 'Open')], [1, T('Filled', 'Dicht')], [-1, T('Erase', 'Gum')]], tool, (v) => { tool = +v; ed.setSetting('mk-tool', tool); });
    root.append(h('div', { class: 'bn-mk' },
      h('div', { class: 'bn-mk-main' }, tools, board),
      h('div', { class: 'bn-mk-side' },
        ed.panel(T('Givens', 'Gegevens'),
          status,
          ed.hint(T('Pick open or filled and tap or drag over squares to place the givens the player starts with. Red breaks a rule; after the check, yellow squares can still go either way.',
            'Kies open of dicht en tik of sleep over vakjes om de gegevens te plaatsen waarmee de speler begint. Rood breekt een regel; na de controle kunnen gele vakjes nog allebei.')),
          ed.tools(
            ed.btn(T('Undo', 'Ongedaan'), doUndo, '', 'undo'),
            ed.btn(T('Add a given', 'Gegeven erbij'), addGiven, '', 'bulb'),
            ed.btn(T('Remove extra', 'Overbodige weg'), trim, '', 'erase')),
          ed.toggle(T('Show the solution', 'Toon de oplossing'), showSol, (x) => { showSol = x; ed.setSetting('mk-sol', x); render(); })),
        ed.panel(T('Start from a random binairo', 'Begin met een willekeurige binairo'),
          ed.tools(
            ed.btn(T('Random', 'Willekeurig'), () => { const p = generate(n, App.makeRng(App.randomSeed())); edit(() => { d.givens = p.puzzle; }); App.sfx.good(); }, '', 'restart'),
            ed.btn(T('Clear', 'Wissen'), () => edit(() => { d.givens = Array(NN).fill(-1); }), 'ghost', 'x'))))));
    render();
  }
  function thumbBinairo(d) {
    const n = d.n, s = 44 / n;
    let out = '<rect x="1" y="1" width="46" height="46" rx="5" fill="#F4E9D2" stroke="#231F2A" stroke-width="2"/>';
    d.givens.forEach((x, i) => {
      const cx = (2 + (i % n) * s + s / 2).toFixed(2), cy = (2 + ((i / n) | 0) * s + s / 2).toFixed(2);
      if (x >= 0) out += `<circle cx="${cx}" cy="${cy}" r="${(s * 0.34).toFixed(2)}" fill="${x ? '#22324F' : '#F2C641'}" stroke="#231F2A" stroke-width="${n > 8 ? 0.8 : 1.1}"/>`;
      else out += `<circle cx="${cx}" cy="${cy}" r="${(s * 0.12).toFixed(2)}" fill="#231F2A" opacity=".18"/>`;
    });
    return out;
  }
  const CREATE = {
    check: 'unique',
    sizes: SIZES.map((n) => [n, n + '×' + n]),
    blank: (n) => { n = SIZES.includes(+n) ? +n : 6; return { v: 1, n, givens: Array(n * n).fill(-1) }; },
    editor: binairoEditor,
    validate: validBinairo,
    solve: solveBinairo,
    summary: (d) => T(`${d.n}×${d.n} · ${d.givens.filter((x) => x >= 0).length} givens`, `${d.n}×${d.n} · ${d.givens.filter((x) => x >= 0).length} gegeven`),
    thumb: thumbBinairo,
    css: `
    .bn-mk { display: flex; flex-direction: column; gap: 16px; align-items: center; width: 100%; }
    .bn-mk-main { display: flex; flex-direction: column; align-items: center; gap: 12px; width: 100%; max-width: 470px; }
    .bn-mk-board { touch-action: none; user-select: none; -webkit-user-select: none; margin-inline: auto; }
    .bn-mk-board.bn .given { cursor: pointer; }
    .bn-mk-board .bn-mk-sol i { opacity: .3; animation: none; box-shadow: none; margin-top: 0; }
    .bn-mk-board .bn-mk-amb { background: color-mix(in srgb, var(--p-yellow) 55%, var(--p-paper)); border-color: color-mix(in srgb, var(--p-orange) 70%, var(--ill-ink)); }
    .bn-mk-side { display: flex; flex-direction: column; gap: 14px; width: 100%; max-width: 470px; }
    .bn-mk-status { margin: 0; font: 850 15px var(--round); color: var(--ink); font-variant-numeric: tabular-nums; }
    @container mk-stage (min-width: 740px) {
      .bn-mk { display: grid; grid-template-columns: minmax(0, 470px) minmax(240px, 300px); justify-content: center; align-items: start; gap: 22px; }
    }
    `,
  };

  App.register({
    id: 'binairo', name: 'Binairo', cat: 'logic',
    by: 'IAMichan', added: '2026-12-07',
    changes: [{ by: 'IAMichan', date: '2026-12-08', what: T('Make your own puzzles in the editor and share them in the gallery.', 'Maak je eigen puzzels in de editor en deel ze in de galerij.') },
      { by: 'IAMichan', date: '2026-12-09', what: T('Play with the keyboard or a game controller; the help lists the controls. Zen mode: play without a clock or a way to fail.', 'Speel met toetsenbord of gamecontroller; de uitleg noemt de besturing. Zen-modus: spelen zonder klok en zonder te kunnen verliezen.') },
      { by: 'IAMichan', date: '2026-12-09', what: T('Sandbox: play with free squares, a time limit and the number of hints.', 'Zandbak: speel met gratis vakjes, een tijdslimiet en het aantal hints.') }],
    tune: TUNE,
    desc: T('Fill the grid with zeros and ones following three rules.', 'Vul het raster met nullen en enen volgens drie regels.'),
    tags: 'takuzu binary',
    daily: true,
    score: { unit: 'time', better: 'min' },
    zen: true, hints: true,
    icon: '<circle cx="7.5" cy="7.5" r="3"/><circle cx="16.5" cy="7.5" r="3" fill="currentColor"/><circle cx="7.5" cy="16.5" r="3" fill="currentColor"/><circle cx="16.5" cy="16.5" r="3"/>',
    bestLabel: (s) => { const v = s.get('best:8', null); return v != null ? App.fmtTime(v) : null; },
    controls: [
      { keys: 'Arrows', pad: 'dpad', do: T('Choose a square', 'Kies een vak') },
      { keys: ['Enter', 'Space'], pad: 'A', do: T('Change the square', 'Vak wisselen') },
    ],
    help: T(`<p>Fill every square with an open or a filled circle.</p><h3>Rules</h3><ul>
      <li>Never more than two identical circles next to or below each other.</li>
      <li>Every row and column has as many open as filled circles.</li>
      <li>No two rows or two columns are the same.</li></ul><p>Tap to cycle: empty, open, filled.</p>
      <h3>Variants</h3><ul><li><b>Time race</b>: solve it before time runs out (30 seconds on 4×4 up to 8 minutes on 10×10).</li>
      <li><b>No safety net</b>: mistakes aren’t marked and there are no hints.</li></ul>
      <p>In the <b>levels</b> you get extra squares filled in for free at first; later you have to make do with the minimum.</p>`, `<p>Vul elk vakje met een open of dichte rondje.</p><h3>Regels</h3><ul>
      <li>Nooit meer dan twee gelijke rondjes naast of onder elkaar.</li>
      <li>Elke rij en kolom bevat evenveel open als dichte rondjes.</li>
      <li>Geen twee rijen of twee kolommen zijn gelijk.</li></ul><p>Tik om te wisselen: leeg, open, dicht.</p>
      <h3>Varianten</h3><ul><li><b>Tijdrace</b>: los op voor de tijd om is (30 seconden bij 4×4 tot 8 minuten bij 10×10).</li>
      <li><b>Zonder vangnet</b>: fouten worden niet gemarkeerd en er zijn geen hints.</li></ul>
      <p>In de <b>levels</b> krijg je eerst extra cijfers cadeau; later moet je het met het minimum doen.</p>`),
    css,
    create: CREATE,
    levels: {
      count: LEVELS.length,
      get(k) {
        const L = LEVELS[k - 1];
        const options = { size: L.size, extra: L.extra };
        if (L.limit) options.limit = L.limit;
        if (L.blind) options.blind = 1;
        const t3 = Math.round(BASE[L.size] * (1 - L.extra * 0.6)), t2 = t3 * 2;
        return {
          options,
          goal: T('Solve ' + L.size + '×' + L.size + (L.limit ? ' within ' + App.fmtTime(L.limit) : '') + (L.blind ? ', with no safety net' : ''),
            'Los ' + L.size + '×' + L.size + ' op' + (L.limit ? ' binnen ' + App.fmtTime(L.limit) : '') + (L.blind ? ', zonder vangnet' : '')),
          stars: (r) => (r.hints ? 1 : r.score <= t3 ? 3 : r.score <= t2 ? 2 : 1),
          starsText: T('Stars without hints: ', 'Sterren zonder hints: ') + '3★ ≤ ' + App.fmtTime(t3) + ' · 2★ ≤ ' + App.fmtTime(t2),
        };
      },
      worlds: [[T('First circles', 'Eerste rondjes'), 1], [T('Six by six', 'Zes bij zes'), 11], [T('Eight by eight', 'Acht bij acht'), 21], [T('Under pressure', 'Onder druk'), 31], [T('Ten by ten', 'Tien bij tien'), 41], [T('Master', 'Meester'), 51]],
    },
    achievements: [
      { id: 'fast6', name: T('Lightning fast', 'Bliksemsnel'), desc: T('Solve a 6×6 within 45 seconds.', 'Los een 6×6 op binnen 45 seconden.'), icon: 'bolt', test: (e) => e.win && e.data && e.data.n === 6 && !e.data.extra && e.score <= 45 },
      { id: 'quick8', name: T('Quick thinker', 'Vlotte denker'), desc: T('Solve an 8×8 within 3 minutes.', 'Los een 8×8 op binnen 3 minuten.'), icon: 'clock', test: (e) => e.win && e.data && e.data.n === 8 && !e.data.extra && e.score <= 180 },
      { id: 'ten', name: T('On your own', 'Eigen kracht'), desc: T('Solve a 10×10 without hints.', 'Los een 10×10 op zonder hints.'), icon: 'bulb', test: (e) => e.win && e.hints === 0 && e.data && e.data.n === 10 },
      { id: 'race', name: T('Beat the clock', 'Klokvast'), desc: T('Win a time race.', 'Win een tijdrace.'), icon: 'flame', test: (e) => e.win && e.data && e.data.limit > 0 },
      { id: 'blind', name: T('No safety net', 'Zonder vangnet'), desc: T('Solve an 8×8 or larger without mistake marking.', 'Los een 8×8 of groter op zonder foutmarkering.'), icon: 'flag', test: (e) => e.win && e.data && e.data.blind && e.data.n >= 8 },
      { id: 'race10', name: T('Sprint', 'Spurt'), desc: T('Win a time race on 10×10.', 'Win een tijdrace op 10×10.'), icon: 'trophy', test: (e) => e.win && e.data && e.data.limit > 0 && e.data.n === 10 },
      { id: 'w50', name: T('Binary hero', 'Binaire held'), desc: T('Solve 50 binairos.', 'Los 50 binairo’s op.'), icon: 'crown', test: () => App.records('binairo').get('stat:solved', 0) >= 50 },
    ],
    mount(root, ctx) {
      const { h } = ctx;
      const isLevel = ctx.mode === 'level';
      const custom = ctx.custom ? fromData(ctx.custom) : null; // Make: a binairo someone made themselves
      if (ctx.custom && !custom) { root.append(ctx.placeholder({ big: true, alert: true, art: 'x', text: T('This binairo is damaged and cannot be played.', 'Deze binairo is beschadigd en kan niet gespeeld worden.') })); return; }
      const fixed = isLevel || !!custom;
      const v = fixed ? 'std' : vOpt(ctx, 'var', 'std');
      const n = custom ? custom.n : isLevel ? lvOpt(ctx, 'size', 6) : ctx.option('size', 6);
      const limit = custom || ctx.zen ? 0 : isLevel ? lvOpt(ctx, 'limit', 0) : ctx.tune('limit') || (v === 'race' ? RACE[n] || 240 : 0);
      const blind = custom || ctx.zen ? false : isLevel ? !!lvOpt(ctx, 'blind', 0) : v === 'blind';
      const extra = isLevel ? lvOpt(ctx, 'extra', 0) : custom ? 0 : ctx.tune('extra');
      const { puzzle, solution } = custom || generate(n, ctx.rng);
      if (extra > 0) { // levels: give back part of the removed cells for free
        const open = range(n * n).filter((i) => puzzle[i] < 0);
        const k = Math.round(open.length * extra);
        ctx.shuffle(open).slice(0, isLevel ? k : Math.min(k, open.length - 1)).forEach((i) => (puzzle[i] = solution[i])); // the Sandbox always leaves a square to fill
      }
      const g = puzzle.slice();
      let done = false, hints = 0;
      const bar = ctx.bar([{ key: 'size', label: T('Grid', 'Raster'), value: n + '×' + n }, { key: 'time', label: limit ? T('Left', 'Nog') : T('Time', 'Tijd'), value: limit ? ctx.fmtTime(limit) : '0:00' }, { key: 'left', label: T('Empty', 'Open'), value: '' }]);
      const timer = ctx.timer((s) => {
        if (!limit) { bar.set('time', ctx.fmtTime(s)); return; }
        bar.set('time', ctx.fmtTime(Math.max(0, limit - s)));
        bar.querySelectorAll('.stat')[1].classList.toggle('warn', limit - s <= 10);
        if (s >= limit && !done) timeUp();
      });
      const seg = fixed ? null : ctx.optionSeg('size', [[4, '4×4'], [6, '6×6'], [8, '8×8'], [10, '10×10']], 6);
      const vseg = fixed || ctx.locked ? null : ctx.choice(VARS, v, (nv) => { ctx.setSetting('var', nv); ctx.restart(); }, 'var');
      const board = h('div', { class: 'bn board', style: { gridTemplateColumns: `repeat(${n}, 1fr)`, gridTemplateRows: `repeat(${n}, 1fr)`, gap: n > 8 ? '3px' : '5px' } });
      const cells = range(n * n).map((i) => { const b = h('button', { onclick: () => tap(i), 'aria-label': T('square', 'vak') }); board.appendChild(b); return b; });
      let showErr = !blind && ctx.setting('err', true);
      const data = () => ({ n, limit, blind, extra, var: v });

      function render() {
        const bad = new Set();
        if (showErr) {
          for (let k = 0; k < n; k++) {
            const r = range(n).map((j) => k * n + j), c = range(n).map((j) => j * n + k);
            [r, c].forEach((line) => { if (!lineOk(line.map((i) => g[i]), n)) line.forEach((i) => g[i] >= 0 && bad.add(i)); });
          }
        }
        cells.forEach((b, i) => {
          b.className = (puzzle[i] >= 0 ? 'given ' : '') + (g[i] >= 0 ? 'v' + g[i] : '') + (bad.has(i) ? ' bad' : '');
          if (b._v !== g[i]) { b.replaceChildren(g[i] >= 0 ? h('i') : ''); b._v = g[i]; }
        });
        bar.set('left', g.filter((x) => x < 0).length);
      }
      function tap(i) {
        if (done || puzzle[i] >= 0) return;
        timer.start();
        g[i] = g[i] === -1 ? 0 : g[i] === 0 ? 1 : -1;
        ctx.sfx.tap();
        render();
        check();
      }
      function timeUp() {
        done = true; timer.stop();
        ctx.finish({ win: false, score: limit, hints, data: data(), title: T('Time’s up', 'Tijd is op'), text: (() => { const k = g.filter((x) => x < 0).length; return T('You had ' + ctx.fmtTime(limit) + '. ' + k + (k === 1 ? ' square' : ' squares') + ' still empty.', 'Je had ' + ctx.fmtTime(limit) + '. Nog ' + k + ' vakjes open.'); })(), stats: [[T('Grid', 'Raster'), n + '×' + n]] });
      }
      function check() {
        if (!g.includes(-1)) {
          // valid if all constraints hold (solution is unique)
          const ok = g.every((x, k) => x === solution[k]);
          if (ok) {
            done = true; timer.stop();
            const t = timer.get(), nb = !fixed && v === 'std' && !hints && ctx.setBest(n, t, 'min');
            ctx.setStat('solved', ctx.stat('solved', 0) + 1);
            ctx.finish({ win: true, score: t, hints, data: data(), title: T('Solved', 'Opgelost'), stats: [[T('Grid', 'Raster'), n + '×' + n], [T('Time', 'Tijd'), ctx.fmtTime(t), nb], ['Hints', hints]] });
          } else ctx.toast(T('Not quite right yet', 'Nog niet helemaal goed'));
        }
      }
      const tools = blind ? h('div', { class: 'bn-note' }, T('No safety net: no mistake marking and no hints.', 'Zonder vangnet: geen foutmarkering en geen hints.'))
        : h('div', { class: 'g-row' }, ctx.toggle(T('Show mistakes', 'Fouten tonen'), showErr, (x) => { showErr = x; ctx.setSetting('err', x); render(); }));
      // the shell's Hint button (top bar, H key); not in the no-safety-net variant
      if (!blind) ctx.onHint(() => {
        if (done) return false;
        if (ctx.tune('hints') < 11 && hints >= ctx.tune('hints')) { ctx.toast(T('No hints left', 'Geen hints meer')); return false; }
        const wrong = range(n * n).filter((i) => g[i] >= 0 && g[i] !== solution[i]);
        const i = wrong.length ? wrong[0] : ctx.pick(range(n * n).filter((k) => g[k] < 0));
        if (i == null) return false;
        hints++;
        g[i] = solution[i]; cells[i].classList.add('shake'); render(); timer.start(); check();
      });
      root.append(bar, seg || vseg ? h('div', { class: 'g-row' }, seg, vseg) : '', board, tools);
      ctx.input.grid(board, 'button', { cols: n });
      render();
      if (limit) timer.start();
    },
  });
})();
