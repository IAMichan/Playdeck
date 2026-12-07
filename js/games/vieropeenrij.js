/* Vier op een rij: 7 kolommen, 6 rijen. Eigen AI met iteratieve verdieping (negamax + alpha-beta). */
(function () {
  const W = 7, H = 6, N = W * H;
  const ORDER = [3, 2, 4, 1, 5, 0, 6];
  // alle vensters van vier vakjes
  const WINDOWS = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const er = r + dr * 3, ec = c + dc * 3;
      if (er < 0 || er >= H || ec < 0 || ec >= W) continue;
      WINDOWS.push([0, 1, 2, 3].map((k) => (r + dr * k) * W + (c + dc * k)));
    }
  }
  const BY_CELL = Array.from({ length: N }, () => []);
  WINDOWS.forEach((w) => w.forEach((i) => BY_CELL[i].push(w)));
  const CENTER = [0, 1, 2, 4, 2, 1, 0];

  const winLine = (b) => WINDOWS.find((w) => b[w[0]] != null && b[w[0]] === b[w[1]] && b[w[0]] === b[w[2]] && b[w[0]] === b[w[3]]);
  const dropRow = (b, c) => { for (let r = H - 1; r >= 0; r--) if (b[r * W + c] == null) return r; return -1; };

  /** Heuristische score voor speler p (positief = goed voor p). */
  function evaluate(b, p) {
    let s = 0;
    for (let i = 0; i < N; i++) if (b[i] != null) s += (b[i] === p ? 1 : -1) * CENTER[i % W] * 3;
    for (const w of WINDOWS) {
      let m = 0, t = 0;
      for (const i of w) { const v = b[i]; if (v === p) m++; else if (v != null) t++; }
      if (m && t) continue;
      if (m === 3) s += 50; else if (m === 2) s += 8; else if (t === 3) s -= 60; else if (t === 2) s -= 8;
    }
    return s;
  }

  /* ---------- snelle zoekfunctie op een veranderlijk bord ---------- */
  function search(state, maxDepth, budget) {
    const b = state.b.slice(), me = state.turn;
    const t0 = performance.now();
    let nodes = 0, aborted = false;
    const wins = (i, p) => BY_CELL[i].some((w) => b[w[0]] === p && b[w[1]] === p && b[w[2]] === p && b[w[3]] === p);
    function negamax(p, depth, alpha, beta, ply, filled) {
      if ((++nodes & 1023) === 0 && performance.now() - t0 > budget) { aborted = true; return 0; }
      if (filled === N) return 0;
      // directe winst?
      for (const c of ORDER) { const r = dropRow(b, c); if (r < 0) continue; const i = r * W + c; b[i] = p; const w = wins(i, p); b[i] = null; if (w) return 100000 - ply; }
      if (depth === 0) return evaluate(b, p);
      let best = -Infinity;
      for (const c of ORDER) {
        const r = dropRow(b, c); if (r < 0) continue;
        const i = r * W + c; b[i] = p;
        const v = -negamax(1 - p, depth - 1, -beta, -alpha, ply + 1, filled + 1);
        b[i] = null;
        if (aborted) return 0;
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      return best;
    }
    const filled0 = b.filter((v) => v != null).length;
    let bestMove = ORDER.find((c) => dropRow(b, c) >= 0), order = ORDER.filter((c) => dropRow(b, c) >= 0);
    for (let d = 1; d <= maxDepth; d++) {
      let alpha = -Infinity, bm = null, scores = {};
      for (const c of order) {
        const r = dropRow(b, c), i = r * W + c;
        b[i] = me;
        const v = wins(i, me) ? 100000 : -negamax(1 - me, d - 1, -Infinity, -alpha, 1, filled0 + 1);
        b[i] = null;
        if (aborted) break;
        scores[c] = v;
        if (v > alpha) { alpha = v; bm = c; }
      }
      if (aborted) break;
      bestMove = bm;
      order = order.slice().sort((x, y) => scores[y] - scores[x]);
      if (alpha >= 90000 || alpha <= -90000) break;
      if (filled0 + d >= N) break;
    }
    return bestMove;
  }

  App.registerBoardGame({
    id: 'vieropeenrij', name: 'Vier op een rij', cat: 'Bord',
    desc: 'Laat schijven vallen en maak er vier op een rij.',
    tags: 'connect four 4 op een rij',
    icon: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8" cy="9" r="1.6"/><circle cx="12" cy="9" r="1.6"/><circle cx="16" cy="9" r="1.6"/><circle cx="8" cy="15" r="1.6" fill="currentColor"/><circle cx="12" cy="15" r="1.6" fill="currentColor"/><circle cx="16" cy="15" r="1.6"/>',
    help: '<p>Om de beurt laat je een schijf in een kolom vallen; hij zakt naar het laagste vrije vak. Wie als eerste vier schijven op een rij heeft (horizontaal, verticaal of diagonaal) wint.</p><p>Tik op een kolom om je schijf te laten vallen.</p>',
    players: { min: 2, max: 2 },
    rules: {
      setup: () => ({ b: Array(N).fill(null), turn: 0 }),
      moves: (s) => (winLine(s.b) ? [] : ORDER.filter((c) => s.b[c] == null)),
      apply: (s, c) => { const b = s.b.slice(); b[dropRow(b, c) * W + c] = s.turn; return { b, turn: 1 - s.turn }; },
      result: (s) => { const l = winLine(s.b); return l ? { winner: s.b[l[0]], line: l } : s.b.every((v) => v != null) ? { winner: -1 } : null; },
      evaluate: (s, p) => evaluate(s.b, p),
      ai(s, level, rng) {
        const ms = ORDER.filter((c) => s.b[c] == null);
        if (!ms.length) return null;
        if (level === 0) return rng.chance(0.45) ? rng.pick(ms) : search(s, 2, 200);
        if (level === 1) return rng.chance(0.1) ? search(s, 2, 200) : search(s, 4, 300);
        return search(s, 42, 560);
      },
    },
    css: `
    .v4 { width: min(100%, 440px); display: flex; flex-direction: column; gap: 4px; padding-bottom: 18px; }
    .v4-grid { position: relative; display: grid; grid-template-columns: repeat(7, 1fr); gap: 0; padding: 8px; border-radius: 16px; aspect-ratio: 7 / 6.1;
      background: #2A3D63; border: 2px solid var(--ill-ink); box-shadow: inset 0 2px 0 rgba(255,255,255,.14), 0 5px 0 #172440, 0 5px 0 2px var(--ill-ink); }
    /* poten van het rek */
    .v4-grid::before, .v4-grid::after { content: ""; position: absolute; bottom: -20px; width: 15%; height: 14px; border: 2px solid var(--ill-ink); border-radius: 4px 4px 6px 6px; background: #2A3D63; box-shadow: inset 0 3px 0 rgba(255,255,255,.12), 0 3px 0 var(--ill-shadow); z-index: -1; }
    .v4-grid::before { left: -3%; transform: skewX(-8deg); } .v4-grid::after { right: -3%; transform: skewX(8deg); }
    .v4-col { display: grid; grid-template-rows: repeat(6, 1fr); border: 0; background: none; padding: 0; cursor: pointer; border-radius: 0; position: relative; min-width: 0; background: #0C1322; }
    .v4-col:disabled { cursor: default; }
    .v4-cell { position: relative; display: grid; place-items: center; }
    /* voorkant van het rek met gaten: ligt over de schijven heen */
    .v4-cell::after { content: ""; position: absolute; inset: -1px; z-index: 2; pointer-events: none;
      background: radial-gradient(circle at 50% 56%, transparent 0 39%, rgba(0,0,0,.28) 39.5% 44%, transparent 44.5%),
        radial-gradient(circle at 50% 44%, transparent 0 39%, rgba(255,255,255,.2) 39.5% 43%, transparent 43.5%), #2A3D63;
      -webkit-mask: radial-gradient(circle at 50% 50%, transparent 0 38.5%, #000 39%); mask: radial-gradient(circle at 50% 50%, transparent 0 38.5%, #000 39%); }
    .v4-col:first-child .v4-cell::after { border-left: 0; }
    .v4-col:not(:disabled):hover .v4-cell::after, .v4-col.focus .v4-cell::after { background-color: #34507F; }
    .v4-disc { position: relative; width: 82%; aspect-ratio: 1; border-radius: 50%; background: var(--c); z-index: 1;
      box-shadow: inset 0 0 0 2px var(--ill-ink), inset 0 0 0 6px rgba(0,0,0,.14), inset 0 0 0 7.5px rgba(255,255,255,.2); }
    .v4-disc::after { content: ""; position: absolute; left: 24%; top: 20%; width: 22%; height: 13%; border-radius: 50%; background: rgba(255,255,255,.55); transform: rotate(-35deg); }
    .v4-disc.drop { animation: v4-drop var(--t, .4s) cubic-bezier(.45, 0, .9, .5) both, v4-land .2s var(--t, .4s) ease-out; }
    .v4-disc.win { animation: v4-win 1.1s ease-in-out infinite; background: radial-gradient(circle, var(--p-yellow) 0 22%, var(--ill-ink) 23% 27%, var(--c) 28%); }
    .v4-disc.dim { filter: saturate(.35) brightness(.75); transition: filter .4s; }
    .v4-head { display: grid; grid-template-columns: repeat(7, 1fr); padding: 0 10px; height: 26px; align-items: end; }
    .v4-head i { justify-self: center; width: 62%; max-width: 44px; aspect-ratio: 1; margin-bottom: -10px; border-radius: 50%; background: var(--c); box-shadow: inset 0 0 0 2px var(--ill-ink), inset 0 0 0 6px rgba(0,0,0,.14); opacity: 0; transform: translateY(-6px); transition: opacity .15s, transform .15s; }
    .v4-head i.on { opacity: 1; transform: none; }
    @keyframes v4-drop { from { transform: translateY(var(--from)); } to { transform: translateY(0); } }
    @keyframes v4-land { 0% { transform: scaleY(1); } 40% { transform: scale(1.06, .9) translateY(4%); } 100% { transform: none; } }
    @keyframes v4-win { 0%, 100% { transform: scale(1); } 50% { transform: scale(.9); } }
    @media (prefers-reduced-motion: reduce) { .v4-disc.win { animation: none; } }
    `,
    view: {
      mount(el, api) {
        const { h } = api.ctx;
        let hover = -1, focusCol = 3, lastB = null, info0 = null;
        const head = h('div', { class: 'v4-head' });
        const arrows = api.ctx.range(W).map(() => head.appendChild(h('i')));
        const grid = h('div', { class: 'v4-grid board', role: 'grid', 'aria-label': 'Speelbord' });
        const cols = api.ctx.range(W).map((c) => {
          const col = h('button', {
            class: 'v4-col', 'aria-label': 'Kolom ' + (c + 1),
            onclick: () => api.move(c),
            onpointerenter: () => { hover = c; paintHead(); },
            onpointerleave: () => { if (hover === c) hover = -1; paintHead(); },
          });
          col._cells = api.ctx.range(H).map(() => col.appendChild(h('div', { class: 'v4-cell' })));
          grid.appendChild(col);
          return col;
        });
        el.appendChild(h('div', { class: 'v4' }, head, grid));
        api.ctx.keys((e) => {
          if (e.key === 'ArrowLeft') { focusCol = Math.max(0, focusCol - 1); hover = focusCol; paintHead(); }
          else if (e.key === 'ArrowRight') { focusCol = Math.min(W - 1, focusCol + 1); hover = focusCol; paintHead(); }
          else if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') { if (e.target.tagName === 'BUTTON' && e.key !== 'ArrowDown') return; e.preventDefault(); api.move(focusCol); }
          else if (/^[1-7]$/.test(e.key)) api.move(+e.key - 1);
        });
        function paintHead() {
          const s = api.state, can = info0 && info0.myTurn;
          if (info0) head.style.setProperty('--c', info0.players[s.turn].color);
          arrows.forEach((a, c) => a.classList.toggle('on', !!can && c === hover && s.b[c] == null));
        }
        return {
          render(s, info) {
            info0 = info;
            const line = info.result && info.result.line;
            for (let c = 0; c < W; c++) {
              const col = cols[c];
              col.disabled = !info.myTurn || s.b[c] != null;
              for (let r = 0; r < H; r++) {
                const i = r * W + c, v = s.b[i], cell = col._cells[r];
                let d = cell.firstChild;
                if (v == null) { if (d) d.remove(); continue; }
                if (!d || d._v !== v) {
                  if (d) d.remove();
                  d = h('div', { class: 'v4-disc' });
                  d._v = v;
                  // nieuwe schijf: valt vanaf boven
                  if (lastB && lastB[i] == null) {
                    d.classList.add('drop');
                    d.style.setProperty('--from', 'calc(' + -(r + 1) * 100 + '% - ' + (r + 1) * 25 + '%)');
                    d.style.setProperty('--t', (0.22 + 0.05 * r).toFixed(2) + 's');
                  }
                  cell.appendChild(d);
                }
                d.style.setProperty('--c', info.players[v].color);
                d.classList.toggle('win', !!line && line.includes(i));
                d.classList.toggle('dim', !!line && !line.includes(i));
              }
            }
            lastB = s.b.slice();
            paintHead();
          },
        };
      },
    },
  });
})();
