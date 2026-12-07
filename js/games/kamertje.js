/* Kamertje verhuren (dots and boxes) voor 2 tot 4 spelers. Wie een vakje sluit, is nog een keer. */
(function () {
  /* Lijnen: eerst de horizontale ((n+1) rijen × n), dan de verticale (n rijen × (n+1)).
     Vakje k = r*n + c heeft boven h(r,c), onder h(r+1,c), links v(r,c), rechts v(r,c+1). */
  const geo = (n) => {
    const H = (n + 1) * n, L = H + n * (n + 1);
    const hl = (r, c) => r * n + c, vl = (r, c) => H + r * (n + 1) + c;
    const boxLines = [], lineBoxes = Array.from({ length: L }, () => []);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const ls = [hl(r, c), hl(r + 1, c), vl(r, c), vl(r, c + 1)];
      boxLines.push(ls);
      ls.forEach((l) => lineBoxes[l].push(r * n + c));
    }
    return { n, H, L, boxLines, lineBoxes };
  };
  const GEO = {};
  const G = (n) => GEO[n] || (GEO[n] = geo(n));
  const sides = (s, g, k) => g.boxLines[k].reduce((a, l) => a + (s.lines[l] != null ? 1 : 0), 0);

  const rules = {
    setup: (rng, o, np) => { const n = +((o && o.size) || 4), g = G(n); return { n, np: np || 2, lines: Array(g.L).fill(null), boxes: Array(n * n).fill(null), turn: 0 }; },
    moves: (s) => { const out = []; for (let i = 0; i < s.lines.length; i++) if (s.lines[i] == null) out.push(i); return out; },
    apply(s, l) {
      const g = G(s.n), lines = s.lines.slice(), boxes = s.boxes.slice();
      lines[l] = s.turn;
      let closed = 0;
      for (const k of g.lineBoxes[l]) if (g.boxLines[k].every((x) => lines[x] != null)) { boxes[k] = s.turn; closed++; }
      return { n: s.n, np: s.np, lines, boxes, turn: closed ? s.turn : (s.turn + 1) % s.np };
    },
    result(s) {
      if (s.boxes.some((b) => b == null)) return null;
      const sc = Array(s.np).fill(0); s.boxes.forEach((b) => sc[b]++);
      const top = Math.max(...sc), who = sc.map((v, i) => (v === top ? i : -1)).filter((i) => i >= 0);
      return { winner: who.length === 1 ? who[0] : -1 };
    },
    score: (s, i) => s.boxes.filter((b) => b === i).length,
    ai(s, level, rng) {
      const g = G(s.n), free = rules.moves(s);
      if (!free.length) return null;
      const closing = free.filter((l) => g.lineBoxes[l].some((k) => sides(s, g, k) === 3));
      const safe = free.filter((l) => g.lineBoxes[l].every((k) => sides(s, g, k) < 2));
      if (level === 0) {
        if (closing.length && rng.chance(0.6)) return rng.pick(closing);
        if (safe.length && rng.chance(0.6)) return rng.pick(safe);
        return rng.pick(free);
      }
      if (closing.length) {
        // neem eerst vakjes die geen nieuw vakje voor de ander openleggen
        return rng.pick(closing);
      }
      if (safe.length) return rng.pick(safe);
      if (level === 1 && rng.chance(0.4)) return rng.pick(free);
      // geef de kleinste keten weg: tel hoeveel vakjes de ander daarna achter elkaar pakt
      let best = [], bc = Infinity;
      for (const l of free) {
        const lines = s.lines.slice(); lines[l] = 0;
        let taken = 0, again = true;
        const done = new Set();
        while (again) {
          again = false;
          for (let k = 0; k < g.boxLines.length; k++) {
            if (done.has(k) || s.boxes[k] != null) continue;
            const miss = g.boxLines[k].filter((x) => lines[x] == null);
            if (miss.length === 0) { done.add(k); if (!g.lineBoxes[l].includes(k)) taken++; }
            else if (miss.length === 1) { lines[miss[0]] = 0; done.add(k); taken++; again = true; }
          }
        }
        if (taken < bc) { bc = taken; best = [l]; } else if (taken === bc) best.push(l);
      }
      return rng.pick(best);
    },
  };

  App.registerBoardGame({
    id: 'kamertje', name: 'Kamertje verhuren', cat: 'Bord',
    desc: 'Trek lijntjes en sluit de meeste vakjes.',
    tags: 'dots and boxes stippen lijnen hokjes',
    icon: '<circle cx="5" cy="5" r="1.2" fill="currentColor"/><circle cx="12" cy="5" r="1.2" fill="currentColor"/><circle cx="19" cy="5" r="1.2" fill="currentColor"/><circle cx="5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="19" cy="12" r="1.2" fill="currentColor"/><circle cx="5" cy="19" r="1.2" fill="currentColor"/><circle cx="12" cy="19" r="1.2" fill="currentColor"/><circle cx="19" cy="19" r="1.2" fill="currentColor"/><path d="M5 5h7v7H5zM12 12h7"/>',
    help: '<p>Om de beurt trek je een lijntje tussen twee stippen die naast elkaar liggen. Maak je de vierde zijde van een vakje, dan is dat vakje van jou en ben je nog een keer.</p><p>Als alle vakjes vol zijn, wint wie de meeste heeft. Pas op met de derde zijde: dan kan de ander het vakje pakken.</p>',
    players: { min: 2, max: 4 },
    options: [{ key: 'size', label: 'Formaat', choices: [[3, '3×3'], [4, '4×4'], [5, '5×5']], def: 4 }],
    rules,
    css: `
    .km { width: min(100%, 440px); }
    .km svg { width: 100%; height: auto; overflow: visible; touch-action: manipulation; }
    .km-box { opacity: 0; transition: opacity .3s; }
    .km-box.on { opacity: 1; animation: km-fill .35s var(--ease); transform-box: fill-box; transform-origin: center; }
    .km-box rect { fill: var(--c); fill-opacity: .16; }
    .km-box text { fill: var(--c); font: 700 .34px var(--font); text-anchor: middle; dominant-baseline: central; }
    .km-line { stroke: var(--line-2); stroke-width: .07; stroke-linecap: round; stroke-dasharray: .02 .12; opacity: .9; transition: stroke .15s; }
    .km-line.on { stroke: var(--c); stroke-width: .11; stroke-dasharray: none; animation: km-draw .28s var(--ease); }
    .km-line.last { stroke-width: .14; }
    .km-hit { stroke: transparent; stroke-width: .46; stroke-linecap: butt; cursor: pointer; pointer-events: stroke; }
    .km-hit:hover + .km-line:not(.on), .km-hit:focus-visible + .km-line:not(.on) { stroke: var(--turn); stroke-dasharray: none; opacity: .55; stroke-width: .09; }
    .km.wait .km-hit { cursor: default; pointer-events: none; }
    .km-dot { fill: var(--ink); pointer-events: none; }
    .km-line { pointer-events: none; }
    .tb-players:has(+ .board-stage .km) .tb-player b { display: block; }
    @media (max-width: 520px) {
      .tb-players:has(+ .board-stage .km):has(> :nth-child(4)) { display: grid; grid-template-columns: 1fr 1fr; }
      .tb-players:has(+ .board-stage .km):has(> :nth-child(3)) .tb-player { padding: 8px 10px; gap: 7px; }
    }
    @keyframes km-draw { from { stroke-dashoffset: 1; stroke-dasharray: 1 1; } to { stroke-dashoffset: 0; stroke-dasharray: 1 1; } }
    @keyframes km-fill { from { transform: scale(.4); } to { transform: none; } }
    `,
    view: {
      mount(el, api) {
        const { h } = api.ctx;
        const g = G(api.state.n);
        const NS = 'http://www.w3.org/2000/svg', pad = 0.35;
        const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
        const svg = mk('svg', { viewBox: [-pad, -pad, g.n + 2 * pad, g.n + 2 * pad].join(' '), role: 'group', 'aria-label': 'Speelveld' });
        const boxLayer = mk('g', {}, svg), lineLayer = mk('g', {}, svg), dotLayer = mk('g', {}, svg);
        const boxes = g.boxLines.map((_, k) => {
          const r = Math.floor(k / g.n), c = k % g.n;
          const gr = mk('g', { class: 'km-box' }, boxLayer);
          mk('rect', { x: c + 0.06, y: r + 0.06, width: 0.88, height: 0.88, rx: 0.08 }, gr);
          gr._t = mk('text', { x: c + 0.5, y: r + 0.53 }, gr);
          return gr;
        });
        const lineEls = [];
        for (let l = 0; l < g.L; l++) {
          let x1, y1, x2, y2;
          if (l < g.H) { const r = Math.floor(l / g.n), c = l % g.n; x1 = c; y1 = r; x2 = c + 1; y2 = r; }
          else { const k = l - g.H, r = Math.floor(k / (g.n + 1)), c = k % (g.n + 1); x1 = c; y1 = r; x2 = c; y2 = r + 1; }
          const s = 0.16; // hit-area niet tot in de stip, anders overlappen ze
          const hx1 = x1 + (x2 - x1) * s, hy1 = y1 + (y2 - y1) * s, hx2 = x2 - (x2 - x1) * s, hy2 = y2 - (y2 - y1) * s;
          const hit = mk('line', { class: 'km-hit', x1: hx1, y1: hy1, x2: hx2, y2: hy2, tabindex: 0, role: 'button', 'aria-label': 'Lijn ' + (l + 1) }, lineLayer);
          hit.addEventListener('click', () => api.move(l));
          hit.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); api.move(l); } });
          const ln = mk('line', { class: 'km-line', x1, y1, x2, y2, pathLength: 1 }, lineLayer);
          lineEls.push({ hit, ln });
        }
        for (let r = 0; r <= g.n; r++) for (let c = 0; c <= g.n; c++) mk('circle', { class: 'km-dot', cx: c, cy: r, r: 0.075 }, dotLayer);
        const wrap = h('div', { class: 'km board' }, svg);
        el.appendChild(wrap);
        return {
          render(s, info) {
            wrap.classList.toggle('wait', !info.myTurn);
            svg.style.setProperty('--turn', info.players[s.turn].color);
            lineEls.forEach(({ hit, ln }, l) => {
              const v = s.lines[l];
              const on = v != null;
              if (on) ln.style.setProperty('--c', info.players[v].color);
              ln.classList.toggle('on', on);
              ln.classList.toggle('last', on && info.last === l);
              hit.style.display = on ? 'none' : '';
            });
            boxes.forEach((b, k) => {
              const v = s.boxes[k];
              b.classList.toggle('on', v != null);
              if (v != null) { b.style.setProperty('--c', info.players[v].color); b._t.textContent = (info.players[v].name || '?').trim().charAt(0).toUpperCase(); }
            });
          },
        };
      },
    },
  });
})();
