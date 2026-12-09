/* Tower Stack: tap at the right moment to stack sliding blocks as high as you can. */
(function () {
  const T = App.T;
  const css = `
  .ts-wrap { max-width: min(420px, calc((100vh - 230px) * 360 / 560 + 20px)); min-width: min(100%, 260px); padding: 8px; border: 2px solid var(--ill-ink); border-radius: 18px; background: var(--p-navy); box-shadow: 0 4px 0 var(--ts-sh); --ts-sh: var(--ill-shadow); cursor: pointer; user-select: none; -webkit-user-select: none; }
  [data-theme="dark"] .ts-wrap { --ts-sh: rgba(0, 0, 0, .6); }
  .ts-wrap canvas { border: 2px solid var(--ill-ink); border-radius: 10px; }
  .ts-wrap .overlay { inset: 8px; border-radius: 10px; background: rgba(35, 31, 42, .25); backdrop-filter: none; }
  .ts-wrap .overlay > div { background: var(--p-paper); color: var(--ill-ink); border: 2px solid var(--ill-ink); border-radius: 14px; padding: 14px 22px; box-shadow: 0 4px 0 rgba(0, 0, 0, .35); animation: pop .3s; }
  .ts-wrap .overlay p { color: #5b5560; }
  .ts-hint { font-size: 13px; color: var(--muted); text-align: center; }
  `;
  const W = 360, H = 560, BH = 26, BASE = 200, FLOOR = 70, PERFECT = 5;

  App.register({
    id: 'tower-stack', name: T('Tower Stack', 'Torenbouwer'), cat: 'arcade',
    by: 'IAMichan', added: '2026-12-07',
    changes: [{ by: 'IAMichan', date: '2026-12-09', what: T('Play with the keyboard or a game controller; the help lists the controls.', 'Speel met toetsenbord of gamecontroller; de uitleg noemt de besturing.') }],
    desc: T('Tap at the right moment and stack your tower to the clouds.', 'Tik op het goede moment en bouw je toren tot in de wolken.'),
    tags: 'toren stapelen timing tik tower stack tap timing blocks',
    daily: true,
    score: { unit: 'points', better: 'max' },
    icon: '<rect x="5" y="16" width="14" height="4" rx="1"/><rect x="6.5" y="11.5" width="11" height="4" rx="1"/><rect x="8" y="7" width="8" height="4" rx="1"/><path d="M12 3v2"/>',
    bestLabel: (rec) => { const v = rec.get('best:score', null); return v ? T('Best ', 'Record ') + v : null; },
    controls: [
      { keys: ['Space', 'Enter'], pad: 'A', do: T('Drop the block', 'Blok laten vallen') },
    ],
    help: T(`<p>A block slides back and forth above your tower. Tap (or press space) to drop it. Whatever sticks out over the edge falls off, so your next block gets smaller.</p>
      <p>Drop a block exactly on top for a <b>perfect</b>: nothing gets cut off. Three perfects in a row and your block grows a little again.</p>
      <p>The blocks keep getting faster. The game is over when you miss the tower completely.</p>
      <p><b>Easy</b>: slower blocks and a perfect is easier to get. <b>Hard</b>: faster blocks and you have to be spot on.</p>`,
    `<p>Boven je toren schuift een blok heen en weer. Tik (of druk op spatie) om het te laten vallen. Wat over de rand steekt valt eraf, dus je volgende blok wordt kleiner.</p>
      <p>Laat een blok precies bovenop vallen voor een <b>perfect</b>: er gaat niets af. Drie keer achter elkaar perfect en je blok groeit weer een stukje.</p>
      <p>De blokken gaan steeds sneller. Het spel is voorbij als je de toren helemaal mist.</p>
      <p><b>Makkelijk</b>: tragere blokken en een perfect is makkelijker. <b>Moeilijk</b>: snellere blokken en je moet het precies raken.</p>`),
    achievements: [
      { id: 'h25', name: T('Skyscraper', 'Wolkenkrabber'), desc: T('Stack 25 blocks.', 'Stapel 25 blokken.'), icon: 'flag', test: (e) => e.score >= 25 },
      { id: 'h50', name: T('Into the clouds', 'In de wolken'), desc: T('Stack 50 blocks.', 'Stapel 50 blokken.'), icon: 'star', test: (e) => e.score >= 50 },
      { id: 'h100', name: T('Space tower', 'Ruimtetoren'), desc: T('Stack 100 blocks.', 'Stapel 100 blokken.'), icon: 'crown', test: (e) => e.score >= 100 },
      { id: 'perfect8', name: T('Steady hand', 'Vaste hand'), desc: T('Get 8 perfects in a row.', 'Haal 8 keer achter elkaar perfect.'), icon: 'flame', test: (e) => e.data && e.data.bestRun >= 8 },
    ],
    css,
    mount(root, ctx) {
      const { h } = ctx;
      // difficulty: speed of the blocks and how precise a perfect must be (daily/duel without it: normal)
      const lv = ctx.option('level', 'normal');
      const DIFF = { easy: { speed: 0.75, perfect: 8 }, normal: { speed: 1, perfect: PERFECT }, hard: { speed: 1.3, perfect: 3 } }[lv] || { speed: 1, perfect: PERFECT };
      const bestKey = lv === 'normal' ? 'score' : 'score:' + lv;
      const best = ctx.best(bestKey) || 0;
      const bar = ctx.bar([{ key: 's', label: T('Height', 'Hoogte'), value: 0, hl: true }, { key: 'p', label: 'Perfect', value: 0 }, { key: 'b', label: T('Best', 'Record'), value: best || '–' }]);
      root.appendChild(bar);
      if (!ctx.locked || 'level' in ctx.session.options) root.appendChild(h('div', { class: 'g-row' }, ctx.optionSeg('level', [['easy', T('Easy', 'Makkelijk')], ['normal', T('Normal', 'Normaal')], ['hard', T('Hard', 'Moeilijk')]], 'normal')));
      const { wrap, g } = ctx.canvas(W, H);
      wrap.classList.add('ts-wrap');
      root.appendChild(h('div', { class: 'ts-hint' }, T('Tap the tower or press space', 'Tik op de toren of druk op spatie')));

      const hue0 = ctx.rand(360);
      const color = (i, l) => `hsl(${(hue0 + i * 8) % 360}, 62%, ${l || 60}%)`;
      // the stack: { x, w } from the bottom up; the first is the base
      const stack = [{ x: (W - BASE) / 2, w: BASE }];
      let cur = null, falling = [], sparks = [], state = 'ready', run = 0, bestRun = 0, perfects = 0, cam = 0, flash = 0;
      const clouds = Array.from({ length: 7 }, (_, i) => ({ x: ctx.rand(W), y: 140 + i * 210 + ctx.rand(80), s: 0.7 + ctx.rng.next() * 0.6, v: 6 + ctx.rand(10) }));
      const stars = Array.from({ length: 60 }, () => ({ x: ctx.rand(W), y: ctx.rand(H), r: 0.6 + ctx.rng.next() * 1.2 }));

      function spawn() {
        const top = stack[stack.length - 1], n = stack.length;
        const fromLeft = n % 2 === 0;
        const speed = Math.min(390, 150 + n * 6.5) * DIFF.speed;
        cur = { x: fromLeft ? -top.w : W, w: top.w, dir: fromLeft ? 1 : -1, speed };
      }
      const yOf = (i) => H - FLOOR - (i + 1) * BH; // world y of layer i (0 = base)

      const ov = h('div', { class: 'overlay' });
      const showOverlay = (title, text) => { ov.replaceChildren(h('div', null, h('h3', null, title), h('p', null, text))); if (!ov.parentNode) wrap.appendChild(ov); };
      showOverlay(T('Tap to start', 'Tik om te starten'), T('Drop each block right on top', 'Laat elk blok precies bovenop vallen'));

      function drop() {
        if (state === 'ready') { state = 'play'; ov.remove(); spawn(); ctx.sfx.tap(); return; }
        if (state === 'paused') { state = 'play'; ov.remove(); return; }
        if (state !== 'play' || !cur) return;
        const top = stack[stack.length - 1];
        const dx = cur.x - top.x;
        const layer = stack.length;
        if (Math.abs(dx) <= DIFF.perfect) {
          run++; perfects++; bestRun = Math.max(bestRun, run);
          let w = top.w, x = top.x;
          if (run >= 3 && w < BASE) { const grow = Math.min(12, BASE - w); w += grow; x -= grow / 2; }
          stack.push({ x, w });
          flash = 1;
          for (let k = 0; k < 14; k++) sparks.push({ x: x + w / 2, y: yOf(layer) + BH / 2, vx: (Math.cos(k / 14 * Math.PI * 2)) * (90 + ctx.rand(60)), vy: Math.sin(k / 14 * Math.PI * 2) * (60 + ctx.rand(40)), life: 0.6 });
          ctx.tone(520 + Math.min(run, 12) * 60, 0.09, 'triangle', 0.07);
          ctx.vibrate(12);
        } else {
          run = 0;
          const left = Math.max(cur.x, top.x), right = Math.min(cur.x + cur.w, top.x + top.w);
          const w = right - left;
          if (w <= 0) {
            falling.push({ x: cur.x, w: cur.w, y: yOf(layer), vy: 0, vr: cur.dir * 1.5, r: 0, layer });
            cur = null;
            return die();
          }
          stack.push({ x: left, w });
          // the piece that sticks out falls off
          const cutX = dx > 0 ? right : cur.x, cutW = cur.w - w;
          falling.push({ x: cutX, w: cutW, y: yOf(layer), vy: 0, vr: (dx > 0 ? 1 : -1) * (1 + ctx.rng.next()), r: 0, layer });
          ctx.tone(330 + Math.min(layer, 40) * 6, 0.06, 'sine', 0.05);
        }
        cur = null;
        bar.set('s', stack.length - 1);
        bar.set('p', perfects);
        if (stack.length - 1 > best && best) bar.set('b', stack.length - 1);
        spawn();
      }

      function die() {
        state = 'dead';
        const score = stack.length - 1;
        ctx.sfx.bad(); ctx.vibrate([20, 40, 20]);
        ctx.setBest(bestKey, score, 'max');
        ctx.timeout(() => ctx.finish({
          win: score > 0 ? true : undefined, score,
          data: { perfects, bestRun },
          title: score > best && best ? T('New best', 'Nieuw record') : T('The tower is done', 'De toren is af'),
          text: T('Your tower is ' + score + (score === 1 ? ' block' : ' blocks') + ' high.', 'Je toren is ' + score + (score === 1 ? ' blok' : ' blokken') + ' hoog.'),
          stats: [[T('Height', 'Hoogte'), score], ['Perfect', perfects], [T('Best run', 'Langste reeks'), bestRun]],
        }), 1100);
      }

      ctx.on(wrap, 'pointerdown', (e) => { e.preventDefault(); drop(); });
      ctx.keys((e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); drop(); } });
      ctx.on(document, 'visibilitychange', () => { if (document.hidden && state === 'play') { state = 'paused'; showOverlay(T('Paused', 'Pauze'), T('Tap to continue', 'Tik om verder te gaan')); } });

      ctx.loop((dt) => {
        if (state === 'play' && cur) {
          cur.x += cur.dir * cur.speed * dt;
          const lim = W * 0.08;
          if (cur.x > W - cur.w + lim) { cur.x = W - cur.w + lim; cur.dir = -1; }
          if (cur.x < -lim) { cur.x = -lim; cur.dir = 1; }
        }
        for (const f of falling) { f.vy += 1500 * dt; f.y += f.vy * dt; f.r += f.vr * dt; }
        falling = falling.filter((f) => f.y < yOf(0) + H);
        for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
        sparks = sparks.filter((s) => s.life > 0);
        for (const c of clouds) { c.x += c.v * dt; if (c.x > W + 80) c.x = -80; }
        flash = Math.max(0, flash - dt * 3);
        // camera: keep the top of the tower in the upper half
        const target = Math.max(0, (stack.length + 1) * BH - (H - FLOOR) * 0.52);
        cam += (target - cam) * Math.min(1, dt * 5);
        draw();
      });

      const cloud = (x, y, rx, ry) => { g.moveTo(x + rx, y); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); };
      function block(x, y, w, col, i) {
        g.fillStyle = col; g.fillRect(x, y, w, BH);
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, y + BH - 6, w, 6);
        g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 4, y + 4, Math.max(0, Math.min(18, w - 8)), 3);
        g.strokeStyle = '#231F2A'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, w - 2, BH - 2);
        if (i % 5 === 0 && i > 0 && w > 30) { g.fillStyle = 'rgba(35,31,42,.35)'; g.font = '700 12px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(String(i), x + w / 2, y + 16); }
      }
      function draw() {
        const height = cam / BH;
        // sky: blue by day, getting darker higher up, into space
        const k = Math.min(1, height / 70);
        const top = `hsl(${210 + k * 30}, ${60 - k * 20}%, ${70 - k * 58}%)`, bottom = `hsl(${200 + k * 30}, ${65 - k * 20}%, ${85 - k * 55}%)`;
        const grad = g.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, top); grad.addColorStop(1, bottom);
        g.fillStyle = grad; g.fillRect(0, 0, W, H);
        if (k > 0.3) { g.fillStyle = `rgba(255,255,255,${(k - 0.3) * 1.2})`; for (const s of stars) { g.beginPath(); g.arc(s.x, (s.y + cam * 0.2) % H, s.r, 0, 7); g.fill(); } }
        // clouds (parallax)
        g.fillStyle = `rgba(255,255,255,${0.85 - k * 0.6})`;
        for (const c of clouds) {
          const y = ((c.y + cam * 0.5) % (H + 1500)) - 200;
          if (y < -60 || y > H) continue;
          g.beginPath(); cloud(c.x, y, 34 * c.s, 13 * c.s); cloud(c.x + 22 * c.s, y - 8 * c.s, 22 * c.s, 14 * c.s); cloud(c.x - 20 * c.s, y + 2, 20 * c.s, 10 * c.s); g.fill();
        }
        g.save();
        g.translate(0, cam);
        // ground
        g.fillStyle = '#6EAD4F'; g.fillRect(-10, H - FLOOR, W + 20, FLOOR + cam + 20);
        g.fillStyle = '#5C9A40'; g.fillRect(-10, H - FLOOR, W + 20, 6);
        g.strokeStyle = '#231F2A'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, H - FLOOR); g.lineTo(W, H - FLOOR); g.stroke();
        // tower
        const from = Math.max(0, Math.floor((cam - FLOOR) / BH) - 1);
        for (let i = from; i < stack.length; i++) block(stack[i].x, yOf(i), stack[i].w, i === 0 ? '#8a8190' : color(i), i);
        if (flash > 0 && stack.length > 1) {
          const s = stack[stack.length - 1], y = yOf(stack.length - 1);
          g.strokeStyle = `rgba(255,255,255,${flash})`; g.lineWidth = 3;
          const p = (1 - flash) * 12;
          g.strokeRect(s.x - p, y - p, s.w + p * 2, BH + p * 2);
        }
        if (cur) block(cur.x, yOf(stack.length), cur.w, color(stack.length), stack.length);
        for (const f of falling) {
          g.save(); g.translate(f.x + f.w / 2, f.y + BH / 2); g.rotate(f.r); g.translate(-f.w / 2, -BH / 2);
          block(0, 0, f.w, color(f.layer, 52), -1);
          g.restore();
        }
        for (const s of sparks) { g.fillStyle = `rgba(255,236,150,${s.life / 0.6})`; g.beginPath(); g.arc(s.x, s.y, 3, 0, 7); g.fill(); }
        g.restore();
        // the current height, big at the top
        if (state !== 'ready') {
          g.font = '800 44px system-ui, sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round';
          g.lineWidth = 6; g.strokeStyle = '#231F2A'; g.strokeText(String(stack.length - 1), W / 2, 62);
          g.fillStyle = '#FBF6EA'; g.fillText(String(stack.length - 1), W / 2, 62);
          if (run >= 2 && state === 'play') { g.font = '800 16px system-ui, sans-serif'; g.lineWidth = 4; g.strokeText('Perfect ×' + run, W / 2, 86); g.fillStyle = '#F2C641'; g.fillText('Perfect ×' + run, W / 2, 86); }
        }
      }
      draw();
    },
  });
})();
