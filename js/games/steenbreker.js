(function () {
  const css = `
  .sb-wrap { max-width: 440px; cursor: none; }
  .sb-wrap .overlay { cursor: pointer; }
  .sb-hint { font-size: 13px; color: var(--muted); text-align: center; }
  `;
  const W = 400, H = 500, COLS = 10, GAP = 4, SIDE = 14, TOP = 58, BH = 15;
  const BW = (W - SIDE * 2 - GAP * (COLS - 1)) / COLS;
  const PY = 462, PH = 10, R = 6;

  App.register({
    id: 'steenbreker', name: 'Steenbreker', cat: 'Arcade',
    desc: 'Kaats de bal tegen de stenen en ruim elk level op.',
    tags: 'breakout arkanoid bricks',
    daily: true,
    score: { unit: 'points', better: 'max' },
    icon: '<rect x="3" y="4" width="5" height="3" rx="1"/><rect x="9.5" y="4" width="5" height="3" rx="1"/><rect x="16" y="4" width="5" height="3" rx="1"/><rect x="6" y="9" width="5" height="3" rx="1"/><rect x="13" y="9" width="5" height="3" rx="1"/><circle cx="12" cy="15.5" r="1.5"/><path d="M8 20h8"/>',
    bestLabel: (s) => { const v = s.get('best:score', null); return v ? v + ' punten' : null; },
    help: `<p>Beweeg de peddel en houd de bal in het spel. Elke steen die breekt levert punten op; donkere stenen moet je twee keer raken.</p>
      <ul><li>Sleep over het veld of gebruik de pijltjes. Tik of spatie lanceert de bal.</li><li>Vang vallende capsules: <b>B</b> maakt de peddel breder, <b>3</b> geeft drie ballen.</li><li>Je hebt drie levens. Hoe verder het level, hoe meer punten per steen.</li></ul>`,
    css,
    mount(root, ctx) {
      const { h } = ctx;
      const best = ctx.best('score') || 0;
      const bar = ctx.bar([{ key: 's', label: 'Score', value: 0, hl: true }, { key: 'lv', label: 'Level', value: 1 }, { key: 'l', label: 'Levens', value: '●●●' }, { key: 'b', label: 'Record', value: best || '–' }]);
      root.appendChild(bar);
      const { wrap, cv, g, pt } = ctx.canvas(W, H);
      wrap.classList.add('sb-wrap');
      const touch = matchMedia('(pointer: coarse)').matches;
      root.appendChild(h('div', { class: 'sb-hint' }, touch ? 'Sleep om te bewegen · tik om te lanceren' : 'Muis of pijltjes · spatie lanceert · P pauzeert'));

      let pal = null, palTheme = null;
      const colors = () => {
        const t = document.documentElement.dataset.theme;
        if (t !== palTheme) {
          palTheme = t;
          pal = { ink: ctx.css('--ink'), muted: ctx.css('--muted'), surface: ctx.css('--surface'), s2: ctx.css('--surface-2'), s3: ctx.css('--surface-3'), line: ctx.css('--line'), accent: ctx.css('--accent'), bad: ctx.css('--bad'), ok: ctx.css('--ok'), warn: ctx.css('--warn'),
            rows: ['--c-logica', '--c-puzzel', '--c-kaart', '--c-woord', '--c-bord', '--c-arcade'].map((v) => ctx.css(v)) };
        }
        return pal;
      };

      let level = 1, lives = 3, score = 0, state = 'ready', bricks = [], balls = [], caps = [], parts = [];
      let px = W / 2, pw = 76, wideT = 0, target = null, keyL = false, keyR = false, flash = 0;

      const baseSpeed = () => Math.min(300 + (level - 1) * 22, 420);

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
      function buildLevel() {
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
        caps = []; wideT = 0; pw = 76;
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
      showOverlay('Tik om te starten', touch ? 'Sleep de peddel, tik om te lanceren' : 'Muis of pijltjes, spatie lanceert');
      ctx.on(ov, 'pointerup', (e) => { e.stopPropagation(); start(); });
      function start() {
        if (state === 'ready' || state === 'paused') { ov.remove(); const was = state; state = 'play'; if (was === 'ready') ctx.timeout(launch, 250); }
      }
      function pause() { if (state === 'play') { state = 'paused'; showOverlay('Pauze', 'Tik om verder te gaan'); } }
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
      function hitBrick(br) {
        br.hp--; br.hit = 1;
        if (br.hp <= 0) {
          bricks.splice(bricks.indexOf(br), 1);
          score += 10 * level * br.max;
          ctx.tone(440 + (8 - br.r) * 40, 0.05, 'triangle', 0.05);
          for (let i = 0; i < 6; i++) parts.push({ x: br.x + BW / 2, y: br.y + BH / 2, vx: (ctx.rng.next() - 0.5) * 160, vy: (ctx.rng.next() - 0.7) * 160, t: 0.5, c: br.r });
          if (ctx.rng.next() < 0.12) caps.push({ x: br.x + BW / 2, y: br.y + BH / 2, kind: ctx.rng.next() < 0.5 ? 'wide' : 'multi' });
        } else { score += 5 * level; ctx.tone(300, 0.05, 'triangle', 0.04); }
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
          for (const br of bricks) if (overlaps(b, br.x, br.y, BW, BH)) { b.x -= b.vx * sdt; b.vx = -b.vx; hitBrick(br); break; }
          // y-as
          b.y += b.vy * sdt;
          if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy); }
          for (const br of bricks) if (overlaps(b, br.x, br.y, BW, BH)) { b.y -= b.vy * sdt; b.vy = -b.vy; hitBrick(br); break; }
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
        for (const b of balls) { if (b.stuck) { b.x = px; b.y = PY - R - 1; } else moveBall(b, dt); }
        balls = balls.filter((b) => !b.dead);
        for (const c of caps) {
          c.y += 130 * dt;
          if (c.y > PY - 6 && c.y < PY + PH + 6 && Math.abs(c.x - px) < pw / 2 + 12) {
            c.dead = true; ctx.sfx.good();
            if (c.kind === 'wide') wideT = 12;
            else {
              const src = balls.find((b) => !b.stuck) || balls[0];
              if (src) for (const a of [-0.5, 0.5]) { const s = Math.hypot(src.vx, src.vy) || baseSpeed(); balls.push({ x: src.x, y: src.y, vx: Math.sin(a) * s, vy: -Math.cos(a) * s }); }
            }
          }
          if (c.y > H + 10) c.dead = true;
        }
        caps = caps.filter((c) => !c.dead);
        if (!balls.length) {
          lives--; flash = 1; ctx.sfx.bad(); ctx.vibrate([20, 40, 20]);
          bar.set('l', '●'.repeat(Math.max(0, lives)) || '–');
          if (lives <= 0) return gameOver();
          resetBall();
        }
        if (!bricks.length) {
          level++; ctx.sfx.win(); bar.set('lv', level);
          buildLevel(); resetBall();
          state = 'ready';
          showOverlay('Level ' + level, 'Tik om verder te gaan');
        }
      }
      function gameOver() {
        state = 'over';
        ctx.setBest('score', score, 'max');
        ctx.timeout(() => ctx.finish({
          win: score > 0, score,
          title: score > best && best ? 'Nieuw record' : 'Geen ballen meer',
          text: 'Je haalde level ' + level + '.',
          stats: [['Score', score], ['Level', level]],
        }), 700);
      }

      ctx.loop((dt) => {
        if (state === 'play') update(dt);
        for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 400 * dt; p.t -= dt; }
        parts = parts.filter((p) => p.t > 0);
        for (const br of bricks) br.hit = Math.max(0, br.hit - dt * 6);
        flash = Math.max(0, flash - dt * 2);
        draw();
      });

      /* ---------- tekenen ---------- */
      const rr = (x, y, w, hh, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, hh, r) : g.rect(x, y, w, hh); };
      function draw() {
        const P = colors();
        g.fillStyle = P.surface; g.fillRect(0, 0, W, H);
        if (flash) { g.fillStyle = P.bad; g.globalAlpha = flash * 0.12; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
        for (const br of bricks) {
          g.fillStyle = P.rows[br.r % P.rows.length];
          g.globalAlpha = br.max === 2 && br.hp === 2 ? 1 : br.max === 2 ? 0.55 : 0.82;
          rr(br.x, br.y, BW, BH, 4); g.fill();
          if (br.max === 2 && br.hp === 2) { g.globalAlpha = 0.35; g.fillStyle = '#000'; rr(br.x, br.y + BH - 3, BW, 3, [0, 0, 4, 4]); g.fill(); }
          if (br.hit) { g.globalAlpha = br.hit * 0.6; g.fillStyle = '#fff'; rr(br.x, br.y, BW, BH, 4); g.fill(); }
          g.globalAlpha = 1;
        }
        for (const p of parts) { g.globalAlpha = Math.max(0, p.t * 2); g.fillStyle = P.rows[p.c % P.rows.length]; g.fillRect(p.x - 2, p.y - 2, 4, 4); }
        g.globalAlpha = 1;
        for (const c of caps) {
          g.fillStyle = c.kind === 'wide' ? P.ok : P.warn;
          rr(c.x - 14, c.y - 7, 28, 14, 7); g.fill();
          g.fillStyle = '#fff'; g.font = '700 10px ' + ctx.css('--font'); g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(c.kind === 'wide' ? 'B' : '3', c.x, c.y + 0.5);
        }
        // peddel
        g.fillStyle = wideT > 0 ? P.ok : P.ink;
        rr(px - pw / 2, PY, pw, PH, 5); g.fill();
        // ballen
        for (const b of balls) {
          g.fillStyle = P.accent; g.beginPath(); g.arc(b.x, b.y, R, 0, Math.PI * 2); g.fill();
        }
      }
    },
  });
})();
