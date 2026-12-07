(function () {
  const css = `
  .sl-wrap { max-width: 460px; padding: 9px; border: 2px solid var(--ill-ink); border-radius: 16px; box-shadow: 0 4px 0 var(--sl-sh);
    background: repeating-linear-gradient(92deg, transparent 0 7px, rgba(120, 72, 30, .14) 7px 9px, transparent 9px 17px), var(--p-wood); --sl-sh: var(--ill-shadow); }
  .sl-wrap.sl-open { background: repeating-linear-gradient(45deg, var(--p-felt) 0 8px, var(--p-felt-d) 8px 16px); }
  [data-theme="dark"] .sl-wrap { --sl-sh: rgba(0, 0, 0, .6); }
  .sl-wrap canvas { border: 2px solid var(--ill-ink); border-radius: 8px; }
  .sl-wrap .overlay { inset: 9px; border-radius: 8px; background: rgba(35, 31, 42, .28); backdrop-filter: none; }
  .sl-wrap .overlay > div { background: var(--p-paper); color: var(--ill-ink); border: 2px solid var(--ill-ink); border-radius: 14px; padding: 14px 22px; box-shadow: 0 4px 0 rgba(0, 0, 0, .35); animation: pop .3s; }
  .sl-wrap .overlay p { color: #5b5560; }
  .sl-pad { display: grid; grid-template-columns: repeat(3, 58px); grid-template-rows: repeat(2, 50px); gap: 8px; justify-content: center; --sl-sh: var(--ill-shadow); }
  [data-theme="dark"] .sl-pad { --sl-sh: rgba(0, 0, 0, .6); }
  .sl-pad button { border: 2px solid var(--ill-ink); background: var(--p-cream); border-radius: 12px; color: var(--ill-ink); display: grid; place-items: center; cursor: pointer; touch-action: none; box-shadow: 0 4px 0 var(--sl-sh), inset 0 -3px 0 rgba(168, 116, 63, .35); transition: transform .06s, box-shadow .06s; }
  .sl-pad button:active { transform: translateY(3px); box-shadow: 0 1px 0 var(--sl-sh), inset 0 -2px 0 rgba(168, 116, 63, .35); }
  .sl-pad button svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
  .sl-pad .up { grid-column: 2; grid-row: 1; }
  .sl-pad .left { grid-column: 1; grid-row: 2; }
  .sl-pad .down { grid-column: 2; grid-row: 2; }
  .sl-pad .right { grid-column: 3; grid-row: 2; }
  .sl-hint { font-size: 13px; color: var(--muted); text-align: center; }
  `;
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
  const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };

  App.register({
    id: 'slang', name: 'Slang', cat: 'Arcade',
    desc: 'Eet, groei en raak jezelf niet. Steeds sneller.',
    tags: 'snake worm',
    daily: true,
    score: { unit: 'points', better: 'max' },
    icon: '<path d="M4 17.5h8.5a3 3 0 0 0 0-6h-3a3 3 0 0 1 0-6H17"/><circle cx="19.5" cy="5.5" r="1.4"/><circle cx="4" cy="17.5" r=".6"/>',
    bestLabel: (s) => { const v = s.get('best:score', null); return v ? v + ' punten' : null; },
    help: `<p>Stuur de slang naar het eten. Elke hap levert een punt op en maakt de slang langer en sneller.</p>
      <ul><li>Swipe over het veld, of gebruik de pijltjes of WASD.</li><li>Met <b>Muren</b> ben je af als je de rand raakt; bij <b>Doorlopend</b> kom je aan de andere kant weer tevoorschijn.</li><li>Spatie of P pauzeert.</li></ul>`,
    css,
    mount(root, ctx) {
      const { h } = ctx;
      const N = 17, C = 20, W = N * C;
      const walls = ctx.option('walls', 1) === 1;
      const seg = ctx.optionSeg('walls', [[1, 'Muren'], [0, 'Doorlopend']], 1);
      const best = ctx.best('score') || 0;
      const bar = ctx.bar([{ key: 's', label: 'Score', value: 0, hl: true }, { key: 'l', label: 'Lengte', value: 3 }, { key: 'b', label: 'Record', value: best || '–' }]);
      root.append(bar, h('div', { class: 'g-row' }, seg));
      const { wrap, cv, g } = ctx.canvas(W, W);
      wrap.classList.add('sl-wrap');
      if (!walls) wrap.classList.add('sl-open');

      let pal = null, palTheme = null;
      const colors = () => {
        const t = document.documentElement.dataset.theme;
        if (t !== palTheme) {
          palTheme = t;
          pal = { ink: ctx.css('--ill-ink'), red: ctx.css('--p-red'), green: ctx.css('--p-green'), yellow: ctx.css('--p-yellow'), orange: ctx.css('--p-orange'), teal: ctx.css('--p-teal'), wood: ctx.css('--p-wood-d'), paper: ctx.css('--p-paper') };
        }
        return pal;
      };

      // toestand
      let snake = [{ x: 6, y: 8 }, { x: 5, y: 8 }, { x: 4, y: 8 }];
      let prev = snake.map((p) => ({ ...p }));
      let dir = 'right', queue = [], food = null, score = 0, acc = 0, state = 'ready', deadT = 0, eatT = 0, t = 0;
      const interval = () => Math.max(0.065, 0.15 - score * 0.0035);

      function placeFood() {
        const free = [];
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!snake.some((p) => p.x === x && p.y === y)) free.push({ x, y });
        food = free.length ? ctx.pick(free) : null;
      }
      placeFood();

      // overlay
      const ov = h('div', { class: 'overlay' });
      const showOverlay = (title, text) => { ov.replaceChildren(h('div', null, h('h3', null, title), h('p', null, text))); if (!ov.parentNode) wrap.appendChild(ov); };
      const hideOverlay = () => ov.remove();
      const touch = matchMedia('(pointer: coarse)').matches;
      showOverlay('Tik om te starten', touch ? 'Swipe om te sturen' : 'Pijltjes of WASD om te sturen');
      ctx.on(ov, 'pointerup', (e) => { e.stopPropagation(); go(); });

      function go() {
        if (state === 'ready' || state === 'paused') { state = 'play'; hideOverlay(); ctx.sfx.tap(); }
      }
      function pause() {
        if (state !== 'play') return;
        state = 'paused';
        showOverlay('Pauze', 'Tik om verder te gaan');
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

      // invoer: toetsen
      ctx.keys((e) => {
        if (e.key === ' ' || e.key === 'p' || e.key === 'P') { e.preventDefault(); if (state === 'play') pause(); else go(); return; }
        const d = KEYS[e.key];
        if (d) { e.preventDefault(); turn(d); }
      });
      // invoer: swipe (direct tijdens het slepen, niet pas bij loslaten)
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

      // d-pad op touch
      if (touch) {
        const arrow = { up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', left: 'M15 6l-6 6 6 6', right: 'M9 6l6 6-6 6' };
        const pad = h('div', { class: 'sl-pad' }, Object.keys(arrow).map((d) => {
          const b = h('button', { class: d, 'aria-label': { up: 'Omhoog', down: 'Omlaag', left: 'Links', right: 'Rechts' }[d], html: `<svg viewBox="0 0 24 24"><path d="${arrow[d]}"/></svg>` });
          ctx.on(b, 'pointerdown', (e) => { e.preventDefault(); turn(d); });
          return b;
        }));
        root.appendChild(pad);
      } else {
        root.appendChild(h('div', { class: 'sl-hint' }, 'Pijltjes of WASD · spatie pauzeert'));
      }

      function step() {
        if (queue.length) dir = queue.shift();
        const [dx, dy] = DIRS[dir];
        let nx = snake[0].x + dx, ny = snake[0].y + dy;
        if (!walls) { nx = (nx + N) % N; ny = (ny + N) % N; }
        const eats = food && nx === food.x && ny === food.y;
        const body = eats ? snake : snake.slice(0, -1);
        if (nx < 0 || ny < 0 || nx >= N || ny >= N || body.some((p) => p.x === nx && p.y === ny)) return die();
        prev = snake.map((p) => ({ ...p }));
        snake.unshift({ x: nx, y: ny });
        if (eats) {
          prev.push({ ...prev[prev.length - 1] });
          score++; eatT = 1;
          ctx.tone(520 + Math.min(score, 30) * 18, 0.07, 'sine', 0.05);
          ctx.vibrate(6);
          bar.set('s', score); bar.set('l', snake.length);
          placeFood();
          if (!food) return die(true);
        } else snake.pop();
      }

      function die(full) {
        state = 'dead'; deadT = 0;
        prev = snake.map((p) => ({ ...p }));
        if (!full) { ctx.sfx.bad(); ctx.vibrate([20, 40, 20]); }
        ctx.timeout(() => {
          ctx.setBest('score', score, 'max');
          ctx.finish({
            win: score > 0, score,
            title: full ? 'Het veld is vol!' : score > best && best ? 'Nieuw record' : 'Botsing',
            text: score ? 'Je slang werd ' + snake.length + ' lang.' : 'Probeer het eten te pakken.',
            stats: [['Score', score], ['Lengte', snake.length]],
          });
        }, 900);
      }

      ctx.loop((dt) => {
        t += dt;
        if (state === 'play') {
          acc += dt;
          const iv = interval();
          while (acc >= iv && state === 'play') { acc -= iv; step(); }
        }
        if (state === 'dead') deadT += dt;
        eatT = Math.max(0, eatT - dt * 4);
        draw();
      });

      // gras-veld: twee groentinten, met wat sprietjes (vast patroon)
      const tufts = Array.from({ length: 46 }, (_, i) => ({ x: ((i * 97) % N) * C + 4 + ((i * 37) % 12), y: ((i * 53) % N) * C + 6 + ((i * 29) % 10) }));
      function drawField() {
        g.fillStyle = '#7DBB5C'; g.fillRect(0, 0, W, W);
        g.fillStyle = '#6EAD4F';
        for (let y = 0; y < N; y++) for (let x = (y % 2); x < N; x += 2) g.fillRect(x * C, y * C, C, C);
        g.strokeStyle = '#5C9A40'; g.lineWidth = 1.3; g.lineCap = 'round';
        for (const tf of tufts) { g.beginPath(); g.moveTo(tf.x, tf.y + 4); g.lineTo(tf.x - 1.5, tf.y); g.moveTo(tf.x + 2, tf.y + 4); g.lineTo(tf.x + 3, tf.y - 0.5); g.stroke(); }
      }
      function drawApple(cx, cy, r) {
        g.fillStyle = 'rgba(35, 31, 42, .22)'; g.beginPath(); g.ellipse(cx + 1, cy + r + 1.5, r * 0.9, 2.4, 0, 0, Math.PI * 2); g.fill();
        g.lineWidth = 1.6; g.strokeStyle = P_.ink;
        // steeltje en blad
        g.beginPath(); g.moveTo(cx, cy - r + 2); g.quadraticCurveTo(cx + 0.5, cy - r - 3, cx + 2.5, cy - r - 4.5); g.stroke();
        g.fillStyle = P_.green; g.beginPath(); g.ellipse(cx + 5, cy - r - 2, 4.2, 2.2, -0.5, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = P_.red; g.beginPath();
        g.moveTo(cx, cy - r + 2.5);
        g.bezierCurveTo(cx + r * 1.25, cy - r * 1.25, cx + r * 1.35, cy + r * 0.9, cx, cy + r);
        g.bezierCurveTo(cx - r * 1.35, cy + r * 0.9, cx - r * 1.25, cy - r * 1.25, cx, cy - r + 2.5);
        g.fill(); g.stroke();
        g.fillStyle = 'rgba(255, 255, 255, .75)'; g.beginPath(); g.ellipse(cx - r * 0.42, cy - r * 0.25, 1.7, 2.8, 0.4, 0, Math.PI * 2); g.fill();
      }
      let P_ = null;
      function draw() {
        const P = (P_ = colors());
        const f = state === 'play' ? Math.min(1, acc / interval()) : state === 'dead' ? 1 : 0;
        drawField();

        // eten
        if (food) drawApple(food.x * C + C / 2, food.y * C + C / 2 + 1, C * 0.42 + Math.sin(t * 5) * 0.6);

        // posities (geïnterpoleerd)
        const pts = snake.map((p, i) => {
          const q = prev[i] || p;
          if (Math.abs(p.x - q.x) > 1 || Math.abs(p.y - q.y) > 1) return { x: p.x * C + C / 2, y: p.y * C + C / 2, jump: true };
          return { x: (q.x + (p.x - q.x) * f) * C + C / 2, y: (q.y + (p.y - q.y) * f) * C + C / 2 };
        });
        const dead = state === 'dead' && Math.floor(deadT * 8) % 2 === 0;
        const body = dead ? P.red : P.yellow, stripe = dead ? '#9E2C26' : P.orange;
        g.lineCap = 'round'; g.lineJoin = 'round';
        // lijf: één brede lijn, onderbroken bij doorlopen langs de rand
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
        // harde schaduw
        g.save(); g.translate(0, 2.5); path(); g.strokeStyle = 'rgba(35, 31, 42, .25)'; g.lineWidth = bw + 3.2; g.stroke(); g.restore();
        path(); g.strokeStyle = P.ink; g.lineWidth = bw + 3.2; g.stroke();
        path(); g.strokeStyle = body; g.lineWidth = bw; g.stroke();
        // dwarsstrepen
        g.setLineDash([3.5, 8]); g.lineDashOffset = 0; g.lineCap = 'butt';
        path(); g.strokeStyle = stripe; g.lineWidth = bw; g.stroke();
        g.setLineDash([]); g.lineCap = 'round';
        // glans
        g.save(); g.translate(-1.5, -2); path(); g.strokeStyle = 'rgba(255, 255, 255, .35)'; g.lineWidth = 2.2; g.stroke(); g.restore();

        // kop met oogjes en tong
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
