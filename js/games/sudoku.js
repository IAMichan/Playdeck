(function () {
  const { range } = App;
  let R = App.makeRng(App.randomSeed());
  const rand = (n) => R.int(n), pick = (a) => R.pick(a), shuffle = (a) => R.shuffle(a), random = () => R.next();
  const box = (i) => (((i / 27) | 0) * 3) + (((i % 9) / 3) | 0);
  const pc = (m) => { let c = 0; while (m) { m &= m - 1; c++; } return c; };

  function search(grid, limit, randomize) {
    const g = grid.slice(), R = Array(9).fill(0), C = Array(9).fill(0), B = Array(9).fill(0);
    for (let i = 0; i < 81; i++) if (g[i]) { const m = 1 << g[i]; R[(i / 9) | 0] |= m; C[i % 9] |= m; B[box(i)] |= m; }
    let n = 0, found = null;
    (function rec() {
      if (n >= limit) return;
      let best = -1, bm = 0, bc = 10;
      for (let i = 0; i < 81; i++) if (!g[i]) {
        const m = ~(R[(i / 9) | 0] | C[i % 9] | B[box(i)]) & 0x3fe, c = pc(m);
        if (c < bc) { bc = c; best = i; bm = m; if (c <= 1) break; }
      }
      if (best < 0) { n++; if (!found) found = g.slice(); return; }
      if (!bc) return;
      let vals = []; for (let v = 1; v <= 9; v++) if (bm & (1 << v)) vals.push(v);
      if (randomize) shuffle(vals);
      const r = (best / 9) | 0, c = best % 9, b = box(best);
      for (const v of vals) {
        const m = 1 << v;
        g[best] = v; R[r] |= m; C[c] |= m; B[b] |= m;
        rec();
        g[best] = 0; R[r] &= ~m; C[c] &= ~m; B[b] &= ~m;
        if (n >= limit) return;
      }
    })();
    return { n, found };
  }

  function generate(target, rng) {
    if (rng) R = rng;
    const sol = search(Array(81).fill(0), 1, true).found;
    const p = sol.slice();
    let filled = 81;
    for (const i of shuffle(range(81))) {
      if (filled <= target) break;
      const v = p[i]; p[i] = 0;
      if (search(p, 2).n !== 1) p[i] = v; else filled--;
    }
    return { puzzle: p, solution: sol };
  }

  const LV = { easy: [40, 'Makkelijk'], medium: [32, 'Normaal'], hard: [27, 'Moeilijk'], expert: [23, 'Expert'] };

  const css = `
  .sd { --sd-line: color-mix(in srgb, var(--ill-ink) 22%, var(--p-paper)); --sd-sh: var(--ill-shadow); display: grid; grid-template-columns: repeat(9, 1fr); width: min(100%, 470px); aspect-ratio: 1; border: 2px solid var(--ill-ink); border-radius: 6px; overflow: hidden; color: var(--ill-ink);
    background: var(--p-paper) repeating-linear-gradient(0deg, transparent 0 5px, color-mix(in srgb, var(--p-wood) 6%, transparent) 5px 6px); box-shadow: 0 4px 0 var(--sd-sh), 6px 8px 0 -2px var(--p-cream), 6px 8px 0 0 var(--ill-ink); margin-bottom: 8px; }
  [data-theme="dark"] .sd { --sd-sh: rgba(0, 0, 0, .55); }
  .sd > div { position: relative; display: grid; place-items: center; font-size: clamp(17px, 5.2vw, 26px); font-weight: 540; cursor: pointer; border-right: 1px solid var(--sd-line); border-bottom: 1px solid var(--sd-line); transition: background .12s; color: var(--p-blue); font-family: ui-rounded, "SF Pro Rounded", var(--font); }
  .sd > div:nth-child(9n) { border-right: 0; }
  .sd > div:nth-child(9n+3), .sd > div:nth-child(9n+6) { border-right: 2px solid var(--ill-ink); }
  .sd > div:nth-child(n+19):nth-child(-n+27), .sd > div:nth-child(n+46):nth-child(-n+54) { border-bottom: 2px solid var(--ill-ink); }
  .sd > div:nth-child(n+73) { border-bottom: 0; }
  .sd .given { color: var(--ill-ink); font-weight: 700; font-family: var(--font); }
  .sd .peer { background: color-mix(in srgb, var(--p-yellow) 13%, transparent); }
  .sd .same { background: color-mix(in srgb, var(--p-teal) 22%, transparent); }
  .sd .sel { background: color-mix(in srgb, var(--p-yellow) 62%, var(--p-paper)); box-shadow: inset 0 0 0 2px var(--ill-ink); }
  .sd .err { color: var(--p-red); text-decoration: underline wavy var(--p-red) 1.5px; text-underline-offset: 3px; }
  .sd .err::after { content: ""; position: absolute; inset: 0; background: color-mix(in srgb, var(--p-red) 14%, transparent); pointer-events: none; }
  .sd .flash { animation: sd-flash .55s ease-out; }
  @keyframes sd-flash { 0% { background: color-mix(in srgb, var(--p-green) 45%, var(--p-paper)); } 100% { background: transparent; } }
  .sd .notes { display: grid; grid-template-columns: repeat(3, 1fr); width: 100%; height: 100%; padding: 2px; }
  .sd .notes span { display: grid; place-items: center; font-size: clamp(8px, 2.3vw, 11px); color: #8A8273; font-weight: 500; line-height: 1; font-family: "Bradley Hand", "Segoe Print", "Comic Sans MS", var(--font); }
  .sd .notes span.hl { color: var(--ill-ink); font-weight: 800; background: color-mix(in srgb, var(--p-yellow) 55%, transparent); border-radius: 50%; }
  `;

  App.register({
    id: 'sudoku', name: 'Sudoku', cat: 'Logica',
    desc: 'De klassieker, met notities, hints en vier niveaus.',
    daily: true,
    score: { unit: 'time', better: 'min' },
    icon: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17"/>',
    bestLabel: (s) => { const v = s.get('best:medium', null); return v != null ? App.fmtTime(v) : null; },
    help: `<p>Vul het raster zodat elke rij, elke kolom en elk blok van 3×3 de cijfers 1 tot en met 9 precies één keer bevat.</p>
      <h3>Tips</h3><ul><li>Gebruik <b>Notities</b> om kandidaten bij te houden.</li><li>Op een toetsenbord: cijfers, pijltjes, Backspace en N voor notities.</li><li>Je spel wordt automatisch bewaard.</li></ul>`,
    css,
    mount(root, ctx) {
      const { h } = ctx;
      let level = ctx.option('level', 'easy');
      let st = ctx.load();
      if (!st || st.done || st.level !== level) {
        const g = generate(LV[level][0], ctx.rng);
        st = { level, puzzle: g.puzzle, solution: g.solution, grid: g.puzzle.slice(), notes: Array(81).fill(0), mistakes: 0, time: 0, hints: 0 };
      }
      level = st.level;
      let sel = st.puzzle.findIndex((v) => !v), notesMode = false;
      const undo = [];

      const bar = ctx.bar([{ key: 'lv', label: 'Niveau', value: LV[level][1] }, { key: 'time', label: 'Tijd', value: '0:00' }, { key: 'mis', label: 'Fouten', value: st.mistakes }]);
      const timer = ctx.timer((s) => bar.set('time', ctx.fmtTime(s)));
      timer.reset(st.time);
      const persist = () => { st.time = timer.get(); ctx.save(st); };

      const seg = ctx.optionSeg('level', Object.entries(LV).map(([k, v]) => [k, v[1]]), 'easy');
      const board = h('div', { class: 'sd board' });
      const cells = range(81).map((i) => { const d = h('div', { onclick: () => { sel = i; render(); } }); board.appendChild(d); return d; });

      const pad = h('div', { class: 'pad', style: { gridTemplateColumns: 'repeat(9, 1fr)' } });
      const padBtns = range(9).map((k) => { const b = h('button', { onclick: () => input(k + 1) }, String(k + 1), h('small')); pad.appendChild(b); return b; });
      const notesBtn = ctx.btn('Notities', () => { notesMode = !notesMode; notesBtn.classList.toggle('on', notesMode); }, '', 'pencil');
      const tools = h('div', { class: 'g-row' },
        ctx.btn('Ongedaan', doUndo, '', 'undo'), ctx.btn('Wis', () => input(0), '', 'erase'), notesBtn, ctx.btn('Hint', hint, '', 'bulb'));

      function render() {
        const sv = st.grid[sel], sr = (sel / 9) | 0, sc = sel % 9, sb = box(sel);
        const counts = Array(10).fill(0);
        st.grid.forEach((v, i) => { if (v && v === st.solution[i]) counts[v]++; });
        cells.forEach((d, i) => {
          const v = st.grid[i], r = (i / 9) | 0, c = i % 9;
          d.className = '';
          if (st.puzzle[i]) d.classList.add('given');
          if (r === sr || c === sc || box(i) === sb) d.classList.add('peer');
          if (sv && v === sv) d.classList.add('same');
          if (i === sel) d.classList.add('sel');
          if (v && !st.puzzle[i] && v !== st.solution[i]) d.classList.add('err');
          if (v) d.textContent = v;
          else if (st.notes[i]) {
            d.replaceChildren(h('div', { class: 'notes' }, range(9).map((k) => h('span', { class: sv === k + 1 ? 'hl' : '' }, st.notes[i] & (1 << (k + 1)) ? k + 1 : ''))));
          } else d.textContent = '';
        });
        padBtns.forEach((b, k) => { b.classList.toggle('done', counts[k + 1] >= 9); b.lastChild.textContent = 9 - counts[k + 1] || ''; });
        bar.set('mis', st.mistakes);
      }

      function input(v) {
        if (st.done || sel < 0 || st.puzzle[sel]) return;
        timer.start();
        undo.push({ i: sel, v: st.grid[sel], n: st.notes[sel] });
        if (v === 0) { st.grid[sel] = 0; st.notes[sel] = 0; }
        else if (notesMode && !st.grid[sel]) { st.notes[sel] ^= 1 << v; ctx.sfx.tap(); }
        else {
          if (st.grid[sel] === v) { st.grid[sel] = 0; }
          else {
            st.grid[sel] = v; st.notes[sel] = 0;
            if (v !== st.solution[sel]) { st.mistakes++; ctx.sfx.bad(); ctx.vibrate(25); }
            else {
              ctx.sfx.tap();
              // clear notes from peers
              const r = (sel / 9) | 0, c = sel % 9, b = box(sel);
              for (let i = 0; i < 81; i++) if ((i / 9 | 0) === r || i % 9 === c || box(i) === b) st.notes[i] &= ~(1 << v);
              flashUnits(sel);
            }
          }
        }
        render(); persist(); checkWin();
      }
      function flashUnits(i) {
        const r = (i / 9) | 0, c = i % 9, b = box(i);
        const groups = [range(9).map((k) => r * 9 + k), range(9).map((k) => k * 9 + c), range(81).filter((k) => box(k) === b)];
        groups.forEach((g) => { if (g.every((k) => st.grid[k] === st.solution[k])) g.forEach((k, j) => setTimeout(() => { cells[k].classList.remove('flash'); void cells[k].offsetWidth; cells[k].classList.add('flash'); }, j * 25)); });
      }
      function doUndo() { const u = undo.pop(); if (!u) return; st.grid[u.i] = u.v; st.notes[u.i] = u.n; sel = u.i; render(); persist(); }
      function hint() {
        if (st.done) return;
        let i = st.grid[sel] !== st.solution[sel] && !st.puzzle[sel] ? sel : st.grid.findIndex((v, k) => v !== st.solution[k]);
        if (i < 0) return;
        sel = i; st.hints++;
        const keep = notesMode; notesMode = false; input(st.solution[i]); notesMode = keep;
      }
      function checkWin() {
        if (!st.grid.every((v, i) => v === st.solution[i])) return;
        st.done = true; timer.stop();
        const t = timer.get();
        const nb = st.hints === 0 && ctx.setBest(level, t, 'min');
        ctx.clearSave();
        ctx.finish({ win: true, score: t, hints: st.hints, title: 'Sudoku opgelost', text: 'Netjes gedaan op niveau ' + LV[level][1].toLowerCase() + '.', stats: [['Tijd', ctx.fmtTime(t), nb], ['Fouten', st.mistakes], ['Hints', st.hints]] });
      }

      ctx.keys((e) => {
        if (/^[1-9]$/.test(e.key)) input(+e.key);
        else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') input(0);
        else if (e.key === 'n' || e.key === 'N') notesBtn.click();
        else if (e.key.startsWith('Arrow')) {
          e.preventDefault();
          const d = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
          sel = (sel + d + 81) % 81; render();
        } else if ((e.metaKey || e.ctrlKey) && e.key === 'z') doUndo();
      });

      root.append(bar, h('div', { class: 'g-row' }, seg), board, tools, pad);
      render();
      if (st.grid.some((v, i) => v && !st.puzzle[i])) timer.start();
      persist();
    },
  });
})();
