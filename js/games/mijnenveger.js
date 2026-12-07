(function () {
  const T = App.T;
  const LV = { easy: [9, 9, 10, T('Easy', 'Makkelijk')], normal: [12, 12, 24, T('Normal', 'Normaal')], hard: [16, 16, 48, T('Hard', 'Moeilijk')] };
  const INK = '#231F2A';
  const FLAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="11" cy="20.2" rx="6.2" ry="2" fill="#8A5A33" stroke="' + INK + '" stroke-width="1.4"/><path d="M8.6 20V4.2" stroke="' + INK + '" stroke-width="2.2" stroke-linecap="round"/><path d="M9.2 4.4h9.4l-2.5 3.6 2.5 3.6H9.2z" fill="#D6453D" stroke="' + INK + '" stroke-width="1.5" stroke-linejoin="round"/><path d="M10.8 6.2h3.2" stroke="#fff" stroke-width="1.3" stroke-linecap="round" opacity=".55"/></svg>';
  const MINE = '<svg viewBox="0 0 24 24" aria-hidden="true"><g stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round"><path d="M12 2.6v3.2M12 18.2v3.2M2.6 12h3.2M18.2 12h3.2M5.4 5.4l2.2 2.2M16.4 16.4l2.2 2.2M5.4 18.6l2.2-2.2M16.4 7.6l2.2-2.2"/></g><circle cx="12" cy="12" r="6.4" fill="#3B3546" stroke="' + INK + '" stroke-width="1.6"/><circle cx="9.8" cy="9.8" r="1.7" fill="#fff" opacity=".8"/></svg>';
  // Een paar grasplukjes op dichte vakjes (vaste spreiding, puur decoratief).
  const TUFT = "url(\"data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M8 17l-1.4-4M11 17l.2-5M14 17l1.6-4" stroke="#2F7140" stroke-width="1.6" stroke-linecap="round" fill="none"/></svg>') + "\")";

  const css = `
  .mv-wrap { width: min(100%, var(--mv-max)); display: flex; flex-direction: column; gap: 14px; align-items: center; }
  .mv-frame { width: 100%; padding: var(--mv-pad); border-radius: 12px; border: 2px solid var(--ill-ink); box-shadow: 0 4px 0 var(--ill-shadow);
    background-color: var(--p-wood-d);
    background-image: repeating-linear-gradient(90deg, rgba(255,255,255,.06) 0 3px, transparent 3px 11px, rgba(0,0,0,.07) 11px 13px, transparent 13px 22px); }
  .mv { display: grid; width: 100%; aspect-ratio: var(--mv-ar); gap: 0; border-radius: 6px; overflow: hidden; border: 2px solid var(--ill-ink); background: #6E4A2C; touch-action: manipulation; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; container-type: inline-size; }
  .mv > button { all: unset; box-sizing: border-box; display: grid; place-items: center; cursor: pointer; font-weight: 800; font-size: var(--mv-fs); line-height: 1; font-variant-numeric: tabular-nums; position: relative; min-width: 0; min-height: 0;
    background: #6DB255; box-shadow: inset 0 2px 0 rgba(255,255,255,.22), inset 0 -3px 0 rgba(20,60,30,.22); transition: background-color .12s, filter .12s; }
  .mv > button[data-k="1"] { background-color: #5FA34B; }
  .mv > button[data-g]:not(.open):not(.flag):not(.mine):not(.boom) { background-image: ${TUFT}; background-size: 70% 70%; background-repeat: no-repeat; background-position: var(--mv-gp, 50% 60%); }
  .mv:not(.lost):not(.won) > button:not(.open):hover { filter: brightness(1.1); }
  .mv > button:not(.open):active { filter: brightness(.95); }
  .mv > button:focus-visible, .mv > button.cur { outline: 2.5px solid var(--p-yellow); outline-offset: -3px; z-index: 1; }
  .mv > button.open, .mv > button.mine, .mv > button.wrong.open { background: #EBCF9C; box-shadow: inset 0 2px 0 rgba(110,74,44,.18); cursor: default; }
  .mv > button.open[data-k="1"], .mv > button.mine[data-k="1"] { background-color: #E2C38C; }
  .mv > button.open { animation: mvOpen .2s var(--ease) both; }
  .mv > button svg { width: 74%; height: 74%; overflow: visible; }
  .mv > button.flag svg { animation: pop .2s var(--ease); }
  .mv > button.open.shake { animation: shake .35s; }
  .mv > button.boom, .mv > button.boom:hover { background: #D6453D; box-shadow: inset 0 0 0 2px var(--ill-ink); filter: none; }
  .mv > button.boom svg { animation: mvBoom .45s var(--ease); }
  .mv > button.boom::before { content: ""; position: absolute; inset: 6%; background: #F2C641; clip-path: polygon(50% 0, 61% 30%, 95% 18%, 72% 45%, 100% 62%, 66% 66%, 72% 100%, 50% 76%, 26% 100%, 32% 68%, 0 64%, 28% 46%, 6% 16%, 39% 31%); }
  .mv > button.boom svg { position: relative; }
  .mv > button.wrong::after { content: ""; position: absolute; inset: 18%; background: linear-gradient(45deg, transparent 43%, var(--ill-ink) 43%, var(--ill-ink) 57%, transparent 57%), linear-gradient(-45deg, transparent 43%, var(--ill-ink) 43%, var(--ill-ink) 57%, transparent 57%); }
  .mv > button.n1 { color: #2F64B4; } .mv > button.n2 { color: #2E7D43; } .mv > button.n3 { color: #C2342C; }
  .mv > button.n4 { color: #5B3FA6; } .mv > button.n5 { color: #A8521A; } .mv > button.n6 { color: #1F7F7D; }
  .mv > button.n7 { color: #231F2A; } .mv > button.n8 { color: #6B6372; }
  .mv.lost > button:not(.open):not(.mine):not(.boom):not(.flag) { filter: saturate(.45) brightness(.92); }
  .mv.won > button.flag { animation: mvWave .5s var(--ease) both; }
  @keyframes mvOpen { from { transform: scale(.7); opacity: .3; } to { transform: none; opacity: 1; } }
  @keyframes mvBoom { 0% { transform: scale(.4); } 60% { transform: scale(1.25); } 100% { transform: scale(1); } }
  @keyframes mvWave { 0%, 100% { transform: none; } 50% { transform: translateY(-12%); } }
  .mv-tools { display: flex; gap: 8px; align-items: center; justify-content: space-between; width: 100%; }
  .mv-hint { font-size: 12.5px; color: var(--muted); text-align: center; }
  .mv > button.void, .mv > button.void:hover { background: transparent; box-shadow: none; cursor: default; pointer-events: none; filter: none;
    background-image: radial-gradient(circle at 50% 50%, rgba(0,0,0,.16) 0 18%, transparent 19%); }
  .mv-race { width: 100%; height: 12px; border-radius: 99px; background: var(--p-cream); border: 2px solid var(--ill-ink); overflow: hidden; box-shadow: 0 2px 0 var(--ill-shadow); }
  .mv-race i { display: block; height: 100%; background: var(--p-green); border-right: 2px solid var(--ill-ink); transition: width .25s linear;
    background-image: repeating-linear-gradient(-45deg, rgba(255,255,255,.28) 0 6px, transparent 6px 12px); }
  .mv-race.low i { background-color: var(--p-red); }
  `;

  // Varianten die solo kiesbaar zijn. De standaard telt niet mee in de recordsleutel, zodat oude records blijven gelden.
  const variant = (ctx, k, d, ok) => {
    const lk = ctx.session && ctx.session.options;
    if (lk && k in lk) return ctx.option(k, d);
    if (ctx.mode !== 'solo') return d;
    const v = ctx.setting(k, d);
    return v === d || (ok && !ok.includes(v)) ? d : ctx.option(k, d);
  };
  const variantSeg = (ctx, k, opts, d) => ctx.mode !== 'solo' ? null : ctx.seg(opts, (opts.find((o) => o[0] === ctx.setting(k, d)) || [d])[0], (nv) => { ctx.setSetting(k, nv); ctx.clearSave(); ctx.restart(); });

  const SHAPES = { rect: T('Rectangle', 'Rechthoek'), ruit: T('Diamond', 'Ruit'), kruis: T('Cross', 'Kruis'), donut: 'Donut', rooster: T('Grid', 'Rooster') };
  /** Vakjes die niet bestaan (1) voor een vorm. */
  function shapeMask(shape, W, H) {
    const m = new Uint8Array(W * H);
    const cr = (H - 1) / 2, cc = (W - 1) / 2;
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const i = r * W + c, dr = Math.abs(r - cr) / (H / 2), dc = Math.abs(c - cc) / (W / 2);
      if (shape === 'ruit' && dr + dc > 1.08) m[i] = 1;
      if (shape === 'kruis' && dr > 0.36 && dc > 0.36) m[i] = 1;
      if (shape === 'donut' && dr < 0.3 && dc < 0.3) m[i] = 1;
      if (shape === 'rooster' && r % 4 === 2 && c % 4 === 2 && r < H - 1 && c < W - 1) m[i] = 1;
    }
    return m;
  }
  const RACE = { easy: 60, normal: 150, hard: 330 };

  // Levels: vijf werelden met groeiende velden, meer mijnen, vormen en tijdraces. Altijd zonder gokken.
  const WORLDS = [[T('Meadow', 'Weiland'), 1], [T('Orchard', 'Boomgaard'), 13], [T('Dunes', 'Duinen'), 25], [T('Swamp', 'Moeras'), 37], [T('Volcano', 'Vulkaan'), 49]];
  function levelCfg(n) {
    const t = (n - 1) / 59;
    const size = Math.min(16, 8 + Math.round(t * 8 + (n % 3 === 0 ? 1 : 0)));
    const W = size, H = n % 4 === 2 && size > 9 ? size - 2 : size;
    const shapes = ['rect', 'rect', 'ruit', 'rect', 'kruis', 'rect', 'donut', 'rect', 'rooster'];
    const shape = n <= 12 ? 'rect' : n <= 24 ? ['rect', 'ruit', 'kruis'][n % 3] : shapes[n % shapes.length];
    const mask = shapeMask(shape, W, H);
    const cells = W * H - mask.reduce((a, b) => a + b, 0);
    const dens = 0.11 + t * 0.095 + (n % 5 === 0 ? 0.01 : 0);
    const mines = Math.max(6, Math.round(cells * dens));
    const safe = cells - mines;
    const race = n >= 25 && n % 4 === 1;
    const limit = race ? Math.ceil(safe * 1.1 / 5) * 5 : 0;
    const t3 = Math.ceil(safe * 0.45), t2 = Math.ceil(safe * 0.9);
    const word = shape === 'rect' ? T('the field', 'het veld') : T('the ' + SHAPES[shape].toLowerCase() + ' field', 'het ' + SHAPES[shape].toLowerCase() + 'veld');
    return {
      options: { level: 'custom', w: W, h: H, mines, shape, mode: race ? 'race' : 'nogok', limit },
      goal: race ? T('Clear ' + word + ' within ' + App.fmtTime(limit), 'Ruim ' + word + ' binnen ' + App.fmtTime(limit)) : T('Clear ' + word + ' (' + mines + ' mines)', 'Ruim ' + word + ' (' + mines + ' mijnen)'),
      stars: [99999, t2, t3],
    };
  }

  App.register({
    id: 'mijnenveger', name: T('Minesweeper', 'Mijnenveger'), cat: 'Logica',
    desc: T('Avoid the mines, using the numbers as clues.', 'Ontwijk de mijnen met de cijfers als aanwijzing.'),
    tags: 'minesweeper mijnen',
    daily: true,
    score: { unit: 'time', better: 'min' },
    icon: '<circle cx="12" cy="12" r="5"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    bestLabel: (rec) => { const v = rec.get('rec:level=normal', null) ?? rec.get('rec:level=easy', null); return v != null ? App.fmtTime(v) : null; },
    help: T(`<p>Open every square without a mine. A number tells you how many mines are in the eight squares around it. Your first square is always safe.</p>
      <h3>Controls</h3><ul>
      <li><b>Tap</b> or click to open a square.</li>
      <li><b>Long press</b>, <b>right-click</b> or the <b>Flag</b> button puts a flag on a suspected mine.</li>
      <li>Tap a number with as many flags around it to open the other neighbours in one go.</li>
      <li>Keyboard: arrows, Space or Enter to open, F for a flag.</li></ul>
      <h3>Variants</h3><ul>
      <li><b>No guessing</b>: the field can always be solved with logic, without guessing.</li>
      <li><b>Time race</b>: clear the field before the clock hits zero.</li>
      <li><b>Shape</b>: play on a diamond, cross, donut or grid instead of a rectangle.</li></ul>
      <h3>Levels</h3><p>Sixty levels in five worlds, from a small meadow to a volcano full of mines. Levels can always be solved without guessing. Finishing fast earns more stars.</p>`, `<p>Open alle vakjes zonder mijn. Een cijfer zegt hoeveel mijnen er in de acht vakjes eromheen liggen. Je eerste vakje is altijd veilig.</p>
      <h3>Bediening</h3><ul>
      <li><b>Tik</b> of klik om een vakje te openen.</li>
      <li><b>Lang drukken</b>, <b>rechtsklik</b> of de knop <b>Vlag</b> zet een vlag op een vermoedelijke mijn.</li>
      <li>Tik op een cijfer met evenveel vlaggen eromheen om de overige buren in één keer te openen.</li>
      <li>Toetsenbord: pijltjes, Spatie of Enter om te openen, F voor een vlag.</li></ul>
      <h3>Varianten</h3><ul>
      <li><b>Geen gok</b>: het veld is altijd op te lossen met logica, zonder te gokken.</li>
      <li><b>Tijdrace</b>: ruim het veld voordat de klok op nul staat.</li>
      <li><b>Vorm</b>: speel op een ruit, kruis, donut of rooster in plaats van een rechthoek.</li></ul>
      <h3>Levels</h3><p>Zestig levels in vijf werelden, van een klein weiland tot een vulkaan vol mijnen. Levels zijn altijd zonder gokken op te lossen. Snel klaar geeft meer sterren.</p>`),
    css,
    levels: { count: 60, get: levelCfg, worlds: WORLDS },
    achievements: [
      { id: 'snel', name: T('Lightning sweeper', 'Bliksemveger'), desc: T('Clear an easy field within 20 seconds.', 'Ruim een makkelijk veld binnen 20 seconden.'), icon: 'bolt', test: (e) => e.win && e.mode !== 'level' && e.options && e.options.level === 'easy' && e.score <= 20 },
      { id: 'hard', name: T('Mine master', 'Mijnenmeester'), desc: T('Clear a hard 16 by 16 field.', 'Ruim een moeilijk veld van 16 bij 16.'), icon: 'crown', test: (e) => e.win && e.options && e.options.level === 'hard' },
      { id: 'novlag', name: T('No flags', 'Zonder vlaggen'), desc: T('Clear a field with at least 20 mines without a single flag.', 'Ruim een veld met minstens 20 mijnen zonder één vlag.'), icon: 'flag', test: (e) => e.win && e.data && e.data.flags === 0 && e.data.mines >= 20 },
      { id: 'race', name: T('Against the clock', 'Tegen de klok'), desc: T('Win a time race.', 'Win een tijdrace.'), icon: 'clock', test: (e) => e.win && e.data && e.data.mode === 'race' },
      { id: 'vormen', name: T('Shape shifter', 'Vormvast'), desc: T('Clear a field in all four shapes.', 'Ruim een veld in alle vier de vormen.'), icon: 'star', test: () => App.records('mijnenveger').get('stat:shapes', []).length >= 4 },
      { id: 'logica', name: T('No gambler', 'Geen gokker'), desc: T('Clear 10 fields without guessing.', 'Ruim 10 velden zonder gokken.'), icon: 'bulb', test: () => App.records('mijnenveger').get('stat:nogok', 0) >= 10 },
      { id: 'duizend', name: T('Spring clean', 'Grote schoonmaak'), desc: T('Open 5,000 safe squares in total.', 'Open in totaal 5000 veilige vakjes.'), icon: 'medal', test: () => App.records('mijnenveger').get('stat:opened', 0) >= 5000 },
    ],
    mount(root, ctx) {
      const { h } = ctx;
      const lvOpt = ctx.option('level', 'easy');
      const custom = lvOpt === 'custom' && ctx.mode === 'level';
      const level = custom ? 'custom' : LV[lvOpt] ? lvOpt : 'easy';
      const shape = custom ? ctx.option('shape', 'rect') : variant(ctx, 'shape', 'rect', Object.keys(SHAPES));
      const mode = custom ? ctx.option('mode', 'nogok') : variant(ctx, 'mode', 'classic', ['classic', 'nogok', 'race']);
      const W = custom ? ctx.option('w', 9) : LV[level][0], H = custom ? ctx.option('h', 9) : LV[level][1];
      const total = W * H;
      const hole = shapeMask(shape, W, H);
      const holes = hole.reduce((a, b) => a + b, 0);
      const M = custom ? ctx.option('mines', 10) : Math.max(4, Math.round(LV[level][2] * (total - holes) / total));
      const label = custom ? 'level ' + ctx.session.level : LV[level][3];
      const safeTotal = total - holes - M;
      const fair = mode === 'nogok' || custom;
      const limit = mode === 'race' ? (custom ? ctx.option('limit', 120) : RACE[level]) : 0;
      const mine = new Uint8Array(total), open = new Uint8Array(total), flag = new Uint8Array(total), num = new Uint8Array(total);
      let placed = false, over = false, flagMode = false, opened = 0, flags = 0, cur = -1;

      const nb = (i) => {
        const r = (i / W) | 0, c = i % W, out = [];
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const rr = r + dr, cc = c + dc;
          if (rr >= 0 && rr < H && cc >= 0 && cc < W && !hole[rr * W + cc]) out.push(rr * W + cc);
        }
        return out;
      };

      const bar = ctx.bar([{ key: 'm', label: T('Mines', 'Mijnen'), value: M, hl: true }, { key: 't', label: limit ? T('Left', 'Over') : T('Time', 'Tijd'), value: limit ? ctx.fmtTime(limit) : '0:00' }, { key: 'lv', label: T('Field', 'Veld'), value: W + '×' + H }]);
      const raceEl = limit ? h('div', { class: 'mv-race' }, h('i', { style: { width: '100%' } })) : null;
      const timer = ctx.timer((s) => {
        if (!limit) return bar.set('t', ctx.fmtTime(s));
        const left = Math.max(0, limit - s);
        bar.set('t', ctx.fmtTime(left));
        raceEl.firstChild.style.width = (left / limit) * 100 + '%';
        raceEl.classList.toggle('low', left <= 10);
        if (left <= 0 && !over) timeUp();
      });
      const seg = custom ? null : ctx.optionSeg('level', [['easy', T('Easy', 'Makkelijk')], ['normal', T('Normal', 'Normaal')], ['hard', T('Hard', 'Moeilijk')]], 'easy');
      const modeSeg = variantSeg(ctx, 'mode', [['classic', T('Classic', 'Klassiek')], ['nogok', T('No guessing', 'Geen gok')], ['race', T('Time race', 'Tijdrace')]], 'classic');
      const shapeSeg = variantSeg(ctx, 'shape', Object.entries(SHAPES), 'rect');
            const board = h('div', { class: 'mv board', role: 'grid', 'aria-label': T('Minefield ' + W + ' by ' + H, 'Mijnenveld ' + W + ' bij ' + H), style: { gridTemplateColumns: `repeat(${W}, 1fr)`, gridTemplateRows: `repeat(${H}, 1fr)`, '--mv-ar': W + ' / ' + H, '--mv-fs': (W > 12 ? 4.4 : W > 9 ? 5.6 : 7) + 'cqw' } });
      const cells = ctx.range(total).map((i) => {
        const r = (i / W) | 0, c = i % W, ds = { i, k: (r + c) % 2 };
        if ((r * r * 5 + c * c * 3 + r * c * 7 + c) % 7 === 0) ds.g = 1;
        if (hole[i]) { const v = h('button', { class: 'void', tabindex: '-1', 'aria-hidden': 'true', dataset: { i } }); board.appendChild(v); return v; }
        const b = h('button', { 'aria-label': T('Closed', 'Dicht'), dataset: ds });
        if (ds.g) b.style.setProperty('--mv-gp', (30 + (r * 17 + c * 29) % 40) + '% ' + (40 + (r * 11 + c * 5) % 30) + '%');
        board.appendChild(b); return b;
      });
      const flagBtn = ctx.btn(T('Flag', 'Vlag'), () => setFlagMode(!flagMode), '', 'flag');
      flagBtn.setAttribute('aria-pressed', 'false');
      const wrap = h('div', { class: 'mv-wrap', style: { '--mv-max': (W > 12 ? 600 : W > 9 ? 520 : 440) + 'px', '--mv-pad': (W > 12 ? 7 : 10) + 'px' } },
        raceEl,
        h('div', { class: 'mv-frame' }, board),
        h('div', { class: 'mv-tools' }, ctx.btn(T('New', 'Nieuw'), () => ctx.restart(), 'ghost', 'restart'), flagBtn),
        h('div', { class: 'mv-hint' }, T('Long press or right-click to place a flag', 'Lang drukken of rechtsklik zet een vlag')));

      function setFlagMode(v) { flagMode = v; flagBtn.classList.toggle('on', v); flagBtn.setAttribute('aria-pressed', String(v)); }

      function placeOnce(safe) {
        mine.fill(0);
        const avoid = new Set([safe, ...nb(safe)]);
        let pool = ctx.range(total).filter((i) => !avoid.has(i) && !hole[i]);
        if (pool.length < M) pool = ctx.range(total).filter((i) => i !== safe && !hole[i]);
        ctx.shuffle(pool).slice(0, M).forEach((i) => (mine[i] = 1));
        for (let i = 0; i < total; i++) num[i] = hole[i] ? 0 : nb(i).reduce((s, j) => s + mine[j], 0);
      }
      function placeMines(safe) {
        placeOnce(safe);
        if (fair) {
          for (let k = 0; k < 300 && !solvable(safe); k++) placeOnce(safe);
        }
        placed = true;
      }
      // Lost het veld op met alleen logica (enkelvoudige regels en deelverzamelingen) vanaf het eerste vakje.
      function solvable(start) {
        const st = new Uint8Array(total); // 0 onbekend, 1 open, 2 mijn
        let known = 0;
        const openAt = (k0) => {
          const stack = [k0];
          while (stack.length) {
            const k = stack.pop();
            if (st[k]) continue;
            st[k] = 1; known++;
            if (!num[k]) for (const j of nb(k)) if (!st[j]) stack.push(j);
          }
        };
        openAt(start);
        const nbs = ctx.range(total).map((i) => (hole[i] ? [] : nb(i)));
        let changed = true;
        while (changed && known < safeTotal) {
          changed = false;
          const front = [];
          for (let i = 0; i < total; i++) {
            if (st[i] !== 1 || !num[i]) continue;
            const U = nbs[i].filter((j) => !st[j]);
            if (!U.length) continue;
            const rem = num[i] - nbs[i].filter((j) => st[j] === 2).length;
            if (rem === 0) { U.forEach((j) => { if (!st[j]) { openAt(j); changed = true; } }); }
            else if (rem === U.length) { U.forEach((j) => { st[j] = 2; }); changed = true; }
            else front.push([i, U, rem]);
          }
          if (changed) continue;
          for (let a = 0; a < front.length && !changed; a++) {
            const [ia, Ua, ra] = front[a], sa = new Set(Ua);
            for (let b = 0; b < front.length; b++) {
              if (a === b) continue;
              const [ib, Ub, rb] = front[b];
              if (Math.abs(((ia / W) | 0) - ((ib / W) | 0)) > 2 || Math.abs((ia % W) - (ib % W)) > 2) continue;
              if (!Ua.every((j) => Ub.includes(j))) continue;
              const diff = Ub.filter((j) => !sa.has(j));
              if (!diff.length) continue;
              if (rb - ra === 0) { diff.forEach((j) => { if (!st[j]) openAt(j); }); changed = true; break; }
              if (rb - ra === diff.length) { diff.forEach((j) => { st[j] = 2; }); changed = true; break; }
            }
          }
        }
        return known >= safeTotal;
      }

      function paint(i) {
        const b = cells[i];
        if (hole[i]) { b.className = 'void' + (i === cur ? ' cur' : ''); return; }
        if (open[i]) {
          b.className = 'open' + (num[i] ? ' n' + num[i] : '');
          b.textContent = num[i] ? String(num[i]) : '';
          b.setAttribute('aria-label', num[i] ? T(num[i] + (num[i] === 1 ? ' mine nearby' : ' mines nearby'), num[i] + ' mijnen in de buurt') : T('Empty', 'Leeg'));
        } else if (flag[i]) {
          b.className = 'flag'; b.innerHTML = FLAG; b.setAttribute('aria-label', T('Flag', 'Vlag'));
        } else { b.className = ''; b.textContent = ''; b.setAttribute('aria-label', T('Closed', 'Dicht')); }
        if (i === cur) b.classList.add('cur');
      }

      function reveal(i) {
        if (over || flag[i] || hole[i]) return;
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
        if (over || open[i] || hole[i]) return;
        flag[i] ^= 1; flags += flag[i] ? 1 : -1; if (flag[i]) flagsUsed++;
        paint(i);
        bar.set('m', M - flags);
        ctx.vibrate(12); ctx.tone(flag[i] ? 900 : 600, 0.04, 'triangle', 0.03);
      }

      let flagsUsed = 0;
      function countOpened() { ctx.setStat('opened', ctx.stat('opened', 0) + opened); }
      function checkWin() {
        if (over || opened !== safeTotal) return;
        over = true; timer.stop(); board.classList.add('won');
        for (let i = 0; i < total; i++) if (mine[i] && !flag[i]) { flag[i] = 1; paint(i); }
        bar.set('m', 0);
        const t = Math.max(1, timer.get());
        countOpened();
        const sh = ctx.stat('shapes', []);
        if (shape !== 'rect' && !sh.includes(shape)) ctx.setStat('shapes', sh.concat(shape));
        if (fair) ctx.setStat('nogok', ctx.stat('nogok', 0) + 1);
        const where = custom ? label : T(label, 'niveau ' + label.toLowerCase());
        ctx.timeout(() => ctx.finish({ win: true, score: t, title: T('Field cleared', 'Veld geruimd'), text: T('All mines avoided on ' + where + (shape !== 'rect' ? ', on a ' + SHAPES[shape].toLowerCase() : '') + '.', 'Alle mijnen ontweken in ' + where + (shape !== 'rect' ? ', op een ' + SHAPES[shape].toLowerCase() : '') + '.'), data: { flags: flagsUsed, mines: M, mode, shape }, stats: [[T('Time', 'Tijd'), ctx.fmtTime(t)], [T('Field', 'Veld'), W + '×' + H], [T('Mines', 'Mijnen'), M]] }), 350);
      }
      function timeUp() {
        over = true; timer.stop(); board.classList.add('lost');
        for (let k = 0; k < total; k++) if (mine[k] && !flag[k]) { cells[k].className = 'mine'; cells[k].innerHTML = MINE; }
        ctx.sfx.bad(); ctx.vibrate([30, 40, 30]);
        countOpened();
        ctx.timeout(() => ctx.finish({ win: false, title: T("Time's up", 'Tijd is om'), text: T((safeTotal - opened) + ' safe squares to go.', 'Nog ' + (safeTotal - opened) + ' veilige vakjes te gaan.'), data: { mode, shape }, stats: [[T('Opened', 'Geopend'), Math.round((opened / safeTotal) * 100) + '%']] }), 900);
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
        const left = safeTotal - opened;
        countOpened();
        ctx.timeout(() => ctx.finish({ win: false, title: T('Boom', 'Boem'), text: T('You hit a mine. ' + left + (left === 1 ? ' safe square to go.' : ' safe squares to go.'), 'Je raakte een mijn. Nog ' + left + ' veilige vakjes te gaan.'), data: { mode, shape }, stats: [[T('Time', 'Tijd'), ctx.fmtTime(timer.get())], [T('Opened', 'Geopend'), Math.round((opened / safeTotal) * 100) + '%']] }), 1100);
      }

      function act(i, asFlag) {
        if (hole[i]) return;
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

      root.append(...[bar, seg || modeSeg ? h('div', { class: 'g-row' }, seg, modeSeg) : null, shapeSeg ? h('div', { class: 'g-row' }, shapeSeg) : null, wrap].filter(Boolean));
    },
  });
})();
