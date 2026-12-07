(function () {
  const T = App.T;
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
  .lo button.s2 { background: color-mix(in srgb, var(--p-red) 22%, var(--p-navy)); }
  .lo button.s2::before { background: var(--p-red); box-shadow: inset 0 -4px 0 color-mix(in srgb, var(--ill-ink) 35%, var(--p-red)), 0 0 0 4px color-mix(in srgb, var(--p-red) 30%, transparent), 0 0 22px 6px color-mix(in srgb, var(--p-red) 50%, transparent); animation: lo-on .22s var(--ease); }
  .lo button.s2::after { background: rgba(255, 255, 255, .8); }
  .lo.diag button::before { border-radius: 30%; transform: rotate(45deg); }
  .lo-legend { font-size: 12.5px; color: var(--muted); text-align: center; max-width: 420px; }
  `;
  /* Variants: classic (plus), diagonal, three states (off → yellow → red → off) and large (7×7). */
  const VARS = [['std', T('Classic', 'Klassiek')], ['diag', T('Diagonal', 'Schuin')], ['tri', T('Three states', 'Drie standen')], ['big', '7×7']];
  const vOpt = (ctx, k, d) => { const v = ctx.locked ? ((ctx.session.options || {})[k] ?? d) : ctx.setting(k, d); if (v !== d) ctx.option(k, v); return v; };
  const lvOpt = (ctx, k, d) => (ctx.locked && k in (ctx.session.options || {}) ? ctx.option(k, d) : d);

  /* Levels: fixed puzzles per level (same seed = same board), ever larger and with more moves. */
  const LEVELS = (() => {
    const out = [];
    const add = (n, presses, v, extra) => out.push(Object.assign({ n, presses, var: v }, extra || {}));
    [[3, 1], [3, 2], [3, 2], [3, 3], [4, 2], [4, 3], [4, 3], [4, 4], [4, 4], [4, 5]].forEach(([n, p]) => add(n, p, 'std'));
    [4, 5, 5, 6, 6, 7, 7, 8, 9, 10].forEach((p) => add(5, p, 'std'));
    [[4, 2], [4, 3], [5, 3], [5, 4], [5, 4], [5, 5], [5, 6], [5, 6], [5, 7], [5, 8]].forEach(([n, p]) => add(n, p, 'diag'));
    [[3, 2], [3, 3], [4, 3], [4, 4], [4, 5], [5, 4], [5, 5], [5, 6], [5, 7], [5, 8]].forEach(([n, p]) => add(n, p, 'tri'));
    [[6, 6], [6, 7], [6, 8], [6, 9], [6, 10], [7, 8], [7, 9], [7, 10], [7, 12], [7, 14]].forEach(([n, p]) => add(n, p, 'std'));
    [[5, 8, 'std'], [6, 8, 'diag'], [6, 6, 'tri'], [6, 11, 'std'], [7, 10, 'diag'], [6, 8, 'tri'], [7, 14, 'std'], [7, 12, 'diag'], [7, 9, 'tri'], [7, 16, 'std']].forEach(([n, p, v]) => add(n, p, v, { limit: Math.round(p * 1.5) + 2 }));
    return out;
  })();
  const VNAME = { std: '', diag: T(' diagonal', ' schuin'), tri: T(' with three states', ' met drie standen') };

  App.register({
    id: 'lights-out', name: T('Lights Out', 'Lichtjes uit'), cat: 'logic',
    by: 'IAMichan', added: '2026-12-07',
    desc: T('Each tap toggles a light and its neighbours. Turn them all off.', 'Elke tik schakelt een lamp en zijn buren. Doe ze allemaal uit.'),
    tags: 'lights out',
    daily: true,
    score: { unit: 'moves', better: 'min' },
    icon: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    bestLabel: (s) => { const v = s.get('stat:wins', 0); return v ? T(v + ' solved', v + ' opgelost') : null; },
    help: T(`<p>Tap a light to toggle it and the lights above, below, left and right of it. Turn all the lights off in as few moves as possible.</p>
      <h3>Variants</h3><ul>
      <li><b>Classic</b>: a tap toggles the light and its four neighbours (above, below, left, right).</li>
      <li><b>Diagonal</b>: a tap toggles the light and its four diagonal neighbours.</li>
      <li><b>Three states</b>: each light goes from off to yellow to red and back to off. Everything must be off.</li>
      <li><b>7×7</b>: the classic game on a big board.</li></ul>
      <p>In the <b>levels</b> you solve fixed puzzles. Stay within the target to earn stars; some levels have a maximum number of moves.</p>`, `<p>Tik op een lamp om die lamp en de lampen erboven, eronder, links en rechts om te schakelen. Doe alle lampen uit in zo weinig mogelijk zetten.</p>
      <h3>Varianten</h3><ul>
      <li><b>Klassiek</b>: een tik schakelt de lamp en zijn vier buren (boven, onder, links, rechts).</li>
      <li><b>Schuin</b>: een tik schakelt de lamp en zijn vier schuine buren.</li>
      <li><b>Drie standen</b>: elke lamp gaat van uit naar geel naar rood en weer uit. Alles moet uit.</li>
      <li><b>7×7</b>: het klassieke spel op een groot bord.</li></ul>
      <p>In de <b>levels</b> los je vaste puzzels op. Sterren krijg je door binnen het doel te blijven; sommige levels hebben een maximum aantal zetten.</p>`),
    css,
    levels: {
      count: LEVELS.length,
      get(k) {
        const L = LEVELS[k - 1];
        const options = { n: L.n, presses: L.presses, var: L.var };
        if (L.limit) options.limit = L.limit;
        const par = L.presses;
        return {
          options,
          goal: L.limit ? T('All off in at most ' + L.limit + ' moves', 'Alles uit in hoogstens ' + L.limit + ' zetten') : T('All off' + VNAME[L.var] + ', target ' + par + (par === 1 ? ' move' : ' moves'), 'Alles uit' + VNAME[L.var] + ', doel ' + par + ' zetten'),
          pass: (r) => r.win && (!L.limit || r.score <= L.limit),
          stars: [L.limit || par * 3, Math.round(par * 1.5), par],
        };
      },
      worlds: [[T('Pilot light', 'Waakvlam'), 1], [T('Candlelight', 'Kaarslicht'), 11], [T('Slanted shadow', 'Schuine schaduw'), 21], [T('Three states', 'Drie standen'), 31], [T('Great hall', 'Grote zaal'), 41], [T('Fireworks', 'Vuurwerk'), 51]],
    },
    achievements: [
      { id: 'thrifty', name: T('Thrifty', 'Zuinig'), desc: T('Solve Hard in fewer moves than the target.', 'Los Moeilijk op in minder zetten dan het doel.'), icon: 'bulb', test: (e) => e.win && e.mode !== 'level' && e.data && e.data.lvl === 2 && e.data.var === 'std' && e.score < e.data.par },
      { id: 'diag', name: T('Thinking sideways', 'Schuin denken'), desc: T('Solve the Diagonal variant.', 'Los de variant Schuin op.'), icon: 'star', test: (e) => e.win && e.data && e.data.var === 'diag' },
      { id: 'tri', name: T('Traffic light', 'Stoplicht'), desc: T('Solve a three-state puzzle.', 'Los een puzzel met drie standen op.'), icon: 'flame', test: (e) => e.win && e.data && e.data.var === 'tri' },
      { id: 'big', name: T('Spring clean', 'Grote schoonmaak'), desc: T('Solve a 7×7 board.', 'Los een bord van 7×7 op.'), icon: 'trophy', test: (e) => e.win && e.data && e.data.n >= 7 },
      { id: 'fast', name: T('Flash', 'Lichtflits'), desc: T('Turn all the lights off within 10 seconds.', 'Doe alle lampen uit binnen 10 seconden.'), icon: 'bolt', test: (e) => e.win && e.data && e.data.time < 10 && e.data.n >= 5 },
      { id: 'precise', name: T('Precision work', 'Precisiewerk'), desc: T('Solve a level with a move limit with three stars.', 'Los een level met zettenlimiet op met drie sterren.'), icon: 'starFill', test: (e) => e.mode === 'level' && e.levelStars === 3 && e.data && e.data.limit > 0 },
      { id: 'w100', name: T('Grid operator', 'Netbeheerder'), desc: T('Solve 100 puzzles.', 'Los 100 puzzels op.'), icon: 'crown', test: () => App.records('lights-out').get('stat:wins', 0) >= 100 },
    ],
    mount(root, ctx) {
      const { h } = ctx;
      const isLevel = ctx.mode === 'level';
      const lvl = isLevel ? 1 : ctx.option('lvl', 1);
      const v = isLevel ? lvOpt(ctx, 'var', 'std') : vOpt(ctx, 'var', 'std');
      const kind = v === 'big' ? 'std' : v;
      const n = isLevel ? lvOpt(ctx, 'n', 5) : v === 'big' ? 7 : 5;
      const presses = isLevel ? lvOpt(ctx, 'presses', 5) : v === 'big' ? [10, 16, 24][lvl] : [5, 9, 14][lvl];
      const limit = isLevel ? lvOpt(ctx, 'limit', 0) : 0;
      const mod = kind === 'tri' ? 3 : 2;
      const dirs = kind === 'diag' ? [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]] : [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
      const g = Array(n * n).fill(0);
      const flip = (i, d) => { const r = (i / n) | 0, c = i % n; dirs.forEach(([dr, dc]) => { const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < n && cc >= 0 && cc < n) g[rr * n + cc] = (g[rr * n + cc] + (d || 1)) % mod; }); };
      // scramble: tap 'in reverse', so exactly the same taps turn the board off again
      ctx.shuffle(ctx.range(n * n)).slice(0, presses).forEach((i) => flip(i, mod - 1));
      if (!g.some(Boolean)) flip((n * n) >> 1, mod - 1);
      let moves = 0, done = false, t0 = 0;
      const bar = ctx.bar([{ key: 'm', label: T('Moves', 'Zetten'), value: 0 }, { key: 'par', label: limit ? T('Max', 'Maximaal') : T('Target', 'Doel'), value: limit ? limit : '≤ ' + presses }, { key: 'on', label: T('On', 'Aan'), value: '' }]);
      const seg = isLevel ? null : ctx.optionSeg('lvl', [[0, T('Easy', 'Makkelijk')], [1, T('Normal', 'Normaal')], [2, T('Hard', 'Moeilijk')]], 1);
      const vseg = isLevel ? null : ctx.locked ? null : ctx.choice(VARS, v, (nv) => { ctx.setSetting('var', nv); ctx.restart(); }, 'var');
      const board = h('div', { class: 'lo board' + (kind === 'diag' ? ' diag' : ''), style: { gridTemplateColumns: `repeat(${n}, 1fr)`, gridTemplateRows: `repeat(${n}, 1fr)`, gap: n >= 7 ? 'clamp(4px, 1.4vw, 7px)' : null } });
      const cells = g.map((_, i) => { const b = h('button', { 'aria-label': T('light', 'lamp'), onclick: () => tap(i) }); board.appendChild(b); return b; });
      function render() { cells.forEach((b, i) => { b.classList.toggle('on', g[i] === 1); b.classList.toggle('s2', g[i] === 2); }); bar.set('m', moves); bar.set('on', g.filter(Boolean).length); }
      function tap(i) {
        if (done) return;
        if (!t0) t0 = performance.now();
        flip(i); moves++; ctx.tone(g[i] ? 880 : 520, 0.06, 'sine', 0.04); render();
        const data = { var: kind, n, par: presses, lvl, limit, time: (performance.now() - t0) / 1000 };
        if (!g.some(Boolean)) {
          done = true; ctx.setStat('wins', ctx.stat('wins', 0) + 1);
          ctx.finish({ win: true, score: moves, data, title: T('All dark', 'Alles donker'), text: moves <= presses ? T('Within the target, nice.', 'Binnen het doel, knap.') : T('Solved! Can you do it in ' + presses + (presses === 1 ? ' move?' : ' moves?'), 'Opgelost! Lukt het ook binnen ' + presses + ' zetten?'), stats: [[T('Moves', 'Zetten'), moves], [T('Target', 'Doel'), presses]] });
        } else if (limit && moves >= limit) {
          done = true;
          ctx.finish({ win: false, score: moves, data, title: T('Out of moves', 'Zetten op'), text: T('You had at most ' + limit + ' moves. Try again.', 'Je had maximaal ' + limit + ' zetten. Probeer het nog eens.'), stats: [[T('Moves', 'Zetten'), moves], [T('Still on', 'Nog aan'), g.filter(Boolean).length]] });
        }
      }
      const legend = kind === 'tri' ? T('Off, yellow, red and off again: each tap moves the lights one step on.', 'Uit, geel, rood en weer uit: elke tik zet de lampen één stand verder.') : kind === 'diag' ? T('A tap toggles the light and its diagonal neighbours.', 'Een tik schakelt de lamp en zijn schuine buren.') : null;
      root.append(bar, seg || vseg ? h('div', { class: 'g-row' }, seg, vseg) : '', board, legend ? h('div', { class: 'lo-legend' }, legend) : '');
      render();
    },
  });
})();
