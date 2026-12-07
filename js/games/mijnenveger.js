(function () {
  const LV = { easy: [9, 9, 10, 'Makkelijk'], normal: [12, 12, 24, 'Normaal'], hard: [16, 16, 48, 'Moeilijk'] };
  const FLAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 21V4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M7.5 4h10l-2.6 4 2.6 4h-10z" fill="currentColor"/></svg>';
  const MINE = '<svg viewBox="0 0 24 24" aria-hidden="true"><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M5.5 18.5l2.1-2.1M16.4 7.6l2.1-2.1"/></g><circle cx="12" cy="12" r="5.6" fill="currentColor"/><circle cx="10" cy="10" r="1.5" fill="var(--surface)" opacity=".7"/></svg>';

  const css = `
  .mv-wrap { width: min(100%, var(--mv-max)); display: flex; flex-direction: column; gap: 12px; align-items: center; }
  .mv { display: grid; width: 100%; aspect-ratio: var(--mv-ar); gap: var(--mv-gap); padding: var(--mv-gap); border-radius: var(--r-md); background: var(--surface-2); border: 1px solid var(--line); touch-action: manipulation; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; container-type: inline-size; }
  .mv > button { all: unset; box-sizing: border-box; display: grid; place-items: center; border-radius: var(--mv-r); background: var(--surface-3); cursor: pointer; font-weight: 700; font-size: var(--mv-fs); line-height: 1; font-variant-numeric: tabular-nums; transition: background .12s, transform .08s; position: relative; min-width: 0; min-height: 0; }
  .mv:not(.lost):not(.won) > button:not(.open):hover { background: color-mix(in srgb, var(--surface-3) 70%, var(--ink) 8%); }
  .mv > button:not(.open):active { transform: scale(.92); }
  .mv > button:focus-visible, .mv > button.cur { outline: 2px solid var(--accent); outline-offset: 1px; z-index: 1; }
  .mv > button.open { background: var(--surface); cursor: default; animation: mvOpen .18s var(--ease) both; }
  .mv > button svg { width: 62%; height: 62%; }
  .mv > button.flag { color: var(--accent); }
  .mv > button.flag svg { animation: pop .18s var(--ease); }
  .mv > button.mine { background: var(--surface); color: var(--ink-2); }
  .mv > button.boom, .mv > button.boom:hover { background: var(--bad); color: #fff; }
  .mv > button.wrong { color: var(--muted); }
  .mv > button.wrong::after { content: ""; position: absolute; inset: 22%; background: linear-gradient(45deg, transparent 45%, var(--bad) 45%, var(--bad) 55%, transparent 55%); }
  .mv > button.n1 { color: var(--accent); } .mv > button.n2 { color: var(--ok); } .mv > button.n3 { color: var(--bad); }
  .mv > button.n4 { color: var(--c-logica); } .mv > button.n5 { color: var(--warn); } .mv > button.n6 { color: var(--c-kaart); }
  .mv > button.n7 { color: var(--ink); } .mv > button.n8 { color: var(--muted); }
  .mv.lost > button:not(.open):not(.mine):not(.boom) { opacity: .6; }
  @keyframes mvOpen { from { transform: scale(.85); opacity: .4; } to { transform: none; opacity: 1; } }
  .mv-tools { display: flex; gap: 8px; align-items: center; justify-content: space-between; width: 100%; }
  .mv-hint { font-size: 12.5px; color: var(--muted); text-align: center; }
  `;

  App.register({
    id: 'mijnenveger', name: 'Mijnenveger', cat: 'Logica',
    desc: 'Ontwijk de mijnen met de cijfers als aanwijzing.',
    tags: 'minesweeper mijnen',
    daily: true,
    score: { unit: 'time', better: 'min' },
    icon: '<circle cx="12" cy="12" r="5"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    bestLabel: (rec) => { const v = rec.get('rec:level=normal', null) ?? rec.get('rec:level=easy', null); return v != null ? App.fmtTime(v) : null; },
    help: `<p>Open alle vakjes zonder mijn. Een cijfer zegt hoeveel mijnen er in de acht vakjes eromheen liggen. Je eerste vakje is altijd veilig.</p>
      <h3>Bediening</h3><ul>
      <li><b>Tik</b> of klik om een vakje te openen.</li>
      <li><b>Lang drukken</b>, <b>rechtsklik</b> of de knop <b>Vlag</b> zet een vlag op een vermoedelijke mijn.</li>
      <li>Tik op een cijfer met evenveel vlaggen eromheen om de overige buren in één keer te openen.</li>
      <li>Toetsenbord: pijltjes, Spatie of Enter om te openen, F voor een vlag.</li></ul>`,
    css,
    mount(root, ctx) {
      const { h } = ctx;
      const level = LV[ctx.option('level', 'easy')] ? ctx.option('level', 'easy') : 'easy';
      const [W, H, M, label] = LV[level];
      const total = W * H;
      const mine = new Uint8Array(total), open = new Uint8Array(total), flag = new Uint8Array(total), num = new Uint8Array(total);
      let placed = false, over = false, flagMode = false, opened = 0, flags = 0, cur = -1;

      const nb = (i) => {
        const r = (i / W) | 0, c = i % W, out = [];
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const rr = r + dr, cc = c + dc;
          if (rr >= 0 && rr < H && cc >= 0 && cc < W) out.push(rr * W + cc);
        }
        return out;
      };

      const bar = ctx.bar([{ key: 'm', label: 'Mijnen', value: M, hl: true }, { key: 't', label: 'Tijd', value: '0:00' }, { key: 'lv', label: 'Veld', value: W + '×' + H }]);
      const timer = ctx.timer((s) => bar.set('t', ctx.fmtTime(s)));
      const seg = ctx.optionSeg('level', [['easy', 'Makkelijk'], ['normal', 'Normaal'], ['hard', 'Moeilijk']], 'easy');
      const gap = W > 12 ? 2 : 3;
      const board = h('div', { class: 'mv board', role: 'grid', 'aria-label': 'Mijnenveld ' + W + ' bij ' + H, style: { gridTemplateColumns: `repeat(${W}, 1fr)`, gridTemplateRows: `repeat(${H}, 1fr)`, '--mv-gap': gap + 'px', '--mv-ar': W + ' / ' + H, '--mv-fs': (W > 12 ? 4.1 : W > 9 ? 5.2 : 6.4) + 'cqw', '--mv-r': (W > 12 ? 4 : 6) + 'px' } });
      const cells = ctx.range(total).map((i) => { const b = h('button', { 'aria-label': 'Dicht', dataset: { i } }); board.appendChild(b); return b; });
      const flagBtn = ctx.btn('Vlag', () => setFlagMode(!flagMode), '', 'flag');
      flagBtn.setAttribute('aria-pressed', 'false');
      const wrap = h('div', { class: 'mv-wrap', style: { '--mv-max': (W > 12 ? 600 : W > 9 ? 520 : 440) + 'px' } },
        board,
        h('div', { class: 'mv-tools' }, ctx.btn('Nieuw', () => ctx.restart(), 'ghost', 'restart'), flagBtn),
        h('div', { class: 'mv-hint' }, 'Lang drukken of rechtsklik zet een vlag'));

      function setFlagMode(v) { flagMode = v; flagBtn.classList.toggle('on', v); flagBtn.setAttribute('aria-pressed', String(v)); }

      function placeMines(safe) {
        const avoid = new Set([safe, ...nb(safe)]);
        let pool = ctx.range(total).filter((i) => !avoid.has(i));
        if (pool.length < M) pool = ctx.range(total).filter((i) => i !== safe);
        ctx.shuffle(pool).slice(0, M).forEach((i) => (mine[i] = 1));
        for (let i = 0; i < total; i++) num[i] = nb(i).reduce((s, j) => s + mine[j], 0);
        placed = true;
      }

      function paint(i) {
        const b = cells[i];
        if (open[i]) {
          b.className = 'open' + (num[i] ? ' n' + num[i] : '');
          b.textContent = num[i] ? String(num[i]) : '';
          b.setAttribute('aria-label', num[i] ? num[i] + ' mijnen in de buurt' : 'Leeg');
        } else if (flag[i]) {
          b.className = 'flag'; b.innerHTML = FLAG; b.setAttribute('aria-label', 'Vlag');
        } else { b.className = ''; b.textContent = ''; b.setAttribute('aria-label', 'Dicht'); }
        if (i === cur) b.classList.add('cur');
      }

      function reveal(i) {
        if (over || flag[i]) return;
        if (!placed) { placeMines(i); timer.start(); }
        if (open[i]) return chord(i);
        if (mine[i]) return lose(i);
        // flood fill
        const stack = [i];
        let n = 0;
        while (stack.length) {
          const k = stack.pop();
          if (open[k] || flag[k]) continue;
          open[k] = 1; opened++; n++;
          paint(k);
          if (n > 1) cells[k].style.animationDelay = Math.min(220, n * 4) + 'ms';
          if (!num[k]) for (const j of nb(k)) if (!open[j] && !mine[j]) stack.push(j);
        }
        ctx.tone(n > 1 ? 520 : 680, 0.04, 'sine', 0.03);
        checkWin();
      }

      function chord(i) {
        if (!num[i]) return;
        const around = nb(i);
        const f = around.filter((j) => flag[j]).length;
        const closed = around.filter((j) => !open[j] && !flag[j]);
        if (f !== num[i] || !closed.length) { if (closed.length) { cells[i].classList.remove('shake'); void cells[i].offsetWidth; cells[i].classList.add('shake'); } return; }
        const hit = closed.find((j) => mine[j]);
        if (hit != null) return lose(hit);
        closed.forEach((j) => { if (!open[j]) reveal(j); });
      }

      function toggleFlag(i) {
        if (over || open[i]) return;
        flag[i] ^= 1; flags += flag[i] ? 1 : -1;
        paint(i);
        bar.set('m', M - flags);
        ctx.vibrate(12); ctx.tone(flag[i] ? 900 : 600, 0.04, 'triangle', 0.03);
      }

      function checkWin() {
        if (over || opened !== total - M) return;
        over = true; timer.stop(); board.classList.add('won');
        for (let i = 0; i < total; i++) if (mine[i] && !flag[i]) { flag[i] = 1; paint(i); }
        bar.set('m', 0);
        const t = Math.max(1, timer.get());
        ctx.timeout(() => ctx.finish({ win: true, score: t, title: 'Veld geruimd', text: 'Alle mijnen ontweken op niveau ' + label.toLowerCase() + '.', stats: [['Tijd', ctx.fmtTime(t)], ['Veld', W + '×' + H], ['Mijnen', M]] }), 350);
      }

      function lose(i) {
        over = true; timer.stop();
        board.classList.add('lost');
        for (let k = 0; k < total; k++) {
          if (mine[k] && !flag[k]) { cells[k].className = 'mine'; cells[k].innerHTML = MINE; }
          else if (!mine[k] && flag[k]) cells[k].classList.add('wrong');
        }
        cells[i].className = 'boom'; cells[i].innerHTML = MINE;
        ctx.sfx.bad(); ctx.vibrate([30, 40, 30]);
        const left = total - M - opened;
        ctx.timeout(() => ctx.finish({ win: false, title: 'Boem', text: 'Je raakte een mijn. Nog ' + left + ' veilige vakjes te gaan.', stats: [['Tijd', ctx.fmtTime(timer.get())], ['Geopend', Math.round((opened / (total - M)) * 100) + '%']] }), 1100);
      }

      function act(i, asFlag) {
        if (asFlag) { if (!open[i]) toggleFlag(i); else chord(i); }
        else reveal(i);
      }

      // pointer: tik = openen (of vlag in vlagmodus), lang drukken = vlag
      let press = null, lastLong = 0;
      const idx = (e) => { const b = e.target.closest('.mv > button'); return b ? +b.dataset.i : -1; };
      ctx.on(board, 'pointerdown', (e) => {
        if (e.button !== 0 || over) return;
        const i = idx(e); if (i < 0) return;
        const p = { i, x: e.clientX, y: e.clientY, long: false };
        p.t = setTimeout(() => { p.long = true; lastLong = performance.now(); if (!open[i]) toggleFlag(i); else chord(i); }, 450);
        press = p;
      });
      const cancel = () => { if (press) clearTimeout(press.t); press = null; };
      ctx.on(board, 'pointermove', (e) => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) cancel(); });
      ctx.on(board, 'pointercancel', cancel);
      ctx.on(board, 'pointerleave', cancel);
      ctx.on(board, 'pointerup', (e) => {
        if (!press) return;
        const p = press; cancel();
        if (p.long || idx(e) !== p.i) return;
        setCur(-1);
        act(p.i, flagMode);
      });
      ctx.on(board, 'contextmenu', (e) => { e.preventDefault(); if (performance.now() - lastLong < 1000) return; cancel(); const i = idx(e); if (i >= 0) act(i, true); });
      ctx.cleanup(cancel);

      function setCur(i) { const old = cur; cur = i; if (old >= 0) paint(old); if (i >= 0) paint(i); }
      ctx.keys((e) => {
        const d = { ArrowUp: -W, ArrowDown: W, ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (d) {
          e.preventDefault();
          if (cur < 0) return setCur(((H / 2) | 0) * W + ((W / 2) | 0));
          const r = (cur / W) | 0, c = cur % W;
          const nr = e.key === 'ArrowUp' ? (r + H - 1) % H : e.key === 'ArrowDown' ? (r + 1) % H : r;
          const nc = e.key === 'ArrowLeft' ? (c + W - 1) % W : e.key === 'ArrowRight' ? (c + 1) % W : c;
          setCur(nr * W + nc);
        } else if ((e.key === ' ' || e.key === 'Enter') && cur >= 0) { e.preventDefault(); act(cur, flagMode); }
        else if ((e.key === 'f' || e.key === 'F') && cur >= 0) act(cur, true);
      });

      root.append(bar, h('div', { class: 'g-row' }, seg), wrap);
    },
  });
})();
