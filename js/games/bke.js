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
    .bke { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; width: min(100%, 360px); aspect-ratio: 1; padding: 12px; border-radius: 18px;
      background: repeating-linear-gradient(97deg, transparent 0 11px, rgba(120, 70, 20, .09) 11px 13px, transparent 13px 23px, rgba(255, 230, 190, .12) 23px 25px), var(--p-wood);
      border: 2px solid var(--ill-ink); box-shadow: 0 5px 0 var(--p-wood-d), 0 5px 0 2px var(--ill-ink), 0 12px 0 2px var(--ill-shadow); margin-bottom: 12px; }
    .bke::before { content: ""; position: absolute; top: 6px; left: 14px; right: 40%; height: 3px; border-radius: 3px; background: rgba(255, 244, 222, .45); pointer-events: none; }
    .bke button { position: relative; border: 2px solid rgba(35, 31, 42, .55); border-radius: 12px; cursor: pointer; display: grid; place-items: center; padding: 0; min-width: 0;
      background: repeating-linear-gradient(93deg, transparent 0 9px, rgba(120, 70, 20, .08) 9px 11px, transparent 11px 19px), #C99358;
      box-shadow: inset 0 3px 0 rgba(35, 31, 42, .22), inset 0 -2px 0 rgba(255, 235, 200, .25); transition: background-color .15s, transform .12s; }
    .bke button:hover:not(:disabled) { background-color: #D6A266; background-image: repeating-linear-gradient(93deg, transparent 0 9px, rgba(120, 70, 20, .08) 9px 11px, transparent 11px 19px), linear-gradient(#D6A266, #D6A266); }
    .bke button:active:not(:disabled) { transform: translateY(1px); }
    .bke button:disabled { cursor: default; }
    .bke svg { width: 70%; height: 70%; overflow: visible; animation: bke-place .28s var(--ease); }
    .bke .win { background: repeating-linear-gradient(93deg, transparent 0 9px, rgba(120, 70, 20, .06) 9px 11px, transparent 11px 19px), var(--p-yellow); }
    .bke .win svg { animation: bke-hop .9s ease-in-out infinite; }
    .bke.done button:not(.win) svg { opacity: .45; transition: opacity .4s; }
    @keyframes bke-place { 0% { transform: translateY(-14%) scale(1.25); opacity: 0; } 60% { transform: translateY(2%) scale(.94); opacity: 1; } 100% { transform: none; } }
    @keyframes bke-hop { 0%, 100% { transform: none; } 40% { transform: translateY(-6%) rotate(-4deg); } 70% { transform: translateY(0) rotate(3deg); } }
    @media (prefers-reduced-motion: reduce) { .bke .win svg { animation: none; } }
    `,
    view: {
      mount(el, api) {
        const { h } = api.ctx;
        const INK = 'var(--ill-ink)';
        // houten stukken: donkere omlijning, kleurvlak, kleine highlight en een harde schaduw
        const X = '<g stroke-linecap="round"><path d="M6 7.2l12 12M18 7.2L6 19.2" stroke="' + INK + '" stroke-opacity=".25" stroke-width="6"/>'
          + '<path d="M6 6l12 12M18 6L6 18" stroke="' + INK + '" stroke-width="6"/><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="3.4"/>'
          + '<path d="M6.6 6.1l3 3M17.4 6.1l-2 2" stroke="#fff" stroke-opacity=".55" stroke-width="1.2"/></g>';
        const O = '<circle cx="12" cy="13.2" r="6.6" stroke="' + INK + '" stroke-opacity=".25" stroke-width="6"/>'
          + '<circle cx="12" cy="12" r="6.6" stroke="' + INK + '" stroke-width="6"/><circle cx="12" cy="12" r="6.6" stroke="currentColor" stroke-width="3.4"/>'
          + '<path d="M7.4 9.6a5.4 5.4 0 0 1 3.4-3" stroke="#fff" stroke-opacity=".6" stroke-width="1.2" stroke-linecap="round"/>';
        const piece = (v) => { const s = api.ctx.svg(v === 0 ? X : O); s.setAttribute('stroke-width', '0'); return s; };
        const board = h('div', { class: 'bke board' });
        const cells = api.ctx.range(9).map((i) => { const b = h('button', { onclick: () => api.move(i), 'aria-label': 'vak ' + (i + 1) }); board.appendChild(b); return b; });
        el.appendChild(board);
        return {
          render(s, info) {
            const line = info.result && info.result.line;
            board.classList.toggle('done', !!line);
            cells.forEach((c, i) => {
              const v = s.b[i];
              if (c._v !== v) { c.replaceChildren(v == null ? '' : piece(v)); c._v = v; }
              if (v != null) c.firstChild.style.color = info.players[v].color;
              c.disabled = v != null || !info.myTurn;
              c.classList.toggle('win', !!line && line.includes(i));
              c.setAttribute('aria-label', 'vak ' + (i + 1) + (v == null ? '' : v === 0 ? ', kruisje' : ', rondje'));
            });
          },
        };
      },
    },
  });
})();
