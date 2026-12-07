(function () {
  const THEMES = {"Dieren": "hond kat paard koe schaap geit varken kip eend gans muis rat konijn haas vos wolf beer leeuw tijger zebra giraffe olifant aap egel uil mol das otter zalm haai walvis dolfijn kikker slang", "Fruit": "appel peer banaan kiwi mango druif citroen limoen meloen ananas pruim perzik kers aardbei framboos braam bes vijg dadel papaja lychee abrikoos mandarijn kokosnoot grapefruit", "Beroepen": "bakker slager kapper dokter leraar piloot boer visser kok ober schilder smid tuinman notaris rechter advocaat zanger acteur danser agent soldaat koster dominee monteur", "Landen": "spanje frankrijk duitsland polen zweden noorwegen finland ierland portugal turkije egypte marokko china japan india peru chili cuba canada mexico rusland kenia", "Sport": "voetbal hockey tennis golf judo karate boksen zwemmen roeien zeilen surfen turnen rugby honkbal korfbal handbal darten biljart schaken atletiek wielrennen polo squash", "Keuken": "pan pot mes vork lepel bord kom kopje schaal oven fornuis zeef garde rasp kurk kraan aanrecht koelkast pollepel trechter deegrol schort mixer theedoek", "Muziek": "piano gitaar viool cello harp fluit trommel drum bas orgel tuba hoorn banjo koor zang noot ritme maat akkoord melodie refrein concert dirigent opera trompet", "Natuur": "bos boom blad tak wortel bloem gras mos heide duin strand zee rivier beek meer berg heuvel dal rots grot wolk regen wind zon maan ster vulkaan", "Vervoer": "auto bus tram trein metro fiets step boot schip kano jacht pont taxi vrachtwagen tractor scooter brommer vliegtuig raket ballon zeppelin kar slee camper", "Kleding": "jas broek rok jurk trui vest blouse sok schoen laars sandaal pet hoed muts sjaal das riem pyjama badpak shirt colbert handschoen overall poncho", "Kleuren": "rood geel blauw groen oranje paars roze bruin zwart wit grijs beige goud zilver brons turquoise indigo violet magenta karmijn oker olijf azuur zalm", "Lichaam": "hoofd haar oog oor neus mond tand tong kin nek arm hand vinger duim buik rug been knie voet teen hiel hart long maag lever nier"};
  // Opvulletters met ongeveer Nederlandse letterfrequenties.
  const FILL = 'eeeeeeeeeennnnnnaaaaaatttttiiiiirrrrroooooddddsssslllggggkkkvvhhhmmmuuubbppwwjjzzcfy';
  const DIRS = { e: [0, 1], s: [1, 0], se: [1, 1], ne: [-1, 1], w: [0, -1], n: [-1, 0], nw: [-1, -1], sw: [1, -1] };
  const SETS = { 8: ['e', 's', 'se', 'ne'], 10: ['e', 's', 'se', 'ne', 'w', 'n'], 12: Object.keys(DIRS) };
  const COUNT = { 8: 8, 10: 10, 12: 12 };
  // Markeerstiftkleuren (helder, half doorzichtig op papier).
  const HUES = ['#F2D33A', '#7FD37A', '#FF8FB8', '#7DB8F5', '#FFA65A', '#5FD6CF', '#B79BF2', '#C9E25A', '#F57D6E', '#8CC8FF', '#F7B3E0', '#A6E3B0'];

  function build(n, theme, ctx) {
    const dirs = SETS[n];
    for (let attempt = 0; attempt < 40; attempt++) {
      const grid = Array(n * n).fill('');
      const cand = ctx.shuffle(THEMES[theme].split(' ').filter((w) => w.length <= n && w.length >= 3));
      const placed = [];
      // langere woorden eerst plaatsen
      const pick = cand.slice(0, Math.min(cand.length, COUNT[n] + 6)).sort((a, b) => b.length - a.length);
      for (const w of pick) {
        if (placed.length >= COUNT[n]) break;
        const opts = [];
        for (const d of dirs) {
          const [dr, dc] = DIRS[d];
          for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
            const er = r + dr * (w.length - 1), ec = c + dc * (w.length - 1);
            if (er < 0 || er >= n || ec < 0 || ec >= n) continue;
            let ok = true, overlap = 0;
            for (let k = 0; k < w.length; k++) { const ch = grid[(r + dr * k) * n + c + dc * k]; if (ch && ch !== w[k]) { ok = false; break; } if (ch) overlap++; }
            if (ok && overlap < w.length) opts.push([r, c, dr, dc, overlap]);
          }
        }
        if (!opts.length) continue;
        // lichte voorkeur voor kruisingen
        const withX = opts.filter((o) => o[4] > 0);
        const o = withX.length && ctx.rand(3) === 0 ? ctx.pick(withX) : ctx.pick(opts);
        const cells = [];
        for (let k = 0; k < w.length; k++) { const i = (o[0] + o[2] * k) * n + o[1] + o[3] * k; grid[i] = w[k]; cells.push(i); }
        placed.push({ w, cells });
      }
      if (placed.length < COUNT[n]) continue;
      for (let i = 0; i < grid.length; i++) if (!grid[i]) grid[i] = ctx.pick(FILL.split(''));
      // geen woorden die per ongeluk twee keer voorkomen
      const str = (cells) => cells.map((i) => grid[i]).join('');
      let dup = false;
      for (const p of placed) { let hits = 0; scan(n, (cells) => { const s = str(cells); if (s === p.w) hits++; }, p.w.length); if (hits > (p.w === p.w.split('').reverse().join('') ? 2 : 1)) { dup = true; break; } }
      if (dup) continue;
      return { grid, words: placed.sort((a, b) => a.w.localeCompare(b.w)) };
    }
    return null;
  }
  function scan(n, fn, len) {
    for (const d in DIRS) {
      const [dr, dc] = DIRS[d];
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        const er = r + dr * (len - 1), ec = c + dc * (len - 1);
        if (er < 0 || er >= n || ec < 0 || ec >= n) continue;
        const cells = []; for (let k = 0; k < len; k++) cells.push((r + dr * k) * n + c + dc * k);
        fn(cells);
      }
    }
  }

  const css = `
  .wz-head { display: flex; align-items: baseline; gap: 8px; }
  .wz-head b { font-size: 18px; letter-spacing: -.02em; }
  .wz-head span { color: var(--muted); font-size: 13px; }
  .wz-grid { position: relative; width: min(100%, 480px); aspect-ratio: 1; border: 2px solid var(--ill-ink); border-radius: 6px; box-shadow: 0 4px 0 var(--ill-shadow); touch-action: none; padding: 8px; margin-top: 6px;
    background-color: var(--p-paper);
    background-image: linear-gradient(rgba(58,120,201,.10) 1px, transparent 1px), linear-gradient(90deg, rgba(58,120,201,.10) 1px, transparent 1px);
    background-size: calc((100% - 16px) / var(--wz-n)) calc((100% - 16px) / var(--wz-n)); background-position: 8px 8px; }
  [data-theme="dark"] .wz-grid { box-shadow: 0 4px 0 rgba(0,0,0,.55); }
  .wz-grid::before { content: ""; position: absolute; z-index: 3; top: -12px; left: 50%; width: 96px; height: 22px; transform: translateX(-50%) rotate(-2.5deg); background: rgba(242,198,65,.72); border-left: 2px dotted rgba(255,255,255,.6); border-right: 2px dotted rgba(255,255,255,.6); pointer-events: none; }
  .wz-cells { position: relative; display: grid; grid-template-rows: repeat(var(--wz-n), minmax(0, 1fr)); width: 100%; height: 100%; z-index: 1; line-height: 1; }
  .wz-cells div { display: grid; place-items: center; font-weight: 700; text-transform: uppercase; color: #2A2533; font-size: var(--wz-fs); transition: color .15s, transform .15s; }
  .wz-cells div.sel { color: #C2342C; transform: scale(1.12); }
  .wz-cells div.tap { color: #C2342C; box-shadow: inset 0 0 0 2px #C2342C; border-radius: 50%; }
  .wz-svg { position: absolute; inset: 8px; width: calc(100% - 16px); height: calc(100% - 16px); pointer-events: none; }
  .wz-svg line { stroke-linecap: round; }
  .wz-svg .found { opacity: .62; mix-blend-mode: multiply; }
  .wz-svg .drag { stroke: #F2D33A; opacity: .55; mix-blend-mode: multiply; }
  .wz-svg .found.new { animation: wz-in .4s var(--ease); }
  @keyframes wz-in { from { opacity: 0; stroke-dasharray: 0 40; } to { stroke-dasharray: 40 0; } }
  .wz-list { display: flex; flex-wrap: wrap; gap: 7px; justify-content: center; width: min(100%, 520px); }
  .wz-list span { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 5px; border: 2px solid var(--ill-ink); background: var(--p-paper); box-shadow: 0 2px 0 var(--ill-shadow); color: #2A2533; font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; transition: all .2s; }
  .wz-list span i { width: 9px; height: 9px; border-radius: 50%; border: 1.5px solid var(--ill-ink); background: transparent; }
  .wz-list span.done { color: #6B6372; text-decoration: line-through 2px; text-decoration-color: #231F2A; box-shadow: none; transform: translateY(2px); }
  `;

  App.register({
    id: 'woordzoeker', name: 'Woordzoeker', cat: 'Woord',
    desc: 'Vind alle verstopte woorden rond een thema.',
    tags: 'woordzoeker zoekwoorden puzzel thema',
    daily: true,
    score: { unit: 'time', better: 'min' },
    icon: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M7.5 8.5l9 7" stroke-width="3.2" opacity=".35"/><path d="M8 13h.01M12 8h.01M16 12h.01M12 16h.01"/>',
    bestLabel: (s) => { const v = s.get('best:10', null); return v != null ? App.fmtTime(v) : null; },
    help: `<p>Zoek alle woorden uit de lijst in het raster. Woorden staan horizontaal, verticaal of schuin, en bij grotere rasters ook achterstevoren.</p>
      <ul><li><b>Sleep</b> over de letters van het eerste tot het laatste teken van een woord.</li><li>Of <b>tik</b> op de eerste letter en daarna op de laatste.</li>
      <li>Je tijd telt: vind alles zo snel mogelijk.</li></ul>`,
    css,
    mount(root, ctx) {
      const { h } = ctx;
      const n = ctx.option('size', 10);
      const themeNames = Object.keys(THEMES);
      let theme = ctx.pick(themeNames), data = build(n, theme, ctx);
      for (let k = 0; !data && k < themeNames.length; k++) { theme = themeNames[k]; data = build(n, theme, ctx); }
      const { grid, words } = data;
      words.forEach((w, i) => { w.hue = HUES[i % HUES.length]; });
      const found = new Set();
      let done = false;

      const seg = ctx.optionSeg('size', [[8, '8 × 8'], [10, '10 × 10'], [12, '12 × 12']], 10);
      const bar = ctx.bar([{ key: 't', label: 'Tijd', value: '0:00' }, { key: 'f', label: 'Gevonden', value: '0 / ' + words.length, hl: true }]);
      const timer = ctx.timer((s) => bar.set('t', ctx.fmtTime(s)));
      const head = h('div', { class: 'wz-head' }, h('span', null, 'Thema'), h('b', null, theme));
      const cellsEl = h('div', { class: 'wz-cells', style: { gridTemplateColumns: `repeat(${n}, 1fr)`, '--wz-fs': `clamp(14px, ${(68 / n).toFixed(1)}vw, ${Math.round(250 / n)}px)` } });
      const cells = grid.map((ch) => { const d = h('div', null, ch); cellsEl.appendChild(d); return d; });
      const svg = ctx.svg('', 'wz-svg', `0 0 ${n} ${n}`);
      svg.setAttribute('stroke-width', '0.8');
      const dragLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      dragLine.setAttribute('class', 'drag'); dragLine.style.display = 'none';
      svg.appendChild(dragLine);
      const gridEl = h('div', { class: 'wz-grid board', style: { '--wz-n': n } }, svg, cellsEl);
      const list = h('div', { class: 'wz-list' }, words.map((w) => (w.el = h('span', null, h('i'), w.w))));

      const rc = (i) => [(i / n) | 0, i % n];
      function cellAt(e) {
        const r = cellsEl.getBoundingClientRect();
        const c = Math.floor(((e.clientX - r.left) / r.width) * n), ro = Math.floor(((e.clientY - r.top) / r.height) * n);
        return { r: Math.max(0, Math.min(n - 1, ro)), c: Math.max(0, Math.min(n - 1, c)), fr: ((e.clientY - r.top) / r.height) * n - 0.5, fc: ((e.clientX - r.left) / r.width) * n - 0.5 };
      }
      // Pad van start naar een punt, gesnapt op 8 richtingen.
      function path(start, p) {
        const [r0, c0] = rc(start);
        const dr = p.fr - r0, dc = p.fc - c0;
        const len = Math.round(Math.max(Math.abs(dr), Math.abs(dc)));
        if (!len) return [start];
        const ang = Math.atan2(dr, dc), step = Math.round(ang / (Math.PI / 4));
        const sr = Math.round(Math.sin(step * Math.PI / 4)), sc = Math.round(Math.cos(step * Math.PI / 4));
        const diag = sr && sc;
        let L = diag ? Math.round(Math.max(Math.abs(dr), Math.abs(dc))) : len;
        const out = [start];
        for (let k = 1; k <= L; k++) { const r = r0 + sr * k, c = c0 + sc * k; if (r < 0 || r >= n || c < 0 || c >= n) break; out.push(r * n + c); }
        return out;
      }
      function showDrag(p) {
        cells.forEach((d) => d.classList.remove('sel'));
        if (!p || p.length < 1) { dragLine.style.display = 'none'; return; }
        p.forEach((i) => cells[i].classList.add('sel'));
        const [a, b] = [rc(p[0]), rc(p[p.length - 1])];
        dragLine.setAttribute('x1', a[1] + 0.5); dragLine.setAttribute('y1', a[0] + 0.5); dragLine.setAttribute('x2', b[1] + 0.5); dragLine.setAttribute('y2', b[0] + 0.5);
        dragLine.style.display = '';
      }
      function addLine(w, fresh) {
        const [a, b] = [rc(w.cells[0]), rc(w.cells[w.cells.length - 1])];
        const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        l.setAttribute('class', 'found' + (fresh ? ' new' : ''));
        l.setAttribute('x1', a[1] + 0.5); l.setAttribute('y1', a[0] + 0.5); l.setAttribute('x2', b[1] + 0.5); l.setAttribute('y2', b[0] + 0.5);
        l.style.stroke = w.hue;
        svg.insertBefore(l, dragLine);
      }
      function check(p) {
        if (p.length < 2) return false;
        const key = p.join(','), rev = p.slice().reverse().join(',');
        const s = p.map((i) => grid[i]).join(''), sr = s.split('').reverse().join('');
        const w = words.find((x) => !found.has(x.w) && (x.cells.join(',') === key || x.cells.join(',') === rev || x.w === s || x.w === sr));
        if (!w) return false;
        if (w.w === s || w.w === sr) w.cells = w.w === s ? p : p.slice().reverse();
        found.add(w.w);
        addLine(w, true);
        w.el.classList.add('done'); w.el.firstChild.style.background = w.hue; w.el.style.background = `color-mix(in srgb, ${w.hue} 55%, var(--p-paper))`;
        bar.set('f', found.size + ' / ' + words.length);
        ctx.sfx.good(); ctx.vibrate(10);
        if (found.size === words.length) win();
        return true;
      }
      function win() {
        done = true; timer.stop();
        const t = timer.get(), nb = ctx.best(n) != null & ctx.setBest(n, t, 'min');
        ctx.setStat('wins', ctx.stat('wins', 0) + 1);
        ctx.timeout(() => ctx.finish({ win: true, score: t, title: 'Alles gevonden', text: 'Thema: ' + theme.toLowerCase() + '.', stats: [['Tijd', ctx.fmtTime(t), nb], ['Woorden', words.length], ['Raster', n + ' × ' + n]] }), 500);
      }

      let start = -1, cur = null, moved = false, tapStart = -1, pid = null;
      ctx.on(gridEl, 'pointerdown', (e) => {
        if (done || pid != null) return;
        e.preventDefault();
        pid = e.pointerId; gridEl.setPointerCapture(e.pointerId);
        const p = cellAt(e); start = p.r * n + p.c; moved = false;
        if (!timer.running) timer.start();
        cur = [start]; showDrag(tapStart >= 0 ? null : cur);
      });
      ctx.on(gridEl, 'pointermove', (e) => {
        if (e.pointerId !== pid || start < 0) return;
        const p = cellAt(e);
        if (p.r * n + p.c !== start) moved = true;
        if (!moved) return;
        if (tapStart >= 0) { cells[tapStart].classList.remove('tap'); tapStart = -1; }
        cur = path(start, p); showDrag(cur);
      });
      const up = (e) => {
        if (e.pointerId !== pid) return;
        pid = null;
        if (start < 0) return;
        if (!moved) {
          // tikmodus: eerste tik = begin, tweede tik = eind
          if (tapStart < 0) { tapStart = start; cells[start].classList.add('tap'); showDrag(null); ctx.sfx.tap(); }
          else {
            const [r0, c0] = rc(tapStart), [r1, c1] = rc(start);
            cells[tapStart].classList.remove('tap');
            const dr = r1 - r0, dc = c1 - c0;
            if ((dr === 0 || dc === 0 || Math.abs(dr) === Math.abs(dc)) && start !== tapStart) {
              const p = path(tapStart, { fr: r1, fc: c1 });
              if (!check(p)) { ctx.sfx.soft(); }
            }
            tapStart = -1; showDrag(null);
          }
        } else {
          if (!check(cur || [])) { if (cur && cur.length > 1) ctx.sfx.soft(); }
          showDrag(null);
        }
        start = -1; cur = null;
      };
      ctx.on(gridEl, 'pointerup', up);
      ctx.on(gridEl, 'pointercancel', (e) => { if (e.pointerId !== pid) return; pid = null; start = -1; cur = null; showDrag(null); });

      root.append(h('div', { class: 'g-row' }, seg), bar, head, gridEl, list);
      timer.start();
    },
  });
})();
