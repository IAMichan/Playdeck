(function () {
  const css = `
  .sf { --g: clamp(5px, 1.6vw, 8px); position: relative; width: min(100%, 440px); aspect-ratio: 1; padding: var(--g); border-radius: var(--r); background: var(--surface-2); border: 1px solid var(--line); touch-action: none; container-type: inline-size; }
  .sf-in { position: absolute; inset: var(--g); }
  .sf-t { all: unset; box-sizing: border-box; position: absolute; left: 0; top: 0; width: calc((100% - (var(--n) - 1) * var(--g)) / var(--n)); height: calc((100% - (var(--n) - 1) * var(--g)) / var(--n));
    transform: translate(calc(var(--x) * (100% + var(--g))), calc(var(--y) * (100% + var(--g)))); transition: transform .14s var(--ease); cursor: pointer;
    display: grid; place-items: center; border-radius: var(--r-sm); background: var(--surface); border: 1px solid var(--line); box-shadow: var(--shadow-sm);
    font-weight: 660; letter-spacing: -.02em; font-variant-numeric: tabular-nums; color: var(--ink); font-size: calc(36cqw / var(--n)); }
  [data-theme="dark"] .sf-t { background: var(--surface-3); border-color: var(--line-2); }
  .sf-t.ok { color: var(--accent); }
  .sf-t.ok::after { content: ""; position: absolute; bottom: 12%; width: 14%; height: 3px; border-radius: 2px; background: currentColor; opacity: .55; }
  .sf-t:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .sf.done .sf-t { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); transition: transform .14s var(--ease), background .3s, color .3s; }
  .sf.done .sf-t::after { display: none; }
  .sf-hint { font-size: 12.5px; color: var(--muted); text-align: center; }
  `;

  App.register({
    id: 'schuif', name: 'Schuifpuzzel', cat: 'Puzzel',
    desc: 'Schuif de tegels terug op volgorde.',
    tags: 'vijftien 15 puzzle schuiven',
    daily: true,
    score: { unit: 'moves', better: 'min' },
    icon: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M3.5 12h17M12 3.5V12"/><path d="M14.5 16.2h3M16 14.7l1.5 1.5-1.5 1.5"/>',
    bestLabel: (rec) => { const v = rec.get('rec:size=4', null) ?? rec.get('rec:size=3', null); return v != null ? v + ' zetten' : null; },
    help: `<p>Zet de tegels op volgorde van 1 linksboven tot het hoogste getal, met het lege vak rechtsonder.</p>
      <h3>Bediening</h3><ul><li>Tik op een tegel in dezelfde rij of kolom als het lege vak: alle tegels ertussen schuiven mee.</li>
      <li>Pijltjestoetsen schuiven een tegel in die richting het lege vak in.</li>
      <li>Een tegel op zijn juiste plek kleurt blauw. Elke verschoven tegel telt als één zet.</li></ul>`,
    css,
    mount(root, ctx) {
      const { h } = ctx;
      let n = +ctx.option('size', 4);
      if (![3, 4, 5].includes(n)) n = 4;
      const total = n * n;
      // pos[tile] = cel; tegel 0 = het gat
      let grid = ctx.range(total).map((i) => (i + 1) % total); // cel → tegel
      const solved = () => grid.every((t, i) => t === (i + 1) % total);

      // schudden met willekeurige legale zetten vanuit opgelost
      let gap = total - 1, prev = -1;
      const neighbours = (c) => { const r = (c / n) | 0, k = c % n, o = []; if (r > 0) o.push(c - n); if (r < n - 1) o.push(c + n); if (k > 0) o.push(c - 1); if (k < n - 1) o.push(c + 1); return o; };
      const steps = { 3: 120, 4: 400, 5: 800 }[n];
      for (let s = 0; s < steps || solved(); s++) {
        const opts = neighbours(gap).filter((c) => c !== prev);
        const c = ctx.pick(opts);
        grid[gap] = grid[c]; grid[c] = 0; prev = gap; gap = c;
      }

      let moves = 0, done = false;
      const bar = ctx.bar([{ key: 'm', label: 'Zetten', value: 0, hl: true }, { key: 't', label: 'Tijd', value: '0:00' }, { key: 'ok', label: 'Op zijn plek', value: '' }]);
      const timer = ctx.timer((s) => bar.set('t', ctx.fmtTime(s)));
      const seg = ctx.optionSeg('size', [[3, '3×3'], [4, '4×4'], [5, '5×5']], 4);
      const inner = h('div', { class: 'sf-in' });
      const board = h('div', { class: 'sf board', style: { '--n': n } }, inner);
      const tiles = [];
      for (let t = 1; t < total; t++) {
        const el = h('button', { class: 'sf-t', 'aria-label': 'Tegel ' + t, onpointerdown: (e) => { e.preventDefault(); tap(t); }, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(t); } } }, String(t));
        tiles[t] = el; inner.appendChild(el);
      }

      function render() {
        let ok = 0;
        grid.forEach((t, c) => {
          if (!t) return;
          const el = tiles[t];
          el.style.setProperty('--x', c % n); el.style.setProperty('--y', (c / n) | 0);
          const good = t === c + 1; if (good) ok++;
          el.classList.toggle('ok', good);
        });
        bar.set('m', moves); bar.set('ok', ok + '/' + (total - 1));
      }

      function slideFrom(c) {
        // schuift de groep tussen cel c en het gat richting het gat
        if (done || c === gap) return false;
        const gr = (gap / n) | 0, gc = gap % n, r = (c / n) | 0, k = c % n;
        if (r !== gr && k !== gc) return false;
        const step = r === gr ? (k < gc ? -1 : 1) : (r < gr ? -n : n);
        let cnt = 0;
        while (gap !== c) { const nx = gap + step; grid[gap] = grid[nx]; grid[nx] = 0; gap = nx; cnt++; }
        moves += cnt;
        timer.start();
        ctx.tone(440 + Math.min(cnt, 4) * 40, 0.04, 'sine', 0.03);
        render();
        if (solved()) win();
        return true;
      }
      function tap(t) {
        if (done) return;
        const c = grid.indexOf(t);
        if (!slideFrom(c)) { const el = tiles[t]; el.animate([{ translate: '0 0' }, { translate: '3px 0' }, { translate: '-3px 0' }, { translate: '0 0' }], { duration: 180 }); }
      }
      function win() {
        done = true; timer.stop();
        board.classList.add('done');
        const t = timer.get();
        ctx.timeout(() => ctx.finish({ win: true, score: moves, title: 'Op volgorde', text: 'Puzzel van ' + n + '×' + n + ' opgelost.', stats: [['Zetten', moves], ['Tijd', ctx.fmtTime(t)]] }), 500);
      }

      ctx.keys((e) => {
        const gr = (gap / n) | 0, gc = gap % n;
        // pijl = richting waarin de tegel beweegt; de tegel staat dus aan de andere kant van het gat
        const map = { ArrowLeft: gc < n - 1 ? gap + 1 : -1, ArrowRight: gc > 0 ? gap - 1 : -1, ArrowUp: gr < n - 1 ? gap + n : -1, ArrowDown: gr > 0 ? gap - n : -1 };
        if (e.key in map) { e.preventDefault(); if (map[e.key] >= 0) slideFrom(map[e.key]); }
      });

      root.append(bar, h('div', { class: 'g-row' }, seg), board, h('div', { class: 'g-row' }, ctx.btn('Opnieuw schudden', () => ctx.restart(), 'ghost', 'restart')), h('div', { class: 'sf-hint' }, 'Tik op een tegel of gebruik de pijltjestoetsen'));
      render();
    },
  });
})();
