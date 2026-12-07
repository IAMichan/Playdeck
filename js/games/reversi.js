/* Reversi (Othello): 8×8, sluit schijven in om ze om te draaien. Eigen AI met iteratieve verdieping. */
(function () {
  const S = 8, N = 64;
  const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const WEIGHTS = [
    120, -20, 20, 5, 5, 20, -20, 120,
    -20, -40, -5, -5, -5, -5, -40, -20,
    20, -5, 15, 3, 3, 15, -5, 20,
    5, -5, 3, 3, 3, 3, -5, 5,
    5, -5, 3, 3, 3, 3, -5, 5,
    20, -5, 15, 3, 3, 15, -5, 20,
    -20, -40, -5, -5, -5, -5, -40, -20,
    120, -20, 20, 5, 5, 20, -20, 120,
  ];
  const CORNERS = [0, 7, 56, 63];
  // X- en C-velden horen bij een hoek; zodra de hoek bezet is, zijn ze niet meer slecht
  const NEAR = { 1: 0, 8: 0, 9: 0, 6: 7, 15: 7, 14: 7, 48: 56, 57: 56, 49: 56, 55: 63, 62: 63, 54: 63 };

  function flips(b, i, p) {
    if (b[i] != null) return null;
    const r0 = i >> 3, c0 = i & 7, out = [];
    for (const [dr, dc] of DIRS) {
      let r = r0 + dr, c = c0 + dc;
      const run = [];
      while (r >= 0 && r < S && c >= 0 && c < S && b[r * S + c] === 1 - p) { run.push(r * S + c); r += dr; c += dc; }
      if (run.length && r >= 0 && r < S && c >= 0 && c < S && b[r * S + c] === p) out.push(...run);
    }
    return out.length ? out : null;
  }
  const canMove = (b, i, p) => {
    if (b[i] != null) return false;
    const r0 = i >> 3, c0 = i & 7;
    for (const [dr, dc] of DIRS) {
      let r = r0 + dr, c = c0 + dc, n = 0;
      while (r >= 0 && r < S && c >= 0 && c < S && b[r * S + c] === 1 - p) { n++; r += dr; c += dc; }
      if (n && r >= 0 && r < S && c >= 0 && c < S && b[r * S + c] === p) return true;
    }
    return false;
  };
  const legal = (b, p) => { const out = []; for (let i = 0; i < N; i++) if (canMove(b, i, p)) out.push(i); return out; };
  const count = (b, p) => { let n = 0; for (let i = 0; i < N; i++) if (b[i] === p) n++; return n; };

  function evaluate(b, p) {
    let pos = 0, empty = 0;
    for (let i = 0; i < N; i++) {
      const v = b[i];
      if (v == null) { empty++; continue; }
      let w = WEIGHTS[i];
      if (i in NEAR && b[NEAR[i]] != null) w = 4;
      pos += v === p ? w : -w;
    }
    if (empty === 0) { const d = count(b, p) - count(b, 1 - p); return d * 1000; }
    const mm = legal(b, p).length, tm = legal(b, 1 - p).length;
    const mob = mm + tm ? (100 * (mm - tm)) / (mm + tm + 2) : 0;
    let corner = 0;
    for (const c of CORNERS) if (b[c] === p) corner += 25; else if (b[c] === 1 - p) corner -= 25;
    const disc = empty < 12 ? (count(b, p) - count(b, 1 - p)) * (12 - empty) : 0;
    return pos + mob * 0.8 + corner + disc;
  }

  function search(state, maxDepth, budget) {
    const t0 = performance.now(), me = state.turn;
    let nodes = 0, aborted = false;
    function order(b, p, ms) { return ms.map((i) => [i, WEIGHTS[i]]).sort((a, c) => c[1] - a[1]).map((x) => x[0]); }
    function negamax(b, p, depth, alpha, beta, passed) {
      if ((++nodes & 255) === 0 && performance.now() - t0 > budget) { aborted = true; return 0; }
      if (depth === 0) return evaluate(b, p);
      const ms = legal(b, p);
      if (!ms.length) {
        if (passed) { const d = count(b, p) - count(b, 1 - p); return d > 0 ? 100000 + d : d < 0 ? -100000 + d : 0; }
        return -negamax(b, 1 - p, depth, -beta, -alpha, true);
      }
      let best = -Infinity;
      for (const i of order(b, p, ms)) {
        const nb = b.slice(); nb[i] = p; for (const f of flips(b, i, p)) nb[f] = p;
        const v = -negamax(nb, 1 - p, depth - 1, -beta, -alpha, false);
        if (aborted) return 0;
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      return best;
    }
    let root = order(state.b, me, legal(state.b, me));
    let bestMove = root[0];
    for (let d = 1; d <= maxDepth; d++) {
      let alpha = -Infinity, bm = null; const sc = {};
      for (const i of root) {
        const nb = state.b.slice(); nb[i] = me; for (const f of flips(state.b, i, me)) nb[f] = me;
        const v = -negamax(nb, 1 - me, d - 1, -Infinity, -alpha, false);
        if (aborted) break;
        sc[i] = v;
        if (v > alpha) { alpha = v; bm = i; }
      }
      if (aborted) break;
      bestMove = bm;
      root = root.slice().sort((x, y) => sc[y] - sc[x]);
      if (Math.abs(alpha) >= 100000) break;
    }
    return bestMove;
  }

  const rules = {
    setup: () => { const b = Array(N).fill(null); b[27] = 1; b[36] = 1; b[28] = 0; b[35] = 0; return { b, turn: 0 }; },
    moves: (s) => legal(s.b, s.turn),
    apply: (s, i) => { const b = s.b.slice(); b[i] = s.turn; for (const f of flips(s.b, i, s.turn)) b[f] = s.turn; return { b, turn: 1 - s.turn }; },
    pass: (s) => ({ b: s.b, turn: 1 - s.turn }),
    autoPass: true,
    result(s) {
      const full = s.b.every((v) => v != null);
      if (!full && (legal(s.b, 0).length || legal(s.b, 1).length)) return null;
      const a = count(s.b, 0), c = count(s.b, 1);
      return { winner: a > c ? 0 : c > a ? 1 : -1 };
    },
    score: (s, i) => count(s.b, i),
    evaluate: (s, p) => evaluate(s.b, p),
    ai(s, level, rng) {
      const ms = legal(s.b, s.turn);
      if (!ms.length) return null;
      if (level === 0) {
        if (rng.chance(0.5)) return rng.pick(ms);
        // gulzig: zoveel mogelijk schijven
        let best = ms[0], bn = -1;
        for (const i of rng.shuffle(ms.slice())) { const n = flips(s.b, i, s.turn).length; if (n > bn) { bn = n; best = i; } }
        return best;
      }
      if (level === 1) return rng.chance(0.15) ? rng.pick(ms) : search(s, 2, 250);
      return search(s, 20, 520);
    },
  };

  App.registerBoardGame({
    id: 'reversi', name: 'Reversi', cat: 'Bord',
    desc: 'Sluit schijven in en draai ze om naar jouw kleur.',
    tags: 'othello',
    icon: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><circle cx="9" cy="9" r="2.3"/><circle cx="15" cy="9" r="2.3" fill="currentColor"/><circle cx="9" cy="15" r="2.3" fill="currentColor"/><circle cx="15" cy="15" r="2.3"/>',
    help: '<p>Leg een schijf zo dat je een of meer schijven van de ander insluit tussen jouw nieuwe schijf en een andere schijf van jou, recht of schuin. Die ingesloten schijven worden van jou.</p><p>De stipjes tonen waar je mag zetten. Kun je niet, dan ben je de beurt kwijt. Als niemand meer kan, wint wie de meeste schijven heeft.</p>',
    players: { min: 2, max: 2 },
    rules,
    css: `
    .rv { width: min(100%, 460px); padding-bottom: 8px; }
    .rv-grid { position: relative; display: grid; grid-template-columns: repeat(8, 1fr); grid-template-rows: repeat(8, 1fr); gap: 2px; padding: 12px; border-radius: 16px; aspect-ratio: 1;
      background: linear-gradient(var(--p-felt-d), var(--p-felt-d)) content-box,
        repeating-linear-gradient(94deg, transparent 0 10px, rgba(60, 30, 5, .13) 10px 12px, transparent 12px 21px, rgba(255, 230, 190, .1) 21px 23px), var(--p-wood-d);
      border: 2px solid var(--ill-ink); box-shadow: inset 0 0 0 10px transparent, 0 5px 0 #7E5530, 0 5px 0 2px var(--ill-ink), 0 12px 0 2px var(--ill-shadow); }
    .rv-grid::after { content: ""; position: absolute; inset: 10px; border: 2px solid var(--ill-ink); border-radius: 5px; pointer-events: none; }
    .rv-cell { position: relative; border: 0; padding: 0; border-radius: 2px; min-height: 0; background: var(--p-felt); display: grid; place-items: center; cursor: default; perspective: 300px; transition: background .15s; min-width: 0;
      background-image: radial-gradient(rgba(255,255,255,.05) 1px, transparent 1.4px); background-size: 5px 5px; }
    .rv-cell.ok { cursor: pointer; }
    .rv-cell.ok::after { content: ""; width: 26%; aspect-ratio: 1; border-radius: 50%; background: var(--c); box-shadow: 0 0 0 1.5px var(--ill-ink); opacity: .55; transition: transform .15s, opacity .15s; }
    .rv-cell.ok:hover { background-color: #3A7C5D; }
    .rv-cell.ok:hover::after { transform: scale(1.6); opacity: .85; }
    .rv-cell.last::before { content: ""; position: absolute; right: 9%; top: 9%; width: 16%; aspect-ratio: 1; border-radius: 50%; background: var(--p-yellow); box-shadow: 0 0 0 1.5px var(--ill-ink); z-index: 2; }
    .rv-disc { position: relative; width: 80%; aspect-ratio: 1; border-radius: 50%; background: var(--to); margin-top: -6%;
      box-shadow: inset 0 0 0 2px var(--ill-ink), inset 0 0 0 5px rgba(255,255,255,.16), 0 3.5px 0 -1.5px color-mix(in srgb, var(--to) 55%, #000), 0 3.5px 0 .5px var(--ill-ink); }
    .rv-disc::after { content: ""; position: absolute; left: 22%; top: 18%; width: 24%; height: 14%; border-radius: 50%; background: rgba(255,255,255,.5); transform: rotate(-35deg); }
    .rv-disc.new { animation: rv-drop .3s var(--ease); }
    .rv-disc.flip { animation: rv-flip .5s var(--d, 0s) var(--ease) both; }
    @keyframes rv-drop { 0% { transform: translateY(-30%) scale(1.2); opacity: 0; } 60% { transform: translateY(3%) scale(.95); opacity: 1; } 100% { transform: none; } }
    @keyframes rv-flip {
      0% { transform: translateY(0) rotateY(0); background: var(--from); }
      49.9% { background: var(--from); }
      50% { transform: translateY(-18%) rotateY(90deg); background: var(--to); }
      100% { transform: translateY(0) rotateY(0); background: var(--to); }
    }
    `,
    view: {
      mount(el, api) {
        const { h } = api.ctx;
        const grid = h('div', { class: 'rv-grid board', role: 'grid', 'aria-label': 'Speelbord' });
        const cells = api.ctx.range(N).map((i) => grid.appendChild(h('button', { class: 'rv-cell', 'aria-label': 'Vak ' + 'ABCDEFGH'[i & 7] + ((i >> 3) + 1), onclick: () => api.move(i) })));
        el.appendChild(h('div', { class: 'rv' }, grid));
        let prev = null;
        return {
          render(s, info) {
            const ms = info.myTurn ? new Set(legal(s.b, s.turn)) : new Set();
            const placed = typeof info.last === 'number' && prev && prev[info.last] == null ? info.last : -1;
            grid.style.setProperty('--c', info.players[s.turn].color);
            cells.forEach((c, i) => {
              const v = s.b[i];
              c.classList.toggle('ok', ms.has(i));
              c.disabled = !ms.has(i);
              c.classList.toggle('last', i === info.last && v != null);
              let d = c.firstChild;
              if (v == null) { if (d) d.remove(); c._v = null; return; }
              if (!d) { d = c.appendChild(h('div', { class: 'rv-disc' + (prev && prev[i] == null ? ' new' : '') })); }
              const col = info.players[v].color;
              if (c._v != null && c._v !== v) {
                d.style.setProperty('--from', info.players[c._v].color);
                const dist = placed >= 0 ? Math.max(Math.abs((placed >> 3) - (i >> 3)), Math.abs((placed & 7) - (i & 7))) : 1;
                d.style.setProperty('--d', (dist - 1) * 0.06 + 's');
                d.classList.remove('flip'); void d.offsetWidth; d.classList.add('flip');
              }
              d.style.setProperty('--to', col);
              c._v = v;
            });
            prev = s.b.slice();
          },
        };
      },
    },
  });
})();
