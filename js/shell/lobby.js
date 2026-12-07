/* Lobby voor spelen op twee toestellen.
   - Dichtbij (#/nearby, #/nearby/<id>): WebRTC met twee QR-codes, werkt via wifi of hotspot zonder internet.
   - Online (#/online, #/online/<id>, #/join/<code>): kamers op de Playdeck-server.
   Beurtspellen (game.players) krijgen session { mode, net, host, seed, options, opponent }.
   Spellen met een score spelen een race: tegelijk dezelfde puzzel, wie is beter. */
(function (App) {
  'use strict';
  const { h, icon } = App;
  const S = App.shell;
  const PR = App.progress;
  let active = null; // { net, cancel }

  /** Sluit een open verbinding (aangeroepen door de router bij elke schermwissel). */
  S.lobbyCleanup = function () {
    if (!active) return;
    try { active.cancel && active.cancel(); } catch (e) {}
    try { active.net && active.net.close(); } catch (e) {}
    active = null;
  };

  const versus = (g) => g.players && g.players.max >= 2 && g.online !== false;
  const racer = (g) => g.score && g.duel !== false && g.race !== false;
  const netGames = () => App.games.filter((g) => versus(g) || racer(g));

  /** Bewaarde optievoorkeuren van het actieve profiel voor een spel, zodat beide toestellen gelijk spelen. */
  function prefs(game) {
    const pre = 'speelkamer:' + App.profile.key('g:' + game.id + ':set:'), out = {};
    Object.keys(localStorage).forEach((k) => {
      if (!k.startsWith(pre)) return;
      const name = k.slice(pre.length);
      if (name === 'ai') return;
      try { out[name] = JSON.parse(localStorage.getItem(k)); } catch (e) {}
    });
    return out;
  }
  S.gamePrefs = prefs;
  const meMeta = () => { const p = App.profile.active(); return { n: p.name, a: p.avatar }; };

  /* ---------- het spel starten zodra er een verbinding is ---------- */
  function launch(root, game, net, o) {
    active = { net };
    const base = { net, host: o.host, seed: o.seed, options: o.options && Object.keys(o.options).length ? o.options : null, opponent: o.opponent, opponentAvatar: o.opponentAvatar };
    if (versus(game)) {
      S.mount(game, root, Object.assign({ mode: o.mode }, base));
      return;
    }
    race(root, game, net, Object.assign({ mode: o.mode }, base));
  }

  /* ---------- race: tegelijk dezelfde puzzel ---------- */
  function race(root, game, net, s) {
    let mine = null, theirs = null, waiting = null, round = 0, seed0 = s.seed;
    net.onMessage((m) => {
      if (m.t === 'done' && m.r === round) { theirs = m; if (mine) show(); else App.toast(s.opponentAvatar + ' ' + s.opponent + ' is klaar: ' + (m.win ? PR.formatScore(game, m.score) : 'niet gehaald')); }
      // allebei tegelijk op Revanche: kom uit op dezelfde ronde met de laagste seed, oude rondes negeren
      else if (m.t === 'again' && (m.r > round || (m.r === round && m.seed < seed0))) start(m.seed, m.r);
      else if (m.t === 'bye') App.toast(s.opponent + ' heeft het spel verlaten');
    });
    net.onClose && net.onClose(() => App.toast('Verbinding verbroken'));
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
        return [S.art('clock', 'ico-art'), h('h2', null, 'Wachten op ' + s.opponent),
          h('p', { class: 'sub' }, 'Jouw resultaat: ' + (mine.win ? PR.formatScore(game, mine.score) : 'niet gehaald') + '. Zodra ' + s.opponent + ' klaar is, zie je wie er wint.')];
      }, { dismiss: false });
    }
    function show() {
      if (waiting) { waiting(); waiting = null; }
      const res = PR.compare(game, mine, theirs);
      const rival = PR.recordRival(s.opponent, res, game.id);
      const prog = PR.record({ game: game.id, mode: s.mode, win: res > 0, score: mine.score, options: s.options, duelResult: res });
      S.meta.played(game.id, res > 0);
      if (res > 0) { App.sfx.win(); App.confetti(); } else if (res < 0) App.sfx.lose(); else App.sfx.good();
      const me = App.profile.active();
      App.modal((close) => [
        S.art(res > 0 ? 'trophy' : res < 0 ? 'x' : 'check', 'ico-art'),
        h('h2', null, res > 0 ? 'Je wint de race!' : res < 0 ? s.opponent + ' wint' : 'Gelijkspel'),
        h('div', { class: 'vs' },
          h('div', { class: 'vs-side' + (res > 0 ? ' win' : '') }, App.profile.avatar(me, 40), h('b', null, me.name), h('span', null, mine.win ? PR.formatScore(game, mine.score) : 'niet gehaald')),
          h('div', { class: 'vs-mid' }, 'vs'),
          h('div', { class: 'vs-side' + (res < 0 ? ' win' : '') }, h('span', { class: 'avatar', style: { background: 'var(--surface-3)', width: '40px', height: '40px', fontSize: '22px' } }, s.opponentAvatar), h('b', null, s.opponent), h('span', null, theirs.win ? PR.formatScore(game, theirs.score) : 'niet gehaald'))),
        h('p', { class: 'sub', style: { textAlign: 'center', marginTop: '8px' } }, 'Onderlinge stand: jij ' + rival.w + ' – ' + rival.l + ' ' + s.opponent),
        h('div', { class: 'xp' }, h('div', { class: 'xp-top' }, h('b', null, '+' + prog.xp + ' XP'), h('span', null, 'Niveau ' + prog.after.level))),
        h('div', { class: 'actions' },
          h('button', { class: 'btn', onclick: () => { close(); S.go('#/'); } }, 'Stoppen'),
          h('button', { class: 'btn primary', onclick: () => { close(); const seed = App.randomSeed(); net.send({ t: 'again', seed, r: round + 1 }); start(seed, round + 1); } }, 'Revanche')),
      ]);
    }
    start(s.seed, 0);
  }

  /* ---------- gemeenschappelijke stukjes ---------- */
  function gamePicker(onPick) {
    return h('div', { class: 'party-games' }, netGames().map((g) => h('button', { class: 'party-g', onclick: () => onPick(g) },
      S.gameIcon(g, 'sm'), h('div', null, h('b', null, g.name), h('small', null, versus(g) ? 'Tegen elkaar' : 'Race: wie is het beste')), icon('arrowR', 'chev'))));
  }
  const step = (n, title, ...kids) => h('div', { class: 'lb-step' }, h('span', { class: 'lb-n' }, n), h('div', null, h('b', null, title), ...kids));
  const err = (e) => App.toast(e && e.message ? e.message : 'Er ging iets mis');

  /* ---------- Dichtbij ---------- */
  S.screens.nearby = function (root, id) {
    const game = id && App.byId[id];
    if (!App.net.supported()) {
      return S.page(root, 'Dichtbij', null, [h('div', { class: 'empty' }, icon('wifi'), h('p', null, 'Deze browser ondersteunt geen rechtstreekse verbindingen tussen toestellen.'))]);
    }
    if (!game) {
      return S.page(root, 'Dichtbij', 'Twee toestellen, geen internet', [
        h('div', { class: 'party-hero' }, S.art('nearby', 'ph-art'),
          h('div', null, h('b', null, 'Speel tegen iemand naast je'), h('small', null, 'Zet beide toestellen op hetzelfde wifi-netwerk, of laat er één een hotspot maken. Je verbindt door elkaars QR-code te scannen. Daarna gaat alles rechtstreeks, zonder internet.'))),
        h('button', { class: 'btn accent block lg', onclick: () => joinNearby(root) }, icon('scan'), 'Doe mee: scan de code van de ander'),
        h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, 'Of kies een spel en start zelf'), gamePicker((g) => S.go('#/nearby/' + g.id))),
      ]);
    }
    S.page(root, 'Dichtbij', game.name, [
      h('div', { class: 'pn-game big' }, S.gameIcon(game), h('div', null, h('b', null, game.name), h('small', null, versus(game) ? 'Tegen elkaar op twee toestellen' : 'Race: allebei dezelfde puzzel, tegelijk'))),
      h('button', { class: 'btn primary block lg', onclick: () => hostNearby(root, game) }, icon('qr'), 'Ik start: toon mijn code'),
      h('button', { class: 'btn block lg', onclick: () => joinNearby(root) }, icon('scan'), 'Ik doe mee: scan de code'),
      h('p', { class: 'pg-note' }, 'Tip: werkt het niet? Controleer of beide toestellen op hetzelfde netwerk zitten. Een hotspot van één van de telefoons werkt altijd, ook zonder mobiele data.'),
    ], { back: () => S.go('#/nearby') });
  };

  async function hostNearby(root, game) {
    S.lobbyCleanup();
    const seed = App.randomSeed(), options = prefs(game);
    const box = h('div', { class: 'qr-box big' }, h('p', { class: 'pg-note' }, 'Code maken…'));
    const status = h('p', { class: 'sub lb-status' }, 'Laat de ander deze code scannen.');
    S.page(root, 'Dichtbij', game.name, [
      step(1, 'Laat de ander deze code scannen', box),
      step(2, 'Scan daarna de code die op het andere toestel verschijnt', h('button', { class: 'btn primary block', id: 'lb-scan', disabled: true, onclick: scan }, icon('scan'), 'Scan antwoord')),
      status,
    ], { back: () => { S.lobbyCleanup(); S.go('#/nearby/' + game.id); } });
    let host;
    try {
      host = await App.net.webrtc.host(Object.assign(meMeta(), { g: game.id, s: seed, o: options }));
    } catch (e) { return err(e); }
    active = { cancel: host.cancel };
    box.innerHTML = App.qr.svg(host.code, 4) || '';
    box.append(h('button', { class: 'btn sm', onclick: () => App.share({ text: host.code }) }, icon('copy'), 'Kopieer code'));
    root.querySelector('#lb-scan').disabled = false;
    async function scan() {
      const code = await App.qr.scan({ title: 'Scan het antwoord' });
      if (!code) return;
      status.textContent = 'Verbinden…';
      try {
        const net = await host.accept(code);
        App.sfx.good();
        launch(root, game, net, { mode: 'nearby', host: true, seed, options, opponent: net.peer.n, opponentAvatar: net.peer.a });
      } catch (e) { status.textContent = e.message; err(e); }
    }
  }

  async function joinNearby(root) {
    S.lobbyCleanup();
    const code = await App.qr.scan({ title: 'Scan de code van de gastheer' });
    if (!code) return;
    let j;
    try { j = await App.net.webrtc.join(code, meMeta()); } catch (e) { return err(e); }
    active = { cancel: j.cancel };
    const game = App.byId[j.meta.g];
    if (!game) { j.cancel(); return App.toast('Dit spel staat niet op dit toestel. Werk de app bij.'); }
    S.page(root, 'Dichtbij', game.name, [
      step(2, 'Laat ' + j.meta.n + ' deze code scannen', h('div', { class: 'qr-box big', html: App.qr.svg(j.code, 4) || '' })),
      h('p', { class: 'sub lb-status' }, 'Wachten op ' + j.meta.a + ' ' + j.meta.n + '…'),
    ], { back: () => { S.lobbyCleanup(); S.go('#/nearby'); } });
    try {
      const net = await j.ready;
      App.sfx.good();
      launch(root, game, net, { mode: 'nearby', host: false, seed: j.meta.s, options: j.meta.o, opponent: j.meta.n, opponentAvatar: j.meta.a });
    } catch (e) { err(e); }
  }

  /* ---------- Online ---------- */
  function offlinePage(root) {
    S.page(root, 'Online', null, [h('div', { class: 'empty' }, icon('globe'),
      h('p', null, navigator.onLine ? 'Online spelen is nog niet ingesteld op deze installatie.' : 'Je bent offline. Speel Dichtbij tegen iemand naast je, dat werkt zonder internet.'),
      h('button', { class: 'btn', onclick: () => S.go('#/nearby') }, icon('wifi'), 'Naar Dichtbij'))]);
  }

  S.screens.online = function (root, id) {
    if (!App.online.enabled()) return offlinePage(root);
    const game = id && App.byId[id];
    const codeIn = h('input', { class: 'input code-in', placeholder: 'Kamercode', inputmode: 'numeric', maxlength: 6 });
    const joinBtn = h('button', { class: 'btn primary', onclick: () => joinOnline(root, codeIn.value) }, 'Doe mee');
    codeIn.addEventListener('keydown', (e) => e.key === 'Enter' && joinBtn.click());
    const joinRow = h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, 'Code gekregen?'), h('div', { class: 'g-row', style: { maxWidth: 'none' } }, codeIn, joinBtn));
    if (!game) {
      return S.page(root, 'Online', 'Speel op afstand', [
        h('div', { class: 'party-hero' }, S.art('online', 'ph-art'),
          h('div', null, h('b', null, 'Speel tegen vrienden, waar ze ook zijn'), h('small', null, 'Maak een kamer en deel de code, of laat Playdeck een tegenstander zoeken.'))),
        joinRow,
        h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, 'Kies een spel'), gamePicker((g) => S.go('#/online/' + g.id))),
      ]);
    }
    S.page(root, 'Online', game.name, [
      h('div', { class: 'pn-game big' }, S.gameIcon(game), h('div', null, h('b', null, game.name), h('small', null, versus(game) ? 'Tegen elkaar' : 'Race: allebei dezelfde puzzel'))),
      h('button', { class: 'btn primary block lg', onclick: () => hostOnline(root, game, false) }, icon('users'), 'Speel tegen een vriend'),
      h('button', { class: 'btn block lg', onclick: () => hostOnline(root, game, true) }, icon('bolt'), 'Zoek een tegenstander'),
      joinRow,
    ], { back: () => S.go('#/online') });
  };

  async function hostOnline(root, game, quick) {
    S.lobbyCleanup();
    const options = prefs(game);
    const status = h('p', { class: 'sub lb-status' }, quick ? 'Tegenstander zoeken…' : 'Kamer maken…');
    const codeEl = h('div', { class: 'room-code' });
    S.page(root, 'Online', game.name, [codeEl, status], { back: () => { S.lobbyCleanup(); S.go('#/online/' + game.id); } });
    let r;
    try { r = quick ? await App.online.quickmatch(game, options) : await App.online.createRoom(game, options); }
    catch (e) { status.textContent = 'Geen verbinding met de server.'; return err(e); }
    active = { net: r.transport };
    const i = r.info;
    if (!i.host) return launch(root, game, r.transport, { mode: 'online', host: false, seed: i.seed, options: i.options, opponent: i.opponent, opponentAvatar: i.opponentAvatar });
    if (!quick) {
      const link = location.origin + location.pathname + '#/join/' + i.code;
      codeEl.append(h('small', null, 'Kamercode'), h('b', null, i.code),
        h('button', { class: 'btn sm', onclick: () => App.share({ text: 'Speel ' + game.name + ' tegen me in Playdeck! Code: ' + i.code, url: link }) }, icon('share'), 'Deel uitnodiging'));
      status.textContent = 'Wachten tot je vriend meedoet…';
    } else status.textContent = 'Wachten op een tegenstander. Dit duurt meestal niet lang.';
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
    if (code.length < 4) return App.toast('Vul de kamercode in');
    S.lobbyCleanup();
    try {
      const r = await App.online.joinRoom(code);
      const game = App.byId[r.info.game];
      if (!game) { r.transport.close(); return App.toast('Dit spel staat niet op dit toestel. Werk de app bij.'); }
      launch(root, game, r.transport, { mode: 'online', host: false, seed: r.info.seed, options: r.info.options, opponent: r.info.opponent, opponentAvatar: r.info.opponentAvatar });
    } catch (e) { App.toast(/not found|no room|open/i.test(e.message) ? 'Deze kamer bestaat niet of is al vol' : 'Meedoen mislukt'); }
  }

  S.screens.join = function (root, code) {
    if (!App.online.enabled()) return offlinePage(root);
    S.screens.online(root);
    joinOnline(root, code);
  };
})(window.App);
