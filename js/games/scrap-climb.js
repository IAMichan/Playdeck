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
  const W = 360, H = 560, R = 15, HR = 6;
  const SUB = 1 / 480; // the longest physics step: short enough that nothing passes through a plank, also at the extremes of TUNE
  const TOUCH_GAIN = 1.25, AIM_SLACK = 24; // a finger drag moves the aim a bit further; the aim stays near the arm
  /* The values players may change (see App.tune in js/core/context.js). sens is a feel setting, in every mode; the physics
     only changes in the Sandbox. The ranges are tested (no tunnelling through scrap at any combination), so keep
     SUB * (armSpeed + maxv) below HR when you widen them. */
  const pct = (d) => (v) => Math.round((v / d) * 100) + '%';
  const TUNE = [
    { key: 'sens', name: T('Sensitivity', 'Gevoeligheid'), desc: T('How far the plunger moves when you move the mouse or your finger.', 'Hoe ver de ontstopper beweegt als je de muis of je vinger beweegt.'), min: 0.5, max: 2, step: 0.05, def: 1, feel: true, fmt: pct(1) },
    { key: 'grav', name: T('Gravity', 'Zwaartekracht'), min: 300, max: 2600, step: 50, def: 1400, fmt: pct(1400) },
    { key: 'arm', name: T('Arm length', 'Armlengte'), min: 60, max: 160, step: 2, def: 108, fmt: pct(108) },
    { key: 'armSpeed', name: T('Arm speed', 'Armsnelheid'), desc: T('How fast the plunger can swing.', 'Hoe snel de ontstopper kan zwaaien.'), min: 300, max: 2000, step: 50, def: 950, fmt: pct(950) },
    { key: 'ease', name: T('Arm response', 'Reactie van de arm'), desc: T('Low: the arm trails behind smoothly. High: it follows at once.', 'Laag: de arm loopt soepel achter je aan. Hoog: hij volgt meteen.'), min: 5, max: 100, step: 1, def: 40, fmt: pct(40) },
    { key: 'maxv', name: T('Top speed', 'Topsnelheid'), min: 200, max: 1000, step: 20, def: 560, fmt: pct(560) },
    { key: 'grip', name: T('Plunger grip', 'Grip van de ontstopper'), min: 0, max: 3, step: 0.05, def: 1.1, fmt: pct(1.1) },
    { key: 'roll', name: T('Rolling resistance', 'Rolweerstand'), min: 0, max: 10, step: 0.25, def: 3, fmt: pct(3) },
  ];
  /** The physics values: the defaults of TUNE, or what ctx.tune() gives. */
  const PHYS = Object.fromEntries(TUNE.map((t) => [t.key, t.def]));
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
  ].map((o) => withPose(bounds(o)));
  function bounds(o) { const xs = o.p.map((q) => q[0]), ys = o.p.map((q) => q[1]); return Object.assign(o, { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }); }
  const FLAGS = [-540, -1110, -1640, -2240];
  const FLAG_X = [182, 198, 86, 88];

  /* ---------- Make: a course of your own (js/core/creator.js) ----------
     data: { v: 1, top: height of the top platform (px, 10 px = 1 m), tx, tw: its left edge and width, sx: where the robot starts,
             flags: [[x, y], ...] (checkpoints, y on a surface), p: [[kind, cx, cy, w, h, degrees], ...] (y goes up = negative) }
     The check: everything within range, the robot starts free, there is room on the top, no gap too high to climb,
     and the maker climbed it to the top in Test. */
  const KINDS = {
    crate: { c: C.crate, k: 'crate', w: 70, h: 60, name: T('Crate', 'Krat') },
    barrel: { c: C.barrel, k: 'barrel', w: 52, h: 100, name: T('Barrel', 'Ton') },
    plank: { c: C.plank, k: 'plank', w: 110, h: 14, name: T('Plank', 'Plank') },
    blue: { c: C.blue, k: 'plank', w: 90, h: 14, name: T('Blue beam', 'Blauwe balk') },
    purple: { c: C.purple, k: 'plank', w: 90, h: 14, name: T('Purple beam', 'Paarse balk') },
    pipe: { c: C.pipe, k: 'pipe', w: 14, h: 120, name: T('Pipe', 'Pijp') },
    tire: { c: C.tire, k: 'tire', w: 56, h: 56, name: T('Tire', 'Band') },
    car: { c: C.car, k: 'car', w: 90, h: 46, name: T('Car', 'Auto') },
    fridge: { c: C.fridge, k: 'fridge', w: 62, h: 80, name: T('Fridge', 'Koelkast') },
  };
  const KIND_IDS = Object.keys(KINDS);
  const MIN_TOP = 300, MAX_TOP = 6000, MAX_PIECES = 150, MAX_FLAGS = 6, MAXGAP = 180;
  const deg = Math.PI / 180;
  /** A piece of the built-in course as data: [kind, cx, cy, w, h, degrees]. */
  function toPiece(o) {
    const n = o.p.length, cx = o.p.reduce((a, q) => a + q[0], 0) / n, cy = o.p.reduce((a, q) => a + q[1], 0) / n;
    if (n !== 4) { const d = 2 * Math.hypot(o.p[0][0] - cx, o.p[0][1] - cy); return ['tire', cx, cy, d, d, 0]; }
    const [a, b, c] = o.p;
    const kind = o.k === 'plank' ? (o.c === C.blue ? 'blue' : o.c === C.purple ? 'purple' : 'plank') : o.k || 'pipe';
    return [kind, cx, cy, Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1]), (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI];
  }
  /** Centre, size and angle of a course object, for drawing its details. */
  function withPose(o) { const q = toPiece(o); return Object.assign(o, { cx: q[1], cy: q[2], w: q[3], h: q[4], a: q[5] }); }
  function makeObj(kind, cx, cy, w, h, a) {
    const K = KINDS[kind];
    const tire = kind === 'tire';
    return bounds({ p: tire ? ngon(cx, cy, w / 2, 12) : beam(cx, cy, w, h, a), c: K ? K.c : C.gold, k: K ? K.k : 'top', cx, cy, w, h: tire ? w : h, a: tire ? 0 : a });
  }
  /** The course of a creation: its pieces plus the top platform (always last). */
  const buildCourse = (d) => d.p.map((q) => makeObj(q[0], q[1], q[2], q[3], q[4], q[5])).concat(makeObj('top', d.tx + d.tw / 2, -d.top + 10, d.tw, 20, 0));
  const ORIGINAL = () => ({ v: 1, top: -TOP, tx: 70, tw: 230, sx: 110, flags: FLAGS.map((y, i) => [FLAG_X[i] + 30, y]),
    p: COURSE.filter((o) => o.k !== 'top').map((o) => toPiece(o).map((v) => (typeof v === 'number' ? Math.round(v) : v))) });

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
  function pushOut(x, y, r, course) {
    let px = 0, py = 0;
    for (let it = 0; it < 3; it++) {
      let moved = false;
      if (x < r) { px += r - x; x = r; moved = true; }
      if (x > W - r) { px += W - r - x; x = W - r; moved = true; }
      if (y > -r) { py += -r - y; y = -r; moved = true; }
      for (const o of course) {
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
  function physStep(s, tx, ty, h, course, k) {
    const ARM = k.arm;
    // the aim may pass right through the robot: the arm gets short instead of flipping to the other side in one go
    const tl = Math.hypot(tx, ty) || 1, cl = Math.min(ARM, tl);
    tx = (tx / tl) * cl; ty = (ty / tl) * cl;
    // the arm eases towards the aim (smooth for small moves) and never swings faster than armSpeed
    let dx = tx - s.ox, dy = ty - s.oy;
    const dl = Math.hypot(dx, dy), lim = Math.min(k.armSpeed * h, dl * (1 - Math.exp(-k.ease * h)));
    if (dl > lim) { dx = (dx / dl) * lim; dy = (dy / dl) * lim; }
    let ox = s.ox + dx, oy = s.oy + dy;
    const x0 = s.x, y0 = s.y, hx0 = x0 + s.ox, hy0 = y0 + s.oy;
    let bx = x0 + s.vx * h, by = y0 + (s.vy + k.grav * h) * h;
    // the plunger
    let [hx, hy, px, py] = pushOut(bx + ox, by + oy, HR, course);
    const grip = !!(px || py);
    if (grip) {
      // friction: the harder it is pressed into the surface, the less it slides along it
      const d = Math.hypot(px, py), nx = px / d, ny = py / d;
      const mx = hx - hx0, my = hy - hy0, mn = mx * nx + my * ny;
      const gx = mx - nx * mn, gy = my - ny * mn, gl = Math.hypot(gx, gy);
      if (gl > 1e-9) { const cut = Math.min(gl, k.grip * d) / gl; [hx, hy] = pushOut(hx - gx * cut, hy - gy * cut, HR, course); }
      bx = hx - ox; by = hy - oy;
    }
    // the robot
    const [rx, ry, qx, qy] = pushOut(bx, by, R, course);
    const onGround = !!(qx || qy);
    if (onGround) {
      bx = rx; by = ry;
      if (grip) {
        // the plunger holds on: the arm gives way
        ox = hx - bx; oy = hy - by;
        const ol = Math.hypot(ox, oy);
        if (ol > ARM) { ox = (ox / ol) * ARM; oy = (oy / ol) * ARM; }
      }
      const [h2x, h2y] = pushOut(bx + ox, by + oy, HR, course);
      ox = h2x - bx; oy = h2y - by;
    }
    let vx = (bx - x0) / h, vy = (by - y0) / h;
    if (onGround && !grip) {
      // rolling resistance of the wheel
      const n = Math.hypot(qx, qy), nx = qx / n, ny = qy / n, vn = vx * nx + vy * ny, f = Math.min(1, k.roll * h);
      vx -= (vx - nx * vn) * f; vy -= (vy - ny * vn) * f;
    }
    const v = Math.hypot(vx, vy);
    if (v > k.maxv) { vx *= k.maxv / v; vy *= k.maxv / v; }
    s.x = bx; s.y = by; s.vx = vx; s.vy = vy; s.ox = ox; s.oy = oy;
    return grip;
  }

  /* ---------- drawing (the game and the editor) ---------- */
  const SKYLINE = Array.from({ length: 14 }, (_, i) => ({ x: i * 28, w: 22 + ((i * 37) % 14), h: 40 + ((i * 53) % 90) }));
  function drawSky(g, cam) {
    const k = Math.min(1, -cam / 2600);
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, `hsl(${215 + k * 40}, 55%, ${72 - k * 45}%)`); grad.addColorStop(1, `hsl(${30 - k * 10}, 70%, ${82 - k * 30}%)`);
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    // city skyline far away (parallax)
    g.fillStyle = `rgba(35,31,42,${0.18 + k * 0.1})`;
    for (const b of SKYLINE) { const y = H - 40 - cam * 0.08 - 500; g.fillRect(b.x, y + 260 - b.h, b.w, b.h + 400); }
    g.lineJoin = 'round'; g.lineCap = 'round';
    // ground
    if (-cam < H + 50) { g.fillStyle = '#7E6A55'; g.fillRect(0, -cam, W, H); g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -cam); g.lineTo(W, -cam); g.stroke(); }
  }
  /** One piece of scrap: its outline, then its details in its own (rotated) frame. */
  function drawPiece(g, o, cam) {
    g.beginPath(); o.p.forEach(([x, y], i) => (i ? g.lineTo(x, y - cam) : g.moveTo(x, y - cam))); g.closePath();
    g.fillStyle = o.c; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
    const w = o.w, hh = o.h, x0 = -w / 2, y0 = -hh / 2, x1 = w / 2, y1 = hh / 2;
    g.save(); g.translate(o.cx, o.cy - cam); g.rotate(o.a * deg);
    if (o.k === 'crate') { g.strokeStyle = 'rgba(122,78,36,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0 + 4, y0 + 4); g.lineTo(x1 - 4, y1 - 4); g.moveTo(x1 - 4, y0 + 4); g.lineTo(x0 + 4, y1 - 4); g.stroke(); }
    else if (o.k === 'tire') { g.fillStyle = '#8A9AA8'; g.beginPath(); g.arc(0, 0, w * 0.2, 0, Math.PI * 2); g.fill(); g.strokeStyle = INK; g.stroke(); }
    else if (o.k === 'barrel') { const b = Math.min(26, hh / 4); g.strokeStyle = 'rgba(35,31,42,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x0 + 2, y0 + b); g.lineTo(x1 - 2, y0 + b); g.moveTo(x0 + 2, y1 - b); g.lineTo(x1 - 2, y1 - b); g.stroke(); }
    else if (o.k === 'car') { if (hh > 24) { g.fillStyle = '#BFE3F2'; g.fillRect(x0 + 10, y0 + 6, w * 0.35, 14); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(x0 + 10, y0 + 6, w * 0.35, 14); } }
    else if (o.k === 'fridge') { if (hh > 36) { g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y0 + 28); g.lineTo(x1, y0 + 28); g.moveTo(x1 - 10, y0 + 8); g.lineTo(x1 - 10, y0 + 20); g.stroke(); } }
    else if (o.k === 'top') { g.font = '800 13px system-ui, sans-serif'; g.textAlign = 'center'; g.fillStyle = INK; g.fillText(T('THE TOP', 'DE TOP'), 0, y0 + 15); }
    g.restore();
  }
  /** A flag on its pole; x is the pole, y the foot of the pole on screen. */
  function drawFlag(g, x, y, reached) {
    g.strokeStyle = INK; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 34); g.stroke();
    g.fillStyle = reached ? '#4E9F5E' : '#D6453D'; g.beginPath(); g.moveTo(x, y - 34); g.lineTo(x + 18, y - 28); g.lineTo(x, y - 22); g.closePath(); g.fill(); g.lineWidth = 2; g.stroke();
  }
  /** The robot: wheel, body, arm with plunger. */
  function drawRobot(g, s, cam, wheel) {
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
  }
  /** Height scale on the side. */
  function drawScale(g, cam) {
    g.fillStyle = 'rgba(35,31,42,.45)'; g.font = '700 10px system-ui, sans-serif'; g.textAlign = 'left';
    for (let mm = Math.ceil(-(cam + H) / 100) * 10; mm * -10 > cam; mm += 10) { const y = -mm * 10 - cam; if (mm >= 0 && y > 8 && y < H - 4) { g.fillRect(0, y, 6, 2); g.fillText(mm + ' m', 8, y + 4); } }
  }

  /* ---------- Make: rules, editor, gallery ---------- */
  const isNum = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  /** Does a circle at (x, y) overlap a piece of the course? */
  const blocked = (x, y, r, course) => course.some((o) => !(x < o.x0 - r || x > o.x1 + r || y < o.y0 - r || y > o.y1 + r) && (inPoly(x, y, o.p) || closest(x, y, o.p)[2] < r));
  /** Vertical stretches (in px above the ground) without any scrap that are too high to climb: [[from, to], ...]. */
  function bigGaps(course, top) {
    const iv = course.map((o) => [-o.y1, -o.y0]).sort((a, b) => a[0] - b[0]);
    const out = [];
    let reach = 0;
    for (const [lo, hi] of iv) {
      if (reach >= top - 20) break;
      if (lo > reach + MAXGAP) out.push([reach, lo]);
      reach = Math.max(reach, hi);
    }
    return out;
  }
  function validateCourse(d) {
    const damaged = [T('This map is damaged.', 'Deze kaart is beschadigd.')];
    if (!d || typeof d !== 'object' || d.v !== 1 || !Array.isArray(d.p) || !Array.isArray(d.flags)) return damaged;
    const e = [];
    if (!isNum(d.top, MIN_TOP, MAX_TOP)) e.push(T(`The top must be between ${MIN_TOP / 10} and ${MAX_TOP / 10} m high.`, `De top moet tussen ${MIN_TOP / 10} en ${MAX_TOP / 10} m hoog liggen.`));
    if (!isNum(d.tw, 60, W) || !isNum(d.tx, 0, W - (isNum(d.tw, 0, W) ? d.tw : 0))) e.push(T('The top platform must lie within the course.', 'Het topplatform moet binnen de baan liggen.'));
    if (!isNum(d.sx, R, W - R)) e.push(T('The robot must start on the ground, within the course.', 'De robot moet op de grond binnen de baan beginnen.'));
    if (d.p.length > MAX_PIECES) e.push(T(`At most ${MAX_PIECES} pieces of scrap.`, `Maximaal ${MAX_PIECES} stukken schroot.`));
    if (d.flags.length > MAX_FLAGS) e.push(T(`At most ${MAX_FLAGS} flags.`, `Maximaal ${MAX_FLAGS} vlaggen.`));
    if (e.length) return e;
    const bad = d.p.findIndex((q) => !Array.isArray(q) || q.length !== 6 || !KINDS[q[0]] || !isNum(q[1], -40, W + 40) || !isNum(q[2], -d.top - 300, 40)
      || !isNum(q[3], 10, 400) || !isNum(q[4], 10, 400) || !isNum(q[5], -180, 180) || (q[0] === 'tire' && q[3] > 160));
    if (bad >= 0) return [T('Piece ' + (bad + 1) + ' is damaged.', 'Stuk ' + (bad + 1) + ' is beschadigd.')];
    if (d.flags.some((f) => !Array.isArray(f) || f.length !== 2 || !isNum(f[0], 0, W) || !isNum(f[1], -d.top, 0))) e.push(T('A flag lies outside the course.', 'Een vlag ligt buiten de baan.'));
    const course = buildCourse(d);
    if (blocked(d.sx, -R - 1, R, course)) e.push(T('The robot starts inside a piece of scrap. Move one of them.', 'De robot begint in een stuk schroot. Verplaats een van beide.'));
    let room = false;
    for (let x = d.tx + R; x <= d.tx + d.tw - R && !room; x += 4) if (!blocked(x, -d.top - R - 1, R, course)) room = true;
    if (!room) e.push(T('There is no room for the robot on the top platform.', 'Er is geen plek voor de robot op het topplatform.'));
    const gaps = bigGaps(course, d.top);
    if (gaps.length) {
      const [lo, hi] = gaps[0], m = Math.round(lo / 10), n = Math.round((hi - lo) / 10);
      e.push(T(`At ${m} m there is a gap of ${n} m without scrap: too high to climb. Fill it up a bit.`, `Op ${m} m zit een gat van ${n} m zonder schroot: te hoog om te klimmen. Vul het wat op.`));
    }
    return e;
  }
  const blankCourse = () => ({ v: 1, top: 500, tx: 60, tw: 200, sx: 70, flags: [],
    p: [['crate', 200, -30, 76, 60, 0], ['barrel', 306, -56, 52, 112, 0], ['plank', 200, -170, 120, 14, 0], ['tire', 80, -250, 60, 60, 0], ['plank', 190, -330, 150, 14, -15], ['crate', 300, -400, 60, 50, 0]] });
  function thumbCourse(d) {
    const sx = 48 / W, sy = 44 / (d.top + 30), Y = (y) => ((y + d.top + 30) * sy).toFixed(1);
    let out = '<rect width="48" height="48" fill="#9CC3E4"/><rect y="44" width="48" height="4" fill="#7E6A55"/>';
    for (const o of buildCourse(d)) out += `<polygon points="${o.p.map(([x, y]) => (x * sx).toFixed(1) + ',' + Y(y)).join(' ')}" fill="${o.c}" stroke="${INK}" stroke-width=".5"/>`;
    return out;
  }

  /** The editor: a tall canvas you scroll through, with an overview beside it. */
  function courseEditor(root, ed) {
    const { h } = ed;
    const d = ed.data;
    let course = buildCourse(d), gaps = bigGaps(course, d.top);
    let sel = null, drag = null, dirty = true, cam = 70 - H, snap = ed.setting('snap', true);
    const clampCam = () => { cam = clamp(cam, -d.top - 160, 70 - H); };
    const sn = (v, step) => (snap ? Math.round(v / step) * step : Math.round(v));
    const rebuild = () => { course = buildCourse(d); gaps = bigGaps(course, d.top); dirty = true; };
    const changed = () => { rebuild(); ed.change(); showSel(); };

    /* palette: tap a kind to drop it in the middle of the view */
    const pal = h('div', { class: 'sc-ed-pal' }, KIND_IDS.map((k) => h('button', { class: 'sc-ed-kind', type: 'button', onclick: () => addPiece(k) },
      h('span', { class: 'sc-ed-sw sc-ed-sw-' + k, style: { background: KINDS[k].c } }), h('span', null, KINDS[k].name))));
    const view = h('div', { class: 'sc-ed-view' });
    const selName = h('p', { class: 'sc-ed-selname' });
    const bRotL = ed.btn(T('Left', 'Linksom'), () => turn(-15), '', 'undo'), bRotR = ed.btn(T('Right', 'Rechtsom'), () => turn(15), '', 'restart');
    bRotL.setAttribute('aria-label', T('Rotate left', 'Draai linksom')); bRotR.setAttribute('aria-label', T('Rotate right', 'Draai rechtsom'));
    const bCopy = ed.btn(T('Copy', 'Kopie'), () => copy(), '', 'copy');
    const bDel = ed.btn(T('Delete', 'Weg'), () => del(), 'ghost', 'x');
    const selTools = ed.tools(bRotL, bRotR, bCopy, bDel);
    const selRow = ed.panel(T('Selected', 'Gekozen'), selName, selTools);
    selRow.classList.add('sc-ed-sel');
    const info = h('p', { class: 'sc-ed-info' });
    root.append(h('div', { class: 'sc-ed' },
      h('div', { class: 'sc-ed-left' }, view),
      h('div', { class: 'sc-ed-side' },
        selRow,
        ed.panel(T('Add scrap', 'Schroot toevoegen'), pal),
        ed.panel(T('Course', 'Baan'),
          info,
          ed.hint(T('Drag scrap to move it, the round handles to turn or resize it, and empty sky to scroll. Drag the golden top to set the height. Then climb it yourself with Test.',
            'Sleep schroot om het te verplaatsen, de ronde knoppen om het te draaien of te vergroten, en lege lucht om te scrollen. Sleep de gouden top om de hoogte te kiezen. Beklim hem daarna zelf met Testen.')),
          ed.tools(
            ed.btn(T('Flag', 'Vlag'), () => addFlag(), '', 'flag'),
            ed.btn(T('Empty', 'Leeg'), () => replace(Object.assign({}, d, { flags: [], p: [] }), T('Remove all scrap?', 'Al het schroot weghalen?')), 'ghost', 'erase')),
          ed.tools(ed.btn(T('Original course', 'Originele baan'), () => replace(ORIGINAL(), T('Start from the original course?', 'Beginnen met de originele baan?')), '', 'restart')),
          ed.toggle(T('Snap', 'Uitlijnen'), snap, (v) => { snap = v; ed.setSetting('snap', v); })))));
    const main = ed.canvas(W, H, view);
    main.wrap.classList.add('sc-ed-main');
    const mini = ed.canvas(36, H, view);
    mini.wrap.classList.add('sc-ed-mini');
    mini.cv.style.aspectRatio = 'auto';
    mini.wrap.setAttribute('aria-label', T('Overview: tap to scroll', 'Overzicht: tik om te scrollen'));

    function replace(data, q) {
      App.modal((close) => [h('h2', null, q), h('p', { class: 'sub' }, T('This replaces what is on your course now.', 'Dit vervangt wat nu op je baan staat.')),
        h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: close }, T('Cancel', 'Annuleren')),
          h('button', { class: 'btn primary', onclick: () => { close(); ed.reset(data); } }, T('Replace', 'Vervangen')))]);
    }
    function addPiece(k) {
      if (d.p.length >= MAX_PIECES) { ed.toast(T('That is the maximum of ' + MAX_PIECES + ' pieces.', 'Dat is het maximum van ' + MAX_PIECES + ' stukken.')); return; }
      const K = KINDS[k];
      d.p.push([k, sn(W / 2, 10), sn(Math.min(-K.h / 2 - 4, cam + H / 2), 10), K.w, K.h, 0]);
      sel = { t: 'piece', i: d.p.length - 1 };
      changed();
    }
    /** The y just above the first surface below (x, y): where a flag stands. */
    function surface(x, y) {
      const inside = (yy) => course.some((o) => inPoly(x, yy, o.p));
      while (y > -d.top - 200 && inside(y)) y -= 2;
      while (y < 0 && !inside(y + 2)) y += 2;
      return Math.round(Math.min(0, y));
    }
    function addFlag() {
      if (d.flags.length >= MAX_FLAGS) { ed.toast(T('That is the maximum of ' + MAX_FLAGS + ' flags.', 'Dat is het maximum van ' + MAX_FLAGS + ' vlaggen.')); return; }
      const x = W / 2;
      d.flags.push([x, Math.max(-d.top, surface(x, cam + H / 2))]);
      sel = { t: 'flag', i: d.flags.length - 1 };
      changed();
    }
    function turn(n) {
      if (!sel || sel.t !== 'piece') return;
      const q = d.p[sel.i];
      q[5] = ((q[5] + n + 540) % 360) - 180;
      if (q[5] === -180) q[5] = 180;
      changed();
    }
    function copy() {
      if (!sel || sel.t !== 'piece' || d.p.length >= MAX_PIECES) return;
      const q = d.p[sel.i].slice();
      q[1] = clamp(q[1] + 20, -20, W + 20); q[2] = Math.max(-d.top - 250, q[2] - 20);
      d.p.push(q);
      sel = { t: 'piece', i: d.p.length - 1 };
      changed();
    }
    function del() {
      if (!sel) return;
      if (sel.t === 'piece') d.p.splice(sel.i, 1);
      else if (sel.t === 'flag') d.flags.splice(sel.i, 1);
      else return;
      sel = null;
      changed();
    }
    function nudge(dx, dy) {
      if (!sel) return;
      if (sel.t === 'piece') { const q = d.p[sel.i]; q[1] = clamp(q[1] + dx, -20, W + 20); q[2] = clamp(q[2] + dy, -d.top - 260, 20); }
      else if (sel.t === 'top') { d.tx = clamp(d.tx + dx, 0, W - d.tw); d.top = clamp(d.top - dy, MIN_TOP, MAX_TOP); }
      else if (sel.t === 'flag') { const f = d.flags[sel.i]; f[0] = clamp(f[0] + dx, 6, W - 6); f[1] = clamp(f[1] + dy, -d.top, 0); }
      else if (sel.t === 'start') d.sx = clamp(d.sx + dx, R, W - R);
      changed();
    }
    function showSel() {
      const piece = sel && sel.t === 'piece';
      selName.textContent = !sel ? T('Tap scrap, a flag, the robot or the top to change it', 'Tik op schroot, een vlag, de robot of de top om hem te veranderen')
        : piece ? KINDS[d.p[sel.i][0]].name : sel.t === 'top' ? T('Top platform', 'Topplatform') + ' · ' + Math.round(d.top / 10) + ' m'
          : sel.t === 'start' ? T('Start of the robot', 'Start van de robot') : T('Flag ', 'Vlag ') + (sel.i + 1);
      selRow.classList.toggle('none', !sel);
      bRotL.hidden = bRotR.hidden = !piece || d.p[sel.i][0] === 'tire';
      bCopy.hidden = !piece;
      bDel.hidden = !(piece || (sel && sel.t === 'flag'));
      selTools.hidden = bDel.hidden;
      info.textContent = T(`Top at ${Math.round(d.top / 10)} m · ${d.p.length} pieces · ${d.flags.length} flags`, `Top op ${Math.round(d.top / 10)} m · ${d.p.length} stukken · ${d.flags.length} vlaggen`);
    }

    /* ---------- pointer: pick, drag, scroll ---------- */
    const local = (o, x, y) => { const c = Math.cos(-o.a * deg), s = Math.sin(-o.a * deg), dx = x - o.cx, dy = y - o.cy; return [dx * c - dy * s, dx * s + dy * c]; };
    const toWorld = (o, lx, ly) => { const c = Math.cos(o.a * deg), s = Math.sin(o.a * deg); return [o.cx + lx * c - ly * s, o.cy + lx * s + ly * c]; };
    const handles = (i) => {
      const o = course[i];
      return d.p[i][0] === 'tire' ? { size: toWorld(o, o.w * 0.3536, o.w * 0.3536), rot: null } : { size: toWorld(o, o.w / 2, o.h / 2), rot: toWorld(o, 0, -o.h / 2 - 26) };
    };
    const topObj = () => course[course.length - 1];
    function pick(p) {
      const near = (q, r) => q && Math.hypot(p.x - q[0], p.y - q[1]) < r;
      if (sel && sel.t === 'piece') { const hd = handles(sel.i); if (near(hd.rot, 18)) return { t: 'rot' }; if (near(hd.size, 18)) return { t: 'size' }; }
      const to = topObj();
      if (sel && sel.t === 'top' && near([to.x1, to.cy], 18)) return { t: 'topsize' };
      for (let i = d.flags.length - 1; i >= 0; i--) { const [fx, fy] = d.flags[i]; if (Math.abs(p.x - fx - 6) < 16 && p.y > fy - 40 && p.y < fy + 6) return { t: 'flag', i }; }
      if (Math.abs(p.x - d.sx) < 20 && p.y > -44 && p.y < 4) return { t: 'start' };
      for (let i = d.p.length - 1; i >= 0; i--) {
        const o = course[i];
        if (p.x < o.x0 - 8 || p.x > o.x1 + 8 || p.y < o.y0 - 8 || p.y > o.y1 + 8) continue;
        if (inPoly(p.x, p.y, o.p) || closest(p.x, p.y, o.p)[2] < 8) return { t: 'piece', i };
      }
      if (p.x > to.x0 - 6 && p.x < to.x1 + 6 && Math.abs(p.y - to.cy) < 18) return { t: 'top' };
      return null;
    }
    const at = (e) => { const q = main.pt(e); return { x: q.x, y: q.y + cam, sx: q.x, sy: q.y }; };
    ed.on(main.cv, 'pointerdown', (e) => {
      e.preventDefault();
      try { main.cv.setPointerCapture(e.pointerId); } catch (x) { /* not supported */ }
      const p = at(e), hit = pick(p);
      drag = { hit, x0: p.sx, y0: p.sy, cam0: cam, moved: false, last: p, ox: 0, oy: 0 };
      if (hit && hit.t === 'piece') { sel = { t: 'piece', i: hit.i }; drag.ox = p.x - d.p[hit.i][1]; drag.oy = p.y - d.p[hit.i][2]; }
      else if (hit && hit.t === 'top') { sel = { t: 'top' }; drag.ox = p.x - d.tx; drag.oy = p.y + d.top; }
      else if (hit && hit.t === 'flag') { sel = { t: 'flag', i: hit.i }; drag.ox = p.x - d.flags[hit.i][0]; drag.oy = p.y - d.flags[hit.i][1]; }
      else if (hit && hit.t === 'start') { sel = { t: 'start' }; drag.ox = p.x - d.sx; }
      showSel(); dirty = true;
    });
    ed.on(main.cv, 'pointermove', (e) => {
      if (!drag) return;
      const p = at(e);
      drag.last = p;
      if (!drag.moved && Math.hypot(p.sx - drag.x0, p.sy - drag.y0) < 4) return;
      drag.moved = true;
      apply(p);
    });
    function apply(p) {
      const hit = drag.hit;
      if (!hit) { cam = drag.cam0 - (p.sy - drag.y0); clampCam(); dirty = true; return; }
      if (hit.t === 'piece') { const q = d.p[hit.i]; q[1] = clamp(sn(p.x - drag.ox, 5), -20, W + 20); q[2] = clamp(sn(p.y - drag.oy, 5), -d.top - 260, 20); }
      else if (hit.t === 'rot') {
        const q = d.p[sel.i];
        let a = (Math.atan2(p.y - q[2], p.x - q[1]) / deg) + 90;
        a = ((a + 540) % 360) - 180;
        q[5] = snap ? Math.round(a / 5) * 5 : Math.round(a);
        if (q[5] <= -180) q[5] = 180;
      } else if (hit.t === 'size') {
        const q = d.p[sel.i], [lx, ly] = local(course[sel.i], p.x, p.y);
        if (q[0] === 'tire') q[3] = q[4] = clamp(sn(Math.hypot(lx, ly) * 2, 2), 20, 140);
        else { q[3] = clamp(sn(Math.abs(lx) * 2, 2), 10, 360); q[4] = clamp(sn(Math.abs(ly) * 2, 2), 10, 360); }
      } else if (hit.t === 'top') { d.top = clamp(sn(-(p.y - drag.oy), 10), MIN_TOP, MAX_TOP); d.tx = clamp(sn(p.x - drag.ox, 5), 0, W - d.tw); }
      else if (hit.t === 'topsize') d.tw = clamp(sn(p.x - d.tx, 5), 60, W - d.tx);
      else if (hit.t === 'flag') { const f = d.flags[hit.i]; f[0] = clamp(Math.round(p.x - drag.ox), 6, W - 6); f[1] = clamp(Math.round(p.y - drag.oy), -d.top, 0); }
      else if (hit.t === 'start') d.sx = clamp(Math.round(p.x - drag.ox), R, W - R);
      rebuild();
      if (hit.t === 'top') showSel();
    }
    const up = () => {
      if (!drag) return;
      const { hit, moved } = drag;
      drag = null;
      if (hit && moved) {
        if (hit.t === 'flag') { const f = d.flags[hit.i]; f[1] = Math.max(-d.top, surface(f[0], f[1])); }
        changed();
      } else if (!hit && !moved) { sel = null; showSel(); }
      dirty = true;
    };
    ed.on(main.cv, 'pointerup', up);
    ed.on(main.cv, 'pointercancel', up);
    ed.on(main.cv, 'wheel', (e) => { e.preventDefault(); cam += e.deltaY * (e.deltaMode === 1 ? 20 : 1); clampCam(); dirty = true; }, { passive: false });
    ed.keys((e) => {
      if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); cam += (e.key === 'PageUp' ? -1 : 1) * H * 0.8; clampCam(); dirty = true; return; }
      if (!sel) return;
      const k = e.shiftKey ? 10 : 1;
      const mv = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, -k], ArrowDown: [0, k] }[e.key];
      if (mv) { e.preventDefault(); nudge(mv[0], mv[1]); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); del(); }
      else if (e.key === 'q' || e.key === 'Q') turn(e.shiftKey ? -15 : -5);
      else if (e.key === 'e' || e.key === 'E') turn(e.shiftKey ? 15 : 5);
    });
    // the overview: tap or drag to jump there
    const fromMini = (sy) => (sy / H) * (d.top + 120) - d.top - 100;
    const miniY = (wy) => ((wy + d.top + 100) / (d.top + 120)) * H;
    let miniDown = false;
    const miniGo = (e) => { cam = fromMini(mini.pt(e).y) - H / 2; clampCam(); dirty = true; };
    ed.on(mini.cv, 'pointerdown', (e) => { e.preventDefault(); miniDown = true; try { mini.cv.setPointerCapture(e.pointerId); } catch (x) { /* not supported */ } miniGo(e); });
    ed.on(mini.cv, 'pointermove', (e) => { if (miniDown) miniGo(e); });
    ed.on(mini.cv, 'pointerup', () => (miniDown = false));
    ed.on(mini.cv, 'pointercancel', () => (miniDown = false));

    // while dragging something to the top or bottom edge, the view scrolls along
    ed.loop((dt) => {
      if (drag && drag.hit && drag.moved) {
        const sy = drag.last.sy, edge = 56;
        const v = sy < edge ? sy - edge : sy > H - edge ? sy - (H - edge) : 0;
        if (v) { const c0 = cam; cam += v * dt * 9; clampCam(); if (cam !== c0) apply({ x: drag.last.sx, y: drag.last.sy + cam, sx: drag.last.sx, sy: drag.last.sy }); }
      }
      if (dirty) { dirty = false; draw(); }
    });

    function knob(g, x, y) { g.fillStyle = '#FBF6EA'; g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill(); g.stroke(); }
    function outline(g, p) { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y - cam) : g.moveTo(x, y - cam))); g.closePath(); g.stroke(); }
    function draw() {
      const g = main.g;
      drawSky(g, cam);
      for (const [lo, hi] of gaps) {
        const y0 = -hi - cam, y1 = -lo - cam;
        if (y1 < 0 || y0 > H) continue;
        g.fillStyle = 'rgba(214,69,61,.2)'; g.fillRect(0, y0, W, y1 - y0);
        g.strokeStyle = 'rgba(214,69,61,.8)'; g.lineWidth = 2; g.setLineDash([6, 5]);
        g.beginPath(); g.moveTo(0, y0); g.lineTo(W, y0); g.moveTo(0, y1); g.lineTo(W, y1); g.stroke(); g.setLineDash([]);
        g.fillStyle = '#8E2F35'; g.font = '800 13px system-ui, sans-serif'; g.textAlign = 'center';
        g.fillText(T('Too high to climb', 'Te hoog om te klimmen'), W / 2, clamp((y0 + y1) / 2, 20, H - 20));
      }
      g.lineJoin = 'round'; g.lineCap = 'round';
      for (const o of course) if (!(o.y1 - cam < -20 || o.y0 - cam > H + 20)) drawPiece(g, o, cam);
      d.flags.forEach(([x, y]) => drawFlag(g, x, y - cam, false));
      drawRobot(g, { x: d.sx, y: -R, ox: 46, oy: -46 }, cam, 0);
      drawScale(g, cam);
      if (sel) {
        g.save(); g.lineWidth = 2.5; g.strokeStyle = '#FBF6EA'; g.setLineDash([6, 4]);
        if (sel.t === 'piece' || sel.t === 'top') outline(g, (sel.t === 'top' ? topObj() : course[sel.i]).p);
        else if (sel.t === 'start') g.strokeRect(d.sx - 22, -50 - cam, 44, 52);
        else { const [fx, fy] = d.flags[sel.i]; g.strokeRect(fx - 8, fy - cam - 42, 32, 46); }
        g.setLineDash([]);
        if (sel.t === 'piece') {
          const o = course[sel.i], hd = handles(sel.i);
          if (hd.rot) { const m = toWorld(o, 0, -o.h / 2); g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(m[0], m[1] - cam); g.lineTo(hd.rot[0], hd.rot[1] - cam); g.stroke(); knob(g, hd.rot[0], hd.rot[1] - cam); g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.arc(hd.rot[0], hd.rot[1] - cam, 4, -2.6, 1.2); g.stroke(); }
          knob(g, hd.size[0], hd.size[1] - cam);
          g.fillStyle = INK; g.fillRect(hd.size[0] - 3, hd.size[1] - cam - 3, 6, 6);
        } else if (sel.t === 'top') { const to = topObj(); knob(g, to.x1, to.cy - cam); g.fillStyle = INK; g.fillRect(to.x1 - 3, to.cy - cam - 3, 6, 6); }
        g.restore();
      }
      drawMini();
    }
    function drawMini() {
      const g = mini.g, sx = 36 / W;
      g.fillStyle = '#9CC3E4'; g.fillRect(0, 0, 36, H);
      g.fillStyle = '#7E6A55'; g.fillRect(0, miniY(0), 36, H);
      for (const [lo, hi] of gaps) { g.fillStyle = 'rgba(214,69,61,.55)'; g.fillRect(0, miniY(-hi), 36, miniY(-lo) - miniY(-hi)); }
      for (const o of course) { g.fillStyle = o.c; g.fillRect(o.x0 * sx, miniY(o.y0), Math.max(1.5, (o.x1 - o.x0) * sx), Math.max(1.5, miniY(o.y1) - miniY(o.y0))); }
      g.strokeStyle = INK; g.lineWidth = 2;
      g.strokeRect(1, miniY(cam), 34, miniY(cam + H) - miniY(cam));
    }
    showSel();
  }

  const CREATE = {
    check: 'beaten',
    blank: blankCourse,
    editor: courseEditor,
    validate: validateCourse,
    summary: (d) => T(`${Math.round(d.top / 10)} m high · ${d.p.length} pieces`, `${Math.round(d.top / 10)} m hoog · ${d.p.length} stukken`) + (d.flags.length ? T(` · ${d.flags.length} flags`, ` · ${d.flags.length} vlaggen`) : ''),
    thumb: thumbCourse,
    options: (d) => ({ mode: d.flags && d.flags.length ? 'flags' : 'hard' }),
    css: `
    .sc-ed { display: flex; flex-direction: column; gap: 16px; align-items: center; width: 100%; }
    .sc-ed-left { display: flex; justify-content: center; width: 100%; max-width: 470px; }
    .sc-ed-side { display: flex; flex-direction: column; gap: 14px; width: 100%; max-width: 470px; }
    @container mk-stage (min-width: 700px) {
      .sc-ed { display: grid; grid-template-columns: minmax(0, 470px) minmax(240px, 300px); justify-content: center; align-items: start; gap: 22px; }
    }
    .sc-ed-pal { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 6px; }
    .sc-ed-kind { display: flex; align-items: center; gap: 8px; height: 36px; padding: 0 10px; border-radius: var(--r-sm); border: 2px solid var(--edge); background: var(--surface-2); color: var(--ink); box-shadow: var(--toy-sm); font: 750 13px var(--round); cursor: pointer; white-space: nowrap; transition: transform .08s, box-shadow .08s; }
    .sc-ed-kind:active { transform: translateY(2px); box-shadow: none; }
    .sc-ed-sw { display: inline-block; flex: none; width: 16px; height: 12px; border: 1.5px solid ${INK}; border-radius: 3px; }
    .sc-ed-sw-plank, .sc-ed-sw-blue, .sc-ed-sw-purple { width: 20px; height: 6px; }
    .sc-ed-sw-pipe { width: 6px; height: 18px; }
    .sc-ed-sw-tire { width: 15px; height: 15px; border-radius: 50%; }
    .sc-ed-sw-barrel, .sc-ed-sw-fridge { width: 11px; height: 16px; }
    .sc-ed-sel .mk-tools { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .sc-ed-side .mk-tools .btn svg { flex: none; }
    .sc-ed-selname { margin: 0; font: 850 15px var(--round); color: var(--ink); }
    .sc-ed-sel.none .sc-ed-selname { font: 400 13px/1.45 var(--font); color: var(--muted); }
    .sc-ed-view { display: flex; gap: 8px; width: 100%; max-width: min(470px, calc((100vh - 170px) * 360 / 560 + 52px)); min-width: min(100%, 260px); }
    .sc-ed-view .canvas-wrap { max-width: none; border: 2px solid var(--ill-ink); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; }
    .sc-ed-main { flex: 1 1 auto; min-width: 0; cursor: grab; }
    .sc-ed-mini { flex: 0 0 40px; width: 40px; cursor: pointer; }
    .sc-ed-mini canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
    .sc-ed-info { margin: 0; font: 850 15px var(--round); color: var(--ink); font-variant-numeric: tabular-nums; }
    `,
  };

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
    controls: [
      { keys: ['Arrows', 'WASD'], pad: 'dpad', touch: T('Drag anywhere', 'Sleep ergens over het scherm'), do: T('Swing the plunger', 'De ontstopper zwaaien') },
      { keys: ['Space', 'Enter'], pad: 'A', touch: T('Tap the screen', 'Tik op het scherm'), do: T('Start or carry on', 'Starten of verder gaan') },
    ],
    help: T(`<p>Your robot has no legs, only a wheel and an arm with a plunger. Move the mouse, or drag your finger anywhere on the screen: the plunger moves along with it, around the robot. Push it against the junk to lift yourself, hook it over edges to pull yourself up, and swing to fling yourself forward.</p>
      <p>Reach the golden platform at the top. It's tricky and falling is part of the fun, so take a breath and try again.</p>
      <h3>Variants</h3><ul><li><b>Flags</b>: there are four flags on the way up. Fallen down? Tap <b>Back to flag</b>.</li><li><b>No mercy</b>: no flags. Every fall counts.</li></ul>
      <p>Your climb is saved, so you can stop and carry on later.</p>`,
    `<p>Je robot heeft geen benen, alleen een wiel en een arm met een ontstopper. Beweeg de muis of sleep je vinger ergens over het scherm: de ontstopper beweegt mee, rond de robot. Duw hem tegen het schroot om jezelf op te tillen, haak hem over randen om jezelf omhoog te trekken en zwaai om jezelf vooruit te slingeren.</p>
      <p>Haal het gouden platform bovenaan. Het is lastig en vallen hoort erbij, dus haal diep adem en probeer het opnieuw.</p>
      <h3>Varianten</h3><ul><li><b>Vlaggen</b>: onderweg staan vier vlaggen. Naar beneden gevallen? Tik op <b>Terug naar vlag</b>.</li><li><b>Genadeloos</b>: geen vlaggen. Elke val telt.</li></ul>
      <p>Je klim wordt bewaard, dus je kunt stoppen en later verder.</p>`),
    achievements: [
      { id: 'chute', name: T('Up the chute', 'Door de schoorsteen'), desc: T('Climb out of the chute (85 m).', 'Klim uit de schoorsteen (85 m).'), icon: 'flag', test: (e) => e.data && e.data.height >= 85 },
      { id: 'half', name: T('Halfway hero', 'Halverwege'), desc: T('Reach 135 m.', 'Haal 135 m.'), icon: 'star', test: (e) => e.data && e.data.height >= 135 },
      { id: 'top', name: T('King of the scrap heap', 'Koning van de schroothoop'), desc: T('Reach the top.', 'Haal de top.'), icon: 'crown', test: (e) => e.win && e.mode !== 'custom' },
      { id: 'nomercy', name: T('No mercy', 'Genadeloos'), desc: T('Reach the top without flags.', 'Haal de top zonder vlaggen.'), icon: 'flame', test: (e) => e.win && e.mode !== 'custom' && e.data && e.data.mode === 'hard' },
      { id: 'fall', name: T('What goes up', 'Wat omhoog gaat'), desc: T('Fall 80 m in one go.', 'Val 80 m in één keer.'), icon: 'bolt', test: (e) => e.data && e.data.bigFall >= 80 },
    ],
    css,
    tune: TUNE,
    changes: [{ by: 'IAMichan', date: '2026-12-08', what: T('Build your own maps in the editor and share them in the gallery.', 'Bouw je eigen kaarten in de editor en deel ze in de galerij.') },
      { by: 'IAMichan', date: '2026-12-09', what: T('Smoother controls: the plunger moves along with your mouse or finger instead of jumping to where you touch.', 'Soepelere besturing: de ontstopper beweegt mee met je muis of vinger in plaats van te springen naar waar je tikt.') },
      { by: 'IAMichan', date: '2026-12-09', what: T('Play with the keyboard or a game controller; the help lists the controls.', 'Speel met toetsenbord of gamecontroller; de uitleg noemt de besturing.') }],
    create: CREATE,
    mount(root, ctx) {
      const { h } = ctx;
      // Make: a course someone built themselves (checked again here: it can come from a link)
      const custom = ctx.custom ? (validateCourse(ctx.custom).length ? false : ctx.custom) : null;
      if (custom === false) { root.append(ctx.placeholder({ big: true, alert: true, art: 'x', text: T('This map is damaged and cannot be played.', 'Deze kaart is beschadigd en kan niet gespeeld worden.') })); return; }
      const course = custom ? buildCourse(custom) : COURSE;
      const topY = custom ? -custom.top : TOP, topX0 = custom ? custom.tx : 70, topX1 = custom ? custom.tx + custom.tw : 300;
      const flagY = custom ? custom.flags.map((f) => f[1]) : FLAGS;
      const flagX = custom ? custom.flags.map((f) => f[0]) : FLAG_X; // where you start again
      const poleX = custom ? flagX : FLAG_X.map((x) => x + 30);
      const mode = custom ? (flagY.length ? 'flags' : 'hard') : ctx.option('mode', 'flags');
      const m = (y) => Math.max(0, Math.round(-(y + R) / 10));
      const bestH = custom ? 0 : ctx.best('height') || 0;
      const bar = ctx.bar([{ key: 'h', label: T('Height', 'Hoogte'), value: '0 m', hl: true }, { key: 't', label: T('Time', 'Tijd'), value: '0:00' }, custom ? { key: 'b', label: T('Top', 'Top'), value: m(topY - R) + ' m' } : { key: 'b', label: T('Best', 'Record'), value: bestH ? bestH + ' m' : '–' }]);
      const flagBtn = mode === 'flags' ? ctx.btn(T('Back to flag', 'Terug naar vlag'), toFlag, 'ghost', 'flag') : null;
      const restartBtn = ctx.btn(T('Start over', 'Opnieuw beginnen'), () => { ctx.clearSave(); ctx.restart(); }, 'ghost', 'restart');
      root.append(bar);
      if (!custom) root.append(h('div', { class: 'g-row' }, ctx.optionSeg('mode', [['flags', T('Flags', 'Vlaggen')], ['hard', T('No mercy', 'Genadeloos')]], 'flags')));
      const { wrap, cv, g } = ctx.canvas(W, H);
      wrap.classList.add('sc-wrap');
      root.append(h('div', { class: 'g-row' }, flagBtn, restartBtn), h('div', { class: 'sc-hint' }, T('Move the mouse or drag your finger anywhere to swing the plunger', 'Beweeg de muis of sleep je vinger ergens over het scherm om de ontstopper te zwaaien')));

      // state (also restored from a saved climb)
      const saved = ctx.load();
      const s = saved && saved.mode === mode ? saved : { mode, x: custom ? custom.sx : 110, y: -R, vx: 0, vy: 0, ox: 60, oy: -40, time: 0, top: 0, flag: -1, peak: -R, bigFall: 0 };
      if (flagBtn) flagBtn.disabled = s.flag < 0;
      const camFor = (y) => Math.min(y - H * 0.55, 70 - H);
      let state = 'ready', cam = camFor(s.y), wheel = 0, saveT = 0, said = 0, won = false;
      /* The aim: where the plunger should go, relative to the robot. Moving the mouse or dragging a finger moves the aim
         by as much as the pointer moved, wherever on the screen it is. So touching the screen never makes the plunger jump,
         and the robot rolling along doesn't swing the arm to the other side. */
      const aim = { x: s.ox, y: s.oy };
      let last = null; // the previous pointer position (client px), while steering

      const ov = h('div', { class: 'overlay' });
      const showOverlay = (title, text) => { ov.replaceChildren(h('div', null, h('h3', null, title), h('p', null, text))); if (!ov.parentNode) wrap.appendChild(ov); };
      showOverlay(saved ? T('Carry on climbing', 'Verder klimmen') : T('Tap to start', 'Tik om te starten'), T('Move the mouse or drag your finger to swing the plunger. Push, hook and pull your way up.', 'Beweeg de muis of sleep je vinger om de ontstopper te zwaaien. Duw, haak en trek je omhoog.'));
      ctx.on(ov, 'pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); begin(); });
      function begin() { if (state === 'ready' || state === 'paused') { state = 'play'; ov.remove(); ctx.sfx.tap(); } }
      // the physics values of this round: the defaults, or the Sandbox values (read every frame, so a slider applies at once)
      const phys = Object.assign({}, PHYS);
      const readPhys = () => { for (const t of TUNE) phys[t.key] = ctx.tune(t.key) ?? t.def; };
      readPhys();
      const steer = (e, gain) => {
        if (last && state === 'play') {
          const k = (W / cv.getBoundingClientRect().width) * gain * phys.sens, max = phys.arm + AIM_SLACK;
          aim.x += (e.clientX - last.x) * k; aim.y += (e.clientY - last.y) * k;
          const l = Math.hypot(aim.x, aim.y);
          if (l > max) { aim.x *= max / l; aim.y *= max / l; }
        }
        last = { x: e.clientX, y: e.clientY };
      };
      ctx.on(cv, 'pointerdown', (e) => { e.preventDefault(); begin(); last = { x: e.clientX, y: e.clientY }; });
      ctx.on(cv, 'pointermove', (e) => { if (e.pointerType !== 'mouse' && e.buttons) steer(e, TOUCH_GAIN); });
      ctx.on(cv, 'pointerup', (e) => { if (e.pointerType !== 'mouse') last = null; });
      ctx.on(cv, 'pointercancel', (e) => { if (e.pointerType !== 'mouse') last = null; });
      // a mouse steers without a button and keeps steering when it leaves the canvas
      ctx.on(document, 'pointermove', (e) => { if (e.pointerType === 'mouse') steer(e, 1); });
      // keyboard and controller: the arrow keys / d-pad move the aim, Space / Enter / A starts
      const keys = ctx.input ? ctx.input.buttons({ left: ['ArrowLeft', 'a'], right: ['ArrowRight', 'd'], up: ['ArrowUp', 'w'], down: ['ArrowDown', 's'], go: [' ', 'Enter'] }) : null;
      const keySteer = (dt) => {
        if (!keys) return;
        if (keys.pressed('go')) begin();
        if (state !== 'play') return;
        const dx = (keys.held('right') ? 1 : 0) - (keys.held('left') ? 1 : 0), dy = (keys.held('down') ? 1 : 0) - (keys.held('up') ? 1 : 0);
        if (!dx && !dy) return;
        aim.x += dx * 220 * dt; aim.y += dy * 220 * dt;
        const l = Math.hypot(aim.x, aim.y);
        const max = phys.arm + AIM_SLACK;
        if (l > max) { aim.x *= max / l; aim.y *= max / l; }
      };
      ctx.on(document, 'visibilitychange', () => { if (document.hidden && state === 'play') { state = 'paused'; ctx.save(s); showOverlay(T('Paused', 'Pauze'), T('Tap to continue', 'Tik om verder te gaan')); } });

      function toFlag() {
        if (s.flag < 0 || state === 'over') return;
        s.x = flagX[s.flag]; s.y = flagY[s.flag] - R - 2; s.vx = 0; s.vy = 0; s.ox = 40; s.oy = -60; s.peak = s.y; cam = camFor(s.y);
        aim.x = s.ox; aim.y = s.oy;
        ctx.sfx.soft(); ctx.save(s);
        if (state !== 'play') begin();
      }

      // ---------- physics ----------
      function step(h1) {
        physStep(s, aim.x, aim.y, h1, course, phys);
        wheel += (s.vx * h1) / R;
      }

      // ---------- loop ----------
      let lastSec = -1;
      ctx.loop((dt) => {
        keySteer(dt);
        if (state === 'play') {
          readPhys();
          s.time += dt;
          const n = Math.ceil(dt / SUB);
          for (let i = 0; i < n; i++) step(dt / n);
          const hm = m(s.y);
          bar.set('h', hm + ' m');
          if (hm > s.top) { s.top = hm; if (hm > bestH) bar.set('b', hm + ' m'); }
          const sec = Math.floor(s.time);
          if (sec !== lastSec) { lastSec = sec; bar.set('t', ctx.fmtTime(sec)); }
          // flags
          if (mode === 'flags') flagY.forEach((fy, i) => { if (i > s.flag && s.y < fy - R + 4 && Math.abs(s.x - flagX[i]) < 70) { s.flag = i; flagBtn.disabled = false; ctx.toast(T('Flag ' + (i + 1) + ' reached', 'Vlag ' + (i + 1) + ' gehaald')); ctx.sfx.good(); } });
          // big falls
          if (s.y < s.peak) s.peak = s.y;
          const drop = (s.y - s.peak) / 10;
          if (drop > s.bigFall) s.bigFall = Math.round(drop);
          if (drop > 25 && Math.abs(s.vy) < 5) { if (performance.now() - said > 4000) { said = performance.now(); ctx.toast(FALLS[Math.floor(Math.random() * FALLS.length)]); ctx.tone(180, 0.25, 'triangle', 0.05); } s.peak = s.y; }
          if (Math.abs(s.vy) < 1 && Math.abs(s.vx) < 1) s.peak = s.y;
          saveT += dt;
          if (saveT > 1) { saveT = 0; ctx.save(s); if (!custom) ctx.setBest('height', s.top, 'max'); }
          if (s.y < topY - R + 2 && s.x > topX0 && s.x < topX1) win();
        }
        cam = camFor(s.y);
        render();
      });

      function win() {
        if (won) return;
        won = true; state = 'over';
        ctx.clearSave();
        if (!custom) ctx.setBest('height', s.top, 'max');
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
      function render() {
        drawSky(g, cam);
        // the course
        for (const o of course) if (!(o.y1 - cam < -20 || o.y0 - cam > H + 20)) drawPiece(g, o, cam);
        // flags
        if (mode === 'flags') flagY.forEach((fy, i) => { const y = fy - cam; if (y > -60 && y < H + 10) drawFlag(g, poleX[i], y, i <= s.flag); });
        // the aim: a faint ring, stronger when the junk holds the plunger back
        if (state === 'play') {
          let ax = aim.x, ay = aim.y;
          const al = Math.hypot(ax, ay) || 1, ac = Math.min(phys.arm, al);
          ax = (ax / al) * ac; ay = (ay / al) * ac;
          const off = Math.hypot(ax - s.ox, ay - s.oy) > 12;
          g.strokeStyle = off ? 'rgba(35,31,42,.45)' : 'rgba(35,31,42,.18)'; g.lineWidth = 2; g.setLineDash([3, 4]);
          g.beginPath(); g.arc(s.x + ax, s.y + ay - cam, 7, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
        }
        drawRobot(g, s, cam, wheel);
        drawScale(g, cam);
      }
      render();
    },
  });
})();
