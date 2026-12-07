(function () {
  const css = `
  .lo { --lo-sh: var(--ill-shadow); --lo-screw: radial-gradient(circle, color-mix(in srgb, var(--p-cream) 60%, var(--p-navy)) 0 3px, var(--ill-ink) 3px 4.5px, transparent 5px);
    display: grid; gap: clamp(7px, 2.2vw, 11px); width: min(100%, 420px); aspect-ratio: 1; padding: clamp(16px, 5vw, 24px); box-sizing: border-box; border: 2px solid var(--ill-ink); border-radius: 16px;
    background: var(--lo-screw) 0 0 / 22px 22px no-repeat, var(--lo-screw) 100% 0 / 22px 22px no-repeat, var(--lo-screw) 0 100% / 22px 22px no-repeat, var(--lo-screw) 100% 100% / 22px 22px no-repeat, var(--p-navy);
    background-origin: padding-box; box-shadow: inset 0 -5px 0 rgba(0, 0, 0, .3), 0 4px 0 var(--lo-sh); }
  [data-theme="dark"] .lo { --lo-sh: rgba(0, 0, 0, .55); }
  .lo button { position: relative; display: grid; place-items: center; padding: 0; border: 2px solid var(--ill-ink); border-radius: 12px; cursor: pointer;
    background: color-mix(in srgb, var(--p-cream) 14%, var(--p-navy)); box-shadow: 0 4px 0 var(--ill-ink); transition: transform .08s, box-shadow .08s, background .2s; }
  .lo button::before { content: ""; width: 58%; aspect-ratio: 1; border-radius: 50%; border: 2px solid var(--ill-ink); box-sizing: border-box;
    background: color-mix(in srgb, var(--p-yellow) 22%, var(--p-navy)); box-shadow: inset 0 3px 0 rgba(0, 0, 0, .35); transition: background .18s, box-shadow .25s; }
  .lo button::after { content: ""; position: absolute; left: 32%; top: 27%; width: 14%; height: 9%; border-radius: 50%; background: rgba(255, 255, 255, .18); transform: rotate(-30deg); transition: background .18s; }
  .lo button:active { transform: translateY(3px); box-shadow: 0 1px 0 var(--ill-ink); }
  .lo button.on { background: color-mix(in srgb, var(--p-yellow) 22%, var(--p-navy)); }
  .lo button.on::before { background: var(--p-yellow); box-shadow: inset 0 -4px 0 var(--p-orange), 0 0 0 4px color-mix(in srgb, var(--p-yellow) 30%, transparent), 0 0 22px 6px color-mix(in srgb, var(--p-yellow) 55%, transparent); animation: lo-on .22s var(--ease); }
  .lo button.on::after { background: rgba(255, 255, 255, .85); }
  @keyframes lo-on { 0% { transform: scale(.85); filter: brightness(1.4); } 100% { transform: none; filter: none; } }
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
      const board = h('div', { class: 'lo board', style: { gridTemplateColumns: `repeat(${n}, 1fr)`, gridTemplateRows: `repeat(${n}, 1fr)` } });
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
