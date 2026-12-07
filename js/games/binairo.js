(function () {
  const { range } = App;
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
  .bn { display: grid; gap: 4px; width: min(100%, 460px); aspect-ratio: 1; }
  .bn button { border: 1px solid var(--line); background: var(--surface); border-radius: 10px; cursor: pointer; display: grid; place-items: center; padding: 0; transition: background .15s, border-color .15s; }
  .bn button:hover { border-color: var(--line-2); }
  .bn i { display: block; width: 62%; aspect-ratio: 1; border-radius: 50%; animation: pop .2s var(--ease); }
  .bn .v0 i { background: var(--surface); box-shadow: inset 0 0 0 2.5px var(--ink); }
  .bn .v1 i { background: var(--ink); }
  .bn .given { background: var(--surface-2); cursor: default; }
  .bn .given i { animation: none; }
  .bn .given.v0 i { box-shadow: inset 0 0 0 2.5px var(--ink-2); }
  .bn .given.v1 i { background: var(--ink-2); }
  .bn .bad { border-color: var(--bad); background: var(--bad-soft); }
  `;

  App.register({
    id: 'binairo', name: 'Binairo', cat: 'Logica',
    desc: 'Vul het raster met nullen en enen volgens drie regels.',
    tags: 'takuzu binary',
    daily: true,
    score: { unit: 'time', better: 'min' },
    icon: '<circle cx="7.5" cy="7.5" r="3"/><circle cx="16.5" cy="7.5" r="3" fill="currentColor"/><circle cx="7.5" cy="16.5" r="3" fill="currentColor"/><circle cx="16.5" cy="16.5" r="3"/>',
    bestLabel: (s) => { const v = s.get('best:8', null); return v != null ? App.fmtTime(v) : null; },
    help: `<p>Vul elk vakje met een open of dichte rondje.</p><h3>Regels</h3><ul>
      <li>Nooit meer dan twee gelijke rondjes naast of onder elkaar.</li>
      <li>Elke rij en kolom bevat evenveel open als dichte rondjes.</li>
      <li>Geen twee rijen of twee kolommen zijn gelijk.</li></ul><p>Tik om te wisselen: leeg, open, dicht.</p>`,
    css,
    mount(root, ctx) {
      const { h } = ctx;
      const n = ctx.option('size', 6);
      const { puzzle, solution } = generate(n, ctx.rng);
      const g = puzzle.slice();
      let done = false;
      const bar = ctx.bar([{ key: 'size', label: 'Raster', value: n + '×' + n }, { key: 'time', label: 'Tijd', value: '0:00' }, { key: 'left', label: 'Open', value: '' }]);
      const timer = ctx.timer((s) => bar.set('time', ctx.fmtTime(s)));
      const seg = ctx.optionSeg('size', [[6, '6×6'], [8, '8×8'], [10, '10×10']], 6);
      const board = h('div', { class: 'bn board', style: { gridTemplateColumns: `repeat(${n}, 1fr)`, gap: n > 8 ? '3px' : '4px' } });
      const cells = range(n * n).map((i) => { const b = h('button', { onclick: () => tap(i), 'aria-label': 'vak' }); board.appendChild(b); return b; });
      let showErr = ctx.setting('err', true);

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
        bar.set('left', g.filter((v) => v < 0).length);
      }
      function tap(i) {
        if (done || puzzle[i] >= 0) return;
        timer.start();
        g[i] = g[i] === -1 ? 0 : g[i] === 0 ? 1 : -1;
        ctx.sfx.tap();
        render();
        check();
      }
      function check() {
        if (!g.includes(-1)) {
          // valid if all constraints hold (solution is unique)
          const ok = g.every((v, k) => v === solution[k]);
          if (ok) {
            done = true; timer.stop();
            const t = timer.get(), nb = ctx.setBest(n, t, 'min');
            ctx.finish({ win: true, score: t, title: 'Opgelost', stats: [['Raster', n + '×' + n], ['Tijd', ctx.fmtTime(t), nb]] });
          } else ctx.toast('Nog niet helemaal goed');
        }
      }
      root.append(bar, h('div', { class: 'g-row' }, seg), board,
        h('div', { class: 'g-row' }, ctx.toggle('Fouten tonen', showErr, (v) => { showErr = v; ctx.setSetting('err', v); render(); }),
          ctx.btn('Hint', () => {
            const wrong = range(n * n).filter((i) => g[i] >= 0 && g[i] !== solution[i]);
            const i = wrong.length ? wrong[0] : ctx.pick(range(n * n).filter((k) => g[k] < 0));
            if (i == null) return;
            g[i] = solution[i]; cells[i].classList.add('shake'); render(); timer.start(); check();
          }, '', 'bulb')));
      render();
    },
  });
})();
