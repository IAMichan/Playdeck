/* Replays: watch a finished board game again, move by move, in the game's own view (read-only).
   Routes: #/replay (saved replays on this device) · #/replay/local/<id> · #/replay/<code> (a shared link).
   Recording happens in js/core/turnbased.js (App.replays); this file is loaded on demand (js/shell/party.js).

   Code = 'R1.' + base64url(JSON) + '.' + checksum, the same approach as duel codes (js/core/duel.js), at most
   MAX_CODE characters. A code is only ever read as data: JSON.parse, every field checked and copied, and the moves
   replayed through the game's own rules, where every move must be legal. Nothing from a link is executed. */
(function (App) {
  'use strict';
  const { h, icon } = App;
  const S = App.shell;
  const T = App.T;
  const VERSION = 'R1';
  const MAX_CODE = 6000, MAX_MOVES = 400, MAX_MOVE = 2048, QR_MAX = 1800;
  const SPEEDS = [[0.5, '½×'], [1, '1×'], [2, '2×'], [4, '4×']];

  const b64 = {
    enc(str) { return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
    dec(str) { str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; return decodeURIComponent(escape(atob(str))); },
  };
  const check = (s) => (App.hash('replay:' + s) % 1679616).toString(36).padStart(4, '0');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  /** A recorded round ({ g, s, o, p: [{ n, a, c }], m, w, f, t }) → code. */
  function encode(r) {
    const o = { g: r.g, s: r.s >>> 0, o: r.o || {}, p: r.p.map((p) => [p.n, p.a || '', p.c || '']), m: r.m };
    if (r.w != null) o.w = r.w;
    if (r.f) o.f = r.f;
    if (r.t) o.t = r.t;
    const payload = b64.enc(JSON.stringify(o));
    return VERSION + '.' + payload + '.' + check(payload);
  }

  /** Checks and copies a decoded object field by field; null when anything is off. */
  function clean(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    const g = typeof o.g === 'string' && o.g.length < 40 ? App.legacy.gameId(o.g) : null;
    if (!g || !App.byId[g] || !Number.isFinite(o.s)) return null;
    const opts = {};
    if (o.o != null) {
      if (typeof o.o !== 'object' || Array.isArray(o.o) || Object.keys(o.o).length > 12) return null;
      for (const k of Object.keys(o.o)) {
        const v = o.o[k];
        if (!/^[a-z][a-z0-9_]{0,23}$/i.test(k) || !['string', 'number', 'boolean'].includes(typeof v) || String(v).length > 40) return null;
        opts[k] = v;
      }
    }
    if (!Array.isArray(o.p) || o.p.length < 2 || o.p.length > 6) return null;
    const p = [];
    for (const x of o.p) {
      if (!Array.isArray(x) || typeof x[0] !== 'string' || x[0].length > 24 || typeof (x[1] || '') !== 'string' || (x[1] || '').length > 16) return null;
      p.push({ n: x[0].slice(0, 20) || '?', a: x[1] || '', c: typeof x[2] === 'string' && /^#[0-9a-f]{3,8}$/i.test(x[2]) ? x[2] : '' });
    }
    if (!Array.isArray(o.m) || !o.m.length || o.m.length > MAX_MOVES) return null;
    for (const m of o.m) if (m == null || JSON.stringify(m).length > MAX_MOVE) return null;
    return {
      g, s: o.s >>> 0, o: App.legacy.options(g, opts), p, m: o.m,
      w: Number.isInteger(o.w) && o.w >= -1 && o.w < p.length ? o.w : null,
      f: typeof o.f === 'string' && /^[0-9a-z]{1,8}$/.test(o.f) ? o.f : null,
      t: Number.isFinite(o.t) ? o.t : null,
    };
  }

  /** Code (or a whole link) → { replay } or { error: 'long' | 'code' }. Never throws. */
  function decode(code) {
    code = String(code == null ? '' : code).trim().replace(/^.*#\/replay\//, '');
    if (code.length > MAX_CODE) return { error: 'long' };
    const parts = code.split('.');
    if (parts.length !== 3 || parts[0] !== VERSION || !/^[A-Za-z0-9_-]+$/.test(parts[1]) || check(parts[1]) !== parts[2]) return { error: 'code' };
    let json, o;
    try { json = b64.dec(parts[1]); o = JSON.parse(json); } catch (_e) { return { error: 'code' }; }
    if (/"(__proto__|constructor|prototype)"\s*:/.test(json)) return { error: 'code' };
    const r = clean(o);
    return r ? { replay: r } : { error: 'code' };
  }

  const link = (code) => location.origin + location.pathname + '#/replay/' + code;

  /** Every position of the round: [{ s, last, pass }]; null when a move isn't legal (another version of the game). */
  /** The options the rules got: a replay stores no tune values (only normal rounds are kept, and those play with the
      defaults; feel values never change the rules), so they are the game's defaults again. */
  const withTune = (def, o) => Object.assign({}, o, { tune: Object.fromEntries(App.tune.items(def).map((t) => [t.key, t.def])) });
  function frames(def, r) {
    const rules = def.rules;
    try {
      let s = rules.setup(App.makeRng(r.s), withTune(def, r.o), r.p.length);
      const out = [{ s, last: null, pass: null }];
      for (const m of r.m) {
        if (rules.result(s)) return null;
        const ok = rules.valid ? rules.moves(s).length > 0 && rules.valid(s, m) : rules.moves(s).some((x) => same(x, m));
        if (!ok) return null;
        s = rules.apply(s, m);
        let pass = null;
        if (!rules.result(s) && !rules.moves(s).length && rules.autoPass) {
          pass = s.turn;
          s = rules.pass ? rules.pass(s) : Object.assign({}, s, { turn: (s.turn + 1) % r.p.length });
        }
        out.push({ s, last: m, pass });
      }
      return out;
    } catch (e) {
      console.warn('[Playdeck] replay does not fit this game', e);
      return null;
    }
  }

  /* ---------- the viewer: called by turnbased.js in mode 'replay' ---------- */
  function stage(root, ctx, def) {
    const r = ctx.session.replay;
    const fr = frames(def, r);
    if (!fr) {
      root.append(problem(T("This replay doesn't fit this version of the game.", 'Deze herhaling past niet bij deze versie van het spel.')));
      return;
    }
    const N = fr.length - 1;
    const players = r.p.map((p, i) => ({ name: p.n, avatar: p.a, color: p.c || App.profile.COLORS[i % 8] }));
    const matches = !r.f || App.hash(JSON.stringify(fr[N].s)).toString(36) === r.f;
    let i = 0, playing = false, timer = null, touched = false, speed = App.store.get('replay:speed', 1);

    const chips = players.map((p) => {
      const el = h('div', { class: 'tb-player' }, h('span', { class: 'sw', style: { background: p.color } }), h('div', { style: { minWidth: 0 } }, h('b', null, (p.avatar ? p.avatar + ' ' : '') + p.name), h('small', null, '')));
      el._sub = el.querySelector('small');
      return el;
    });
    const board = h('div', { class: 'board-stage rp-board', style: { width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' } });
    const msg = h('div', { class: 'g-msg rp-msg', 'aria-live': 'polite' });
    const api = {
      ctx, options: withTune(def, r.o), players, replay: true,
      get state() { return fr[i].s; },
      legal: (s) => def.rules.moves(s || fr[i].s),
      myTurn: () => false,
      move: () => false,
    };
    const scrub = h('input', { type: 'range', class: 'rp-scrub', min: 0, max: N, step: 1, value: 0, 'aria-label': T('Move', 'Zet') });
    const count = h('span', { class: 'rp-count' });
    const btn = (path, label, fn, cls) => h('button', { class: 'icon-btn bordered rp-btn ' + (cls || ''), 'aria-label': label, title: label, onclick: fn }, App.icon(path));
    const P = { first: '<path d="M6 5v14M18 6l-8 6 8 6z"/>', prev: '<path d="M15 6l-6 6 6 6"/>', next: '<path d="M9 6l6 6-6 6"/>', last: '<path d="M18 5v14M6 6l8 6-8 6z"/>' };
    const playBtn = btn('play', T('Play', 'Afspelen'), () => { touched = true; playing ? pause() : play(); }, 'rp-play');
    root.append(
      h('div', { class: 'tb-players' }, chips), board, msg,
      h('div', { class: 'rp-controls' },
        h('div', { class: 'rp-row' },
          btn(P.first, T('First position', 'Beginstand'), () => go(0, true), 'rp-first'),
          btn(P.prev, T('Previous move', 'Vorige zet'), () => go(i - 1, true), 'rp-prev'),
          playBtn,
          btn(P.next, T('Next move', 'Volgende zet'), () => go(i + 1, true), 'rp-next'),
          btn(P.last, T('Last move', 'Laatste zet'), () => go(N, true), 'rp-last')),
        h('div', { class: 'rp-row rp-track' }, scrub, count),
        h('div', { class: 'rp-row' }, h('span', { class: 'rp-label' }, T('Speed', 'Snelheid')),
          S.seg(SPEEDS, speed, (v) => { speed = v; App.store.set('replay:speed', v); if (playing) { clearTimeout(timer); timer = ctx.timeout(tick, delay()); } }))),
      h('div', { class: 'g-row rp-actions' },
        h('button', { class: 'btn', onclick: () => share(r) }, icon('share'), T('Share', 'Deel')),
        h('button', { class: 'btn', onclick: () => S.go('#/replay') }, T('All replays', 'Alle herhalingen')),
        h('button', { class: 'btn primary', onclick: () => S.go('#/' + r.g) }, icon('play'), T('Play ', 'Speel ') + App.byId[r.g].name)));
    const v = def.view.mount(board, api);

    function render() {
      const f = fr[i], s = f.s, res = def.rules.result(s);
      const over = i === N || !!res;
      chips.forEach((c, k) => {
        c.classList.toggle('turn', !res && s.turn === k);
        c._sub.textContent = res ? (res.winner === k ? T('winner', 'winnaar') : '') : s.turn === k ? T('to move', 'aan zet') : '';
      });
      try { v.render(s, { turn: s.turn, players, last: f.last, over, myTurn: false, result: res, localSeat: null, replay: true }); }
      catch (e) { console.warn('[Playdeck] replay render', e); }
      scrub.value = String(i);
      count.textContent = i === 0 ? T('Start', 'Begin') : T(`Move ${i} of ${N}`, `Zet ${i} van ${N}`);
      let text = '';
      if (f.pass != null) text = players[f.pass].name + T(' cannot move and passes', ' kan niet en past');
      if (i === N) {
        const w = res ? res.winner : r.w;
        text = w != null && w >= 0 && players[w] ? players[w].name + T(' wins!', ' wint!') : w === -1 ? T('Draw', 'Gelijkspel') : T('End of the recording', 'Einde van de opname');
        if (!matches) text += ' · ' + T('the game changed since this was recorded', 'het spel is veranderd sinds de opname');
      }
      msg.textContent = text;
      root.dataset.move = String(i);
      root.dataset.state = App.hash(JSON.stringify(s)).toString(36);
    }
    function go(n, user) {
      if (user) touched = true;
      n = Math.max(0, Math.min(N, n));
      if (user && playing && (n === N || n < i)) pause();
      if (n === i && user) return;
      i = n;
      render();
    }
    const delay = () => Math.round(900 / speed);
    function tick() {
      if (!playing) return;
      if (i >= N) return pause();
      go(i + 1);
      if (i >= N) return pause();
      timer = ctx.timeout(tick, delay());
    }
    function play() {
      if (i >= N) go(0);
      playing = true;
      playBtn.replaceChildren(App.icon('pause'));
      playBtn.setAttribute('aria-label', T('Pause', 'Pauze'));
      timer = ctx.timeout(tick, delay());
    }
    function pause() {
      playing = false;
      clearTimeout(timer);
      playBtn.replaceChildren(App.icon('play'));
      playBtn.setAttribute('aria-label', T('Play', 'Afspelen'));
    }
    scrub.addEventListener('input', () => { touched = true; if (playing) pause(); go(+scrub.value); });
    ctx.keys((e) => {
      if (e.key === 'ArrowLeft') go(i - 1, true);
      else if (e.key === 'ArrowRight') go(i + 1, true);
      else if (e.key === 'Home') go(0, true);
      else if (e.key === 'End') go(N, true);
      else if (e.key === ' ' && e.target === document.body) { e.preventDefault(); playing ? pause() : play(); }
      else return;
    });
    render();
    // starts playing by itself, unless the viewer already took the controls
    ctx.timeout(() => { if (!touched) play(); }, 600);
  }

  /* ---------- sharing: link and QR code ---------- */
  function share(r) {
    const code = encode(r);
    if (code.length > MAX_CODE) return App.toast(T('This game is too long to share as a link.', 'Dit potje is te lang om als link te delen.'));
    const url = link(code);
    const game = App.byId[r.g];
    const text = T(`Watch our game of ${game.name}: `, `Kijk ons potje ${game.name} terug: `) + r.p.map((p) => p.a + ' ' + p.n).join(T(' vs ', ' tegen '));
    let qr = null;
    if (url.length <= QR_MAX) try { qr = App.qr && App.qr.svg ? App.qr.svg(url, 3) : null; } catch (_e) { qr = null; }
    App.modal((close) => [
      S.art('play', 'ico-art'),
      h('h2', null, T('Share this replay', 'Deel deze herhaling')),
      h('p', { class: 'sub' }, T('Anyone with the link can watch the game move by move, also without Playdeck installed.', 'Iedereen met de link kan het potje zet voor zet terugkijken, ook zonder Playdeck geïnstalleerd.')),
      qr ? h('div', { class: 'qr-box', html: qr }) : h('p', { class: 'sub' }, T('Too long for a QR code; share the link instead.', 'Te lang voor een QR-code; deel de link.')),
      h('div', { class: 'code-box rp-link' }, h('code', null, url)),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: () => App.share({ text, url }).then((x) => (x === 'copied' || x === 'shared' ? close() : 0)) }, icon('copy'), T('Copy', 'Kopieer')),
        h('button', { class: 'btn primary', onclick: () => App.share({ text, url, title: T('Replay', 'Herhaling') }) }, icon('share'), T('Share', 'Deel'))),
    ]);
  }

  /* ---------- screens ---------- */
  function problem(text) {
    return S.placeholder({ big: true, alert: true, cls: 'rp-error', art: 'x', title: T("Can't show this replay", 'Deze herhaling kan niet worden getoond'), text,
      actions: [h('button', { class: 'btn', onclick: () => S.go('#/replay') }, T('Saved replays', 'Bewaarde herhalingen')), h('button', { class: 'btn primary', onclick: () => S.go('#/') }, T('Back to menu', 'Terug naar menu'))] });
  }
  function showError(root, text) {
    S.page(root, T('Replay', 'Herhaling'), null, [problem(text)], { back: () => S.go('#/replay') });
  }

  function open(root, r) {
    const at = location.hash;
    App.loadGame(r.g).then((game) => {
      if (location.hash !== at) return;
      if (!game) return showError(root, navigator.onLine ? T("This game couldn't be loaded.", 'Dit spel kon niet geladen worden.') : T("This game isn't on this device yet. Connect to the internet once to download it.", 'Dit spel staat nog niet op dit toestel. Maak één keer verbinding met internet om het te downloaden.'));
      if (!App.turnbased.def(game.id) || r.p.length < game.players.min || r.p.length > game.players.max) return showError(root, T("This link doesn't hold a replay of a board game.", 'Deze link bevat geen herhaling van een bordspel.'));
      S.mount(game, root, { mode: 'replay', replay: r, seed: r.s, options: r.o });
    });
  }

  const when = (t) => (t ? new Date(t).toLocaleString(App.locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
  function list(root) {
    const draw = () => {
      const all = App.replays.list();
      S.page(root, T('Replays', 'Herhalingen'), T('Your last board games on this device', 'Je laatste bordspellen op dit toestel'), [
        all.length ? h('div', { class: 'rp-list' }, all.map((r) => {
          const g = App.byId[r.g];
          if (!g) return null;
          const w = r.w != null && r.w >= 0 && r.p[r.w] ? r.p[r.w].n + T(' won', ' won') : r.w === -1 ? T('Draw', 'Gelijkspel') : '';
          return h('div', { class: 'rp-item' },
            S.gameIcon(g, 'sm'),
            h('button', { class: 'rp-open', onclick: () => S.go('#/replay/local/' + r.id) }, h('b', null, g.name), h('small', null, r.p.map((p) => p.a + ' ' + p.n).join(T(' vs ', ' tegen '))), h('small', null, [w, T(`${r.m.length} moves`, `${r.m.length} zetten`), when(r.t)].filter(Boolean).join(' · '))),
            h('button', { class: 'icon-btn', 'aria-label': T('Delete', 'Verwijder'), title: T('Delete', 'Verwijder'), onclick: () => { App.replays.remove(r.id); draw(); } }, icon('x')));
        })) : S.placeholder({ big: true, art: 'play', color: '#EE8E33', title: T('No replays yet', 'Nog geen herhalingen'), text: T('Finish a board game, like Tic-Tac-Toe or Four in a Row, and you can watch it again here.', 'Speel een bordspel uit, zoals Boter, kaas en eieren of Vier op een rij, en je kunt het hier terugkijken.'),
          actions: h('button', { class: 'btn primary', onclick: () => S.go('#/tic-tac-toe') }, icon('play'), T('Play Tic-Tac-Toe', 'Speel Boter, kaas en eieren')) }),
        h('p', { class: 'pg-note' }, T('The last 5 games per board game are kept, 20 in total.', 'De laatste 5 potjes per bordspel worden bewaard, 20 in totaal.')),
      ]);
    };
    draw();
  }

  function screen(root, param) {
    if (!param) return list(root);
    if (param.startsWith('local/')) {
      const r = App.replays.get(param.slice(6));
      return r ? open(root, r) : showError(root, T('This replay is no longer on this device.', 'Deze herhaling staat niet meer op dit toestel.'));
    }
    const d = decode(param);
    if (d.error) return showError(root, d.error === 'long' ? T('This replay link is too long.', 'Deze herhalingslink is te lang.') : T('This replay link is incomplete or damaged. Ask for the link again.', 'Deze herhalingslink is onvolledig of beschadigd. Vraag de link opnieuw op.'));
    open(root, d.replay);
  }

  S.replay = { screen, stage, encode, decode, frames, link, MAX_CODE };
})(window.App);
