(function () {
  const T = App.T;
  const css = `
  .sb-wrap { max-width: 440px; cursor: none; border: 2px solid var(--ill-ink); border-radius: 14px; box-shadow: 0 4px 0 var(--sb-sh); background: var(--p-navy); --sb-sh: var(--ill-shadow); }
  [data-theme="dark"] .sb-wrap { --sb-sh: rgba(0, 0, 0, .6); }
  .sb-wrap .overlay { cursor: pointer; background: rgba(20, 24, 40, .35); backdrop-filter: none; }
  .sb-wrap .overlay > div { background: var(--p-paper); color: var(--ill-ink); border: 2px solid var(--ill-ink); border-radius: 14px; padding: 14px 22px; box-shadow: 0 4px 0 rgba(0, 0, 0, .4); animation: pop .3s; }
  .sb-wrap .overlay p { color: #5b5560; }
  .sb-hint { font-size: 13px; color: var(--muted); text-align: center; }
  `;
  const W = 400, H = 500, COLS = 10, GAP = 4, SIDE = 14, TOP = 58, BH = 15;
  const BW = (W - SIDE * 2 - GAP * (COLS - 1)) / COLS;
  const PY = 462, PH = 10, R = 6;

  /* ---------- ontworpen levels ----------
     Getekende plaatjes ('.' leeg, '1' gewoon, '2' stevig, '#' staal) en vormen met vaste regels.
     Alles is deterministisch: level n ziet er voor iedereen hetzelfde uit. */
  const PICS = [
    ['.11....11.', '1221..1221', '1111111111', '1111111111', '.11111111.', '..111111..', '...1111...', '....11....'], // hart
    ['..222222..', '.21111112.', '2111111112', '21#1111#12', '2111111112', '21#1111#12', '.21####12.', '..222222..'], // lachebek
    ['2.2.22.2.2', '2222222222', '.11111111.', '.11#11#11.', '.11111111.', '.111..111.', '.111..111.'], // kasteel
    ['....22....', '...2112...', '..211112..', '.21111112.', '2222222222', '.11111111.', '.11#11.11.', '.11#11.11.'], // huis
    ['....1.....', '....11....', '1111111...', '11111111..', '111111111.', '11111111..', '1111111...', '....11....', '....1.....'], // pijl
    ['1...11...1', '11.1111.11', '1111111111', '2222222222', '1#1#11#1#1', '2222222222'], // kroon
    ['...1111...', '.11111111.', '1.1111111.', '1111111111', '.11111111.', '...1111..1', '........11'], // vis
    ['...2222...', '.22122122.', '2212222122', '2222222222', '...1111...', '...1111...', '...1111...'], // paddenstoel
    ['....1.....', '....11....', '....111...', '....1111..', '....1.....', '2222222222', '.22222222.', '..222222..'], // boot
    ['..1....1..', '...1..1...', '..111111..', '.11#11#11.', '1111111111', '1.111111.1', '1.1....1.1', '...11.11..'], // monster
    ['....22....', '...2222...', '..222222..', '.22222222.', '2222222222', '....##....', '....##....'], // boom
    ['...2222...', '...2112...', '...2112...', '...2112...', '..222222..', '#1111111#.', '#22222222#'], // hoed
  ];
  const SHAPES = [
    (r, c, R) => true,
    (r, c, R) => (r + c) % 2 === 0 || r < 2,
    (r, c, R) => Math.abs(c - 4.5) <= r * 0.75 + 0.5,
    (r, c, R) => Math.abs(c - 4.5) + Math.abs(r - (R - 1) / 2) * 1.4 <= 5,
    (r, c, R) => r % 2 === 0,
    (r, c, R) => c !== 4 && c !== 5,
    (r, c, R) => c % 3 !== 2,
    (r, c, R) => !(r > 0 && r < R - 1 && c > 1 && c < 8),
    (r, c, R) => Math.abs(c - 4.5) >= r * 0.6,
    (r, c, R) => (c + r) % 4 !== 0,
    (r, c, R) => c < 2 || c > 7 || r === 0 || r === R - 1 || (r % 2 === 1 && c > 2 && c < 7),
    (r, c, R) => (Math.floor(c / 2) + r) % 2 === 0,
  ];
  // stevige stenen: welke vakjes twee tikken nodig hebben
  const TOUGH = [
    () => false,
    (r) => r === 0,
    (r, c) => c === 0 || c === 9,
    (r, c, R) => r === R - 1,
    (r, c) => (r + c) % 3 === 0,
    (r) => r < 2,
    (r, c) => c % 2 === 0,
  ];
  // staal (onbreekbaar), altijd met openingen zodat elke steen bereikbaar blijft
  const STEEL = [
    (r, c, R) => r === R - 1 && (c === 1 || c === 8),
    (r, c, R) => r === Math.floor(R / 2) && (c === 0 || c === 3 || c === 6 || c === 9),
    (r, c, R) => r === R - 1 && c % 3 === 0 && c !== 0 && c !== 9,
    (r, c, R) => r === 2 && (c === 2 || c === 7),
  ];
  function layout(n) {
    if (n % 5 === 0) return { pic: PICS[(n / 5 - 1) % PICS.length] };
    const k = n - Math.floor(n / 5);
    return {
      shape: k === 1 ? 0 : (k * 7) % SHAPES.length,
      rows: Math.min(5 + Math.floor(n / 9), 9),
      tough: n <= 10 ? (n > 3 ? 1 : 0) : 1 + (k % (TOUGH.length - 1)),
      steel: n > 30 ? k % STEEL.length : -1,
    };
  }
  function sbLevel(n) {
    const o = { stage: n, lives: n > 50 ? 1 : 3, fast: n > 40 ? 1 : 0, caps: n > 50 ? 0.18 : 0.12 };
    return {
      options: o,
      goal: T('Clear all the bricks' + (o.lives === 1 ? ' with one life' : '') + (o.fast ? ', fast ball' : ''), 'Ruim alle stenen op' + (o.lives === 1 ? ' met één leven' : '') + (o.fast ? ', snelle bal' : '')),
      stars: (r) => { const lost = r.data ? r.data.lost : 3; return lost === 0 ? 3 : lost === 1 ? 2 : 1; },
      starsText: o.lives === 1 ? T('With one life, every win is worth three stars.', 'Met één leven is elke overwinning drie sterren waard.') : T('Stars: 3★ without losing a life · 2★ with one life lost', 'Sterren: 3★ zonder een leven te verliezen · 2★ met één verloren leven'),
    };
  }

  App.register({
    id: 'steenbreker', name: T('Brick Breaker', 'Steenbreker'), cat: 'Arcade',
    desc: T('Bounce the ball off the bricks and clear every level.', 'Kaats de bal tegen de stenen en ruim elk level op.'),
    tags: 'breakout arkanoid bricks',
    daily: true,
    score: { unit: 'points', better: 'max' },
    icon: '<rect x="3" y="4" width="5" height="3" rx="1"/><rect x="9.5" y="4" width="5" height="3" rx="1"/><rect x="16" y="4" width="5" height="3" rx="1"/><rect x="6" y="9" width="5" height="3" rx="1"/><rect x="13" y="9" width="5" height="3" rx="1"/><circle cx="12" cy="15.5" r="1.5"/><path d="M8 20h8"/>',
    bestLabel: (s) => { const v = s.get('best:score', null); return v ? v + T(v === 1 ? ' point' : ' points', ' punten') : null; },
    help: T(`<p>Move the paddle and keep the ball in play. Every brick you break scores points; bricks with rivets need two hits. Grey steel bricks never break.</p>
      <ul><li>Drag across the field or use the arrow keys. Tap or space launches the ball.</li><li>Catch falling capsules: <b>W</b> makes the paddle wider, <b>3</b> gives three balls, <b>S</b> slows the ball down, <b>F</b> is a fireball that smashes straight through bricks and <b>+</b> gives an extra life.</li><li>You have three lives. The further the level, the more points per brick.</li></ul>
      <p><b>Variants</b>: <b>One life</b> (one miss and it's over), <b>Fast</b> (the ball flies hard right away) and <b>Designs</b> (the 60 hand-drawn levels in a row).</p>
      <p>In the <b>levels</b> you clear one design. You get three stars without losing a life.</p>`, `<p>Beweeg de peddel en houd de bal in het spel. Elke steen die breekt levert punten op; stenen met klinknagels moet je twee keer raken. Grijze stalen stenen breken nooit.</p>
      <ul><li>Sleep over het veld of gebruik de pijltjes. Tik of spatie lanceert de bal.</li><li>Vang vallende capsules: <b>B</b> maakt de peddel breder, <b>3</b> geeft drie ballen, <b>T</b> maakt de bal trager, <b>V</b> is een vuurbal die dwars door stenen gaat en <b>+</b> geeft een extra leven.</li><li>Je hebt drie levens. Hoe verder het level, hoe meer punten per steen.</li></ul>
      <p><b>Varianten</b>: <b>Eén leven</b> (één misser en het is voorbij), <b>Snel</b> (de bal vliegt meteen hard) en <b>Ontwerpen</b> (de 60 getekende levels achter elkaar).</p>
      <p>In de <b>levels</b> ruim je één ontwerp op. Drie sterren haal je zonder een leven te verliezen.</p>`),
    css,
    levels: {
      count: 60,
      get: sbLevel,
      worlds: [[T('Bricks', 'Bakstenen'), 1], [T('Sturdy Walls', 'Stevige muren'), 11], [T('Buildings', 'Bouwwerken'), 21], [T('Steel', 'Staal'), 31], [T('Express Train', 'Sneltrein'), 41], [T('One Life', 'Eén leven'), 51]],
    },
    achievements: [
      { id: 'p5000', name: T('Wrecking Ball', 'Sloopkogel'), desc: T('Score 5,000 points in one game.', 'Haal 5.000 punten in één potje.'), icon: 'trophy', test: (e) => e.mode !== 'level' && e.score >= 5000 },
      { id: 'lv8', name: T('Stayer', 'Volhouder'), desc: T('Reach level 8 in one game.', 'Haal level 8 in één potje.'), icon: 'flag', test: (e) => e.mode !== 'level' && e.data && e.data.stage >= 8 },
      { id: 'vuur', name: T('Fire Breather', 'Vuurspuwer'), desc: T('Break 15 bricks with one fireball.', 'Breek 15 stenen met één vuurbal.'), icon: 'flame', test: (e) => e.data && e.data.fireBest >= 15 },
      { id: 'ballen5', name: T('Ball Pit', 'Ballenbak'), desc: T('Have 5 balls in play at once.', 'Heb 5 ballen tegelijk in het spel.'), icon: 'starFill', test: (e) => e.data && e.data.maxBalls >= 5 },
      { id: 'eenleven', name: T('On the Edge', 'Op het randje'), desc: T('Clear a field in One life.', 'Ruim een veld op bij Eén leven.'), icon: 'medal', test: (e) => e.data && e.data.lives1 && e.data.cleared >= 1 },
      { id: 'snel3', name: T('Supersonic', 'Supersonisch'), desc: T('Clear 3 fields in Fast.', 'Ruim 3 velden op bij Snel.'), icon: 'bolt', test: (e) => e.options && e.options.var === 'fast' && e.data && e.data.cleared >= 3 },
      { id: 'stenen5000', name: T('Stonemason', 'Steenhouwer'), desc: T('Break 5,000 bricks in total.', 'Breek in totaal 5.000 stenen.'), icon: 'crown', test: () => App.records('steenbreker').get('stat:bricks', 0) >= 5000 },
    ],
    mount(root, ctx) {
      const { h } = ctx;
      const best = ctx.best('score') || 0;
      const lvl = ctx.mode === 'level';
      const opt = (k, d) => (ctx.locked && !(k in ctx.session.options) ? d : ctx.option(k, d));
      const variant = lvl ? 'level' : opt('var', 'classic');
      const stageOpt = lvl ? opt('stage', 1) : 0;
      const design = variant === 'design' || lvl;
      const fast = variant === 'fast' || (lvl && opt('fast', 0));
      const startLives = lvl ? opt('lives', 3) : variant === 'one' ? 1 : 3;
      const capChance = lvl ? opt('caps', 0.12) : 0.12;
      const dots3 = (n) => '●'.repeat(Math.max(0, n)) || '–';
      const bar = ctx.bar([{ key: 's', label: 'Score', value: 0, hl: true }, { key: 'lv', label: 'Level', value: lvl ? stageOpt : 1 }, { key: 'l', label: T('Lives', 'Levens'), value: dots3(startLives) }, lvl ? { key: 'b', label: T('Bricks', 'Stenen'), value: '–' } : { key: 'b', label: T('Best', 'Record'), value: best || '–' }]);
      root.appendChild(bar);
      if (!lvl && (!ctx.locked || 'var' in ctx.session.options)) root.appendChild(h('div', { class: 'g-row' }, ctx.optionSeg('var', [['classic', T('Classic', 'Klassiek')], ['one', T('One life', 'Eén leven')], ['fast', T('Fast', 'Snel')], ['design', T('Designs', 'Ontwerpen')]], 'classic')));
      const { wrap, cv, g, pt } = ctx.canvas(W, H);
      wrap.classList.add('sb-wrap');
      const touch = matchMedia('(pointer: coarse)').matches;
      root.appendChild(h('div', { class: 'sb-hint' }, touch ? T('Drag to move · tap to launch', 'Sleep om te bewegen · tik om te lanceren') : T('Mouse or arrow keys · space launches · P pauses', 'Muis of pijltjes · spatie lanceert · P pauzeert')));

      let pal = null, palTheme = null;
      const colors = () => {
        const t = document.documentElement.dataset.theme;
        if (t !== palTheme) {
          palTheme = t;
          pal = { ink: ctx.css('--ill-ink'), navy: ctx.css('--p-navy'), red: ctx.css('--p-red'), green: ctx.css('--p-green'), orange: ctx.css('--p-orange'), cream: ctx.css('--p-cream'), paper: ctx.css('--p-paper'), wood: ctx.css('--p-wood'), woodD: ctx.css('--p-wood-d'), font: ctx.css('--font'),
            rows: ['--p-red', '--p-orange', '--p-yellow', '--p-green', '--p-teal', '--p-blue', '--p-purple', '--p-pink'].map((v) => ctx.css(v)) };
        }
        return pal;
      };

      let level = lvl ? stageOpt : 1, lives = startLives, score = 0, state = 'ready', bricks = [], balls = [], caps = [], parts = [];
      let px = W / 2, pw = 76, wideT = 0, slowT = 0, fireT = 0, fireCount = 0, target = null, keyL = false, keyR = false, flash = 0;
      let lost = 0, cleared = 0, fireBest = 0, maxBalls = 1, broken = 0;

      const baseSpeed = () => (lvl ? 290 + (level - 1) * 2 : Math.min(300 + (level - 1) * 22, 420)) + (fast ? 110 : 0);
      const pts = () => (lvl ? Math.ceil(level / 6) : level);
      const left = () => bricks.filter((b) => !b.steel).length;

      /* ---------- levels ---------- */
      const PATTERNS = [
        (r, c, R) => true,
        (r, c, R) => (r + c) % 2 === 0 || r < 2,
        (r, c, R) => Math.abs(c - 4.5) <= r * 0.75 + 0.5,
        (r, c, R) => Math.abs(c - 4.5) + Math.abs(r - (R - 1) / 2) * 1.4 <= 5,
        (r, c, R) => r % 2 === 0,
        (r, c, R) => c !== 4 && c !== 5,
        (r, c, R) => c % 3 !== 2,
        (r, c, R) => !(r > 0 && r < R - 1 && c > 1 && c < 8),
      ];
      function buildDesign(n) {
        bricks = [];
        const L = layout(n);
        const add = (r, c, ch) => {
          if (ch === '.' || ch === ' ' || !ch) return;
          const steel = ch === '#', hp = steel ? Infinity : ch === '2' ? 2 : 1;
          bricks.push({ x: SIDE + c * (BW + GAP), y: TOP + r * (BH + GAP), r, hp, max: steel ? 1 : hp, hit: 0, steel });
        };
        if (L.pic) { L.pic.forEach((row, r) => { for (let c = 0; c < COLS; c++) add(r, c, row[c]); }); return; }
        const R = L.rows, shape = SHAPES[L.shape], tough = TOUGH[L.tough], steel = L.steel >= 0 ? STEEL[L.steel] : null;
        for (let r = 0; r < R; r++) for (let c = 0; c < COLS; c++) {
          if (steel && steel(r, c, R)) add(r, c, '#');
          else if (shape(r, c, R)) add(r, c, tough(r, c, R) ? '2' : '1');
        }
      }
      function buildLevel() {
        if (design) return buildDesign(lvl ? stageOpt : ((level - 1) % 60) + 1);
        bricks = [];
        const rows = Math.min(5 + level, 9);
        const pat = level === 1 ? PATTERNS[0] : PATTERNS[1 + ctx.rand(PATTERNS.length - 1)];
        const holes = level > 2 ? 0.08 : 0;
        const tough = Math.min(0.06 + level * 0.05, 0.4);
        for (let r = 0; r < rows; r++) for (let c = 0; c < COLS; c++) {
          if (!pat(r, c, rows) || ctx.rng.next() < holes) continue;
          const hp = level > 1 && ctx.rng.next() < tough ? 2 : 1;
          bricks.push({ x: SIDE + c * (BW + GAP), y: TOP + r * (BH + GAP), r, hp, max: hp, hit: 0 });
        }
        if (bricks.length < 12) return buildLevel();
      }
      function resetBall() {
        balls = [{ x: px, y: PY - R - 1, vx: 0, vy: 0, stuck: true }];
        caps = []; wideT = 0; pw = 76; slowT = 0; fireT = 0;
      }
      function launch() {
        for (const b of balls) if (b.stuck) {
          const s = baseSpeed(), a = (ctx.rng.next() - 0.5) * 0.7;
          b.vx = Math.sin(a) * s; b.vy = -Math.cos(a) * s; b.stuck = false;
          ctx.sfx.tap();
        }
      }
      buildLevel(); resetBall();

      /* ---------- overlay en pauze ---------- */
      const ov = h('div', { class: 'overlay' });
      const showOverlay = (title, text) => { ov.replaceChildren(h('div', null, h('h3', null, title), h('p', null, text))); if (!ov.parentNode) wrap.appendChild(ov); };
      showOverlay(T('Tap to start', 'Tik om te starten'), touch ? T('Drag the paddle, tap to launch', 'Sleep de peddel, tik om te lanceren') : T('Mouse or arrow keys, space launches', 'Muis of pijltjes, spatie lanceert'));
      ctx.on(ov, 'pointerup', (e) => { e.stopPropagation(); start(); });
      function start() {
        if (state === 'ready' || state === 'paused') { ov.remove(); const was = state; state = 'play'; if (was === 'ready') ctx.timeout(launch, 250); }
      }
      function pause() { if (state === 'play') { state = 'paused'; showOverlay(T('Paused', 'Pauze'), T('Tap to continue', 'Tik om verder te gaan')); } }
      ctx.on(document, 'visibilitychange', () => { if (document.hidden) pause(); });
      ctx.on(window, 'blur', pause);

      /* ---------- invoer ---------- */
      const aim = (e) => { target = pt(e).x; };
      ctx.on(cv, 'pointermove', aim);
      ctx.on(cv, 'pointerdown', (e) => { aim(e); if (state === 'play') launch(); });
      ctx.keys((e) => {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { keyL = true; target = null; e.preventDefault(); }
        else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { keyR = true; target = null; e.preventDefault(); }
        else if (e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); if (state === 'play') launch(); else start(); }
        else if (e.key === 'p' || e.key === 'P') { if (state === 'play') pause(); else start(); }
        else if (e.key === 'ArrowDown') e.preventDefault();
      });
      ctx.on(window, 'keyup', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keyL = false;
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keyR = false;
      });

      /* ---------- fysica ---------- */
      const overlaps = (b, x, y, w, hh) => b.x + R > x && b.x - R < x + w && b.y + R > y && b.y - R < y + hh;
      function hitBrick(br, fire) {
        br.hit = 1;
        if (br.steel) { ctx.tone(180, 0.05, 'square', 0.03); return; }
        br.hp = fire ? 0 : br.hp - 1;
        if (br.hp <= 0) {
          bricks.splice(bricks.indexOf(br), 1);
          broken++;
          if (fire) { fireCount++; fireBest = Math.max(fireBest, fireCount); }
          if (lvl) bar.set('b', left());
          score += 10 * pts() * br.max;
          ctx.tone(440 + (8 - br.r) * 40, 0.05, 'triangle', 0.05);
          // rng-gebruik gelijk aan vroeger (6 × 2 trekkingen), extra scherven met Math.random
          for (let i = 0; i < 9; i++) {
            const vx = i < 6 ? (ctx.rng.next() - 0.5) * 200 : (Math.random() - 0.5) * 200, vy = i < 6 ? (ctx.rng.next() - 0.75) * 180 : (Math.random() - 0.75) * 180;
            parts.push({ x: br.x + 4 + Math.random() * (BW - 8), y: br.y + BH / 2, vx, vy, t: 0.6, c: br.r, a: Math.random() * 6, va: (Math.random() - 0.5) * 14, s: 3 + Math.random() * 3 });
          }
          if (ctx.rng.next() < capChance) { const k = ctx.rng.next(); caps.push({ x: br.x + BW / 2, y: br.y + BH / 2, kind: k < 0.32 ? 'wide' : k < 0.62 ? 'multi' : k < 0.78 ? 'slow' : k < 0.92 ? 'fire' : 'life' }); }
        } else { score += 5 * pts(); ctx.tone(300, 0.05, 'triangle', 0.04); }
        bar.set('s', score);
      }
      function moveBall(b, dt) {
        const speed = Math.hypot(b.vx, b.vy);
        const n = Math.max(1, Math.ceil((speed * dt) / 3)), sdt = dt / n;
        for (let i = 0; i < n; i++) {
          // x-as
          b.x += b.vx * sdt;
          if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx); }
          if (b.x > W - R) { b.x = W - R; b.vx = -Math.abs(b.vx); }
          for (const br of bricks.slice()) if (overlaps(b, br.x, br.y, BW, BH)) { if (fireT > 0 && !br.steel) { hitBrick(br, true); continue; } b.x -= b.vx * sdt; b.vx = -b.vx; hitBrick(br); break; }
          // y-as
          b.y += b.vy * sdt;
          if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy); }
          for (const br of bricks.slice()) if (overlaps(b, br.x, br.y, BW, BH)) { if (fireT > 0 && !br.steel) { hitBrick(br, true); continue; } b.y -= b.vy * sdt; b.vy = -b.vy; hitBrick(br); break; }
          // peddel
          if (b.vy > 0 && overlaps(b, px - pw / 2, PY, pw, PH) && b.y < PY + PH / 2) {
            const off = Math.max(-1, Math.min(1, (b.x - px) / (pw / 2 + R)));
            const s = Math.min(Math.hypot(b.vx, b.vy) * 1.012, 560), a = off * 1.05;
            b.vx = Math.sin(a) * s; b.vy = -Math.cos(a) * s; b.y = PY - R;
            ctx.tone(330, 0.04, 'sine', 0.04);
          }
          if (b.y > H + R) { b.dead = true; return; }
        }
        // voorkom te vlakke banen
        if (Math.abs(b.vy) < 70) { const s = Math.hypot(b.vx, b.vy); b.vy = (b.vy < 0 ? -1 : 1) * 70; b.vx = Math.sign(b.vx) * Math.sqrt(Math.max(0, s * s - 4900)); }
      }

      function update(dt) {
        if (target != null) px += (target - px) * Math.min(1, dt * 24);
        if (keyL) px -= 460 * dt;
        if (keyR) px += 460 * dt;
        px = Math.max(pw / 2, Math.min(W - pw / 2, px));
        if (wideT > 0) { wideT -= dt; pw += (116 - pw) * Math.min(1, dt * 10); if (wideT <= 0) wideT = 0; } else pw += (76 - pw) * Math.min(1, dt * 10);
        if (slowT > 0) slowT -= dt;
        if (fireT > 0) { fireT -= dt; if (fireT <= 0) fireCount = 0; }
        const bdt = slowT > 0 ? dt * 0.62 : dt;
        for (const b of balls) { if (b.stuck) { b.x = px; b.y = PY - R - 1; } else moveBall(b, bdt); }
        balls = balls.filter((b) => !b.dead);
        for (const c of caps) {
          c.y += 130 * dt;
          if (c.y > PY - 6 && c.y < PY + PH + 6 && Math.abs(c.x - px) < pw / 2 + 12) {
            c.dead = true; ctx.sfx.good();
            if (c.kind === 'wide') wideT = 12;
            else if (c.kind === 'slow') slowT = 8;
            else if (c.kind === 'fire') { fireT = 6; fireCount = 0; }
            else if (c.kind === 'life') { lives = Math.min(5, lives + 1); bar.set('l', dots3(lives)); }
            else {
              const src = balls.find((b) => !b.stuck) || balls[0];
              if (src) for (const a of [-0.5, 0.5]) { const s = Math.hypot(src.vx, src.vy) || baseSpeed(); balls.push({ x: src.x, y: src.y, vx: Math.sin(a) * s, vy: -Math.cos(a) * s }); }
              maxBalls = Math.max(maxBalls, balls.length);
            }
          }
          if (c.y > H + 10) c.dead = true;
        }
        caps = caps.filter((c) => !c.dead);
        if (!balls.length) {
          lives--; lost++; flash = 1; ctx.sfx.bad(); ctx.vibrate([20, 40, 20]);
          bar.set('l', dots3(lives));
          if (lives <= 0) return gameOver();
          resetBall();
        }
        if (!left()) {
          cleared++;
          if (lvl) return levelDone();
          level++; ctx.sfx.win(); bar.set('lv', level);
          buildLevel(); resetBall();
          state = 'ready';
          showOverlay('Level ' + level, T('Tap to continue', 'Tik om verder te gaan'));
        }
      }
      const data = () => ({ lost, cleared, fireBest, maxBalls, stage: level, lives1: startLives === 1 });
      const tally = () => ctx.setStat('bricks', ctx.stat('bricks', 0) + broken);
      function levelDone() {
        state = 'over'; tally();
        ctx.timeout(() => ctx.finish({
          win: true, score, data: data(),
          title: T('Field cleared', 'Veld leeg'),
          text: lost ? T('Cleared, with ' + lost + (lost === 1 ? ' life lost.' : ' lives lost.'), 'Opgeruimd, met ' + lost + (lost === 1 ? ' verloren leven.' : ' verloren levens.')) : T('Cleared without losing a life.', 'Opgeruimd zonder een leven te verliezen.'),
          stats: [['Score', score], [T('Lives lost', 'Verloren levens'), lost]],
        }), 500);
      }
      function gameOver() {
        state = 'over'; tally();
        if (lvl) return ctx.timeout(() => ctx.finish({ win: false, score, data: data(), title: T('Out of balls', 'Geen ballen meer'), text: T(left() + (left() === 1 ? ' brick' : ' bricks') + ' to go.', 'Nog ' + left() + ' stenen te gaan.'), stats: [['Score', score], [T('Bricks left', 'Stenen over'), left()]] }), 700);
        ctx.setBest('score', score, 'max');
        ctx.timeout(() => ctx.finish({
          win: score > 0, score, data: data(),
          title: score > best && best ? T('New best', 'Nieuw record') : T('Out of balls', 'Geen ballen meer'),
          text: T('You reached level ' + level + '.', 'Je haalde level ' + level + '.'),
          stats: [['Score', score], ['Level', level]],
        }), 700);
      }
      if (lvl) bar.set('b', left());

      ctx.loop((dt) => {
        if (state === 'play') update(dt);
        for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt; p.t -= dt; p.a += (p.va || 0) * dt; }
        parts = parts.filter((p) => p.t > 0);
        for (const br of bricks) br.hit = Math.max(0, br.hit - dt * 6);
        flash = Math.max(0, flash - dt * 2);
        draw();
      });

      /* ---------- tekenen ---------- */
      const rr = (x, y, w, hh, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, hh, r) : g.rect(x, y, w, hh); };
      // achtergrond: donkere muur met vaste sterretjes/stippen
      const dots = Array.from({ length: 40 }, (_, i) => ({ x: (i * 131) % W, y: (i * 197) % (H - 60) + 10, r: (i % 3) * 0.4 + 0.6 }));
      function drawBrick(br, P) {
        const c = br.steel ? '#9AA3B2' : P.rows[br.r % P.rows.length];
        const x = br.x, y = br.y;
        g.fillStyle = 'rgba(0, 0, 0, .35)'; rr(x + 1, y + 3, BW, BH, 3); g.fill();
        g.fillStyle = c; rr(x, y, BW, BH, 3); g.fill();
        // onderrand iets donkerder, bovenrand een highlight
        g.fillStyle = 'rgba(0, 0, 0, .18)'; g.fillRect(x + 1, y + BH - 4, BW - 2, 3);
        g.fillStyle = 'rgba(255, 255, 255, .45)'; rr(x + 3, y + 2.5, BW * 0.45, 2.5, 1.2); g.fill();
        g.fillStyle = 'rgba(255, 255, 255, .45)'; g.fillRect(x + BW * 0.45 + 5, y + 2.5, 2.5, 2.5);
        if (br.max === 2) {
          // stevige steen: klinknagels; na één tik een barst
          g.fillStyle = P.ink;
          for (const sx of [5, BW - 5]) { g.beginPath(); g.arc(x + sx, y + BH / 2 + 1, 1.7, 0, Math.PI * 2); g.fill(); }
          if (br.hp === 1) {
            g.strokeStyle = P.ink; g.lineWidth = 1.3; g.beginPath();
            g.moveTo(x + BW * 0.42, y + 1); g.lineTo(x + BW * 0.52, y + BH * 0.45); g.lineTo(x + BW * 0.44, y + BH * 0.62); g.lineTo(x + BW * 0.56, y + BH - 1); g.stroke();
          }
        }
        if (br.steel) {
          g.strokeStyle = 'rgba(35, 31, 42, .45)'; g.lineWidth = 1.2;
          g.beginPath(); g.moveTo(x + 6, y + BH - 3); g.lineTo(x + 12, y + 3); g.moveTo(x + BW - 12, y + BH - 3); g.lineTo(x + BW - 6, y + 3); g.stroke();
          g.fillStyle = P.ink; for (const sx of [4, BW - 4]) { g.beginPath(); g.arc(x + sx, y + 4, 1.2, 0, Math.PI * 2); g.fill(); }
        }
        g.strokeStyle = P.ink; g.lineWidth = 1.6; rr(x, y, BW, BH, 3); g.stroke();
        if (br.hit) { g.globalAlpha = br.hit * 0.7; g.fillStyle = '#fff'; rr(x, y, BW, BH, 3); g.fill(); g.globalAlpha = 1; }
      }
      const CAPS = { wide: [(P) => P.green, T('W', 'B')], multi: [(P) => P.orange, '3'], slow: [() => '#3A78C9', T('S', 'T')], fire: [(P) => P.red, T('F', 'V')], life: [() => '#D9669B', '+'] };
      function draw() {
        const P = colors();
        g.fillStyle = P.navy; g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(255, 255, 255, .07)';
        for (const d of dots) { g.beginPath(); g.arc(d.x, d.y, d.r, 0, Math.PI * 2); g.fill(); }
        // vloer onder de peddel
        g.fillStyle = 'rgba(0, 0, 0, .18)'; g.fillRect(0, PY + PH + 8, W, H - PY);
        g.strokeStyle = 'rgba(255, 255, 255, .08)'; g.lineWidth = 2; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(0, PY + PH + 8); g.lineTo(W, PY + PH + 8); g.stroke(); g.setLineDash([]);
        if (flash) { g.fillStyle = P.red; g.globalAlpha = flash * 0.25; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
        for (const br of bricks) drawBrick(br, P);
        for (const p of parts) {
          g.globalAlpha = Math.min(1, Math.max(0, p.t * 2.5));
          g.save(); g.translate(p.x, p.y); g.rotate(p.a || 0);
          const s = p.s || 4;
          g.fillStyle = P.rows[p.c % P.rows.length]; g.fillRect(-s / 2, -s / 2, s, s * 0.7);
          g.strokeStyle = P.ink; g.lineWidth = 1; g.strokeRect(-s / 2, -s / 2, s, s * 0.7);
          g.restore();
        }
        g.globalAlpha = 1;
        for (const c of caps) {
          g.fillStyle = 'rgba(0, 0, 0, .35)'; rr(c.x - 15, c.y - 5, 30, 15, 7.5); g.fill();
          g.fillStyle = CAPS[c.kind][0](P);
          rr(c.x - 15, c.y - 8, 30, 15, 7.5); g.fill();
          g.fillStyle = 'rgba(255, 255, 255, .45)'; rr(c.x - 10, c.y - 5.5, 12, 3, 1.5); g.fill();
          g.strokeStyle = P.ink; g.lineWidth = 1.6; rr(c.x - 15, c.y - 8, 30, 15, 7.5); g.stroke();
          g.fillStyle = '#fff'; g.font = '800 10px ' + P.font; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(CAPS[c.kind][1], c.x, c.y + 0.5);
        }
        // peddel: houten plank met gekleurde uiteinden
        {
          const x = px - pw / 2;
          g.fillStyle = 'rgba(0, 0, 0, .35)'; rr(x + 1, PY + 3.5, pw, PH + 1, 5); g.fill();
          g.fillStyle = wideT > 0 ? P.green : P.wood; rr(x, PY, pw, PH + 1, 5); g.fill();
          g.fillStyle = P.red; rr(x, PY, 13, PH + 1, [5, 0, 0, 5]); g.fill(); rr(x + pw - 13, PY, 13, PH + 1, [0, 5, 5, 0]); g.fill();
          g.strokeStyle = 'rgba(80, 45, 15, .3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 16, PY + 4); g.lineTo(x + pw - 16, PY + 4); g.moveTo(x + 22, PY + 7.5); g.lineTo(x + pw - 26, PY + 7.5); g.stroke();
          g.fillStyle = 'rgba(255, 255, 255, .5)'; rr(x + 3, PY + 2, pw * 0.35, 2, 1); g.fill();
          g.strokeStyle = P.ink; g.lineWidth = 1.8; rr(x, PY, pw, PH + 1, 5); g.stroke();
          g.beginPath(); g.moveTo(x + 13, PY); g.lineTo(x + 13, PY + PH + 1); g.moveTo(x + pw - 13, PY); g.lineTo(x + pw - 13, PY + PH + 1); g.stroke();
        }
        // ballen
        for (const b of balls) {
          g.fillStyle = 'rgba(0, 0, 0, .3)'; g.beginPath(); g.arc(b.x + 1, b.y + 3, R, 0, Math.PI * 2); g.fill();
          if (fireT > 0) { g.fillStyle = 'rgba(242, 140, 51, .45)'; g.beginPath(); g.arc(b.x - b.vx * 0.02, b.y - b.vy * 0.02, R + 3, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = fireT > 0 ? P.orange : slowT > 0 ? '#BFD8F5' : P.paper; g.beginPath(); g.arc(b.x, b.y, R, 0, Math.PI * 2); g.fill();
          g.strokeStyle = P.ink; g.lineWidth = 1.6; g.stroke();
          g.fillStyle = '#fff'; g.beginPath(); g.arc(b.x - 2, b.y - 2, 1.8, 0, Math.PI * 2); g.fill();
        }
      }
    },
  });
})();
