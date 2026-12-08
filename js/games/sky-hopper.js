/* Sky Hopper: tap to keep your little copter in the air and fly through the gaps. */
(function () {
  const T = App.T;
  const css = `
  .sh-wrap { max-width: min(420px, calc((100vh - 230px) * 360 / 560 + 20px)); min-width: min(100%, 260px); padding: 8px; border: 2px solid var(--ill-ink); border-radius: 18px; background: var(--p-wood); box-shadow: 0 4px 0 var(--sh-sh); --sh-sh: var(--ill-shadow); cursor: pointer; user-select: none; -webkit-user-select: none; }
  [data-theme="dark"] .sh-wrap { --sh-sh: rgba(0, 0, 0, .6); }
  .sh-wrap canvas { border: 2px solid var(--ill-ink); border-radius: 10px; }
  .sh-wrap .overlay { inset: 8px; border-radius: 10px; background: rgba(35, 31, 42, .2); backdrop-filter: none; }
  .sh-wrap .overlay > div { background: var(--p-paper); color: var(--ill-ink); border: 2px solid var(--ill-ink); border-radius: 14px; padding: 14px 22px; box-shadow: 0 4px 0 rgba(0, 0, 0, .35); animation: pop .3s; }
  .sh-wrap .overlay p { color: #5b5560; }
  .sh-hint { font-size: 13px; color: var(--muted); text-align: center; }
  `;
  const W = 360, H = 560, GROUND = 64, R = 13, PX = 100, PW = 58, SPACING = 205;
  const GRAV = 1500, FLAP = -440;

  App.register({
    id: 'sky-hopper', name: 'Sky Hopper', cat: 'arcade',
    by: 'IAMichan', added: '2026-12-07',
    desc: T('Tap to stay in the air and fly through the gaps.', 'Tik om in de lucht te blijven en vlieg door de openingen.'),
    tags: 'vliegen tikken one tap fly copter arcade gaten gaps',
    daily: true,
    score: { unit: 'points', better: 'max' },
    icon: '<circle cx="11" cy="14" r="5"/><path d="M11 9V6M6 6h10M16 14h4M18 12v4"/>',
    bestLabel: (rec) => { const v = rec.get('best:score', null); return v ? T('Best ', 'Record ') + v : null; },
    help: T(`<p>Tap (or press space) to give your copter a little boost upward. Let go and it drops. Fly through the gaps between the posts without touching anything.</p>
      <ul><li>Every gap you pass is worth 1 point.</li><li>Grab the <b>stars</b> for 2 extra points.</li><li>The further you get, the narrower the gaps and the faster the wind.</li></ul>
      <p><b>Easy</b>: wider gaps and less wind. <b>Hard</b>: narrower gaps and more wind.</p>`,
    `<p>Tik (of druk op spatie) om je helikoptertje een zetje omhoog te geven. Laat je los, dan zakt het. Vlieg door de openingen tussen de palen zonder iets te raken.</p>
      <ul><li>Elke opening levert 1 punt op.</li><li>Pak de <b>sterren</b> voor 2 extra punten.</li><li>Hoe verder je komt, hoe smaller de openingen en hoe harder de wind.</li></ul>
      <p><b>Makkelijk</b>: bredere openingen en minder wind. <b>Moeilijk</b>: smallere openingen en meer wind.</p>`),
    achievements: [
      { id: 's10', name: T('Take-off', 'Opgestegen'), desc: T('Score 10 points.', 'Haal 10 punten.'), icon: 'flag', test: (e) => e.score >= 10 },
      { id: 's50', name: T('Ace pilot', 'Topvlieger'), desc: T('Score 50 points.', 'Haal 50 punten.'), icon: 'star', test: (e) => e.score >= 50 },
      { id: 's100', name: T('Sky king', 'Koning van de lucht'), desc: T('Score 100 points.', 'Haal 100 punten.'), icon: 'crown', test: (e) => e.score >= 100 },
      { id: 'stars10', name: T('Stargazer', 'Sterrenvanger'), desc: T('Catch 10 stars in one flight.', 'Vang 10 sterren in één vlucht.'), icon: 'bolt', test: (e) => e.data && e.data.stars >= 10 },
    ],
    css,
    mount(root, ctx) {
      const { h } = ctx;
      // difficulty: width of the gaps and speed of the wind (daily/duel without it: normal)
      const lv = ctx.option('level', 'normal');
      const DIFF = { easy: { gap: 26, speed: 0.85 }, normal: { gap: 0, speed: 1 }, hard: { gap: -18, speed: 1.15 } }[lv] || { gap: 0, speed: 1 };
      const bestKey = lv === 'normal' ? 'score' : 'score:' + lv;
      const best = ctx.best(bestKey) || 0;
      const bar = ctx.bar([{ key: 's', label: 'Score', value: 0, hl: true }, { key: 'st', label: T('Stars', 'Sterren'), value: 0 }, { key: 'b', label: T('Best', 'Record'), value: best || '–' }]);
      root.appendChild(bar);
      if (!ctx.locked || 'level' in ctx.session.options) root.appendChild(h('div', { class: 'g-row' }, ctx.optionSeg('level', [['easy', T('Easy', 'Makkelijk')], ['normal', T('Normal', 'Normaal')], ['hard', T('Hard', 'Moeilijk')]], 'normal')));
      const { wrap, g } = ctx.canvas(W, H);
      wrap.classList.add('sh-wrap');
      root.appendChild(h('div', { class: 'sh-hint' }, T('Tap the sky or press space to fly', 'Tik in de lucht of druk op spatie om te vliegen')));

      let y = 190, vy = 0, state = 'ready', t = 0, dist = 0, score = 0, stars = 0, gates = 0, prop = 0;
      let posts = [], pops = [];
      const hills = Array.from({ length: 6 }, (_, i) => ({ x: i * 90 + ctx.rand(40), r: 50 + ctx.rand(40) }));
      const clouds = Array.from({ length: 5 }, (_, i) => ({ x: i * 90 + ctx.rand(60), y: 40 + ctx.rand(220), s: 0.6 + ctx.rng.next() * 0.6 }));
      let nextX = W + 120;

      const gapFor = () => Math.max(124, 168 - gates * 1.4) + DIFF.gap;
      const speedFor = () => Math.min(235, 150 + gates * 2) * DIFF.speed;
      function addPost() {
        const gap = gapFor();
        const minY = 70, maxY = H - GROUND - 70 - gap;
        const prev = posts.length ? posts[posts.length - 1].top : (H - GROUND) / 2 - gap / 2;
        // not too far from the previous gap, so it's always reachable
        const lo = Math.max(minY, prev - 170), hi = Math.min(maxY, prev + 170);
        const top = lo + ctx.rng.next() * (hi - lo);
        posts.push({ x: nextX, top, gap, passed: false, star: ctx.rng.next() < 0.35 ? { got: false, dy: gap / 2 } : null });
        nextX += SPACING;
      }

      const ov = h('div', { class: 'overlay' });
      const showOverlay = (title, text) => { ov.replaceChildren(h('div', null, h('h3', null, title), h('p', null, text))); if (!ov.parentNode) wrap.appendChild(ov); };
      showOverlay(T('Tap to fly', 'Tik om te vliegen'), T('Keep tapping to stay up', 'Blijf tikken om in de lucht te blijven'));

      function flap() {
        if (state === 'dead') return;
        if (state === 'ready' || state === 'paused') { if (state === 'ready') { while (nextX < W + SPACING * 3) addPost(); } state = 'play'; ov.remove(); }
        vy = FLAP;
        ctx.tone(700, 0.04, 'sine', 0.03);
      }
      function crash() {
        if (state !== 'play') return;
        state = 'dead';
        ctx.sfx.bad(); ctx.vibrate([30, 40, 30]);
        ctx.setBest(bestKey, score, 'max');
        ctx.timeout(() => ctx.finish({
          win: score > 0 ? true : undefined, score,
          data: { stars, gates },
          title: score > best && best ? T('New best', 'Nieuw record') : T('Crash landing', 'Noodlanding'),
          text: T('You flew through ' + gates + (gates === 1 ? ' gap' : ' gaps') + ' and caught ' + stars + (stars === 1 ? ' star.' : ' stars.'), 'Je vloog door ' + gates + (gates === 1 ? ' opening' : ' openingen') + ' en ving ' + stars + (stars === 1 ? ' ster.' : ' sterren.')),
          stats: [['Score', score], [T('Gaps', 'Openingen'), gates], [T('Stars', 'Sterren'), stars]],
        }), 1000);
      }

      ctx.on(wrap, 'pointerdown', (e) => { e.preventDefault(); flap(); });
      ctx.keys((e) => { if ((e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') && !e.repeat) { e.preventDefault(); flap(); } });
      ctx.on(document, 'visibilitychange', () => { if (document.hidden && state === 'play') { state = 'paused'; showOverlay(T('Paused', 'Pauze'), T('Tap to continue', 'Tik om verder te gaan')); } });

      const hit = (cx, cy, rx, ry, rw, rh) => { const nx = Math.max(rx, Math.min(cx, rx + rw)), ny = Math.max(ry, Math.min(cy, ry + rh)); return (cx - nx) ** 2 + (cy - ny) ** 2 < (R - 2) ** 2; };

      ctx.loop((dt) => {
        t += dt;
        prop += dt * (state === 'dead' ? 4 : 30);
        if (state === 'ready') y = 190 + Math.sin(t * 3) * 8;
        if (state === 'play') {
          const v = speedFor() * dt;
          dist += v;
          vy = Math.min(620, vy + GRAV * dt);
          y += vy * dt;
          for (const p of posts) p.x -= v;
          nextX -= v;
          for (const c of clouds) { c.x -= v * 0.2; if (c.x < -80) c.x = W + 60; }
          for (const hl of hills) { hl.x -= v * 0.45; if (hl.x < -120) hl.x = W + 60; }
          if (posts.length && posts[0].x < -PW - 10) posts.shift();
          while (nextX < W + SPACING * 2) addPost();
          if (y < R) { y = R; vy = 0; }
          for (const p of posts) {
            if (!p.passed && p.x + PW < PX - R) { p.passed = true; gates++; score++; ctx.tone(880, 0.05, 'triangle', 0.04); }
            if (p.star && !p.star.got && Math.hypot(p.x + PW / 2 - PX, p.top + p.star.dy - y) < R + 12) {
              p.star.got = true; stars++; score += 2;
              pops.push({ x: p.x + PW / 2, y: p.top + p.star.dy, life: 0.6 });
              ctx.tone(1180, 0.08, 'sine', 0.06); ctx.timeout(() => ctx.tone(1480, 0.08, 'sine', 0.05), 60);
            }
            if (hit(PX, y, p.x, -10, PW, p.top + 10) || hit(PX, y, p.x, p.top + p.gap, PW, H)) crash();
          }
          if (y > H - GROUND - R) { y = H - GROUND - R; crash(); }
          bar.set('s', score); bar.set('st', stars);
          if (score > best && best) bar.set('b', score);
        } else if (state === 'dead') {
          vy = Math.min(700, vy + GRAV * dt);
          y = Math.min(H - GROUND - R, y + vy * dt);
        }
        for (const p of pops) { p.life -= dt; p.y -= 40 * dt; }
        pops = pops.filter((p) => p.life > 0);
        draw();
      });

      const cloud = (x, y, rx, ry) => { g.moveTo(x + rx, y); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); };
      function star(cx, cy, r, rot) {
        g.beginPath();
        for (let i = 0; i < 10; i++) { const a = rot - Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; g.lineTo(cx + q * Math.cos(a), cy + q * Math.sin(a)); }
        g.closePath();
      }
      function post(x, y0, hgt, capAtBottom) {
        g.fillStyle = '#A8743F'; g.fillRect(x + 4, y0, PW - 8, hgt);
        g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 10, y0, 6, hgt);
        g.strokeStyle = '#231F2A'; g.lineWidth = 2; g.strokeRect(x + 4, y0, PW - 8, hgt);
        const cy = capAtBottom ? y0 + hgt - 20 : y0;
        g.fillStyle = '#D9A86C'; g.fillRect(x, cy, PW, 20);
        g.fillStyle = 'rgba(0,0,0,.15)'; g.fillRect(x, cy + 14, PW, 6);
        g.strokeRect(x + 1, cy + 1, PW - 2, 18);
      }
      function draw() {
        const grad = g.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, '#8FCBEA'); grad.addColorStop(1, '#DDF0F5');
        g.fillStyle = grad; g.fillRect(0, 0, W, H);
        // sun, clouds, hills
        g.fillStyle = '#F8DC72'; g.beginPath(); g.arc(W - 70, 80, 30, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,.9)';
        for (const c of clouds) { g.beginPath(); cloud(c.x, c.y, 30 * c.s, 11 * c.s); cloud(c.x + 18 * c.s, c.y - 7 * c.s, 18 * c.s, 12 * c.s); g.fill(); }
        g.fillStyle = '#9FCF86';
        for (const hl of hills) { g.beginPath(); g.arc(hl.x, H - GROUND + 10, hl.r, Math.PI, 0); g.fill(); }
        // posts and stars
        for (const p of posts) {
          post(p.x, -4, p.top + 4, true);
          post(p.x, p.top + p.gap, H - GROUND - p.top - p.gap, false);
          if (p.star && !p.star.got) {
            const sy = p.top + p.star.dy + Math.sin(t * 4 + p.x * 0.05) * 4;
            star(p.x + PW / 2, sy, 12, Math.sin(t * 2) * 0.2);
            g.fillStyle = '#F2C641'; g.fill(); g.strokeStyle = '#231F2A'; g.lineWidth = 2; g.stroke();
          }
        }
        for (const p of pops) { g.globalAlpha = p.life / 0.6; g.font = '800 18px system-ui, sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#231F2A'; g.strokeText('+2', p.x, p.y); g.fillStyle = '#F2C641'; g.fillText('+2', p.x, p.y); g.globalAlpha = 1; }
        // ground with scrolling stripes
        g.fillStyle = '#6EAD4F'; g.fillRect(0, H - GROUND, W, GROUND);
        g.fillStyle = '#5C9A40';
        const off = dist % 28;
        for (let x = -off; x < W; x += 28) g.fillRect(x, H - GROUND + 8, 14, 6);
        g.fillStyle = '#C99A5E'; g.fillRect(0, H - GROUND + 22, W, GROUND - 22);
        g.strokeStyle = '#231F2A'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, H - GROUND); g.lineTo(W, H - GROUND); g.moveTo(0, H - GROUND + 22); g.lineTo(W, H - GROUND + 22); g.stroke();
        // the copter, tilted with its speed
        g.save();
        g.translate(PX, y);
        g.rotate(Math.max(-0.45, Math.min(state === 'dead' ? 1.4 : 0.9, vy / 900)));
        g.lineWidth = 2; g.strokeStyle = '#231F2A';
        g.fillStyle = '#D6453D'; g.beginPath(); g.moveTo(-R + 2, -2); g.lineTo(-R - 12, -8); g.lineTo(-R - 10, 4); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#F2C641'; g.beginPath(); g.ellipse(0, 0, R + 3, R, 0, 0, 7); g.fill(); g.stroke();
        g.fillStyle = '#BFE3F2'; g.beginPath(); g.ellipse(5, -3, 6, 5, 0, 0, 7); g.fill(); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(-9, -7, 6, 2.5);
        g.beginPath(); g.moveTo(0, -R); g.lineTo(0, -R - 6); g.stroke();
        const span = Math.abs(Math.cos(prop)) * 18 + 2;
        g.fillStyle = '#231F2A'; g.fillRect(-span, -R - 9, span * 2, 3.5);
        g.restore();
        if (state !== 'ready') {
          g.font = '800 44px system-ui, sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round';
          g.lineWidth = 6; g.strokeStyle = '#231F2A'; g.strokeText(String(score), W / 2, 66);
          g.fillStyle = '#FBF6EA'; g.fillText(String(score), W / 2, 66);
        }
      }
      draw();
    },
  });
})();
