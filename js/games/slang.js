(function () {
  const css = `
  .sl-wrap { max-width: 460px; }
  .sl-pad { display: grid; grid-template-columns: repeat(3, 54px); grid-template-rows: repeat(2, 46px); gap: 6px; justify-content: center; }
  .sl-pad button { border: 1px solid var(--line); background: var(--surface); border-radius: 12px; color: var(--ink-2); display: grid; place-items: center; cursor: pointer; touch-action: none; transition: transform .08s, background .12s; }
  .sl-pad button:active { transform: scale(.94); background: var(--surface-2); }
  .sl-pad button svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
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

      let pal = null, palTheme = null;
      const colors = () => {
        const t = document.documentElement.dataset.theme;
        if (t !== palTheme) {
          palTheme = t;
          pal = { ink: ctx.css('--ink'), muted: ctx.css('--muted'), surface: ctx.css('--surface'), s2: ctx.css('--surface-2'), line: ctx.css('--line'), accent: ctx.css('--accent'), bad: ctx.css('--bad'), ok: ctx.css('--ok') };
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

      function draw() {
        const P = colors();
        const f = state === 'play' ? Math.min(1, acc / interval()) : state === 'dead' ? 1 : 0;
        g.fillStyle = P.surface; g.fillRect(0, 0, W, W);
        g.fillStyle = P.s2; g.globalAlpha = 0.6;
        for (let y = 0; y < N; y++) for (let x = (y % 2); x < N; x += 2) g.fillRect(x * C, y * C, C, C);
        g.globalAlpha = 1;
        if (walls) { g.strokeStyle = P.line; g.lineWidth = 2; g.strokeRect(1, 1, W - 2, W - 2); }

        // eten
        if (food) {
          const cx = food.x * C + C / 2, cy = food.y * C + C / 2, r = C * 0.32 + Math.sin(t * 5) * 0.8;
          g.fillStyle = P.bad; g.beginPath(); g.arc(cx, cy + 1, r, 0, Math.PI * 2); g.fill();
          g.fillStyle = P.ok; g.beginPath(); g.ellipse(cx + 2.5, cy - r + 0.5, 3.4, 1.8, -0.6, 0, Math.PI * 2); g.fill();
        }

        // posities (geïnterpoleerd)
        const pts = snake.map((p, i) => {
          const q = prev[i] || p;
          if (Math.abs(p.x - q.x) > 1 || Math.abs(p.y - q.y) > 1) return { x: p.x * C + C / 2, y: p.y * C + C / 2, jump: true };
          return { x: (q.x + (p.x - q.x) * f) * C + C / 2, y: (q.y + (p.y - q.y) * f) * C + C / 2 };
        });
        const dead = state === 'dead' && Math.floor(deadT * 8) % 2 === 0;
        const body = dead ? P.bad : P.accent;
        g.lineCap = 'round'; g.lineJoin = 'round';
        // lijf: één brede lijn, onderbroken bij doorlopen langs de rand
        const drawBody = (width, color, alpha) => {
          g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = width;
          g.beginPath();
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i], q = pts[i - 1];
            const brk = i === 0 || p.jump || (q && (Math.abs(p.x - q.x) > C * 1.5 || Math.abs(p.y - q.y) > C * 1.5));
            if (brk) g.moveTo(p.x, p.y); else g.lineTo(p.x, p.y);
            if (brk && i === pts.length - 1) g.lineTo(p.x + 0.01, p.y);
          }
          g.stroke(); g.globalAlpha = 1;
        };
        drawBody(C * 0.74 + eatT * 3, body, 1);
        drawBody(C * 0.22, P.surface, 0.18);

        // kop met oogjes
        const hd = pts[0], [dx, dy] = DIRS[dir];
        g.fillStyle = body; g.beginPath(); g.arc(hd.x, hd.y, C * 0.43, 0, Math.PI * 2); g.fill();
        const px = -dy, py = dx;
        for (const s of [-1, 1]) {
          const ex = hd.x + dx * 3 + px * s * 4.2, ey = hd.y + dy * 3 + py * s * 4.2;
          g.fillStyle = '#fff'; g.beginPath(); g.arc(ex, ey, 3, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#141414'; g.beginPath(); g.arc(ex + dx * 1.1, ey + dy * 1.1, 1.5, 0, Math.PI * 2); g.fill();
        }
      }
    },
  });
})();
