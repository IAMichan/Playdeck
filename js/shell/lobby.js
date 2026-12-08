/* Lobby for playing on two devices.
   - Nearby (#/nearby, #/nearby/<id>): WebRTC with two QR codes, works over Wi-Fi or hotspot without internet.
   - Online (#/online, #/online/<id>, #/join/<code>): rooms on the Playdeck server.
   Turn-based games (game.players) get session { mode, net, host, seed, options, opponent }.
   Games with a score play a race: the same puzzle at the same time, who does better. */
(function (App) {
  'use strict';
  const { h, icon } = App;
  const S = App.shell;
  const PR = App.progress;
  const T = App.T;
  let active = null; // { net, cancel }
  let awake = null; // releases the screen wake lock while a code is shown
  const sleep = () => { if (awake) awake(); awake = null; };
  const stayAwake = () => { sleep(); awake = App.qr.keepAwake(); };

  /** Closes an open connection (called by the router on every screen change). */
  S.lobbyCleanup = function () {
    sleep();
    if (!active) return;
    try { active.cancel && active.cancel(); } catch (e) {}
    try { active.net && active.net.close(); } catch (e) {}
    active = null;
  };

  const versus = (g) => g.players && g.players.max >= 2 && g.online !== false;
  const racer = (g) => g.score && g.duel !== false && g.race !== false;
  const netGames = () => App.games.filter((g) => versus(g) || racer(g));

  /** The active profile's saved option preferences for a game, so both devices play the same. */
  function prefs(game) {
    const pre = App.legacy.PREFIX + App.profile.key('g:' + game.id + ':set:'), out = {};
    Object.keys(localStorage).forEach((k) => {
      if (!k.startsWith(pre)) return;
      const name = k.slice(pre.length);
      if (name === 'ai') return;
      try { out[name] = JSON.parse(localStorage.getItem(k)); } catch (e) {}
    });
    return out;
  }
  S.gamePrefs = prefs;

  /** The settings a game offers (ctx.optionSeg), found by mounting it briefly off screen.
      Returns [{ key, label, options: [[value, label]], value }]. The computer opponent ('ai', 'play') is left out. */
  function probeOptions(game) {
    if (!App.loaded(game)) return []; // routes with a game id load it first (js/shell/main.js); this is only a safety net
    const stage = h('div', { class: 'stage', style: { position: 'fixed', left: '-10000px', top: '0', width: '480px', visibility: 'hidden' }, 'aria-hidden': 'true' });
    document.body.appendChild(stage);
    const noop = () => {};
    const ctx = App.makeContext(game, stage, { session: { mode: 'solo', probe: true }, restart: noop, home: noop, played: noop, finish: noop });
    const out = [];
    try {
      App.injectCss(game.id, game.css);
      game.mount(stage, ctx);
      stage.querySelectorAll('.choice').forEach((c) => {
        if (!c.optKey || c.optKey === 'ai' || c.optKey === 'play' || !c.options || out.some((o) => o.key === c.optKey)) return;
        out.push({ key: c.optKey, label: c.dataset.label || '', options: c.options, value: c.value });
      });
    } catch (e) { console.warn('[Playdeck] could not read the settings of ' + game.id, e); }
    try { ctx._cleanup(); } catch (_e) {}
    stage.remove();
    return out;
  }
  S.probeOptions = probeOptions;

  /** The host's choices: what the settings picker shows, plus any other saved preference. */
  function hostOptions(game) { return Object.assign(prefs(game), ...probeOptions(game).map((o) => ({ [o.key]: o.value }))); }

  /** Settings (difficulty, size, variant) the host picks before a match; both devices play with them. */
  function optionsPicker(game) {
    const list = probeOptions(game);
    if (!list.length) return null;
    const key = (k) => App.profile.key('g:' + game.id + ':set:' + k);
    return h('section', { class: 'pg-sec lb-opts' }, h('h2', { class: 'pg-h' }, T('Difficulty and settings', 'Moeilijkheid en instellingen')),
      h('div', { class: 'opt-list' }, list.map((o) => {
        const pills = h('div', { class: 'opt-pills' });
        const draw = () => pills.replaceChildren(...o.options.map(([v, label]) => h('button', { type: 'button', class: v === o.value ? 'on' : '', 'aria-pressed': String(v === o.value),
          onclick: () => { if (v === o.value) return; o.value = v; App.store.set(key(o.key), v); App.store.del(App.profile.key('g:' + game.id + ':save')); draw(); } }, label)));
        draw();
        return h('div', { class: 'opt-group', role: 'group', 'aria-label': o.label || null }, o.label ? h('span', { class: 'opt-label' }, o.label) : null, pills);
      })),
      h('p', { class: 'pg-note' }, T('The other player plays with the same settings.', 'De ander speelt met dezelfde instellingen.')));
  }
  S.optionsPicker = optionsPicker;
  S.hostOptions = hostOptions;
  const meMeta = () => { const p = App.profile.active(); return { n: p.name, a: p.avatar }; };

  /* ---------- start the game as soon as there is a connection ---------- */
  function launch(root, game, net, o) {
    sleep();
    active = { net };
    const base = { net, host: o.host, seed: o.seed, options: o.options && Object.keys(o.options).length ? o.options : null, opponent: o.opponent, opponentAvatar: o.opponentAvatar };
    if (versus(game)) {
      S.mount(game, root, Object.assign({ mode: o.mode }, base));
      return;
    }
    race(root, game, net, Object.assign({ mode: o.mode }, base));
  }

  /* ---------- race: the same puzzle at the same time ---------- */
  function race(root, game, net, s) {
    let mine = null, theirs = null, waiting = null, round = 0, seed0 = s.seed;
    net.onMessage((m) => {
      if (m.t === 'done' && m.r === round) { theirs = m; if (mine) show(); else App.toast(s.opponentAvatar + ' ' + s.opponent + T(' is done: ', ' is klaar: ') + (m.win ? PR.formatScore(game, m.score) : T('not completed', 'niet gehaald'))); }
      // both press Rematch at once: settle on the same round with the lowest seed, ignore old rounds
      else if (m.t === 'again' && (m.r > round || (m.r === round && m.seed < seed0))) start(m.seed, m.r);
      else if (m.t === 'bye') App.toast(s.opponent + T(' has left the game', ' heeft het spel verlaten'));
    });
    net.onClose && net.onClose(() => App.toast(T('Connection lost', 'Verbinding verbroken')));
    function start(seed, r) {
      if (waiting) { waiting(); waiting = null; }
      document.querySelectorAll('.modal-bg').forEach((m) => m.remove());
      mine = null; theirs = null; round = r; seed0 = seed;
      S.mount(game, root, Object.assign({}, s, { seed, onFinish }));
    }
    function onFinish(o) {
      mine = { win: o.win !== false, score: o.score };
      net.send({ t: 'done', r: round, win: mine.win, score: mine.score });
      if (theirs) return show();
      App.modal((close) => {
        waiting = close;
        return [S.art('clock', 'ico-art'), h('h2', null, T('Waiting for ', 'Wachten op ') + s.opponent),
          h('p', { class: 'sub' }, T('Your result: ', 'Jouw resultaat: ') + (mine.win ? PR.formatScore(game, mine.score) : T('not completed', 'niet gehaald')) + T(`. Once ${s.opponent} is done, you'll see who wins.`, '. Zodra ' + s.opponent + ' klaar is, zie je wie er wint.'))];
      }, { dismiss: false });
    }
    function show() {
      if (waiting) { waiting(); waiting = null; }
      const res = PR.compare(game, mine, theirs);
      const rival = PR.recordRival(s.opponent, res, game.id);
      const prog = PR.record({ game: game.id, mode: s.mode, win: res > 0, score: mine.score, options: s.options, duelResult: res });
      S.weekToast(prog);
      S.meta.played(game.id, res > 0);
      if (res > 0) { App.sfx.win(); App.confetti(); } else if (res < 0) App.sfx.lose(); else App.sfx.good();
      const me = App.profile.active();
      App.modal((close) => [
        S.art(res > 0 ? 'trophy' : res < 0 ? 'x' : 'check', 'ico-art'),
        h('h2', null, res > 0 ? T('You win the race!', 'Je wint de race!') : res < 0 ? s.opponent + T(' wins', ' wint') : T('Draw', 'Gelijkspel')),
        h('div', { class: 'vs' },
          h('div', { class: 'vs-side' + (res > 0 ? ' win' : '') }, App.profile.avatar(me, 40), h('b', null, me.name), h('span', null, mine.win ? PR.formatScore(game, mine.score) : T('not completed', 'niet gehaald'))),
          h('div', { class: 'vs-mid' }, 'vs'),
          h('div', { class: 'vs-side' + (res < 0 ? ' win' : '') }, h('span', { class: 'avatar', style: { background: 'var(--surface-3)', width: '40px', height: '40px', fontSize: '22px' } }, s.opponentAvatar), h('b', null, s.opponent), h('span', null, theirs.win ? PR.formatScore(game, theirs.score) : T('not completed', 'niet gehaald')))),
        h('p', { class: 'sub', style: { textAlign: 'center', marginTop: '8px' } }, T('Head to head: you ', 'Onderlinge stand: jij ') + rival.w + ' – ' + rival.l + ' ' + s.opponent),
        h('div', { class: 'xp' }, h('div', { class: 'xp-top' }, h('b', null, '+' + prog.xp + ' XP'), h('span', null, T('Level ', 'Niveau ') + prog.after.level))),
        h('div', { class: 'actions' },
          h('button', { class: 'btn', onclick: () => { close(); S.go('#/'); } }, T('Stop', 'Stoppen')),
          h('button', { class: 'btn primary', onclick: () => { close(); const seed = App.randomSeed(); net.send({ t: 'again', seed, r: round + 1 }); start(seed, round + 1); } }, T('Rematch', 'Revanche'))),
      ]);
    }
    start(s.seed, 0);
  }

  /* ---------- shared bits ---------- */
  function gamePicker(onPick) {
    return h('div', { class: 'grid' }, netGames().map((g, i) => S.gameCard(g, g.desc, () => onPick(g), i)));
  }
  const step = (n, title, ...kids) => h('div', { class: 'lb-step' }, h('span', { class: 'lb-n' }, n), h('div', null, h('b', null, title), ...kids));
  const err = (e) => App.toast(e && e.message ? e.message : T('Something went wrong', 'Er ging iets mis'));

  /** Without internet, on a plane for instance: how two devices still find each other, and the fallback on one device. */
  function airplaneHelp(game, open) {
    const local = game && versus(game)
      ? h('button', { class: 'btn', onclick: () => { S.lobbyCleanup(); S.go('#/' + game.id); } }, icon('users'), T('Play together on this device', 'Samen op dit toestel'))
      : null;
    return h('details', { class: 'pg-sec lb-help', open: open || null },
      h('summary', null, h('b', null, T('No internet, on a plane?', 'Geen internet, in het vliegtuig?'))),
      h('ol', { class: 'lb-steps' },
        h('li', null, T('Leave airplane mode on and switch Wi-Fi back on, on both devices. Nearby needs no internet, but it does need a network between the two devices.', 'Laat de vliegtuigmodus aan en zet wifi weer aan, op beide toestellen. Dichtbij heeft geen internet nodig, wel een netwerk tussen de twee toestellen.')),
        h('li', null, T("Put both devices on the same network: the plane's Wi-Fi (you don't need to buy internet; some planes do block devices from seeing each other), or a hotspot from one of the devices. Many Android phones can start a hotspot in airplane mode; an iPhone needs a mobile network for its hotspot. A laptop hotspot works too.", 'Zet beide toestellen op hetzelfde netwerk: de wifi van het vliegtuig (je hoeft geen internet te kopen; sommige vliegtuigen laten toestellen elkaar wel niet zien), of een hotspot van één van de toestellen. Veel Android-telefoons kunnen in vliegtuigmodus een hotspot maken; een iPhone heeft voor zijn hotspot een mobiel netwerk nodig. Een hotspot van een laptop werkt ook.')),
        h('li', null, T("Scan each other's QR code. After that the game runs directly between the devices.", 'Scan elkaars QR-code. Daarna loopt het spel rechtstreeks tussen de toestellen.'))),
      h('p', { class: 'pg-note' }, T('No network at all? Then play together on one device: take turns, split screen or a whole game night.', 'Helemaal geen netwerk? Speel dan samen op één toestel: om de beurt, met een gedeeld scherm of een hele spelavond.')),
      h('div', { class: 'lb-help-actions' }, local,
        h('button', { class: 'btn', onclick: () => { S.lobbyCleanup(); S.go('#/party'); } }, icon('trophy'), T('Game night on one device', 'Spelavond op één toestel'))));
  }
  /** Shown when this device has no network at all: nothing can connect, so say so straight away. */
  const noNetwork = (game) => h('div', { class: 'lb-warn', role: 'alert' },
    h('b', null, T('This device has no network', 'Dit toestel heeft geen netwerk')),
    h('small', null, T("Airplane mode with Wi-Fi off? Switch Wi-Fi on (airplane mode can stay on) and join the same Wi-Fi or hotspot as the other device, then try again.", 'Vliegtuigmodus met wifi uit? Zet wifi aan (de vliegtuigmodus mag aan blijven) en kies hetzelfde wifi-netwerk of dezelfde hotspot als het andere toestel. Probeer het daarna opnieuw.')),
    airplaneHelp(game, false));

  /* ---------- Nearby ---------- */
  S.screens.nearby = function (root, id) {
    const game = id && App.byId[id];
    if (!App.net.supported()) {
      return S.page(root, T('Nearby', 'Dichtbij'), null, [h('div', { class: 'empty' }, icon('wifi'), h('p', null, T("This browser doesn't support direct connections between devices.", 'Deze browser ondersteunt geen rechtstreekse verbindingen tussen toestellen.')))]);
    }
    if (!game) {
      return S.page(root, T('Nearby', 'Dichtbij'), T('Two devices, no internet', 'Twee toestellen, geen internet'), [
        h('div', { class: 'party-hero' }, S.art('nearby', 'ph-art'),
          h('div', null, h('b', null, T('Play against someone next to you', 'Speel tegen iemand naast je')), h('small', null, T("Put both devices on the same Wi-Fi network, or let one of them start a hotspot. You connect by scanning each other's QR code. After that everything goes directly, without internet.", 'Zet beide toestellen op hetzelfde wifi-netwerk, of laat er één een hotspot maken. Je verbindt door elkaars QR-code te scannen. Daarna gaat alles rechtstreeks, zonder internet.')))),
        h('button', { class: 'btn accent block lg', onclick: () => joinNearby(root) }, icon('scan'), T("Join: scan the other player's code", 'Doe mee: scan de code van de ander')),
        airplaneHelp(null, !navigator.onLine),
        h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, T('Or pick a game and start it yourself', 'Of kies een spel en start zelf')), gamePicker((g) => S.go('#/nearby/' + g.id))),
      ]);
    }
    S.page(root, T('Nearby', 'Dichtbij'), game.name, [
      h('div', { class: 'pn-game big' }, S.gameIcon(game), h('div', null, h('b', null, game.name), h('small', null, versus(game) ? T('Head to head on two devices', 'Tegen elkaar op twee toestellen') : T('Race: both play the same puzzle at the same time', 'Race: allebei dezelfde puzzel, tegelijk')))),
      optionsPicker(game),
      h('button', { class: 'btn primary block lg', onclick: () => hostNearby(root, game) }, icon('qr'), T("I'll host: show my code", 'Ik start: toon mijn code')),
      h('button', { class: 'btn block lg', onclick: () => joinNearby(root) }, icon('scan'), T("I'll join: scan the code", 'Ik doe mee: scan de code')),
      h('p', { class: 'pg-note' }, T('Tip: not working? Check that both devices are on the same network. A hotspot from one of the devices works too, also without mobile data or internet.', 'Tip: werkt het niet? Controleer of beide toestellen op hetzelfde netwerk zitten. Een hotspot van één van de toestellen werkt ook, zonder mobiele data of internet.')),
      airplaneHelp(game, !navigator.onLine),
    ], { back: () => S.go('#/nearby') });
  };

  async function hostNearby(root, game) {
    S.lobbyCleanup();
    const seed = App.randomSeed(), options = hostOptions(game);
    const box = h('div', { class: 'qr-box big' }, h('p', { class: 'pg-note' }, T('Creating code…', 'Code maken…')));
    const status = h('p', { class: 'sub lb-status' }, T('Let the other player scan this code.', 'Laat de ander deze code scannen.'));
    S.page(root, T('Nearby', 'Dichtbij'), game.name, [
      step(1, T('Let the other player scan this code', 'Laat de ander deze code scannen'), box),
      step(2, T('Then scan the code that appears on the other device', 'Scan daarna de code die op het andere toestel verschijnt'), h('button', { class: 'btn primary block', id: 'lb-scan', disabled: true, onclick: scan }, icon('scan'), T('Scan reply', 'Scan antwoord'))),
      status,
    ], { back: () => { S.lobbyCleanup(); S.go('#/nearby/' + game.id); } });
    let host;
    try {
      host = await App.net.webrtc.host(Object.assign(meMeta(), { g: game.id, s: seed, o: options }));
    } catch (e) { return err(e); }
    active = { cancel: host.cancel };
    stayAwake();
    if (host.noNetwork) status.replaceWith(noNetwork(game));
    box.innerHTML = App.qr.svg(host.code, 4) || '';
    box.append(h('button', { class: 'btn sm', onclick: () => App.share({ text: host.code }) }, icon('copy'), T('Copy code', 'Kopieer code')));
    root.querySelector('#lb-scan').disabled = false;
    async function scan() {
      const code = await App.qr.scan({ title: T('Scan the reply', 'Scan het antwoord') });
      if (!code) return;
      status.textContent = T('Connecting…', 'Verbinden…');
      try {
        const net = await host.accept(code);
        App.sfx.good();
        launch(root, game, net, { mode: 'nearby', host: true, seed, options, opponent: net.peer.n, opponentAvatar: net.peer.a });
      } catch (e) { status.textContent = e.message; err(e); if (e.timeout && status.isConnected) status.after(airplaneHelp(game, true)); }
    }
  }

  async function joinNearby(root) {
    S.lobbyCleanup();
    App.net.webrtc.warm(); // gather addresses while the camera is scanning
    const code = await App.qr.scan({ title: T("Scan the host's code", 'Scan de code van de gastheer') });
    if (!code) return App.net.webrtc.cool();
    let j;
    try { j = await App.net.webrtc.join(code, meMeta()); } catch (e) { return err(e); }
    active = { cancel: j.cancel };
    stayAwake();
    // an escape room host (several players): the escape room takes over the connection
    if (j.meta && j.meta.er && App.byId['escape-room']) { active = null; App.escapeJoin = { nearby: j }; return S.go('#/escape-room'); }
    const game = App.byId[j.meta.g];
    if (!game) { j.cancel(); return App.toast(T("This game isn't on this device. Update the app.", 'Dit spel staat niet op dit toestel. Werk de app bij.')); }
    const status = h('p', { class: 'sub lb-status' }, T('Waiting for ', 'Wachten op ') + j.meta.a + ' ' + j.meta.n + '…');
    S.page(root, T('Nearby', 'Dichtbij'), game.name, [
      step(2, T(`Let ${j.meta.n} scan this code`, 'Laat ' + j.meta.n + ' deze code scannen'), h('div', { class: 'qr-box big', html: App.qr.svg(j.code, 4) || '' })),
      j.noNetwork ? noNetwork(game) : status,
    ], { back: () => { S.lobbyCleanup(); S.go('#/nearby'); } });
    try {
      const net = await j.ready;
      App.sfx.good();
      launch(root, game, net, { mode: 'nearby', host: false, seed: j.meta.s, options: j.meta.o, opponent: j.meta.n, opponentAvatar: j.meta.a });
    } catch (e) { err(e); if (status.isConnected) { status.textContent = e.message; if (e.timeout) status.after(airplaneHelp(game, true)); } }
  }

  /* ---------- Online ---------- */
  function offlinePage(root) {
    S.page(root, 'Online', null, [h('div', { class: 'empty' }, icon('globe'),
      h('p', null, navigator.onLine ? T("Online play hasn't been set up on this installation yet.", 'Online spelen is nog niet ingesteld op deze installatie.') : T("You're offline. Play Nearby against someone next to you; that works without internet.", 'Je bent offline. Speel Dichtbij tegen iemand naast je, dat werkt zonder internet.')),
      h('button', { class: 'btn', onclick: () => S.go('#/nearby') }, icon('wifi'), T('Go to Nearby', 'Naar Dichtbij')))]);
  }

  S.screens.online = function (root, id) {
    if (!App.online.enabled()) return offlinePage(root);
    const game = id && App.byId[id];
    const codeIn = h('input', { class: 'input code-in', placeholder: T('Room code', 'Kamercode'), inputmode: 'numeric', maxlength: 6 });
    const joinBtn = h('button', { class: 'btn primary', onclick: () => joinOnline(root, codeIn.value) }, T('Join', 'Doe mee'));
    codeIn.addEventListener('keydown', (e) => e.key === 'Enter' && joinBtn.click());
    const joinRow = h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, T('Got a code?', 'Code gekregen?')), h('div', { class: 'g-row', style: { maxWidth: 'none' } }, codeIn, joinBtn));
    if (!game) {
      return S.page(root, 'Online', T('Play remotely', 'Speel op afstand'), [
        h('div', { class: 'party-hero' }, S.art('online', 'ph-art'),
          h('div', null, h('b', null, T('Play against friends, wherever they are', 'Speel tegen vrienden, waar ze ook zijn')), h('small', null, T('Create a room and share the code, or let Playdeck find you an opponent.', 'Maak een kamer en deel de code, of laat Playdeck een tegenstander zoeken.')))),
        joinRow,
        h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, T('Pick a game', 'Kies een spel')), gamePicker((g) => S.go('#/online/' + g.id))),
      ]);
    }
    S.page(root, 'Online', game.name, [
      h('div', { class: 'pn-game big' }, S.gameIcon(game), h('div', null, h('b', null, game.name), h('small', null, versus(game) ? T('Head to head', 'Tegen elkaar') : T('Race: both play the same puzzle', 'Race: allebei dezelfde puzzel')))),
      optionsPicker(game),
      h('button', { class: 'btn primary block lg', onclick: () => hostOnline(root, game, false) }, icon('users'), T('Play against a friend', 'Speel tegen een vriend')),
      h('button', { class: 'btn block lg', onclick: () => hostOnline(root, game, true) }, icon('bolt'), T('Find an opponent', 'Zoek een tegenstander')),
      joinRow,
    ], { back: () => S.go('#/online') });
  };

  async function hostOnline(root, game, quick) {
    S.lobbyCleanup();
    const options = hostOptions(game);
    const status = h('p', { class: 'sub lb-status' }, quick ? T('Finding an opponent…', 'Tegenstander zoeken…') : T('Creating room…', 'Kamer maken…'));
    const codeEl = h('div', { class: 'room-code' });
    S.page(root, 'Online', game.name, [codeEl, status], { back: () => { S.lobbyCleanup(); S.go('#/online/' + game.id); } });
    let r;
    try { r = quick ? await App.online.quickmatch(game, options) : await App.online.createRoom(game, options); }
    catch (e) { status.textContent = T('No connection to the server.', 'Geen verbinding met de server.'); return err(e); }
    active = { net: r.transport };
    const i = r.info;
    if (!i.host) return launch(root, game, r.transport, { mode: 'online', host: false, seed: i.seed, options: i.options, opponent: i.opponent, opponentAvatar: i.opponentAvatar });
    if (!quick) {
      const link = location.origin + location.pathname + '#/join/' + i.code;
      codeEl.append(h('small', null, T('Room code', 'Kamercode')), h('b', null, i.code),
        h('button', { class: 'btn sm', onclick: () => App.share({ text: T(`Play ${game.name} against me in Playdeck! Code: ${i.code}`, 'Speel ' + game.name + ' tegen me in Playdeck! Code: ' + i.code), url: link }) }, icon('share'), T('Share invite', 'Deel uitnodiging')));
      status.textContent = T('Waiting for your friend to join…', 'Wachten tot je vriend meedoet…');
    } else status.textContent = T("Waiting for an opponent. This usually doesn't take long.", 'Wachten op een tegenstander. Dit duurt meestal niet lang.');
    let started = false;
    r.transport.onMessage((m) => {
      if (m.t !== 'hello' || started) return;
      started = true;
      App.sfx.good();
      launch(root, game, r.transport, { mode: 'online', host: true, seed: i.seed, options: i.options, opponent: m.name, opponentAvatar: m.avatar });
    });
  }

  async function joinOnline(root, code) {
    code = String(code || '').replace(/\D/g, '');
    if (code.length < 4) return App.toast(T('Enter the room code', 'Vul de kamercode in'));
    S.lobbyCleanup();
    try {
      const r = await App.online.joinRoom(code);
      const game = App.byId[r.info.game];
      if (!game) { r.transport.close(); return App.toast(T("This game isn't on this device. Update the app.", 'Dit spel staat niet op dit toestel. Werk de app bij.')); }
      launch(root, game, r.transport, { mode: 'online', host: false, seed: r.info.seed, options: r.info.options, opponent: r.info.opponent, opponentAvatar: r.info.opponentAvatar });
    } catch (e) {
      // not a two-player room: maybe an escape room (party room) with this code
      if (App.byId['escape-room']) {
        try { const r = await App.online.party.join(code); App.escapeJoin = { online: r }; return S.go('#/escape-room'); } catch (e2) {}
      }
      App.toast(/not found|no room|open/i.test(e.message) ? T("This room doesn't exist or is already full", 'Deze kamer bestaat niet of is al vol') : T('Could not join', 'Meedoen mislukt'));
    }
  }

  S.screens.join = function (root, code) {
    if (!App.online.enabled()) return offlinePage(root);
    S.screens.online(root);
    joinOnline(root, code);
  };
})(window.App);
