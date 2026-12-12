/* Air Hockey: slide the puck into the slot at the far end with a round mallet. Against the computer (three strengths
   and 30 levels) or with two players on one device, each with a finger on their own half. The table is portrait on a
   phone and turns sideways on a wide screen; the physics always run in portrait (player 1 at the bottom, y down). */
(function () {
  const T = App.T;
  const css = `
  .ah-wrap { --ah-sh: var(--ill-shadow); max-width: min(430px, calc((100dvh - 300px) * .6)); min-width: min(100%, 240px); border: 0; border-radius: 24px; background: #22324F; box-shadow: 0 5px 0 var(--ah-sh); user-select: none; -webkit-user-select: none; }
  .ah-wrap.ah-land { max-width: min(1000px, calc((100dvh - 300px) / .6)); }
  [data-theme="dark"] .ah-wrap { --ah-sh: rgba(0, 0, 0, .6); }
  .ah-wrap.ah-live canvas { cursor: none; }
  .ah-wrap .overlay { background: rgba(20, 24, 40, .3); backdrop-filter: none; }
  .ah-wrap .overlay > div { background: var(--p-paper); color: var(--ill-ink); border: 2px solid var(--ill-ink); border-radius: 14px; padding: 14px 22px; box-shadow: 0 4px 0 rgba(0, 0, 0, .4); animation: pop .3s; max-width: 80%; }
  .ah-wrap .overlay p { color: #5b5560; }
  .ah-hint { font-size: 13px; color: var(--muted); text-align: center; }
  `;
  /* Table in logical pixels (1 px is about 1 cm, which gives the km/h of a shot). RAIL: the rim; CR: radius of the
     rounded corners; PR: the puck. Defaults of the Sandbox values below. */
  const W = 360, H = 600, RAIL = 14, CR = 46, PR = 15, GOAL = 7;
  const MR = 29, GW = 116, MAXV = 1400, FRIC = 0.12, BOUNCE = 0.88;
  const HIT_E = 0.8, HAND = 3000, KEYV = 820, INK = '#231F2A';
  /* Sandbox values (docs/game-contract.md). The physics run in sub-steps of at most 4 px for the puck and for each mallet,
     so even the fastest puck (2200 px/s, ×1.2 with the fast puck) or a flicked mallet never jumps through the other.
     The widest goal (×1.35 when wide) is capped so it never reaches the rounded corners; the biggest mallet still fits
     its half and every spot where the puck can stop is within its reach. */
  const pct = (d) => (v) => Math.round((v / d) * 100) + '%';
  const TUNE = [
    { key: 'puck', name: T('Puck top speed', 'Topsnelheid van de puck'), min: 700, max: 2200, step: 50, def: MAXV, fmt: pct(MAXV) },
    { key: 'glide', name: T('Friction', 'Wrijving'), desc: T('How much speed the puck loses every second.', 'Hoeveel vaart de puck elke seconde verliest.'), min: 0, max: 0.8, step: 0.02, def: FRIC, fmt: (v) => Math.round(v * 100) + '%' },
    { key: 'bounce', name: T('Rail bounce', 'Stuit van de band'), desc: T('How much speed the puck keeps when it hits a rail.', 'Hoeveel vaart de puck houdt als hij tegen de band komt.'), min: 0.5, max: 1, step: 0.02, def: BOUNCE, fmt: (v) => Math.round(v * 100) + '%' },
    { key: 'mallet', name: T('Mallet size', 'Grootte van de pusher'), min: 20, max: 44, step: 1, def: MR, fmt: pct(MR) },
    { key: 'goalW', name: T('Goal width', 'Breedte van het doel'), min: 64, max: 200, step: 4, def: GW, fmt: pct(GW) },
    { key: 'aiSpeed', name: T("Computer's speed", 'Snelheid van de computer'), min: 0.4, max: 2.5, step: 0.05, def: 1, fmt: pct(1) },
    { key: 'aiErr', name: T("Computer's mistakes", 'Fouten van de computer'), desc: T('How far the computer misjudges its shots and saves.', 'Hoe ver de computer naast zijn schoten en reddingen zit.'), min: 0, max: 3, step: 0.1, def: 1, fmt: pct(1) },
  ];
  /* The computer from 0 (clumsy) to 1 (the last level): top speed of its mallet, how often it looks (s), how far off its
     aim is (px), how keen it is to attack and how often it fluffs a shot. */
  const aiParams = (s) => ({ speed: 420 + s * 1100, react: 0.3 - s * 0.24, err: 40 - s * 34, aggr: 0.3 + s * 0.65, whiff: 0.2 - s * 0.17 });
  const SKILL = { easy: 0.12, normal: 0.45, hard: 0.82 };

  /* 30 levels: an ever stronger computer, longer matches, and later wide goals and a fast puck. */
  /* Endless level k (after 30): the computer of the last level and a little better (skill towards 1.1: aiParams stays
     positive up to about 1.18), longer matches (towards first to 9) and the three variants in turn. */
  function ahLevel(n, k) {
    const w = Math.floor((n - 1) / 10), i = (n - 1) % 10, G = App.levels;
    const skill = Math.round((k ? G.grow(k, 1, 1.1, 30) : 0.04 + ((n - 1) / 29) * 0.96) * 100) / 100;
    const goal = k ? G.cycle(k, [5, 6, 7]) + Math.round(G.grow(k, 0, 2, 30)) : [3, 3, 4, 4, 5, 5, 5, 6, 6, 7][i];
    const v = k ? G.cycle(k, ['fast', 'classic', 'wide', 'classic']) : w === 0 ? 'classic' : w === 1 ? (i % 2 ? 'wide' : 'classic') : ['fast', 'classic', 'wide'][i % 3];
    const text = v === 'wide' ? T(`First to ${goal}, with wide goals`, `Als eerste ${goal}, met brede doelen`)
      : v === 'fast' ? T(`First to ${goal}, with a fast puck`, `Als eerste ${goal}, met een snelle puck`)
        : T(`First to ${goal} goals`, `Als eerste ${goal} goals`);
    return { options: { skill, goal, var: v }, goal: text, stars: [1, Math.ceil(goal / 2), goal >= 5 ? goal - 1 : goal] };
  }

  App.register({
    id: 'air-hockey', name: T('Air Hockey', 'Airhockey'), cat: 'arcade',
    by: 'IAMichan', added: '2026-12-10', badge: T('New', 'Nieuw'),
    changes: [{ by: 'IAMichan', date: '2026-12-11', what: T('Endless levels after the last level, each a little harder.', 'Eindeloze levels na het laatste level, telkens iets moeilijker.') }],
    desc: T('Smash the puck into the slot. Against the computer or together on one screen.', 'Knal de puck in het doel. Tegen de computer of samen op één scherm.'),
    tags: 'air hockey puck mallet table arcade two players airhockey tafel pusher schijf samen twee spelers',
    score: { unit: 'points', better: 'max' },
    daily: true,
    players: { min: 2, max: 2 },
    computer: true,
    online: false, // real time on one table: on two devices it is a race against the computer, not a shared table
    icon: '<rect x="5" y="2.5" width="14" height="19" rx="3.5"/><path d="M9.5 2.5h5M9.5 21.5h5M5 12h14"/><circle cx="13.5" cy="7.5" r="1.6"/><circle cx="11" cy="16.5" r="2.6"/>',
    art: '<rect x="1" y="1" width="46" height="46" rx="11" fill="#D6453D" stroke="#231F2A" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' +
      '<path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)" stroke="none"/>' +
      '<ellipse cx="24" cy="40.5" rx="17" ry="2.6" fill="rgba(35,31,42,.24)" stroke="none"/>' +
      '<path d="M36 14.5l5-2.6M37.4 19.5l5.4-1M35.6 24.4l4.6.6" fill="none" stroke="#F6EBD3" stroke-width="1.6" stroke-linecap="round"/>' +
      '<path d="M25.5 19.4v2.8a7 3.4 0 0 0 14 0v-2.8" fill="#14111A" stroke="#231F2A" stroke-width="2" stroke-linejoin="round"/>' +
      '<ellipse cx="32.5" cy="19.4" rx="7" ry="3.4" fill="#3B3542" stroke="#231F2A" stroke-width="2"/>' +
      '<ellipse cx="32.5" cy="19.4" rx="3.6" ry="1.6" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="1.2"/>' +
      '<path d="M5.5 29v4a13 6.6 0 0 0 26 0v-4" fill="#C99A2E" stroke="#231F2A" stroke-width="2" stroke-linejoin="round"/>' +
      '<ellipse cx="18.5" cy="29" rx="13" ry="6.6" fill="#F2C641" stroke="#231F2A" stroke-width="2"/>' +
      '<ellipse cx="18.5" cy="29" rx="8.4" ry="4.1" fill="none" stroke="rgba(35,31,42,.22)" stroke-width="1.6"/>' +
      '<path d="M14.6 20.5v8.2a3.9 1.9 0 0 0 7.8 0v-8.2" fill="#C99A2E" stroke="#231F2A" stroke-width="2" stroke-linejoin="round"/>' +
      '<circle cx="18.5" cy="18" r="5.6" fill="#F2C641" stroke="#231F2A" stroke-width="2"/>' +
      '<path d="M15.6 16.6a3.2 3.2 0 0 1 2.2-2.2M9.6 26.4a9 4 0 0 1 4.4-2" fill="none" stroke="rgba(255,255,255,.65)" stroke-width="1.6" stroke-linecap="round"/>',
    bestLabel: (s) => { const v = s.get('stat:wins', 0); return v ? T(v + (v === 1 ? ' win' : ' wins'), v + '× gewonnen') : null; },
    controls: [
      { keys: ['Up', 'Down', 'Left', 'Right'], pad: ['dpad', 'stick'], touch: T('Drag on your half', 'Sleep over je helft'), do: T('Move your mallet', 'Je pusher bewegen') },
      { keys: ['W', 'A', 'S', 'D'], do: T('Also moves your mallet; together on one device the first player uses these', 'Beweegt ook je pusher; samen op één toestel gebruikt de eerste speler deze') },
      { keys: 'Space', pad: 'A', touch: T('Tap to start or continue', 'Tik om te starten of verder te gaan'), do: T('Start or pause', 'Starten of pauze') },
      { touch: T('Tap How to play or Settings', 'Tik op Uitleg of Instellingen'), do: T('Pause', 'Pauze') },
    ],
    help: T(`<p>Knock the puck into the slot at the far end. First to ${GOAL} goals wins (or choose 5 or 11).</p>
      <ul><li>Your mallet follows your finger or mouse but stays on your own half. Hit the puck while you move: the faster your mallet, the harder the shot.</li><li>Bounce the puck off the side rails to get past a defender.</li><li>After a goal, the puck goes to the player who let it in.</li><li>Together: put the device between you. Each player drags on their own half, or uses W A S D and the arrow keys.</li></ul>
      <p><b>Variants</b>: <b>Fast puck</b> (hardly any friction and a higher top speed) and <b>Wide goals</b>.</p>
      <p>In the <b>levels</b> you face a computer that keeps getting better. The bigger your win, the more stars.</p>`, `<p>Schiet de puck in het doel aan de overkant. Wie het eerst ${GOAL} goals maakt, wint (of kies 5 of 11).</p>
      <ul><li>Je pusher volgt je vinger of muis, maar blijft op je eigen helft. Raak de puck terwijl je beweegt: hoe sneller je pusher, hoe harder het schot.</li><li>Laat de puck via de zijkant stuiten om langs een verdediger te komen.</li><li>Na een goal krijgt de speler die hem doorliet de puck.</li><li>Samen: leg het toestel tussen jullie in. Ieder sleept op de eigen helft, of gebruikt W A S D en de pijltjes.</li></ul>
      <p><b>Varianten</b>: <b>Snelle puck</b> (bijna geen wrijving en een hogere topsnelheid) en <b>Brede doelen</b>.</p>
      <p>In de <b>levels</b> speel je tegen een computer die steeds beter wordt. Hoe groter je overwinning, hoe meer sterren.</p>`),
    css,
    tune: TUNE,
    levels: {
      count: 30,
      get: (n) => ahLevel(n),
      endless: (k, n) => ahLevel(n, k),
      worlds: [[T('Arcade Hall', 'Speelhal'), 1, 'hall'], [T('Ice Rink', 'IJsbaan'), 11, 'club'], [T('Neon League', 'Neonliga'), 21, 'arena']],
    },
    achievements: [
      { id: 'shutout', name: T('Clean Sheet', 'De nul gehouden'), desc: T('Beat the computer to 7 or more without letting in a goal.', 'Versla de computer tot 7 of meer zonder één tegengoal.'), icon: 'crown', test: (e) => e.mode !== 'local' && e.win && e.data && e.data.opp === 0 && e.data.goal >= 7 },
      { id: 'hard', name: T('Ice Cold', 'IJskoud'), desc: T('Beat the computer on Hard.', 'Versla de computer op Moeilijk.'), icon: 'trophy', test: (e) => e.mode !== 'local' && e.mode !== 'level' && e.win && e.options && e.options.ai === 'hard' },
      { id: 'comeback', name: 'Comeback', desc: T('Win after being three goals behind.', 'Win na een achterstand van drie goals.'), icon: 'flame', test: (e) => e.mode !== 'local' && e.win && e.data && e.data.maxBehind >= 3 },
      { id: 'rocket', name: T('Rocket Shot', 'Raketschot'), desc: T('Score with a shot at top speed.', 'Scoor met een schot op topsnelheid.'), icon: 'bolt', test: (e) => e.mode !== 'local' && e.data && e.data.rocket >= 1 },
      { id: 'banks', name: T('Off the Rail', 'Via de band'), desc: T('Score three goals off a side rail in one game.', 'Maak in één potje drie goals via de zijkant.'), icon: 'starFill', test: (e) => e.mode !== 'local' && e.data && e.data.banks >= 3 },
      { id: 'duo', name: T('Table for Two', 'Met z’n tweeën'), desc: T('Play a match together on one device.', 'Speel samen een potje op één toestel.'), icon: 'medal', test: (e) => e.mode === 'local' },
    ],
    mount(root, ctx) {
      const { h } = ctx;
      const local = ctx.mode === 'local' && ctx.players && ctx.players.length >= 2;
      const inLevel = ctx.mode === 'level';
      const variant = ctx.option('var', 'classic');
      const fast = variant === 'fast', wide = variant === 'wide';
      const GOAL_N = ctx.option('goal', GOAL);
      const A = local ? null : aiParams(inLevel ? ctx.option('skill', SKILL.normal) : SKILL[ctx.option('ai', 'normal')] ?? SKILL.normal);
      const names = local ? [ctx.players[0], ctx.players[1]] : [{ name: T('You', 'Jij') }, { name: 'Computer' }];
      const rm = App.reducedMotion();

      const bar = ctx.bar([{ key: 'a', label: names[0].name, value: 0, hl: true }, { key: 'b', label: names[1].name, value: 0 }, { key: 'g', label: T('Target', 'Doel'), value: GOAL_N }]);
      root.appendChild(bar);
      if (!inLevel) {
        const segs = [];
        if (!local) segs.push(ctx.optionSeg('ai', [['easy', T('Easy', 'Makkelijk')], ['normal', T('Normal', 'Normaal')], ['hard', T('Hard', 'Moeilijk')]], 'normal'));
        segs.push(ctx.optionSeg('goal', [[5, '5'], [7, '7'], [11, '11']], GOAL));
        segs.push(ctx.optionSeg('var', [['classic', T('Classic', 'Klassiek')], ['fast', T('Fast puck', 'Snelle puck')], ['wide', T('Wide goals', 'Brede doelen')]], 'classic'));
        root.appendChild(h('div', { class: 'g-row' }, segs));
      }
      const { wrap, cv, g } = ctx.canvas(W, H);
      wrap.classList.add('ah-wrap');
      const touch = matchMedia('(pointer: coarse)').matches;
      root.appendChild(h('div', { class: 'ah-hint' }, local ? (touch ? T('Each player drags on their own half', 'Ieder sleept op de eigen helft') : T('First player W A S D · second player arrow keys', 'Eerste speler W A S D · tweede speler pijltjes'))
        : touch ? T('Drag your mallet on your half', 'Sleep je pusher over je helft') : T('Mouse, arrow keys or W A S D', 'Muis, pijltjes of W A S D')));

      /* ---------- orientation: portrait, or turned a quarter on a wide screen ---------- */
      let land = false, CW = W, CH = H, dpr = 1;
      function layout() {
        const nl = innerWidth > innerHeight * 1.05 && innerWidth >= 560;
        const nd = Math.min(3, devicePixelRatio || 1);
        if (nl === land && nd === dpr && cv.width) return;
        land = nl; dpr = nd; CW = land ? H : W; CH = land ? W : H;
        cv.width = Math.round(CW * dpr); cv.height = Math.round(CH * dpr);
        cv.style.aspectRatio = CW + ' / ' + CH;
        wrap.classList.toggle('ah-land', land);
        fit();
      }
      // as big as fits under whatever the shell shows above the game, without scrolling
      function fit() {
        const top = wrap.getBoundingClientRect().top + scrollY, hint = wrap.nextSibling;
        const below = (hint && hint.getBoundingClientRect ? hint.getBoundingClientRect().height : 18) + 24;
        const fitW = Math.floor((innerHeight - top - below) * (land ? H / W : W / H));
        wrap.style.maxWidth = Math.min(land ? 1000 : 440, Math.max(land ? 320 : 240, fitW)) + 'px';
      }
      cv.width = 0;
      layout();
      ctx.on(window, 'resize', layout);
      // screen point → table (physics) point. Sideways, player 1 sits on the left: screen X = H − y, screen Y = x
      const toTable = (e) => {
        const r = cv.getBoundingClientRect(), X = ((e.clientX - r.left) / r.width) * CW, Y = ((e.clientY - r.top) / r.height) * CH;
        return land ? { x: Y, y: H - X } : { x: X, y: Y };
      };
      // an offset on screen (right, down) as an offset on the table, for shadows and highlights
      const scr = (dx, dy) => (land ? [dy, -dx] : [dx, dy]);

      /* ---------- state ---------- */
      let mr = MR, gw = GW, maxv = MAXV, fric = FRIC, bounce = BOUNCE;
      function refresh() {
        // read every frame, so the Sandbox sliders apply at once
        mr = ctx.tune('mallet');
        gw = Math.min(236, ctx.tune('goalW') * (wide ? 1.35 : 1));
        maxv = ctx.tune('puck') * (fast ? 1.2 : 1);
        fric = ctx.tune('glide') * (fast ? 0.25 : 1);
        bounce = ctx.tune('bounce');
      }
      refresh();
      const home = (side) => ({ x: W / 2, y: side === 0 ? H - RAIL - mr - 40 : RAIL + mr + 40 });
      const mal = [0, 1].map((side) => { const p = home(side); return { side, x: p.x, y: p.y, tx: p.x, ty: p.y, vx: 0, vy: 0, sq: 0, sqA: 0, keys: false, vmax: HAND }; });
      const puck = { x: W / 2, y: H / 2, vx: 0, vy: 0, live: false, spawn: 0 };
      const score = [0, 0];
      let state = 'ready', next = ctx.rand(2), goalT = 0, banner = null, maxBehind = 0, shake = 0;
      let lastHitter = -1, shotSpeed = 0, rails = 0, rocket = 0, banks = 0, hardest = [0, 0], hits = 0;
      const gflash = [0, 0]; // glow of the top and the bottom goal
      let trail = [], sparks = [], sndT = 0;
      let fxSeed = 7;
      const fr = () => ((fxSeed = (fxSeed * 16807) % 2147483647) / 2147483647); // looks only, never the game

      /* ---------- table geometry ---------- */
      function clampPt(x, y, side) {
        const r = mr;
        x = Math.max(RAIL + r, Math.min(W - RAIL - r, x));
        y = side === 0 ? Math.max(H / 2 + r, Math.min(H - RAIL - r, y)) : Math.max(RAIL + r, Math.min(H / 2 - r, y));
        const cx = x < W / 2 ? RAIL + CR : W - RAIL - CR, cy = y < H / 2 ? RAIL + CR : H - RAIL - CR;
        if ((x < W / 2 ? x < cx : x > cx) && (y < H / 2 ? y < cy : y > cy)) {
          const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy), lim = Math.max(0, CR - r);
          if (d > lim) { x = cx + (dx / d) * lim; y = cy + (dy / d) * lim; }
        }
        return [x, y];
      }
      // where the puck crosses a line after t seconds, folding the bounces off the side rails
      function predictX(t) {
        const L = RAIL + PR, span = W - 2 * RAIL - 2 * PR;
        let u = (puck.x + puck.vx * t - L) % (2 * span);
        if (u < 0) u += 2 * span;
        return L + (u > span ? 2 * span - u : u);
      }
      const capPuck = () => { const s = Math.hypot(puck.vx, puck.vy); if (s > maxv) { puck.vx *= maxv / s; puck.vy *= maxv / s; } };
      function reflect(nx, ny, e) {
        const vn = puck.vx * nx + puck.vy * ny;
        if (vn >= 0) return 0;
        puck.vx -= (1 + e) * vn * nx; puck.vy -= (1 + e) * vn * ny;
        return -vn;
      }
      /** Rails, rounded corners, goal posts and the inside of the slots. Returns how hard the puck hit something. */
      function walls() {
        let hit = 0, side = false;
        for (const [cx, cy, sx, sy] of [[RAIL + CR, RAIL + CR, -1, -1], [W - RAIL - CR, RAIL + CR, 1, -1], [RAIL + CR, H - RAIL - CR, -1, 1], [W - RAIL - CR, H - RAIL - CR, 1, 1]]) {
          if ((puck.x - cx) * sx <= 0 || (puck.y - cy) * sy <= 0) continue;
          const dx = puck.x - cx, dy = puck.y - cy, d = Math.hypot(dx, dy), lim = CR - PR;
          if (d > lim) { puck.x = cx + (dx / d) * lim; puck.y = cy + (dy / d) * lim; hit = Math.max(hit, reflect(-dx / d, -dy / d, bounce)); side = true; }
        }
        const L = RAIL + PR, R = W - RAIL - PR;
        if (puck.x < L) { puck.x = L; hit = Math.max(hit, reflect(1, 0, bounce)); side = true; }
        if (puck.x > R) { puck.x = R; hit = Math.max(hit, reflect(-1, 0, bounce)); side = true; }
        const half = gw / 2;
        for (const end of [0, 1]) {
          const wy = end === 0 ? RAIL : H - RAIL, s = end === 0 ? 1 : -1;
          const depth = (puck.y - wy) * s; // how far the puck is from this end's rail, into the table
          if (depth >= PR) continue;
          if (Math.abs(puck.x - W / 2) >= half) { puck.y = wy + s * PR; hit = Math.max(hit, reflect(0, s, bounce)); continue; }
          for (const px of [W / 2 - half, W / 2 + half]) {
            const dx = puck.x - px, dy = puck.y - wy, d = Math.hypot(dx, dy);
            if (d < PR && d > 1e-4) { puck.x = px + (dx / d) * PR; puck.y = wy + (dy / d) * PR; hit = Math.max(hit, reflect(dx / d, dy / d, bounce)); }
          }
          if (depth < 0) { // inside the slot: its walls keep the puck in
            const lim = Math.max(0, half - PR);
            if (puck.x < W / 2 - lim) { puck.x = W / 2 - lim; reflect(1, 0, 0.5); }
            if (puck.x > W / 2 + lim) { puck.x = W / 2 + lim; reflect(-1, 0, 0.5); }
          }
        }
        if (side && hit > 40) rails++;
        return hit;
      }
      /** Puck against a mallet that moved with (vx, vy): the mallet counts as infinitely heavy. */
      function strike(m) {
        const dx = puck.x - m.x, dy = puck.y - m.y, min = PR + mr, d2 = dx * dx + dy * dy;
        if (d2 >= min * min) return;
        const d = Math.sqrt(d2);
        const nx = d > 1e-3 ? dx / d : 0, ny = d > 1e-3 ? dy / d : m.side === 0 ? -1 : 1;
        puck.x = m.x + nx * min; puck.y = m.y + ny * min;
        const vn = (puck.vx - m.vx) * nx + (puck.vy - m.vy) * ny;
        if (vn >= 0) return;
        puck.vx -= (1 + HIT_E) * vn * nx; puck.vy -= (1 + HIT_E) * vn * ny;
        capPuck();
        onHit(m, -vn, nx, ny);
      }
      // a puck squeezed between a mallet and a rail: the rail wins, the mallet gives way
      function unpin(m) {
        const dx = puck.x - m.x, dy = puck.y - m.y, min = PR + mr, d = Math.hypot(dx, dy);
        if (d >= min || d < 1e-3) return;
        [m.x, m.y] = clampPt(puck.x - (dx / d) * min, puck.y - (dy / d) * min, m.side);
      }

      /* ---------- feedback ---------- */
      function onHit(m, s, nx, ny) {
        const rel = Math.min(1, s / maxv), sp = Math.hypot(puck.vx, puck.vy);
        m.sq = Math.max(m.sq, Math.min(1, rel * 1.6)); m.sqA = Math.atan2(ny, nx);
        if (s > 120) burst(m.x + nx * mr, m.y + ny * mr, Math.round(4 + rel * 12), nx, ny, rel > 0.6 ? '#FFD45A' : '#FFFFFF');
        if (sndT <= 0 && s > 30) { ctx.tone(250 + rel * 560, 0.05 + rel * 0.04, 'triangle', 0.03 + rel * 0.08); sndT = 0.04; }
        if (s > 200 && (local || m.side === 0)) ctx.vibrate(rel > 0.6 ? 14 : 7);
        if (rel > 0.75 && !rm) shake = Math.max(shake, rel * 3);
        lastHitter = m.side; shotSpeed = sp; rails = 0; hits++;
        hardest[m.side] = Math.max(hardest[m.side], sp);
      }
      function burst(x, y, n, nx, ny, col) {
        for (let i = 0; i < n; i++) {
          const a = Math.atan2(ny, nx) + (fr() - 0.5) * 2.4, v = 80 + fr() * 260;
          sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.25 + fr() * 0.3, col });
        }
      }

      /* ---------- the computer (top mallet) ---------- */
      const ai = { x: W / 2, y: RAIL + MR + 40, t: 0.6, strike: false, bank: 0, aim: 0, miss: 0 };
      function aiThink() {
        const m = mal[1], r = mr, errK = A.err * ctx.tune('aiErr');
        const jit = () => (ctx.rng.next() - 0.5) * 2 * errK;
        const yD = RAIL + r + 22; // its line in front of the goal
        if (!puck.live) { ai.x = W / 2 + jit() * 0.5; ai.y = yD + 10; ai.strike = false; return; }
        const look = Math.min(0.12, A.react), px = puck.x + puck.vx * look, py = puck.y + puck.vy * look;
        const sp = Math.hypot(puck.vx, puck.vy);
        // 1. the puck is in the other half: stay between it and the goal, ready for where it will come
        if (py > H / 2 + PR * 0.5) {
          let x = W / 2 + (puck.x - W / 2) * 0.4;
          if (puck.vy < -20) x = x * 0.4 + predictX((puck.y - yD) / -puck.vy) * 0.6;
          ai.x = x + jit(); ai.y = yD + A.aggr * 36; ai.strike = false;
          return;
        }
        // 2. a hard shot on its goal: block it on the line
        if (puck.vy < -260 && sp > 420 + A.aggr * 300 && puck.y > m.y) {
          ai.x = predictX(Math.max(0, (puck.y - yD) / -puck.vy)) + jit(); ai.y = yD; ai.strike = false;
          return;
        }
        // 3. attack: get behind the puck on the line to the goal (or to its mirror image in a side rail) and drive through
        if (!ai.strike) {
          ai.strike = true;
          ai.bank = ctx.rng.next() < A.aggr * 0.35 ? (ctx.rng.next() < 0.5 ? -1 : 1) : 0;
          ai.miss = ctx.rng.next() < A.whiff ? jit() * 3 : 0;
          ai.aim = jit();
        }
        let gx = W / 2 + ai.aim * 0.8;
        if (ai.bank) { const wx = ai.bank < 0 ? RAIL + PR : W - RAIL - PR; gx = 2 * wx - gx; }
        let dx = gx - px, dy = H - RAIL - py;
        const dl = Math.hypot(dx, dy) || 1;
        dx /= dl; dy /= dl;
        const reach = PR + r, rx = m.x - px, ry = m.y - py, along = rx * dx + ry * dy, lat = rx * dy - ry * dx;
        if (along < -reach * 0.55 && Math.abs(lat) < reach * 0.55) { ai.x = px + dx * 70 + ai.miss; ai.y = py + dy * 70; }
        else if (along > -reach * 0.3) {
          const s = lat >= 0 ? 1 : -1; // go round the puck on the side the mallet is on
          ai.x = px + dy * s * (reach + 14) - dx * reach * 0.6; ai.y = py - dx * s * (reach + 14) - dy * reach * 0.6;
        } else { ai.x = px - dx * (reach + 4); ai.y = py - dy * (reach + 4); }
      }
      function aiMove(dt) {
        ai.t -= dt;
        if (ai.t <= 0) { ai.t = A.react * (0.7 + ctx.rng.next() * 0.6); aiThink(); }
        const m = mal[1];
        m.tx = ai.x; m.ty = ai.y; m.vmax = A.speed * ctx.tune('aiSpeed');
      }

      /* ---------- input ---------- */
      const owner = new Map();
      const sideAt = (p) => (local && p.y < H / 2 ? 1 : 0);
      const aimAt = (s, p) => { const m = mal[s]; m.keys = false; m.tx = p.x; m.ty = p.y; };
      ctx.on(cv, 'pointerdown', (e) => {
        e.preventDefault();
        const p = toTable(e), s = sideAt(p);
        owner.set(e.pointerId, s); aimAt(s, p);
        try { cv.setPointerCapture(e.pointerId); } catch (_) {}
        if (state === 'ready') start();
      });
      ctx.on(cv, 'pointermove', (e) => {
        if (owner.has(e.pointerId)) aimAt(owner.get(e.pointerId), toTable(e));
        else if (!local && e.pointerType === 'mouse') aimAt(0, toTable(e));
      });
      const release = (e) => owner.delete(e.pointerId);
      ctx.on(cv, 'pointerup', release);
      ctx.on(cv, 'pointercancel', release);
      const held = new Set();
      // ArrowUp/Down/Left/Right and W A S D as directions on the screen: [arrow keys?, right, down]
      const DIRS = { arrowup: [1, 0, -1], arrowdown: [1, 0, 1], arrowleft: [1, -1, 0], arrowright: [1, 1, 0], w: [0, 0, -1], s: [0, 0, 1], a: [0, -1, 0], d: [0, 1, 0] };
      ctx.keys((e) => {
        // Space and Enter start and pause; ArrowUp/Down/Left/Right and W A S D move a mallet while held
        if (e.key === ' ' || e.key === 'Enter') {
          if (e.key === 'Enter' && state !== 'ready' && state !== 'paused') return;
          e.preventDefault();
          if (state === 'play' || state === 'goal') pause(); else start();
          return;
        }
        const k = e.key.toLowerCase();
        if (!DIRS[k] || e.metaKey || e.ctrlKey || e.altKey) return;
        e.preventDefault();
        held.add(k);
        if (state === 'ready') start();
      });
      ctx.on(window, 'keyup', (e) => held.delete(e.key.toLowerCase()));
      function keyMove(dt) {
        for (const s of [0, 1]) {
          let sx = 0, sy = 0;
          for (const k of held) { const d = DIRS[k]; if (d && (local ? (d[0] === 1 ? 1 : 0) : 0) === s) { sx += d[1]; sy += d[2]; } }
          if (!sx && !sy) continue;
          if (!local && s === 1) continue;
          const m = mal[s], l = Math.hypot(sx, sy), [dx, dy] = land ? [sy / l, -sx / l] : [sx / l, sy / l];
          if (!m.keys) { m.keys = true; m.tx = m.x; m.ty = m.y; }
          [m.tx, m.ty] = clampPt(m.tx + dx * KEYV * dt, m.ty + dy * KEYV * dt, s);
        }
      }

      /* ---------- overlay, start and pause ---------- */
      const ov = h('div', { class: 'overlay' });
      const showOverlay = (title, text) => { ov.replaceChildren(h('div', null, h('h3', null, title), h('p', null, text))); if (!ov.parentNode) wrap.appendChild(ov); wrap.classList.remove('ah-live'); };
      const sides = land ? T(`${names[0].name} plays from the left, ${names[1].name} from the right. First to ${GOAL_N}.`, `${names[0].name} speelt van links, ${names[1].name} van rechts. Eerst tot ${GOAL_N}.`)
        : T(`${names[0].name} plays from the bottom, ${names[1].name} from the top. First to ${GOAL_N}.`, `${names[0].name} speelt van onderen, ${names[1].name} van boven. Eerst tot ${GOAL_N}.`);
      showOverlay(T('Tap to start', 'Tik om te starten'), local ? sides : T(`First to ${GOAL_N} goals`, `Eerst tot ${GOAL_N} goals`));
      ctx.on(ov, 'pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); start(); });
      let resume = 'play';
      function start() {
        if (state === 'ready') { state = 'play'; ov.remove(); wrap.classList.add('ah-live'); serve(next); ctx.sfx.tap(); }
        else if (state === 'paused') { state = resume; ov.remove(); wrap.classList.add('ah-live'); }
      }
      function pause() { if (state === 'play' || state === 'goal') { resume = state; state = 'paused'; held.clear(); showOverlay(T('Paused', 'Pauze'), T('Tap to continue', 'Tik om verder te gaan')); } }
      ctx.on(document, 'visibilitychange', () => { if (document.hidden) pause(); });
      ctx.on(window, 'blur', () => { held.clear(); pause(); });

      /* ---------- the match ---------- */
      function serve(side) {
        // the puck waits in the half of the player who let the last one in (at the start: drawn by lot)
        puck.x = W / 2; puck.y = side === 0 ? H * 0.7 : H * 0.3; puck.vx = puck.vy = 0; puck.live = true; puck.spawn = 1;
        const m = mal[side];
        if (Math.hypot(m.x - puck.x, m.y - puck.y) < PR + mr + 6) puck.x = W / 2 + (m.x <= W / 2 ? 1 : -1) * (PR + mr + 10);
        trail = []; lastHitter = -1; rails = 0; ai.t = 0.45; ai.strike = false;
        state = 'play';
      }
      function goal(scorer) {
        puck.live = false; state = 'goal'; goalT = 1.6;
        const end = scorer === 0 ? 0 : 1; // the top slot when the bottom player scores
        gflash[end] = 1;
        burst(W / 2, end === 0 ? RAIL : H - RAIL, rm ? 10 : 26, 0, end === 0 ? 1 : -1, '#FFD45A');
        score[scorer]++;
        bar.set(scorer === 0 ? 'a' : 'b', score[scorer]);
        maxBehind = Math.max(maxBehind, score[1] - score[0]);
        if (lastHitter === scorer && (local || scorer === 0)) {
          if (shotSpeed >= maxv * 0.95) rocket++;
          if (rails > 0) banks++;
        }
        banner = { t: 0, scorer };
        next = 1 - scorer;
        if (!local) (scorer === 0 ? ctx.sfx.good : ctx.sfx.bad)(); else ctx.sfx.good();
        ctx.tone(392, 0.16, 'square', 0.04); ctx.timeout(() => ctx.tone(587, 0.28, 'square', 0.04), 130);
        ctx.vibrate([20, 40, 20]);
        if (!rm) shake = 6;
      }
      function end(winner) {
        state = 'over';
        const kmh = (v) => Math.round(v * 0.036) + ' km/h';
        const data = { opp: score[1], mine: score[0], goal: GOAL_N, maxBehind, rocket, banks, hits };
        const stats = [[names[0].name, score[0]], [names[1].name, score[1]], [T('Hardest shot', 'Hardste schot'), kmh(local ? Math.max(hardest[0], hardest[1]) : hardest[0])]];
        ctx.timeout(() => {
          if (local) return ctx.finish({ win: true, winner, ranking: [winner, 1 - winner], points: score.slice(), title: T(`${names[winner].name} wins`, `${names[winner].name} wint`), text: T(`${score[0]} to ${score[1]}.`, `${score[0]} tegen ${score[1]}.`), stats, data });
          const win = winner === 0;
          if (win && !inLevel) ctx.setStat('wins', ctx.stat('wins', 0) + 1);
          ctx.finish({ win, score: score[0] - score[1], data, title: win ? T('You won', 'Gewonnen') : T('You lost', 'Verloren'), text: win ? T(`${score[0]} to ${score[1]}. Well played.`, `${score[0]} tegen ${score[1]}. Mooi gespeeld.`) : T(`${score[0]} to ${score[1]}. Give it another go.`, `${score[0]} tegen ${score[1]}. Probeer het nog eens.`), stats });
        }, 500);
      }

      /* ---------- physics ---------- */
      function step(dt) {
        refresh();
        keyMove(dt);
        if (A) aiMove(dt);
        // how far things move this frame decides the number of sub-steps (at most 4 px each)
        let dist = puck.live ? Math.hypot(puck.vx, puck.vy) * dt : 0;
        for (const m of mal) {
          [m.gx, m.gy] = clampPt(m.tx, m.ty, m.side);
          dist = Math.max(dist, Math.min(Math.hypot(m.gx - m.x, m.gy - m.y), m.vmax * dt));
        }
        const n = Math.min(80, Math.max(1, Math.ceil(dist / 4))), sdt = dt / n;
        for (let k = 0; k < n; k++) {
          for (const m of mal) {
            const ox = m.x, oy = m.y, dx = m.gx - m.x, dy = m.gy - m.y, d = Math.hypot(dx, dy), lim = m.vmax * sdt;
            if (d > lim) { m.x += (dx / d) * lim; m.y += (dy / d) * lim; } else { m.x = m.gx; m.y = m.gy; }
            [m.x, m.y] = clampPt(m.x, m.y, m.side);
            m.vx = (m.x - ox) / sdt; m.vy = (m.y - oy) / sdt;
          }
          if (!puck.live) continue;
          puck.x += puck.vx * sdt; puck.y += puck.vy * sdt;
          for (const m of mal) strike(m);
          const hit = walls();
          for (const m of mal) unpin(m);
          if (hit > 60 && sndT <= 0) { const rel = Math.min(1, hit / maxv); ctx.tone(150 + rel * 170, 0.04, 'sine', 0.02 + rel * 0.05); sndT = 0.04; if (hit > 400) burst(puck.x, puck.y, 4, 0, 0, '#FFFFFF'); }
          if (puck.y < RAIL - PR * 0.6) return goal(0);
          if (puck.y > H - RAIL + PR * 0.6) return goal(1);
        }
        if (!puck.live) return;
        const f = Math.max(0, 1 - fric * dt);
        puck.vx *= f; puck.vy *= f;
        // a slow puck in the mouth of a slot drops in, as on a real table
        if (Math.abs(puck.x - W / 2) < gw / 2 && Math.hypot(puck.vx, puck.vy) < 90) {
          if (puck.y < RAIL + PR) puck.vy -= 320 * dt;
          else if (puck.y > H - RAIL - PR) puck.vy += 320 * dt;
        }
      }

      let frames = 0;
      ctx.loop((dt) => {
        if (document.querySelector('.modal-bg')) pause(); // the help or the settings are open (touch has no pause key)
        if (++frames % 30 === 1) fit(); // the bars above may still change size after the first frame
        if (state === 'play' || state === 'goal') {
          step(dt);
          if (state === 'goal') {
            goalT -= dt;
            if (goalT <= 0) { const w = score[0] >= GOAL_N ? 0 : score[1] >= GOAL_N ? 1 : -1; if (w >= 0) end(w); else serve(next); }
          }
        }
        // effects
        sndT -= dt;
        for (const m of mal) m.sq = Math.max(0, m.sq - dt * 6);
        gflash[0] = Math.max(0, gflash[0] - dt * 0.8); gflash[1] = Math.max(0, gflash[1] - dt * 0.8);
        puck.spawn = Math.max(0, puck.spawn - dt * 2.5);
        shake = Math.max(0, shake - dt * 20);
        if (banner) { banner.t += dt; if (banner.t > 1.6 && state !== 'over') banner = null; }
        if (puck.live) { trail.push([puck.x, puck.y, Math.hypot(puck.vx, puck.vy)]); if (trail.length > (rm ? 5 : 12)) trail.shift(); } else trail = [];
        for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.9; s.vy *= 0.9; s.life -= dt; }
        sparks = sparks.filter((s) => s.life > 0);
        draw();
      });

      /* ---------- drawing ---------- */
      let font = null, bg = null, bgKey = '';
      const rr = (c, x, y, w, hh, r) => { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, hh, r) : c.rect(x, y, w, hh); };
      const circle = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); };
      const pcol = (i) => (local && names[i].color) || (i === 0 ? '#E0503F' : '#2E9C9A');
      /** The table itself, drawn once into its own canvas (again when the goal width, the theme or the screen changes). */
      function table() {
        const dark = document.documentElement.dataset.theme === 'dark';
        const key = gw + '|' + dpr + '|' + dark;
        if (key === bgKey) return bg;
        bgKey = key;
        bg = bg || document.createElement('canvas');
        bg.width = Math.round(W * dpr); bg.height = Math.round(H * dpr);
        const b = bg.getContext('2d');
        b.setTransform(dpr, 0, 0, dpr, 0, 0);
        b.clearRect(0, 0, W, H);
        // rail
        b.fillStyle = '#22324F'; rr(b, 0, 0, W, H, 24); b.fill();
        b.strokeStyle = 'rgba(255, 255, 255, .14)'; b.lineWidth = 2; rr(b, 4, 4, W - 8, H - 8, 20); b.stroke();
        // surface with the air holes
        b.save(); rr(b, RAIL, RAIL, W - 2 * RAIL, H - 2 * RAIL, CR); b.clip();
        const sg = b.createLinearGradient(0, 0, W, H);
        sg.addColorStop(0, dark ? '#D5E5EF' : '#F1F8FC'); sg.addColorStop(1, dark ? '#BCD3E2' : '#DCEBF4');
        b.fillStyle = sg; b.fillRect(0, 0, W, H);
        b.fillStyle = 'rgba(58, 120, 201, .2)';
        for (let y = RAIL + 10; y < H - RAIL; y += 18) for (let x = RAIL + 10 + ((((y - RAIL - 10) / 18) % 2) * 9); x < W - RAIL; x += 18) { circle(b, x, y, 1.3); b.fill(); }
        // markings: centre line, centre circle, creases in front of the goals
        b.fillStyle = '#D6453D'; b.fillRect(RAIL, H / 2 - 2.5, W - 2 * RAIL, 5);
        b.strokeStyle = '#3A78C9'; b.lineWidth = 3;
        circle(b, W / 2, H / 2, 54); b.stroke();
        b.fillStyle = '#3A78C9'; circle(b, W / 2, H / 2, 6); b.fill();
        b.beginPath(); b.arc(W / 2, RAIL, gw / 2 + 24, 0, Math.PI); b.stroke();
        b.beginPath(); b.arc(W / 2, H - RAIL, gw / 2 + 24, Math.PI, Math.PI * 2); b.stroke();
        b.strokeStyle = 'rgba(58, 120, 201, .35)'; b.lineWidth = 2;
        for (const y of [H * 0.3, H * 0.7]) { b.beginPath(); b.moveTo(RAIL, y); b.lineTo(W - RAIL, y); b.stroke(); }
        b.restore();
        b.strokeStyle = INK; b.lineWidth = 2.5; rr(b, RAIL, RAIL, W - 2 * RAIL, H - 2 * RAIL, CR); b.stroke();
        // the slots and their posts
        for (const y of [-6, H - RAIL - 1]) {
          b.fillStyle = '#0B0F18'; rr(b, W / 2 - gw / 2, y, gw, RAIL + 7, 5); b.fill();
          b.strokeStyle = INK; b.lineWidth = 2; b.stroke();
        }
        for (const y of [RAIL, H - RAIL]) for (const x of [W / 2 - gw / 2, W / 2 + gw / 2]) {
          b.fillStyle = '#C9D2DC'; circle(b, x, y, 4.5); b.fill(); b.strokeStyle = INK; b.lineWidth = 1.8; b.stroke();
        }
        b.strokeStyle = INK; b.lineWidth = 3; rr(b, 1.5, 1.5, W - 3, H - 3, 23); b.stroke();
        return bg;
      }
      function say(txt, x, y, size, flip, fill, stroke) {
        g.save(); g.translate(x, y);
        if (land) g.rotate(-Math.PI / 2); else if (flip) g.rotate(Math.PI);
        g.font = '800 ' + size + 'px ' + font; g.textAlign = 'center'; g.textBaseline = 'middle';
        if (stroke) { g.lineJoin = 'round'; g.lineWidth = size * 0.16; g.strokeStyle = stroke; g.strokeText(txt, 0, 0); }
        g.fillStyle = fill; g.fillText(txt, 0, 0);
        g.restore();
      }
      function drawMallet(m) {
        const r = mr, col = pcol(m.side), [shx, shy] = scr(3, 5), [hx, hy] = scr(-1, -1);
        g.save(); g.translate(m.x, m.y);
        g.fillStyle = 'rgba(20, 30, 50, .25)'; g.beginPath(); g.ellipse(shx, shy, r, r, 0, 0, Math.PI * 2); g.fill();
        if (m.sq > 0.01 && !rm) { g.rotate(m.sqA); g.scale(1 - 0.16 * m.sq, 1 + 0.08 * m.sq); g.rotate(-m.sqA); }
        g.fillStyle = col; circle(g, 0, 0, r); g.fill();
        g.strokeStyle = 'rgba(0, 0, 0, .2)'; g.lineWidth = r * 0.16; circle(g, 0, 0, r * 0.8); g.stroke();
        g.strokeStyle = INK; g.lineWidth = 2.5; circle(g, 0, 0, r); g.stroke();
        g.fillStyle = 'rgba(0, 0, 0, .22)'; circle(g, shx * 0.5, shy * 0.5, r * 0.46); g.fill();
        g.fillStyle = col; circle(g, 0, 0, r * 0.46); g.fill();
        g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
        g.fillStyle = 'rgba(255, 255, 255, .55)'; circle(g, hx * r * 0.16, hy * r * 0.16, r * 0.14); g.fill();
        g.strokeStyle = 'rgba(255, 255, 255, .4)'; g.lineWidth = 2.5; g.beginPath();
        const a0 = Math.atan2(hy, hx);
        g.arc(0, 0, r * 0.72, a0 - 0.5, a0 + 0.5); g.stroke();
        g.restore();
      }
      function drawPuck() {
        const sp = Math.hypot(puck.vx, puck.vy), k = Math.min(1, sp / maxv), [shx, shy] = scr(2.5, 4), [hx, hy] = scr(-1, -1);
        // trail
        if (trail.length > 1 && sp > 200) {
          for (let i = 1; i < trail.length; i++) {
            const f = i / trail.length, s = Math.min(1, trail[i][2] / maxv);
            g.strokeStyle = s > 0.7 ? `rgba(255, 150, 40, ${f * 0.55 * s})` : `rgba(70, 110, 170, ${f * 0.35 * s})`;
            g.lineWidth = PR * 2 * f * 0.85; g.lineCap = 'round';
            g.beginPath(); g.moveTo(trail[i - 1][0], trail[i - 1][1]); g.lineTo(trail[i][0], trail[i][1]); g.stroke();
          }
        }
        const blink = puck.spawn > 0 && !rm;
        if (blink) { g.strokeStyle = `rgba(255, 212, 90, ${puck.spawn})`; g.lineWidth = 3; circle(g, puck.x, puck.y, PR + (1 - puck.spawn) * 26); g.stroke(); }
        if (k > 0.65) {
          const gr = g.createRadialGradient(puck.x, puck.y, PR * 0.5, puck.x, puck.y, PR * 2.6);
          gr.addColorStop(0, `rgba(255, 190, 60, ${(k - 0.65) * 1.6})`); gr.addColorStop(1, 'rgba(255, 190, 60, 0)');
          g.fillStyle = gr; circle(g, puck.x, puck.y, PR * 2.6); g.fill();
        }
        g.fillStyle = 'rgba(20, 30, 50, .28)'; circle(g, puck.x + shx, puck.y + shy, PR); g.fill();
        g.fillStyle = '#2B2633'; circle(g, puck.x, puck.y, PR); g.fill();
        g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
        g.strokeStyle = 'rgba(255, 255, 255, .22)'; g.lineWidth = 2; circle(g, puck.x, puck.y, PR * 0.6); g.stroke();
        g.fillStyle = 'rgba(255, 255, 255, .45)'; circle(g, puck.x + hx * 5, puck.y + hy * 5, 2.6); g.fill();
      }
      function drawGoalGlow(end) {
        const f = gflash[end];
        if (f <= 0) return;
        const y = end === 0 ? RAIL : H - RAIL, pulse = rm ? 1 : 0.75 + 0.25 * Math.sin((1 - f) * 28);
        const gr = g.createRadialGradient(W / 2, y, 4, W / 2, y, gw * 0.9);
        gr.addColorStop(0, `rgba(255, 212, 90, ${0.85 * f * pulse})`); gr.addColorStop(1, 'rgba(255, 212, 90, 0)');
        g.fillStyle = gr; g.fillRect(0, end === 0 ? 0 : H - gw, W, gw);
        g.strokeStyle = `rgba(255, 230, 140, ${f})`; g.lineWidth = 4;
        rr(g, W / 2 - gw / 2 - 2, end === 0 ? -6 : H - RAIL - 3, gw + 4, RAIL + 9, 6); g.stroke();
      }
      function drawBanner() {
        if (!banner) return;
        const t = banner.t, a = t > 1.3 && state !== 'over' ? Math.max(0, 1 - (t - 1.3) / 0.3) : 1;
        const p = Math.min(1, t / 0.22), k = rm ? 1 : 1 + 0.18 * Math.sin(p * Math.PI) * (1 - p) * 2 - (1 - p) * 0.6;
        const who = banner.scorer, col = pcol(who);
        const sub = local ? T(`${names[who].name} scores`, `${names[who].name} scoort`) : who === 0 ? T('You score', 'Jij scoort') : T('The computer scores', 'De computer scoort');
        const spots = local && !land ? [[H * 0.66, false], [H * 0.34, true]] : [[H / 2, false]];
        for (const [y, flip] of spots) {
          g.save(); g.globalAlpha = a; g.translate(W / 2, y);
          if (land) g.rotate(-Math.PI / 2); else if (flip) g.rotate(Math.PI);
          g.scale(k, k);
          g.fillStyle = 'rgba(0, 0, 0, .3)'; rr(g, -118, -36, 236, 80, 18); g.fill();
          g.fillStyle = '#FBF6EA'; rr(g, -118, -40, 236, 80, 18); g.fill();
          g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
          g.font = '900 34px ' + font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
          g.lineWidth = 6; g.strokeStyle = INK; g.strokeText(T('GOAL!', 'GOAL!'), 0, -12);
          g.fillStyle = col; g.fillText(T('GOAL!', 'GOAL!'), 0, -12);
          g.font = '700 15px ' + font; g.fillStyle = INK; g.fillText(sub + ' · ' + score[0] + '–' + score[1], 0, 20);
          g.restore();
        }
      }
      function draw() {
        font = font || ctx.css('--font') || 'system-ui, sans-serif';
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, CW, CH);
        if (shake > 0) g.translate((fr() - 0.5) * shake, (fr() - 0.5) * shake);
        if (land) g.transform(0, 1, -1, 0, H, 0); // table (x, y) → screen (H − y, x)
        g.drawImage(table(), 0, 0, W, H);
        drawGoalGlow(0); drawGoalGlow(1);
        // the score, big and faint, in each half
        const faint = 'rgba(34, 50, 79, .1)', flipTop = local && !land;
        say(String(score[1]), W / 2, H * 0.25, 96, flipTop, faint);
        say(String(score[0]), W / 2, H * 0.75, 96, false, faint);
        if (puck.live || state === 'ready') drawPuck();
        drawMallet(mal[1]); drawMallet(mal[0]);
        for (const s of sparks) { g.fillStyle = s.col; g.globalAlpha = Math.min(1, s.life * 3); circle(g, s.x, s.y, 1.5 + s.life * 4); g.fill(); }
        g.globalAlpha = 1;
        drawBanner();
      }
      // the puck waits on the side that starts, before the first tap
      puck.y = next === 0 ? H * 0.7 : H * 0.3;
    },
  });
})();
