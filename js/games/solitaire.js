(function () {
  const SUITS = ['♠︎', '♥︎', '♦︎', '♣︎']; // schoppen, harten, ruiten, klaveren
  const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'V', 'H'];
  const suitOf = (id) => (id / 13) | 0, rankOf = (id) => (id % 13) + 1, red = (id) => suitOf(id) === 1 || suitOf(id) === 2;

  /* ---------- kaarttekeningen (eigen stijl, platte illustratie) ---------- */
  const INK = '#231F2A';
  const SUIT_SVG = {
    h: '<path d="M12 21C5 15.6 2.5 12.2 2.5 8.6 2.5 5.7 4.7 3.5 7.4 3.5c1.9 0 3.6 1 4.6 2.7 1-1.7 2.7-2.7 4.6-2.7 2.7 0 4.9 2.2 4.9 5.1 0 3.6-2.5 7-9.5 12.4z"/>',
    r: '<path d="M12 1.8l7.6 10.2L12 22.2 4.4 12z"/>',
    s: '<path d="M12 2C9 6 3 9.5 3 14c0 2.7 2 4.6 4.5 4.6 1.6 0 3-.8 3.7-2L10 21.5h4l-1.2-4.9c.7 1.2 2.1 2 3.7 2 2.5 0 4.5-1.9 4.5-4.6C21 9.5 15 6 12 2z"/>',
    k: '<circle cx="12" cy="7.3" r="4.4"/><circle cx="6.8" cy="14" r="4.4"/><circle cx="17.2" cy="14" r="4.4"/><path d="M12 11l-1.8 10.5h3.6z"/>',
  };
  const suitSvg = (su, cls) => '<svg class="' + (cls || 'su') + '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + SUIT_SVG[su] + '</svg>';
  function faceSvg(r, su) {
    const isRed = su === 'h' || su === 'r', joker = r === 'X';
    const tint = joker ? '#EFE6FA' : isRed ? '#FBE3DC' : '#E1E8F4';
    const body = joker ? '#7B5CC8' : isRed ? '#D6453D' : '#22324F';
    const st = ' stroke="' + INK + '" stroke-width="1.5" stroke-linejoin="round"';
    let back = '', top = '';
    if (r === 'V') back = '<path d="M9.5 34c-1.5-12 3-19 10.5-19s12 7 10.5 19c-2 1.5-4 1.5-5 0V26c-2.5-1-4.5-2.5-5.5-4.5-1 2-3 3.5-5.5 4.5v8c-1 1.5-3 1.5-5 0z" fill="#9A5530"' + st + '/>';
    if (r === 'H') top = '<path d="M13 30c.5 6 3.5 8.5 7 8.5s6.5-2.5 7-8.5c-2 1.8-4.3 2.4-7 2.4s-5-.6-7-2.4z" fill="#F6EBD3"' + st + '/><path d="M17 30.6q3-1.6 6 0" fill="none" stroke="' + INK + '" stroke-width="1.2" stroke-linecap="round"/>'
      + '<path d="M11.8 19.5l.8-9.5 3.9 4.6L20 8l3.5 6.6 3.9-4.6.8 9.5z" fill="#F2C641"' + st + '/><circle cx="20" cy="15.5" r="1.3" fill="#D6453D"/>';
    if (r === 'V') top = '<path d="M14.5 18.5l1.6-3.6 2.4 1.8L20 13l1.5 3.7 2.4-1.8 1.6 3.6z" fill="#F2C641"' + st + '/>';
    if (r === 'B') top = '<path d="M11.4 23.5c-.4-6.5 3.6-10 8.6-10s9 3.5 8.6 10c-2.6-1.4-5.5-2-8.6-2s-6 .6-8.6 2z" fill="#4E9F5E"' + st + '/><path d="M26.5 16c3-4.5 6.5-6 9-5-2 1.5-4.5 4-6.5 7.5z" fill="#F2C641"' + st + '/>';
    if (joker) top = '<path d="M12 22.5L6 10.5l9 4.5L20 6l5 9 9-4.5-6 12z" fill="#7B5CC8"' + st + '/><path d="M20 6l5 9 9-4.5-6 12h-8z" fill="#F2C641"' + st + '/><circle cx="6" cy="10.5" r="2" fill="#F2C641"' + st + '/><circle cx="34" cy="10.5" r="2" fill="#7B5CC8"' + st + '/><circle cx="20" cy="5.5" r="2" fill="#E0679A"' + st + '/>';
    const chest = joker ? '<circle cx="20" cy="46" r="2.4" fill="#F2C641"' + st + '/>' : '<g transform="translate(16.4 42.5) scale(.3)" fill="' + (isRed ? '#FBE3DC' : '#F6EBD3') + '">' + SUIT_SVG[su] + '</g>';
    return '<svg class="fig" viewBox="0 0 40 54" aria-hidden="true"><rect x="1" y="1" width="38" height="52" rx="4" fill="' + tint + '"' + st + '/>'
      + back + '<path d="M4.5 53c0-10.5 6.5-15.5 15.5-15.5s15.5 5 15.5 15.5z" fill="' + body + '"' + st + '/>'
      + '<path d="M14 38.4l6 5.6 6-5.6" fill="none" stroke="#F2C641" stroke-width="2.4" stroke-linejoin="round"/>' + chest
      + '<rect x="17.5" y="32" width="5" height="6" fill="#EFC39A"' + st + '/>'
      + '<circle cx="20" cy="26.5" r="7.8" fill="#F5CFA8"' + st + '/>'
      + '<circle cx="17.3" cy="26" r=".95" fill="' + INK + '"/><circle cx="22.7" cy="26" r=".95" fill="' + INK + '"/>'
      + '<circle cx="15.6" cy="29" r="1.3" fill="#E0679A" opacity=".45"/><circle cx="24.4" cy="29" r="1.3" fill="#E0679A" opacity=".45"/>'
      + (r === 'H' ? '' : '<path d="M18 29.6q2 1.5 4 0" fill="none" stroke="' + INK + '" stroke-width="1.1" stroke-linecap="round"/>')
      + top + '</svg>';
  }

  const css = `
  .sl-felt { width: min(100%, 664px); padding: 12px; border-radius: 18px; border: 8px solid var(--p-wood-d);
    background: radial-gradient(ellipse at 50% 30%, rgba(255,255,255,.08), transparent 70%), radial-gradient(rgba(0,0,0,.08) 1px, transparent 1.4px) 0 0 / 5px 5px, var(--p-felt);
    box-shadow: 0 0 0 2px var(--ill-ink), inset 0 0 0 2px var(--ill-ink), inset 0 4px 0 2px rgba(0,0,0,.18), 0 6px 0 2px var(--ill-shadow); }
  .sl { --gap: clamp(4px, 1.2vw, 10px); --sl-face: #FFFCF3; --sl-black: #231F2A; --sl-red: var(--p-red); position: relative; width: 100%; user-select: none; -webkit-user-select: none; touch-action: none; }
  .sl-slot { position: absolute; border-radius: calc(var(--cw) * .1); border: 2px dashed rgba(246, 235, 211, .35); background: rgba(0,0,0,.1); display: grid; place-items: center; color: rgba(246, 235, 211, .45); font-size: calc(var(--cw) * .4); font-weight: 800; }
  .sl-slot svg { width: 42%; height: 42%; }
  .sl-slot.stock { cursor: pointer; color: var(--p-cream); }
  .sl-card { position: absolute; left: 0; top: 0; width: var(--cw); height: var(--ch); border-radius: calc(var(--cw) * .11); background: var(--sl-face); color: var(--sl-black);
    border: 1.5px solid var(--ill-ink); box-shadow: 0 2px 0 rgba(35,31,42,.3); cursor: pointer; will-change: transform;
    transition: transform .22s var(--ease); font-weight: 800; line-height: 1; overflow: hidden; }
  .sl-card.red { color: var(--sl-red); }
  .sl-card .c { position: absolute; z-index: 1; left: 6%; top: 5%; display: flex; align-items: center; gap: 1px; font-size: calc(var(--cw) * .3); letter-spacing: -.06em; }
  .sl-card .c .su { width: calc(var(--cw) * .22); height: calc(var(--cw) * .22); }
  .sl-card .m { position: absolute; inset: 25% 13% 15% 13%; display: grid; place-items: center; }
  .sl-card .m .big { width: 62%; height: auto; filter: drop-shadow(0 1.5px 0 rgba(35,31,42,.22)); }
  .sl-card .m .fig { width: auto; height: 100%; max-width: 100%; }
  .sl-card .b { position: absolute; right: 6%; bottom: 4%; font-size: calc(var(--cw) * .22); transform: rotate(180deg); opacity: .9; }
  .sl-card.down { background-color: #B83A33; cursor: default;
    background-image: radial-gradient(circle at 50% 50%, #F2C641 0 calc(var(--cw) * .09), var(--ill-ink) calc(var(--cw) * .09 + .5px) calc(var(--cw) * .12), transparent calc(var(--cw) * .12 + .5px)),
      repeating-linear-gradient(45deg, rgba(246,235,211,.35) 0 1.2px, transparent 1.2px 6px), repeating-linear-gradient(-45deg, rgba(246,235,211,.35) 0 1.2px, transparent 1.2px 6px); }
  .sl-card.down::after { content: ""; position: absolute; inset: 5%; border-radius: calc(var(--cw) * .07); border: 1.5px solid rgba(255, 252, 243, .8); }
  .sl-card.down > * { display: none; }
  .sl-card.drag { transition: none; box-shadow: 0 2px 0 rgba(35,31,42,.3), 0 10px 0 rgba(0,0,0,.18); }
  .sl-card.nope { animation: slNope .32s; }
  @keyframes slNope { 0%,100% { translate: 0 0; } 25%,75% { translate: -4px 0; } 50% { translate: 4px 0; } }
  .sl-tools { display: flex; gap: 8px; justify-content: space-between; align-items: center; width: min(100%, 640px); }
  .sl-tools .g-row { width: auto; }
  @media (max-width: 520px) { .sl-felt { padding: 7px; border-width: 6px; border-radius: 14px; } .sl-card { border-width: 1.2px; } }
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
      const SU = ['s', 'h', 'r', 'k'];
      const els = ctx.range(52).map((id) => {
        const r = RANKS[rankOf(id)], su = SU[suitOf(id)], face = 'BVH'.includes(r);
        const el = h('div', { class: 'sl-card' + (red(id) ? ' red' : ''), dataset: { id }, 'aria-label': r + ' ' + SUITS[suitOf(id)] },
          h('span', { class: 'c', html: r + suitSvg(su) }), h('span', { class: 'm', html: face ? faceSvg(r, su) : suitSvg(su, 'big') }), h('span', { class: 'b' }, r));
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

      root.append(bar, h('div', { class: 'g-row' }, seg), h('div', { class: 'sl-felt' }, board), tools);
      geom(); layout();
      // lettertypes of scrollbalk kunnen de breedte nog wijzigen
      ctx.timeout(() => { geom(); layout(); }, 60);
    },
  });
})();
