(function () {
  const T = App.T;
  const css = `
  .sn-wrap { max-width: 460px; padding: 9px; border: 2px solid var(--ill-ink); border-radius: 16px; box-shadow: 0 4px 0 var(--sn-sh);
    background: repeating-linear-gradient(92deg, transparent 0 7px, rgba(120, 72, 30, .14) 7px 9px, transparent 9px 17px), var(--p-wood); --sn-sh: var(--ill-shadow); }
  .sn-wrap.sn-open { background: repeating-linear-gradient(45deg, var(--p-felt) 0 8px, var(--p-felt-d) 8px 16px); }
  [data-theme="dark"] .sn-wrap { --sn-sh: rgba(0, 0, 0, .6); }
  .sn-wrap canvas { border: 2px solid var(--ill-ink); border-radius: 8px; }
  .sn-wrap .overlay { inset: 9px; border-radius: 8px; background: rgba(35, 31, 42, .28); backdrop-filter: none; }
  .sn-wrap .overlay > div { background: var(--p-paper); color: var(--ill-ink); border: 2px solid var(--ill-ink); border-radius: 14px; padding: 14px 22px; box-shadow: 0 4px 0 rgba(0, 0, 0, .35); animation: pop .3s; }
  .sn-wrap .overlay p { color: #5b5560; }
  .sn-pad { display: grid; grid-template-columns: repeat(3, 58px); grid-template-rows: repeat(2, 50px); gap: 8px; justify-content: center; --sn-sh: var(--ill-shadow); }
  [data-theme="dark"] .sn-pad { --sn-sh: rgba(0, 0, 0, .6); }
  .sn-pad button { border: 2px solid var(--ill-ink); background: var(--p-cream); border-radius: 12px; color: var(--ill-ink); display: grid; place-items: center; cursor: pointer; touch-action: none; box-shadow: 0 4px 0 var(--sn-sh), inset 0 -3px 0 rgba(168, 116, 63, .35); transition: transform .06s, box-shadow .06s; }
  .sn-pad button:active { transform: translateY(3px); box-shadow: 0 1px 0 var(--sn-sh), inset 0 -2px 0 rgba(168, 116, 63, .35); }
  .sn-pad button svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
  .sn-pad .up { grid-column: 2; grid-row: 1; }
  .sn-pad .left { grid-column: 1; grid-row: 2; }
  .sn-pad .down { grid-column: 2; grid-row: 2; }
  .sn-pad .right { grid-column: 3; grid-row: 2; }
  .sn-hint { font-size: 13px; color: var(--muted); text-align: center; }
  .sn-opts { flex-wrap: wrap; justify-content: center; gap: 8px; }
  `;
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
  const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };

  /* Mazes on the 17×17 field. Row 8 left of the centre stays clear: that is where the snake starts. */
  const N17 = 17, MID = 8;
  const MAZES = {
    pillars: (x, y) => x % 4 === 2 && y % 4 === 2,
    beams: (x, y) => (x === 4 || x === 12) && ((y >= 2 && y <= 6) || (y >= 10 && y <= 14)),
    frame: (x, y) => (x === 3 || x === 13 || y === 3 || y === 13) && x >= 3 && x <= 13 && y >= 3 && y <= 13 && !(x >= 7 && x <= 9) && !(y >= 7 && y <= 9),
    corners: (x, y) => { const a = Math.min(x, 16 - x), b = Math.min(y, 16 - y); return (a === 2 && b >= 2 && b <= 5) || (b === 2 && a >= 2 && a <= 5); },
    planks: (x, y) => (y === 4 || y === 12) && x >= 3 && x <= 13,
    cross: (x, y) => (x === MID && (y <= 5 || y >= 11)) || ((y === 4 || y === 12) && x >= 6 && x <= 10),
    rooms: (x, y) => (x === 5 || x === 11) && !(y >= 7 && y <= 9) && y !== 2 && y !== 14,
    comb: (x, y) => ([2, 5, 8, 11, 14].includes(x) && y <= 5) || ([3, 6, 9, 12, 15].includes(x) && y >= 11),
    rings: (x, y) => { const d = Math.min(x, y, 16 - x, 16 - y); return (d === 2 && !(x >= 7 && x <= 9) && !(y >= 7 && y <= 9)) || (d === 5 && !(y >= 7 && y <= 9) && !(x >= 7 && x <= 9)); },
    dots: (x, y) => (x + y * 2) % 5 === 0 && y % 3 === 1 && x > 0 && x < 16,
  };
  const MAZE_IDS = Object.keys(MAZES);
  const MAZE_NAMES = { pillars: T('Pillars', 'Pilaren'), beams: T('Beams', 'Balken'), frame: T('Frame', 'Kader'), corners: T('Corners', 'Hoeken'), planks: T('Planks', 'Planken'), cross: T('Cross', 'Kruis'), rooms: T('Rooms', 'Kamers'), comb: T('Comb', 'Kam'), rings: T('Rings', 'Ringen'), dots: T('Dots', 'Stippen') };
  const PORTALS = [[{ x: 3, y: 3 }, { x: 13, y: 13 }], [{ x: 13, y: 3 }, { x: 3, y: 13 }]];

  /* 60 levels in six worlds. Everything is fixed per level: no randomness in the layout. */
  function snakeLevel(n) {
    const w = Math.floor((n - 1) / 10), i = (n - 1) % 10;
    const o = { walls: 1, var: 'classic', maze: '', speed: 1, target: 5 };
    if (w === 0) { o.walls = i < 6 ? 1 : 0; o.target = 5 + i * 2; o.speed = 1 + Math.floor(i / 3); }
    else if (w === 1) { o.maze = MAZE_IDS[i]; o.target = 8 + i; o.speed = 2 + Math.floor(i / 4); }
    else if (w === 2) { o.var = 'gold'; o.maze = i < 3 ? '' : MAZE_IDS[(i * 3) % 10]; o.target = 12 + i * 2; o.speed = 2 + Math.floor(i / 3); }
    else if (w === 3) { o.var = 'portal'; o.maze = i < 4 ? '' : ['pillars', 'planks', 'beams', 'corners', 'comb', 'rooms'][i - 4]; o.target = 10 + Math.round(i * 1.5); o.speed = 3 + Math.floor(i / 4); o.walls = i % 3 === 2 ? 0 : 1; }
    else if (w === 4) { o.var = 'shrink'; o.maze = i < 6 ? '' : ['pillars', 'cross', 'dots', 'rooms'][i - 6]; o.target = 10 + i * 2; o.speed = 2 + Math.floor(i / 3); }
    else { o.var = ['gold', 'portal', 'shrink', 'gold', 'portal', 'shrink', 'gold', 'portal', 'shrink', 'gold'][i]; o.maze = ['frame', 'pillars', '', 'rooms', 'cross', 'dots', 'rings', 'comb', 'planks', 'beams'][i]; o.target = 15 + i * 2; o.speed = 4 + Math.floor(i / 4); o.walls = i % 2; }
    let par = Math.round(o.target * (2.4 - o.speed * 0.15) * (o.maze ? 1.25 : 1) * (o.var === 'gold' ? 0.8 : 1) + 3);
    if (w === 5) o.limit = par * 2;
    const parts = [T('Score ' + o.target + ' points', 'Haal ' + o.target + ' punten')];
    if (o.limit) parts.push(T('within ' + o.limit + ' s', 'binnen ' + o.limit + ' s'));
    return {
      options: o,
      goal: parts.join(' ') + (o.maze ? ' · ' + MAZE_NAMES[o.maze] : ''),
      stars: (r) => (r.data && r.data.time <= par ? 3 : r.data && r.data.time <= par * 1.5 ? 2 : 1),
      starsText: T('Stars: 3★ within ' + par + ' s · 2★ within ' + Math.round(par * 1.5) + ' s', 'Sterren: 3★ binnen ' + par + ' s · 2★ binnen ' + Math.round(par * 1.5) + ' s'),
    };
  }

  App.register({
    id: 'snake', name: T('Snake', 'Slang'), cat: 'arcade',
    by: 'IAMichan', added: '2026-12-07',
    desc: T("Eat, grow and don't hit yourself. Faster and faster.", 'Eet, groei en raak jezelf niet. Steeds sneller.'),
    tags: 'snake worm',
    daily: true,
    score: { unit: 'points', better: 'max' },
    icon: '<path d="M4 17.5h8.5a3 3 0 0 0 0-6h-3a3 3 0 0 1 0-6H17"/><circle cx="19.5" cy="5.5" r="1.4"/><circle cx="4" cy="17.5" r=".6"/>',
    bestLabel: (s) => { const v = s.get('best:score', null); return v ? v + T(v === 1 ? ' point' : ' points', ' punten') : null; },
    help: T(`<p>Steer the snake to the food. Every bite scores a point and makes the snake longer and faster.</p>
      <ul><li>Swipe across the field, or use the arrow keys or WASD.</li><li>With <b>Walls</b> you're out if you hit the edge; with <b>Wrap</b> you come out on the other side. <b>Maze</b> puts stone walls in the field.</li><li>Space or P pauses.</li></ul>
      <p><b>Variants</b></p>
      <ul><li><b>Gold</b>: sometimes a golden apple appears. It's worth 3 points, but disappears quickly.</li><li><b>Portals</b>: step into a coloured ring and you come out at the ring of the same colour.</li><li><b>Shrink</b>: every 6 points, a border of stones grows inwards.</li></ul>
      <p>In the <b>levels</b> you need to reach a set number of points. The faster, the more stars.</p>`, `<p>Stuur de slang naar het eten. Elke hap levert een punt op en maakt de slang langer en sneller.</p>
      <ul><li>Swipe over het veld, of gebruik de pijltjes of WASD.</li><li>Met <b>Muren</b> ben je af als je de rand raakt; bij <b>Doorlopend</b> kom je aan de andere kant weer tevoorschijn. <b>Doolhof</b> zet er stenen muurtjes in het veld.</li><li>Spatie of P pauzeert.</li></ul>
      <p><b>Varianten</b></p>
      <ul><li><b>Goud</b>: soms verschijnt een gouden appel. Die is 3 punten waard, maar verdwijnt snel weer.</li><li><b>Portalen</b>: stap in een gekleurde ring en je komt uit bij de ring met dezelfde kleur.</li><li><b>Krimp</b>: na elke 6 punten groeit er een rand van stenen naar binnen.</li></ul>
      <p>In de <b>levels</b> haal je een vast aantal punten. Hoe sneller, hoe meer sterren.</p>`),
    css,
    levels: {
      count: 60,
      get: snakeLevel,
      worlds: [[T('Vegetable Patch', 'Moestuin'), 1], [T('Hedge Maze', 'Heggendoolhof'), 11], [T('Gold Rush', 'Goudkoorts'), 21], [T('Portal Park', 'Portalenpark'), 31], [T('Shrinking Field', 'Krimpveld'), 41], [T('Master Snake', 'Meesterslang'), 51]],
    },
    achievements: [
      { id: 'long30', name: T('Long Snake', 'Lange slang'), desc: T('Grow your snake to 30 squares long.', 'Laat je slang 30 vakjes lang worden.'), icon: 'chart', test: (e) => e.data && e.data.length >= 30 },
      { id: 's50', name: T('Half Century', 'Halve eeuw'), desc: T('Score 50 points in one game.', 'Haal 50 punten in één potje.'), icon: 'trophy', test: (e) => e.mode !== 'level' && e.score >= 50 },
      { id: 'gold5', name: T('Gold Digger', 'Goudzoeker'), desc: T('Eat 5 golden apples in one game.', 'Eet 5 gouden appels in één potje.'), icon: 'starFill', test: (e) => e.data && e.data.gold >= 5 },
      { id: 'portal10', name: T('Portal Hopper', 'Portaalspringer'), desc: T('Go through a portal 10 times in one game.', 'Ga 10 keer door een portaal in één potje.'), icon: 'bolt', test: (e) => e.data && e.data.portals >= 10 },
      { id: 'shrink3', name: T('Tight Squeeze', 'Nauwe ruimte'), desc: T('Survive until the field has shrunk three times.', 'Overleef tot het veld drie keer is gekrompen.'), icon: 'lock', test: (e) => e.data && e.data.shrinks >= 3 },
      { id: 'wrap25', name: T('Round the Block', 'Rondje om'), desc: T('Score 25 points in Wrap mode.', 'Haal 25 punten bij Doorlopend.'), icon: 'restart', test: (e) => e.options && e.options.walls === 0 && e.score >= 25 },
      { id: 'apples500', name: T('Apple Farmer', 'Appelboer'), desc: T('Eat 500 apples in total.', 'Eet in totaal 500 appels.'), icon: 'crown', test: () => App.records('snake').get('stat:apples', 0) >= 500 },
    ],
    mount(root, ctx) {
      const { h } = ctx;
      const N = N17, C = 20, W = N * C;
      const lvl = ctx.mode === 'level';
      // new options: always the default in daily (locked without this option)
      const opt = (k, d) => (ctx.locked && !(k in ctx.session.options) ? d : ctx.option(k, d));
      const wallOpt = ctx.option('walls', 1);
      const walls = wallOpt !== 0;
      const variant = opt('var', 'classic');
      const hasGold = variant === 'gold', hasPortal = variant === 'portal', hasShrink = variant === 'shrink';
      let mazeId = opt('maze', '');
      if (!mazeId && wallOpt === 2) mazeId = ctx.pick(MAZE_IDS);
      const target = opt('target', 0), speed = opt('speed', 0), limit = opt('limit', 0);
      const best = ctx.best('score') || 0;
      const bar = ctx.bar([{ key: 's', label: 'Score', value: target ? '0/' + target : 0, hl: true }, { key: 'l', label: T('Length', 'Lengte'), value: 3 }, lvl ? { key: 'b', label: limit ? T('Time left', 'Tijd over') : T('Time', 'Tijd'), value: limit ? limit + ' s' : '0 s' } : { key: 'b', label: T('Best', 'Record'), value: best || '–' }]);
      root.appendChild(bar);
      if (!lvl) {
        const segs = [ctx.optionSeg('walls', [[1, T('Walls', 'Muren')], [0, T('Wrap', 'Doorlopend')], [2, T('Maze', 'Doolhof')]], 1)];
        if (!ctx.locked || 'var' in ctx.session.options) segs.push(ctx.optionSeg('var', [['classic', T('Classic', 'Klassiek')], ['gold', T('Gold', 'Goud')], ['portal', T('Portals', 'Portalen')], ['shrink', T('Shrink', 'Krimp')]], 'classic'));
        root.appendChild(h('div', { class: 'g-row sn-opts' }, segs));
      }
      const { wrap, cv, g } = ctx.canvas(W, W);
      wrap.classList.add('sn-wrap');
      if (!walls) wrap.classList.add('sn-open');

      // obstacles: maze, portals and shrinking border
      const cell = (x, y) => y * N + x;
      const blocks = new Set(), pending = new Set();
      if (mazeId && MAZES[mazeId]) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (MAZES[mazeId](x, y) && !(y === MID && x >= 1 && x <= 12)) blocks.add(cell(x, y));
      const portals = hasPortal ? PORTALS : [];
      portals.forEach((pr) => pr.forEach((p) => blocks.delete(cell(p.x, p.y))));
      const portalAt = (x, y) => { for (let k = 0; k < portals.length; k++) for (let j = 0; j < 2; j++) if (portals[k][j].x === x && portals[k][j].y === y) return portals[k][1 - j]; return null; };
      let shrinks = 0, portalUses = 0, goldEaten = 0, gold = null, playT = 0, apples = 0;

      let pal = null, palTheme = null;
      const colors = () => {
        const t = document.documentElement.dataset.theme;
        if (t !== palTheme) {
          palTheme = t;
          pal = { ink: ctx.css('--ill-ink'), red: ctx.css('--p-red'), green: ctx.css('--p-green'), yellow: ctx.css('--p-yellow'), orange: ctx.css('--p-orange'), teal: ctx.css('--p-teal'), wood: ctx.css('--p-wood-d'), paper: ctx.css('--p-paper') };
        }
        return pal;
      };

      // state
      let snake = [{ x: 6, y: 8 }, { x: 5, y: 8 }, { x: 4, y: 8 }];
      let prev = snake.map((p) => ({ ...p }));
      let dir = 'right', queue = [], food = null, score = 0, acc = 0, state = 'ready', deadT = 0, eatT = 0, t = 0;
      const interval = speed ? () => Math.max(0.06, 0.17 - speed * 0.014 - score * 0.0025) : () => Math.max(0.065, 0.15 - score * 0.0035);

      function freeCells() {
        const free = [];
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const c = cell(x, y);
          if (blocks.has(c) || pending.has(c) || portalAt(x, y) || (gold && gold.x === x && gold.y === y) || (food && food.x === x && food.y === y)) continue;
          if (!snake.some((p) => p.x === x && p.y === y)) free.push({ x, y });
        }
        return free;
      }
      function placeFood() {
        food = null;
        const free = freeCells();
        food = free.length ? ctx.pick(free) : null;
      }
      placeFood();
      function maybeGold() {
        if (!hasGold || gold || ctx.rng.next() >= 0.3) return;
        const free = freeCells();
        if (free.length) gold = Object.assign(ctx.pick(free), { life: 42 });
      }
      function shrink() {
        if (shrinks >= 3) return;
        shrinks++;
        const d = shrinks - 1;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (Math.min(x, y, N - 1 - x, N - 1 - y) === d) { const c = cell(x, y); if (!blocks.has(c)) pending.add(c); }
        if (food && pending.has(cell(food.x, food.y))) placeFood();
        if (gold && pending.has(cell(gold.x, gold.y))) gold = null;
        ctx.toast(T('The field is shrinking', 'Het veld krimpt'));
        ctx.tone(200, 0.15, 'triangle', 0.05);
      }
      // pending border blocks only become wall once the snake is no longer on them
      function settle() {
        for (const c of [...pending]) { const x = c % N, y = (c - x) / N; if (!snake.some((p) => p.x === x && p.y === y)) { pending.delete(c); blocks.add(c); } }
      }

      // overlay
      const ov = h('div', { class: 'overlay' });
      const showOverlay = (title, text) => { ov.replaceChildren(h('div', null, h('h3', null, title), h('p', null, text))); if (!ov.parentNode) wrap.appendChild(ov); };
      const hideOverlay = () => ov.remove();
      const touch = matchMedia('(pointer: coarse)').matches;
      showOverlay(T('Tap to start', 'Tik om te starten'), touch ? T('Swipe to steer', 'Swipe om te sturen') : T('Arrow keys or WASD to steer', 'Pijltjes of WASD om te sturen'));
      ctx.on(ov, 'pointerup', (e) => { e.stopPropagation(); go(); });

      function go() {
        if (state === 'ready' || state === 'paused') { state = 'play'; hideOverlay(); ctx.sfx.tap(); }
      }
      function pause() {
        if (state !== 'play') return;
        state = 'paused';
        showOverlay(T('Paused', 'Pauze'), T('Tap to continue', 'Tik om verder te gaan'));
      }
      ctx.on(document, 'visibilitychange', () => { if (document.hidden) pause(); });
      ctx.on(window, 'blur', pause);

      function turn(d) {
        if (state === 'ready' || state === 'paused') go();
        if (state !== 'play') return;
        const last = queue.length ? queue[queue.length - 1] : dir;
        if (d === last || d === OPP[last] || queue.length >= 2) return;
        queue.push(d);
      }

      // input: keys
      ctx.keys((e) => {
        if (e.key === ' ' || e.key === 'p' || e.key === 'P') { e.preventDefault(); if (state === 'play') pause(); else go(); return; }
        const d = KEYS[e.key];
        if (d) { e.preventDefault(); turn(d); }
      });
      // input: swipe (immediately while dragging, not only on release)
      let sx = 0, sy = 0, down = false;
      ctx.on(cv, 'pointerdown', (e) => { down = true; sx = e.clientX; sy = e.clientY; });
      ctx.on(cv, 'pointermove', (e) => {
        if (!down) return;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
        turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
        sx = e.clientX; sy = e.clientY;
      });
      ctx.on(window, 'pointerup', () => (down = false));
      ctx.on(window, 'pointercancel', () => (down = false));

      // d-pad on touch
      if (touch) {
        const arrow = { up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', left: 'M15 6l-6 6 6 6', right: 'M9 6l6 6-6 6' };
        const pad = h('div', { class: 'sn-pad' }, Object.keys(arrow).map((d) => {
          const b = h('button', { class: d, 'aria-label': { up: T('Up', 'Omhoog'), down: T('Down', 'Omlaag'), left: T('Left', 'Links'), right: T('Right', 'Rechts') }[d], html: `<svg viewBox="0 0 24 24"><path d="${arrow[d]}"/></svg>` });
          ctx.on(b, 'pointerdown', (e) => { e.preventDefault(); turn(d); });
          return b;
        }));
        root.appendChild(pad);
      } else {
        root.appendChild(h('div', { class: 'sn-hint' }, T('Arrow keys or WASD · space pauses', 'Pijltjes of WASD · spatie pauzeert')));
      }

      const showScore = () => bar.set('s', target ? Math.min(score, target) + '/' + target : score);
      function step() {
        if (queue.length) dir = queue.shift();
        const [dx, dy] = DIRS[dir];
        let nx = snake[0].x + dx, ny = snake[0].y + dy;
        if (!walls) { nx = (nx + N) % N; ny = (ny + N) % N; }
        if (nx >= 0 && ny >= 0 && nx < N && ny < N) {
          const out = portalAt(nx, ny);
          if (out) { nx = out.x; ny = out.y; portalUses++; ctx.tone(760, 0.08, 'sine', 0.04); }
        }
        const eats = food && nx === food.x && ny === food.y;
        const eatsGold = gold && nx === gold.x && ny === gold.y;
        const body = eats || eatsGold ? snake : snake.slice(0, -1);
        if (nx < 0 || ny < 0 || nx >= N || ny >= N || blocks.has(cell(nx, ny)) || pending.has(cell(nx, ny)) || body.some((p) => p.x === nx && p.y === ny)) return die();
        prev = snake.map((p) => ({ ...p }));
        snake.unshift({ x: nx, y: ny });
        if (gold && !eatsGold && --gold.life <= 0) gold = null;
        if (eats || eatsGold) {
          prev.push({ ...prev[prev.length - 1] });
          const before = score;
          score += eatsGold ? 3 : 1; eatT = 1; apples++;
          if (eatsGold) { goldEaten++; gold = null; ctx.tone(1040, 0.12, 'sine', 0.05); }
          else ctx.tone(520 + Math.min(score, 30) * 18, 0.07, 'sine', 0.05);
          ctx.vibrate(6);
          showScore(); bar.set('l', snake.length);
          if (hasShrink && Math.floor(score / 6) > Math.floor(before / 6)) shrink();
          if (eats) { placeFood(); maybeGold(); }
          if (target && score >= target) return die(false, true);
          if (!food) return die(true);
        } else snake.pop();
        if (pending.size) settle();
      }

      function die(full, won) {
        state = 'dead'; deadT = won ? 99 : 0;
        prev = snake.map((p) => ({ ...p }));
        if (!full && !won) { ctx.sfx.bad(); ctx.vibrate([20, 40, 20]); }
        ctx.setStat('apples', ctx.stat('apples', 0) + apples);
        ctx.timeout(() => {
          const data = { length: snake.length, gold: goldEaten, portals: portalUses, shrinks, time: Math.round(playT) };
          const stats = [['Score', score], [T('Length', 'Lengte'), snake.length]];
          if (lvl) {
            stats.push([T('Time', 'Tijd'), Math.round(playT) + ' s']);
            const timeUp = limit && playT >= limit;
            return ctx.finish({
              win: !!won, score, data, stats,
              title: won ? T('Made it', 'Gehaald') : timeUp ? T("Time's up", 'Tijd op') : T('Crash', 'Botsing'),
              text: won ? T('You scored ' + target + ' points in ' + Math.round(playT) + ' seconds.', 'Je haalde ' + target + ' punten in ' + Math.round(playT) + ' seconden.') : T('You had ' + score + ' of the ' + target + ' points.', 'Je had ' + score + ' van de ' + target + ' punten.'),
            });
          }
          ctx.setBest('score', score, 'max');
          ctx.finish({
            win: score > 0, score, data,
            title: full ? T('The field is full!', 'Het veld is vol!') : score > best && best ? T('New best', 'Nieuw record') : T('Crash', 'Botsing'),
            text: score ? T('Your snake grew to ' + snake.length + ' squares long.', 'Je slang werd ' + snake.length + ' lang.') : T('Try to grab the food.', 'Probeer het eten te pakken.'),
            stats,
          });
        }, won ? 500 : 900);
      }

      let lastSec = -1;
      ctx.loop((dt) => {
        t += dt;
        if (state === 'play') {
          playT += dt;
          if (lvl) {
            const sec = Math.floor(playT);
            if (sec !== lastSec) { lastSec = sec; bar.set('b', limit ? Math.max(0, limit - sec) + ' s' : sec + ' s'); }
            if (limit && playT >= limit) { die(); return draw(); }
          }
          acc += dt;
          const iv = interval();
          while (acc >= iv && state === 'play') { acc -= iv; step(); }
        }
        if (state === 'dead') deadT += dt;
        eatT = Math.max(0, eatT - dt * 4);
        draw();
      });

      // grass field: two shades of green, with some blades (fixed pattern)
      const tufts = Array.from({ length: 46 }, (_, i) => ({ x: ((i * 97) % N) * C + 4 + ((i * 37) % 12), y: ((i * 53) % N) * C + 6 + ((i * 29) % 10) }));
      function drawField() {
        g.fillStyle = '#7DBB5C'; g.fillRect(0, 0, W, W);
        g.fillStyle = '#6EAD4F';
        for (let y = 0; y < N; y++) for (let x = (y % 2); x < N; x += 2) g.fillRect(x * C, y * C, C, C);
        g.strokeStyle = '#5C9A40'; g.lineWidth = 1.3; g.lineCap = 'round';
        for (const tf of tufts) { g.beginPath(); g.moveTo(tf.x, tf.y + 4); g.lineTo(tf.x - 1.5, tf.y); g.moveTo(tf.x + 2, tf.y + 4); g.lineTo(tf.x + 3, tf.y - 0.5); g.stroke(); }
      }
      function drawBlocks(P) {
        for (const c of blocks) {
          const x = (c % N) * C, y = Math.floor(c / N) * C;
          g.fillStyle = 'rgba(35, 31, 42, .25)'; g.fillRect(x + 1, y + 3, C - 1, C - 1);
          g.fillStyle = '#B9A68C'; g.beginPath(); g.roundRect ? g.roundRect(x + 0.5, y + 0.5, C - 1, C - 1, 4) : g.rect(x + 0.5, y + 0.5, C - 1, C - 1); g.fill();
          g.fillStyle = 'rgba(255, 255, 255, .35)'; g.fillRect(x + 3, y + 3, C * 0.45, 2.5);
          g.fillStyle = 'rgba(0, 0, 0, .14)'; g.fillRect(x + 2, y + C - 5, C - 4, 3);
          g.strokeStyle = P.ink; g.lineWidth = 1.5; g.beginPath(); g.roundRect ? g.roundRect(x + 0.5, y + 0.5, C - 1, C - 1, 4) : g.rect(x + 0.5, y + 0.5, C - 1, C - 1); g.stroke();
        }
        if (pending.size) {
          g.save(); g.setLineDash([3, 3]); g.strokeStyle = P.ink; g.lineWidth = 1.2; g.globalAlpha = 0.55 + Math.sin(t * 6) * 0.25;
          for (const c of pending) { const x = (c % N) * C, y = Math.floor(c / N) * C; g.fillStyle = 'rgba(185, 166, 140, .45)'; g.fillRect(x + 2, y + 2, C - 4, C - 4); g.strokeRect(x + 2.5, y + 2.5, C - 5, C - 5); }
          g.restore();
        }
      }
      function drawPortals(P) {
        portals.forEach((pr, k) => {
          const col = k === 0 ? P.teal : '#9B6BD1';
          for (const p of pr) {
            const cx = p.x * C + C / 2, cy = p.y * C + C / 2;
            g.fillStyle = 'rgba(35, 31, 42, .5)'; g.beginPath(); g.arc(cx, cy, C * 0.46, 0, Math.PI * 2); g.fill();
            g.strokeStyle = P.ink; g.lineWidth = 5.5; g.beginPath(); g.arc(cx, cy, C * 0.4, 0, Math.PI * 2); g.stroke();
            g.strokeStyle = col; g.lineWidth = 3.5; g.beginPath(); g.arc(cx, cy, C * 0.4, 0, Math.PI * 2); g.stroke();
            g.strokeStyle = 'rgba(255, 255, 255, .8)'; g.lineWidth = 1.6; g.beginPath(); g.arc(cx, cy, C * 0.22, t * 4 + k, t * 4 + k + 2.2); g.stroke();
          }
        });
      }
      function drawApple(cx, cy, r, golden) {
        g.fillStyle = 'rgba(35, 31, 42, .22)'; g.beginPath(); g.ellipse(cx + 1, cy + r + 1.5, r * 0.9, 2.4, 0, 0, Math.PI * 2); g.fill();
        g.lineWidth = 1.6; g.strokeStyle = P_.ink;
        // stalk and leaf
        g.beginPath(); g.moveTo(cx, cy - r + 2); g.quadraticCurveTo(cx + 0.5, cy - r - 3, cx + 2.5, cy - r - 4.5); g.stroke();
        g.fillStyle = P_.green; g.beginPath(); g.ellipse(cx + 5, cy - r - 2, 4.2, 2.2, -0.5, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = golden ? '#F2C641' : P_.red; g.beginPath();
        g.moveTo(cx, cy - r + 2.5);
        g.bezierCurveTo(cx + r * 1.25, cy - r * 1.25, cx + r * 1.35, cy + r * 0.9, cx, cy + r);
        g.bezierCurveTo(cx - r * 1.35, cy + r * 0.9, cx - r * 1.25, cy - r * 1.25, cx, cy - r + 2.5);
        g.fill(); g.stroke();
        g.fillStyle = 'rgba(255, 255, 255, .75)'; g.beginPath(); g.ellipse(cx - r * 0.42, cy - r * 0.25, 1.7, 2.8, 0.4, 0, Math.PI * 2); g.fill();
        if (golden) {
          const a = t * 3;
          g.strokeStyle = '#fff'; g.lineWidth = 1.4;
          for (let k = 0; k < 2; k++) { const sx = cx + Math.cos(a + k * 3) * (r + 3), sy = cy + Math.sin(a + k * 3) * (r + 3); g.beginPath(); g.moveTo(sx - 2.5, sy); g.lineTo(sx + 2.5, sy); g.moveTo(sx, sy - 2.5); g.lineTo(sx, sy + 2.5); g.stroke(); }
        }
      }
      let P_ = null;
      function draw() {
        const P = (P_ = colors());
        const f = state === 'play' ? Math.min(1, acc / interval()) : state === 'dead' ? 1 : 0;
        drawField();

        drawBlocks(P);
        drawPortals(P);
        // food
        if (food) drawApple(food.x * C + C / 2, food.y * C + C / 2 + 1, C * 0.42 + Math.sin(t * 5) * 0.6);
        if (gold && (gold.life > 10 || Math.floor(t * 8) % 2 === 0)) drawApple(gold.x * C + C / 2, gold.y * C + C / 2 + 1, C * 0.42 + Math.sin(t * 9) * 0.8, true);

        // positions (interpolated)
        const pts = snake.map((p, i) => {
          const q = prev[i] || p;
          if (Math.abs(p.x - q.x) > 1 || Math.abs(p.y - q.y) > 1) return { x: p.x * C + C / 2, y: p.y * C + C / 2, jump: true };
          return { x: (q.x + (p.x - q.x) * f) * C + C / 2, y: (q.y + (p.y - q.y) * f) * C + C / 2 };
        });
        const dead = state === 'dead' && Math.floor(deadT * 8) % 2 === 0;
        const body = dead ? P.red : P.yellow, stripe = dead ? '#9E2C26' : P.orange;
        g.lineCap = 'round'; g.lineJoin = 'round';
        // body: one wide line, broken where it wraps around the edge
        const path = () => {
          g.beginPath();
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i], q = pts[i - 1];
            const brk = i === 0 || p.jump || (q && (Math.abs(p.x - q.x) > C * 1.5 || Math.abs(p.y - q.y) > C * 1.5));
            if (brk) g.moveTo(p.x, p.y); else g.lineTo(p.x, p.y);
            if (brk && i === pts.length - 1) g.lineTo(p.x + 0.01, p.y);
          }
        };
        const bw = C * 0.7 + eatT * 3;
        // hard shadow
        g.save(); g.translate(0, 2.5); path(); g.strokeStyle = 'rgba(35, 31, 42, .25)'; g.lineWidth = bw + 3.2; g.stroke(); g.restore();
        path(); g.strokeStyle = P.ink; g.lineWidth = bw + 3.2; g.stroke();
        path(); g.strokeStyle = body; g.lineWidth = bw; g.stroke();
        // cross stripes
        g.setLineDash([3.5, 8]); g.lineDashOffset = 0; g.lineCap = 'butt';
        path(); g.strokeStyle = stripe; g.lineWidth = bw; g.stroke();
        g.setLineDash([]); g.lineCap = 'round';
        // shine
        g.save(); g.translate(-1.5, -2); path(); g.strokeStyle = 'rgba(255, 255, 255, .35)'; g.lineWidth = 2.2; g.stroke(); g.restore();

        // head with eyes and tongue
        const hd = pts[0], [dx, dy] = DIRS[dir];
        const px = -dy, py = dx;
        if (state === 'play' && Math.sin(t * 7) > 0.55) {
          const tx = hd.x + dx * C * 0.48, ty = hd.y + dy * C * 0.48;
          g.strokeStyle = P.red; g.lineWidth = 1.6; g.beginPath();
          g.moveTo(tx, ty); g.lineTo(tx + dx * 5, ty + dy * 5);
          g.lineTo(tx + dx * 7 + px * 2, ty + dy * 7 + py * 2); g.moveTo(tx + dx * 5, ty + dy * 5); g.lineTo(tx + dx * 7 - px * 2, ty + dy * 7 - py * 2); g.stroke();
        }
        g.fillStyle = body; g.strokeStyle = P.ink; g.lineWidth = 1.8;
        g.beginPath(); g.ellipse(hd.x + dx * 1.5, hd.y + dy * 1.5, C * (dx ? 0.55 : 0.48), C * (dy ? 0.55 : 0.48), 0, 0, Math.PI * 2); g.fill(); g.stroke();
        for (const s of [-1, 1]) {
          const ex = hd.x + dx * 3 + px * s * 4.6, ey = hd.y + dy * 3 + py * s * 4.6;
          g.fillStyle = '#fff'; g.beginPath(); g.arc(ex, ey, 3.3, 0, Math.PI * 2); g.fill(); g.lineWidth = 1.3; g.stroke();
          if (state === 'dead') {
            g.beginPath(); g.moveTo(ex - 1.6, ey - 1.6); g.lineTo(ex + 1.6, ey + 1.6); g.moveTo(ex + 1.6, ey - 1.6); g.lineTo(ex - 1.6, ey + 1.6); g.stroke();
          } else { g.fillStyle = P.ink; g.beginPath(); g.arc(ex + dx * 1.2, ey + dy * 1.2, 1.6, 0, Math.PI * 2); g.fill(); }
        }
      }
    },
  });
})();
