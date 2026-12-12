/* Hoops: flick the ball into the basket. 60 seconds, streaks for extra points.
   The shooting spots come from ctx.rng, so daily challenges and duels are the same for everyone. */
(function (App) {
  'use strict';
  const T = App.T;
  const W = 360, H = 480, R = 11, FLOOR = 440, G = 900, ROUND = 60;
  const BOARD_X = 318, BOARD_W = 7, RIM_BACK = 312, RIM_R = 3;
  const MAX_V = 1050, POW = 7.5; // full power at a pull of 140 px
  /* Sandbox values (docs/game-contract.md). The ball moves in steps of at most 4 px (see physics), so a harder throw still
     hits the rim. Tested at every corner: from every spot a basket can be made (the hardest throw grows with gravity, see
     maxV), the narrowest rim still lets the ball through, and the moving hoop keeps its board on the court. */
  const pct = (d) => (v) => Math.round((v / d) * 100) + '%';
  const TUNE = [
    { key: 'time', name: T('Round time', 'Speeltijd'), min: 15, max: 180, step: 5, def: ROUND, restart: true, fmt: (v) => v + ' s' },
    { key: 'grav', name: T('Gravity', 'Zwaartekracht'), min: 400, max: 1600, step: 25, def: G, fmt: pct(G) },
    { key: 'power', name: T('Throwing power', 'Werpkracht'), desc: T('How hard you throw for the same pull.', 'Hoe hard je gooit bij dezelfde trek.'), min: 0.75, max: 1.6, step: 0.05, def: 1, fmt: pct(1) },
    { key: 'rim', name: T('Rim size', 'Grootte van de ring'), min: 0.75, max: 2, step: 0.05, def: 1, fmt: pct(1) },
    { key: 'move', name: T('Moving hoop', 'Bewegende basket'), desc: T('How far the basket moves up and down, on top of Hard.', 'Hoe ver de basket op en neer beweegt, bovenop Moeilijk.'), min: 0, max: 40, step: 5, def: 0, fmt: (v) => '+' + v + ' px' },
  ];
  const WAIT_MAX = 8000; // ms to wait for the opponent's 'ready' in a race
  /* Offline opponent: a shot every few seconds with a hit rate per level. */
  const AI = {
    easy: { every: 3.4, hit: 0.4, three: 0.15, swish: 0.2 },
    normal: { every: 2.9, hit: 0.55, three: 0.25, swish: 0.3 },
    hard: { every: 2.5, hit: 0.7, three: 0.35, swish: 0.4 },
  };
  const LEVELS = {
    easy: { front: 258, move: 0, preview: 0.55 },
    normal: { front: 266, move: 0, preview: 0.3 },
    hard: { front: 266, move: 55, preview: 0.22 },
  };

  /* ---------- levels: 40 in four worlds ----------
     goal: 'points' (score target points before the clock runs out) or, with a fixed number of balls (balls > 0, no clock),
     'baskets', 'swish' or 'threes' (make target of them). zone 'three': every shot from behind the line. move: how far the
     hoop moves up and down, rim: its size, wind: a steady push on the ball in the air (px/s², + towards the hoop). */
  const HOOPS_WORLDS = [[T('Warm-up', 'Opwarmen'), 1], [T('Sharpshooter', 'Scherpschutter'), 11], [T('Moving Hoop', 'Bewegende basket'), 21], [T('Street Court', 'Straatveld'), 31]];
  // [goal, target, time or balls, move, wind, rim, zone]
  const HOOPS_LV = [
    ['points', 6, 60], ['points', 8, 60], ['points', 10, 60], ['points', 12, 60], ['points', 14, 60],
    ['points', 14, 45], ['points', 16, 50], ['points', 18, 55], ['points', 20, 60], ['points', 24, 60],
    ['baskets', 3, 6], ['baskets', 4, 7], ['threes', 2, 6, 0, 0, 1, 'three'], ['baskets', 5, 8], ['swish', 2, 8],
    ['threes', 3, 7, 0, 0, 1, 'three'], ['baskets', 6, 9], ['swish', 3, 8], ['threes', 4, 8, 0, 0, 1, 'three'], ['baskets', 8, 10],
    ['points', 12, 60, 20], ['baskets', 4, 8, 25], ['points', 16, 60, 30], ['swish', 2, 8, 30], ['points', 18, 50, 35],
    ['baskets', 5, 8, 40], ['threes', 3, 8, 40, 0, 1, 'three'], ['points', 22, 60, 45], ['baskets', 6, 9, 50], ['points', 24, 50, 55],
    ['points', 12, 60, 0, 50], ['baskets', 4, 8, 0, -50], ['points', 14, 60, 0, 70, 0.9], ['swish', 2, 8, 0, -40, 0.9], ['baskets', 5, 8, 20, 80],
    ['threes', 3, 8, 0, -70, 1, 'three'], ['points', 18, 60, 25, 90, 0.85], ['baskets', 6, 9, 0, -90, 0.85], ['swish', 3, 9, 35, 60, 0.9], ['points', 24, 60, 40, -100, 0.8],
  ];
  function hoopsOptions(n) {
    const [goal, target, amount, move = 0, wind = 0, rim = 1, zone = 'any'] = HOOPS_LV[Math.max(0, Math.min(HOOPS_LV.length - 1, n - 1))];
    const timed = goal === 'points';
    return { level: n <= 5 ? 'easy' : 'normal', goal, target, time: timed ? amount : 0, balls: timed ? 0 : amount, move, wind, rim, zone };
  }
  /** Star thresholds: points for a timed level, baskets (of the goal's kind) for a level with a fixed number of balls. */
  const hoopsStars = (o) => (o.balls ? [o.target, Math.min(o.balls, o.target + 1), Math.min(o.balls, o.target + 2)] : [o.target, Math.round(o.target * 1.4), Math.round(o.target * 1.8)]);
  const HOOPS_GOAL = {
    baskets: (k) => T(k + ' baskets', k + ' baskets'),
    swish: (k) => T(k + ' swishes', k + ' swishes'),
    threes: (k) => T(k + ' three-pointers', k + ' driepunters'),
  };
  /* Endless level k (after 40): the four goals in turn, with targets rising towards 26 points or 7 baskets, a hoop that
     moves further on odd levels (towards 60 px), wind from either side rising towards 110 and a rim shrinking towards 78%. */
  function hoopsEndless(k) {
    const G = App.levels, goal = G.cycle(k, ['points', 'baskets', 'swish', 'threes', 'baskets', 'points']);
    const up = (a, b) => Math.round(G.grow(k, a, b, 30));
    const target = { points: up(18, 26), baskets: up(5, 7), swish: up(2, 4), threes: up(3, 5) }[goal];
    const balls = { points: 0, baskets: target + 3, swish: target + 6, threes: target + 5 }[goal];
    return {
      level: 'normal', goal, target, time: balls ? 0 : 60, balls,
      move: k % 2 ? up(25, 60) : 0, wind: (k % 4 < 2 ? 1 : -1) * up(50, 110),
      rim: Math.round(G.grow(k, 0.9, 0.78, 40) * 100) / 100, zone: goal === 'threes' ? 'three' : 'any',
    };
  }
  function hoopsLevel(n, k) {
    const o = k ? hoopsEndless(k) : hoopsOptions(n), st = hoopsStars(o);
    const extra = [o.move ? T('moving hoop', 'bewegende basket') : '', o.wind ? T('wind', 'wind') : '', o.rim < 1 ? T('small rim', 'kleine ring') : ''].filter(Boolean).join(', ');
    const goal = (o.balls ? T('Make ' + HOOPS_GOAL[o.goal](o.target) + ' with ' + o.balls + ' balls', 'Maak ' + HOOPS_GOAL[o.goal](o.target) + ' met ' + o.balls + ' ballen')
      : T('Score ' + o.target + ' points in ' + o.time + ' s', 'Scoor ' + o.target + ' punten in ' + o.time + ' s')) + (extra ? ' · ' + extra : '');
    return {
      options: o, goal,
      pass: (r) => !!r.win && !!r.data && r.data.count >= o.target,
      stars: (r) => { const c = (r.data && r.data.count) || 0; return c >= st[2] ? 3 : c >= st[1] ? 2 : 1; },
      starsText: o.balls ? T('Stars: 2★ ' + st[1] + ' · 3★ ' + st[2], 'Sterren: 2★ ' + st[1] + ' · 3★ ' + st[2]) : T('Stars: 2★ ' + st[1] + ' points · 3★ ' + st[2] + ' points', 'Sterren: 2★ ' + st[1] + ' punten · 3★ ' + st[2] + ' punten'),
    };
  }

  const css = `
  .hoops-wrap { max-width: 420px; border: 2px solid var(--ill-ink); border-radius: 10px; box-shadow: 0 5px 0 var(--ill-shadow); touch-action: none; }
  .hoops-wrap canvas { touch-action: none; cursor: crosshair; }
  .hoops-wrap .overlay { background: rgba(20, 24, 40, .3); backdrop-filter: none; }
  .hoops-wrap .overlay > div { background: var(--p-paper); color: var(--ill-ink); border: 2px solid var(--ill-ink); border-radius: 14px; padding: 14px 22px; box-shadow: 0 4px 0 rgba(0, 0, 0, .4); animation: pop .3s; }
  .hoops-wrap .overlay p { color: #5b5560; }
  .hoops-opts { flex-wrap: wrap; justify-content: center; gap: 8px; }
  .hoops-hint { font-size: 13px; color: var(--muted); text-align: center; }
  `;

  const ART = '<rect x="1" y="1" width="46" height="46" rx="11" fill="#D6453D" stroke="#231F2A" stroke-width="2"/>' +
    '<path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)"/>' +
    '<ellipse cx="18" cy="41" rx="9" ry="2.6" fill="rgba(35,31,42,.24)"/>' +
    '<rect x="25" y="7" width="17" height="13" rx="2" fill="#FBF6EA" stroke="#231F2A" stroke-width="2"/>' +
    '<rect x="30" y="11" width="7" height="6" fill="none" stroke="#D6453D" stroke-width="1.6"/>' +
    '<path d="M27 21l2.5 7h7l2.5-7" fill="none" stroke="#FBF6EA" stroke-width="1.4" stroke-linejoin="round"/>' +
    '<path d="M25 20h16" stroke="#231F2A" stroke-width="4.2" stroke-linecap="round"/><path d="M25 20h16" stroke="#EE8E33" stroke-width="2" stroke-linecap="round"/>' +
    '<circle cx="17" cy="30" r="9" fill="#EE8E33" stroke="#231F2A" stroke-width="2"/>' +
    '<path d="M8.5 28.5c5 1.5 12 1.5 17 0M17 21c-3 4-3 14 0 18M11 23.5c3 3 3 10 0 13" fill="none" stroke="#231F2A" stroke-width="1.5" stroke-linecap="round"/>' +
    '<circle cx="13.5" cy="25.5" r="1.6" fill="rgba(255,255,255,.6)"/>';

  App.register({
    id: 'hoops',
    by: 'IAMichan', added: '2026-12-07',
    changes: [{ by: 'IAMichan', date: '2026-12-09', what: T('Play with the keyboard or a game controller; the help lists the controls.', 'Speel met toetsenbord of gamecontroller; de uitleg noemt de besturing.') }, { by: 'IAMichan', date: '2026-12-09', what: T('Sandbox: play with the round time, gravity, throwing power, the rim and a moving hoop.', 'Zandbak: speel met de speeltijd, de zwaartekracht, de werpkracht, de ring en een bewegende basket.') },
      { by: 'IAMichan', date: '2026-12-11', what: T('40 levels in four worlds: point targets, a limited number of balls, swishes and threes, a moving hoop, wind and a smaller rim.', '40 levels in vier werelden: puntendoelen, een beperkt aantal ballen, swishes en driepunters, een bewegende basket, wind en een kleinere ring.') },
      { by: 'IAMichan', date: '2026-12-11', what: T('Endless levels after the last level, each a little harder.', 'Eindeloze levels na het laatste level, telkens iets moeilijker.') }],
    levels: { count: 40, get: (n) => hoopsLevel(n), endless: (k, n) => hoopsLevel(n, k), worlds: HOOPS_WORLDS },
    name: T('Hoops', 'Basketbal'),
    cat: 'arcade',
    desc: T('Flick the ball into the basket. As many points as you can in 60 seconds.', 'Flick de bal in de basket. Zoveel mogelijk punten in 60 seconden.'),
    tags: 'basketball basket shoot throw basketbal gooien',
    icon: '<circle cx="9" cy="15" r="5"/><path d="M4.5 13.5c3 1 6 1 9 0M9 10c-1.5 2-1.5 8 0 10"/><path d="M14 6h7M15 6l1 4h3l1-4M21 3v8"/>',
    art: ART,
    controls: [
      { keys: 'Arrows', pad: 'dpad', touch: T('Touch and pull down', 'Druk en trek naar beneden'), do: T('Aim', 'Richten') },
      { keys: ['Space', 'Enter'], pad: 'A', touch: T('Pull further, then let go', 'Verder trekken, dan loslaten'), do: T('Hold to charge, let go to shoot', 'Vasthouden om op te laden, loslaten om te gooien') },
    ],
    help: T(`<p>Score as many points as you can in <b>60 seconds</b>.</p>
      <ul><li><b>Slingshot</b>: put your finger down anywhere (best: high up on the court) and pull down and away from the basket, like a slingshot. Let go to throw. The further you pull, the harder the throw.</li>
      <li><b>Keyboard</b>: left/right arrows to aim, hold <b>space</b> to charge and let go to throw.</li>
      <li>A basket is worth 2 points, 3 from behind the line. A clean <b>swish</b> (no rim, no board) is worth 1 extra.</li>
      <li>Score in a row for a <b>streak</b>: the 2nd basket in a row earns +1, the 3rd +2 and every one after that +3. A miss ends the streak.</li>
      <li>After every basket you shoot from a new spot. A shot in the air when time runs out still counts.</li></ul>
      <p><b>Hard</b>: the basket moves up and down.</p>
      <p>In the <b>levels</b> you score a set number of points, or make a number of baskets, swishes or threes with a fixed number of balls. Later on the hoop moves, the rim gets smaller and the wind blows (the arrow shows which way).</p>
      <p><b>Against the computer</b>: pick an opponent and score more than it in the same 60 seconds. In a <b>race</b> (Nearby or Online) you see your opponent's score live; the clock starts when you are both ready.</p>`, `<p>Scoor zoveel mogelijk punten in <b>60 seconden</b>.</p>
      <ul><li><b>Katapult</b>: zet je vinger ergens neer (het liefst hoog in het veld) en trek naar beneden, weg van de basket, alsof je een katapult aanspant. Laat los om te gooien. Hoe verder je trekt, hoe harder de worp.</li>
      <li><b>Toetsenbord</b>: pijltjes links/rechts om te richten, houd <b>spatie</b> ingedrukt om kracht op te bouwen en laat los om te gooien.</li>
      <li>Een basket is 2 punten waard, 3 van achter de lijn. Een zuivere <b>swish</b> (geen ring, geen bord) levert 1 extra op.</li>
      <li>Scoor achter elkaar voor een <b>reeks</b>: de 2e basket op rij levert +1 op, de 3e +2 en elke volgende +3. Een misser beëindigt de reeks.</li>
      <li>Na elke basket gooi je vanaf een nieuwe plek. Een worp die in de lucht is als de tijd op is, telt nog mee.</li></ul>
      <p><b>Moeilijk</b>: de basket beweegt op en neer.</p>
      <p>In de <b>levels</b> scoor je een vast aantal punten, of maak je een aantal baskets, swishes of driepunters met een vast aantal ballen. Later beweegt de basket, wordt de ring kleiner en waait het (de pijl wijst de richting aan).</p>
      <p><b>Tegen de computer</b>: kies een tegenstander en scoor in dezelfde 60 seconden meer dan hij. In een <b>race</b> (Dichtbij of Online) zie je de score van je tegenstander live; de klok start zodra jullie allebei klaar zijn.</p>`),
    score: { unit: 'points', better: 'max' },
    daily: true,
    computer: true,
    css,
    tune: TUNE,
    achievements: [
      { id: 'swish5', name: T('Nothing but Net', 'Alleen net'), desc: T('Make 5 swishes in one round.', 'Maak 5 swishes in één ronde.'), icon: 'starFill', test: (e) => e.data && e.data.swishes >= 5 },
      { id: 'streak10', name: T('On Fire', 'In vuur en vlam'), desc: T('Score 10 baskets in a row.', 'Scoor 10 baskets op rij.'), icon: 'flame', test: (e) => e.data && e.data.bestStreak >= 10 },
      { id: 'p60', name: T('Sharpshooter', 'Scherpschutter'), desc: T('Score 60 points in one round.', 'Scoor 60 punten in één ronde.'), icon: 'trophy', test: (e) => e.score >= 60 },
      { id: 'aihard', name: T('Beat the Machine', 'Sterker dan de machine'), desc: T('Beat the computer on Hard.', 'Versla de computer op Moeilijk.'), icon: 'crown', test: (e) => e.win && e.data && e.data.ai === 'hard' },
      { id: 'hard30', name: T('Moving Target', 'Bewegend doel'), desc: T('Score 30 points on Hard.', 'Scoor 30 punten op Moeilijk.'), icon: 'medal', test: (e) => e.score >= 30 && e.options && e.options.level === 'hard' },
      { id: 'lvperfect', name: T('Perfect Aim', 'Zuiver gemikt'), desc: T('Make every ball in a level with a fixed number of balls.', 'Maak elke bal in een level met een vast aantal ballen.'), icon: 'starFill', test: (e) => e.mode === 'level' && e.win && e.data && e.data.balls > 0 && e.data.made >= e.data.balls },
      { id: 'lvstreet', name: T('Street Legend', 'Straatlegende'), desc: T('Pass the last Street Court level.', 'Haal het laatste level op het Straatveld.'), icon: 'crown', test: (e) => e.mode === 'level' && e.win && e.level === 40 },
    ],

    mount(root, ctx) {
      const { h } = ctx;
      const level = ctx.option('level', 'normal');
      // a level (see hoopsOptions): a goal, and maybe a fixed number of balls, a moving hoop, wind and a smaller rim
      const LV = ctx.mode === 'level' ? Object.assign(hoopsOptions(ctx.session.level || 1), ctx.session.options) : null;
      const BALLS = LV ? LV.balls : 0; // > 0: no clock, a fixed number of balls
      const L = LV ? Object.assign({}, LEVELS[level] || LEVELS.normal, { move: LV.move }) : LEVELS[level] || LEVELS.normal;
      const WIND = LV ? LV.wind : 0, RIM = LV ? LV.rim : 1;
      // Sandbox values, read where they are used so the sliders apply at once
      const ROUND_N = LV ? LV.time || ROUND : ctx.tune('time'), grav = () => ctx.tune('grav'), power = () => ctx.tune('power');
      // the hardest throw: with more gravity it may be harder, so the basket stays within reach at every setting
      const maxV = () => MAX_V * power() * Math.max(1, Math.sqrt(grav() / G));
      const front = () => RIM_BACK - (RIM_BACK - L.front) * ctx.tune('rim') * RIM;

      // race (Nearby/Online): same seed on both devices, the opponent's score live in the bar
      const net = (ctx.mode === 'nearby' || ctx.mode === 'online') && ctx.net ? ctx.net : null;
      // offline opponent: only in free play, never in daily, duel or level (they must stay the same for everyone)
      const aiLevel = ctx.mode === 'solo' ? ctx.option('ai', 'off') : 'off';
      const AIP = AI[aiLevel] || null;
      const rival = net ? { name: ctx.session.opponent || T('Opponent', 'Tegenstander'), avatar: ctx.session.opponentAvatar || '🙂' } : AIP ? { name: T('Computer', 'Computer'), avatar: '🤖' } : null;

      const goalLabel = LV && { baskets: T('Baskets', 'Baskets'), swish: T('Swishes', 'Swishes'), threes: T('Threes', 'Driepunters') }[LV.goal];
      const bar = ctx.bar([{ key: 'p', label: T('Points', 'Punten'), value: LV && !BALLS ? '0/' + LV.target : 0, hl: true },
        BALLS ? { key: 't', label: T('Balls', 'Ballen'), value: BALLS } : { key: 't', label: T('Time', 'Tijd'), value: ROUND_N },
        rival ? { key: 'o', label: rival.name, value: 0 } : goalLabel ? { key: 'g', label: goalLabel, value: '0/' + LV.target } : { key: 's', label: T('Streak', 'Reeks'), value: 0 }]);
      root.appendChild(bar);
      const opts = [ctx.optionSeg('level', [['easy', T('Easy', 'Makkelijk')], ['normal', T('Normal', 'Normaal')], ['hard', T('Hard', 'Moeilijk')]], 'normal')];
      if (ctx.mode === 'solo') opts.push(ctx.optionSeg('ai', [['off', T('Alone', 'Alleen')], ['easy', T('vs computer: easy', 'Tegen computer: makkelijk')], ['normal', T('vs computer: normal', 'Tegen computer: normaal')], ['hard', T('vs computer: hard', 'Tegen computer: moeilijk')]], 'off'));
      if (!LV) root.appendChild(h('div', { class: 'g-row hoops-opts' }, opts));
      const { wrap, cv, g, pt } = ctx.canvas(W, H);
      wrap.classList.add('hoops-wrap');
      const touch = matchMedia('(pointer: coarse)').matches;
      root.appendChild(h('div', { class: 'hoops-hint' }, touch ? T('Touch anywhere, pull down to aim, let go to throw', 'Druk ergens in het veld, trek naar beneden om te richten en laat los') : T('Drag with the mouse, or arrows + hold space', 'Sleep met de muis, of pijltjes + spatie vasthouden')));

      let pal = null, palTheme = null;
      const colors = () => {
        const t = document.documentElement.dataset.theme;
        if (t !== palTheme) {
          palTheme = t;
          pal = { ink: ctx.css('--ill-ink'), red: ctx.css('--p-red'), orange: ctx.css('--p-orange'), yellow: ctx.css('--p-yellow'), navy: ctx.css('--p-navy'), wood: ctx.css('--p-wood'), woodD: ctx.css('--p-wood-d'), paper: ctx.css('--p-paper'), cream: ctx.css('--p-cream'), font: ctx.css('--font') };
        }
        return pal;
      };

      /* ---------- state ---------- */
      let points = 0, streak = 0, bestStreak = 0, swishes = 0, made = 0, shots = 0;
      let left = ROUND_N, clock = 0, state = 'ready';
      let spotX = LV && LV.zone === 'three' ? 80 : 150; // first spot is fixed, later ones come from ctx.rng
      let count = 0; // a level: the baskets, swishes or threes that count towards the goal
      let ball = null, resetT = 0;
      let drag = null; // { sx, sy, x, y, id }
      let aim = 62, charging = false, charge = 0, chargeT = 0;
      let popups = [];
      let oppPoints = 0, t0 = 0;
      // the computer gets its own rng derived from the seed, so ctx.rng (shooting spots) stays the same
      const aiRng = App.makeRng((ctx.seed ^ 0x5bd1e995) >>> 0);
      let aiNext = AIP ? AIP.every * (0.6 + 0.4 * aiRng.next()) : Infinity, aiStreak = 0;

      const hoopY = () => { const mv = L.move + ctx.tune('move'); return 170 + (mv ? Math.sin(clock * 1.6) * mv : 0); };
      const restBall = () => ({ x: spotX, y: FLOOR - 62, vx: 0, vy: 0, live: false, touched: false, scored: false, bounces: 0, t: 0, spin: 0 });
      ball = restBall();
      const three = () => spotX < 110;

      /* ---------- overlay ---------- */
      const ov = h('div', { class: 'overlay' });
      const showOverlay = (title, text) => { ov.replaceChildren(h('div', null, h('h3', null, title), h('p', null, text))); if (!ov.parentNode) wrap.appendChild(ov); };
      showOverlay(T('Tap to start', 'Tik om te starten'), LV ? ctx.session.goal || '' : net ? T('The clock starts when ' + rival.name + ' is ready too.', 'De klok start zodra ' + rival.name + ' ook klaar is.') : AIP ? T('Score more than the computer in ' + ROUND_N + ' seconds.', 'Scoor in ' + ROUND_N + ' seconden meer dan de computer.') : T(ROUND_N + ' seconds. Every basket counts.', ROUND_N + ' seconden. Elke basket telt.'));
      ctx.on(ov, 'pointerup', (e) => { e.stopPropagation(); start(); });
      function go() { if (state === 'play') return; state = 'play'; t0 = performance.now(); ov.remove(); }
      function start() {
        if (state === 'paused') { state = 'play'; ov.remove(); ctx.sfx.tap(); return; }
        if (state !== 'ready') return;
        ctx.sfx.tap();
        if (!net) return go();
        state = 'wait';
        showOverlay(T('Waiting for ' + rival.name, 'Wachten op ' + rival.name), T('The clock starts as soon as you are both ready.', 'De klok start zodra jullie allebei klaar zijn.'));
        sendReady();
        if (peerReady) return go();
        ctx.interval(() => { if (state === 'wait') sendReady(); }, 1000);
        // fallback: an opponent on an older version never says ready; play anyway after a while
        ctx.timeout(() => { if (state === 'wait' && !peerKnown) { go(); ctx.toast(T('Playing without the live score of ' + rival.name, 'Je speelt zonder de live score van ' + rival.name)); } }, WAIT_MAX);
      }
      // in a race the clock keeps running (both devices play at the same time), so no pause
      function pause() { if (state === 'play' && !net) { state = 'paused'; drag = null; charging = false; showOverlay(T('Paused', 'Pauze'), T('Tap to continue', 'Tik om verder te gaan')); } }

      /* ---------- race messages: only our own types, the shell handles done/again/bye ---------- */
      let peerReady = false, peerKnown = false, alive = true;
      const key = ctx.seed; // a rematch gets a new seed, so old messages are ignored
      const sendReady = () => { try { net.send({ t: 'hoops-ready', k: key }); } catch (_) {} };
      const sendScore = () => { if (net) try { net.send({ t: 'hoops', k: key, s: points }); } catch (_) {} };
      ctx.cleanup(() => { alive = false; });
      // hello: tells the other device this version knows the ready handshake (an older one never answers)
      if (net) try { net.send({ t: 'hoops-hi', k: key }); } catch (_) {}
      if (net) net.onMessage((m) => {
        if (!alive || !m || m.k !== key) return;
        if (m.t === 'hoops-hi') { if (!peerKnown) { peerKnown = true; try { net.send({ t: 'hoops-hi', k: key }); } catch (_) {} } return; }
        if (m.t === 'hoops-ready' || m.t === 'hoops') peerKnown = true;
        if (m.t === 'hoops-ready') {
          if (!peerReady) { peerReady = true; if (state === 'wait') { sendReady(); go(); } }
        } else if (m.t === 'hoops' && typeof m.s === 'number') {
          peerReady = true;
          if (state === 'wait') go();
          if (m.s > oppPoints) { oppPoints = m.s; bar.set('o', oppPoints); }
        }
      });
      ctx.on(document, 'visibilitychange', () => { if (document.hidden) pause(); });
      ctx.on(window, 'blur', pause);

      /* ---------- throwing ---------- */
      const ballsLeft = () => BALLS - shots;
      const canShoot = () => state === 'play' && left > 0 && !ball.live && resetT <= 0 && (!BALLS || ballsLeft() > 0);
      function shoot(vx, vy) {
        const s = Math.hypot(vx, vy);
        const max = maxV();
        if (s > max) { vx *= max / s; vy *= max / s; }
        ball.vx = vx; ball.vy = vy; ball.live = true; ball.spin = -vx / 60;
        shots++;
        if (BALLS) bar.set('t', ballsLeft());
        ctx.sfx.tap();
      }
      const dragVel = (d) => ({ vx: (d.sx - d.x) * POW * power(), vy: (d.sy - d.y) * POW * power() }); // slingshot: pull back (down) to throw up

      ctx.on(cv, 'pointerdown', (e) => {
        if (state === 'ready' || state === 'paused') return start();
        if (!canShoot()) return;
        const p = pt(e);
        drag = { sx: p.x, sy: p.y, x: p.x, y: p.y, id: e.pointerId };
        try { cv.setPointerCapture(e.pointerId); } catch (_) {}
      });
      ctx.on(cv, 'pointermove', (e) => { if (drag && e.pointerId === drag.id) { const p = pt(e); drag.x = p.x; drag.y = p.y; } });
      ctx.on(cv, 'pointerup', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const d = drag; drag = null;
        const v = dragVel(d);
        if (Math.hypot(d.x - d.sx, d.y - d.sy) < 14 || v.vy >= 0 || !canShoot()) return;
        shoot(v.vx, v.vy);
      });
      ctx.on(cv, 'pointercancel', () => { drag = null; });

      const keyVel = () => { const s = (450 + charge * 600) * (maxV() / MAX_V), a = (aim * Math.PI) / 180; return { vx: Math.cos(a) * s, vy: -Math.sin(a) * s }; };
      ctx.keys((e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          aim = Math.max(25, Math.min(88, aim + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? 2 : -2)));
        } else if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          if (state === 'ready' || state === 'paused') return start();
          if (!charging && canShoot() && !e.repeat) { charging = true; chargeT = 0; charge = 0; }
        }
      });
      ctx.on(window, 'keyup', (e) => {
        if ((e.key === ' ' || e.key === 'Enter') && charging) {
          charging = false;
          if (canShoot()) { const v = keyVel(); shoot(v.vx, v.vy); }
        }
      });

      /* ---------- physics ---------- */
      function bouncePoint(px, py, r, e) {
        const dx = ball.x - px, dy = ball.y - py, d = Math.hypot(dx, dy), min = R + r;
        if (d >= min || d === 0) return false;
        const nx = dx / d, ny = dy / d;
        ball.x = px + nx * min; ball.y = py + ny * min;
        const vn = ball.vx * nx + ball.vy * ny;
        if (vn < 0) { ball.vx -= (1 + e) * vn * nx; ball.vy -= (1 + e) * vn * ny; ball.vx *= 0.92; ball.vy *= 0.92; }
        return true;
      }
      function physics(dt) {
        const hy = hoopY();
        const n = Math.max(1, Math.ceil((Math.hypot(ball.vx, ball.vy) * dt) / 4)), sdt = dt / n;
        for (let k = 0; k < n; k++) {
          const py = ball.y;
          ball.vy += grav() * sdt;
          ball.vx += WIND * sdt;
          ball.x += ball.vx * sdt; ball.y += ball.vy * sdt;
          // backboard
          const top = hy - 78, bot = hy + 24;
          if (ball.x + R > BOARD_X && ball.x - R < BOARD_X + BOARD_W && ball.y + R > top && ball.y - R < bot) {
            if (ball.y < top && ball.vy > 0) { ball.y = top - R; ball.vy = -Math.abs(ball.vy) * 0.5; }
            else if (ball.x < BOARD_X + BOARD_W / 2) { ball.x = BOARD_X - R; ball.vx = -Math.abs(ball.vx) * 0.6; }
            else { ball.x = BOARD_X + BOARD_W + R; ball.vx = Math.abs(ball.vx) * 0.6; }
            ball.touched = true;
          }
          // rim: front and back point
          const hitFront = bouncePoint(front(), hy, RIM_R, 0.55), hitBack = bouncePoint(RIM_BACK, hy, RIM_R, 0.55);
          if (hitFront || hitBack) ball.touched = true;
          // through the rim from above
          if (!ball.scored && ball.vy > 0 && py < hy && ball.y >= hy && ball.x > front() + RIM_R && ball.x < RIM_BACK - RIM_R) basket();
          // floor and walls
          if (ball.y > FLOOR - R) {
            ball.y = FLOOR - R;
            ball.vy = -Math.abs(ball.vy) * 0.5; ball.vx *= 0.8;
            ball.bounces++;
          }
          if (ball.x < -R * 3 || ball.x > W + R * 3) ball.bounces = 9;
        }
        ball.t += dt;
        if (ball.bounces >= 2 || ball.t > 4.5 || (ball.bounces >= 1 && Math.abs(ball.vy) < 60)) settle();
      }
      function basket() {
        ball.scored = true;
        made++; streak++; bestStreak = Math.max(bestStreak, streak);
        const swish = !ball.touched;
        if (swish) swishes++;
        const base = three() ? 3 : 2, bonus = Math.min(3, streak - 1), add = base + (swish ? 1 : 0) + bonus;
        points += add;
        if (LV) {
          if (LV.goal === 'baskets' || (LV.goal === 'swish' && swish) || (LV.goal === 'threes' && three())) count++;
          if (LV.goal === 'points') count = points;
          bar.set('p', BALLS ? points : points + '/' + LV.target);
          if (goalLabel) bar.set('g', count + '/' + LV.target); else bar.set('s', streak);
        } else { bar.set('p', points); bar.set('s', streak); }
        sendScore();
        const label = '+' + add + (swish ? ' ' + T('Swish!', 'Swish!') : '') + (streak >= 3 ? ' 🔥' : '');
        popups.push({ x: (front() + RIM_BACK) / 2, y: hoopY() - 30, text: label, t: 1.1 });
        ctx.sfx.good();
        ctx.vibrate && ctx.vibrate(15);
      }
      function settle() {
        ball.live = false;
        if (ball.scored) {
          // new spot from the seeded rng: the same series for everyone
          let x = spotX;
          // a level with only threes: every spot behind the line
          while (Math.abs(x - spotX) < 30) x = LV && LV.zone === 'three' ? 30 + ctx.rand(71) : 40 + ctx.rand(171);
          spotX = x;
        } else {
          if (streak > 0) ctx.sfx.bad();
          streak = 0; bar.set('s', 0);
        }
        resetT = 0.25;
        if (left <= 0) end();
        else if (BALLS) {
          // a level with a fixed number of balls: over when they are used, when the goal can no longer be reached,
          // or when every star is in (nothing more to win)
          const top = hoopsStars(LV)[2];
          if (ballsLeft() <= 0 || count + ballsLeft() < LV.target || count >= top) end();
        }
      }
      function end() {
        if (state === 'over') return;
        state = 'over';
        drag = null; charging = false;
        const acc = shots ? Math.round((made / shots) * 100) : 0;
        sendScore();
        const vsAi = !!AIP, won = !vsAi || points > oppPoints;
        if (vsAi && won) ctx.setStat('aiwins', ctx.stat('aiwins', 0) + 1);
        if (LV) {
          const ok = count >= LV.target;
          ctx.timeout(() => ctx.finish({
            win: ok, score: points,
            title: ok ? T('Goal reached', 'Doel gehaald') : BALLS ? T('Out of balls', 'Ballen op') : T('Time is up', 'De tijd is op'),
            text: (goalLabel ? goalLabel + ': ' + count + '/' + LV.target + '. ' : '') + T(made + ' of ' + shots + ' shots in, ' + points + ' points.', made + ' van de ' + shots + ' worpen raak, ' + points + ' punten.'),
            data: { swishes, bestStreak, made, shots, count, balls: BALLS, ai: null, opp: null },
          }), 500);
          return;
        }
        ctx.timeout(() => ctx.finish({
          win: won, score: points,
          title: vsAi ? (points > oppPoints ? T('You beat the computer', 'Je wint van de computer') : points === oppPoints ? T('A draw', 'Gelijkspel') : T('The computer wins', 'De computer wint')) : points ? T(points + ' points', points + ' punten') : T('Time is up', 'De tijd is op'),
          text: T(made + ' of ' + shots + ' shots in (' + acc + '%), ' + swishes + ' swishes, best streak ' + bestStreak + '.', made + ' van de ' + shots + ' worpen raak (' + acc + '%), ' + swishes + ' swishes, langste reeks ' + bestStreak + '.'),
          data: { swishes, bestStreak, made, shots, ai: vsAi ? aiLevel : null, opp: rival ? oppPoints : null },
        }), 500);
      }

      function aiShot() {
        aiNext = AIP.every * (0.75 + 0.5 * aiRng.next());
        if (!aiRng.chance(AIP.hit)) { aiStreak = 0; return; }
        aiStreak++;
        oppPoints += (aiRng.chance(AIP.three) ? 3 : 2) + (aiRng.chance(AIP.swish) ? 1 : 0) + Math.min(3, aiStreak - 1);
        bar.set('o', oppPoints);
      }
      // race: the clock runs on wall time, also when the tab is in the background (no animation frames then)
      if (net) ctx.interval(() => {
        if (state !== 'play' || left <= 0) return;
        left = Math.max(0, ROUND_N - (performance.now() - t0) / 1000);
        bar.set('t', Math.ceil(left));
        if (left <= 0) { drag = null; charging = false; if (!ball.live) end(); }
      }, 500);

      function update(dt) {
        clock += dt;
        if (left > 0 && !BALLS) {
          left = net ? Math.max(0, ROUND_N - (performance.now() - t0) / 1000) : Math.max(0, left - dt);
          bar.set('t', Math.ceil(left));
          if (left <= 0) { drag = null; charging = false; if (!ball.live) end(); }
        }
        if (AIP && left > 0 && (aiNext -= dt) <= 0) aiShot();
        if (charging) { chargeT += dt; charge = 0.5 - 0.5 * Math.cos(chargeT * Math.PI * 1.25); }
        if (ball.live) { physics(dt); ball.rot = (ball.rot || 0) + ball.spin * dt; }
        else if (resetT > 0) { resetT -= dt; if (resetT <= 0) ball = restBall(); }
        popups = popups.filter((p) => (p.t -= dt) > 0);
      }

      ctx.loop((dt) => {
        if (state === 'play') update(dt);
        draw();
      });

      /* ---------- drawing ---------- */
      const rr = (x, y, w, hh, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, hh, r) : g.rect(x, y, w, hh); };
      function preview(vx, vy, P, len) {
        g.fillStyle = 'rgba(255, 255, 255, .85)';
        let x = ball.x, y = ball.y;
        const steps = Math.round(len / 0.04);
        for (let i = 1; i <= steps; i++) {
          const t = i * 0.04;
          x = ball.x + vx * t + 0.5 * WIND * t * t; y = ball.y + vy * t + 0.5 * grav() * t * t;
          g.globalAlpha = 1 - i / (steps + 1);
          g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill();
        }
        g.globalAlpha = 1;
        g.strokeStyle = P.ink;
      }
      function drawBall(P) {
        const b = ball;
        if (b.y > FLOOR - 60) { g.fillStyle = 'rgba(0, 0, 0, .25)'; g.beginPath(); g.ellipse(b.x, FLOOR + 2, R * (1.2 - (FLOOR - b.y) / 200), 3.5, 0, 0, Math.PI * 2); g.fill(); }
        g.save(); g.translate(b.x, b.y); g.rotate(b.rot || 0);
        g.fillStyle = P.orange; g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill();
        g.strokeStyle = P.ink; g.lineWidth = 1.3;
        g.beginPath(); g.moveTo(-R, 0); g.lineTo(R, 0); g.moveTo(0, -R); g.lineTo(0, R); g.stroke();
        g.beginPath(); g.arc(-R * 1.25, 0, R * 0.85, -0.85, 0.85); g.stroke();
        g.beginPath(); g.arc(R * 1.25, 0, R * 0.85, Math.PI - 0.85, Math.PI + 0.85); g.stroke();
        g.lineWidth = 2; g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.stroke();
        g.restore();
        g.fillStyle = 'rgba(255, 255, 255, .55)'; g.beginPath(); g.arc(b.x - 4, b.y - 4, 2.4, 0, Math.PI * 2); g.fill();
      }
      /** The wind: an arrow along the top that points the way it blows, longer when it blows harder. */
      function drawWind(P) {
        const dir = WIND > 0 ? 1 : -1, len = 22 + Math.min(1, Math.abs(WIND) / 100) * 40, x = 150, y = 30;
        const x0 = x - (dir * len) / 2, x1 = x + (dir * len) / 2;
        g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.moveTo(x1 - dir * 9, y - 8); g.lineTo(x1, y); g.lineTo(x1 - dir * 9, y + 8);
        g.strokeStyle = P.ink; g.lineWidth = 7; g.stroke();
        g.strokeStyle = P.paper; g.lineWidth = 3.5; g.stroke();
        g.fillStyle = P.paper; g.font = '800 12px ' + P.font; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(T('Wind', 'Wind'), x, y + 20);
        g.restore();
      }
      function draw() {
        const P = colors();
        const hy = hoopY();
        // wall
        g.fillStyle = P.navy; g.fillRect(0, 0, W, FLOOR);
        g.fillStyle = 'rgba(255, 255, 255, .05)';
        for (let y = 20; y < FLOOR; y += 44) g.fillRect(0, y, W, 22);
        g.fillStyle = 'rgba(255, 255, 255, .12)'; g.font = '800 92px ' + P.font; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(BALLS ? Math.max(0, ballsLeft()) : Math.ceil(left)), 130, 150);
        if (WIND) drawWind(P);
        // floor
        g.fillStyle = P.wood; g.fillRect(0, FLOOR, W, H - FLOOR);
        g.fillStyle = P.woodD; for (let x = 0; x < W; x += 48) g.fillRect(x, FLOOR, 2, H - FLOOR);
        g.strokeStyle = P.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(0, FLOOR); g.lineTo(W, FLOOR); g.stroke();
        // three-point line and the current spot
        g.strokeStyle = P.paper; g.lineWidth = 3; g.beginPath(); g.moveTo(110, FLOOR + 3); g.lineTo(110, H); g.stroke();
        g.fillStyle = three() ? P.yellow : P.paper; g.beginPath(); g.ellipse(spotX, FLOOR + 12, 18, 5, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = P.ink; g.lineWidth = 1.5; g.stroke();
        if (three() && !ball.live) { g.fillStyle = P.yellow; g.font = '800 14px ' + P.font; g.fillText(T('3 POINTS', '3 PUNTEN'), spotX, FLOOR - 92); }
        // pole and backboard
        g.fillStyle = '#8b8f99'; g.fillRect(BOARD_X + 10, hy - 40, 8, FLOOR - hy + 40);
        g.strokeStyle = P.ink; g.lineWidth = 1.8; g.strokeRect(BOARD_X + 10, hy - 40, 8, FLOOR - hy + 40);
        g.fillStyle = P.paper; rr(BOARD_X, hy - 78, BOARD_W, 102, 2); g.fill(); g.lineWidth = 2; g.stroke();
        // net (behind the front of the rim)
        const fx = front(), bx = RIM_BACK, ny = hy + 34;
        g.strokeStyle = 'rgba(255, 255, 255, .85)'; g.lineWidth = 1.4; g.beginPath();
        for (let i = 0; i <= 4; i++) { const x0 = fx + ((bx - fx) * i) / 4, x1 = fx + 7 + ((bx - fx - 14) * i) / 4; g.moveTo(x0, hy); g.lineTo(x1, ny); }
        g.moveTo(fx + 3, hy + 12); g.lineTo(bx - 3, hy + 12); g.moveTo(fx + 6, hy + 24); g.lineTo(bx - 6, hy + 24); g.stroke();
        // ball behind the rim when coming down through it
        const behind = ball.live && ball.y > hy - 4 && ball.x > fx && ball.x < bx;
        if (behind) drawBall(P);
        // rim
        g.strokeStyle = P.ink; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(fx, hy); g.lineTo(bx, hy); g.stroke();
        g.strokeStyle = P.red; g.lineWidth = 4; g.beginPath(); g.moveTo(fx, hy); g.lineTo(bx, hy); g.stroke();
        g.lineCap = 'butt';
        if (!behind) drawBall(P);
        // aiming
        if (drag && canShoot()) {
          const v = dragVel(drag);
          if (v.vy < 0) {
            const s = Math.hypot(v.vx, v.vy), max = maxV(), k = s > max ? max / s : 1;
            preview(v.vx * k, v.vy * k, P, L.preview);
          }
          // the pull is drawn at the ball, wherever the finger went down, so you can pull back from anywhere
          const dx = drag.x - drag.sx, dy = drag.y - drag.sy, dl = Math.hypot(dx, dy), m = 0.5 * Math.min(1, (MAX_V / POW) / (dl || 1)); // band at half length so it stays on screen
          g.strokeStyle = 'rgba(255, 255, 255, .45)'; g.lineWidth = 2; g.setLineDash([4, 5]);
          g.beginPath(); g.moveTo(ball.x, ball.y); g.lineTo(ball.x + dx * m, ball.y + dy * m); g.stroke(); g.setLineDash([]);
          g.fillStyle = 'rgba(255, 255, 255, .45)'; g.beginPath(); g.arc(ball.x + dx * m, ball.y + dy * m, 4, 0, Math.PI * 2); g.fill();
          g.strokeStyle = 'rgba(255, 255, 255, .2)'; g.beginPath(); g.arc(drag.sx, drag.sy, 14, 0, Math.PI * 2); g.stroke();
        } else if (canShoot() && !touch) {
          const v = keyVel();
          preview(v.vx, v.vy, P, charging ? L.preview : 0.12);
          if (charging) {
            g.fillStyle = 'rgba(0, 0, 0, .35)'; rr(ball.x - 24, ball.y + 20, 48, 7, 3); g.fill();
            g.fillStyle = P.yellow; rr(ball.x - 24, ball.y + 20, 48 * charge, 7, 3); g.fill();
          }
        }
        // popups
        g.textAlign = 'center'; g.font = '800 20px ' + P.font;
        for (const p of popups) {
          g.globalAlpha = Math.min(1, p.t * 2);
          g.fillStyle = P.yellow; g.strokeStyle = P.ink; g.lineWidth = 4;
          const y = p.y - (1.1 - p.t) * 30;
          g.strokeText(p.text, Math.min(W - 60, p.x - 20), y); g.fillText(p.text, Math.min(W - 60, p.x - 20), y);
        }
        g.globalAlpha = 1;
        if (streak >= (rival ? 2 : 3) && state === 'play') { g.fillStyle = P.orange; g.font = '800 14px ' + P.font; g.textAlign = 'left'; g.fillText('🔥 ' + T('Streak ', 'Reeks ') + streak, 12, 22); }
      }
    },
  });
})(window.App);
