/* Bordspelmotor. Een beurtspel levert alleen regels en een weergave aan;
   de motor regelt tegen de computer, samen op één toestel, Dichtbij en Online.

   App.registerBoardGame({
     id, name, cat, desc, icon, help?, css?, players: { min, max },
     options?: [{ key, label, choices: [[value, label]], def }],
     rules: {
       setup(rng, options, nPlayers) → state        // JSON-serialiseerbaar, met state.turn (index speler aan zet)
       moves(state) → move[]                         // legale zetten van de speler aan zet ([] = beurt overslaan niet mogelijk)
       apply(state, move) → state                    // puur: geef een nieuwe state terug
       result(state) → null | { winner: index | -1 } // -1 = gelijkspel
       evaluate?(state, player) → number             // voor de standaard-AI (minimax)
       ai?(state, level, rng) → move                 // eigen AI (overschrijft minimax)
       autoPass?: true                               // zonder zetten gaat de beurt automatisch door (Reversi)
       pass?(state) → state                          // hoe een beurt overgeslagen wordt
       valid?(state, move) → bool                    // voor spellen met te veel zetten om op te sommen (Woordbord);
                                                     // moves() geeft dan alleen [] als het spel voorbij is
     },
     view: { mount(el, api) → { render(state, info) } },
     undo?: false                                    // geen 'Ongedaan' tegen de computer (verborgen informatie)
   })

   api.move(m) doet een zet namens de speler aan zet (als die lokaal is),
   api.legal(state) geeft de legale zetten, api.ctx is de gewone game-context.

   Op je gemak (mode 'async'): een potje met twee spelers dat op de server staat. Elk speelt
   wanneer het uitkomt; de zetten worden vanaf de seed opnieuw afgespeeld, dus rules moet
   deterministisch zijn en zetten moeten klein en JSON-serialiseerbaar blijven. */
