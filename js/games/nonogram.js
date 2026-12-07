(function () {
  const { range } = App;
  let R = App.makeRng(App.randomSeed());
  const rand = (n) => R.int(n), pick = (a) => R.pick(a), shuffle = (a) => R.shuffle(a), random = () => R.next();
  const clueOf = (line) => { const out = []; let run = 0; line.forEach((v) => { if (v === 1) run++; else if (run) { out.push(run); run = 0; } }); if (run) out.push(run); return out.length ? out : [0]; };

  // line solver: known: -1 unknown, 0 empty, 1 filled. returns new known or null if contradiction
  function solveLine(clue, known) {
    const L = known.length, blocks = clue[0] === 0 ? [] : clue;
    const canF = Array(L).fill(false), canE = Array(L).fill(false);
    let any = false;
    const cur = Array(L).fill(0);
    const memo = new Map();
    function place(b, start) {
      const key = b * 64 + start;
      if (memo.has(key)) return memo.get(key);
      let ok = false;
      if (b === blocks.length) {
        ok = true;
        for (let i = start; i < L; i++) if (known[i] === 1) { ok = false; break; }
        memo.set(key, ok);
        return ok;
      }
      const len = blocks[b];
      for (let s = start; s + len <= L; s++) {
        if (s > start && known[s - 1] === 1) break;
        let fits = true;
        for (let i = s; i < s + len; i++) if (known[i] === 0) { fits = false; break; }
        if (!fits) continue;
        if (s + len < L && known[s + len] === 1) continue;
        if (place(b + 1, s + len + 1)) ok = true;
      }
      memo.set(key, ok);
      return ok;
    }
    // collect possibilities via second pass
    function mark(b, start) {
      if (b === blocks.length) { for (let i = start; i < L; i++) canE[i] = true; any = true; return; }
      const len = blocks[b];
      for (let s = start; s + len <= L; s++) {
        if (s > start && known[s - 1] === 1) break;
        let fits = true;
        for (let i = s; i < s + len; i++) if (known[i] === 0) { fits = false; break; }
        if (!fits) continue;
        if (s + len < L && known[s + len] === 1) continue;
        if (!place(b + 1, s + len + 1)) continue;
        for (let i = start; i < s; i++) canE[i] = true;
        for (let i = s; i < s + len; i++) canF[i] = true;
        if (s + len < L) canE[s + len] = true;
        mark(b + 1, s + len + 1);
      }
    }
    if (!place(0, 0)) return null;
    mark(0, 0);
    if (!any) return null;
    return known.map((v, i) => (canF[i] && !canE[i] ? 1 : canE[i] && !canF[i] ? 0 : v));
  }
  function lineSolvable(rows, cols, n) {
    const g = Array(n * n).fill(-1);
    let changed = true;
    while (changed) {
      changed = false;
      for (let r = 0; r < n; r++) {
        const k = g.slice(r * n, r * n + n), s = solveLine(rows[r], k);
        if (!s) return false;
        s.forEach((v, i) => { if (v !== k[i]) { g[r * n + i] = v; changed = true; } });
      }
      for (let c = 0; c < n; c++) {
        const k = range(n).map((r) => g[r * n + c]), s = solveLine(cols[c], k);
        if (!s) return false;
        s.forEach((v, i) => { if (v !== k[i]) { g[i * n + c] = v; changed = true; } });
      }
    }
    return !g.includes(-1);
  }
  function generate(n, rng) {
    if (rng) R = rng;
    for (let t = 0; t < 400; t++) {
      const d = 0.52 + random() * 0.12;
      const sol = range(n * n).map(() => (random() < d ? 1 : 0));
      const rows = range(n).map((r) => clueOf(sol.slice(r * n, r * n + n)));
      const cols = range(n).map((c) => clueOf(range(n).map((r) => sol[r * n + c])));
      if (lineSolvable(rows, cols, n)) return { sol, rows, cols };
    }
    return null;
  }

  const css = `
  .ng { --ng-line: color-mix(in srgb, var(--ill-ink) 20%, var(--p-paper)); --ng-sh: var(--ill-shadow); display: grid; width: min(100%, 520px); user-select: none; touch-action: none; padding: 10px 12px 12px 6px; box-sizing: border-box;
    background: var(--p-paper); border: 2px solid var(--ill-ink); border-radius: 6px; box-shadow: 0 4px 0 var(--ng-sh); color: var(--ill-ink); }
  [data-theme="dark"] .ng { --ng-sh: rgba(0, 0, 0, .55); }
  .ng .cc, .ng .rc { color: var(--ill-ink); font-weight: 700; font-variant-numeric: tabular-nums; transition: color .2s, opacity .2s; }
  .ng .cc { display: flex; flex-direction: column; justify-content: flex-end; align-items: center; padding-bottom: 4px; gap: 1px; line-height: 1.05; }
  .ng .cc:nth-child(odd), .ng .rc.alt { background: color-mix(in srgb, var(--p-yellow) 14%, transparent); border-radius: 3px 3px 0 0; }
  .ng .rc.alt { border-radius: 3px 0 0 3px; }
  .ng .rc { display: flex; justify-content: flex-end; align-items: center; padding-right: 6px; gap: 5px; }
  .ng .ok { color: color-mix(in srgb, var(--ill-ink) 35%, var(--p-paper)); text-decoration: line-through 1.5px; }
  .ng .cl { position: relative; background: var(--p-paper); box-shadow: inset -1px -1px 0 var(--ng-line); display: grid; place-items: center; cursor: pointer; }
  .ng .cl.f::before { content: ""; position: absolute; inset: 2px; border-radius: 2px; box-shadow: inset 0 0 0 1.5px var(--ill-ink), inset 0 -3px 0 rgba(0, 0, 0, .28); animation: pop .16s var(--ease);
    background: linear-gradient(rgba(255, 255, 255, .3), rgba(255, 255, 255, .3)) 22% 20% / 28% 14% no-repeat, var(--p-navy); transition: background .3s; }
  .ng .cl.x::after { content: "×"; color: #8A8273; font-size: 78%; line-height: 1; font-weight: 600; }
  .ng .cl.hl { background: color-mix(in srgb, var(--p-yellow) 26%, var(--p-paper)); }
  .ng.solved .cl.x::after { content: ""; }
  .ng.solved .cl.f::before { inset: 0; border-radius: 0; box-shadow: none; background: var(--p-teal); animation: none; }
  `;

  App.register({
    id: 'nonogram', name: 'Nonogram', cat: 'Logica',
    desc: 'Kleur vakjes op basis van de getallen langs de randen.',
    tags: 'picross griddler hanjie',
    daily: true,
    score: { unit: 'time', better: 'min' },
    icon: '<rect x="8" y="8" width="12.5" height="12.5" rx="1.5"/><path d="M3.5 9.5h2M3.5 13.5h2M3.5 17.5h2M10 3.5v2M14 3.5v2M18 3.5v2"/><rect x="10.5" y="10.5" width="3" height="3" fill="currentColor"/><rect x="14.5" y="14.5" width="3" height="3" fill="currentColor"/>',
    bestLabel: (s) => { const v = s.get('best:10', null); return v != null ? App.fmtTime(v) : null; },
    help: `<p>De getallen geven aan hoeveel aaneengesloten vakjes in die rij of kolom gekleurd zijn, in die volgorde. Tussen twee groepen zit minstens één leeg vakje.</p>
      <h3>Bediening</h3><ul><li>Tik of sleep om vakjes te kleuren.</li><li>Kies <b>Kruisje</b> om vakjes als leeg te markeren.</li><li>Elke puzzel heeft één oplossing die zonder gokken te vinden is.</li></ul>`,
    css,
    mount(root, ctx) {
      const { h } = ctx;
      const n = ctx.option('size', 10);
      const pz = generate(n, ctx.rng);
      const g = Array(n * n).fill(0); // 0 empty, 1 filled, 2 cross
      let mode = 'fill', done = false, drag = null, mistakesShown = false;
      const bar = ctx.bar([{ key: 'size', label: 'Raster', value: n + '×' + n }, { key: 'time', label: 'Tijd', value: '0:00' }]);
      const timer = ctx.timer((s) => bar.set('time', ctx.fmtTime(s)));
      const seg = ctx.optionSeg('size', [[5, '5×5'], [10, '10×10'], [15, '15×15']], 10);
      const modeSeg = ctx.seg([['fill', 'Kleuren'], ['cross', 'Kruisje']], mode, (v) => (mode = v));
      const maxR = Math.max(...pz.rows.map((r) => r.length)), maxC = Math.max(...pz.cols.map((c) => c.length));
      const fs = n >= 15 ? 10 : n >= 10 ? 12 : 15;
      const board = h('div', { class: 'ng board', style: { gridTemplateColumns: `minmax(${maxR * fs}px, auto) repeat(${n}, 1fr)`, fontSize: fs + 'px' } });
      board.appendChild(h('div'));
      const colEls = pz.cols.map((c) => { const e = h('div', { class: 'cc' }, c.map((x) => h('span', null, x))); board.appendChild(e); return e; });
      const rowEls = [], cells = [];
      for (let r = 0; r < n; r++) {
        const e = h('div', { class: 'rc' + (r % 2 ? '' : ' alt') }, pz.rows[r].map((x) => h('span', null, x)));
        rowEls.push(e); board.appendChild(e);
        for (let c = 0; c < n; c++) {
          const i = r * n + c;
          const cl = h('div', { class: 'cl', style: { aspectRatio: '1' } });
          cl.dataset.i = i;
          if (c % 5 === 4 || c === n - 1) cl.style.borderRight = '2px solid var(--ill-ink)';
          if (r % 5 === 4 || r === n - 1) cl.style.borderBottom = '2px solid var(--ill-ink)';
          if (!c) cl.style.borderLeft = '2px solid var(--ill-ink)';
          if (!r) cl.style.borderTop = '2px solid var(--ill-ink)';
          cells.push(cl); board.appendChild(cl);
        }
      }
      board.style.gridTemplateRows = `${Math.max(maxC * (fs + 2), 24)}px repeat(${n}, auto)`;

      function lineState(idx) { return idx.map((i) => (g[i] === 1 ? 1 : 0)); }
      function render() {
        cells.forEach((el, i) => { el.classList.toggle('f', g[i] === 1); el.classList.toggle('x', g[i] === 2); });
        for (let r = 0; r < n; r++) rowEls[r].classList.toggle('ok', clueOf(lineState(range(n).map((c) => r * n + c))).join() === pz.rows[r].join());
        for (let c = 0; c < n; c++) colEls[c].classList.toggle('ok', clueOf(lineState(range(n).map((r) => r * n + c))).join() === pz.cols[c].join());
      }
      function apply(i) {
        if (drag.done.has(i)) return;
        drag.done.add(i);
        g[i] = drag.value;
        render();
      }
      function highlight(i) {
        const r = (i / n) | 0, c = i % n;
        cells.forEach((el, k) => el.classList.toggle('hl', (k / n | 0) === r || k % n === c));
      }
      ctx.on(board, 'pointerdown', (e) => {
        const t = e.target.closest('.cl');
        if (!t || done) return;
        e.preventDefault();
        timer.start();
        const i = +t.dataset.i;
        const target = mode === 'fill' ? 1 : 2;
        drag = { value: g[i] === target ? 0 : target, done: new Set(), axis: null, start: i };
        apply(i); highlight(i); ctx.sfx.tap();
      });
      ctx.on(window, 'pointermove', (e) => {
        if (!drag) return;
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const t = el && el.closest && el.closest('.ng .cl');
        if (!t) return;
        let i = +t.dataset.i;
        const sr = (drag.start / n) | 0, sc = drag.start % n, r = (i / n) | 0, c = i % n;
        if (!drag.axis && i !== drag.start) drag.axis = r === sr ? 'row' : c === sc ? 'col' : null;
        if (drag.axis === 'row') i = sr * n + c; else if (drag.axis === 'col') i = r * n + sc;
        // fill the gap between start and current
        const a = drag.axis === 'row' ? [sc, c] : drag.axis === 'col' ? [sr, r] : null;
        if (a) for (let k = Math.min(a[0], a[1]); k <= Math.max(a[0], a[1]); k++) apply(drag.axis === 'row' ? sr * n + k : k * n + sc);
        else apply(i);
        highlight(i);
      });
      const up = () => { if (!drag) return; drag = null; cells.forEach((el) => el.classList.remove('hl')); check(); };
      ctx.on(window, 'pointerup', up);
      ctx.on(window, 'pointercancel', up);
      function check() {
        const ok = range(n).every((r) => rowEls[r].classList.contains('ok')) && range(n).every((c) => colEls[c].classList.contains('ok'));
        if (!ok) return;
        done = true; timer.stop();
        board.classList.add('solved');
        const t = timer.get(), nb = !mistakesShown && ctx.setBest(n, t, 'min');
        setTimeout(() => ctx.finish({ win: true, score: t, title: 'Puzzel opgelost', stats: [['Raster', n + '×' + n], ['Tijd', ctx.fmtTime(t), nb]] }), 500);
      }
      root.append(bar, h('div', { class: 'g-row' }, seg), board, h('div', { class: 'g-row' }, modeSeg,
        ctx.btn('Controleer', () => {
          mistakesShown = true;
          let wrong = 0;
          cells.forEach((el, i) => { if ((g[i] === 1 && !pz.sol[i]) || (g[i] === 2 && pz.sol[i])) { wrong++; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); el.style.outline = '2px solid var(--bad)'; setTimeout(() => (el.style.outline = ''), 1400); } });
          ctx.toast(wrong ? wrong + (wrong === 1 ? ' fout gevonden' : ' fouten gevonden') : 'Nog geen fouten');
        }, '', 'check')));
      render();
    },
  });
})();
