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
    .v4 { width: min(100%, 440px); display: flex; flex-direction: column; gap: 6px; }
    .v4-grid { position: relative; display: grid; grid-template-columns: repeat(7, 1fr); gap: 0; padding: 6px; border-radius: 18px; background: var(--surface); border: 1px solid var(--line); box-shadow: var(--shadow); aspect-ratio: 7 / 6.1; }
    .v4-col { display: grid; grid-template-rows: repeat(6, 1fr); border: 0; background: none; padding: 0; cursor: pointer; border-radius: 12px; transition: background .15s; position: relative; }
    .v4-col:disabled { cursor: default; }
    .v4-col:not(:disabled):hover, .v4-col.focus { background: var(--surface-2); }
    .v4-cell { position: relative; display: grid; place-items: center; }
    .v4-cell::before { content: ""; position: absolute; width: 80%; aspect-ratio: 1; border-radius: 50%; background: var(--surface-2); box-shadow: inset 0 2px 3px rgba(0,0,0,.08); }
    .v4-col:not(:disabled):hover .v4-cell::before { background: var(--surface-3); }
    .v4-disc { position: relative; width: 80%; aspect-ratio: 1; border-radius: 50%; background: var(--c); box-shadow: inset 0 -3px 0 rgba(0,0,0,.14), inset 0 2px 2px rgba(255,255,255,.18); z-index: 1; }
    .v4-disc.drop { animation: v4-drop var(--t, .4s) cubic-bezier(.45, 0, .9, .5) both, v4-land .18s var(--t, .4s) ease-out; }
    .v4-disc.win { animation: v4-win 1.1s ease-in-out infinite; box-shadow: 0 0 0 3px var(--surface), 0 0 0 5px var(--c); }
    .v4-disc.dim { opacity: .35; transition: opacity .4s; }
    .v4-head { display: grid; grid-template-columns: repeat(7, 1fr); padding: 0 6px; height: 16px; }
    .v4-head i { justify-self: center; width: 0; height: 0; border-left: 7px solid transparent; border-right: 7px solid transparent; border-top: 8px solid var(--c); opacity: 0; transition: opacity .15s; }
    .v4-head i.on { opacity: .9; }
    @keyframes v4-drop { from { transform: translateY(var(--from)); } to { transform: translateY(0); } }
    @keyframes v4-land { 0% { transform: scaleY(1); } 40% { transform: scale(1.06, .9) translateY(4%); } 100% { transform: none; } }
    @keyframes v4-win { 0%, 100% { transform: scale(1); } 50% { transform: scale(.88); } }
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
