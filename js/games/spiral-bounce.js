/* Spiral Bounce: a ball bounces on the rings of a tower. Turn the tower so it drops through the gaps, all the way down. */
(function () {
  const T = App.T;
  const css = `
  .sb-wrap { max-width: min(420px, calc((100vh - 230px) * 360 / 560 + 20px)); min-width: min(100%, 260px); padding: 8px; border: 2px solid var(--ill-ink); border-radius: 18px; background: var(--p-navy); box-shadow: 0 4px 0 var(--sb-sh); --sb-sh: var(--ill-shadow); cursor: grab; user-select: none; -webkit-user-select: none; touch-action: none; }
  .sb-wrap.drag { cursor: grabbing; }
  [data-theme="dark"] .sb-wrap { --sb-sh: rgba(0, 0, 0, .6); }
  .sb-wrap canvas { border: 2px solid var(--ill-ink); border-radius: 10px; touch-action: none; }
  .sb-wrap .overlay { inset: 8px; border-radius: 10px; background: rgba(35, 31, 42, .25); backdrop-filter: none; }
  .sb-wrap .overlay > div { background: var(--p-paper); color: var(--ill-ink); border: 2px solid var(--ill-ink); border-radius: 14px; padding: 14px 22px; box-shadow: 0 4px 0 rgba(0, 0, 0, .35); animation: pop .3s; }
  .sb-wrap .overlay p { color: #5b5560; }
  .sb-hint { font-size: 13px; color: var(--muted); text-align: center; }
  `;
  const W = 360, H = 560, CX = W / 2;
  const R_OUT = 122, R_IN = 32, TILT = 0.33, TH = 14, D = 124, N = 12, BR = 11;
  const RB = (R_IN + R_OUT) / 2 + 4; // the ball's distance from the middle of the tower
  const S = (Math.PI * 2) / N, TAU = Math.PI * 2;
  const GAP = 0, SOLID = 1, HAZ = 2;
  const K = '#231F2A', PAPER = '#FBF6EA', RED = '#D6453D', BALL = '#EE8E33';
  // the colour of the rings per stage: [top, side]
  const THEMES = [['#F2C641', '#C99A1F'], ['#2E9C9A', '#1F7472'], ['#3A78C9', '#285A9C'], ['#7B5CC8', '#5B419C'], ['#4E9F5E', '#387A45'], ['#F6EBD3', '#CDBF9F']];
  const SKIES = [['#22324F', '#3D5A80'], ['#2A2440', '#4B3F72'], ['#1D3B3A', '#2F6B5E'], ['#3A2633', '#6B3F55'], ['#1F2A44', '#35508A'], ['#2B2F3A', '#4F5666']];
  const pct = (d) => (v) => Math.round((v / d) * 100) + '%';
  /* Sandbox values (docs/game-contract.md). The ball falls at most 1100 px/s, so it moves at most 55 px in a frame of
     0.05 s: less than the 124 px between two rings, so it can never skip a ring. Bouncing higher than a ring is no
     problem either: the ring above is always gone already. Danger zones always leave three safe parts and a gap. */
  const TUNE = [
    { key: 'grav', name: T('Gravity', 'Zwaartekracht'), desc: T('How fast the ball falls.', 'Hoe snel de bal valt.'), min: 900, max: 2600, step: 50, def: 1700, fmt: pct(1700) },
    { key: 'bounce', name: T('Bounce height', 'Stuiterhoogte'), min: 40, max: 130, step: 2, def: 76, fmt: (v) => v + ' px' },
    { key: 'smash', name: T('Rings for a smash', 'Ringen voor een doorbraak'), desc: T('How many rings in a row the ball must fall through before it breaks anything.', 'Door hoeveel ringen op rij de bal moet vallen voordat hij alles breekt.'), min: 2, max: 6, step: 1, def: 3 },
    { key: 'danger', name: T('Danger zones', 'Gevaarlijke stukken'), desc: T('How many red parts the rings get.', 'Hoeveel rode stukken de ringen krijgen.'), min: 0, max: 2, step: 0.1, def: 1, restart: true, fmt: pct(1) },
    { key: 'turn', name: T('Turn speed', 'Draaisnelheid'), desc: T('How far the tower turns when you drag or hold an arrow key.', 'Hoe ver de toren draait als je sleept of een pijltjestoets vasthoudt.'), min: 0.5, max: 2, step: 0.05, def: 1, feel: true, fmt: pct(1) },
  ];

  /* 24 levels in three worlds: d = how hard the rings are, n = how many rings down to the finish. */
  const LV = [
    { d: 0, n: 8 }, { d: 0, n: 10 }, { d: 1, n: 10 }, { d: 1, n: 12 }, { d: 1, n: 14 }, { d: 2, n: 12 }, { d: 2, n: 14 }, { d: 2, n: 16 },
    { d: 3, n: 14 }, { d: 3, n: 16 }, { d: 3, n: 18 }, { d: 4, n: 16 }, { d: 4, n: 18 }, { d: 4, n: 20 }, { d: 5, n: 18 }, { d: 5, n: 22 },
    { d: 6, n: 18 }, { d: 6, n: 20 }, { d: 6, n: 24 }, { d: 7, n: 20 }, { d: 7, n: 24 }, { d: 8, n: 24 }, { d: 8, n: 28 }, { d: 9, n: 30 },
  ];
  function sbLevel(n) {
    const L = LV[n - 1] || LV[0];
    const a = n > 12 ? 3 : 2;
    return {
      options: { d: L.d, n: L.n },
      goal: T('Reach the finish, ' + L.n + ' rings down', 'Haal de finish, ' + L.n + ' ringen diep'),
      stars: (r) => { const s = (r && r.data && r.data.smashes) || 0; return s >= a ? 3 : s >= 1 ? 2 : 1; },
      starsText: T('Stars: 3★ with ' + a + ' smashes · 2★ with 1', 'Sterren: 3★ met ' + a + ' doorbraken · 2★ met 1'),
    };
  }

  App.register({
    id: 'spiral-bounce', name: T('Spiral Bounce', 'Spiraalstuiter'), cat: 'arcade',
    by: 'IAMichan', added: '2026-12-11',
    desc: T('Turn the tower and let the ball bounce down through the gaps. Stay off the red!', 'Draai de toren en laat de bal door de gaten naar beneden stuiteren. Blijf van het rood af!'),
    tags: 'bal stuiteren toren draaien spiraal vallen ball bounce tower helix spin drop fall',
    daily: true,
    score: { unit: 'points', better: 'max' },
    icon: '<path d="M12 7v15"/><ellipse cx="12" cy="11" rx="8" ry="2.6"/><ellipse cx="12" cy="18" rx="8" ry="2.6"/><circle cx="12" cy="4" r="1.8"/>',
    bestLabel: (rec) => { const v = rec.get('best:score', null); return v ? T('Best ', 'Record ') + v : null; },
    controls: [
      { keys: ['ArrowLeft', 'ArrowRight'], pad: 'dpad', do: T('Turn the tower', 'Toren draaien') },
      { keys: ['Space', 'Enter'], pad: 'A', do: T('Start or continue', 'Starten of verder') },
    ],
    help: T(`<p>A ball keeps bouncing on the rings of a tower. Drag left or right (or use the arrow keys) to turn the tower, so the ball drops through the <b>gaps</b>.</p>
      <p>Every ring you pass gives points; more when you fall through several rings in a row. Landing on a <b>red</b> part (with stripes) ends the game.</p>
      <p>Fall through three rings without bouncing and the ball glows: the next ring it hits <b>breaks</b>, red parts too.</p>
      <p>At the checkered ring at the bottom you clear the stage. The next stage is a bit harder: more red, smaller gaps and rings that turn by themselves.</p>
      <p><b>Easy</b>: less red. <b>Hard</b>: more red and turning rings sooner. In the <b>levels</b> you play to the finish of one tower.</p>`,
    `<p>Een bal stuitert steeds op de ringen van een toren. Sleep naar links of rechts (of gebruik de pijltjestoetsen) om de toren te draaien, zodat de bal door de <b>gaten</b> valt.</p>
      <p>Elke ring die je passeert geeft punten; meer als je door meerdere ringen achter elkaar valt. Land je op een <b>rood</b> stuk (met strepen), dan is het spel voorbij.</p>
      <p>Val door drie ringen zonder te stuiteren en de bal gaat gloeien: de volgende ring die hij raakt <b>breekt</b>, ook rode stukken.</p>
      <p>Bij de geblokte ring onderaan haal je de etappe. De volgende etappe is iets moeilijker: meer rood, kleinere gaten en ringen die zelf draaien.</p>
      <p><b>Makkelijk</b>: minder rood. <b>Moeilijk</b>: meer rood en eerder draaiende ringen. In de <b>levels</b> speel je naar de finish van één toren.</p>`),
    levels: {
      count: LV.length,
      get: sbLevel,
      worlds: [[T('First steps', 'Eerste stappen'), 1], [T('Red zone', 'Rode zone'), 9], [T('Spinning rings', 'Draaiende ringen'), 17]],
    },
    achievements: [
      { id: 'stage5', name: T('Deep down', 'Diep gezonken'), desc: T('Reach stage 5.', 'Haal etappe 5.'), icon: 'flag', test: (e) => e.data && e.data.stage >= 5 },
      { id: 'stage10', name: T('Bottomless', 'Bodemloos'), desc: T('Reach stage 10.', 'Haal etappe 10.'), icon: 'crown', test: (e) => e.data && e.data.stage >= 10 },
      { id: 'smash10', name: T('Wrecking ball', 'Sloopkogel'), desc: T('Break 10 rings in one game.', 'Breek 10 ringen in één potje.'), icon: 'bolt', test: (e) => e.data && e.data.smashes >= 10 },
      { id: 'fall6', name: T('Free fall', 'Vrije val'), desc: T('Fall through 6 rings without bouncing.', 'Val door 6 ringen zonder te stuiteren.'), icon: 'flame', test: (e) => e.data && e.data.bestFall >= 6 },
      { id: 'pts300', name: T('Spiral master', 'Spiraalmeester'), desc: T('Score 300 points.', 'Haal 300 punten.'), icon: 'star', test: (e) => e.mode !== 'level' && e.score >= 300 },
    ],
    css,
    tune: TUNE,
    mount(root, ctx) {
      const { h } = ctx;
      const lvl = ctx.mode === 'level';
      const lv = ctx.option('level', 'normal');
      const DIFF = { easy: { haz: 0.55, d: 0 }, normal: { haz: 1, d: 0 }, hard: { haz: 1.35, d: 2 } }[lv] || { haz: 1, d: 0 };
      const bestKey = lv === 'normal' ? 'score' : 'score:' + lv;
      const best = lvl ? 0 : ctx.best(bestKey) || 0;
      const lvD = lvl ? ctx.option('d', 0) : 0, lvN = lvl ? ctx.option('n', 10) : 0;
      const items = [{ key: 's', label: T('Points', 'Punten'), value: 0, hl: true }];
      items.push(lvl ? { key: 'g', label: T('Rings', 'Ringen'), value: '0/' + lvN } : { key: 'e', label: T('Stage', 'Etappe'), value: 1 });
      if (!lvl) items.push({ key: 'b', label: T('Best', 'Record'), value: best || '–' });
      const bar = ctx.bar(items);
      root.appendChild(bar);
      if (!lvl && (!ctx.locked || 'level' in ctx.session.options)) root.appendChild(h('div', { class: 'g-row' }, [ctx.optionSeg('level', [['easy', T('Easy', 'Makkelijk')], ['normal', T('Normal', 'Normaal')], ['hard', T('Hard', 'Moeilijk')]], 'normal')]));
      const { wrap, cv, g, pt } = ctx.canvas(W, H);
      wrap.classList.add('sb-wrap');
      root.appendChild(h('div', { class: 'sb-hint' }, T('Drag to turn the tower, or use the arrow keys', 'Sleep om de toren te draaien, of gebruik de pijltjestoetsen')));

      const calm = App.reducedMotion();
      // scenery and splashes only: their own little generator, so the seeded tower is the same for everyone
      let sd = 12345 + ctx.rand(1000);
      const fx = () => (sd = (sd * 16807) % 2147483647) / 2147483647;

      /* ---------- the tower ---------- */
      const rings = [];
      const stageLen = (s) => Math.min(8 + s * 2, 24);
      let genStage = 1, genIdx = 0; // the stage and ring number within it of the next ring to generate
      function makeRing(d, j, last, prev) {
        const segs = new Array(N).fill(SOLID);
        const r = { y: (rings.length + 1) * D, segs, goal: last, spin: 0, off: 0, gone: false, splats: [], stage: genStage, j };
        if (last) return r;
        // the gap: wide at first, narrower further down
        let gw = Math.max(1, 3 - Math.floor(d / 3)) + (ctx.rng.next() < 0.3 ? 1 : 0);
        gw = Math.min(gw, 3);
        const g0 = j === 0 && rings.length === 0 ? N / 2 - 1 : ctx.rand(N);
        for (let k = 0; k < gw; k++) segs[(g0 + k) % N] = GAP;
        if (d >= 2 && ctx.rng.next() < 0.25) segs[(g0 + gw + 3 + ctx.rand(N - gw - 6)) % N] = GAP;
        // danger zones: none on the first ring of a stage, then more and more
        const tuneHaz = ctx.tune('danger');
        const free = segs.filter((s) => s === SOLID).length;
        let haz = j === 0 ? 0 : Math.floor(ctx.rng.next() * (1.2 + Math.min(5, d * 0.75)) * DIFF.haz * tuneHaz);
        haz = Math.min(haz, free - 3);
        // the parts right under the previous ring's gap stay safe early on, so a straight drop never ends the game
        const under = new Set();
        if (prev && d < 3) prev.segs.forEach((s, k) => { if (s === GAP) under.add(k); });
        for (let tries = 0; haz > 0 && tries < 60; tries++) {
          const k = ctx.rand(N);
          if (segs[k] !== SOLID || under.has(k)) continue;
          segs[k] = HAZ; haz--;
          // red comes in pairs from difficulty 3
          if (d >= 3 && haz > 0 && segs[(k + 1) % N] === SOLID && !under.has((k + 1) % N)) { segs[(k + 1) % N] = HAZ; haz--; }
        }
        // rings that turn by themselves
        if (d >= 4 && ctx.rng.next() < Math.min(0.55, 0.12 + (d - 4) * 0.08)) r.spin = (ctx.rng.next() < 0.5 ? -1 : 1) * (0.5 + ctx.rng.next() * 0.7);
        return r;
      }
      function addRing() {
        const len = lvl ? lvN + 1 : stageLen(genStage);
        const d = lvl ? lvD : genStage - 1 + DIFF.d;
        const last = genIdx === len - 1;
        const r = makeRing(d, genIdx, last, rings[rings.length - 1]);
        r.len = len;
        rings.push(r);
        genIdx++;
        if (last && !lvl) { genStage++; genIdx = 0; }
      }
      const ensure = (i) => { while (rings.length <= i + 8 && !(lvl && rings.length && rings[rings.length - 1].goal)) addRing(); };
      ensure(0);

      /* ---------- state ---------- */
      const grav = () => ctx.tune('grav'), bounceV = () => Math.sqrt(2 * grav() * ctx.tune('bounce'));
      let rot = 0, next = 0, state = 'ready', score = 0, stage = 1, fall = 0, bestFall = 0, smashes = 0, bounces = 0, passedInStage = 0;
      const ball = { y: rings[0].y, vy: -bounceV(), sq: 0 };
      let cam = rings[0].y - 250, shake = 0, pop = null, bits = [], trail = [], stageT = 0;
      const segAt = (r) => { const a = (((-(rot + r.off)) % TAU) + TAU) % TAU; return Math.floor(a / S) % N; };
      const smashing = () => fall >= ctx.tune('smash');

      const ov = h('div', { class: 'overlay' });
      const showOverlay = (title, text) => { ov.replaceChildren(h('div', null, h('h3', null, title), h('p', null, text))); if (!ov.parentNode) wrap.appendChild(ov); };
      showOverlay(T('Tap to start', 'Tik om te starten'), lvl ? ctx.session.goal || T('Drop through the gaps', 'Val door de gaten') : T('Turn the tower, drop through the gaps', 'Draai de toren, val door de gaten'));
      function go() {
        if (state === 'ready') { state = 'play'; ov.remove(); ctx.sfx.tap(); return true; }
        if (state === 'paused') { state = 'play'; ov.remove(); return true; }
        return false;
      }

      /* ---------- what happens at a ring ---------- */
      function shatter(r) {
        r.gone = true;
        if (calm) return;
        const th = THEMES[(r.stage - 1) % THEMES.length];
        r.segs.forEach((s, k) => {
          if (s === GAP && !r.goal) return;
          const a = rot + r.off + (k + 0.5) * S, out = 160 + fx() * 160;
          bits.push({ x: CX + Math.sin(a) * (RB + 10), y: r.y + Math.cos(a) * RB * TILT, vx: Math.sin(a) * out, vy: -120 - fx() * 160 + Math.cos(a) * 60, r: fx() * 6, vr: (fx() - 0.5) * 12, life: 0.9, col: r.goal ? (k % 2 ? K : PAPER) : s === HAZ ? RED : th[0] });
        });
      }
      function pass(r, broke) {
        shatter(r);
        next++; passedInStage++;
        ensure(next);
        if (!broke) { fall++; bestFall = Math.max(bestFall, fall); }
        const pts = (lvl ? 1 : stage) + (broke ? stage * 2 : Math.max(0, fall - 1));
        score += pts;
        bar.set('s', score);
        if (lvl) bar.set('g', Math.min(next, lvN) + '/' + lvN);
        else if (best && score > best) bar.set('b', score);
        ctx.tone(440 + Math.min(fall, 10) * 70, 0.07, 'triangle', 0.06);
      }
      function land(r) {
        ball.y = r.y; ball.vy = -bounceV(); ball.sq = calm ? 0 : 1;
        fall = 0; bounces++;
        if (r.splats.length > 5) r.splats.shift();
        r.splats.push({ a: -r.off - rot, s: 0.8 + fx() * 0.5, d: RB + (fx() - 0.5) * 16 });
        ctx.tone(220, 0.05, 'sine', 0.05);
      }
      function cross(r) {
        if (r.goal) {
          // the finish: a checkered ring
          land(r);
          shatter(r); next++; ensure(next);
          if (lvl) return win();
          score += 10 * stage; bar.set('s', score);
          if (best && score > best) bar.set('b', score);
          stage++; passedInStage = 0; stageT = 1.6;
          bar.set('e', stage);
          say('+' + 10 * (stage - 1));
          ctx.sfx.good(); ctx.vibrate(15);
          return;
        }
        const s = r.segs[segAt(r)];
        if (s === GAP) return pass(r, false);
        if (smashing()) {
          smashes++;
          pass(r, true);
          land(r);
          shake = calm ? 0 : 1;
          say(T('Smash!', 'Doorbraak!'));
          ctx.tone(160, 0.14, 'sawtooth', 0.06); ctx.vibrate(18);
          return;
        }
        if (s === HAZ) return die(r);
        land(r);
      }
      function say(text) { pop = { text, t: 1 }; }

      const data = () => ({ stage: lvl ? 1 : stage, smashes, bestFall, bounces, rings: next });
      function win() {
        state = 'won';
        ctx.sfx.good(); ctx.vibrate(20);
        ctx.timeout(() => ctx.finish({
          win: true, score, data: data(),
          title: T('Finish!', 'Finish!'),
          text: T('You reached the bottom of the tower.', 'Je bent onderaan de toren.'),
          stats: [[T('Points', 'Punten'), score], [T('Smashes', 'Doorbraken'), smashes], [T('Longest fall', 'Langste val'), bestFall]],
        }), 900);
      }
      function die(r) {
        state = 'dead';
        ball.y = r.y; ball.vy = 0; ball.sq = 1;
        r.splats.push({ a: -r.off - rot, s: 1.5, d: RB, bad: true });
        shake = calm ? 0 : 1.2;
        ctx.sfx.bad(); ctx.vibrate([20, 40, 20]);
        if (!lvl) ctx.setBest(bestKey, score, 'max');
        ctx.timeout(() => ctx.finish({
          win: lvl ? false : score > 0 ? true : undefined, score, data: data(),
          title: lvl ? T('Not quite', 'Niet gehaald') : best && score > best ? T('New best', 'Nieuw record') : T('Splat!', 'Pats!'),
          text: lvl ? T('You got ' + Math.min(next, lvN) + ' of ' + lvN + ' rings down.', 'Je kwam ' + Math.min(next, lvN) + ' van de ' + lvN + ' ringen diep.')
            : T('You reached stage ' + stage + ' with ' + score + ' points.', 'Je haalde etappe ' + stage + ' met ' + score + ' punten.'),
          stats: (lvl ? [] : [[T('Stage', 'Etappe'), stage]]).concat([[T('Rings', 'Ringen'), next], [T('Smashes', 'Doorbraken'), smashes], [T('Longest fall', 'Langste val'), bestFall]]),
        }), 1100);
      }

      /* ---------- input ---------- */
      const btns = ctx.input.buttons({ left: ['ArrowLeft', 'a'], right: ['ArrowRight', 'd'], go: [' ', 'Enter'] });
      let drag = null;
      ctx.on(cv, 'pointerdown', (e) => {
        e.preventDefault();
        go();
        drag = { id: e.pointerId, x: pt(e).x };
        wrap.classList.add('drag');
        try { cv.setPointerCapture(e.pointerId); } catch (_) { /* not supported */ }
      });
      ctx.on(wrap, 'pointerdown', (e) => { if (ov.contains(e.target)) go(); });
      ctx.on(cv, 'pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const x = pt(e).x;
        if (state === 'play') rot += (x - drag.x) * 0.018 * ctx.tune('turn');
        drag.x = x;
      });
      const release = (e) => { if (drag && e.pointerId === drag.id) { drag = null; wrap.classList.remove('drag'); } };
      ctx.on(cv, 'pointerup', release);
      ctx.on(cv, 'pointercancel', release);
      ctx.on(document, 'visibilitychange', () => { if (document.hidden && state === 'play') { state = 'paused'; drag = null; showOverlay(T('Paused', 'Pauze'), T('Tap to continue', 'Tik om verder te gaan')); } });

      /* ---------- the loop ---------- */
      ctx.loop((dt) => {
        dt = Math.min(dt, 0.05);
        const goHit = btns.pressed('go');
        if (state === 'ready' || state === 'paused') { if (goHit || btns.held('left') || btns.held('right')) go(); }
        if (state === 'play') {
          const turn = (btns.held('right') ? 1 : 0) - (btns.held('left') ? 1 : 0);
          rot += turn * 3.4 * ctx.tune('turn') * dt;
        }
        if (state === 'play' || state === 'ready') {
          for (let i = next; i < Math.min(rings.length, next + 10); i++) rings[i].off += rings[i].spin * dt;
          const prevY = ball.y;
          ball.vy = Math.min(1100, ball.vy + grav() * dt);
          ball.y += ball.vy * dt;
          const r = rings[next];
          if (r && ball.vy > 0 && prevY <= r.y && ball.y >= r.y) {
            if (state === 'ready') land(r); else cross(r);
          }
          if (!calm && state === 'play' && smashing()) trail.push({ y: ball.y, life: 0.25 });
        }
        ball.sq = Math.max(0, ball.sq - dt * 6);
        for (const b of bits) { b.vy += 900 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; b.life -= dt; }
        bits = bits.filter((b) => b.life > 0);
        for (const t of trail) t.life -= dt;
        trail = trail.filter((t) => t.life > 0);
        shake = Math.max(0, shake - dt * 4);
        stageT = Math.max(0, stageT - dt);
        if (pop) { pop.t -= dt * 1.3; if (pop.t <= 0) pop = null; }
        const camT = ball.y - 200;
        if (camT > cam) cam = calm ? camT : cam + (camT - cam) * Math.min(1, dt * 7);
        draw();
      });

      /* ---------- drawing ---------- */
      const px = (a, r) => CX + Math.sin(a) * r;
      const py = (y, a, r) => y + Math.cos(a) * r * TILT;
      function arc(y, a0, a1, r, rev, dy) {
        const steps = 5;
        for (let i = 0; i <= steps; i++) { const a = rev ? a1 - (a1 - a0) * i / steps : a0 + (a1 - a0) * i / steps; g.lineTo(px(a, r), py(y, a, r) + (dy || 0)); }
      }
      function wedgePath(y, a0, a1) { g.beginPath(); arc(y, a0, a1, R_OUT); arc(y, a0, a1, R_IN + 1, true); g.closePath(); }
      function hatch(y, a0, a1) {
        g.save(); wedgePath(y, a0, a1); g.clip();
        g.strokeStyle = 'rgba(35,31,42,.55)'; g.lineWidth = 3;
        const x0 = Math.min(px(a0, R_OUT), px(a1, R_OUT), px(a0, R_IN), px(a1, R_IN)) - 20, x1 = Math.max(px(a0, R_OUT), px(a1, R_OUT), px(a0, R_IN), px(a1, R_IN)) + 20;
        g.beginPath();
        for (let x = x0 - 60; x < x1; x += 10) { g.moveTo(x, y + 60); g.lineTo(x + 60, y - 60); }
        g.stroke(); g.restore();
      }
      // one ring, back half (behind the pillar) or front half
      function ring(r, sy, front) {
        const th = THEMES[(r.stage - 1) % THEMES.length];
        for (let k = 0; k < N; k++) {
          const s = r.segs[k];
          if (s === GAP && !r.goal) continue;
          const a0 = rot + r.off + k * S, a1 = a0 + S;
          if ((Math.cos((a0 + a1) / 2) > 0) !== front) continue;
          const top = r.goal ? (k % 2 ? K : PAPER) : s === HAZ ? RED : th[0];
          const side = r.goal ? (k % 2 ? '#000' : '#CDBF9F') : s === HAZ ? '#9E2F29' : th[1];
          if (front) {
            g.beginPath(); arc(sy, a0, a1, R_OUT); arc(sy, a0, a1, R_OUT, true, TH); g.closePath();
            g.fillStyle = side; g.fill(); g.strokeStyle = K; g.lineWidth = 2; g.stroke();
          }
          wedgePath(sy, a0, a1);
          g.fillStyle = top; g.fill();
          g.strokeStyle = K; g.lineWidth = 2; g.stroke();
          if (s === HAZ && !r.goal) hatch(sy, a0, a1);
        }
        // the ball's paint marks
        for (const p of r.splats) {
          const a = p.a + rot + r.off;
          if ((Math.cos(a) > 0) !== front || r.segs[((Math.floor(((p.a % TAU) + TAU) % TAU / S)) % N)] === GAP) continue;
          g.fillStyle = p.bad ? 'rgba(35,31,42,.75)' : BALL;
          g.beginPath(); g.ellipse(px(a, p.d), py(sy, a, p.d), 9 * p.s, 9 * p.s * TILT * 1.3, 0, 0, TAU); g.fill();
          g.beginPath(); g.arc(px(a + 0.12, p.d + 12), py(sy, a + 0.12, p.d + 12), 2.4 * p.s, 0, TAU); g.fill();
        }
      }
      const outlined = (text, x, y, size, fill) => { g.font = '800 ' + size + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = Math.max(4, size / 7); g.strokeStyle = K; g.strokeText(text, x, y); g.fillStyle = fill; g.fillText(text, x, y); };
      function draw() {
        const sk = SKIES[(stage - 1) % SKIES.length];
        const grad = g.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, sk[0]); grad.addColorStop(1, sk[1]);
        g.fillStyle = grad; g.fillRect(0, 0, W, H);
        // floating dots in the background, slower than the tower
        g.fillStyle = 'rgba(251,246,234,.08)';
        for (let i = 0; i < 14; i++) { const y = ((i * 97 - cam * 0.3) % (H + 80) + H + 80) % (H + 80) - 40; g.beginPath(); g.arc((i * 71) % W, y, 4 + (i % 4) * 3, 0, TAU); g.fill(); }
        g.save();
        const sh = shake > 0 ? Math.sin(shake * 40) * shake * 5 : 0;
        g.translate(sh, -cam);
        const vis = [];
        for (let i = next; i < rings.length; i++) { const r = rings[i]; if (r.y - cam > H + 60) break; if (r.y - cam > -60) vis.push(r); }
        for (let i = vis.length - 1; i >= 0; i--) ring(vis[i], vis[i].y, false);
        // the pillar
        const top = cam - 10, bottom = cam + H + 10;
        g.fillStyle = PAPER; g.fillRect(CX - R_IN, top, R_IN * 2, bottom - top);
        g.fillStyle = 'rgba(35,31,42,.12)'; g.fillRect(CX + R_IN * 0.35, top, R_IN * 0.65, bottom - top);
        g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(CX - R_IN * 0.7, top, 5, bottom - top);
        g.strokeStyle = K; g.lineWidth = 2;
        g.beginPath(); g.moveTo(CX - R_IN, top); g.lineTo(CX - R_IN, bottom); g.moveTo(CX + R_IN, top); g.lineTo(CX + R_IN, bottom); g.stroke();
        // front halves from the bottom up, with the ball between the ring below it and the ring above it
        const by = ball.y + RB * TILT;
        let drawn = false;
        for (let i = vis.length - 1; i >= 0; i--) {
          if (!drawn && vis[i].y < ball.y - 1) { drawBall(by); drawn = true; }
          ring(vis[i], vis[i].y, true);
        }
        if (!drawn) drawBall(by);
        for (const b of bits) {
          g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.globalAlpha = Math.min(1, b.life * 2);
          g.fillStyle = b.col; g.strokeStyle = K; g.lineWidth = 1.5;
          g.beginPath(); g.rect(-9, -4, 18, 8); g.fill(); g.stroke();
          g.restore();
        }
        g.restore();
        // the score, the stage and how far down you are
        if (state !== 'ready') {
          outlined(String(score), W / 2, 74, 42, PAPER);
          if (state === 'play' && fall >= 2) outlined((smashing() ? T('Smash ×', 'Doorbraak ×') : T('Fall ×', 'Val ×')) + fall, W / 2, 98, 15, smashing() ? '#F2C641' : '#9FD8F2');
        }
        progressBar();
        if (pop) outlined(pop.text, W / 2, 150 - (calm ? 0 : (1 - pop.t) * 20), 22, '#F2C641');
        if (stageT > 0) { g.globalAlpha = Math.min(1, stageT); outlined(T('Stage ', 'Etappe ') + stage, W / 2, H / 2 - 60, 30, PAPER); g.globalAlpha = 1; }
      }
      function drawBall(by) {
        const glow = state === 'play' && smashing();
        for (const t of trail) { g.fillStyle = `rgba(242,198,65,${t.life * 2})`; g.beginPath(); g.arc(CX, t.y + RB * TILT - BR, BR * (0.5 + t.life * 2), 0, TAU); g.fill(); }
        const sq = ball.sq * 0.35;
        const cy = by - BR * (1 - sq);
        g.fillStyle = 'rgba(35,31,42,.25)';
        g.beginPath(); g.ellipse(CX, rings[next] && !rings[next].gone ? rings[next].y + RB * TILT : by, BR * 0.9, BR * 0.3, 0, 0, TAU); g.fill();
        if (glow) { g.fillStyle = 'rgba(242,198,65,.45)'; g.beginPath(); g.arc(CX, cy, BR + 7, 0, TAU); g.fill(); }
        g.fillStyle = glow ? '#F2C641' : BALL;
        g.beginPath(); g.ellipse(CX, cy, BR * (1 + sq), BR * (1 - sq), 0, 0, TAU); g.fill();
        g.strokeStyle = K; g.lineWidth = 2; g.stroke();
        g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(CX - 3.5, cy - 4, 3, 0, TAU); g.fill();
      }
      function progressBar() {
        const x0 = 58, x1 = W - 58, y = 22, cur = rings[next] || rings[rings.length - 1];
        const len = lvl ? lvN : stageLen(stage), done = lvl ? Math.min(next, lvN) : Math.min(passedInStage, len - 1);
        const f = Math.max(0, Math.min(1, done / Math.max(1, len - 1)));
        g.fillStyle = 'rgba(251,246,234,.25)'; g.fillRect(x0, y - 4, x1 - x0, 8);
        g.fillStyle = THEMES[((cur ? cur.stage : stage) - 1) % THEMES.length][0]; g.fillRect(x0, y - 4, (x1 - x0) * f, 8);
        g.strokeStyle = K; g.lineWidth = 2; g.strokeRect(x0, y - 4, x1 - x0, 8);
        const badge = (x, text, on) => {
          g.fillStyle = on ? '#F2C641' : PAPER; g.beginPath(); g.arc(x, y, 14, 0, TAU); g.fill(); g.stroke();
          g.fillStyle = K; g.font = '800 13px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(text, x, y + 4.5);
        };
        if (lvl) { badge(x0 - 18, String(ctx.session.level || 1), true); badge(x1 + 18, '★', false); }
        else { badge(x0 - 18, String(stage), true); badge(x1 + 18, String(stage + 1), false); }
      }
      draw();
    },
  });
})();
