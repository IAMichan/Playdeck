/* Scrap Climb: a little robot on one wheel climbs a wobbly tower of scrap with nothing but a plunger on a stick. */
(function () {
  const T = App.T;
  const css = `
  .sc-wrap { max-width: min(440px, calc((100vh - 250px) * 360 / 560 + 20px)); min-width: min(100%, 260px); padding: 8px; border: 2px solid var(--ill-ink); border-radius: 18px; background: var(--p-navy); box-shadow: 0 4px 0 var(--sc-sh); --sc-sh: var(--ill-shadow); cursor: crosshair; user-select: none; -webkit-user-select: none; }
  [data-theme="dark"] .sc-wrap { --sc-sh: rgba(0, 0, 0, .6); }
  .sc-wrap canvas { border: 2px solid var(--ill-ink); border-radius: 10px; touch-action: none; }
  .sc-wrap .overlay { inset: 8px; border-radius: 10px; background: rgba(35, 31, 42, .25); backdrop-filter: none; }
  .sc-wrap .overlay > div { max-width: 80%; background: var(--p-paper); color: var(--ill-ink); border: 2px solid var(--ill-ink); border-radius: 14px; padding: 14px 20px; box-shadow: 0 4px 0 rgba(0, 0, 0, .35); animation: pop .3s; }
  .sc-wrap .overlay p { color: #5b5560; }
  .sc-hint { font-size: 12.5px; color: var(--muted); text-align: center; max-width: 440px; }
  `;
  const W = 360, H = 560, R = 15, HR = 6, ARM = 108, ARM_MIN = 24, G = 1400, ARM_SPEED = 1500, MAXV = 600, MU = 1.1, ROLL = 3;
  const TOP = -2640; // the platform at the top
  const INK = '#231F2A';

  /* ---------- the course: convex polygons in world coordinates (y goes up = negative) ---------- */
  const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const beam = (cx, cy, w, h, deg) => {
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
  };
  const ngon = (cx, cy, r, n) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * Math.PI * 2 + 0.2), cy + r * Math.sin((i / n) * Math.PI * 2 + 0.2)]);
  const C = { crate: '#D9A86C', barrel: '#2E9C9A', plank: '#C99A5E', car: '#D6453D', tire: '#3B3542', fridge: '#EDE6D6', pipe: '#8A9AA8', blue: '#3A78C9', purple: '#7B5CC8', yellow: '#F2C641', gold: '#F2C641' };
  const COURSE = [
    // the bottom of the pile
    { p: box(180, -60, 76, 60), c: C.crate, k: 'crate' },
    { p: box(282, -112, 52, 112), c: C.barrel, k: 'barrel' },
    { p: box(232, -160, 12, 100), c: C.pipe },
    { p: box(150, -174, 112, 14), c: C.plank, k: 'plank' },
    { p: box(20, -236, 100, 40), c: C.car, k: 'car' },
    { p: box(34, -196, 26, 196), c: C.pipe },
    { p: ngon(66, -266, 30, 12), c: C.tire, k: 'tire' },
    { p: beam(186, -356, 170, 14, -20), c: C.plank, k: 'plank' },
    { p: box(266, -470, 62, 86), c: C.fridge, k: 'fridge' },
    { p: box(120, -540, 124, 14), c: C.plank, k: 'plank' },
    // the chute
    { p: box(30, -612, 104, 14), c: C.plank, k: 'plank' },
    { p: box(18, -830, 14, 232), c: C.pipe },
    { p: box(134, -800, 14, 128), c: C.pipe },
    { p: box(148, -830, 128, 14), c: C.plank, k: 'plank' },
    // the long climb: a zigzag of junk
    { p: box(282, -906, 58, 44), c: C.crate, k: 'crate' },
    { p: beam(200, -976, 110, 14, 12), c: C.plank, k: 'plank' },
    { p: ngon(90, -1036, 28, 12), c: C.tire, k: 'tire' },
    { p: box(150, -1110, 96, 14), c: C.blue, k: 'plank' },
    { p: box(260, -1190, 80, 50), c: C.car, k: 'car' },
    { p: beam(170, -1262, 120, 14, -14), c: C.plank, k: 'plank' },
    { p: box(40, -1340, 70, 70), c: C.crate, k: 'crate' },
    { p: box(130, -1420, 14, 120), c: C.pipe },
    { p: box(144, -1420, 90, 14), c: C.purple, k: 'plank' },
    { p: ngon(290, -1490, 30, 12), c: C.tire, k: 'tire' },
    { p: beam(190, -1566, 130, 14, 18), c: C.plank, k: 'plank' },
    { p: box(40, -1640, 92, 14), c: C.plank, k: 'plank' },
    { p: box(40, -1700, 14, 60), c: C.pipe },
    { p: box(150, -1716, 60, 76), c: C.fridge, k: 'fridge' },
    { p: box(250, -1790, 92, 14), c: C.blue, k: 'plank' },
    { p: beam(160, -1868, 120, 14, -10), c: C.plank, k: 'plank' },
    { p: ngon(60, -1940, 26, 12), c: C.tire, k: 'tire' },
    { p: box(110, -2020, 80, 14), c: C.plank, k: 'plank' },
    { p: box(230, -2080, 64, 50), c: C.crate, k: 'crate' },
    { p: box(300, -2160, 14, 80), c: C.pipe },
    { p: beam(180, -2160, 110, 14, -24), c: C.plank, k: 'plank' },
    { p: box(40, -2240, 96, 14), c: C.purple, k: 'plank' },
    { p: ngon(200, -2316, 28, 12), c: C.tire, k: 'tire' },
    { p: box(250, -2390, 90, 14), c: C.plank, k: 'plank' },
    { p: beam(150, -2470, 120, 14, 14), c: C.plank, k: 'plank' },
    { p: box(30, -2550, 80, 14), c: C.blue, k: 'plank' },
    { p: box(70, TOP, 230, 20), c: C.gold, k: 'top' },
  ].map((o) => { const xs = o.p.map((q) => q[0]), ys = o.p.map((q) => q[1]); return Object.assign(o, { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }); });
  const FLAGS = [-540, -1110, -1640, -2240];
  const FLAG_X = [182, 198, 86, 88];

  function inPoly(x, y, p) {
    let inside = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [xi, yi] = p[i], [xj, yj] = p[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function closest(x, y, p) {
    let bx = 0, by = 0, bd = Infinity;
    for (let i = 0; i < p.length; i++) {
      const [ax, ay] = p[i], [cx, cy] = p[(i + 1) % p.length];
      const dx = cx - ax, dy = cy - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      const qx = ax + dx * t, qy = ay + dy * t, d = Math.hypot(x - qx, y - qy);
      if (d < bd) { bd = d; bx = qx; by = qy; }
    }
    return [bx, by, bd];
  }

  // pushes a circle out of the junk (and the ground and the side walls); returns the new centre and how far it was pushed
  function pushOut(x, y, r) {
    let px = 0, py = 0;
    for (let it = 0; it < 3; it++) {
      let moved = false;
      if (x < r) { px += r - x; x = r; moved = true; }
      if (x > W - r) { px += W - r - x; x = W - r; moved = true; }
      if (y > -r) { py += -r - y; y = -r; moved = true; }
      for (const o of COURSE) {
        if (x < o.x0 - r || x > o.x1 + r || y < o.y0 - r || y > o.y1 + r) continue;
        const [qx, qy, d] = closest(x, y, o.p);
        let ux, uy, k;
        if (inPoly(x, y, o.p)) { ux = (qx - x) / (d || 1); uy = (qy - y) / (d || 1); k = d + r; }
        else if (d < r) { ux = (x - qx) / (d || 1); uy = (y - qy) / (d || 1); k = r - d; }
        else continue;
        x += ux * k; y += uy * k; px += ux * k; py += uy * k; moved = true;
      }
      if (!moved) break;
    }
    return [x, y, px, py];
  }

  /* One physics step. (tx, ty) is where the player wants the plunger, relative to the robot.
     The plunger swings freely through the air. When it hits the junk it stays put (it grips, more on flat
     surfaces than on steep ones, and it slides down walls) and the robot moves instead: push to lift
     yourself, pull to hoist yourself up, swing and let go to fling yourself. */
  function physStep(s, tx, ty, h) {
    const tl = Math.hypot(tx, ty) || 1, cl = Math.max(ARM_MIN, Math.min(ARM, tl));
    tx = (tx / tl) * cl; ty = (ty / tl) * cl;
    let dx = tx - s.ox, dy = ty - s.oy;
    const dl = Math.hypot(dx, dy), lim = ARM_SPEED * h;
    if (dl > lim) { dx = (dx / dl) * lim; dy = (dy / dl) * lim; }
    let ox = s.ox + dx, oy = s.oy + dy;
    const x0 = s.x, y0 = s.y, hx0 = x0 + s.ox, hy0 = y0 + s.oy;
    let bx = x0 + s.vx * h, by = y0 + (s.vy + G * h) * h;
    // the plunger
    let [hx, hy, px, py] = pushOut(bx + ox, by + oy, HR);
    const grip = !!(px || py);
    if (grip) {
      // friction: the harder it is pressed into the surface, the less it slides along it
      const d = Math.hypot(px, py), nx = px / d, ny = py / d;
      const mx = hx - hx0, my = hy - hy0, mn = mx * nx + my * ny;
      const gx = mx - nx * mn, gy = my - ny * mn, gl = Math.hypot(gx, gy);
      if (gl > 1e-9) { const cut = Math.min(gl, MU * d) / gl; [hx, hy] = pushOut(hx - gx * cut, hy - gy * cut, HR); }
      bx = hx - ox; by = hy - oy;
    }
    // the robot
    const [rx, ry, qx, qy] = pushOut(bx, by, R);
    const onGround = !!(qx || qy);
    if (onGround) {
      bx = rx; by = ry;
      if (grip) {
        // the plunger holds on: the arm gives way
        ox = hx - bx; oy = hy - by;
        const ol = Math.hypot(ox, oy);
        if (ol > ARM) { ox = (ox / ol) * ARM; oy = (oy / ol) * ARM; }
      }
      const [h2x, h2y] = pushOut(bx + ox, by + oy, HR);
      ox = h2x - bx; oy = h2y - by;
    }
    let vx = (bx - x0) / h, vy = (by - y0) / h;
    if (onGround && !grip) {
      // rolling resistance of the wheel
      const n = Math.hypot(qx, qy), nx = qx / n, ny = qy / n, vn = vx * nx + vy * ny, f = Math.min(1, ROLL * h);
      vx -= (vx - nx * vn) * f; vy -= (vy - ny * vn) * f;
    }
    const v = Math.hypot(vx, vy);
    if (v > MAXV) { vx *= MAXV / v; vy *= MAXV / v; }
    s.x = bx; s.y = by; s.vx = vx; s.vy = vy; s.ox = ox; s.oy = oy;
    return grip;
  }

  const FALLS = [
    T('Gravity: 1, you: 0.', 'Zwaartekracht: 1, jij: 0.'),
    T('That was the scenic route down.', 'Dat was de toeristische route naar beneden.'),
    T('The scrap will still be there. So will you.', 'Het schroot is er nog. Jij ook.'),
    T('Every great climber falls. Some more than others.', 'Elke grote klimmer valt. De een wat vaker dan de ander.'),
    T('Deep breath. Grab the plunger.', 'Diep ademhalen. Pak de ontstopper.'),
    T('Look at it this way: you know the route now.', 'Zie het zo: je kent de route nu.'),
  ];

  App.register({
    id: 'scrap-climb', name: T('Scrap Climb', 'Schroottoren'), cat: 'arcade',
    by: 'IAMichan', added: '2026-12-07',
    desc: T('Climb a wobbly tower of junk with nothing but a plunger on a stick.', 'Beklim een wankele toren van schroot met alleen een ontstopper aan een stok.'),
    tags: 'klimmen physics ontstopper robot frustrerend climb plunger hard funny',
    score: { unit: 'time', better: 'min' },
    icon: '<circle cx="8" cy="15" r="4.5"/><path d="M8 19.5v1.5M11 12.5l7-7"/><path d="M16 3.5l4.5 4.5"/>',
    bestLabel: (rec) => { const v = rec.get('best:height', null); return v ? T('Best ', 'Record ') + v + ' m' : null; },
    help: T(`<p>Your robot has no legs, only a wheel and an arm with a plunger. Move the mouse or your finger around the robot: the plunger follows. Push it against the junk to lift yourself, hook it over edges to pull yourself up, and swing to fling yourself forward.</p>
      <p>Reach the golden platform at the top. It's tricky and falling is part of the fun, so take a breath and try again.</p>
      <h3>Variants</h3><ul><li><b>Flags</b>: there are four flags on the way up. Fallen down? Tap <b>Back to flag</b>.</li><li><b>No mercy</b>: no flags. Every fall counts.</li></ul>
      <p>Your climb is saved, so you can stop and carry on later.</p>`,
    `<p>Je robot heeft geen benen, alleen een wiel en een arm met een ontstopper. Beweeg de muis of je vinger rond de robot: de ontstopper volgt. Duw hem tegen het schroot om jezelf op te tillen, haak hem over randen om jezelf omhoog te trekken en zwaai om jezelf vooruit te slingeren.</p>
      <p>Haal het gouden platform bovenaan. Het is lastig en vallen hoort erbij, dus haal diep adem en probeer het opnieuw.</p>
      <h3>Varianten</h3><ul><li><b>Vlaggen</b>: onderweg staan vier vlaggen. Naar beneden gevallen? Tik op <b>Terug naar vlag</b>.</li><li><b>Genadeloos</b>: geen vlaggen. Elke val telt.</li></ul>
      <p>Je klim wordt bewaard, dus je kunt stoppen en later verder.</p>`),
    achievements: [
      { id: 'chute', name: T('Up the chute', 'Door de schoorsteen'), desc: T('Climb out of the chute (85 m).', 'Klim uit de schoorsteen (85 m).'), icon: 'flag', test: (e) => e.data && e.data.height >= 85 },
      { id: 'half', name: T('Halfway hero', 'Halverwege'), desc: T('Reach 135 m.', 'Haal 135 m.'), icon: 'star', test: (e) => e.data && e.data.height >= 135 },
      { id: 'top', name: T('King of the scrap heap', 'Koning van de schroothoop'), desc: T('Reach the top.', 'Haal de top.'), icon: 'crown', test: (e) => e.win },
      { id: 'nomercy', name: T('No mercy', 'Genadeloos'), desc: T('Reach the top without flags.', 'Haal de top zonder vlaggen.'), icon: 'flame', test: (e) => e.win && e.data && e.data.mode === 'hard' },
      { id: 'fall', name: T('What goes up', 'Wat omhoog gaat'), desc: T('Fall 80 m in one go.', 'Val 80 m in één keer.'), icon: 'bolt', test: (e) => e.data && e.data.bigFall >= 80 },
    ],
    css,
    mount(root, ctx) {
      const { h } = ctx;
      const mode = ctx.option('mode', 'flags');
      const m = (y) => Math.max(0, Math.round(-(y + R) / 10));
      const bestH = ctx.best('height') || 0;
      const bar = ctx.bar([{ key: 'h', label: T('Height', 'Hoogte'), value: '0 m', hl: true }, { key: 't', label: T('Time', 'Tijd'), value: '0:00' }, { key: 'b', label: T('Best', 'Record'), value: bestH ? bestH + ' m' : '–' }]);
      const flagBtn = mode === 'flags' ? ctx.btn(T('Back to flag', 'Terug naar vlag'), toFlag, 'ghost', 'flag') : null;
      const restartBtn = ctx.btn(T('Start over', 'Opnieuw beginnen'), () => { ctx.clearSave(); ctx.restart(); }, 'ghost', 'restart');
      root.append(bar, h('div', { class: 'g-row' }, ctx.optionSeg('mode', [['flags', T('Flags', 'Vlaggen')], ['hard', T('No mercy', 'Genadeloos')]], 'flags')));
      const { wrap, cv, g, pt } = ctx.canvas(W, H);
      wrap.classList.add('sc-wrap');
      root.append(h('div', { class: 'g-row' }, flagBtn, restartBtn), h('div', { class: 'sc-hint' }, T('Move the mouse or drag your finger around the robot to swing the plunger', 'Beweeg de muis of sleep je vinger rond de robot om de ontstopper te bewegen')));

      // state (also restored from a saved climb)
      const saved = ctx.load();
      const s = saved && saved.mode === mode ? saved : { mode, x: 110, y: -R, vx: 0, vy: 0, ox: 60, oy: -40, time: 0, top: 0, flag: -1, peak: -R, bigFall: 0 };
      if (flagBtn) flagBtn.disabled = s.flag < 0;
      // the camera follows the robot without lag, so the plunger only moves when you move the pointer
      const camFor = (y) => Math.min(y - H * 0.55, 70 - H);
      let state = 'ready', cam = camFor(s.y), pointer = null, wheel = 0, saveT = 0, said = 0, won = false;
      const ptr = { sx: s.x + s.ox, sy: s.y + s.oy - cam }; // the pointer in screen coordinates

      const ov = h('div', { class: 'overlay' });
      const showOverlay = (title, text) => { ov.replaceChildren(h('div', null, h('h3', null, title), h('p', null, text))); if (!ov.parentNode) wrap.appendChild(ov); };
      showOverlay(saved ? T('Carry on climbing', 'Verder klimmen') : T('Tap to start', 'Tik om te starten'), T('Move around the robot to swing the plunger. Push, hook and pull your way up.', 'Beweeg rond de robot om de ontstopper te zwaaien. Duw, haak en trek je omhoog.'));
      ctx.on(ov, 'pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); begin(); });
      function begin() { if (state === 'ready' || state === 'paused') { state = 'play'; ov.remove(); ctx.sfx.tap(); } }
      const setPtr = (e) => { const p = pt(e); ptr.sx = p.x; ptr.sy = p.y; pointer = true; };
      ctx.on(cv, 'pointerdown', (e) => { e.preventDefault(); begin(); setPtr(e); });
      ctx.on(cv, 'pointermove', (e) => { if (e.pointerType !== 'mouse' && e.buttons) setPtr(e); });
      // a mouse keeps steering when it leaves the canvas
      ctx.on(document, 'pointermove', (e) => { if (e.pointerType === 'mouse') setPtr(e); });
      ctx.on(document, 'visibilitychange', () => { if (document.hidden && state === 'play') { state = 'paused'; ctx.save(s); showOverlay(T('Paused', 'Pauze'), T('Tap to continue', 'Tik om verder te gaan')); } });

      function toFlag() {
        if (s.flag < 0 || state === 'over') return;
        s.x = FLAG_X[s.flag]; s.y = FLAGS[s.flag] - R - 2; s.vx = 0; s.vy = 0; s.ox = 40; s.oy = -60; s.peak = s.y; cam = camFor(s.y);
        ptr.sx = s.x + s.ox; ptr.sy = s.y + s.oy - cam;
        ctx.sfx.soft(); ctx.save(s);
        if (state !== 'play') begin();
      }

      // ---------- physics ----------
      function step(h1) {
        cam = camFor(s.y);
        physStep(s, ptr.sx - s.x, ptr.sy + cam - s.y, h1);
        wheel += (s.vx * h1) / R;
      }

      // ---------- loop ----------
      let lastSec = -1;
      ctx.loop((dt) => {
        if (state === 'play') {
          s.time += dt;
          for (let i = 0; i < 6; i++) step(dt / 6);
          const hm = m(s.y);
          bar.set('h', hm + ' m');
          if (hm > s.top) { s.top = hm; if (hm > bestH) bar.set('b', hm + ' m'); }
          const sec = Math.floor(s.time);
          if (sec !== lastSec) { lastSec = sec; bar.set('t', ctx.fmtTime(sec)); }
          // flags
          if (mode === 'flags') FLAGS.forEach((fy, i) => { if (i > s.flag && s.y < fy - R + 4 && Math.abs(s.x - FLAG_X[i]) < 70) { s.flag = i; flagBtn.disabled = false; ctx.toast(T('Flag ' + (i + 1) + ' reached', 'Vlag ' + (i + 1) + ' gehaald')); ctx.sfx.good(); } });
          // big falls
          if (s.y < s.peak) s.peak = s.y;
          const drop = (s.y - s.peak) / 10;
          if (drop > s.bigFall) s.bigFall = Math.round(drop);
          if (drop > 25 && Math.abs(s.vy) < 5) { if (performance.now() - said > 4000) { said = performance.now(); ctx.toast(FALLS[Math.floor(Math.random() * FALLS.length)]); ctx.tone(180, 0.25, 'triangle', 0.05); } s.peak = s.y; }
          if (Math.abs(s.vy) < 1 && Math.abs(s.vx) < 1) s.peak = s.y;
          saveT += dt;
          if (saveT > 1) { saveT = 0; ctx.save(s); ctx.setBest('height', s.top, 'max'); }
          if (s.y < TOP - R + 2 && s.x > 70 && s.x < 300) win();
        }
        cam = camFor(s.y);
        render();
      });

      function win() {
        if (won) return;
        won = true; state = 'over';
        ctx.clearSave();
        ctx.setBest('height', s.top, 'max');
        ctx.sfx.win(); ctx.vibrate([20, 40, 20, 40, 60]);
        const sec = Math.round(s.time);
        ctx.timeout(() => ctx.finish({
          win: true, score: sec,
          data: { mode, height: s.top, bigFall: s.bigFall },
          title: T('On top of the scrap heap!', 'Boven op de schroothoop!'),
          text: T('You made it in ' + ctx.fmtTime(sec) + '. Your biggest fall was ' + s.bigFall + ' m.', 'Je haalde het in ' + ctx.fmtTime(sec) + '. Je grootste val was ' + s.bigFall + ' m.'),
          stats: [[T('Time', 'Tijd'), ctx.fmtTime(sec)], [T('Biggest fall', 'Grootste val'), s.bigFall + ' m'], [T('Variant', 'Variant'), mode === 'hard' ? T('No mercy', 'Genadeloos') : T('Flags', 'Vlaggen')]],
        }), 900);
      }

      // ---------- drawing ----------
      const skyline = Array.from({ length: 14 }, (_, i) => ({ x: i * 28, w: 22 + ((i * 37) % 14), h: 40 + ((i * 53) % 90) }));
      function poly(p, fill) {
        g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y - cam) : g.moveTo(x, y - cam))); g.closePath();
        g.fillStyle = fill; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
      }
      function render() {
        const k = Math.min(1, -cam / 2600);
        const grad = g.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, `hsl(${215 + k * 40}, 55%, ${72 - k * 45}%)`); grad.addColorStop(1, `hsl(${30 - k * 10}, 70%, ${82 - k * 30}%)`);
        g.fillStyle = grad; g.fillRect(0, 0, W, H);
        // city skyline far away (parallax)
        g.fillStyle = `rgba(35,31,42,${0.18 + k * 0.1})`;
        for (const b of skyline) { const y = H - 40 - cam * 0.08 - 500; g.fillRect(b.x, y + 260 - b.h, b.w, b.h + 400); }
        g.lineJoin = 'round'; g.lineCap = 'round';
        // ground
        if (-cam < H + 50) { g.fillStyle = '#7E6A55'; g.fillRect(0, -cam, W, H); g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -cam); g.lineTo(W, -cam); g.stroke(); }
        // the course
        for (const o of COURSE) {
          if (o.y1 - cam < -20 || o.y0 - cam > H + 20) continue;
          poly(o.p, o.c);
          if (o.k === 'crate') { g.strokeStyle = 'rgba(122,78,36,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(o.x0 + 4, o.y0 - cam + 4); g.lineTo(o.x1 - 4, o.y1 - cam - 4); g.moveTo(o.x1 - 4, o.y0 - cam + 4); g.lineTo(o.x0 + 4, o.y1 - cam - 4); g.stroke(); }
          else if (o.k === 'tire') { const cx = (o.x0 + o.x1) / 2, cy = (o.y0 + o.y1) / 2 - cam; g.fillStyle = '#8A9AA8'; g.beginPath(); g.arc(cx, cy, (o.x1 - o.x0) * 0.2, 0, Math.PI * 2); g.fill(); g.strokeStyle = INK; g.stroke(); }
          else if (o.k === 'barrel') { g.strokeStyle = 'rgba(35,31,42,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(o.x0 + 2, o.y0 - cam + 26); g.lineTo(o.x1 - 2, o.y0 - cam + 26); g.moveTo(o.x0 + 2, o.y1 - cam - 26); g.lineTo(o.x1 - 2, o.y1 - cam - 26); g.stroke(); }
          else if (o.k === 'car') { g.fillStyle = '#BFE3F2'; g.fillRect(o.x0 + 10, o.y0 - cam + 6, (o.x1 - o.x0) * 0.35, 14); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(o.x0 + 10, o.y0 - cam + 6, (o.x1 - o.x0) * 0.35, 14); }
          else if (o.k === 'fridge') { g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(o.x0, o.y0 - cam + 28); g.lineTo(o.x1, o.y0 - cam + 28); g.moveTo(o.x1 - 10, o.y0 - cam + 8); g.lineTo(o.x1 - 10, o.y0 - cam + 20); g.stroke(); }
          else if (o.k === 'top') { g.font = '800 13px system-ui, sans-serif'; g.textAlign = 'center'; g.fillStyle = INK; g.fillText(T('THE TOP', 'DE TOP'), (o.x0 + o.x1) / 2, o.y0 - cam + 15); }
        }
        // flags
        if (mode === 'flags') FLAGS.forEach((fy, i) => {
          const x = FLAG_X[i] + 30, y = fy - cam;
          if (y < -60 || y > H + 10) return;
          g.strokeStyle = INK; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 34); g.stroke();
          g.fillStyle = i <= s.flag ? '#4E9F5E' : '#D6453D'; g.beginPath(); g.moveTo(x, y - 34); g.lineTo(x + 18, y - 28); g.lineTo(x, y - 22); g.closePath(); g.fill(); g.lineWidth = 2; g.stroke();
        });
        // where the plunger wants to go, when it is held back by the junk
        if (state === 'play') {
          let ax = ptr.sx - s.x, ay = ptr.sy + cam - s.y;
          const al = Math.hypot(ax, ay) || 1, ac = Math.max(ARM_MIN, Math.min(ARM, al));
          ax = (ax / al) * ac; ay = (ay / al) * ac;
          if (Math.hypot(ax - s.ox, ay - s.oy) > 12) {
            g.strokeStyle = 'rgba(35,31,42,.35)'; g.lineWidth = 2; g.setLineDash([3, 4]);
            g.beginPath(); g.arc(s.x + ax, s.y + ay - cam, 7, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
          }
        }
        // the robot: wheel, body, arm with plunger
        const bx = s.x, by = s.y - cam, tx = bx + s.ox, ty = by + s.oy;
        g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty); g.stroke();
        g.strokeStyle = '#C99A5E'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty); g.stroke();
        const a = Math.atan2(s.oy, s.ox);
        g.save(); g.translate(tx, ty); g.rotate(a);
        g.fillStyle = '#D6453D'; g.strokeStyle = INK; g.lineWidth = 2;
        g.beginPath(); g.moveTo(-6, -4); g.lineTo(-2, -9); g.quadraticCurveTo(5, -9, 5, 0); g.quadraticCurveTo(5, 9, -2, 9); g.lineTo(-6, 4); g.closePath(); g.fill(); g.stroke();
        g.restore();
        // wheel
        g.fillStyle = '#3B3542'; g.beginPath(); g.arc(bx, by + 6, 9, 0, Math.PI * 2); g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
        g.strokeStyle = '#8A9AA8'; g.beginPath(); g.moveTo(bx, by + 6); g.lineTo(bx + Math.cos(wheel) * 7, by + 6 + Math.sin(wheel) * 7); g.stroke();
        // body
        g.fillStyle = '#2E9C9A'; g.beginPath(); g.roundRect(bx - 13, by - 14, 26, 20, 7); g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
        g.fillStyle = '#22324F'; g.beginPath(); g.roundRect(bx - 9, by - 10, 18, 10, 4); g.fill();
        const look = s.ox > 0 ? 2 : -2;
        g.fillStyle = '#7FE08F'; g.fillRect(bx - 5 + look, by - 7, 3, 4); g.fillRect(bx + 2 + look, by - 7, 3, 4);
        g.strokeStyle = INK; g.beginPath(); g.moveTo(bx, by - 14); g.lineTo(bx, by - 20); g.stroke();
        g.fillStyle = '#F2C641'; g.beginPath(); g.arc(bx, by - 21, 3, 0, Math.PI * 2); g.fill(); g.stroke();
        // height scale on the side
        g.fillStyle = 'rgba(35,31,42,.45)'; g.font = '700 10px system-ui, sans-serif'; g.textAlign = 'left';
        for (let mm = Math.ceil(-(cam + H) / 100) * 10; mm * -10 > cam; mm += 10) { const y = -mm * 10 - cam; if (mm >= 0 && y > 8 && y < H - 4) { g.fillRect(0, y, 6, 2); g.fillText(mm + ' m', 8, y + 4); } }
      }
      render();
      if (!pointer) { ptr.sx = s.x + s.ox; ptr.sy = s.y + s.oy - cam; }
    },
  });
})();
