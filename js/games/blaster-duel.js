/* Blaster Duel: two screens facing each other. A shot that leaves the top of your screen
   comes down on your opponent's screen (mirrored), and the other way round.
   Modes: solo (against a computer that plays a virtual screen), local (split screen on one
   device, the top half turned towards the second player) and nearby/online (two devices;
   only events go over ctx.net, every device is in charge of its own lives). */
(function (App) {
  'use strict';
  const T = App.T;
  const W = 360;
  const LIVES = 5, CHARGES = 3, RECHARGE = 0.75;
  const SHIP_Y = 40, SHIP_R = 17, SHOT_R = 6;
  const SHOT_V = 420, ARRIVE = 0.78, MAX_VX = 170, SHIP_V = 460;
  const AI = {
    easy: { react: 0.35, speed: 210, fire: 1.5, dodge: 0.45, err: 46 },
    normal: { react: 0.6, speed: 310, fire: 0.95, dodge: 0.75, err: 24 },
    hard: { react: 0.9, speed: 420, fire: 0.55, dodge: 0.95, err: 10 },
  };
  const pct = (d) => (v) => Math.round((v / d) * 100) + '%';
  const secs = (v) => T(v + ' s', String(v).replace('.', ',') + ' s');
  /* Sandbox values (docs/game-contract.md), for both players on this device (also the computer). Rounds on two devices always
     use the defaults: ctx.tune gives them outside the Sandbox, so both screens play by the same rules. */
  const TUNE = [
    { key: 'lives', name: T('Lives', 'Levens'), min: 1, max: 10, step: 1, def: LIVES, restart: true },
    { key: 'charges', name: T('Charges', 'Ladingen'), desc: T('How many shots you can fire in a row.', 'Hoeveel schoten je achter elkaar kunt lossen.'), min: 1, max: 8, step: 1, def: CHARGES },
    { key: 'recharge', name: T('Recharge time', 'Oplaadtijd'), desc: T('How long one charge takes to refill.', 'Hoe lang het duurt voordat één lading weer vol is.'), min: 0.15, max: 3, step: 0.05, def: RECHARGE, fmt: secs },
    { key: 'shotV', name: T('Shot speed', 'Snelheid van schoten'), min: 150, max: 900, step: 10, def: SHOT_V, fmt: pct(SHOT_V) },
    { key: 'curve', name: T('Angled shots', 'Schuine schoten'), desc: T('How much moving while you shoot bends the shot.', 'Hoeveel bewegen tijdens het schieten het schot schuin laat gaan.'), min: 0, max: 400, step: 10, def: MAX_VX, fmt: pct(MAX_VX) },
    { key: 'shipV', name: T('Cannon speed', 'Snelheid van het kanon'), desc: T('How fast your cannon moves (the computer keeps its own speed).', 'Hoe snel je kanon beweegt (de computer houdt zijn eigen snelheid).'), min: 150, max: 1000, step: 10, def: SHIP_V, fmt: pct(SHIP_V) },
  ];

  const css = `
  .bd-wrap { max-width: 440px; border: 2px solid var(--ill-ink); border-radius: 12px; background: var(--p-navy); box-shadow: 0 5px 0 var(--ill-shadow); touch-action: none; }
  .bd-wrap canvas { touch-action: none; }
  .bd-wrap .overlay { background: rgba(20, 24, 40, .35); backdrop-filter: none; }
  .bd-wrap .overlay > div { background: var(--p-paper); color: var(--ill-ink); border: 2px solid var(--ill-ink); border-radius: 14px; padding: 14px 22px; box-shadow: 0 4px 0 rgba(0, 0, 0, .4); animation: pop .3s; max-width: 86%; }
  .bd-wrap .overlay p { color: #5b5560; }
  .bd-hint { font-size: 13px; color: var(--muted); text-align: center; max-width: 440px; }
  .bd-local .bd-wrap { max-width: 400px; }
  .bd-flip { transform: rotate(180deg); }
  `;

  const ART = (() => {
    const K = '#231F2A', O = `stroke="${K}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
    return `<rect x="1" y="1" width="46" height="46" rx="11" fill="#D6453D" ${O}/>` +
      `<path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)" stroke="none"/>` +
      `<rect x="9" y="7" width="13" height="34" rx="3" fill="#22324F" ${O}/>` +
      `<rect x="26" y="7" width="13" height="34" rx="3" fill="#22324F" ${O}/>` +
      `<path d="M15.5 36l-4 3h8z" fill="#F2C641" ${O}/>` +
      `<path d="M32.5 12l-4-3h8z" fill="#3A78C9" ${O}/>` +
      `<circle cx="15.5" cy="22" r="2.6" fill="#F2C641" ${O}/>` +
      `<circle cx="32.5" cy="27" r="2.6" fill="#3A78C9" ${O}/>` +
      `<path d="M15.5 17V12M32.5 32v5" stroke="rgba(255,255,255,.7)" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="1.5 2.5"/>`;
  })();

  App.register({
    id: 'blaster-duel',
    by: 'IAMichan', added: '2026-12-07',
    changes: [{ by: 'IAMichan', date: '2026-12-09', what: T('Play with the keyboard or a game controller; the help lists the controls.', 'Speel met toetsenbord of gamecontroller; de uitleg noemt de besturing.') },
      { by: 'IAMichan', date: '2026-12-09', what: T('Sandbox: play with the lives, the charges, the recharge time, the shot speed and how fast your cannon moves.', 'Zandbak: speel met de levens, de ladingen, de oplaadtijd, de snelheid van schoten en van je kanon.') }, { by: 'IAMichan', date: '2026-12-12', what: T('Escape opens the menu; P pauses.', 'Escape opent het menu; P pauzeert.') }],
    tune: TUNE,
    name: T('Blaster Duel', 'Schietduel'),
    cat: 'arcade',
    desc: T('Two screens face to face: your shots fly off your screen and onto theirs.', 'Twee schermen tegenover elkaar: jouw schoten vliegen van je scherm naar dat van de ander.'),
    tags: 'shooter duel blaster two phones nearby schieten',
    icon: '<path d="M12 20l-4 2h8z"/><path d="M12 19V9"/><circle cx="12" cy="6" r="2"/><path d="M5 3l1.5 3M19 3l-1.5 3"/>',
    art: ART,
    players: { min: 2, max: 2 },
    computer: true,
    css,
    bestLabel: (s) => { const v = s.get('stat:wins', 0); return v ? T(v + (v === 1 ? ' win' : ' wins'), v + '× gewonnen') : null; },
    controls: [
      { keys: ['Left', 'Right'], pad: 'dpad', touch: T('Drag', 'Slepen'), do: T('Move', 'Bewegen') },
      { keys: ['Space', 'Up'], pad: 'A', touch: T('Tap', 'Tikken'), do: T('Fire (and start)', 'Schieten (en starten)') },
      { keys: 'P', pad: 'X', touch: T('Tap How to play or Settings', 'Tik op Uitleg of Instellingen'), do: T('Pause', 'Pauze') },
      { keys: ['A', 'D', 'W'], touch: T('Drag and tap on the top half', 'Slepen en tikken op de bovenste helft'), do: T('Second player on this device', 'Tweede speler op dit toestel') },
    ],
    help: T(`<p>Two screens face each other. Your cannon sits at the bottom of your screen; every shot that leaves the top of your screen drops onto your opponent's screen, and theirs onto yours.</p>
      <ul><li><b>Move</b>: drag left and right, or use the arrow keys.</li><li><b>Shoot</b>: tap, or press Space or the up arrow. You have ${CHARGES} charges that refill slowly.</li><li>Moving while you shoot sends the shot at an angle; shots bounce off the side walls.</li><li>Dodge incoming shots or shoot them down. Every hit costs a life; whoever loses all ${LIVES} first loses.</li></ul>
      <p><b>Together on one device</b>: the top half is turned towards the second player (A/D and W on a keyboard). <b>Nearby</b> or <b>Online</b>: lay two phones head to head and the shots really cross from one screen to the other.</p>`,
    `<p>Twee schermen liggen tegenover elkaar. Jouw kanon staat onderaan je scherm; elk schot dat bovenaan je scherm verdwijnt, valt op het scherm van je tegenstander, en dat van hem op het jouwe.</p>
      <ul><li><b>Bewegen</b>: sleep naar links en rechts, of gebruik de pijltjes.</li><li><b>Schieten</b>: tik, of druk op spatie of pijltje omhoog. Je hebt ${CHARGES} ladingen die langzaam bijladen.</li><li>Beweeg je tijdens het schieten, dan gaat het schot schuin; schoten kaatsen tegen de zijkanten.</li><li>Ontwijk inkomende schoten of schiet ze kapot. Elke treffer kost een leven; wie als eerste alle ${LIVES} kwijt is, verliest.</li></ul>
      <p><b>Samen op één toestel</b>: de bovenste helft is naar de tweede speler gedraaid (A/D en W op een toetsenbord). <b>Dichtbij</b> of <b>Online</b>: leg twee telefoons kop aan kop en de schoten gaan echt van het ene scherm naar het andere.</p>`),
    achievements: [
      { id: 'flawless', name: T('Untouchable', 'Onaantastbaar'), desc: T('Win without losing a life.', 'Win zonder een leven te verliezen.'), icon: 'crown', test: (e) => e.mode !== 'local' && e.win && e.data && e.data.lives === LIVES },
      { id: 'hard', name: T('Sharpshooter', 'Scherpschutter'), desc: T('Beat the computer on Hard.', 'Versla de computer op Moeilijk.'), icon: 'trophy', test: (e) => e.mode === 'solo' && e.win && e.options && e.options.ai === 'hard' },
      { id: 'intercept', name: T('Interceptor', 'Onderschepper'), desc: T('Shoot down 10 shots in one game.', 'Schiet 10 schoten neer in één potje.'), icon: 'bolt', test: (e) => e.data && e.data.downed >= 10 },
      { id: 'remote', name: T('Across the Table', 'Over de tafel'), desc: T('Win a duel on two devices.', 'Win een duel op twee toestellen.'), icon: 'medal', test: (e) => (e.mode === 'nearby' || e.mode === 'online') && e.win },
    ],

    mount(root, ctx) {
      const { h } = ctx;
      const net = ctx.net && (ctx.mode === 'nearby' || ctx.mode === 'online') ? ctx.net : null;
      const local = !net && ctx.mode === 'local' && ctx.players && ctx.players.length >= 2;
      const solo = !net && !local;
      const ai = solo ? AI[ctx.option('ai', 'normal')] || AI.normal : null;
      const me = App.profile.active();
      const names = local ? [ctx.players[0].name, ctx.players[1].name]
        : net ? [T('You', 'Jij'), ctx.session.opponent || T('Opponent', 'Tegenstander')]
        : [T('You', 'Jij'), 'Computer'];
      const FH = local ? 300 : 470;
      const LIVES_N = ctx.tune('lives'); // read once per mount (restart); the rest is read where it is used
      const CH = local ? FH * 2 : FH;

      const bar = ctx.bar([{ key: 'a', label: names[0], value: '♥'.repeat(LIVES_N), hl: true }, { key: 'b', label: names[1], value: '♥'.repeat(LIVES_N) }]);
      root.appendChild(bar);
      if (solo) root.appendChild(h('div', { class: 'g-row' }, ctx.optionSeg('ai', [['easy', T('Easy', 'Makkelijk')], ['normal', T('Normal', 'Normaal')], ['hard', T('Hard', 'Moeilijk')]], 'normal')));
      if (local) root.classList.add('bd-local');
      const { wrap, cv, g, pt } = ctx.canvas(W, CH);
      wrap.classList.add('bd-wrap');
      const touch = matchMedia('(pointer: coarse)').matches;
      root.appendChild(h('div', { class: 'bd-hint' }, local
        ? (touch ? T('Each player drags and taps on their own half', 'Ieder sleept en tikt op de eigen helft') : T('Bottom: arrows + up · top: A/D + W', 'Onder: pijltjes + omhoog · boven: A/D + W'))
        : touch ? T('Drag to move, tap to shoot', 'Sleep om te bewegen, tik om te schieten') : T('Arrow keys to move, Space to shoot', 'Pijltjes om te bewegen, spatie om te schieten')));

      /* ---------- colours ---------- */
      let pal = null, palTheme = null;
      const colors = () => {
        const t = document.documentElement.dataset.theme;
        if (t !== palTheme) {
          palTheme = t;
          pal = { ink: ctx.css('--ill-ink'), navy: ctx.css('--p-navy'), paper: ctx.css('--p-paper'), red: ctx.css('--p-red'), yellow: ctx.css('--p-yellow'), blue: ctx.css('--p-blue'), teal: ctx.css('--p-teal'), font: ctx.css('--font') };
        }
        return pal;
      };
      const pcol = (i, P) => (local && ctx.players[i].color) || (i === 0 ? (net && me.color) || P.yellow : P.blue);

      /* ---------- state ---------- */
      // a field is one screen: y = 0 is the edge towards the opponent, the ship sits at the bottom
      const mkField = () => ({ x: W / 2, px: W / 2, vx: 0, target: null, left: false, right: false, lives: LIVES_N, charge: ctx.tune('charges'), rc: 0, shots: [], flash: 0, downed: 0, fired: 0, aiT: 0, aiGoal: W / 2 });
      let fields, state, round = 0, count = 0, readyMe = false, readyThem = false, pending = null, lost = false;
      const oppLives = () => (net ? remoteLives : fields[1].lives);
      let remoteLives = LIVES_N;
      function reset() {
        fields = [mkField(), mkField()];
        remoteLives = LIVES_N;
        state = 'ready'; count = 0; readyMe = false; readyThem = false; lost = false;
        updateBar();
      }
      const hearts = (n) => (n > 0 ? '♥'.repeat(n) : '–');
      function updateBar() { bar.set('a', hearts(fields[0].lives)); bar.set('b', hearts(oppLives())); }

      /* ---------- overlay ---------- */
      const ov = h('div', { class: 'overlay' });
      const showOverlay = (title, text) => { ov.replaceChildren(h('div', null, h('h3', null, title), text ? h('p', null, text) : null)); if (!ov.parentNode) wrap.appendChild(ov); };
      function readyScreen() {
        if (net) showOverlay(T('Tap when ready', 'Tik als je klaar bent'), T('Lay the phones head to head. First to lose ' + LIVES_N + ' lives loses.', 'Leg de telefoons kop aan kop. Wie als eerste ' + LIVES_N + ' levens kwijt is, verliest.'));
        else showOverlay(T('Tap to start', 'Tik om te starten'), local ? T(names[0] + ' bottom, ' + names[1] + ' top', names[0] + ' onder, ' + names[1] + ' boven') : T('Hit the computer ' + LIVES_N + ' times', 'Raak de computer ' + LIVES_N + ' keer'));
      }
      ctx.on(ov, 'pointerup', (e) => { e.stopPropagation(); begin(); });
      function begin() {
        if (state === 'paused') { state = 'play'; ov.remove(); return; }
        if (state !== 'ready') return;
        ctx.sfx.tap();
        if (!net) return countdown();
        if (readyMe) return;
        readyMe = true;
        net.send({ t: 'ready', r: round });
        if (readyThem) countdown(); else showOverlay(T('Waiting…', 'Wachten…'), T('Waiting for ' + names[1], 'Wachten op ' + names[1]));
      }
      function countdown() { ov.remove(); state = 'count'; count = 3; ctx.tone(660, 0.06, 'sine', 0.05); }
      function pause() { if (!net && state === 'play') { state = 'paused'; showOverlay(T('Paused', 'Pauze'), T('Tap to continue', 'Tik om verder te gaan')); } }
      ctx.on(document, 'visibilitychange', () => { if (document.hidden) pause(); });
      ctx.on(window, 'blur', pause);

      /* ---------- network ---------- */
      if (net) {
        net._bd = {
          msg(m) {
            if (m.t === 'again') { if (m.r > round) rematch(m.r); return; }
            if (m.t === 'bye') { App.toast(names[1] + T(' has left the game', ' heeft het spel verlaten')); return; }
            if (m.r !== round) return; // a message from an older round
            if (m.t === 'ready') { readyThem = true; if (readyMe && state === 'ready') countdown(); }
            else if (m.t === 'shot' && state === 'play') arrive(fields[0], m.x, m.vx, m.v, 1);
            else if (m.t === 'hp') {
              remoteLives = Math.min(remoteLives, m.n);
              updateBar();
              if (m.n > 0) ctx.sfx.good();
              else if (state !== 'over') end(0);
            }
          },
          close() { if (state !== 'over') { App.toast(T('Connection lost', 'Verbinding verbroken')); state = 'over'; showOverlay(T('Connection lost', 'Verbinding verbroken'), T('The game has stopped.', 'Het spel is gestopt.')); } },
        };
        if (!net._bdBound) {
          net._bdBound = true;
          net.onMessage((m) => net._bd && net._bd.msg(m));
          net.onClose && net.onClose(() => net._bd && net._bd.close());
        }
        ctx.cleanup(() => { try { net.send({ t: 'bye' }); } catch {} net._bd = null; });
      }

      /* ---------- game ---------- */
      function arrive(f, x, vx, v, owner) {
        // a shot from the other screen: mirrored in x, now coming down
        f.shots.push({ x: Math.max(SHOT_R, Math.min(W - SHOT_R, W - x)), y: -SHOT_R, vx: -vx, vy: v * ARRIVE, own: false, owner });
      }
      function fire(i) {
        const f = fields[i];
        if (state !== 'play' || f.charge < 1) return;
        f.charge--; f.fired++;
        const mvx = ctx.tune('curve'), vx = Math.max(-mvx, Math.min(mvx, f.vx * 0.4));
        f.shots.push({ x: f.x, y: FH - SHIP_Y - SHIP_R, vx, vy: -ctx.tune('shotV'), own: true, owner: i });
        if (!(solo && i === 1)) ctx.tone(i === 0 ? 880 : 740, 0.04, 'square', 0.03);
      }
      function hit(i) {
        const f = fields[i];
        f.lives = Math.max(0, f.lives - 1);
        f.flash = 0.45;
        if (i === 0 || local) ctx.vibrate(30);
        if (net) net.send({ t: 'hp', n: f.lives, r: round });
        if (i === 0 && !local) ctx.sfx.bad(); else ctx.sfx.good();
        updateBar();
        if (f.lives === 0) end(1 - i);
      }
      function moveShip(f, dt) {
        const before = f.x;
        const sv = ctx.tune('shipV');
        if (f.target != null) { const d = f.target - f.x, m = sv * 1.6 * dt; f.x += Math.max(-m, Math.min(m, d)); }
        if (f.left) f.x -= sv * dt;
        if (f.right) f.x += sv * dt;
        f.x = Math.max(SHIP_R + 4, Math.min(W - SHIP_R - 4, f.x));
        const v = dt > 0 ? (f.x - before) / dt : 0;
        f.vx += (v - f.vx) * Math.min(1, dt * 14);
      }
      function aiThink(f, dt) {
        // dodge the most urgent incoming shot, otherwise line up with the player (mirrored)
        f.aiT -= dt;
        let threat = null, tt = Infinity;
        for (const s of f.shots) if (!s.own && s.vy > 0) { const t = (FH - SHIP_Y - s.y) / s.vy; if (t > 0 && t < tt) { tt = t; threat = s; } }
        if (f.aiT <= 0) {
          f.aiT = 0.18 + (1 - ai.react) * 0.4;
          const hunt = W - fields[0].x + (ctx.rng.next() - 0.5) * 2 * ai.err;
          f.aiGoal = hunt;
          if (threat && tt < 1.4) {
            let px = threat.x + threat.vx * tt;
            px = ((px % (2 * W)) + 2 * W) % (2 * W); if (px > W) px = 2 * W - px;
            if (Math.abs(px - f.x) < SHIP_R + SHOT_R + 14 && ctx.rng.next() < ai.dodge) {
              // shoot it down, or step aside
              if (f.charge >= 1 && Math.abs(threat.x - f.x) < 18 && ctx.rng.next() < ai.react) fire(1);
              else f.aiGoal = px < W / 2 ? px + 70 : px - 70;
            }
          }
          if (f.charge >= 1 && ctx.rng.next() < dt * 8 / ai.fire && Math.abs(f.x - hunt) < 40) fire(1);
          if (f.charge >= ctx.tune('charges') && ctx.rng.next() < 0.25) fire(1);
        }
        const d = f.aiGoal - f.x, m = ai.speed * dt;
        const before = f.x;
        f.x = Math.max(SHIP_R + 4, Math.min(W - SHIP_R - 4, f.x + Math.max(-m, Math.min(m, d))));
        f.vx += ((f.x - before) / dt - f.vx) * Math.min(1, dt * 14);
      }
      function stepField(i, dt) {
        const f = fields[i];
        if (solo && i === 1) aiThink(f, dt); else moveShip(f, dt);
        const nch = ctx.tune('charges'), rct = ctx.tune('recharge');
        if (f.charge > nch) f.charge = nch; // fewer charges set in the Sandbox
        if (f.charge < nch) { f.rc += dt; if (f.rc >= rct) { f.rc = 0; f.charge++; } } else f.rc = 0;
        f.flash = Math.max(0, f.flash - dt);
        // faster shots than standard move in smaller steps, so two shots can't pass through each other between frames
        const sv = ctx.tune('shotV'), n = sv <= SHOT_V ? 1 : Math.ceil(sv / 210);
        for (let k = 0; k < n && state === 'play'; k++) moveShots(f, i, dt / n, sv);
      }
      function moveShots(f, i, dt, sv) {
        const keep = [];
        for (const s of f.shots) {
          s.x += s.vx * dt; s.y += s.vy * dt;
          if (s.x < SHOT_R) { s.x = SHOT_R; s.vx = Math.abs(s.vx); }
          if (s.x > W - SHOT_R) { s.x = W - SHOT_R; s.vx = -Math.abs(s.vx); }
          if (s.dead) continue;
          if (s.own && s.y < -SHOT_R) {
            // leaves my screen: over to the other screen
            if (net) net.send({ t: 'shot', x: Math.round(s.x * 10) / 10, vx: Math.round(s.vx), v: sv, r: round });
            else arrive(fields[1 - i], s.x, s.vx, sv, i);
            continue;
          }
          if (!s.own) {
            const sy = FH - SHIP_Y;
            if (Math.abs(s.y - sy) < SHIP_R + SHOT_R - 3 && Math.abs(s.x - f.x) < SHIP_R + SHOT_R - 3) { hit(i); continue; }
            if (s.y > FH + SHOT_R) continue;
          }
          keep.push(s);
        }
        // own shots knock out incoming shots
        for (const a of keep) {
          if (!a.own || a.dead) continue;
          for (const b of keep) {
            if (b.own || b.dead) continue;
            const dx = a.x - b.x, dy = a.y - b.y;
            if (dx * dx + dy * dy < (SHOT_R * 2 + 2) ** 2) { a.dead = b.dead = true; f.downed++; if (!(solo && i === 1)) ctx.tone(330, 0.05, 'triangle', 0.04); break; }
          }
        }
        f.shots = keep.filter((s) => !s.dead);
      }
      function end(winner) {
        if (state === 'over') return;
        state = 'over';
        lost = winner !== 0;
        const f = fields[0];
        const data = { lives: f.lives, downed: f.downed, fired: f.fired };
        const stats = [[T('Shots fired', 'Schoten gelost'), f.fired], [T('Shot down', 'Neergeschoten'), f.downed]];
        const show = () => {
          pending = null;
          if (local) {
            const w = fields[winner];
            return ctx.finish({ win: true, winner, ranking: [winner, 1 - winner], points: [fields[0].lives, fields[1].lives], title: T(names[winner] + ' wins', names[winner] + ' wint'), text: T(w.lives + (w.lives === 1 ? ' life' : ' lives') + ' left.', 'Nog ' + w.lives + (w.lives === 1 ? ' leven' : ' levens') + ' over.'), stats: [[names[0], hearts(fields[0].lives)], [names[1], hearts(fields[1].lives)]], data });
          }
          const win = !lost;
          if (win) ctx.setStat('wins', ctx.stat('wins', 0) + 1);
          const o = { win, data, stats, title: win ? T('You won', 'Gewonnen') : T('You lost', 'Verloren'), text: win ? T('With ' + f.lives + (f.lives === 1 ? ' life' : ' lives') + ' to spare.', 'Met nog ' + f.lives + (f.lives === 1 ? ' leven' : ' levens') + ' over.') : T(names[1] + ' had ' + oppLives() + ' left.', names[1] + ' had er nog ' + oppLives() + ' over.') };
          if (net) Object.assign(o, { onAgain: () => { const r = round + 1; net.send({ t: 'again', r }); rematch(r); }, again: T('Another round', 'Nog een potje') });
          ctx.finish(o);
        };
        pending = ctx.timeout(show, 900);
        flushEnd = () => { if (pending) { clearTimeout(pending); show(); } };
      }
      let flushEnd = () => {};
      function rematch(r) {
        flushEnd();
        document.querySelectorAll('.modal-bg').forEach((m) => m.remove());
        ctx.finishedReset && ctx.finishedReset();
        round = r;
        reset();
        readyScreen();
      }

      /* ---------- input ---------- */
      // pointer → field and position in that field's coordinates
      const toField = (e) => {
        const p = pt(e);
        if (!local) return { i: 0, x: p.x };
        return p.y >= FH ? { i: 0, x: p.x } : { i: 1, x: W - p.x };
      };
      const ptrs = new Map();
      ctx.on(cv, 'pointerdown', (e) => {
        if (state === 'ready' || state === 'paused') return begin();
        const f = toField(e);
        if (solo && f.i === 1) return;
        ptrs.set(e.pointerId, { i: f.i, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false });
        try { cv.setPointerCapture(e.pointerId); } catch (_) {}
        e.preventDefault();
      });
      ctx.on(cv, 'pointermove', (e) => {
        const p = ptrs.get(e.pointerId);
        if (!p) return;
        if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 10) p.moved = true;
        if (p.moved) fields[p.i].target = toField(e).x;
      });
      const up = (e) => {
        const p = ptrs.get(e.pointerId);
        if (!p) return;
        ptrs.delete(e.pointerId);
        if (!p.moved && performance.now() - p.t < 350) fire(p.i);
        fields[p.i].target = null;
      };
      ctx.on(cv, 'pointerup', up);
      ctx.on(cv, 'pointercancel', (e) => { const p = ptrs.get(e.pointerId); if (p) fields[p.i].target = null; ptrs.delete(e.pointerId); });
      const keymap = (k) => {
        const two = local ? 1 : 0;
        return { ArrowLeft: [0, 'left'], ArrowRight: [0, 'right'], a: [two, 'left'], A: [two, 'left'], d: [two, 'right'], D: [two, 'right'] }[k];
      };
      ctx.keys((e) => {
        if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          e.preventDefault();
          if (state === 'ready' || state === 'paused') return begin();
          if (e.repeat) return;
          fire(local && (e.key === 'w' || e.key === 'W') ? 1 : 0);
          return;
        }
        if (e.key === 'p' || e.key === 'P') { e.preventDefault(); pause(); return; }
        // Escape pauses a running round; otherwise (or on two devices, which never pause) it opens the game menu
        if (e.key === 'Escape' && !net && state === 'play') { e.preventDefault(); pause(); return; }
        const m = keymap(e.key);
        if (m) { e.preventDefault(); if (solo && m[0] === 1) return; fields[m[0]][m[1]] = true; fields[m[0]].target = null; }
      });
      ctx.on(window, 'keyup', (e) => { const m = keymap(e.key); if (m && fields[m[0]]) fields[m[0]][m[1]] = false; });

      /* ---------- drawing ---------- */
      function drawField(i, P) {
        const f = fields[i];
        // background with a faint lane grid
        g.fillStyle = P.navy; g.fillRect(0, 0, W, FH);
        g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1;
        for (let x = 40; x < W; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, FH); g.stroke(); }
        // portal edge towards the opponent
        const grd = g.createLinearGradient(0, 0, 0, 26);
        grd.addColorStop(0, 'rgba(255,255,255,.22)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grd; g.fillRect(0, 0, W, 26);
        if (f.flash > 0) { g.fillStyle = `rgba(214,69,61,${f.flash * 0.6})`; g.fillRect(0, 0, W, FH); }
        // shots
        for (const s of f.shots) {
          const col = s.own ? pcol(i, P) : pcol(1 - i, P);
          g.fillStyle = col; g.globalAlpha = 0.25;
          g.beginPath(); g.arc(s.x - s.vx * 0.03, s.y - s.vy * 0.03, SHOT_R, 0, Math.PI * 2); g.fill();
          g.globalAlpha = 1;
          g.beginPath(); g.arc(s.x, s.y, SHOT_R, 0, Math.PI * 2); g.fill();
          g.strokeStyle = P.ink; g.lineWidth = 2; g.stroke();
        }
        // ship: a small cannon on a base
        const x = f.x, y = FH - SHIP_Y;
        g.lineWidth = 2; g.strokeStyle = P.ink; g.fillStyle = pcol(i, P);
        g.beginPath(); g.moveTo(x - SHIP_R, y + 12); g.lineTo(x + SHIP_R, y + 12); g.lineTo(x + 9, y - 6); g.lineTo(x - 9, y - 6); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = P.paper; g.beginPath(); g.rect(x - 4, y - SHIP_R - 2, 8, 14); g.fill(); g.stroke();
        // charges under the ship
        const nch = ctx.tune('charges');
        for (let k = 0; k < nch; k++) {
          const full = k < f.charge, part = k === Math.floor(f.charge) ? Math.min(1, f.rc / ctx.tune('recharge')) : 0;
          const bx = x + 2 - 7 * nch + k * 14, by = y + 18; // centred: x - 19 for three
          g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(bx, by, 10, 5);
          g.fillStyle = pcol(i, P); g.fillRect(bx, by, 10 * (full ? 1 : part), 5);
        }
        // lives in the corner
        g.fillStyle = P.paper; g.font = '600 14px ' + P.font; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
        g.fillText('♥ ' + f.lives, 10, FH - 10);
        if (!local) { g.textAlign = 'right'; g.fillStyle = 'rgba(255,255,255,.6)'; g.fillText(names[1] + ' ♥ ' + oppLives(), W - 10, 20); }
      }
      function draw() {
        const P = colors();
        g.clearRect(0, 0, W, CH);
        if (local) {
          g.save(); g.translate(W, FH); g.rotate(Math.PI); drawField(1, P); g.restore();
          g.save(); g.translate(0, FH); drawField(0, P); g.restore();
          g.strokeStyle = P.paper; g.lineWidth = 2; g.setLineDash([6, 6]);
          g.beginPath(); g.moveTo(0, FH); g.lineTo(W, FH); g.stroke(); g.setLineDash([]);
        } else drawField(0, P);
        if (state === 'count') {
          g.fillStyle = P.paper; g.font = '700 64px ' + P.font; g.textAlign = 'center'; g.textBaseline = 'middle';
          const n = String(Math.ceil(count));
          if (local) { g.save(); g.translate(W / 2, FH * 0.5); g.rotate(Math.PI); g.fillText(n, 0, 0); g.restore(); g.fillText(n, W / 2, FH * 1.5); }
          else g.fillText(n, W / 2, FH / 2);
        }
      }

      ctx.loop((dt) => {
        if (document.querySelector('.modal-bg')) pause(); // the help or the settings are open (touch has no pause key)
        if (state === 'count') {
          const before = Math.ceil(count);
          count -= dt;
          if (count <= 0) { state = 'play'; ctx.tone(990, 0.08, 'sine', 0.05); }
          else if (Math.ceil(count) !== before) ctx.tone(660, 0.06, 'sine', 0.05);
        }
        if (state === 'play') {
          stepField(0, dt);
          if (!net && state === 'play') stepField(1, dt);
        }
        draw();
      });

      // test hooks: state of this round (read only) and a direct shot
      cv.bd = { get fields() { return fields; }, get state() { return state; }, get round() { return round; }, fire, get remoteLives() { return remoteLives; } };
      reset();
      readyScreen();
    },
  });
})(window.App);
