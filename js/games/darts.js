/* Darts: aim with a wobbling sight, release to throw. 301, 501 or Around the clock.
   Modes: practice (as few darts as possible, daily and duels), against the computer,
   1 to 4 players taking turns on one device, and 2 players on two devices (Nearby/Online):
   the throwing device works out where a dart lands and sends only small events
   ({ t: 'throw', x, y } normalised, 'turn', 'again', 'bye', each with a round number). */
(function (App) {
  'use strict';
  const T = App.T;
  const W = 360, H = 400, CX = 180, CY = 196, R = 150;
  const MM = R / 170; // board drawn in millimetres: double ring ends at 170 mm
  const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  const RINGS = { bull: 6.35, outer: 15.9, tIn: 99, tOut: 107, dIn: 162, dOut: 170 };
  const AIM = { easy: { amp: 5, spread: 3 }, normal: { amp: 10, spread: 6 }, hard: { amp: 17, spread: 10 } }; // mm
  const COLORS = ['#D6453D', '#3A78C9', '#4E9F5E', '#EE8E33'];
  const MAX_DARTS = 99;
  const AI_SPREAD = { easy: 30, normal: 17, hard: 9 }; // mm, standard deviation of the computer's throws
  const pct = (d) => (v) => Math.round((v / d) * 100) + '%';
  /* Sandbox values (docs/game-contract.md): multipliers on the chosen Aim and computer level, read on every frame or throw.
     Rounds on two devices always use the defaults (ctx.tune gives them outside the Sandbox), so both devices score alike. */
  const TUNE = [
    { key: 'wobble', name: T('Wobble', 'Wiebelen'), desc: T('How far the sight sways while you aim.', 'Hoe ver het vizier heen en weer gaat terwijl je mikt.'), min: 0, max: 3, step: 0.05, def: 1, fmt: pct(1) },
    { key: 'tire', name: T('Tiring arm', 'Moe wordende arm'), desc: T('How much more it wobbles when you hold on longer.', 'Hoeveel meer het wiebelt als je langer vasthoudt.'), min: 0, max: 3, step: 0.05, def: 0.9, fmt: pct(0.9) },
    { key: 'scatter', name: T('Scatter', 'Spreiding'), desc: T('How far a dart may land from the sight.', 'Hoe ver een pijl naast het vizier mag landen.'), min: 0, max: 3, step: 0.05, def: 1, fmt: pct(1) },
    { key: 'aiAim', name: T("Computer's scatter", 'Spreiding van de computer'), desc: T('Lower: the computer throws more precisely.', 'Lager: de computer gooit preciezer.'), min: 0.1, max: 3, step: 0.05, def: 1, fmt: pct(1) },
    { key: 'darts', name: T('Darts in Practice', 'Pijlen bij Oefenen'), desc: T('After this many darts a practice game stops.', 'Na zoveel pijlen stopt een oefenpotje.'), min: 10, max: MAX_DARTS, step: 1, def: MAX_DARTS },
  ];

  /** Where a dart lands: { n, mult, pts, label } (n 25 = bull). x, y in canvas units. */
  function hitAt(x, y) {
    const dx = x - CX, dy = y - CY;
    const r = Math.sqrt(dx * dx + dy * dy) / MM;
    if (r <= RINGS.bull) return { n: 25, mult: 2, pts: 50, label: 'Bull' };
    if (r <= RINGS.outer) return { n: 25, mult: 1, pts: 25, label: '25' };
    if (r > RINGS.dOut) return { n: 0, mult: 0, pts: 0, label: T('Miss', 'Mis') };
    const a = (Math.atan2(dx, -dy) * 180) / Math.PI;
    const n = ORDER[Math.floor((((a + 9) % 360) + 360) % 360 / 18)];
    const mult = r >= RINGS.tIn && r <= RINGS.tOut ? 3 : r >= RINGS.dIn ? 2 : 1;
    return { n, mult, pts: n * mult, label: (mult === 3 ? 'T' : mult === 2 ? 'D' : '') + n };
  }

  /* ---------- rules (also used by the tests: App.dartsRules) ---------- */
  const TARGETS = [{ n: 25, mult: 1, pts: 25 }, { n: 25, mult: 2, pts: 50 }];
  for (let n = 1; n <= 20; n++) for (let m = 1; m <= 3; m++) TARGETS.push({ n, mult: m, pts: n * m });
  /** How hard a target is to hit: big single areas first, the bullseye last. */
  const EASE = (t) => (t.n === 25 ? (t.mult === 2 ? 4 : 2) : [0, 0, 1, 3][t.mult]);
  /** Point to aim at for a target { n, mult }: the middle of its segment and ring. */
  function aimPoint(t) {
    if (t.n === 25) return { x: CX, y: CY - (t.mult === 2 ? 0 : 11) * MM };
    const r = t.mult === 3 ? 103 : t.mult === 2 ? 166 : 135;
    const a = (ORDER.indexOf(t.n) * 18 * Math.PI) / 180;
    return { x: CX + Math.sin(a) * r * MM, y: CY - Math.cos(a) * r * MM };
  }
  /** The computer's choice: T20 to score, then set up and take a checkout (with double out on a double). */
  const GOOD_LEAVE = [32, 40, 16, 36, 24, 20, 8, 12, 28, 4, 2];
  function aiTarget(left, target, clock, dbl) {
    if (clock) return target > 20 ? { n: 25, mult: 1, pts: 25 } : { n: target, mult: 1, pts: target };
    const closes = (t, rest) => (dbl ? t.mult === 2 && t.pts === rest : t.pts === rest);
    const one = TARGETS.filter((t) => closes(t, left)).sort((a, b) => EASE(a) - EASE(b) || b.pts - a.pts);
    if (one.length) return one[0];
    if (left <= 110) {
      const leaveScore = (rest) => {
        if (dbl) { const k = GOOD_LEAVE.indexOf(rest); return k >= 0 ? k : rest === 50 ? 12 : rest % 2 === 0 && rest <= 40 ? 13 : -1; }
        return rest >= 1 && rest <= 20 ? 0 : rest === 25 ? 2 : rest <= 40 && rest % 2 === 0 ? 3 : -1;
      };
      let best = null, bv = Infinity;
      for (const t of TARGETS) {
        const rest = left - t.pts;
        if (rest < 2 && dbl) continue;
        if (rest < 1) continue;
        const s = leaveScore(rest);
        if (s < 0) continue;
        const v = s + EASE(t) * 4;
        if (v < bv) { bv = v; best = t; }
      }
      if (best) return best;
    }
    if (left > 60 + (dbl ? 1 : 0)) return { n: 20, mult: 3, pts: 60 };
    const n = Math.max(1, Math.min(20, left - (dbl ? 2 : 1)));
    return { n, mult: 1, pts: n };
  }
  App.dartsRules = { W, H, hitAt, aimPoint, aiTarget };

  const css = `
  .dt-wrap { max-width: 440px; }
  .dt-wrap canvas { cursor: crosshair; }
  .dt-players { display: flex; gap: 6px; width: 100%; max-width: 440px; flex-wrap: wrap; justify-content: center; }
  .dt-p { flex: 1 1 0; min-width: 72px; display: flex; flex-direction: column; align-items: center; padding: 6px 8px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); font-size: 12px; color: var(--muted); }
  .dt-p b { font-size: 18px; color: var(--ink); font-variant-numeric: tabular-nums; }
  .dt-p span { display: flex; align-items: center; gap: 5px; max-width: 100%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .dt-p i { width: 9px; height: 9px; border-radius: 50%; flex: none; }
  .dt-p.on { border-color: var(--ink); box-shadow: 0 0 0 1px var(--ink); }
  .dt-throws { display: flex; gap: 6px; justify-content: center; min-height: 30px; }
  .dt-throws span { display: grid; place-items: center; min-width: 56px; height: 32px; padding: 0 10px; border-radius: 10px; border: 2px dashed var(--line-2); color: var(--muted); font: 800 14px var(--round, inherit); font-variant-numeric: tabular-nums; }
  .dt-throws span.done { border: 2px solid var(--edge); background: var(--surface); color: var(--ink); box-shadow: 0 2px 0 var(--edge); }
  .dt-setup { width: 100%; max-width: 440px; display: flex; flex-direction: column; gap: 12px; align-items: center; }
  `;

  App.register({
    id: 'darts',
    by: 'IAMichan', added: '2026-12-07',
    changes: [{ by: 'IAMichan', date: '2026-12-09', what: T('Play with the keyboard or a game controller; the help lists the controls.', 'Speel met toetsenbord of gamecontroller; de uitleg noemt de besturing.') },
      { by: 'IAMichan', date: '2026-12-09', what: T('Sandbox: play with the wobble, the scatter, the computer\'s aim and the number of darts.', 'Zandbak: speel met het wiebelen, de spreiding, het mikken van de computer en het aantal pijlen.') }],
    tune: TUNE,
    name: T('Darts', 'Darts'),
    cat: 'arcade',
    desc: T('Steady hand, sharp aim. Play 301, 501 or Around the clock, against the computer, together or online.', 'Vaste hand, scherp mikken. Speel 301, 501 of de klok rond, tegen de computer, samen of online.'),
    tags: 'darts 301 501 around the clock pub dartbord',
    icon: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/><path d="M14 10l6.5-6.5M18 3.5h2.5V6"/>',
    art: '<rect x="1" y="1" width="46" height="46" rx="11" fill="#D6453D" stroke="#231F2A" stroke-width="2"/><path d="M12 2h21L2 33V12A10 10 0 0 1 12 2z" fill="rgba(255,255,255,.12)"/>' +
      '<ellipse cx="22" cy="41" rx="13" ry="2.6" fill="rgba(35,31,42,.24)"/>' +
      '<circle cx="22" cy="23" r="15" fill="#231F2A" stroke="#231F2A" stroke-width="2"/><circle cx="22" cy="23" r="12.5" fill="#F6EBD3"/>' +
      '<path d="M22 23V10.5A12.5 12.5 0 0 1 32.8 16.8zM22 23L34.5 23A12.5 12.5 0 0 1 28.3 33.8zM22 23L15.7 33.8A12.5 12.5 0 0 1 9.5 23zM22 23L11.2 16.8A12.5 12.5 0 0 1 22 10.5z" fill="#231F2A"/>' +
      '<circle cx="22" cy="23" r="12.5" fill="none" stroke="#4E9F5E" stroke-width="2"/><circle cx="22" cy="23" r="7.5" fill="none" stroke="#D6453D" stroke-width="1.8"/>' +
      '<circle cx="22" cy="23" r="2.6" fill="#D6453D" stroke="#231F2A" stroke-width="1.2"/>' +
      '<path d="M23 22l13-13" stroke="#231F2A" stroke-width="3.2" stroke-linecap="round"/><path d="M23 22l13-13" stroke="#F2C641" stroke-width="1.4" stroke-linecap="round"/>' +
      '<path d="M34 7l5-1-1 5-3 1z" fill="#3A78C9" stroke="#231F2A" stroke-width="1.5" stroke-linejoin="round"/>',
    controls: [
      { keys: 'Arrows', pad: 'dpad', do: T('Aim (Shift: bigger steps)', 'Richten (Shift: grotere stappen)') },
      { keys: ['Space', 'Enter'], pad: 'A', do: T('Aim, then throw', 'Richten, dan gooien') },
    ],
    help: T(`<p>Press and hold on the board: a sight appears and starts to wobble. Steer it to where you want to hit and let go to throw. The longer you hold, the more it wobbles.</p>
      <ul><li><b>301 / 501</b>: count down to exactly 0. Going below 0 (or to 1 with <b>Double out</b>) is a bust: your turn ends and its score doesn't count.</li>
      <li><b>Around the clock</b>: hit 1, 2, 3 … up to 20 and finish on the bull. Doubles and trebles of the right number count too.</li>
      <li>Treble ring = 3×, double ring (outer) = 2×, outer bull 25, bullseye 50.</li>
      <li>Keyboard: arrow keys to aim, space to throw.</li></ul>
      <p><b>Practice</b>: finish in as few darts as possible. <b>Vs computer</b>: take turns of 3 darts against an easy, normal or hard computer. <b>Together</b> on one device (up to 4) or on two devices via Nearby or Online: each player throws 3 darts per turn, first one out wins.</p>`,
    `<p>Houd je vinger of muis op het bord: er verschijnt een vizier dat gaat wiebelen. Stuur het naar waar je wilt raken en laat los om te gooien. Hoe langer je vasthoudt, hoe meer het wiebelt.</p>
      <ul><li><b>301 / 501</b>: tel af tot precies 0. Onder 0 (of op 1 met <b>Dubbel uit</b>) is bust: je beurt stopt en telt niet mee.</li>
      <li><b>Klok rond</b>: raak 1, 2, 3 … tot 20 en eindig op de bull. Dubbel en triple van het goede getal tellen ook.</li>
      <li>Triple-ring = 3×, dubbelring (buitenste) = 2×, buitenbull 25, roos 50.</li>
      <li>Toetsenbord: pijltjes om te mikken, spatie om te gooien.</li></ul>
      <p><b>Oefenen</b>: gooi uit in zo weinig mogelijk pijlen. <b>Tegen de computer</b>: om de beurt 3 pijlen tegen een makkelijke, normale of moeilijke computer. <b>Samen</b> op één toestel (tot 4) of op twee toestellen via Dichtbij of Online: iedereen gooit 3 pijlen per beurt, wie het eerst uit is, wint.</p>`),
    score: { unit: 'moves', better: 'min' },
    daily: true,
    players: { min: 1, max: 4 },
    computer: true,
    achievements: [
      { id: 'bullseye', name: T('Bullseye', 'In de roos'), desc: T('Hit the bullseye.', 'Raak de roos.'), icon: 'starFill', test: (e) => e.data && e.data.bulls > 0 },
      { id: 'ton', name: T('Ton', 'Honderd'), desc: T('Score 100 or more in one turn.', 'Gooi 100 of meer in één beurt.'), icon: 'flame', test: (e) => e.data && e.data.maxTurn >= 100 },
      { id: 'max', name: T('Maximum', 'Maximum'), desc: T('Score 180 in one turn.', 'Gooi 180 in één beurt.'), icon: 'crown', test: (e) => e.data && e.data.maxTurn >= 180 },
      { id: 'quick301', name: T('Quick Finish', 'Snel uit'), desc: T('Finish 301 solo in 15 darts or fewer.', 'Gooi 301 alleen uit in 15 pijlen of minder.'), icon: 'bolt', test: (e) => e.mode !== 'local' && e.win && e.score != null && e.options && e.options.var === '301' && e.score <= 15 },
      { id: 'clock', name: T('Clockwork', 'Als een klok'), desc: T('Go around the clock solo in 40 darts or fewer.', 'Ga alleen de klok rond in 40 pijlen of minder.'), icon: 'clock', test: (e) => e.mode !== 'local' && e.win && e.score != null && e.options && e.options.var === 'clock' && e.score <= 40 },
      { id: 'pro', name: T('Pub Champion', 'Kroegkampioen'), desc: T('Beat the computer on Hard.', 'Versla de computer op Moeilijk.'), icon: 'trophy', test: (e) => e.mode === 'solo' && e.win && e.data && e.data.vs === 'ai' && e.options && e.options.ai === 'hard' },
      { id: 'remote', name: T('Across the Room', 'Door de kamer'), desc: T('Win a match on two devices.', 'Win een potje op twee toestellen.'), icon: 'medal', test: (e) => (e.mode === 'nearby' || e.mode === 'online') && e.win },
    ],
    css,

    mount(root, ctx) {
      const { h } = ctx;
      const net = ctx.net && (ctx.mode === 'nearby' || ctx.mode === 'online') ? ctx.net : null;
      const local = !net && ctx.mode === 'local' && ctx.players && ctx.players.length >= 2;
      const me = App.profile.active();
      // on two devices the host's options count; without them both use the defaults
      const opt = (k, d) => (net && !ctx.locked ? d : ctx.option(k, d));
      const vsAi = !net && !local && ctx.option('play', 'practice') === 'ai';
      const aiLevel = vsAi ? ctx.option('ai', 'normal') : null;
      const variant = opt('var', '301');
      const clock = variant === 'clock';
      const dbl = !clock && opt('out', 'single') === 'double';
      const aim = AIM[opt('aim', 'normal')] || AIM.normal;
      const START = variant === '501' ? 501 : 301;
      const myIdx = net && !ctx.session.host ? 1 : 0;

      let players;
      if (local) players = ctx.players.slice(0, 4).map((p, i) => ({ name: p.name, avatar: p.avatar, color: p.color || COLORS[i] }));
      else if (net) {
        const mine = { name: me.name || T('You', 'Jij'), avatar: me.avatar, color: COLORS[0] };
        const theirs = { name: ctx.session.opponent || T('Opponent', 'Tegenstander'), avatar: ctx.session.opponentAvatar, color: COLORS[1], remote: true };
        players = myIdx === 0 ? [mine, theirs] : [theirs, mine];
      } else if (vsAi) players = [{ name: T('You', 'Jij'), avatar: me.avatar, color: COLORS[0] }, { name: 'Computer', avatar: '🤖', color: COLORS[1], ai: true }];
      else players = [{ name: T('You', 'Jij'), color: COLORS[0] }];
      const N = players.length;
      const isMine = (i) => !players[i].ai && !players[i].remote;

      /* ---------- UI ---------- */
      if (!net) {
        const segs = [];
        if (!local && !ctx.locked) segs.push(ctx.optionSeg('play', [['practice', T('Practice', 'Oefenen')], ['ai', T('Vs computer', 'Tegen de computer')]], 'practice'));
        if (vsAi) segs.push(ctx.optionSeg('ai', [['easy', T('Easy', 'Makkelijk')], ['normal', T('Normal', 'Normaal')], ['hard', T('Hard', 'Moeilijk')]], 'normal'));
        segs.push(ctx.optionSeg('var', [['301', '301'], ['501', '501'], ['clock', T('Around the clock', 'Klok rond')]], '301'));
        if (!clock) segs.push(ctx.optionSeg('out', [['single', T('Any out', 'Vrij uit')], ['double', T('Double out', 'Dubbel uit')]], 'single'));
        segs.push(ctx.optionSeg('aim', [['easy', T('Steady', 'Rustig')], ['normal', T('Normal', 'Normaal')], ['hard', T('Shaky', 'Wiebelig')]], 'normal'));
        root.appendChild(h('div', { class: 'g-row' }, segs));
      }
      const chips = h('div', { class: 'dt-players' });
      const bar = ctx.bar([
        { key: 'left', label: clock ? T('Target', 'Doel') : T('Left', 'Over'), value: clock ? 1 : START, hl: true },
        { key: 'turn', label: T('This turn', 'Deze beurt'), value: 0 },
        { key: 'darts', label: T('Darts', 'Pijlen'), value: 0 },
      ]);
      root.appendChild(N > 1 ? chips : bar);
      const throwsEl = h('div', { class: 'dt-throws' });
      root.appendChild(throwsEl);
      const { wrap, cv, g, pt } = ctx.canvas(W, H);
      wrap.classList.add('dt-wrap');
      const msg = h('p', { class: 'g-msg' });
      root.appendChild(msg);
      const ov = h('div', { class: 'overlay' });
      const showOverlay = (title, text) => { ov.replaceChildren(h('div', null, h('h3', null, title), text ? h('p', null, text) : null)); if (!ov.parentNode) wrap.appendChild(ov); };

      /* ---------- state ---------- */
      let st, cur, turnStart, turnThrows, marks, over, busy, bulls, maxTurn, round = 0, pendingTurn = false, aiPending = false;
      const incoming = [];
      let aiming = false, aimT = 0, base = { x: CX, y: CY - 40 }, offY = 0, kb = false;
      let ph = [ctx.rng.next() * 6.28, ctx.rng.next() * 6.28];
      let flying = null, popup = null, launched = 0;
      function reset(starter) {
        st = players.map(() => ({ left: START, target: 1, darts: 0 }));
        cur = starter; turnStart = START; turnThrows = []; marks = []; over = false; busy = false;
        bulls = 0; maxTurn = 0; pendingTurn = false; aiPending = false; incoming.length = 0;
        flying = null; popup = null; aiming = false;
        ov.remove();
        renderUI();
        maybeAi();
      }

      const targetText = (s) => (s.target > 20 ? 'Bull' : String(s.target));
      function renderUI() {
        const s = st[cur];
        if (N > 1) {
          chips.replaceChildren(...players.map((p, i) => h('div', { class: 'dt-p' + (i === cur && !over ? ' on' : '') },
            h('span', null, h('i', { style: { background: p.color } }), p.avatar ? App.profile.who(p) : p.name),
            h('b', null, clock ? targetText(st[i]) : st[i].left))));
        } else {
          bar.set('left', clock ? targetText(s) : s.left);
          bar.set('turn', turnThrows.reduce((a, t) => a + t.pts, 0));
          bar.set('darts', s.darts);
        }
        throwsEl.replaceChildren(...[0, 1, 2].map((k) => h('span', { class: turnThrows[k] ? 'done' : '' }, turnThrows[k] ? turnThrows[k].label : '·')));
        if (over) return;
        msg.replaceChildren();
        if (!isMine(cur)) msg.append(players[cur].name + T(' is throwing…', ' gooit…'));
        else msg.append(N > 1 ? players[cur].name + ': ' : '', clock ? T('aim for ', 'mik op ') : T('to go ', 'nog '), h('b', null, clock ? targetText(s) : String(s.left)));
      }

      /* ---------- aiming ---------- */
      const canThrow = () => !over && !busy && isMine(cur);
      const amp = () => aim.amp * ctx.tune('wobble') * MM * (1 + Math.max(0, aimT - 1.4) * ctx.tune('tire'));
      const sight = () => ({
        x: base.x + amp() * Math.sin(aimT * 2.3 + ph[0]) + amp() * 0.4 * Math.sin(aimT * 5.1 + ph[1]),
        y: base.y + offY + amp() * Math.sin(aimT * 1.7 + ph[1]) + amp() * 0.4 * Math.cos(aimT * 4.3 + ph[0]),
      });
      const clampBase = () => { base.x = Math.max(4, Math.min(W - 4, base.x)); base.y = Math.max(4 - offY, Math.min(H - 4 - offY, base.y)); };

      ctx.on(cv, 'pointerdown', (e) => {
        if (!canThrow()) return;
        e.preventDefault();
        try { cv.setPointerCapture(e.pointerId); } catch (_) {}
        kb = false; aiming = true; aimT = 0;
        offY = e.pointerType === 'touch' ? -48 : 0; // keep the sight visible above the finger
        base = pt(e); clampBase();
      });
      ctx.on(cv, 'pointermove', (e) => { if (aiming && !kb) { base = pt(e); clampBase(); } });
      ctx.on(cv, 'pointerup', () => { if (aiming && !kb) release(); });
      ctx.on(cv, 'pointercancel', () => { aiming = false; });
      ctx.keys((e) => {
        if (!canThrow()) return;
        const step = e.shiftKey ? 12 : 5;
        const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        if (mv) {
          e.preventDefault();
          if (!aiming || !kb) { kb = true; aiming = true; aimT = 0; offY = 0; }
          base.x += mv[0]; base.y += mv[1]; clampBase();
        } else if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          if (!aiming) { kb = true; aiming = true; aimT = 0; offY = 0; return; }
          release();
        }
      });

      function release() {
        aiming = false;
        if (!canThrow()) return;
        const s = sight();
        // a little scatter on every throw (seeded, so daily and duels stay fair)
        const sp = aim.spread * ctx.tune('scatter') * MM, a = ctx.rng.next() * Math.PI * 2, d = Math.sqrt(ctx.rng.next()) * sp;
        ph = [ctx.rng.next() * 6.28, ctx.rng.next() * 6.28];
        launch({ x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d }, true);
      }
      /** A dart on its way. Positions are rounded to what goes over the network, so both devices score the same. */
      function launch(to, mine) {
        const nx = Math.round((to.x / W) * 1e4) / 1e4, ny = Math.round((to.y / H) * 1e4) / 1e4;
        busy = true;
        flying = { from: { x: nx * W + 30, y: H + 30 }, to: { x: nx * W, y: ny * H }, t: 0 };
        // for the tests, right away instead of on the next frame: darts thrown on this board, and no throwing now
        // (on a slow machine a dart can land within one frame, so "ready" would never be seen going down)
        wrap.dataset.thrown = String(++launched);
        wrap.dataset.ready = '0';
        if (mine && net) net.send({ t: 'throw', x: nx, y: ny, p: cur, r: round });
        ctx.sfx.tap();
      }

      /* ---------- computer ---------- */
      const gauss = () => Math.sqrt(-2 * Math.log(1 - ctx.rng.next() * 0.999999)) * Math.cos(2 * Math.PI * ctx.rng.next());
      function maybeAi() {
        if (over || busy || aiPending || !players[cur].ai) return;
        aiPending = true;
        ctx.timeout(() => {
          aiPending = false;
          if (over || busy || !players[cur].ai) return;
          const s = st[cur];
          const p = aimPoint(aiTarget(s.left, s.target, clock, dbl));
          const sig = AI_SPREAD[aiLevel] * ctx.tune('aiAim') * MM;
          launch({ x: p.x + gauss() * sig, y: p.y + gauss() * sig }, false);
        }, turnThrows.length ? 650 : 1000);
      }

      /* ---------- scoring ---------- */
      function land(to) {
        const hit = hitAt(to.x, to.y);
        const s = st[cur];
        marks.push({ x: to.x, y: to.y, color: players[cur].color });
        if (isMine(cur)) { if (ctx.vibrate) ctx.vibrate(12); if (hit.pts === 50) bulls++; }
        s.darts++;
        let note = hit.label + (hit.pts ? ' · ' + hit.pts : ''), bust = false, out = false;
        if (clock) {
          const want = s.target > 20 ? 25 : s.target;
          if (hit.n === want) { s.target++; ctx.sfx.good(); if (s.target > 21) out = true; } else if (!hit.pts) ctx.sfx.bad();
          turnThrows.push({ label: hit.label, pts: hit.n === want ? 1 : 0 });
        } else {
          const rest = s.left - hit.pts;
          turnThrows.push(hit);
          if (rest < 0 || (dbl && rest === 1) || (dbl && rest === 0 && hit.mult !== 2)) { bust = true; s.left = turnStart; note = T('Bust!', 'Bust!'); ctx.sfx.bad(); }
          else { s.left = rest; if (rest === 0) out = true; if (hit.pts) ctx.sfx.good(); }
          if (isMine(cur) && !bust) maxTurn = Math.max(maxTurn, turnThrows.reduce((a, t) => a + t.pts, 0));
        }
        popup = { x: to.x, y: to.y, text: note, t: 0 };
        renderUI();
        if (out) { over = true; return ctx.timeout(() => end(cur), 700); }
        if (N === 1 && s.darts >= ctx.tune('darts')) { over = true; return ctx.timeout(() => end(-1), 700); }
        if (bust || turnThrows.length >= 3) {
          // on two devices the thrower's device passes the turn ('turn'); the other one waits for it
          if (net && !isMine(cur)) { if (pendingTurn) { pendingTurn = false; nextTurn(); } return; }
          return ctx.timeout(() => { if (!over) nextTurn(); }, 900);
        }
        busy = false;
        nextIncoming();
        maybeAi();
      }

      function nextTurn() {
        const was = cur;
        cur = (cur + 1) % N;
        turnThrows = []; marks = []; turnStart = st[cur].left; busy = false;
        if (net && isMine(was)) net.send({ t: 'turn', p: cur, r: round });
        if (N > 1 && isMine(cur) && !(vsAi || net)) ctx.toast(players[cur].name + T(', your turn', ', jouw beurt'));
        else if ((vsAi || net) && isMine(cur)) ctx.toast(T('Your turn', 'Jouw beurt'));
        renderUI();
        nextIncoming();
        maybeAi();
      }

      function end(w) {
        over = true; busy = true; aiming = false;
        renderUI();
        msg.replaceChildren(w >= 0 ? T(players[w].name + ' wins', players[w].name + ' wint') : T('Out of darts', 'Pijlen op'));
        const mine = st[myIdx];
        const data = { bulls, maxTurn, n: N, vs: net ? 'net' : vsAi ? 'ai' : local ? 'local' : 'practice' };
        const left = (i) => (clock ? T('at ', 'bij ') + targetText(st[i]) : st[i].left + T(' left', ' over'));
        if (N === 1) {
          const win = w === 0;
          return ctx.finish({
            win, score: mine.darts, data,
            title: win ? T('Game shot!', 'Uitgegooid!') : T('Out of darts', 'Pijlen op'),
            text: win ? T('Finished in ' + mine.darts + ' darts.', 'Uit in ' + mine.darts + ' pijlen.') : T('You used ' + mine.darts + ' darts.', 'Je gebruikte ' + mine.darts + ' pijlen.'),
            stats: [[T('Darts', 'Pijlen'), mine.darts], [T('Best turn', 'Beste beurt'), clock ? '–' : maxTurn], [T('Bullseyes', 'Rozen'), bulls]],
          });
        }
        if (local) {
          const prog = (i) => (clock ? st[i].target - 1 : START - st[i].left);
          const order = players.map((_, i) => i).sort((a, b) => (a === w ? -1 : b === w ? 1 : prog(b) - prog(a)));
          return ctx.finish({
            win: true, winner: w, ranking: order, points: players.map((_, i) => prog(i)), data,
            title: T(players[w].name + ' wins', players[w].name + ' wint'),
            text: T('Out after ' + st[w].darts + ' darts.', 'Uit na ' + st[w].darts + ' pijlen.'),
            stats: order.map((i) => [players[i].name, left(i)]),
          });
        }
        // against the computer or on two devices
        const win = w === myIdx, other = 1 - myIdx;
        if (win) ctx.setStat('wins', ctx.stat('wins', 0) + 1);
        const o = {
          win, data,
          title: win ? T('You won', 'Gewonnen') : T('You lost', 'Verloren'),
          text: win ? T('Out after ' + mine.darts + ' darts.', 'Uit na ' + mine.darts + ' pijlen.') : T(players[other].name + ' went out first.', players[other].name + ' was als eerste uit.'),
          stats: [[players[myIdx].name, left(myIdx)], [players[other].name, left(other)], [T('Best turn', 'Beste beurt'), clock ? '–' : maxTurn]],
        };
        if (net) Object.assign(o, { onAgain: () => { const r = round + 1; net.send({ t: 'again', r }); rematch(r); }, again: T('Another round', 'Nog een potje') });
        ctx.finish(o);
      }
      function rematch(r) {
        document.querySelectorAll('.modal-bg').forEach((m) => m.remove());
        if (ctx.finishedReset) ctx.finishedReset();
        round = r;
        reset(r % 2); // the starting player alternates, the host starts the first round
      }

      /* ---------- network ---------- */
      function nextIncoming() {
        if (busy || over || !incoming.length) return;
        const m = incoming.shift();
        launch({ x: m.x * W, y: m.y * H }, false);
      }
      if (net) {
        net._dt = {
          msg(m) {
            if (m.t === 'again') { if (m.r > round) rematch(m.r); return; }
            if (m.t === 'bye') { App.toast(players[1 - myIdx].name + T(' has left the game', ' heeft het spel verlaten')); return; }
            if (m.r !== round || over) return; // a message from an older round
            if (m.t === 'throw' && m.p === cur && !isMine(cur)) { incoming.push(m); nextIncoming(); }
            else if (m.t === 'turn' && m.p !== cur) { if (flying || incoming.length) pendingTurn = true; else nextTurn(); }
          },
          close() {
            if (over) return;
            over = true; aiming = false;
            App.toast(T('Connection lost', 'Verbinding verbroken'));
            showOverlay(T('Connection lost', 'Verbinding verbroken'), T('The game has stopped.', 'Het spel is gestopt.'));
          },
        };
        if (!net._dtBound) {
          net._dtBound = true;
          net.onMessage((m) => net._dt && net._dt.msg(m));
          if (net.onClose) net.onClose(() => net._dt && net._dt.close());
        }
        ctx.cleanup(() => { try { net.send({ t: 'bye' }); } catch (_) {} net._dt = null; });
      }

      /* ---------- drawing ---------- */
      const ink = '#231F2A';
      function sector(r0, r1, i, fill) {
        const a0 = ((i * 18 - 9 - 90) * Math.PI) / 180, a1 = a0 + (18 * Math.PI) / 180;
        g.beginPath(); g.arc(CX, CY, r1 * MM, a0, a1); g.arc(CX, CY, r0 * MM, a1, a0, true); g.closePath();
        g.fillStyle = fill; g.fill();
      }
      let boardImg = null, boardKey = '';
      function drawBoard() {
        g.fillStyle = ctx.css('--surface-2') || '#eee';
        g.fillRect(0, 0, W, H);
        g.beginPath(); g.arc(CX, CY, R + 24, 0, Math.PI * 2); g.fillStyle = ink; g.fill();
        for (let i = 0; i < 20; i++) {
          const even = i % 2 === 0;
          const plain = even ? '#2A2630' : '#F3E6C8', ring = even ? '#D6453D' : '#3E8E55';
          sector(RINGS.outer, RINGS.tIn, i, plain); sector(RINGS.tIn, RINGS.tOut, i, ring);
          sector(RINGS.tOut, RINGS.dIn, i, plain); sector(RINGS.dIn, RINGS.dOut, i, ring);
        }
        g.beginPath(); g.arc(CX, CY, RINGS.outer * MM, 0, Math.PI * 2); g.fillStyle = '#3E8E55'; g.fill();
        g.beginPath(); g.arc(CX, CY, RINGS.bull * MM, 0, Math.PI * 2); g.fillStyle = '#D6453D'; g.fill();
        g.strokeStyle = 'rgba(200,200,200,.45)'; g.lineWidth = 0.6;
        for (const r of [RINGS.outer, RINGS.tIn, RINGS.tOut, RINGS.dIn, RINGS.dOut]) { g.beginPath(); g.arc(CX, CY, r * MM, 0, Math.PI * 2); g.stroke(); }
        g.fillStyle = '#FBF6EA'; g.font = '600 13px ' + (ctx.css('--font') || 'sans-serif'); g.textAlign = 'center'; g.textBaseline = 'middle';
        ORDER.forEach((n, i) => {
          const a = ((i * 18 - 90) * Math.PI) / 180;
          g.fillText(String(n), CX + Math.cos(a) * (R + 12), CY + Math.sin(a) * (R + 12));
        });
      }
      function dart(x, y, color, scale) {
        g.save(); g.translate(x, y); g.scale(scale, scale);
        g.strokeStyle = ink; g.lineWidth = 3; g.lineCap = 'round';
        g.beginPath(); g.moveTo(0, 0); g.lineTo(9, 16); g.stroke();
        g.strokeStyle = '#C9C2B4'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, 0); g.lineTo(9, 16); g.stroke();
        g.fillStyle = color; g.strokeStyle = ink; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(8, 14); g.lineTo(16, 20); g.lineTo(11, 23); g.closePath(); g.fill(); g.stroke();
        g.restore();
      }
      function draw() {
        const key = document.documentElement.dataset.theme || '';
        if (!boardImg || key !== boardKey) {
          boardKey = key; drawBoard();
          boardImg = g.getImageData(0, 0, cv.width, cv.height);
        } else g.putImageData(boardImg, 0, 0);
        marks.forEach((m) => dart(m.x, m.y, m.color, 1));
        if (flying) {
          const k = flying.t, e = 1 - (1 - k) * (1 - k);
          dart(flying.from.x + (flying.to.x - flying.from.x) * e, flying.from.y + (flying.to.y - flying.from.y) * e, players[cur].color, 2.2 - 1.2 * e);
        }
        if (aiming) {
          const s = sight();
          g.strokeStyle = '#FBF6EA'; g.lineWidth = 3;
          g.beginPath(); g.arc(s.x, s.y, 9, 0, Math.PI * 2); g.stroke();
          g.strokeStyle = players[cur].color; g.lineWidth = 1.8;
          g.beginPath(); g.arc(s.x, s.y, 9, 0, Math.PI * 2);
          g.moveTo(s.x - 14, s.y); g.lineTo(s.x - 4, s.y); g.moveTo(s.x + 4, s.y); g.lineTo(s.x + 14, s.y);
          g.moveTo(s.x, s.y - 14); g.lineTo(s.x, s.y - 4); g.moveTo(s.x, s.y + 4); g.lineTo(s.x, s.y + 14);
          g.stroke();
        }
        if (popup) {
          const a = Math.max(0, 1 - popup.t / 1.1);
          g.globalAlpha = a; g.font = '700 18px ' + (ctx.css('--font') || 'sans-serif'); g.textAlign = 'center';
          const y = Math.max(16, popup.y - 26 - popup.t * 20), x = Math.max(50, Math.min(W - 50, popup.x));
          g.lineWidth = 4; g.strokeStyle = ink; g.strokeText(popup.text, x, y);
          g.fillStyle = '#FBF6EA'; g.fillText(popup.text, x, y);
          g.globalAlpha = 1;
        }
        if (!aiming && canThrow() && !marks.length && !turnThrows.length) {
          g.fillStyle = 'rgba(35,31,42,.75)'; g.fillRect(W / 2 - 120, H - 34, 240, 26);
          g.fillStyle = '#FBF6EA'; g.font = '500 13px ' + (ctx.css('--font') || 'sans-serif'); g.textAlign = 'center';
          g.fillText(T('Hold to aim, release to throw', 'Houd vast om te mikken, laat los'), W / 2, H - 21);
        }
      }

      ctx.loop((dt) => {
        if (aiming) aimT += dt;
        if (flying) { flying.t = Math.min(1, flying.t + dt / 0.22); if (flying.t >= 1) { const to = flying.to; flying = null; land(to); } }
        if (popup) { popup.t += dt; if (popup.t > 1.1) popup = null; }
        draw();
        wrap.dataset.ready = canThrow() ? '1' : '0'; // whether this device may throw now (also read by the tests)
      });
      ctx.on(window, 'resize', () => { boardImg = null; });
      reset(0);
    },
  });
})(window.App);
