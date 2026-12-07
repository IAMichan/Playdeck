(function () {
  const css = `
  .rd-setup { width: min(100%, 440px); display: flex; flex-direction: column; align-items: center; gap: 16px; padding: 18px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); }
  .rd-setup h3 { margin: 0; font-size: 19px; letter-spacing: -.02em; }
  .rd-setup p { margin: -8px 0 0; color: var(--muted); font-size: 14px; text-align: center; }
  .rd-chips { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; width: 100%; }
  .rd-chip { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; font-weight: 600; font-size: 14px; background: var(--surface-2); }
  .rd-chip i { width: 12px; height: 12px; border-radius: 50%; flex: none; }
  .rd-arena { --gap: 8px; position: relative; width: 100%; max-width: 760px; height: max(440px, calc(100dvh - 170px - var(--safe-b))); display: grid; gap: var(--gap); user-select: none; -webkit-user-select: none; touch-action: none; }
  .rd-arena.n2 { grid-template: 1fr 1fr / 1fr; }
  .rd-arena.n3 { grid-template: 1fr 1fr / 1fr 1fr; }
  .rd-arena.n3 .rd-zone:first-child { grid-column: 1 / 3; }
  .rd-arena.n4 { grid-template: 1fr 1fr / 1fr 1fr; }
  .rd-zone { position: relative; border-radius: var(--r); border: 2px solid color-mix(in srgb, var(--pc) 55%, transparent); background: color-mix(in srgb, var(--pc) 9%, var(--surface)); overflow: hidden; touch-action: none; cursor: pointer; transition: background .15s, border-color .15s; display: grid; }
  .rd-zone.win { background: color-mix(in srgb, var(--pc) 30%, var(--surface)); border-color: var(--pc); }
  .rd-zone.foul { background: color-mix(in srgb, var(--bad) 16%, var(--surface)); border-color: var(--bad); }
  .rd-zone.out { opacity: .55; }
  .rd-in { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 10px; min-height: 0; }
  .rd-zone.flip .rd-in { transform: rotate(180deg); }
  .rd-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; max-width: 340px; }
  .rd-name { font-weight: 680; font-size: 15px; display: flex; align-items: center; gap: 6px; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rd-name em { font-style: normal; }
  .rd-pips { display: flex; gap: 4px; flex: none; }
  .rd-pips i { width: 10px; height: 10px; border-radius: 50%; border: 1.5px solid var(--pc); }
  .rd-pips i.on { background: var(--pc); }
  .rd-task { font-size: 13px; color: var(--ink-2); font-weight: 560; text-align: center; min-height: 18px; }
  .rd-card { width: min(100%, 340px); flex: 1; max-height: 190px; min-height: 84px; border-radius: 14px; background: var(--surface); border: 1px solid var(--line); display: grid; place-items: center; position: relative; overflow: hidden; }
  .rd-card .big { font-size: clamp(22px, 6.5vw, 34px); font-weight: 800; letter-spacing: .02em; }
  .rd-card .info { text-align: center; padding: 6px 10px; }
  .rd-card .info b { display: block; font-size: 18px; letter-spacing: -.01em; }
  .rd-card .info span { display: block; font-size: 13px; color: var(--muted); margin-top: 3px; }
  .rd-card .lamp { width: 56px; height: 56px; border-radius: 50%; background: var(--surface-3); box-shadow: inset 0 -4px 0 rgba(0,0,0,.08); transition: none; }
  .rd-card .lamp.on { background: var(--ok); box-shadow: 0 0 30px color-mix(in srgb, var(--ok) 55%, transparent); }
  .rd-card .pair { display: flex; gap: 22px; }
  .rd-card .pair svg { width: 52px; height: 52px; }
  .rd-card .sky { position: absolute; inset: 8px; }
  .rd-card .sky svg { position: absolute; width: 24px; height: 24px; transform: translate(-50%, -50%); }
  .rd-card .msg { font-size: 20px; font-weight: 750; letter-spacing: -.01em; }
  .rd-key { position: absolute; right: 10px; bottom: 8px; font-size: 11px; color: var(--muted); font-weight: 600; border: 1px solid var(--line); border-radius: 6px; padding: 1px 6px; background: var(--surface); }
  .rd-zone.flip .rd-key { right: auto; bottom: auto; left: 10px; top: 8px; transform: rotate(180deg); }
  @media (pointer: coarse) { .rd-key { display: none; } }
  `;
  const GOAL = 5;
  const DEF_COLORS = ['#2B59FF', '#E0383E', '#18945A', '#D98A00'];
  const KEYS = ['a', 'l', 'z', 'm'];
  const WORDS = [['ROOD', '#E0383E'], ['BLAUW', '#2B59FF'], ['GROEN', '#18945A'], ['GEEL', '#E2A800']];
  const SHAPES = {
    rond: '<circle cx="12" cy="12" r="8.5"/>',
    vierkant: '<rect x="4" y="4" width="16" height="16" rx="2"/>',
    driehoek: '<path d="M12 3.5l9 16H3z"/>',
    ruit: '<path d="M12 2.5l8.5 9.5-8.5 9.5L3.5 12z"/>',
    ster: '<path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/>',
  };
  const TASKS = {
    groen: { title: 'Tik zodra het groen wordt' },
    stroop: { title: 'Tik als er ROOD staat' },
    vormen: { title: 'Tik als de twee vormen gelijk zijn' },
    sterren: { title: 'Tik bij precies 5 sterren' },
  };

  App.register({
    id: 'reactieduel', name: 'Reactieduel', cat: 'Arcade',
    desc: 'Met 2 tot 4 spelers rond één scherm: wie tikt het eerst goed?',
    tags: 'party feest samen reactie snel stroop',
    duel: false,
    setup: true,
    players: { min: 2, max: 4 },
    icon: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 3v18M3 12h18"/><circle cx="7.5" cy="7.5" r="1.2"/><circle cx="16.5" cy="16.5" r="1.2"/>',
    bestLabel: (s) => { const v = s.get('stat:games', 0); return v ? v + '× gespeeld' : null; },
    help: `<p>Een feestspel voor 2 tot 4 spelers rond één toestel. Iedereen krijgt een eigen vak, gedraaid naar zijn kant van de tafel.</p>
      <ul><li>Elke ronde is er een andere opdracht: tik als het groen wordt, als er <b>ROOD</b> staat (in welke kleur dan ook), als de twee vormen gelijk zijn of bij precies 5 sterren.</li>
      <li>Wie het eerst goed tikt, krijgt een punt. Te vroeg of fout kost een punt en je ligt eruit voor die ronde.</li>
      <li>Wie als eerste ${GOAL} punten heeft, wint. Op een toetsenbord tikken spelers met A, L, Z en M.</li></ul>`,
    css,
    mount(root, ctx) {
      const { h } = ctx;
      if (ctx.mode === 'local' && ctx.players && ctx.players.length >= 2) return play(ctx.players.slice(0, 4).map((p, i) => ({ name: p.name, avatar: p.avatar, color: p.color || DEF_COLORS[i] })));

      // solo geopend: korte keuze voor het aantal spelers
      let n = ctx.setting('n', 2);
      const chips = h('div', { class: 'rd-chips' });
      const renderChips = () => chips.replaceChildren(...Array.from({ length: n }, (_, i) => h('div', { class: 'rd-chip' }, h('i', { style: { background: DEF_COLORS[i] } }), 'Speler ' + (i + 1))));
      renderChips();
      const setup = h('div', { class: 'rd-setup' },
        h('h3', null, 'Hoeveel spelers?'),
        h('p', null, 'Leg het toestel plat in het midden. Iedereen tikt in het eigen vak.'),
        ctx.seg([[2, '2 spelers'], [3, '3 spelers'], [4, '4 spelers']], n, (v) => { n = v; ctx.setSetting('n', v); renderChips(); }),
        chips,
        h('button', { class: 'btn primary block', onclick: () => { setup.remove(); play(Array.from({ length: n }, (_, i) => ({ name: 'Speler ' + (i + 1), color: DEF_COLORS[i] }))); } }, 'Start'));
      root.appendChild(setup);

      function play(players) {
        const N = players.length;
        const scores = players.map(() => 0);
        const arena = h('div', { class: 'rd-arena n' + N });
        const flipFor = (i) => (N === 2 ? i === 0 : N === 3 ? i === 0 : i < 2);
        const zones = players.map((p, i) => {
          const pips = h('div', { class: 'rd-pips' }, Array.from({ length: GOAL }, () => h('i')));
          const task = h('div', { class: 'rd-task' });
          const card = h('div', { class: 'rd-card' });
          const el = h('div', { class: 'rd-zone' + (flipFor(i) ? ' flip' : ''), style: { '--pc': p.color } },
            h('div', { class: 'rd-in' }, h('div', { class: 'rd-head' }, h('div', { class: 'rd-name' }, p.avatar ? h('em', null, p.avatar) : null, p.name), pips), task, card),
            h('span', { class: 'rd-key' }, KEYS[i].toUpperCase()));
          el.style.setProperty('--pc', p.color);
          ctx.on(el, 'pointerdown', (e) => { e.preventDefault(); tap(i); });
          ctx.on(el, 'contextmenu', (e) => e.preventDefault());
          arena.appendChild(el);
          return { el, pips, task, card };
        });
        root.appendChild(arena);
        // vul de resterende hoogte van het scherm, ongeacht balken boven het spel
        const fit = () => { const top = arena.getBoundingClientRect().top + window.scrollY; arena.style.height = Math.max(420, Math.round(window.innerHeight - top - 20)) + 'px'; };
        fit(); requestAnimationFrame(fit);
        ctx.on(window, 'resize', fit);
        ctx.keys((e) => { const i = KEYS.indexOf(e.key.toLowerCase()); if (i >= 0 && i < N && !e.repeat) { e.preventDefault(); tap(i); } });

        const renderPips = (i) => [...zones[i].pips.children].forEach((d, k) => d.classList.toggle('on', k < scores[i]));
        const setTask = (t) => zones.forEach((z) => (z.task.textContent = t));
        const setCard = (html) => zones.forEach((z) => (z.card.innerHTML = html));
        const setZoneCard = (i, html) => (zones[i].card.innerHTML = html);

        let order = [], round = 0, phase = 'intro', target = false, out = new Set(), token = 0, stimT = 0;
        const taskName = () => { if (!order.length) order = ctx.shuffle(Object.keys(TASKS)); return order.shift(); };

        /* ---------- stimuli ---------- */
        const svg = (inner, color, extra) => `<svg viewBox="0 0 24 24" ${extra || ''} fill="${color}" stroke="none">${inner}</svg>`;
        function stimGreen(on) { return `<div class="lamp${on ? ' on' : ''}"></div>`; }
        function stimStroop(isTarget) {
          let word, ink;
          if (isTarget) { word = 'ROOD'; ink = ctx.pick(WORDS.slice(1))[1]; if (ctx.rng.next() < 0.25) ink = WORDS[0][1]; }
          else { const w = ctx.pick(WORDS.slice(1)); word = w[0]; ink = ctx.rng.next() < 0.45 ? WORDS[0][1] : ctx.pick(WORDS.filter((x) => x[0] !== word))[1]; }
          return `<div class="big" style="color:${ink}">${word}</div>`;
        }
        function stimShapes(isTarget) {
          const keys = Object.keys(SHAPES);
          const a = ctx.pick(keys);
          let b = a;
          if (!isTarget) while (b === a) b = ctx.pick(keys);
          const col = 'var(--ink)';
          return `<div class="pair">${svg(SHAPES[a], col)}${svg(SHAPES[b], col)}</div>`;
        }
        function stimStars(isTarget) {
          let count = 5;
          if (!isTarget) { const opts = [2, 3, 4, 6, 7]; count = ctx.pick(opts); }
          // posities op een raster van 5×3 zodat sterren elkaar niet overlappen
          const cells = ctx.shuffle(Array.from({ length: 15 }, (_, k) => k)).slice(0, count);
          const stars = cells.map((k) => { const cx = 10 + (k % 5) * 20 + (ctx.rng.next() - 0.5) * 6, cy = 18 + Math.floor(k / 5) * 32 + (ctx.rng.next() - 0.5) * 8; return `<svg viewBox="0 0 24 24" style="left:${cx}%;top:${cy}%" fill="#E2A800">${SHAPES.ster}</svg>`; });
          return `<div class="sky">${stars.join('')}</div>`;
        }

        /* ---------- rondes ---------- */
        function nextRound() {
          const my = ++token;
          round++;
          out = new Set(); target = false; phase = 'intro';
          zones.forEach((z) => z.el.classList.remove('win', 'foul', 'out'));
          const t = taskName();
          setTask('Ronde ' + round);
          setCard(`<div class="info"><b>${TASKS[t].title}</b><span>Klaar…</span></div>`);
          ctx.timeout(() => { if (my === token) run(t, my); }, 2100);
        }

        function run(t, my) {
          phase = 'live';
          setTask(TASKS[t].title);
          if (t === 'groen') {
            setCard(stimGreen(false));
            ctx.timeout(() => { if (my !== token) return; target = true; stimT = performance.now(); setCard(stimGreen(true)); ctx.tone(880, 0.08, 'sine', 0.05); timeoutRound(my, 2500); }, 1300 + ctx.rng.next() * 3200);
            return;
          }
          const make = t === 'stroop' ? stimStroop : t === 'vormen' ? stimShapes : stimStars;
          const hit = 2 + ctx.rand(5); // het hoeveelste plaatje is raak
          const gap = t === 'sterren' ? 1250 : 1050;
          let k = 0;
          const show = () => {
            if (my !== token) return;
            const isT = k === hit;
            target = isT;
            setCard(make(isT));
            k++;
            if (isT) { stimT = performance.now(); timeoutRound(my, gap + 500); return; }
            ctx.timeout(show, gap);
          };
          show();
        }

        function timeoutRound(my, ms) {
          ctx.timeout(() => {
            if (my !== token || phase !== 'live') return;
            phase = 'done';
            setTask('Niemand was op tijd');
            setCard('<div class="msg" style="color:var(--muted)">Te laat</div>');
            ctx.timeout(() => { if (my === token) nextRound(); }, 1500);
          }, ms);
        }

        function tap(i) {
          if (phase !== 'live' || out.has(i)) return;
          if (!target) {
            // te vroeg of fout
            out.add(i);
            scores[i] = Math.max(0, scores[i] - 1);
            renderPips(i);
            zones[i].el.classList.add('foul');
            setZoneCard(i, '<div class="msg" style="color:var(--bad)">Fout, −1</div>');
            ctx.sfx.bad(); ctx.vibrate(30);
            if (out.size >= N) {
              phase = 'done';
              const my = token;
              setTask('Iedereen lag eruit');
              ctx.timeout(() => { if (my === token) nextRound(); }, 1500);
            }
            return;
          }
          phase = 'done';
          const ms = Math.round(performance.now() - stimT);
          scores[i]++;
          renderPips(i);
          ctx.sfx.good(); ctx.vibrate(15);
          zones.forEach((z, j) => {
            if (j === i) { z.el.classList.add('win'); z.card.innerHTML = `<div class="info"><b style="color:${players[i].color}">+1 punt</b><span>${ms} ms</span></div>`; }
            else if (!out.has(j)) { z.el.classList.add('out'); z.card.innerHTML = `<div class="info"><b>${players[i].name}</b><span>was sneller</span></div>`; }
          });
          setTask(players[i].name + ' scoort');
          const my = token;
          if (scores[i] >= GOAL) return ctx.timeout(() => end(i), 1100);
          ctx.timeout(() => { if (my === token) nextRound(); }, 1600);
        }

        function end(w) {
          ctx.setStat('games', ctx.stat('games', 0) + 1);
          const ranking = players.map((p, i) => [p.name, scores[i]]).sort((a, b) => b[1] - a[1]);
          const order = players.map((_, i) => i).sort((a, b) => scores[b] - scores[a] || (a === w ? -1 : b === w ? 1 : a - b));
          ctx.finish({
            win: true, winner: w, ranking: order, points: scores.slice(),
            title: players[w].name + ' wint',
            text: 'Als eerste ' + GOAL + ' punten, na ' + round + ' rondes.',
            stats: ranking.map(([nm, s]) => [nm, s + (s === 1 ? ' punt' : ' punten')]),
          });
        }

        zones.forEach((_, i) => renderPips(i));
        setTask('Leg je vinger klaar');
        setCard('<div class="info"><b>Eerst tot ' + GOAL + ' punten</b><span>Te vroeg of fout kost een punt</span></div>');
        ctx.timeout(nextRound, 1800);
      }
    },
  });
})();
