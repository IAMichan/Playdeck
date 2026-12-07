(function () {
  const SUITS = ['♠︎', '♥︎', '♦︎', '♣︎']; // schoppen, harten, ruiten, klaveren
  const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'V', 'H'];
  const suitOf = (id) => (id / 13) | 0, rankOf = (id) => (id % 13) + 1, red = (id) => suitOf(id) === 1 || suitOf(id) === 2;

  const css = `
  .sl { --gap: clamp(4px, 1.2vw, 10px); --sl-face: #FFFFFF; --sl-black: var(--ink); --sl-red: #D33A3A; position: relative; width: min(100%, 640px); user-select: none; -webkit-user-select: none; touch-action: none; }
  [data-theme="dark"] .sl { --sl-face: #EDECE8; --sl-black: #141414; }
  .sl-slot { position: absolute; border-radius: calc(var(--cw) * .1); border: 1.5px dashed var(--line-2); display: grid; place-items: center; color: var(--line-2); font-size: calc(var(--cw) * .42); }
  .sl-slot svg { width: 42%; height: 42%; }
  .sl-slot.stock { cursor: pointer; color: var(--muted); }
  .sl-card { position: absolute; left: 0; top: 0; width: var(--cw); height: var(--ch); border-radius: calc(var(--cw) * .1); background: var(--sl-face); color: var(--sl-black);
    box-shadow: 0 0 0 1px rgba(20,20,20,.12), 0 1px 2px rgba(20,20,20,.10); cursor: pointer; will-change: transform;
    transition: transform .22s var(--ease); font-weight: 650; line-height: 1; overflow: hidden; }
  .sl-card.red { color: var(--sl-red); }
  .sl-card .c { position: absolute; left: 7%; top: 5%; display: flex; align-items: baseline; gap: 1px; font-size: calc(var(--cw) * .3); letter-spacing: -.04em; }
  .sl-card .c small { font-size: .82em; }
  .sl-card .m { position: absolute; inset: 22% 0 0; display: grid; place-items: center; font-size: calc(var(--cw) * .56); }
  .sl-card .b { position: absolute; right: 7%; bottom: 5%; font-size: calc(var(--cw) * .22); transform: rotate(180deg); opacity: .9; }
  .sl-card.down { background-color: var(--accent); box-shadow: 0 0 0 1px color-mix(in srgb, var(--accent) 70%, #000), 0 1px 2px rgba(20,20,20,.12); cursor: default;
    background-image: repeating-linear-gradient(45deg, rgba(255,255,255,.13) 0 1.5px, transparent 1.5px 5px); }
  .sl-card.down::after { content: ""; position: absolute; inset: 8%; border-radius: calc(var(--cw) * .06); border: 1.5px solid rgba(255,255,255,.35); }
  .sl-card.down > * { display: none; }
  .sl-card.drag { transition: none; box-shadow: 0 0 0 1px rgba(20,20,20,.12), 0 12px 28px -8px rgba(0,0,0,.35); }
  .sl-card.nope { animation: slNope .32s; }
  @keyframes slNope { 0%,100% { translate: 0 0; } 25%,75% { translate: -4px 0; } 50% { translate: 4px 0; } }
  .sl-tools { display: flex; gap: 8px; justify-content: space-between; align-items: center; width: min(100%, 640px); }
  .sl-tools .g-row { width: auto; }
  `;

  App.register({
    id: 'solitaire', name: 'Patience', cat: 'Kaart',
    desc: 'Klassiek Klondike: leg alle kaarten op volgorde per kleur.',
    tags: 'solitaire klondike kaarten patience',
    daily: true,
    score: { unit: 'time', better: 'min' },
    icon: '<rect x="4" y="3.5" width="11" height="15" rx="2"/><path d="M9 21h8.5a2 2 0 0 0 2-2V8"/><path d="M9.5 8.3c-1.4 1.2-2.3 2-2.3 3a1.3 1.3 0 0 0 2.3.8 1.3 1.3 0 0 0 2.3-.8c0-1-.9-1.8-2.3-3zM9.5 12v2"/>',
    bestLabel: (rec) => { const v = rec.get('rec:draw=1', null) ?? rec.get('rec:draw=3', null); return v != null ? App.fmtTime(v) : null; },
    help: `<p>Leg alle kaarten op de vier stapels rechtsboven, per kleur oplopend van aas tot heer.</p>
      <h3>Regels</h3><ul>
      <li>In de zeven kolommen leg je kaarten aflopend en om en om rood en zwart. Je mag ook een hele open reeks verplaatsen.</li>
      <li>Op een lege kolom mag alleen een heer (H).</li>
      <li>Tik op de dichte stapel linksboven om kaarten te trekken. Is hij leeg, tik dan om opnieuw te beginnen.</li></ul>
      <h3>Bediening</h3><ul>
      <li><b>Tik</b> op een kaart om hem automatisch naar de beste plek te verplaatsen.</li>
      <li>Of <b>sleep</b> een kaart of reeks naar de gewenste plek.</li>
      <li>Ongedaan maken kan altijd. Zodra alles open ligt, rondt het spel zichzelf af.</li></ul>`,
    css,
    mount(root, ctx) {
      const { h } = ctx;
      let draw = +ctx.option('draw', 1);
      if (draw !== 1 && draw !== 3) draw = 1;

      // ----- staat -----
      const deck = ctx.shuffle(ctx.range(52));
      let S = { stock: [], waste: [], found: [[], [], [], []], tab: [[], [], [], [], [], [], []], up: Array(52).fill(false), moves: 0 };
      let k = 0;
      for (let c = 0; c < 7; c++) for (let r = 0; r <= c; r++) { const id = deck[k++]; S.tab[c].push(id); S.up[id] = r === c; }
      while (k < 52) S.stock.push(deck[k++]);

      const history = [];
      const snap = () => JSON.stringify(S);
      let busy = false, done = false;

      // ----- UI -----
      const bar = ctx.bar([{ key: 't', label: 'Tijd', value: '0:00', hl: true }, { key: 'm', label: 'Zetten', value: 0 }, { key: 'f', label: 'Afgelegd', value: '0/52' }]);
      const timer = ctx.timer((s) => bar.set('t', ctx.fmtTime(s)));
      const seg = ctx.optionSeg('draw', [[1, 'Trek 1'], [3, 'Trek 3']], 1);
      const board = h('div', { class: 'sl board' });
      const recycle = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3 4v4.5h4.5"/></svg>';
      const slots = {
        stock: h('div', { class: 'sl-slot stock', html: recycle, 'aria-label': 'Stapel' }),
        waste: h('div', { class: 'sl-slot' }),
        found: [0, 1, 2, 3].map(() => h('div', { class: 'sl-slot' }, 'A')),
        tab: ctx.range(7).map(() => h('div', { class: 'sl-slot' }, 'H')),
      };
      board.append(slots.stock, slots.waste, ...slots.found, ...slots.tab);
      const els = ctx.range(52).map((id) => {
        const r = RANKS[rankOf(id)], s = SUITS[suitOf(id)];
        const el = h('div', { class: 'sl-card' + (red(id) ? ' red' : ''), dataset: { id } },
          h('span', { class: 'c' }, r, h('small', null, s)), h('span', { class: 'm' }, s), h('span', { class: 'b' }, r));
        board.appendChild(el);
        return el;
      });
      const undoBtn = ctx.btn('Ongedaan', undo, '', 'undo');
      const tools = h('div', { class: 'sl-tools' }, ctx.btn('Nieuw spel', () => ctx.restart(), 'ghost', 'restart'), undoBtn);

      // ----- geometrie -----
      let G = null;
      const pos = {}; // id → { x, y, z }
      function geom() {
        const W = board.clientWidth || 320;
        const gap = parseFloat(getComputedStyle(board).getPropertyValue('--gap')) || 6;
        const cw = (W - gap * 6) / 7, ch = cw * 1.4;
        board.style.setProperty('--cw', cw + 'px'); board.style.setProperty('--ch', ch + 'px');
        const top = board.getBoundingClientRect().top + window.scrollY;
        const avail = Math.max(ch * 4, window.innerHeight - (top - window.scrollY) - ch - cw * 0.3 - 90);
        G = { W, gap, cw, ch, colX: (c) => c * (cw + gap), y0: ch + Math.max(gap * 1.6, cw * 0.22), avail };
      }
      function colOffsets(col) {
        const n = col.length; let dn = G.cw * 0.16, upO = G.cw * 0.36;
        const need = () => col.slice(0, -1).reduce((s, id) => s + (S.up[id] ? upO : dn), 0);
        if (n > 1 && need() > G.avail) {
          const f = Math.max(0.55, G.avail / need());
          dn *= f; upO *= f;
        }
        return { dn, upO };
      }

      function layout() {
        if (!G) geom();
        const { cw, ch, colX, y0 } = G;
        const place = (el, x, y) => { el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.width = cw + 'px'; el.style.height = ch + 'px'; };
        place(slots.stock, colX(0), 0); place(slots.waste, colX(1), 0);
        slots.waste.style.visibility = 'hidden';
        slots.found.forEach((s, i) => place(s, colX(3 + i), 0));
        slots.tab.forEach((s, i) => place(s, colX(i), y0));
        slots.stock.style.opacity = S.stock.length ? 0 : 1;
        let z = 1;
        S.stock.forEach((id) => { pos[id] = { x: colX(0), y: 0, z: z++ }; });
        const fan = draw === 3 ? Math.min(3, S.waste.length) : 1;
        S.waste.forEach((id, i) => {
          const j = i - (S.waste.length - fan);
          pos[id] = { x: colX(1) + (j > 0 ? j * cw * 0.42 : 0), y: 0, z: z++ };
        });
        S.found.forEach((p, f) => p.forEach((id) => { pos[id] = { x: colX(3 + f), y: 0, z: z++ }; }));
        let maxY = y0 + ch;
        S.tab.forEach((col, c) => {
          const { dn, upO } = colOffsets(col);
          let y = y0;
          col.forEach((id) => { pos[id] = { x: colX(c), y, z: 100 + z++ }; y += S.up[id] ? upO : dn; });
          if (col.length) maxY = Math.max(maxY, y - (S.up[col[col.length - 1]] ? upO : dn) + ch);
        });
        board.style.height = Math.ceil(maxY + 4) + 'px';
        els.forEach((el, id) => {
          const p = pos[id];
          el.style.transform = `translate(${p.x}px, ${p.y}px)`;
          el.style.zIndex = p.z;
          el.classList.toggle('down', !S.up[id]);
        });
        const fcount = S.found.reduce((s, p) => s + p.length, 0);
        bar.set('m', S.moves); bar.set('f', fcount + '/52');
        undoBtn.disabled = !history.length || busy || done;
      }

      // ----- regels -----
      function where(id) {
        let i = S.stock.indexOf(id); if (i >= 0) return { t: 'stock', i };
        i = S.waste.indexOf(id); if (i >= 0) return { t: 'waste', i, top: i === S.waste.length - 1 };
        for (let f = 0; f < 4; f++) { i = S.found[f].indexOf(id); if (i >= 0) return { t: 'found', p: f, i, top: i === S.found[f].length - 1 }; }
        for (let c = 0; c < 7; c++) { i = S.tab[c].indexOf(id); if (i >= 0) return { t: 'tab', p: c, i, top: i === S.tab[c].length - 1 }; }
        return null;
      }
      const canFound = (id, f) => { const p = S.found[f]; return p.length ? suitOf(p[p.length - 1]) === suitOf(id) && rankOf(id) === rankOf(p[p.length - 1]) + 1 : rankOf(id) === 1; };
      const canTab = (id, c) => { const col = S.tab[c]; if (!col.length) return rankOf(id) === 13; const t = col[col.length - 1]; return S.up[t] && red(t) !== red(id) && rankOf(t) === rankOf(id) + 1; };
      function foundFor(id) { for (let f = 0; f < 4; f++) if (S.found[f].length && canFound(id, f)) return f; for (let f = 0; f < 4; f++) if (canFound(id, f)) return f; return -1; }

      function take(w) {
        if (w.t === 'waste') return [S.waste.pop()];
        if (w.t === 'found') return [S.found[w.p].pop()];
        return S.tab[w.p].splice(w.i);
      }
      function afterMove(w) {
        if (w.t === 'tab') { const col = S.tab[w.p]; if (col.length && !S.up[col[col.length - 1]]) S.up[col[col.length - 1]] = true; }
      }
      /** Probeert kaart id (met alles erboven) naar doel te verplaatsen. dest = { t: 'found'|'tab', p } */
      function tryMove(id, dest) {
        const w = where(id);
        if (!w || w.t === 'stock' || !S.up[id]) return false;
        if (w.t !== 'tab' && !w.top) return false;
        if (dest.t === w.t && dest.p === w.p) return false;
        if (dest.t === 'found') { if (!(w.t === 'tab' ? w.top : true) || !canFound(id, dest.p)) return false; }
        else if (!canTab(id, dest.p)) return false;
        history.push(snap());
        const cards = take(w);
        (dest.t === 'found' ? S.found[dest.p] : S.tab[dest.p]).push(...cards);
        afterMove(w);
        S.moves++;
        timer.start();
        ctx.tone(dest.t === 'found' ? 760 : 560, 0.04, 'sine', 0.03);
        commit();
        return true;
      }
      function bestMove(id) {
        const w = where(id);
        if (!w || !S.up[id]) return false;
        const isTop = w.t === 'tab' ? w.top : w.top;
        if (w.t !== 'tab' && !isTop) return false;
        if (isTop && w.t !== 'found') { const f = foundFor(id); if (f >= 0 && tryMove(id, { t: 'found', p: f })) return true; }
        // tableau: liefst op een kaart, anders een lege kolom (geen zinloze heer-verplaatsing)
        const cands = ctx.range(7).filter((c) => !(w.t === 'tab' && w.p === c) && canTab(id, c));
        const nonEmpty = cands.filter((c) => S.tab[c].length);
        const empty = cands.filter((c) => !S.tab[c].length && !(w.t === 'tab' && w.i === 0));
        const c = nonEmpty.length ? nonEmpty[0] : empty.length ? empty[0] : -1;
        return c >= 0 && tryMove(id, { t: 'tab', p: c });
      }
      function drawStock() {
        if (busy || done) return;
        if (!S.stock.length && !S.waste.length) return;
        history.push(snap());
        if (S.stock.length) {
          const n = Math.min(draw, S.stock.length);
          for (let i = 0; i < n; i++) { const id = S.stock.pop(); S.up[id] = true; S.waste.push(id); }
        } else {
          while (S.waste.length) { const id = S.waste.pop(); S.up[id] = false; S.stock.push(id); }
        }
        S.moves++;
        timer.start();
        ctx.sfx.tap();
        commit();
      }
      function undo() {
        if (busy || done || !history.length) return;
        S = JSON.parse(history.pop());
        ctx.sfx.tap();
        layout();
      }
      function nope(id) { const el = els[id]; el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); ctx.vibrate(15); }

      function commit() {
        layout();
        if (S.found.every((p) => p.length === 13)) return win();
        if (!S.stock.length && !S.waste.length && S.tab.every((col) => col.every((id) => S.up[id]))) autoFinish();
      }
      function autoFinish() {
        if (busy) return;
        busy = true; layout();
        const step = () => {
          let best = null;
          S.tab.forEach((col, c) => { if (col.length) { const id = col[col.length - 1]; if (foundFor(id) >= 0 && (best == null || rankOf(id) < rankOf(best.id))) best = { id, c }; } });
          if (!best) { busy = false; layout(); return; }
          const f = foundFor(best.id);
          S.tab[best.c].pop(); S.found[f].push(best.id); S.moves++;
          ctx.tone(600 + S.found[f].length * 25, 0.035, 'sine', 0.025);
          layout();
          if (S.found.every((p) => p.length === 13)) { busy = false; win(); return; }
          ctx.timeout(step, 85);
        };
        ctx.timeout(step, 200);
      }
      function win() {
        if (done) return;
        done = true; timer.stop(); layout();
        const t = Math.max(1, timer.get());
        ctx.timeout(() => ctx.finish({ win: true, score: t, title: 'Patience opgelost', text: 'Alle kaarten liggen op volgorde (trek ' + draw + ').', stats: [['Tijd', ctx.fmtTime(t)], ['Zetten', S.moves]] }), 450);
      }

      // ----- invoer: tikken en slepen -----
      let drag = null;
      function dropTarget(px, py) {
        const r = board.getBoundingClientRect();
        const x = px - r.left, y = py - r.top;
        const col = Math.max(0, Math.min(6, Math.floor((x + G.gap / 2) / (G.cw + G.gap))));
        if (y < G.y0 - G.gap / 2) return col >= 3 ? { t: 'found', p: col - 3 } : null;
        return { t: 'tab', p: col };
      }
      ctx.on(board, 'pointerdown', (e) => {
        if (busy || done || (e.pointerType === 'mouse' && e.button !== 0)) return;
        const el = e.target.closest('.sl-card');
        const onStock = e.target.closest('.sl-slot.stock') || (el && where(+el.dataset.id).t === 'stock');
        if (onStock) { e.preventDefault(); drawStock(); return; }
        if (!el) return;
        let id = +el.dataset.id;
        const w = where(id);
        if (w.t === 'waste') id = S.waste[S.waste.length - 1];
        if (!S.up[id]) return;
        if (w.t === 'found' && !w.top) return;
        const group = w.t === 'tab' ? S.tab[w.p].slice(w.i) : [id];
        drag = { id, group, sx: e.clientX, sy: e.clientY, moved: false, pid: e.pointerId };
        try { board.setPointerCapture(e.pointerId); } catch (_) { /* geen capture */ }
      });
      ctx.on(board, 'pointermove', (e) => {
        if (!drag || e.pointerId !== drag.pid) return;
        const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
        if (!drag.moved && Math.hypot(dx, dy) <= 6) return;
        if (!drag.moved) { drag.moved = true; drag.group.forEach((id, i) => { els[id].classList.add('drag'); els[id].style.zIndex = 1000 + i; }); }
        drag.group.forEach((id) => { const p = pos[id]; els[id].style.transform = `translate(${p.x + dx}px, ${p.y + dy}px)`; });
      });
      const endDrag = (e, cancel) => {
        if (!drag || (e && e.pointerId !== drag.pid)) return;
        const d = drag; drag = null;
        d.group.forEach((id) => els[id].classList.remove('drag'));
        if (cancel) { layout(); return; }
        if (!d.moved) { if (!bestMove(d.id)) { nope(d.id); } return; }
        // middelpunt van de bovenste gesleepte kaart bepaalt het doel
        const r = els[d.id].getBoundingClientRect();
        const t = dropTarget(r.left + r.width / 2, r.top + Math.min(r.height / 2, G.cw * 0.4));
        if (!t || !tryMove(d.id, t)) layout();
      };
      ctx.on(board, 'pointerup', (e) => endDrag(e, false));
      ctx.on(board, 'pointercancel', (e) => endDrag(e, true));
      ctx.on(board, 'contextmenu', (e) => e.preventDefault());
      ctx.on(window, 'resize', () => { geom(); layout(); });
      ctx.keys((e) => {
        if (e.key === ' ' || e.key === 'd' || e.key === 'D') { e.preventDefault(); drawStock(); }
        else if (e.key === 'u' || ((e.metaKey || e.ctrlKey) && e.key === 'z')) { e.preventDefault(); undo(); }
      });

      root.append(bar, h('div', { class: 'g-row' }, seg), board, tools);
      geom(); layout();
      // lettertypes of scrollbalk kunnen de breedte nog wijzigen
      ctx.timeout(() => { geom(); layout(); }, 60);
    },
  });
})();
