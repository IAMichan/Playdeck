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
  function count(grid, n, limit) {
    let found = 0;
    (function rec(g) {
      if (found >= limit) return;
      if (!propagate(g, n)) return;
      const i = g.indexOf(-1);
      if (i < 0) { found++; return; }
      for (const v of [0, 1]) { const c = g.slice(); c[i] = v; if (cellOk(c, n, i)) rec(c); if (found >= limit) return; }
    })(grid.slice());
    return found;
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

  App.register({
    id: 'binairo', name: 'Binairo', cat: 'logic',
    by: 'IAMichan', added: '2026-12-07',
    desc: T('Fill the grid with zeros and ones following three rules.', 'Vul het raster met nullen en enen volgens drie regels.'),
    tags: 'takuzu binary',
    daily: true,
    score: { unit: 'time', better: 'min' },
    icon: '<circle cx="7.5" cy="7.5" r="3"/><circle cx="16.5" cy="7.5" r="3" fill="currentColor"/><circle cx="7.5" cy="16.5" r="3" fill="currentColor"/><circle cx="16.5" cy="16.5" r="3"/>',
    bestLabel: (s) => { const v = s.get('best:8', null); return v != null ? App.fmtTime(v) : null; },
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
      const v = isLevel ? 'std' : vOpt(ctx, 'var', 'std');
      const n = isLevel ? lvOpt(ctx, 'size', 6) : ctx.option('size', 6);
      const limit = isLevel ? lvOpt(ctx, 'limit', 0) : v === 'race' ? RACE[n] || 240 : 0;
      const blind = isLevel ? !!lvOpt(ctx, 'blind', 0) : v === 'blind';
      const extra = isLevel ? lvOpt(ctx, 'extra', 0) : 0;
      const { puzzle, solution } = generate(n, ctx.rng);
      if (extra > 0) { // levels: give back part of the removed cells for free
        const open = range(n * n).filter((i) => puzzle[i] < 0);
        ctx.shuffle(open).slice(0, Math.round(open.length * extra)).forEach((i) => (puzzle[i] = solution[i]));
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
      const seg = isLevel ? null : ctx.optionSeg('size', [[4, '4×4'], [6, '6×6'], [8, '8×8'], [10, '10×10']], 6);
      const vseg = isLevel || ctx.locked ? null : ctx.choice(VARS, v, (nv) => { ctx.setSetting('var', nv); ctx.restart(); }, 'var');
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
            const t = timer.get(), nb = !isLevel && v === 'std' && !hints && ctx.setBest(n, t, 'min');
            ctx.setStat('solved', ctx.stat('solved', 0) + 1);
            ctx.finish({ win: true, score: t, hints, data: data(), title: T('Solved', 'Opgelost'), stats: [[T('Grid', 'Raster'), n + '×' + n], [T('Time', 'Tijd'), ctx.fmtTime(t), nb], ['Hints', hints]] });
          } else ctx.toast(T('Not quite right yet', 'Nog niet helemaal goed'));
        }
      }
      const tools = blind ? h('div', { class: 'bn-note' }, T('No safety net: no mistake marking and no hints.', 'Zonder vangnet: geen foutmarkering en geen hints.'))
        : h('div', { class: 'g-row' }, ctx.toggle(T('Show mistakes', 'Fouten tonen'), showErr, (x) => { showErr = x; ctx.setSetting('err', x); render(); }),
          ctx.btn('Hint', () => {
            if (done) return;
            const wrong = range(n * n).filter((i) => g[i] >= 0 && g[i] !== solution[i]);
            const i = wrong.length ? wrong[0] : ctx.pick(range(n * n).filter((k) => g[k] < 0));
            if (i == null) return;
            hints++;
            g[i] = solution[i]; cells[i].classList.add('shake'); render(); timer.start(); check();
          }, '', 'bulb'));
      root.append(bar, seg || vseg ? h('div', { class: 'g-row' }, seg, vseg) : '', board, tools);
      render();
      if (limit) timer.start();
    },
  });
})();
