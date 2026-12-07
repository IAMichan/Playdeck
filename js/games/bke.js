/* Boter, kaas en eieren: referentie-implementatie van een bordspel via App.registerBoardGame. */
(function () {
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const lineOf = (b) => LINES.find(([a, c, d]) => b[a] != null && b[a] === b[c] && b[a] === b[d]);

  App.registerBoardGame({
    id: 'bke', name: 'Boter, kaas en eieren', cat: 'Bord',
    desc: 'Drie op een rij. Tegen de computer of samen.',
    tags: 'tic tac toe kruisje rondje',
    icon: '<path d="M9 3.5v17M15 3.5v17M3.5 9h17M3.5 15h17"/>',
    help: '<p>Om de beurt zet je een kruis of een rondje. Wie als eerste drie op een rij heeft (horizontaal, verticaal of diagonaal) wint.</p>',
    players: { min: 2, max: 2 },
    rules: {
      setup: () => ({ b: Array(9).fill(null), turn: 0 }),
      moves: (s) => (lineOf(s.b) ? [] : s.b.map((v, i) => (v == null ? i : -1)).filter((i) => i >= 0)),
      apply: (s, m) => { const b = s.b.slice(); b[m] = s.turn; return { b, turn: 1 - s.turn }; },
      result: (s) => { const l = lineOf(s.b); return l ? { winner: s.b[l[0]], line: l } : s.b.every((v) => v != null) ? { winner: -1 } : null; },
      evaluate: (s, p) => LINES.reduce((acc, l) => { const v = l.map((i) => s.b[i]); const mine = v.filter((x) => x === p).length, theirs = v.filter((x) => x === 1 - p).length; return acc + (theirs ? 0 : mine * mine) - (mine ? 0 : theirs * theirs); }, 0),
    },
    css: `
    .bke { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; width: min(100%, 360px); aspect-ratio: 1; }
    .bke button { border: 1px solid var(--line); background: var(--surface); border-radius: 16px; cursor: pointer; display: grid; place-items: center; padding: 0; transition: background .15s, border-color .15s; }
    .bke button:hover:not(:disabled) { border-color: var(--line-2); background: var(--surface-2); }
    .bke button:disabled { cursor: default; }
    .bke svg { width: 56%; height: 56%; stroke-width: 2.6; animation: pop .22s var(--ease); }
    .bke .win { background: var(--accent-soft); border-color: var(--accent); }
    `,
    view: {
      mount(el, api) {
        const { h } = api.ctx;
        const X = '<path d="M5 5l14 14M19 5L5 19"/>', O = '<circle cx="12" cy="12" r="7.5"/>';
        const board = h('div', { class: 'bke board' });
        const cells = api.ctx.range(9).map((i) => { const b = h('button', { onclick: () => api.move(i), 'aria-label': 'vak ' + (i + 1) }); board.appendChild(b); return b; });
        el.appendChild(board);
        return {
          render(s, info) {
            const line = info.result && info.result.line;
            cells.forEach((c, i) => {
              const v = s.b[i];
              if (c._v !== v) { c.replaceChildren(v == null ? '' : api.ctx.svg(v === 0 ? X : O)); c._v = v; }
              if (v != null) c.firstChild.style.color = info.players[v].color;
              c.disabled = v != null || !info.myTurn;
              c.classList.toggle('win', !!line && line.includes(i));
            });
          },
        };
      },
    },
  });
})();