(function (App) {
  'use strict';
  /** Kleur voor de tegenstander: helder en duidelijk anders dan de eigen profielkleur. */
  const rival = (mine) => ['#D6453D', '#3A78C9', '#4E9F5E', '#EE8E33'].find((c) => c.toLowerCase() !== String(mine || '').toLowerCase());
  const { h, icon } = App;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const AI_LEVELS = [['0', 'Makkelijk'], ['1', 'Normaal'], ['2', 'Moeilijk']];

  /* ---------- standaard-AI: minimax met alpha-beta ---------- */
  function minimaxAI(rules, state, level, rng) {
    const ms = rules.moves(state);
    if (!ms.length) return null;
    if (level === 0 && rng.chance(0.6)) return rng.pick(ms);
    if (!rules.evaluate) return rng.pick(ms);
    const me = state.turn, depth = [1, 3, 5][level] || 3;
    const deadline = performance.now() + 900;
    function search(s, d, alpha, beta) {
      const r = rules.result(s);
      if (r) return r.winner === me ? 1e6 + d : r.winner === -1 ? 0 : -1e6 - d;
      if (d === 0 || performance.now() > deadline) return rules.evaluate(s, me);
      let list = rules.moves(s);
      if (!list.length) { if (!rules.autoPass) return rules.evaluate(s, me); return search(rules.pass ? rules.pass(s) : Object.assign({}, s, { turn: 1 - s.turn }), d - 1, alpha, beta); }
      const maxing = s.turn === me;
      let best = maxing ? -Infinity : Infinity;
      for (const m of list) {
        const v = search(rules.apply(s, m), d - 1, alpha, beta);
        if (maxing) { best = Math.max(best, v); alpha = Math.max(alpha, v); } else { best = Math.min(best, v); beta = Math.min(beta, v); }
        if (beta <= alpha) break;
      }
      return best;
    }
    let best = null, bv = -Infinity;
    for (const m of rng.shuffle(ms.slice())) {
      const v = search(rules.apply(state, m), depth - 1, -Infinity, Infinity) + rng.next() * 0.01;
      if (v > bv) { bv = v; best = m; }
    }
    return best;
  }

  const css = `
  .tb-players { display: flex; gap: 8px; width: 100%; max-width: 520px; }
  .tb-player { flex: 1; display: flex; align-items: center; gap: 9px; padding: 8px 12px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); transition: border-color .2s, box-shadow .2s; min-width: 0; }
  .tb-player > div { min-width: 0; }
  .tb-player b { display: block; font-size: 14px; font-weight: 620; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tb-player small { display: block; font-size: 11.5px; color: var(--muted); }
  .tb-player .sw { width: 14px; height: 14px; border-radius: 50%; flex: none; }
  .tb-player.turn { border-color: var(--ink); box-shadow: 0 0 0 1px var(--ink); }
  @media (max-width: 520px) { .tb-players:has(.tb-player:nth-child(3)) { display: grid; grid-template-columns: 1fr 1fr; } }
  .tb-player .sc { margin-left: auto; font-weight: 680; font-variant-numeric: tabular-nums; font-size: 17px; }
  .tb-setup { width: 100%; max-width: 520px; display: flex; flex-direction: column; gap: 10px; }
  .tb-mode { display: flex; align-items: center; gap: 14px; padding: 16px; border-radius: 16px; border: 1px solid var(--line); background: var(--surface); cursor: pointer; text-align: left; transition: border-color .15s, transform .15s; width: 100%; }
  .tb-mode:hover { border-color: var(--line-2); transform: translateY(-1px); }
  .tb-mode .gi { width: 44px; height: 44px; }
  .tb-mode b { display: block; font-size: 15px; font-weight: 620; }
  .tb-mode small { color: var(--muted); font-size: 13px; }
  .tb-mode .chev { margin-left: auto; color: var(--muted); width: 18px; height: 18px; flex: none; }
  .tb-opts { display: flex; flex-direction: column; gap: 8px; align-items: center; padding: 6px 0 4px; }
  .tb-opts label { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); font-weight: 600; }
  `;

  /** Standaardlevels voor een bordspel: 30 potjes tegen de computer die steeds sterker speelt,
      langs de varianten van het spel. Een spel kan eigen `levels` meegeven (of false voor geen levels). */
  function defaultLevels(def) {
    const opts = def.options || [];
    return {
      count: 30,
      worlds: [['Oefenen', 1], ['Uitdaging', 9], ['Meesterklasse', 21]],
      get(n) {
        const ai = n <= 8 ? '0' : n <= 20 ? '1' : '2';
        const options = { ai };
        const labels = [];
        opts.forEach((o, k) => { const c = o.choices[(n - 1 + k) % o.choices.length]; options[o.key] = c[0]; if (o.choices.length > 1) labels.push(c[1]); });
        return { options, goal: 'Win van de computer (' + AI_LEVELS.find((l) => l[0] === ai)[1].toLowerCase() + (labels.length ? ', ' + labels.join(', ') : '') + ')' };
      },
    };
  }

  App.registerBoardGame = function (def) {
    const { rules, view } = def;
    const game = {
      id: def.id, name: def.name, cat: def.cat || 'Bord', desc: def.desc, icon: def.icon,
      help: def.help, tags: def.tags, badge: def.badge, order: def.order, art: def.art,
      players: def.players || { min: 2, max: 2 }, online: def.online !== false, setup: true,
      async: def.async !== false && def.online !== false,
      css: css + (def.css || ''),
      bestLabel: (rec) => { const w = rec.get('stat:aiwins', 0); return w ? w + '× gewonnen van de computer' : null; },
      achievements: def.achievements,
      levels: def.levels === false ? undefined : def.levels || defaultLevels(def),
      mount(root, ctx) {
        const mode = ctx.mode;
        if (mode === 'level') {
          const me = App.profile.active(), lv = +(ctx.option('ai', '1'));
          return startMatch(root, ctx, { kind: 'ai', level: lv, seed: ctx.seed, players: [{ name: me.name, avatar: me.avatar, color: me.color, local: true }, { name: 'Computer', avatar: '🤖', color: rival(me.color), ai: true }] });
        }
        if (mode === 'nearby' || mode === 'online') return startNet(root, ctx);
        if (mode === 'async') return startAsync(root, ctx);
        if (mode === 'local' && ctx.players) return startMatch(root, ctx, { kind: 'local', players: ctx.players });
        return setupScreen(root, ctx);
      },
    };

    function optionControls(ctx) {
      return (def.options || []).map((o) => h('div', { class: 'tb-opts' }, h('label', null, o.label), ctx.optionSeg(o.key, o.choices, o.def)));
    }
    function readOptions(ctx) {
      const out = {};
      (def.options || []).forEach((o) => (out[o.key] = ctx.option(o.key, o.def)));
      return out;
    }

    /* ---------- keuze: tegen wie? ---------- */
    function setupScreen(root, ctx) {
      const me = App.profile.active();
      const level = ctx.option('ai', '1');
      const TB_ART = { bolt: 'robot', users: 'friends', wifi: 'nearby', globe: 'online' };
      const modeBtn = (ic, title, sub, fn, color) => h('button', { class: 'tb-mode', onclick: fn },
        App.shell.art ? App.shell.art(TB_ART[ic] || ic, 'tb-art') : h('div', { class: 'gi', style: { '--c': color || 'var(--accent)' } }, icon(ic)), h('div', null, h('b', null, title), h('small', null, sub)), icon('arrowR', 'chev'));
      root.append(h('div', { class: 'tb-setup' },
        ...optionControls(ctx),
        h('div', { class: 'tb-opts' }, h('label', null, 'Computer'), ctx.optionSeg('ai', AI_LEVELS, '1')),
        modeBtn('bolt', 'Tegen de computer', 'Niveau ' + AI_LEVELS.find((l) => l[0] === level)[1].toLowerCase(), () => {
          root.replaceChildren();
          const lv = +level;
          startMatch(root, ctx, { kind: 'ai', level: lv, players: [{ name: me.name, avatar: me.avatar, color: me.color, local: true }, { name: 'Computer', avatar: '🤖', color: rival(me.color), ai: true }] });
        }, 'var(--c-arcade)'),
        modeBtn('users', 'Samen op dit toestel', 'Om de beurt, ' + (game.players.max > 2 ? game.players.min + ' tot ' + game.players.max + ' spelers' : 'met z\'n tweeën'), () => App.shell.pickPlayers(game, (players) => { root.replaceChildren(); startMatch(root, ctx, { kind: 'local', players }); }), 'var(--c-bord)'),
        game.online ? modeBtn('wifi', 'Dichtbij', 'Twee toestellen, geen internet nodig', () => App.shell.go('#/nearby/' + game.id), 'var(--c-woord)') : null,
        game.online ? modeBtn('globe', 'Online', 'Speel tegen een vriend op afstand', () => App.shell.go('#/online/' + game.id), 'var(--c-kaart)') : null,
        game.async ? modeBtn('clock', 'Op je gemak', 'Om de beurt, met een melding als je aan zet bent', () => App.shell.go('#/beurten/nieuw/' + game.id), 'var(--c-logica)') : null));
    }

    /* ---------- een potje ---------- */
    function startMatch(root, ctx, cfg) {
      const options = cfg.options || readOptions(ctx);
      const players = cfg.players.map((p, i) => Object.assign({ color: App.profile.COLORS[i % 8] }, p));
      let state = rules.setup(App.makeRng(cfg.seed != null ? cfg.seed : ctx.seed), options, players.length);
      const history = [state];
      let over = false, last = null, busy = false, undos = 0, played = 0;
      const legal = (s, m) => (rules.valid ? rules.moves(s).length > 0 && rules.valid(s, m) : rules.moves(s).some((x) => same(x, m)));
      const score = cfg.score || players.map(() => 0);

      const chips = players.map((p, i) => {
        const sc = h('span', { class: 'sc' }, score[i] || '');
        const el = h('div', { class: 'tb-player' }, h('span', { class: 'sw', style: { background: p.color } }), h('div', { style: { minWidth: 0 } }, h('b', null, (p.avatar ? p.avatar + ' ' : '') + p.name), h('small', null, '')), sc);
        el._sub = el.querySelector('small'); el._sc = sc;
        return el;
      });
      const msg = h('div', { class: 'g-msg' });
      const stage = h('div', { class: 'board-stage', style: { width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' } });
      const tools = h('div', { class: 'g-row' });
      root.append(h('div', { class: 'tb-players' }, chips), stage, msg, tools);

      const isLocalTurn = () => !over && !busy && players[state.turn] && (players[state.turn].local || cfg.kind === 'local');
      const api = {
        ctx, options, players,
        get state() { return state; },
        legal: (s) => rules.moves(s || state),
        myTurn: isLocalTurn,
        /** Doe een zet namens de speler aan zet. Geeft false terug als de zet niet mag. */
        move(m) {
          if (!isLocalTurn()) return false;
          if (!legal(state, m)) { App.sfx.bad(); return false; }
          play(m, true);
          return true;
        },
      };
      const v = view.mount(stage, api);

      function info() {
        return { turn: state.turn, players, last, over, myTurn: isLocalTurn(), result: rules.result(state), localSeat: cfg.seat };
      }
      function render() {
        chips.forEach((c, i) => {
          c.classList.toggle('turn', !over && state.turn === i);
          c._sub.textContent = over ? '' : state.turn === i ? (players[i].ai ? 'denkt na…' : players[i].remote ? 'is aan zet' : 'aan zet') : '';
          if (rules.score) c._sc.textContent = rules.score(state, i);
        });
        v.render(state, info());
      }
      /** Zet toepassen plus automatisch passen; geeft de uitslag terug (of null). */
      function step(m, quiet) {
        state = rules.apply(state, m);
        last = m; played++;
        history.push(state);
        let r = rules.result(state);
        if (!r && !rules.moves(state).length && rules.autoPass) {
          const who = players[state.turn].name;
          state = rules.pass ? rules.pass(state) : Object.assign({}, state, { turn: (state.turn + 1) % players.length });
          history.push(state);
          if (!quiet) App.toast(who + ' kan niet en past');
          r = rules.result(state);
        }
        return r;
      }
      function play(m, local) {
        const r = step(m);
        App.sfx.tap();
        if (local && cfg.net) cfg.net.send({ t: 'move', n: history.length - 1, m });
        if (local && cfg.onMove) cfg.onMove(m, played - 1, state.turn, r ? r.winner : null);
        if (r) return end(r);
        render();
        maybeAI();
      }
      function maybeAI() {
        const p = players[state.turn];
        if (over || !p.ai) return;
        busy = true; render();
        ctx.timeout(() => {
          const m = rules.ai ? rules.ai(state, cfg.level, ctx.rng) : minimaxAI(rules, state, cfg.level, ctx.rng);
          busy = false;
          if (m != null) play(m, false); else render();
        }, 380 + ctx.rand(320));
      }
      function end(r, quiet) {
        over = true;
        render();
        const winner = r.winner >= 0 ? players[r.winner] : null;
        if (winner) score[r.winner] = (score[r.winner] || 0) + 1;
        chips.forEach((c, i) => (c._sc.textContent = score[i] || (rules.score ? rules.score(state, i) : '')));
        const resigned = r.resigned != null ? players[r.resigned] : null;
        msg.replaceChildren(resigned ? h('span', null, h('b', null, resigned.name), ' heeft opgegeven') : winner ? h('span', null, h('b', null, winner.name), ' wint!') : 'Gelijkspel');
        tools.replaceChildren(h('button', { class: 'btn primary', onclick: ctx.mode === 'level' ? () => ctx.restart() : rematch }, icon('restart'), ctx.mode === 'level' ? 'Opnieuw' : 'Nog een potje'));
        if (quiet) return; // al eerder afgerond (Op je gemak: potje opnieuw geopend)
        const iWon = winner && (winner.local || cfg.kind === 'local') && !winner.ai;
        if (cfg.kind === 'ai' && winner && !winner.ai) App.records(game.id).set('stat:aiwins', App.records(game.id).get('stat:aiwins', 0) + 1);
        let pending = null;
        const show = () => {
          pending = null;
          const opts = Object.assign({}, options, cfg.kind === 'ai' ? { ai: String(cfg.level) } : {});
          const text = cfg.kind === 'local' ? (winner ? winner.name + ' wint dit potje.' : 'Niemand wint dit potje.') : '';
          ctx.finish({ hints: undos, winner: r.winner, winnerPlayer: winner, win: cfg.kind === 'local' ? !!winner : r.winner === -1 ? undefined : !!iWon, title: winner ? (cfg.kind === 'local' ? winner.name + ' wint!' : iWon ? 'Gewonnen!' : 'Verloren') : 'Gelijkspel', text, options: opts, players: players.length, onAgain: rematch, again: 'Nog een potje' });
        };
        pending = ctx.timeout(show, 700);
        // start de tegenstander al een revanche voor het eindscherm er is: uitslag nu vastleggen, scherm niet tonen
        flushEnd = () => { if (pending) { clearTimeout(pending); show(); } };
      }
      let flushEnd = () => {};
      const round = cfg.round || 0;
      function rematch() {
        if (cfg.onRematch) { flushEnd(); return cfg.onRematch(); }
        if (cfg.net) cfg.net.send({ t: 'rematch', r: round + 1 });
        doRematch();
      }
      function doRematch() {
        flushEnd();
        document.querySelectorAll('.modal-bg').forEach((m) => m.remove());
        root.replaceChildren();
        // wissel wie begint door de spelersvolgorde te draaien voor lokaal en AI
        const next = Object.assign({}, cfg, { score, seed: App.randomSeed(), round: round + 1 });
        if (cfg.net) next.seed = (cfg.seed + 1) >>> 0;
        if (!cfg.net) { next.players = cfg.players.slice(1).concat(cfg.players[0]); next.score = score.slice(1).concat(score[0]); }
        ctx.finishedReset && ctx.finishedReset();
        startMatch(root, ctx, next);
      }

      if (cfg.kind === 'ai' && def.undo !== false) {
        tools.append(
          ctx.btn('Ongedaan', () => {
            if (over || busy) return;
            // terug tot het weer jouw beurt is
            undos++;
            do { history.pop(); } while (history.length > 1 && !players[history[history.length - 1].turn].local);
            state = history[history.length - 1]; last = null; render();
          }, '', 'undo'));
      }
      if (cfg.net) {
        // een transport leeft langer dan één potje: registreer de handlers één keer
        // en laat ze altijd het lopende potje bedienen, anders stapelen ze zich op bij elke revanche
        const net = cfg.net;
        net._tb = {
          msg(msg) {
            if (msg.t === 'move' && !over) {
              if (!legal(state, msg.m)) return console.warn('ongeldige zet van tegenstander', msg);
              play(msg.m, false);
            } else if (msg.t === 'rematch') {
              // beide spelers kunnen tegelijk op revanche drukken: alleen een nieuwere ronde telt
              if ((msg.r == null ? round + 1 : msg.r) > round) doRematch();
            } else if (msg.t === 'bye') App.toast((players.find((p) => p.remote) || {}).name + ' heeft het spel verlaten');
          },
          close() { if (!over) App.toast('Verbinding verbroken'); },
        };
        if (!net._tbBound) {
          net._tbBound = true;
          net.onMessage((msg) => net._tb.msg(msg));
          net.onClose && net.onClose(() => net._tb.close());
        }
      }
      // Op je gemak: eerdere zetten stil opnieuw afspelen
      let done = null;
      (cfg.replay || []).forEach((m) => { if (!done) done = step(m, true); });
      if (cfg.resigned != null && !done) done = { winner: 1 - cfg.resigned, resigned: cfg.resigned };
      if (done) { end(done, cfg.recorded); return ctl(); }
      render();
      maybeAI();
      return ctl();
      function ctl() {
        return {
          get state() { return state; }, get played() { return played; }, get over() { return over; },
          /** Zet van de tegenstander (Op je gemak). Geeft false als hij niet klopt. */
          receive(m) {
            if (over || players[state.turn].local || !legal(state, m)) return false;
            play(m, false);
            return true;
          },
          resign(seat) { if (!over) end({ winner: 1 - seat, resigned: seat }); },
        };
      }
    }

    /* ---------- Op je gemak: het potje komt van de server (js/shell/turns.js) ---------- */
    function startAsync(root, ctx) {
      const a = ctx.session.async;
      const me = App.profile.active();
      const ps = a.players.map((p, i) => i === a.seat
        ? { name: me.name, avatar: me.avatar, color: me.color, local: true }
        : { name: (p && p.name) || 'Tegenstander', avatar: (p && p.avatar) || '🙂', color: rival(me.color), remote: true });
      const doneKey = 'async:done:' + a.id;
      const recorded = a.status === 'done' && !!App.profile.get(doneKey, false);
      const hooks = ctx.session.asyncHooks || {};
      const m = startMatch(root, ctx, {
        kind: 'async', seed: a.seed, options: Object.assign(readOptions(ctx), a.options), players: ps, seat: a.seat,
        replay: a.moves, resigned: a.resigned, recorded,
        onMove: (mv, n, next, winner) => hooks.send && hooks.send(mv, n, next, winner),
        onRematch: hooks.rematch,
      });
      if (a.status === 'done') App.profile.set(doneKey, true);
      hooks.attach && hooks.attach(m, () => App.profile.set(doneKey, true));
      return m;
    }

    /* ---------- Dichtbij / Online: de transport komt van de lobby ---------- */
    function startNet(root, ctx) {
      const net = ctx.net, s = ctx.session;
      if (!net) { root.append(h('p', { class: 'g-msg' }, 'Geen verbinding.')); return; }
      const me = App.profile.active();
      const meP = { name: me.name, avatar: me.avatar, color: me.color, local: true };
      const them = { name: s.opponent || 'Tegenstander', avatar: s.opponentAvatar || '🙂', color: rival(me.color), remote: true };
      const players = s.host ? [meP, them] : [them, meP];
      startMatch(root, ctx, { kind: 'net', net, seed: s.seed, options: s.options || readOptions(ctx), players, seat: s.host ? 0 : 1 });
      ctx.cleanup(() => { try { net.send({ t: 'bye' }); } catch (e) {} });
    }

    App.register(game);
    return game;
  };

  App.turnbased = { minimaxAI };
})(window.App);
