(function () {
  const css = `
  .lo { display: grid; gap: 8px; width: min(100%, 420px); aspect-ratio: 1; }
  .lo button { border: 1px solid var(--line); border-radius: 14px; background: var(--surface); cursor: pointer; transition: background .2s, box-shadow .2s, transform .1s; }
  .lo button:active { transform: scale(.94); }
  .lo button.on { background: #F5B70A; border-color: #F5B70A; box-shadow: 0 0 22px rgba(245, 183, 10, .45), inset 0 -3px 0 rgba(0,0,0,.08); }
  [data-theme="dark"] .lo button.on { box-shadow: 0 0 28px rgba(245, 183, 10, .35); }
  `;
  App.register({
    id: 'lichtjes', name: 'Lichtjes uit', cat: 'Logica',
    desc: 'Elke tik schakelt een lamp en zijn buren. Doe ze allemaal uit.',
    tags: 'lights out',
    daily: true,
    score: { unit: 'moves', better: 'min' },
    icon: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    bestLabel: (s) => { const v = s.get('stat:wins', 0); return v ? v + ' opgelost' : null; },
    help: '<p>Tik op een lamp om die lamp en de lampen erboven, eronder, links en rechts om te schakelen. Doe alle lampen uit in zo weinig mogelijk zetten.</p>',
    css,
    mount(root, ctx) {
      const { h } = ctx;
      const lvl = ctx.option('lvl', 1), n = 5, presses = [5, 9, 14][lvl];
      const g = Array(n * n).fill(0);
      const flip = (i) => { const r = (i / n) | 0, c = i % n; [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dr, dc]) => { const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < n && cc >= 0 && cc < n) g[rr * n + cc] ^= 1; }); };
      ctx.shuffle(ctx.range(n * n)).slice(0, presses).forEach(flip);
      if (!g.includes(1)) flip(12);
      let moves = 0, done = false;
      const bar = ctx.bar([{ key: 'm', label: 'Zetten', value: 0 }, { key: 'par', label: 'Doel', value: '≤ ' + presses }, { key: 'on', label: 'Aan', value: '' }]);
      const seg = ctx.optionSeg('lvl', [[0, 'Makkelijk'], [1, 'Normaal'], [2, 'Moeilijk']], 1);
      const board = h('div', { class: 'lo board', style: { gridTemplateColumns: `repeat(${n}, 1fr)` } });
      const cells = g.map((_, i) => { const b = h('button', { 'aria-label': 'lamp', onclick: () => tap(i) }); board.appendChild(b); return b; });
      function render() { cells.forEach((b, i) => b.classList.toggle('on', !!g[i])); bar.set('m', moves); bar.set('on', g.filter(Boolean).length); }
      function tap(i) {
        if (done) return;
        flip(i); moves++; ctx.tone(g[i] ? 880 : 520, 0.06, 'sine', 0.04); render();
        if (!g.includes(1)) { done = true; ctx.setStat('wins', ctx.stat('wins', 0) + 1); ctx.finish({ win: true, score: moves, title: 'Alles donker', text: moves <= presses ? 'Binnen het doel, knap.' : 'Opgelost! Lukt het ook binnen ' + presses + ' zetten?', stats: [['Zetten', moves], ['Doel', presses]] }); }
      }
      root.append(bar, h('div', { class: 'g-row' }, seg), board);
      render();
    },
  });
})();
