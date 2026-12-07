(function () {
  const N = 4, GOAL = 2048;

  const css = `
  .vd-wrap { width: min(100%, 440px); display: flex; flex-direction: column; gap: 12px; }
  .vd { --vd-sh: var(--ill-shadow); --g: clamp(7px, 2.4vw, 11px); position: relative; width: 100%; aspect-ratio: 1; padding: var(--g); padding-bottom: calc(var(--g) + 3px); box-sizing: border-box; border-radius: 14px; touch-action: none; container-type: inline-size; overflow: hidden;
    border: 2px solid var(--ill-ink); background: repeating-linear-gradient(90deg, transparent 0 13px, rgba(110, 62, 20, .1) 13px 15px, transparent 15px 31px, rgba(255, 240, 210, .14) 31px 33px), var(--p-wood-d);
    box-shadow: inset 0 -4px 0 rgba(0, 0, 0, .22), 0 4px 0 var(--vd-sh); }
  [data-theme="dark"] .vd { --vd-sh: rgba(0, 0, 0, .55); }
  .vd-cells, .vd-tiles { position: absolute; inset: var(--g); bottom: calc(var(--g) + 3px); }
  .vd-cells { display: grid; grid-template-columns: repeat(4, 1fr); grid-template-rows: repeat(4, 1fr); gap: var(--g); }
  .vd-cells i { border-radius: 9px; background: color-mix(in srgb, var(--ill-ink) 28%, var(--p-wood-d)); box-shadow: inset 0 3px 0 rgba(0, 0, 0, .25); }
  .vd-t { position: absolute; left: 0; top: 0; width: calc((100% - 3 * var(--g)) / 4); height: calc((100% - 3 * var(--g)) / 4);
    transform: translate(calc(var(--x) * (100% + var(--g))), calc(var(--y) * (100% + var(--g)))); transition: transform .11s ease-in-out; will-change: transform; }
  .vd-t b { position: absolute; inset: 0 0 3px; display: grid; place-items: center; border-radius: 9px; font-weight: 780; letter-spacing: -.03em; font-variant-numeric: tabular-nums; font-size: 10.5cqw;
    background: var(--bg-t); color: var(--fg-t, var(--ill-ink)); border: 2px solid var(--ill-ink); box-shadow: inset 0 -5px 0 rgba(0, 0, 0, .14), 0 3px 0 var(--ill-ink); transition: background .12s, color .12s; overflow: hidden; }
  .vd-t b::before { content: ""; position: absolute; left: 11%; top: 10%; width: 22%; height: 9%; border-radius: 99px; background: rgba(255, 255, 255, .55); }
  .vd-t.d3 b { font-size: 8.4cqw; } .vd-t.d4 b { font-size: 6.3cqw; } .vd-t.d5 b { font-size: 5.1cqw; }
  .vd-t.new b { animation: pop .2s var(--ease) .08s both; }
  .vd-t.merged b { animation: bump .2s var(--ease); }
  .vd-t.gone { z-index: 0; } .vd-t { z-index: 1; }
  .vd-t.v2    { --bg-t: var(--p-paper); }
  .vd-t.v4    { --bg-t: color-mix(in srgb, var(--p-wood) 45%, var(--p-cream)); }
  .vd-t.v8    { --bg-t: var(--p-yellow); }
  .vd-t.v16   { --bg-t: var(--p-orange); }
  .vd-t.v32   { --bg-t: var(--p-red); --fg-t: var(--p-paper); }
  .vd-t.v64   { --bg-t: var(--p-pink); --fg-t: var(--p-paper); }
  .vd-t.v128  { --bg-t: var(--p-purple); --fg-t: var(--p-paper); }
  .vd-t.v256  { --bg-t: var(--p-blue); --fg-t: var(--p-paper); }
  .vd-t.v512  { --bg-t: var(--p-teal); --fg-t: var(--p-paper); }
  .vd-t.v1024 { --bg-t: var(--p-green); --fg-t: var(--p-paper); }
  .vd-t.v2048 { --bg-t: var(--p-navy); --fg-t: var(--p-yellow); }
  .vd-t.vmax  { --bg-t: var(--ill-ink); --fg-t: var(--p-yellow); }
  .vd-t.v2048 b::after, .vd-t.vmax b::after { content: ""; position: absolute; inset: 4px; border-radius: 6px; border: 1.5px dashed color-mix(in srgb, var(--p-yellow) 60%, transparent); }
  .vd .overlay { z-index: 5; cursor: default; border-radius: inherit; }
  .vd .overlay > div { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 16px; }
  .vd .overlay .g-row { margin-top: 12px; }
  .vd-hint { font-size: 12.5px; color: var(--muted); text-align: center; }
  `;

  App.register({
    id: 'verdubbel', name: 'Verdubbel', cat: 'Puzzel',
    desc: 'Schuif gelijke tegels samen tot je 2048 haalt.',
    tags: '2048 schuiven tegels getallen',
    daily: true,
    score: { unit: 'points', better: 'max' },
    icon: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><path d="M14 17h6M17.5 14.5L20 17l-2.5 2.5"/>',
    bestLabel: (rec) => { const v = rec.get('rec:std', null); return v != null ? 'Record ' + App.fmtNum(v) : null; },
    help: `<p>Veeg of gebruik de pijltjestoetsen om alle tegels tegelijk te schuiven. Twee gelijke tegels die tegen elkaar botsen worden één tegel met de dubbele waarde, en dat levert die waarde aan punten op.</p>
      <p>Na elke zet verschijnt er een nieuwe tegel (meestal een 2, soms een 4). Haal de tegel <b>2048</b>, of speel door voor een zo hoog mogelijke score. Het spel is voorbij als er geen zet meer mogelijk is.</p>
      <h3>Tips</h3><ul><li>Houd je hoogste tegel in een hoek.</li><li>Je kunt je laatste zet één keer ongedaan maken.</li><li>Je spel wordt automatisch bewaard.</li></ul>`,
    css,
    mount(root, ctx) {
      const { h } = ctx;
      // Vaste reeks worpen: dezelfde seed geeft dezelfde tegels, ook na ongedaan maken.
      const rolls = [];
      const roll = (i) => { while (rolls.length <= i) rolls.push([ctx.rng.next(), ctx.rng.next()]); return rolls[i]; };

      let st = ctx.load();
      const fresh = !st || st.over || !Array.isArray(st.grid) || st.grid.length !== N * N;
      if (fresh) st = { grid: Array(N * N).fill(0), score: 0, spawn: 0, moves: 0, won: false, cont: false, undo: null };

      let nextId = 1, busy = [], over = false;
      const tiles = new Map(); // cel-index → tile
      const recKey = 'rec:std';
      const best = () => Math.max(App.records('verdubbel').get(recKey, 0) || 0, st.score);

      const bar = ctx.bar([{ key: 'score', label: 'Score', value: 0, hl: true }, { key: 'best', label: 'Record', value: 0 }, { key: 'top', label: 'Hoogste', value: 2 }]);
      const undoBtn = ctx.btn('Ongedaan', doUndo, '', 'undo');
      const newBtn = ctx.btn('Nieuw spel', () => { if (st.moves && !over) stop(); else { ctx.clearSave(); ctx.restart(); } }, 'ghost', 'restart');
      const cellsEl = h('div', { class: 'vd-cells' }, ctx.range(N * N).map(() => h('i')));
      const tilesEl = h('div', { class: 'vd-tiles' });
      const board = h('div', { class: 'vd board', role: 'application', 'aria-label': 'Speelveld, gebruik pijltjestoetsen' }, cellsEl, tilesEl);

      function cls(t) {
        const d = String(t.v).length;
        return 'vd-t ' + (t.v > GOAL ? 'vmax' : 'v' + t.v) + (d >= 3 ? ' d' + Math.min(5, d) : '');
      }
      function makeTile(i, v, anim) {
        const t = { id: nextId++, v, i, el: h('div', null, h('b', null, String(v))) };
        t.el.className = cls(t) + (anim ? ' ' + anim : '');
        place(t);
        tilesEl.appendChild(t.el);
        tiles.set(i, t);
        return t;
      }
      function place(t) { t.el.style.setProperty('--x', t.i % N); t.el.style.setProperty('--y', (t.i / N) | 0); }
      function setValue(t, v) { t.v = v; t.el.firstChild.textContent = String(v); t.el.className = cls(t); }

      function rebuild() {
        flush();
        tilesEl.replaceChildren(); tiles.clear();
        st.grid.forEach((v, i) => { if (v) makeTile(i, v); });
      }
      function flush() { busy.forEach((f) => f()); busy = []; }

      function spawn() {
        const empty = []; st.grid.forEach((v, i) => { if (!v) empty.push(i); });
        if (!empty.length) return;
        const [a, b] = roll(st.spawn++);
        const i = empty[Math.floor(a * empty.length)], v = b < 0.9 ? 2 : 4;
        st.grid[i] = v;
        makeTile(i, v, 'new');
      }

      function line(dir, k) {
        // indices van één rij/kolom, in de richting waarheen geschoven wordt (eerste = rand)
        const out = [];
        for (let j = 0; j < N; j++) {
          if (dir === 'left') out.push(k * N + j);
          else if (dir === 'right') out.push(k * N + (N - 1 - j));
          else if (dir === 'up') out.push(j * N + k);
          else out.push((N - 1 - j) * N + k);
        }
        return out;
      }

      function canMove() {
        for (let i = 0; i < N * N; i++) {
          if (!st.grid[i]) return true;
          if (i % N < N - 1 && st.grid[i] === st.grid[i + 1]) return true;
          if (i < N * (N - 1) && st.grid[i] === st.grid[i + N]) return true;
        }
        return false;
      }

      function move(dir) {
        if (over || overlay) return;
        flush();
        const before = { grid: st.grid.slice(), score: st.score, spawn: st.spawn, moves: st.moves };
        let moved = false, gained = 0;
        const grid = Array(N * N).fill(0);
        const nextTiles = new Map();
        for (let k = 0; k < N; k++) {
          const idx = line(dir, k);
          let pos = 0, last = null; // last = { tile, at, merged }
          for (const i of idx) {
            const t = tiles.get(i);
            if (!t) continue;
            if (last && !last.merged && last.tile.v === t.v) {
              // samenvoegen: t schuift onder last en verdwijnt
              const target = last.tile, at = last.at, nv = t.v * 2;
              t.i = at; place(t); t.el.classList.add('gone');
              grid[at] = nv; gained += nv; moved = true;
              last.merged = true;
              busy.push(() => { t.el.remove(); setValue(target, nv); target.el.classList.add('merged'); });
            } else {
              const at = idx[pos++];
              if (t.i !== at) moved = true;
              t.i = at; place(t);
              grid[at] = t.v; nextTiles.set(at, t);
              last = { tile: t, at, merged: false };
            }
          }
        }
        if (!moved) return;
        tiles.clear(); nextTiles.forEach((t, i) => tiles.set(i, t));
        st.grid = grid; st.score += gained; st.moves++;
        st.undo = before;
        const fl = busy.slice();
        ctx.timeout(() => { if (busy.length && busy[0] === fl[0]) flush(); }, 115);
        spawn();
        if (gained) ctx.tone(Math.min(1400, 300 + Math.log2(gained) * 70), 0.05, 'sine', 0.035); else ctx.sfx.tap();
        update();
        ctx.save(st);
        const top = Math.max(...st.grid);
        if (!st.won && top >= GOAL) { st.won = true; ctx.save(st); ctx.timeout(showWin, 260); return; }
        if (!canMove()) ctx.timeout(gameOver, 420);
      }

      function update() {
        bar.set('score', App.fmtNum(st.score));
        bar.set('best', App.fmtNum(best()));
        bar.set('top', App.fmtNum(Math.max(2, ...st.grid)));
        undoBtn.disabled = !st.undo || over;
      }

      function doUndo() {
        if (!st.undo || over || overlay) return;
        const u = st.undo;
        st.grid = u.grid; st.score = u.score; st.spawn = u.spawn; st.moves = u.moves; st.undo = null;
        rebuild(); update(); ctx.save(st); ctx.sfx.tap();
      }

      let overlay = null;
      function showOverlay(title, text, buttons) {
        overlay = h('div', { class: 'overlay' }, h('div', null, h('h3', null, title), h('p', null, text), h('div', { class: 'g-row' }, buttons)));
        board.appendChild(overlay);
        const f = overlay.querySelector('.btn.primary'); if (f) f.focus({ preventScroll: true });
      }
      function hideOverlay() { if (overlay) overlay.remove(); overlay = null; }
      function showWin() {
        ctx.sfx.good(); ctx.vibrate([10, 30, 10]);
        showOverlay('2048 gehaald', 'Mooi werk. Speel door voor een hogere score of stop hier.', [
          ctx.btn('Stoppen', () => { hideOverlay(); stop(); }),
          ctx.btn('Doorspelen', () => { hideOverlay(); st.cont = true; ctx.save(st); if (!canMove()) gameOver(); }, 'primary'),
        ]);
      }
      function stop() { end('Gestopt'); }
      function gameOver() { end('Geen zetten meer'); }
      function end(title) {
        if (over) return;
        flush();
        over = true; st.over = true; update();
        ctx.clearSave();
        const top = Math.max(...st.grid);
        ctx.finish({
          win: st.won ? true : undefined,
          score: st.score,
          title: st.won ? (top > GOAL ? 'Voorbij 2048' : '2048 gehaald') : title,
          text: st.won ? 'Je hoogste tegel was ' + App.fmtNum(top) + '.' : 'Je hoogste tegel was ' + App.fmtNum(top) + '. Lukt 2048 de volgende keer?',
          stats: [['Score', App.fmtNum(st.score)], ['Hoogste tegel', App.fmtNum(top)], ['Zetten', st.moves]],
        });
      }

      ctx.swipe(board, (dir) => { if (dir) move(dir); });
      ctx.on(board, 'touchmove', (e) => e.preventDefault(), { passive: false });
      ctx.keys((e) => {
        const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' };
        if (map[e.key]) { e.preventDefault(); move(map[e.key]); }
        else if ((e.key === 'z' && (e.metaKey || e.ctrlKey)) || e.key === 'u' || e.key === 'Backspace') { e.preventDefault(); doUndo(); }
      });

      root.append(bar, h('div', { class: 'vd-wrap' }, board, h('div', { class: 'g-row between' }, newBtn, undoBtn), h('div', { class: 'vd-hint' }, 'Veeg over het bord of gebruik de pijltjestoetsen')));
      if (fresh) { spawn(); spawn(); }
      else rebuild();
      update();
      ctx.save(st);
      // hervat spel waarbij 2048 al gehaald was maar nog niet gekozen
      if (!fresh && st.won && !st.cont) showWin();
      else if (!fresh && !canMove()) gameOver();
    },
  });
})();
