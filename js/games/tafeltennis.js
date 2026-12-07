(function () {
  const css = `
  .tt-wrap { max-width: 720px; border: 2px solid var(--ill-ink); border-radius: 10px; background: #2B5F9E; box-shadow: 0 5px 0 var(--tt-sh); --tt-sh: var(--ill-shadow); }
  [data-theme="dark"] .tt-wrap { --tt-sh: rgba(0, 0, 0, .6); }
  .tt-wrap .overlay { background: rgba(20, 24, 40, .3); backdrop-filter: none; }
  .tt-wrap .overlay > div { background: var(--p-paper); color: var(--ill-ink); border: 2px solid var(--ill-ink); border-radius: 14px; padding: 14px 22px; box-shadow: 0 4px 0 rgba(0, 0, 0, .4); animation: pop .3s; }
  .tt-wrap .overlay p { color: #5b5560; }
  .tt-hint { font-size: 13px; color: var(--muted); text-align: center; }
  .tt-names { display: flex; justify-content: space-between; width: 100%; max-width: 720px; font-size: 14px; font-weight: 600; }
  .tt-names span { display: inline-flex; align-items: center; gap: 6px; }
  .tt-names i { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
  `;
  const W = 600, H = 360, PW = 9, PH = 66, R = 6.5, GOAL = 7, MARGIN = 20;
  const AI = { easy: { speed: 210, err: 46, react: 0.5 }, normal: { speed: 320, err: 24, react: 0.75 }, hard: { speed: 470, err: 8, react: 1 } };

  App.register({
    id: 'tafeltennis', name: 'Tafeltennis', cat: 'Arcade',
    desc: 'Snel heen en weer. Tegen de computer of samen op één scherm.',
    tags: 'pong tennis',
    score: { unit: 'points', better: 'max' },
    duel: false,
    players: { min: 2, max: 2 },
    icon: '<path d="M4 6v5M20 13v5"/><circle cx="12" cy="11" r="1.6"/><path d="M12 3v2M12 7.5v2M12 14v2M12 19v2"/>',
    bestLabel: (s) => { const v = s.get('stat:wins', 0); return v ? v + '× gewonnen' : null; },
    help: `<p>Sla de bal langs je tegenstander. Wie het eerst ${GOAL} punten heeft, wint.</p>
      <ul><li>Waar de bal je batje raakt, bepaalt de hoek. De bal gaat steeds iets sneller.</li><li>Alleen: sleep over het veld, of gebruik W/S of de pijltjes.</li><li>Samen: de linkerspeler gebruikt de linkerhelft van het scherm of W/S, de rechterspeler de rechterhelft of de pijltjes.</li></ul>`,
    css,
    mount(root, ctx) {
      const { h } = ctx;
      const local = ctx.mode === 'local' && ctx.players && ctx.players.length >= 2;
      const lvl = local ? null : ctx.option('ai', 'normal');
      const ai = lvl ? AI[lvl] || AI.normal : null;
      const names = local ? [ctx.players[0], ctx.players[1]] : [{ name: 'Jij' }, { name: 'Computer' }];

      const bar = ctx.bar([{ key: 'a', label: names[0].name, value: 0, hl: true }, { key: 'b', label: names[1].name, value: 0 }, { key: 'g', label: 'Doel', value: GOAL }]);
      root.appendChild(bar);
      if (!local) root.appendChild(h('div', { class: 'g-row' }, ctx.optionSeg('ai', [['easy', 'Makkelijk'], ['normal', 'Normaal'], ['hard', 'Moeilijk']], 'normal')));
      const { wrap, cv, g, pt } = ctx.canvas(W, H);
      wrap.classList.add('tt-wrap');
      const touch = matchMedia('(pointer: coarse)').matches;
      root.appendChild(h('div', { class: 'tt-hint' }, local ? (touch ? 'Ieder sleept op de eigen helft' : 'Links W/S · rechts pijltjes') : touch ? 'Sleep om je batje te bewegen' : 'W/S, pijltjes of muis'));

      let pal = null, palTheme = null;
      const colors = () => {
        const t = document.documentElement.dataset.theme;
        if (t !== palTheme) {
          palTheme = t;
          pal = { ink: ctx.css('--ill-ink'), red: ctx.css('--p-red'), blue: ctx.css('--p-blue'), navy: ctx.css('--p-navy'), wood: ctx.css('--p-wood'), woodD: ctx.css('--p-wood-d'), orange: ctx.css('--p-orange'), yellow: ctx.css('--p-yellow'), paper: ctx.css('--p-paper'), font: ctx.css('--font') };
        }
        return pal;
      };
      const pcol = (i, P) => (local && names[i].color) || (i === 0 ? P.red : P.yellow);

      const pads = [{ y: H / 2, target: null, up: false, down: false }, { y: H / 2, target: null, up: false, down: false }];
      const score = [0, 0];
      let ball = { x: W / 2, y: H / 2, vx: 0, vy: 0 }, serveT = 0.9, serveTo = ctx.rand(2), state = 'ready', hits = 0, longest = 0, aiOff = 0, flash = [0, 0];

      function serve() {
        ball = { x: W / 2, y: H / 2, vx: 0, vy: 0 };
        serveT = 0.9; hits = 0;
      }
      function launch() {
        const a = (ctx.rng.next() - 0.5) * 0.8, s = 290;
        ball.vx = Math.cos(a) * s * (serveTo === 0 ? -1 : 1);
        ball.vy = Math.sin(a) * s;
      }

      /* ---------- overlay ---------- */
      const ov = h('div', { class: 'overlay' });
      const showOverlay = (title, text) => { ov.replaceChildren(h('div', null, h('h3', null, title), h('p', null, text))); if (!ov.parentNode) wrap.appendChild(ov); };
      showOverlay('Tik om te starten', local ? names[0].name + ' links, ' + names[1].name + ' rechts' : 'Eerst tot ' + GOAL + ' punten');
      ctx.on(ov, 'pointerup', (e) => { e.stopPropagation(); start(); });
      function start() { if (state === 'ready' || state === 'paused') { state = 'play'; ov.remove(); ctx.sfx.tap(); } }
      function pause() { if (state === 'play') { state = 'paused'; showOverlay('Pauze', 'Tik om verder te gaan'); } }
      ctx.on(document, 'visibilitychange', () => { if (document.hidden) pause(); });
      ctx.on(window, 'blur', pause);

      /* ---------- invoer ---------- */
      const owner = new Map();
      const sideOf = (e) => (local ? (pt(e).x < W / 2 ? 0 : 1) : 0);
      ctx.on(cv, 'pointerdown', (e) => { const s = sideOf(e); owner.set(e.pointerId, s); pads[s].target = pt(e).y; try { cv.setPointerCapture(e.pointerId); } catch (_) {} });
      ctx.on(cv, 'pointermove', (e) => {
        if (owner.has(e.pointerId)) pads[owner.get(e.pointerId)].target = pt(e).y;
        else if (!local && e.pointerType === 'mouse') pads[0].target = pt(e).y;
      });
      const release = (e) => owner.delete(e.pointerId);
      ctx.on(cv, 'pointerup', release);
      ctx.on(cv, 'pointercancel', release);
      const keymap = (k) => {
        if (k === 'w' || k === 'W') return [0, 'up'];
        if (k === 's' || k === 'S') return [0, 'down'];
        if (k === 'ArrowUp') return [local ? 1 : 0, 'up'];
        if (k === 'ArrowDown') return [local ? 1 : 0, 'down'];
        return null;
      };
      ctx.keys((e) => {
        if (e.key === ' ') { e.preventDefault(); if (state === 'play') pause(); else start(); return; }
        const m = keymap(e.key);
        if (m) { e.preventDefault(); pads[m[0]][m[1]] = true; pads[m[0]].target = null; if (state === 'ready') start(); }
      });
      ctx.on(window, 'keyup', (e) => { const m = keymap(e.key); if (m) pads[m[0]][m[1]] = false; });

      /* ---------- spel ---------- */
      const clampPad = (y) => Math.max(PH / 2 + 4, Math.min(H - PH / 2 - 4, y));
      function movePad(p, dt) {
        if (p.target != null) p.y += (p.target - p.y) * Math.min(1, dt * 22);
        if (p.up) p.y -= 430 * dt;
        if (p.down) p.y += 430 * dt;
        p.y = clampPad(p.y);
      }
      function predictY() {
        // waar komt de bal aan bij de rechterkant (met stuiters)
        if (ball.vx <= 0) return H / 2;
        const t = (W - MARGIN - PW - ball.x) / ball.vx;
        let y = ball.y + ball.vy * t;
        const span = H - 2 * R;
        y = ((y - R) % (2 * span) + 2 * span) % (2 * span);
        return (y > span ? 2 * span - y : y) + R;
      }
      function aiMove(dt) {
        const p = pads[1];
        let goal = H / 2;
        if (ball.vx > 0) goal = ball.y + (predictY() - ball.y) * ai.react + aiOff;
        const d = goal - p.y, m = ai.speed * dt;
        p.y = clampPad(p.y + Math.max(-m, Math.min(m, d)));
      }
      function paddleHit(i) {
        const p = pads[i], dir = i === 0 ? 1 : -1;
        const off = Math.max(-1, Math.min(1, (ball.y - p.y) / (PH / 2 + R)));
        const s = Math.min(Math.hypot(ball.vx, ball.vy) * 1.05 + 6, 760), a = off * 0.95;
        ball.vx = Math.cos(a) * s * dir; ball.vy = Math.sin(a) * s;
        hits++; longest = Math.max(longest, hits); flash[i] = 1;
        aiOff = ai ? (ctx.rng.next() - 0.5) * 2 * ai.err : 0;
        ctx.tone(i === 0 ? 520 : 440, 0.05, 'sine', 0.05);
      }
      function point(winner) {
        score[winner]++;
        bar.set(winner === 0 ? 'a' : 'b', score[winner]);
        serveTo = winner === 0 ? 1 : 0;
        if (!local) (winner === 0 ? ctx.sfx.good : ctx.sfx.bad)(); else ctx.sfx.good();
        ctx.vibrate(12);
        if (score[winner] >= GOAL) return end(winner);
        serve();
      }
      function end(winner) {
        state = 'over';
        ball.vx = ball.vy = 0;
        const stats = [[names[0].name, score[0]], [names[1].name, score[1]], ['Langste rally', longest]];
        ctx.timeout(() => {
          if (local) return ctx.finish({ win: true, winner, ranking: [winner, 1 - winner], points: score.slice(), title: names[winner].name + ' wint', text: score[0] + ' tegen ' + score[1] + '.', stats });
          const win = winner === 0;
          if (win) ctx.setStat('wins', ctx.stat('wins', 0) + 1);
          ctx.finish({ win, score: score[0] - score[1], title: win ? 'Gewonnen' : 'Verloren', text: score[0] + ' tegen ' + score[1] + (win ? '. Mooi gespeeld.' : '. Probeer het nog eens.'), stats });
        }, 600);
      }
      function update(dt) {
        movePad(pads[0], dt);
        if (local) movePad(pads[1], dt); else aiMove(dt);
        if (serveT > 0) { serveT -= dt; if (serveT <= 0) launch(); return; }
        const n = Math.max(1, Math.ceil((Math.hypot(ball.vx, ball.vy) * dt) / 3)), sdt = dt / n;
        for (let k = 0; k < n; k++) {
          ball.x += ball.vx * sdt; ball.y += ball.vy * sdt;
          if (ball.y < R) { ball.y = R; ball.vy = Math.abs(ball.vy); }
          if (ball.y > H - R) { ball.y = H - R; ball.vy = -Math.abs(ball.vy); }
          const lx = MARGIN + PW, rx = W - MARGIN - PW;
          if (ball.vx < 0 && ball.x - R <= lx && ball.x - R >= MARGIN - 4 && Math.abs(ball.y - pads[0].y) <= PH / 2 + R) { ball.x = lx + R; paddleHit(0); }
          if (ball.vx > 0 && ball.x + R >= rx && ball.x + R <= W - MARGIN + 4 && Math.abs(ball.y - pads[1].y) <= PH / 2 + R) { ball.x = rx - R; paddleHit(1); }
          if (ball.x < -R * 2) return point(1);
          if (ball.x > W + R * 2) return point(0);
        }
      }
      serve();

      ctx.loop((dt) => {
        if (state === 'play') update(dt);
        flash[0] = Math.max(0, flash[0] - dt * 5); flash[1] = Math.max(0, flash[1] - dt * 5);
        draw();
      });

      const rr = (x, y, w, hh, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, hh, r) : g.rect(x, y, w, hh); };
      const TABLE = '#2F6CB0', TABLE_D = '#2C66A6';
      function drawBat(i, P) {
        const p = pads[i], left = i === 0, x = left ? MARGIN : W - MARGIN - PW, fl = flash[i];
        const top = p.y - PH / 2, bw = PW + 5 + fl * 2, bx = left ? x - 2 - fl : x - 3 - fl;
        // handvat steekt naar buiten
        const hx = left ? bx - 15 : bx + bw - 1, hy = p.y - 6;
        g.fillStyle = 'rgba(0, 0, 0, .28)'; rr(bx + 2, top + 4, bw, PH, bw / 2); g.fill(); rr(hx + 2, hy + 3, 16, 12, 4); g.fill();
        g.fillStyle = P.wood; rr(hx, hy, 16, 12, 4); g.fill();
        g.fillStyle = P.woodD; g.fillRect(hx + (left ? 2 : 6), hy + 3, 8, 1.5); g.fillRect(hx + (left ? 2 : 6), hy + 7.5, 8, 1.5);
        g.strokeStyle = P.ink; g.lineWidth = 1.8; rr(hx, hy, 16, 12, 4); g.stroke();
        // blad met rubber in spelerkleur
        g.fillStyle = pcol(i, P); rr(bx, top, bw, PH, bw / 2); g.fill();
        g.fillStyle = 'rgba(255, 255, 255, .4)'; rr(bx + 3, top + 6, 3, PH * 0.38, 1.5); g.fill();
        g.strokeStyle = P.ink; g.lineWidth = 2; rr(bx, top, bw, PH, bw / 2); g.stroke();
      }
      function draw() {
        const P = colors();
        g.fillStyle = TABLE; g.fillRect(0, 0, W, H);
        // subtiele plankstroken
        g.fillStyle = TABLE_D;
        for (let y = 0; y < H; y += 60) g.fillRect(0, y, W, 30);
        // witte lijnen
        g.strokeStyle = 'rgba(255, 255, 255, .92)'; g.lineWidth = 4; g.strokeRect(6, 6, W - 12, H - 12);
        g.lineWidth = 2; g.beginPath(); g.moveTo(6, H / 2); g.lineTo(W - 6, H / 2); g.stroke();
        // score op het blad
        g.fillStyle = 'rgba(255, 255, 255, .16)'; g.font = '800 104px ' + P.font; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(score[0], W / 4, H / 2 + 6); g.fillText(score[1], (W * 3) / 4, H / 2 + 6);
        // net met paaltjes
        const nx = W / 2;
        g.fillStyle = 'rgba(0, 0, 0, .25)'; g.fillRect(nx - 1, 0, 8, H);
        g.fillStyle = 'rgba(255, 255, 255, .85)'; g.fillRect(nx - 4, 0, 8, H);
        g.strokeStyle = 'rgba(35, 31, 42, .45)'; g.lineWidth = 1;
        g.beginPath(); for (let y = 0; y < H; y += 5) { g.moveTo(nx - 4, y); g.lineTo(nx + 4, y + 4); } g.stroke();
        g.strokeStyle = P.ink; g.lineWidth = 1.6; g.strokeRect(nx - 4, -2, 8, H + 4);
        for (const py of [0, H]) { g.fillStyle = P.navy; rr(nx - 7, py - 7, 14, 14, 3); g.fill(); g.strokeStyle = P.ink; g.lineWidth = 1.8; g.stroke(); }
        // batjes
        drawBat(0, P); drawBat(1, P);
        // bal met schaduw
        {
          const blink = serveT > 0 && Math.floor(serveT * 6) % 2 === 0 && state === 'play';
          g.globalAlpha = blink ? 0.35 : 1;
          g.fillStyle = 'rgba(0, 0, 0, .3)'; g.beginPath(); g.ellipse(ball.x + 3, ball.y + 5, R, R * 0.8, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = P.orange; g.beginPath(); g.arc(ball.x, ball.y, R, 0, Math.PI * 2); g.fill();
          g.strokeStyle = P.ink; g.lineWidth = 1.6; g.stroke();
          g.fillStyle = 'rgba(255, 255, 255, .75)'; g.beginPath(); g.arc(ball.x - 2, ball.y - 2, 1.8, 0, Math.PI * 2); g.fill();
          g.globalAlpha = 1;
        }
      }
    },
  });
})();
