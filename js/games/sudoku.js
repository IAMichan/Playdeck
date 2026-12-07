(function () {
  const { range } = App;
  const T = App.T;
  let R = App.makeRng(App.randomSeed());
  const rand = (n) => R.int(n), pick = (a) => R.pick(a), shuffle = (a) => R.shuffle(a), random = () => R.next();
  /** Geometry: 9×9 with 3×3 boxes, or 6×6 with boxes of 2 rows × 3 columns. */
  const GEO = { 9: { N: 9, BR: 3, BC: 3 }, 6: { N: 6, BR: 2, BC: 3 } };
  let G = GEO[9];
  const box = (i) => (((((i / G.N) | 0) / G.BR) | 0) * (G.N / G.BC)) + (((i % G.N) / G.BC) | 0);
  const pc = (m) => { let c = 0; while (m) { m &= m - 1; c++; } return c; };

  function search(grid, limit, randomize) {
    const N = G.N, NN = N * N, FULL = (1 << (N + 1)) - 2;
    const g = grid.slice(), R = Array(N).fill(0), C = Array(N).fill(0), B = Array(N).fill(0);
    for (let i = 0; i < NN; i++) if (g[i]) { const m = 1 << g[i]; R[(i / N) | 0] |= m; C[i % N] |= m; B[box(i)] |= m; }
    let n = 0, found = null;
    (function rec() {
      if (n >= limit) return;
      let best = -1, bm = 0, bc = N + 1;
      for (let i = 0; i < NN; i++) if (!g[i]) {
        const m = ~(R[(i / N) | 0] | C[i % N] | B[box(i)]) & FULL, c = pc(m);
        if (c < bc) { bc = c; best = i; bm = m; if (c <= 1) break; }
      }
      if (best < 0) { n++; if (!found) found = g.slice(); return; }
      if (!bc) return;
      let vals = []; for (let v = 1; v <= N; v++) if (bm & (1 << v)) vals.push(v);
      if (randomize) shuffle(vals);
      const r = (best / N) | 0, c = best % N, b = box(best);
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

  function generate(target, rng, N) {
    if (rng) R = rng;
    G = GEO[N || 9];
    const NN = G.N * G.N;
    const sol = search(Array(NN).fill(0), 1, true).found;
    const p = sol.slice();
    let filled = NN;
    for (const i of shuffle(range(NN))) {
      if (filled <= target) break;
      const v = p[i]; p[i] = 0;
      if (search(p, 2).n !== 1) p[i] = v; else filled--;
    }
    return { puzzle: p, solution: sol };
  }

  const LV = { easy: [40, T('Easy', 'Makkelijk')], medium: [32, T('Normal', 'Normaal')], hard: [27, T('Hard', 'Moeilijk')], expert: [23, 'Expert'] };
  const LV6 = { easy: 22, medium: 18, hard: 15, expert: 13 };
  const RACE = { easy: 600, medium: 900, hard: 1200, expert: 1500 };

  const css = `
  .sd { --sd-line: color-mix(in srgb, var(--ill-ink) 22%, var(--p-paper)); --sd-sh: var(--ill-shadow); display: grid; grid-template-columns: repeat(var(--n, 9), 1fr); width: min(100%, 470px); aspect-ratio: 1; border: 2px solid var(--ill-ink); border-radius: 6px; overflow: hidden; color: var(--ill-ink);
    background: var(--p-paper) repeating-linear-gradient(0deg, transparent 0 5px, color-mix(in srgb, var(--p-wood) 6%, transparent) 5px 6px); box-shadow: 0 4px 0 var(--sd-sh), 6px 8px 0 -2px var(--p-cream), 6px 8px 0 0 var(--ill-ink); margin-bottom: 8px; }
  [data-theme="dark"] .sd { --sd-sh: rgba(0, 0, 0, .55); }
  .sd > div { position: relative; display: grid; place-items: center; font-size: clamp(17px, 5.2vw, 26px); font-weight: 540; cursor: pointer; border-right: 1px solid var(--sd-line); border-bottom: 1px solid var(--sd-line); transition: background .12s; color: var(--p-blue); font-family: ui-rounded, "SF Pro Rounded", var(--font); }
  .sd > div.br { border-right: 2px solid var(--ill-ink); }
  .sd > div.bb { border-bottom: 2px solid var(--ill-ink); }
  .sd > div.lc { border-right: 0; }
  .sd > div.lr { border-bottom: 0; }
  .sd.n6 > div { font-size: clamp(22px, 7vw, 32px); }
  .sd.n6 .notes { grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(2, 1fr); }
  .sd.n6 .notes span { font-size: clamp(9px, 2.8vw, 13px); }
  .g-bar .stat.warn b { color: var(--p-red); }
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

  const VARS = [['std', T('Classic', 'Klassiek')], ['mini', 'Mini 6×6'], ['race', T('Time race', 'Tijdrace')], ['flawless', T('Flawless', 'Foutloos')]];
  const vOpt = (ctx, k, d) => { const v = ctx.locked ? ((ctx.session.options || {})[k] ?? d) : ctx.setting(k, d); if (v !== d) ctx.option(k, v); return v; };
  const lvOpt = (ctx, k, d) => (ctx.locked && k in (ctx.session.options || {}) ? ctx.option(k, d) : d);
  /** Target time in seconds for three stars, based on size and number of given digits. */
  const par = (n, g) => Math.round(n === 6 ? (1.5 + (22 - g) * 0.25) * 60 : (6 + Math.max(0, 40 - g) * 0.85) * 60);
  const lvName = (n, g) => (n === 6 ? (g >= 20 ? 'easy' : g >= 17 ? 'medium' : g >= 14 ? 'hard' : 'expert') : g >= 36 ? 'easy' : g >= 30 ? 'medium' : g >= 25 ? 'hard' : 'expert');
  const LEVELS = (() => {
    const out = [];
    const add = (n, givens, x) => out.push(Object.assign({ n, givens }, x || {}));
    [24, 23, 22, 21, 20, 19, 18, 18, 17, 16].forEach((g) => add(6, g));
    [[16], [15], [15, 0, 0], [14], [14, 150], [13], [13, 0, 0], [12], [12, 180], [12, 0, 0]].forEach(([g, lim, mis]) => add(6, g, { limit: lim || 0, maxmis: mis === 0 ? 0 : -1 }));
    [42, 41, 40, 40, 39, 38, 38, 37, 36, 36, 35, 35, 34, 34, 33].forEach((g) => add(9, g));
    [33, 32, 32, 31, 31, 30, 30, 30, 29, 29, 29, 28, 28, 28, 28].forEach((g, i) => add(9, g, i % 5 === 4 ? { limit: par(9, g) * 2 } : {}));
    [28, 27, 27, 27, 26, 26, 26, 26, 25, 25, 25, 25, 25, 25, 25].forEach((g, i) => add(9, g, i % 4 === 3 ? { maxmis: 0 } : i % 5 === 2 ? { limit: par(9, g) * 2 } : {}));
    [25, 24, 24, 24, 24, 23, 23, 23, 23, 23, 22, 22, 22, 22, 22].forEach((g, i) => add(9, g, i % 3 === 2 ? { maxmis: 0 } : i % 4 === 1 ? { limit: Math.round(par(9, g) * 1.8) } : {}));
    return out;
  })();

  App.register({
    id: 'sudoku', name: 'Sudoku', cat: 'logic',
    by: 'IAMichan', added: '2026-12-07',
    desc: T('The classic, with notes, hints and four levels.', 'De klassieker, met notities, hints en vier niveaus.'),
    daily: true,
    score: { unit: 'time', better: 'min' },
    icon: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17"/>',
    bestLabel: (s) => { const v = s.get('best:medium', null); return v != null ? App.fmtTime(v) : null; },
    help: T(`<p>Fill the grid so every row, every column and every 3×3 box contains the digits 1 to 9 exactly once.</p>
      <h3>Variants</h3><ul>
      <li><b>Mini 6×6</b>: digits 1 to 6, with boxes of 2 rows by 3 columns. Quick to squeeze in.</li>
      <li><b>Time race</b>: solve it before time runs out (10 minutes on Easy up to 25 minutes on Expert).</li>
      <li><b>Flawless</b>: one wrong digit and the game is over.</li></ul>
      <h3>Tips</h3><ul><li>Use <b>Notes</b> to keep track of candidates.</li><li>On a keyboard: digits, arrow keys, Backspace and N for notes.</li><li>Your game is saved automatically.</li></ul>
      <p>In the <b>levels</b> you start with mini sudokus and work your way up to expert. Fast and without hints earns three stars.</p>`, `<p>Vul het raster zodat elke rij, elke kolom en elk blok van 3×3 de cijfers 1 tot en met 9 precies één keer bevat.</p>
      <h3>Varianten</h3><ul>
      <li><b>Mini 6×6</b>: cijfers 1 tot en met 6, met blokken van 2 rijen bij 3 kolommen. Snel tussendoor.</li>
      <li><b>Tijdrace</b>: los op voor de tijd om is (10 minuten op Makkelijk tot 25 minuten op Expert).</li>
      <li><b>Foutloos</b>: één verkeerd cijfer en het spel is voorbij.</li></ul>
      <h3>Tips</h3><ul><li>Gebruik <b>Notities</b> om kandidaten bij te houden.</li><li>Op een toetsenbord: cijfers, pijltjes, Backspace en N voor notities.</li><li>Je spel wordt automatisch bewaard.</li></ul>
      <p>In de <b>levels</b> begin je met mini-sudoku’s en werk je toe naar expert. Snel en zonder hints levert drie sterren op.</p>`),
    css,
    levels: {
      count: LEVELS.length,
      get(k) {
        const L = LEVELS[k - 1], t3 = par(L.n, L.givens), t2 = t3 * 2;
        const options = { n: L.n, givens: L.givens, level: lvName(L.n, L.givens) };
        if (L.limit) options.limit = L.limit;
        if (L.maxmis === 0) options.maxmis = 0;
        return {
          options,
          goal: T('Solve ' + (L.n === 6 ? 'a mini sudoku' : 'the sudoku') + (L.limit ? ' within ' + App.fmtTime(L.limit) : '') + (L.maxmis === 0 ? ' without mistakes' : ''),
            'Los ' + (L.n === 6 ? 'een mini-sudoku' : 'de sudoku') + ' op' + (L.limit ? ' binnen ' + App.fmtTime(L.limit) : '') + (L.maxmis === 0 ? ' zonder fouten' : '')),
          stars: (r) => (r.hints ? 1 : r.score <= t3 ? 3 : r.score <= t2 ? 2 : 1),
          starsText: T('Stars without hints: ', 'Sterren zonder hints: ') + '3★ ≤ ' + App.fmtTime(t3) + ' · 2★ ≤ ' + App.fmtTime(t2),
        };
      },
      worlds: [['Mini', 1], ['Mini plus', 11], [T('Classic', 'Klassiek'), 21], [T('Advanced', 'Gevorderd'), 36], [T('Tricky', 'Lastig'), 51], ['Expert', 66]],
    },
    achievements: [
      { id: 'spotless', name: T('Spotless', 'Smetteloos'), desc: T('Solve a 9×9 without mistakes and without hints.', 'Los een 9×9 op zonder fouten en zonder hints.'), icon: 'check', test: (e) => e.win && e.hints === 0 && e.data && e.data.n === 9 && e.data.mistakes === 0 },
      { id: 'expert', name: T('Expert eye', 'Expertblik'), desc: T('Solve Expert without hints.', 'Los Expert op zonder hints.'), icon: 'crown', test: (e) => e.win && e.hints === 0 && e.data && e.data.n === 9 && e.data.level === 'expert' },
      { id: 'mini', name: T('Little wonder', 'Klein wonder'), desc: T('Solve a mini sudoku within 2 minutes.', 'Los een mini-sudoku op binnen 2 minuten.'), icon: 'star', test: (e) => e.win && e.data && e.data.n === 6 && e.score <= 120 },
      { id: 'lightning', name: T('Lightning', 'Bliksem'), desc: T('Solve a 9×9 within 5 minutes.', 'Los een 9×9 op binnen 5 minuten.'), icon: 'bolt', test: (e) => e.win && e.data && e.data.n === 9 && e.score <= 300 },
      { id: 'race', name: T('Against the clock', 'Tegen de klok'), desc: T('Win a time race.', 'Win een tijdrace.'), icon: 'clock', test: (e) => e.win && e.data && e.data.limit > 0 },
      { id: 'flawless', name: T('No missteps', 'Zonder misstap'), desc: T('Win a flawless sudoku on Hard or Expert.', 'Win een foutloze sudoku op Moeilijk of Expert.'), icon: 'flame', test: (e) => e.win && e.data && e.data.maxmis === 0 && e.data.n === 9 && (e.data.level === 'hard' || e.data.level === 'expert') },
      { id: 'w50', name: T('Number king', 'Cijferkoning'), desc: T('Solve 50 sudokus.', 'Los 50 sudoku’s op.'), icon: 'trophy', test: () => App.records('sudoku').get('stat:solved', 0) >= 50 },
    ],
    mount(root, ctx) {
      const { h } = ctx;
      const isLevel = ctx.mode === 'level';
      const v = isLevel ? 'std' : vOpt(ctx, 'var', 'std');
      let level = isLevel ? lvOpt(ctx, 'level', 'easy') : ctx.option('level', 'easy');
      const N = isLevel ? lvOpt(ctx, 'n', 9) : v === 'mini' ? 6 : 9;
      const NN = N * N;
      const target = isLevel ? lvOpt(ctx, 'givens', 36) : N === 6 ? LV6[level] : LV[level][0];
      const limit = isLevel ? lvOpt(ctx, 'limit', 0) : v === 'race' ? RACE[level] : 0;
      const maxmis = isLevel ? lvOpt(ctx, 'maxmis', -1) : v === 'flawless' ? 0 : -1;
      let st = ctx.load();
      if (!st || st.done || st.level !== level || (st.n || 9) !== N || (st.var || 'std') !== v) {
        const g = generate(target, ctx.rng, N);
        st = { level, n: N, var: v, puzzle: g.puzzle, solution: g.solution, grid: g.puzzle.slice(), notes: Array(NN).fill(0), mistakes: 0, time: 0, hints: 0 };
      }
      G = GEO[N];
      level = st.level;
      let sel = st.puzzle.findIndex((x) => !x), notesMode = false;
      const undo = [];

      const bar = ctx.bar([{ key: 'lv', label: N === 6 ? 'Mini' : T('Level', 'Niveau'), value: LV[level][1] }, { key: 'time', label: limit ? T('Left', 'Nog') : T('Time', 'Tijd'), value: limit ? ctx.fmtTime(limit) : '0:00' }, { key: 'mis', label: maxmis === 0 ? T('Flawless', 'Foutloos') : T('Mistakes', 'Fouten'), value: st.mistakes }]);
      let ready = false;
      const timer = ctx.timer((s) => {
        if (!limit) { bar.set('time', ctx.fmtTime(s)); return; }
        bar.set('time', ctx.fmtTime(Math.max(0, limit - s)));
        bar.querySelectorAll('.stat')[1].classList.toggle('warn', limit - s <= 30);
        if (s >= limit && !st.done && ready) lose(T('Time’s up', 'Tijd is op'), T('You had ' + ctx.fmtTime(limit) + '.', 'Je had ' + ctx.fmtTime(limit) + '.'));
      });
      timer.reset(st.time);
      const persist = () => { st.time = timer.get(); ctx.save(st); };

      const seg = isLevel ? null : ctx.optionSeg('level', Object.entries(LV).map(([k, x]) => [k, x[1]]), 'easy');
      const vseg = isLevel || ctx.locked ? null : ctx.choice(VARS, v, (nv) => { ctx.setSetting('var', nv); ctx.restart(); }, 'var');
      const board = h('div', { class: 'sd board' + (N === 6 ? ' n6' : ''), style: { '--n': N } });
      const baseCls = range(NN).map((i) => {
        const r = (i / N) | 0, c = i % N, out = [];
        if (c === N - 1) out.push('lc'); else if ((c + 1) % G.BC === 0) out.push('br');
        if (r === N - 1) out.push('lr'); else if ((r + 1) % G.BR === 0) out.push('bb');
        return out.join(' ');
      });
      const cells = range(NN).map((i) => { const d = h('div', { onclick: () => { sel = i; render(); } }); board.appendChild(d); return d; });

      const pad = h('div', { class: 'pad', style: { gridTemplateColumns: `repeat(${N}, 1fr)` } });
      const padBtns = range(N).map((k) => { const b = h('button', { onclick: () => input(k + 1) }, String(k + 1), h('small')); pad.appendChild(b); return b; });
      const notesBtn = ctx.btn(T('Notes', 'Notities'), () => { notesMode = !notesMode; notesBtn.classList.toggle('on', notesMode); }, '', 'pencil');
      const tools = h('div', { class: 'g-row' },
        ctx.btn(T('Undo', 'Ongedaan'), doUndo, '', 'undo'), ctx.btn(T('Erase', 'Wis'), () => input(0), '', 'erase'), notesBtn, ctx.btn('Hint', hint, '', 'bulb'));

      function render() {
        const sv = st.grid[sel], sr = (sel / N) | 0, sc = sel % N, sb = box(sel);
        const counts = Array(N + 1).fill(0);
        st.grid.forEach((x, i) => { if (x && x === st.solution[i]) counts[x]++; });
        cells.forEach((d, i) => {
          const x = st.grid[i], r = (i / N) | 0, c = i % N;
          d.className = baseCls[i];
          if (st.puzzle[i]) d.classList.add('given');
          if (r === sr || c === sc || box(i) === sb) d.classList.add('peer');
          if (sv && x === sv) d.classList.add('same');
          if (i === sel) d.classList.add('sel');
          if (x && !st.puzzle[i] && x !== st.solution[i]) d.classList.add('err');
          if (x) d.textContent = x;
          else if (st.notes[i]) {
            d.replaceChildren(h('div', { class: 'notes' }, range(N).map((k) => h('span', { class: sv === k + 1 ? 'hl' : '' }, st.notes[i] & (1 << (k + 1)) ? k + 1 : ''))));
          } else d.textContent = '';
        });
        padBtns.forEach((b, k) => { b.classList.toggle('done', counts[k + 1] >= N); b.lastChild.textContent = N - counts[k + 1] || ''; });
        bar.set('mis', maxmis === 0 ? (st.mistakes ? '✗' : '✓') : st.mistakes);
      }

      function input(x) {
        if (st.done || sel < 0 || st.puzzle[sel]) return;
        timer.start();
        undo.push({ i: sel, v: st.grid[sel], n: st.notes[sel] });
        if (x === 0) { st.grid[sel] = 0; st.notes[sel] = 0; }
        else if (notesMode && !st.grid[sel]) { st.notes[sel] ^= 1 << x; ctx.sfx.tap(); }
        else {
          if (st.grid[sel] === x) { st.grid[sel] = 0; }
          else {
            st.grid[sel] = x; st.notes[sel] = 0;
            if (x !== st.solution[sel]) { st.mistakes++; ctx.sfx.bad(); ctx.vibrate(25); }
            else {
              ctx.sfx.tap();
              // clear notes from peers
              const r = (sel / N) | 0, c = sel % N, b = box(sel);
              for (let i = 0; i < NN; i++) if ((i / N | 0) === r || i % N === c || box(i) === b) st.notes[i] &= ~(1 << x);
              flashUnits(sel);
            }
          }
        }
        render(); persist();
        if (maxmis >= 0 && st.mistakes > maxmis) { lose(T('A mistake', 'Een fout'), T('In this variant you can’t make a single mistake.', 'In deze variant mag je geen enkele fout maken.')); return; }
        checkWin();
      }
      function flashUnits(i) {
        const r = (i / N) | 0, c = i % N, b = box(i);
        const groups = [range(N).map((k) => r * N + k), range(N).map((k) => k * N + c), range(NN).filter((k) => box(k) === b)];
        groups.forEach((g) => { if (g.every((k) => st.grid[k] === st.solution[k])) g.forEach((k, j) => setTimeout(() => { cells[k].classList.remove('flash'); void cells[k].offsetWidth; cells[k].classList.add('flash'); }, j * 25)); });
      }
      function doUndo() { const u = undo.pop(); if (!u || st.done) return; st.grid[u.i] = u.v; st.notes[u.i] = u.n; sel = u.i; render(); persist(); }
      function hint() {
        if (st.done) return;
        let i = st.grid[sel] !== st.solution[sel] && !st.puzzle[sel] ? sel : st.grid.findIndex((x, k) => x !== st.solution[k]);
        if (i < 0) return;
        sel = i; st.hints++;
        const keep = notesMode; notesMode = false; input(st.solution[i]); notesMode = keep;
      }
      const data = (t) => ({ n: N, level, mistakes: st.mistakes, var: v, limit, maxmis, time: t });
      function lose(title, text) {
        if (st.done) return;
        st.done = true; timer.stop();
        ctx.clearSave();
        ctx.finish({ win: false, score: limit || timer.get(), hints: st.hints, data: data(timer.get()), title, text, stats: [[T('Time', 'Tijd'), ctx.fmtTime(timer.get())], [T('Mistakes', 'Fouten'), st.mistakes]] });
      }
      function checkWin() {
        if (!st.grid.every((x, i) => x === st.solution[i])) return;
        st.done = true; timer.stop();
        const t = timer.get();
        const nb = !isLevel && v === 'std' && st.hints === 0 && ctx.setBest(level, t, 'min');
        ctx.setStat('solved', ctx.stat('solved', 0) + 1);
        ctx.clearSave();
        ctx.finish({ win: true, score: t, hints: st.hints, data: data(t), title: N === 6 ? T('Mini sudoku solved', 'Mini-sudoku opgelost') : T('Sudoku solved', 'Sudoku opgelost'), text: isLevel ? '' : T('Nicely done on ' + LV[level][1].toLowerCase() + ' level.', 'Netjes gedaan op niveau ' + LV[level][1].toLowerCase() + '.'), stats: [[T('Time', 'Tijd'), ctx.fmtTime(t), nb], [T('Mistakes', 'Fouten'), st.mistakes], ['Hints', st.hints]] });
      }

      ctx.keys((e) => {
        if (new RegExp('^[1-' + N + ']$').test(e.key)) input(+e.key);
        else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') input(0);
        else if (e.key === 'n' || e.key === 'N') notesBtn.click();
        else if (e.key.startsWith('Arrow')) {
          e.preventDefault();
          const d = { ArrowUp: -N, ArrowDown: N, ArrowLeft: -1, ArrowRight: 1 }[e.key];
          sel = (sel + d + NN) % NN; render();
        } else if ((e.metaKey || e.ctrlKey) && e.key === 'z') doUndo();
      });

      root.append(bar, seg || vseg ? h('div', { class: 'g-row' }, seg, vseg) : '', board, tools, pad);
      render();
      ready = true;
      if (st.grid.some((x, i) => x && !st.puzzle[i]) || limit) timer.start();
      persist();
    },
  });
})();
