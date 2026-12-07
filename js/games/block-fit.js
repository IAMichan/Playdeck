/* Block Fit: drag blocks onto an 8×8 board and clear full rows and columns. */
(function () {
  const T = App.T;
  const N = 8;
  const css = `
  .bf-wrap { width: min(100%, 440px); display: flex; flex-direction: column; gap: 14px; align-items: center; }
  .bf-board { --bf-sh: var(--ill-shadow); position: relative; width: 100%; aspect-ratio: 1; box-sizing: border-box; padding: clamp(6px, 2vw, 10px); border-radius: 16px; border: 2px solid var(--ill-ink);
    background: var(--p-navy); box-shadow: 0 4px 0 var(--bf-sh), inset 0 -4px 0 rgba(0, 0, 0, .25); touch-action: none; }
  [data-theme="dark"] .bf-board { --bf-sh: rgba(0, 0, 0, .6); }
  .bf-grid { display: grid; grid-template-columns: repeat(${N}, 1fr); gap: clamp(2px, .8vw, 4px); width: 100%; height: 100%; }
  .bf-c { position: relative; border-radius: 6px; background: rgba(255, 255, 255, .07); box-shadow: inset 0 2px 0 rgba(0, 0, 0, .25); }
  .bf-c.f, .bf-p i.f, .bf-c.gh { background: var(--bc); border: 2px solid var(--ill-ink); box-shadow: inset 0 -4px 0 rgba(0, 0, 0, .18); }
  .bf-c.f::before, .bf-p i.f::before { content: ""; position: absolute; left: 14%; top: 12%; width: 30%; height: 14%; border-radius: 99px; background: rgba(255, 255, 255, .5); }
  .bf-c.gh { opacity: .45; }
  .bf-c.gh.ln { opacity: .8; }
  .bf-c.hit { box-shadow: inset 0 0 0 3px var(--p-yellow); }
  .bf-c.clr { animation: bfclr .32s ease-in forwards; z-index: 1; }
  .bf-c.new { animation: pop .18s var(--ease); }
  @keyframes bfclr { 0% { transform: scale(1); filter: brightness(1.6); } 100% { transform: scale(.2) rotate(25deg); opacity: 0; } }
  .bf-tray { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; width: 100%; min-height: 108px; }
  .bf-slot { display: grid; place-items: center; min-height: 108px; border-radius: 14px; background: color-mix(in srgb, var(--surface) 70%, transparent); border: 2px dashed var(--line); cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
  .bf-slot.sel { border: 2px solid var(--p-yellow); background: color-mix(in srgb, var(--p-yellow) 14%, var(--surface)); }
  .bf-slot.dead .bf-p { opacity: .35; filter: grayscale(.7); }
  .bf-slot.drag .bf-p { opacity: .15; }
  .bf-p { display: grid; gap: 2px; pointer-events: none; }
  .bf-p i { position: relative; width: var(--s, 18px); height: var(--s, 18px); border-radius: 4px; box-sizing: border-box; }
  .bf-float { position: fixed; z-index: 50; pointer-events: none; display: grid; filter: drop-shadow(0 8px 6px rgba(0, 0, 0, .3)); }
  .bf-float i { position: relative; border-radius: 6px; box-sizing: border-box; }
  .bf-combo { position: absolute; left: 50%; top: 42%; transform: translate(-50%, -50%); pointer-events: none; z-index: 3; font-weight: 850; font-size: clamp(22px, 7vw, 34px); letter-spacing: -.02em; color: var(--p-yellow);
    text-shadow: 0 3px 0 var(--ill-ink), 2px 0 0 var(--ill-ink), -2px 0 0 var(--ill-ink), 0 -2px 0 var(--ill-ink); animation: bfup .9s ease-out forwards; white-space: nowrap; }
  @keyframes bfup { 0% { opacity: 0; transform: translate(-50%, -30%) scale(.6); } 20% { opacity: 1; transform: translate(-50%, -50%) scale(1.1); } 100% { opacity: 0; transform: translate(-50%, -140%) scale(1); } }
  .bf-hint { font-size: 12.5px; color: var(--muted); text-align: center; }
  `;
  const COLORS = ['var(--p-red)', 'var(--p-orange)', 'var(--p-yellow)', 'var(--p-green)', 'var(--p-teal)', 'var(--p-blue)', 'var(--p-purple)', 'var(--p-pink)'];
  /* Shapes as lists of [row, col]. Weight = how often they come up. */
  const S = (rows) => { const out = []; rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '#') out.push([y, x]); })); return out; };
  const SHAPES = [
    [S(['#']), 2], [S(['##']), 3], [S(['#', '#']), 3], [S(['###']), 3], [S(['#', '#', '#']), 3],
    [S(['####']), 2], [S(['#', '#', '#', '#']), 2], [S(['#####']), 1], [S(['#', '#', '#', '#', '#']), 1],
    [S(['##', '##']), 3], [S(['###', '###', '###']), 1], [S(['##', '##', '##']), 1], [S(['###', '###']), 1],
    [S(['#.', '##']), 2], [S(['.#', '##']), 2], [S(['##', '#.']), 2], [S(['##', '.#']), 2],
    [S(['#..', '#..', '###']), 1], [S(['..#', '..#', '###']), 1], [S(['###', '#..', '#..']), 1], [S(['###', '..#', '..#']), 1],
    [S(['###', '.#.']), 2], [S(['.#.', '###']), 2], [S(['#.', '##', '#.']), 2], [S(['.#', '##', '.#']), 2],
    [S(['##.', '.##']), 2], [S(['.##', '##.']), 2], [S(['#.', '##', '.#']), 1], [S(['.#', '##', '#.']), 1],
    [S(['#..', '###']), 1], [S(['..#', '###']), 1], [S(['###', '#..']), 1], [S(['###', '..#']), 1],
  ];
  const BAG = []; SHAPES.forEach(([, w], i) => { for (let k = 0; k < w; k++) BAG.push(i); });
  const dims = (cells) => [Math.max(...cells.map((c) => c[0])) + 1, Math.max(...cells.map((c) => c[1])) + 1];

  App.register({
    id: 'block-fit', name: T('Block Fit', 'Blokpassen'), cat: 'puzzle',
    by: 'IAMichan', added: '2026-12-07',
    desc: T('Drop blocks on the board and clear full rows and columns.', 'Zet blokken op het bord en maak rijen en kolommen vol.'),
    tags: 'blokken puzzel rijen kolommen blocks grid lines combo',
    daily: true,
    score: { unit: 'points', better: 'max' },
    icon: '<rect x="3.5" y="3.5" width="5.5" height="5.5" rx="1"/><rect x="9.25" y="3.5" width="5.5" height="5.5" rx="1"/><rect x="3.5" y="9.25" width="5.5" height="5.5" rx="1"/><rect x="15" y="15" width="5.5" height="5.5" rx="1"/><rect x="9.25" y="15" width="5.5" height="5.5" rx="1"/>',
    bestLabel: (rec) => { const v = rec.get('best:score', null); return v != null ? T('Best ', 'Record ') + App.fmtNum(v) : null; },
    help: T(`<p>Drag one of the three blocks onto the board. When a row or column is completely full, it disappears and you score points. When all three blocks are placed, you get three new ones.</p>
      <p>Blocks can't be rotated. The game is over when none of your blocks fits anywhere.</p>
      <h3>Points</h3><ul><li>1 point for every square you place.</li><li>Clearing lines gives 10 points per line, and more when you clear several at once.</li><li><b>Combo</b>: clear lines on consecutive turns and the bonus keeps growing.</li></ul>
      <p>You can also tap a block and then tap the square on the board where its top left corner should go.</p>`,
    `<p>Sleep een van de drie blokken naar het bord. Is een rij of kolom helemaal vol, dan verdwijnt die en krijg je punten. Heb je alle drie de blokken geplaatst, dan krijg je drie nieuwe.</p>
      <p>Blokken kun je niet draaien. Het spel is voorbij als geen van je blokken nog ergens past.</p>
      <h3>Punten</h3><ul><li>1 punt voor elk vakje dat je neerzet.</li><li>Lijnen wegspelen geeft 10 punten per lijn, en meer als je er meerdere tegelijk weghaalt.</li><li><b>Combo</b>: speel beurten achter elkaar lijnen weg en de bonus blijft groeien.</li></ul>
      <p>Je kunt ook op een blok tikken en daarna op het vakje van het bord waar de linkerbovenhoek moet komen.</p>`),
    achievements: [
      { id: 'lines4', name: T('Clean sweep', 'Grote schoonmaak'), desc: T('Clear 4 lines with one block.', 'Speel met één blok 4 lijnen tegelijk weg.'), icon: 'bolt', test: (e) => e.data && e.data.maxLines >= 4 },
      { id: 'combo5', name: T('On a roll', 'Op dreef'), desc: T('Reach a combo of 5.', 'Haal een combo van 5.'), icon: 'flame', test: (e) => e.data && e.data.maxCombo >= 5 },
      { id: 'p1000', name: T('Thousand blocks', 'Duizend blokken'), desc: T('Score 1,000 points in one game.', 'Scoor 1.000 punten in één potje.'), icon: 'star', test: (e) => e.score >= 1000 },
      { id: 'p3000', name: T('Block master', 'Blokmeester'), desc: T('Score 3,000 points in one game.', 'Scoor 3.000 punten in één potje.'), icon: 'crown', test: (e) => e.score >= 3000 },
      { id: 'empty', name: T('Clean slate', 'Schone lei'), desc: T('Empty the whole board.', 'Maak het hele bord leeg.'), icon: 'trophy', test: (e) => e.data && e.data.wipes > 0 },
    ],
    css,
    mount(root, ctx) {
      const { h } = ctx;
      let st = ctx.load();
      const fresh = !st || !Array.isArray(st.grid) || st.grid.length !== N * N;
      if (fresh) st = { grid: Array(N * N).fill(0), tray: [], score: 0, combo: 0, maxCombo: 0, maxLines: 0, lines: 0, wipes: 0, draws: 0 };
      // a fixed draw sequence, so the same seed always gives the same blocks
      const draws = [];
      const draw = (i) => { while (draws.length <= i) draws.push([BAG[ctx.rand(BAG.length)], 1 + ctx.rand(COLORS.length)]); return draws[i]; };
      const best = ctx.best('score') || 0;
      let over = false, sel = -1, drag = null;

      const bar = ctx.bar([{ key: 's', label: 'Score', value: 0, hl: true }, { key: 'c', label: 'Combo', value: '–' }, { key: 'b', label: T('Best', 'Record'), value: best ? App.fmtNum(best) : '–' }]);
      const cells = ctx.range(N * N).map(() => h('div', { class: 'bf-c' }));
      const grid = h('div', { class: 'bf-grid' }, cells);
      const board = h('div', { class: 'bf-board', role: 'grid', 'aria-label': T('Board', 'Speelbord') }, grid);
      const slots = [0, 1, 2].map((i) => h('div', { class: 'bf-slot', role: 'button', tabindex: 0, 'aria-label': T('Block ' + (i + 1), 'Blok ' + (i + 1)) }));
      const tray = h('div', { class: 'bf-tray' }, slots);
      const newBtn = ctx.btn(T('New game', 'Nieuw spel'), () => { if (st.score && !over) end(T('Stopped', 'Gestopt')); else { ctx.clearSave(); ctx.restart(); } }, 'ghost', 'restart');
      root.append(bar, h('div', { class: 'bf-wrap' }, board, tray, h('div', { class: 'g-row' }, newBtn), h('div', { class: 'bf-hint' }, T('Drag a block onto the board, or tap a block and then a square', 'Sleep een blok naar het bord, of tik een blok en daarna een vakje'))));

      const shapeOf = (p) => SHAPES[p.s][0];
      function fits(cellsOf, r, c) {
        for (const [y, x] of cellsOf) {
          const rr = r + y, cc = c + x;
          if (rr < 0 || cc < 0 || rr >= N || cc >= N || st.grid[rr * N + cc]) return false;
        }
        return true;
      }
      function anyFit(p) {
        const sh = shapeOf(p);
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (fits(sh, r, c)) return true;
        return false;
      }
      function refill() {
        st.tray = [0, 1, 2].map(() => { const [s, col] = draw(st.draws++); return { s, col }; });
      }

      function renderBoard() {
        st.grid.forEach((v, i) => {
          const el = cells[i];
          el.className = 'bf-c' + (v ? ' f' : '');
          el.style.setProperty('--bc', v ? COLORS[v - 1] : '');
        });
      }
      function pieceEl(p, size) {
        const sh = shapeOf(p), [rows, cols] = dims(sh);
        const set = new Set(sh.map(([y, x]) => y * 10 + x));
        const el = h('div', { class: 'bf-p', style: { gridTemplateColumns: `repeat(${cols}, auto)`, '--s': size + 'px', '--bc': COLORS[p.col - 1] } });
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) el.appendChild(h('i', { class: set.has(y * 10 + x) ? 'f' : '' }));
        return el;
      }
      function renderTray() {
        slots.forEach((slot, i) => {
          const p = st.tray[i];
          slot.className = 'bf-slot' + (i === sel ? ' sel' : '') + (p && !anyFit(p) ? ' dead' : '');
          slot.replaceChildren(p ? pieceEl(p, Math.max(12, Math.min(20, Math.floor(slot.clientWidth / 6) || 18))) : '');
          slot.style.cursor = p ? '' : 'default';
        });
      }
      function update() {
        bar.set('s', App.fmtNum(st.score));
        bar.set('c', st.combo > 1 ? '×' + st.combo : '–');
        if (st.score > best) bar.set('b', App.fmtNum(st.score));
      }

      // ghost preview
      let ghostAt = null;
      function clearGhost() { cells.forEach((el, i) => { if (el.classList.contains('gh')) { el.classList.remove('gh', 'ln'); if (!st.grid[i]) el.style.setProperty('--bc', ''); } el.classList.remove('hit'); }); ghostAt = null; }
      function showGhost(p, r, c) {
        if (ghostAt && ghostAt[0] === r && ghostAt[1] === c) return;
        clearGhost();
        const sh = shapeOf(p);
        if (!fits(sh, r, c)) return;
        ghostAt = [r, c];
        const g = st.grid.slice();
        sh.forEach(([y, x]) => { g[(r + y) * N + c + x] = p.col; });
        const full = fullLines(g);
        sh.forEach(([y, x]) => { const el = cells[(r + y) * N + c + x]; el.classList.add('gh'); el.style.setProperty('--bc', COLORS[p.col - 1]); });
        full.forEach((i) => { cells[i].classList.add(g[i] && st.grid[i] ? 'hit' : 'ln'); });
      }
      function fullLines(g) {
        const out = new Set();
        for (let r = 0; r < N; r++) { let ok = true; for (let c = 0; c < N; c++) if (!g[r * N + c]) { ok = false; break; } if (ok) for (let c = 0; c < N; c++) out.add(r * N + c); }
        for (let c = 0; c < N; c++) { let ok = true; for (let r = 0; r < N; r++) if (!g[r * N + c]) { ok = false; break; } if (ok) for (let r = 0; r < N; r++) out.add(r * N + c); }
        return out;
      }
      function countLines(g) {
        let n = 0;
        for (let r = 0; r < N; r++) if (ctx.range(N).every((c) => g[r * N + c])) n++;
        for (let c = 0; c < N; c++) if (ctx.range(N).every((r) => g[r * N + c])) n++;
        return n;
      }

      function place(i, r, c) {
        const p = st.tray[i];
        if (!p || over) return false;
        const sh = shapeOf(p);
        if (!fits(sh, r, c)) return false;
        clearGhost();
        sh.forEach(([y, x]) => { st.grid[(r + y) * N + c + x] = p.col; });
        st.score += sh.length;
        const lines = countLines(st.grid), full = fullLines(st.grid);
        st.tray[i] = null; sel = -1;
        renderBoard();
        sh.forEach(([y, x]) => cells[(r + y) * N + c + x].classList.add('new'));
        if (lines) {
          st.combo++;
          const gain = 10 * lines * lines + (st.combo > 1 ? 10 * (st.combo - 1) * lines : 0);
          st.score += gain; st.lines += lines;
          st.maxCombo = Math.max(st.maxCombo, st.combo); st.maxLines = Math.max(st.maxLines, lines);
          full.forEach((k) => { st.grid[k] = 0; cells[k].classList.add('clr'); });
          const wipe = st.grid.every((v) => !v);
          if (wipe) { st.wipes++; st.score += 300; }
          const label = wipe ? T('Clean slate! +300', 'Schone lei! +300') : (lines >= 3 ? T('Amazing!', 'Geweldig!') : lines === 2 ? T('Great!', 'Super!') : T('Nice!', 'Mooi!')) + (st.combo > 1 ? '  ×' + st.combo : '');
          const fx = h('div', { class: 'bf-combo' }, label + '  +' + gain);
          board.appendChild(fx);
          ctx.timeout(() => fx.remove(), 950);
          [0, 1, 2].slice(0, Math.min(3, lines + (st.combo > 1 ? 1 : 0))).forEach((k) => ctx.timeout(() => ctx.tone(520 + k * 180 + st.combo * 40, 0.09, 'triangle', 0.06), k * 70));
          ctx.vibrate(lines > 1 ? [15, 30, 15] : 15);
          ctx.timeout(renderBoard, 330);
        } else {
          st.combo = 0;
          ctx.tone(300 + sh.length * 40, 0.05, 'sine', 0.04);
        }
        if (st.tray.every((x) => !x)) refill();
        update(); renderTray();
        if (!st.tray.some((x) => x && anyFit(x))) { over = true; ctx.save(st); ctx.timeout(() => end(T('No room left', 'Geen ruimte meer')), 700); }
        else ctx.save(st);
        return true;
      }

      function end(title) {
        over = true;
        ctx.clearSave();
        ctx.setBest('score', st.score, 'max');
        if (title !== T('Stopped', 'Gestopt')) ctx.sfx.lose();
        ctx.finish({
          win: st.score > 0 ? true : undefined,
          score: st.score,
          data: { lines: st.lines, maxCombo: st.maxCombo, maxLines: st.maxLines, wipes: st.wipes },
          title: st.score > best && best ? T('New best', 'Nieuw record') : title,
          text: T('You cleared ' + st.lines + (st.lines === 1 ? ' line.' : ' lines.'), 'Je speelde ' + st.lines + (st.lines === 1 ? ' lijn' : ' lijnen') + ' weg.'),
          stats: [['Score', App.fmtNum(st.score)], [T('Lines', 'Lijnen'), st.lines], [T('Best combo', 'Beste combo'), st.maxCombo ? '×' + st.maxCombo : '–']],
        });
      }

      // ---------- input ----------
      const cellAt = (x, y) => {
        const r = grid.getBoundingClientRect(), cs = r.width / N;
        return [Math.floor((y - r.top) / cs), Math.floor((x - r.left) / cs), cs, r];
      };
      slots.forEach((slot, i) => {
        ctx.on(slot, 'pointerdown', (e) => {
          const p = st.tray[i];
          if (!p || over) return;
          e.preventDefault();
          const [, , cs] = cellAt(0, 0);
          const sh = shapeOf(p), [rows, cols] = dims(sh);
          const fl = h('div', { class: 'bf-float', style: { gridTemplateColumns: `repeat(${cols}, ${cs}px)`, gridAutoRows: cs + 'px', '--bc': COLORS[p.col - 1] } });
          const set = new Set(sh.map(([y, x]) => y * 10 + x));
          for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) fl.appendChild(h('i', { class: set.has(y * 10 + x) ? 'f' : '' }));
          // on touch the block floats above the finger, so you can see where it goes
          const lift = e.pointerType === 'mouse' ? rows * cs / 2 : rows * cs + 36;
          drag = { i, el: fl, w: cols * cs, hgt: rows * cs, lift, sx: e.clientX, sy: e.clientY, moved: false, cs };
          slot.classList.add('drag');
          document.body.appendChild(fl);
          moveDrag(e);
        });
        ctx.on(slot, 'keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(i); } });
      });
      function select(i) {
        if (!st.tray[i] || over) return;
        sel = sel === i ? -1 : i;
        ctx.sfx.tap();
        renderTray();
      }
      function moveDrag(e) {
        if (!drag) return;
        if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) drag.moved = true;
        const left = e.clientX - drag.w / 2, top = e.clientY - drag.lift - drag.hgt / 2;
        drag.el.style.left = left + 'px'; drag.el.style.top = top + 'px';
        if (!drag.moved) return;
        const r = grid.getBoundingClientRect(), cs = r.width / N;
        const row = Math.round((top - r.top) / cs), col = Math.round((left - r.left) / cs);
        drag.at = [row, col];
        showGhost(st.tray[drag.i], row, col);
        if (!ghostAt) drag.at = null;
      }
      function endDrag() {
        if (!drag) return;
        const d = drag; drag = null;
        d.el.remove();
        slots[d.i].classList.remove('drag');
        if (!d.moved) { clearGhost(); select(d.i); return; }
        if (!(d.at && place(d.i, d.at[0], d.at[1]))) { clearGhost(); ctx.sfx.soft(); }
      }
      ctx.on(window, 'pointermove', moveDrag);
      ctx.on(window, 'pointerup', endDrag);
      ctx.on(window, 'pointercancel', () => { if (drag) { drag.el.remove(); slots[drag.i].classList.remove('drag'); drag = null; clearGhost(); } });
      ctx.cleanup(() => { if (drag) drag.el.remove(); });
      // tap-to-place: selected block, hover shows where it lands
      ctx.on(grid, 'pointermove', (e) => { if (sel < 0 || drag || e.pointerType !== 'mouse') return; const [r, c] = cellAt(e.clientX, e.clientY); showGhost(st.tray[sel], r, c); });
      ctx.on(grid, 'pointerleave', () => { if (sel >= 0 && !drag) clearGhost(); });
      ctx.on(grid, 'click', (e) => {
        if (sel < 0 || drag) return;
        const [r, c] = cellAt(e.clientX, e.clientY);
        if (!place(sel, r, c)) { ctx.sfx.soft(); board.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 160 }); }
      });
      ctx.on(board, 'touchmove', (e) => e.preventDefault(), { passive: false });
      ctx.on(window, 'resize', renderTray);

      if (fresh) refill();
      renderBoard(); update();
      requestAnimationFrame(renderTray);
      renderTray();
      ctx.save(st);
      if (!st.tray.some((x) => x && anyFit(x))) { over = true; ctx.timeout(() => end(T('No room left', 'Geen ruimte meer')), 300); }
    },
  });
})();
