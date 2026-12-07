/* Spelavond: met 2 tot 8 spelers op één toestel een reeks rondes spelen.
   - Spellen met players (bordspellen e.d.) worden samen gespeeld (session.mode 'local').
   - Puzzels en arcade met een score spelen alle spelers om de beurt met dezelfde seed.
   Na elke ronde punten (3/2/1), aan het eind een podium. Ook S.pickPlayers woont hier. */
(function (App) {
  'use strict';
  const { h, icon } = App;
  const S = App.shell;
  const PR = App.progress;
  const POINTS = [3, 2, 1];
  const GUEST_AV = ['🐻', '🐰', '🦝', '🐮', '🐷', '🐵', '🐔', '🦦'];

  /* ---------- spelers kiezen ---------- */
  function playerPicker(min, max, initial) {
    const chosen = (initial || []).slice();
    const box = h('div', { class: 'pp' });
    const draw = () => {
      const profiles = App.profile.list();
      const isOn = (p) => chosen.some((c) => c.id === p.id);
      const guests = chosen.filter((c) => c.guest);
      box.replaceChildren(
        h('div', { class: 'pp-list' },
          profiles.map((p) => h('button', { class: 'pf-chip' + (isOn(p) ? ' active' : ''), onclick: () => {
            if (isOn(p)) chosen.splice(chosen.findIndex((c) => c.id === p.id), 1);
            else if (chosen.length < max) chosen.push({ id: p.id, name: p.name, avatar: p.avatar, color: p.color, profile: p.id });
            else App.toast('Maximaal ' + max + ' spelers');
            draw();
          } }, App.profile.avatar(p, 26), p.name)),
          guests.map((g) => h('button', { class: 'pf-chip active', title: 'Verwijder', onclick: () => { chosen.splice(chosen.indexOf(g), 1); draw(); } }, App.profile.avatar(g, 26), g.name, icon('x', 'pp-x')))),
        chosen.length < max ? addGuest() : null,
        h('p', { class: 'pg-note' }, chosen.length + ' van ' + max + ' spelers' + (chosen.length < min ? ' · kies er minstens ' + min : '')));
    };
    function addGuest() {
      const input = h('input', { class: 'input', placeholder: 'Naam van een gast', maxlength: 16 });
      const add = () => {
        const n = input.value.trim();
        if (!n) return input.focus();
        const i = chosen.length;
        chosen.push({ id: 'g' + Date.now().toString(36) + i, name: n, avatar: GUEST_AV[i % GUEST_AV.length], color: App.profile.COLORS[(i + 3) % 8], guest: true });
        draw();
        setTimeout(() => { const el = box.querySelector('input'); el && el.focus(); }, 0);
      };
      input.addEventListener('keydown', (e) => e.key === 'Enter' && add());
      return h('div', { class: 'g-row pp-add' }, input, h('button', { class: 'btn', onclick: add }, icon('plus'), 'Gast'));
    }
    draw();
    return { el: box, chosen };
  }

  /** Spelerskeuze voor een spel samen op één toestel. cb(players) met { name, avatar, color, local }. */
  S.pickPlayers = function (game, cb) {
    const pl = game.players || { min: 2, max: 2 };
    const me = App.profile.active();
    const pick = playerPicker(pl.min, pl.max, [{ id: me.id, name: me.name, avatar: me.avatar, color: me.color, profile: me.id }]);
    App.modal((close) => [
      h('div', { class: 'ico info' }, icon('users')),
      h('h2', null, 'Wie spelen er mee?'),
      h('p', { class: 'sub' }, game.name + ' · ' + (pl.min === pl.max ? pl.min + ' spelers' : pl.min + ' tot ' + pl.max + ' spelers') + '. Kies spelers op dit toestel of voeg gasten toe.'),
      pick.el,
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: close }, 'Annuleer'),
        h('button', { class: 'btn primary', onclick: () => {
          if (pick.chosen.length < pl.min) return App.toast('Kies minstens ' + pl.min + ' spelers');
          close();
          cb(pick.chosen.map((p) => ({ name: p.name, avatar: p.avatar, color: p.color, local: true, profile: p.profile })));
        } }, 'Start')),
    ]);
  };

  /* ---------- welke spellen passen in een spelavond? ---------- */
  const togetherOk = (g, n) => g.players && g.players.max >= 2 && n >= g.players.min && n <= g.players.max;
  const turnsOk = (g) => g.score && g.duel !== false && g.party !== false;
  function partyGames(n) {
    return App.games.filter((g) => togetherOk(g, n) || turnsOk(g));
  }

  /* ---------- het spelavondscherm ---------- */
  let party = null; // { players, rounds: [gameId], round, points: [], log: [] }

  S.screens.party = function (root) {
    if (party && party.round < party.rounds.length) return between(root);
    setup(root);
  };

  function setup(root) {
    const last = App.store.get('party:last', null);
    const pick = playerPicker(2, 8, last ? last.players : [App.profile.active()].map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color, profile: p.id })));
    let count = (last && last.count) || 4;
    let selected = new Set(last ? last.games : []);
    const gamesBox = h('div', { class: 'party-games' });
    const drawGames = () => {
      const n = Math.max(2, pick.chosen.length);
      const list = partyGames(n);
      gamesBox.replaceChildren(...list.map((g) => h('button', { class: 'party-g' + (selected.has(g.id) ? ' on' : ''), onclick: (e) => {
        selected.has(g.id) ? selected.delete(g.id) : selected.add(g.id);
        e.currentTarget.classList.toggle('on');
      } }, S.gameIcon(g, 'sm'), h('div', null, h('b', null, g.name), h('small', null, togetherOk(g, n) ? 'Samen' : 'Om de beurt')), h('span', { class: 'party-tick' }, icon('check')))));
    };
    pick.el.addEventListener('click', () => setTimeout(drawGames, 0));
    drawGames();

    S.page(root, 'Spelavond', '2 tot 8 spelers op één toestel', [
      h('div', { class: 'party-hero' },
        h('div', { class: 'ph-ic' }, icon('trophy')),
        h('div', null, h('b', null, 'Wie wordt vanavond de kampioen?'),
          h('small', null, 'Speel een paar rondes. Bordspellen speel je samen, puzzels en arcade om de beurt met exact dezelfde puzzel. De winnaar van elke ronde krijgt 3 punten, de tweede 2, de derde 1.'))),
      h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, 'Spelers'), pick.el),
      h('section', { class: 'pg-sec' }, h('h2', { class: 'pg-h' }, 'Aantal rondes'),
        S.seg([[3, '3'], [4, '4'], [5, '5'], [7, '7']], count, (v) => (count = v))),
      h('section', { class: 'pg-sec' },
        h('div', { class: 'pg-h-row' }, h('h2', { class: 'pg-h' }, 'Spellen'), h('button', { class: 'btn sm', onclick: () => { selected = new Set(); drawGames(); } }, 'Wis keuze')),
        h('p', { class: 'pg-note' }, 'Kies je favorieten, of laat het leeg voor een verrassing.'), gamesBox),
      h('button', { class: 'btn primary block lg', onclick: () => {
        const players = pick.chosen.slice();
        if (players.length < 2) return App.toast('Kies minstens 2 spelers');
        const n = players.length;
        let pool = partyGames(n).filter((g) => !selected.size || selected.has(g.id)).map((g) => g.id);
        if (!pool.length) return App.toast('Geen geschikte spellen voor ' + n + ' spelers');
        const rounds = [];
        let bag = [];
        while (rounds.length < count) {
          if (!bag.length) bag = App.shuffle(pool.slice());
          const id = bag.pop();
          if (rounds[rounds.length - 1] === id && pool.length > 1) { bag.unshift(id); continue; }
          rounds.push(id);
        }
        App.store.set('party:last', { players, count, games: [...selected] });
        party = { players, rounds, round: 0, points: players.map(() => 0), log: [] };
        between(root);
      } }, icon('play'), 'Start de spelavond'),
    ]);
  }

  /* ---------- scorebord tussen de rondes ---------- */
  function standings() {
    return party.players.map((p, i) => ({ p, i, pts: party.points[i] })).sort((a, b) => b.pts - a.pts);
  }
  function board(highlight) {
    const st = standings();
    return h('div', { class: 'party-board' }, st.map((r, k) => h('div', { class: 'pb-row' + (highlight && highlight[r.i] ? ' up' : '') },
      h('span', { class: 'lb-rank' }, k > 0 && st[k - 1].pts === r.pts ? '' : k + 1),
      App.profile.avatar(r.p, 30), h('b', null, r.p.name),
      highlight && highlight[r.i] ? h('span', { class: 'pb-plus' }, '+' + highlight[r.i]) : null,
      h('span', { class: 'lb-sc' }, r.pts + ' pt'))));
  }

  function between(root, highlight, roundText) {
    if (party.round >= party.rounds.length) return podium(root);
    const g = App.byId[party.rounds[party.round]];
    if (!g) { party.round++; return between(root, highlight, roundText); }
    const n = party.players.length;
    const together = togetherOk(g, n);
    S.page(root, 'Spelavond', 'Ronde ' + (party.round + 1) + ' van ' + party.rounds.length, [
      roundText ? h('div', { class: 'party-last' }, roundText) : null,
      board(highlight),
      h('div', { class: 'party-next' },
        h('small', null, 'Volgende ronde'),
        h('div', { class: 'pn-game' }, S.gameIcon(g), h('div', null, h('b', null, g.name), h('small', null, together ? 'Samen spelen' : 'Om de beurt, iedereen dezelfde puzzel'))),
        h('div', { class: 'pn-dots' }, party.rounds.map((id, i) => h('i', { class: i < party.round ? 'done' : i === party.round ? 'now' : '' })))),
      h('button', { class: 'btn primary block lg', onclick: () => (together ? playTogether(root, g) : playTurns(root, g)) }, icon('play'), 'Speel ' + g.name),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: () => { party.round++; between(root); } }, 'Ronde overslaan'),
        h('button', { class: 'btn', onclick: () => { if (confirm('Spelavond stoppen? De stand gaat verloren.')) { party = null; S.go('#/'); } } }, 'Stoppen')),
    ], { back: () => S.go('#/') });
  }

  /* ---------- samen spelen ---------- */
  function playTogether(root, g) {
    const players = party.players.map((p) => ({ name: p.name, avatar: p.avatar, color: p.color, local: true }));
    S.mount(g, root, {
      mode: 'local', players, party: true,
      onFinish(o) {
        let order = null;
        if (Array.isArray(o.ranking)) order = o.ranking;
        else if (Array.isArray(o.points)) order = party.players.map((_, i) => i).sort((a, b) => o.points[b] - o.points[a]);
        const plus = party.players.map(() => 0);
        let text;
        if (order) {
          order.slice(0, 3).forEach((pi, k) => { if (pi >= 0) plus[pi] += POINTS[k]; });
          text = party.players[order[0]].name + ' wint ' + g.name;
        } else if (o.winner != null && o.winner >= 0) {
          plus[o.winner] = POINTS[0];
          text = party.players[o.winner].name + ' wint ' + g.name;
        } else {
          plus.fill(1);
          text = g.name + ' eindigt gelijk: iedereen 1 punt';
        }
        roundDone(root, g, plus, text);
      },
    });
  }

  /* ---------- om de beurt (zelfde seed) ---------- */
  function playTurns(root, g) {
    const seed = App.randomSeed();
    const results = [];
    let options = null;
    const next = (i) => {
      if (i >= party.players.length) return scoreTurns(root, g, results);
      const p = party.players[i];
      S.unmount();
      S.page(root, 'Spelavond', g.name, [
        h('div', { class: 'party-handoff' },
          App.profile.avatar(p, 88),
          h('h1', null, 'Geef het toestel aan ' + p.name),
          h('p', { class: 'sub' }, i === 0 ? 'Iedereen speelt dezelfde puzzel. Niet meekijken!' : (i + 1) + 'e van ' + party.players.length + ' spelers'),
          h('button', { class: 'btn primary lg', onclick: () => {
            S.mount(g, root, {
              mode: 'party', seed, options, player: p,
              onFinish(o, ctx) {
                if (!options) options = o.options || null;
                results[i] = { win: o.win !== false, score: o.score };
                App.toast(p.name + ': ' + (o.win === false ? 'niet gehaald' : PR.formatScore(g, o.score)));
                setTimeout(() => next(i + 1), 700);
              },
            });
          } }, 'Ik ben ' + p.name + ', start')),
      ], { back: () => between(root) });
    };
    next(0);
  }

  function scoreTurns(root, g, results) {
    const min = g.score.better === 'min';
    const order = party.players.map((_, i) => i).sort((a, b) => {
      const ra = results[a] || {}, rb = results[b] || {};
      if (ra.win !== rb.win) return ra.win ? -1 : 1;
      if (ra.score == null || rb.score == null) return 0;
      return min ? ra.score - rb.score : rb.score - ra.score;
    });
    const plus = party.players.map(() => 0);
    let k = 0;
    order.forEach((pi, pos) => {
      const prev = order[pos - 1];
      const tie = pos > 0 && results[prev].win === results[pi].win && results[prev].score === results[pi].score;
      if (!tie) k = pos;
      if (results[pi].win && k < 3) plus[pi] = POINTS[k];
    });
    const best = order[0];
    const text = h('div', { class: 'party-res' }, order.map((pi) => h('div', null,
      h('span', null, party.players[pi].avatar + ' ' + party.players[pi].name),
      h('b', null, results[pi].win ? PR.formatScore(g, results[pi].score) : 'niet gehaald'))));
    roundDone(root, g, plus, results[best].win ? party.players[best].name + ' wint ' + g.name : null, text);
  }

  function roundDone(root, g, plus, title, detail) {
    S.unmount();
    plus.forEach((v, i) => (party.points[i] += v));
    party.log.push({ game: g.id, plus });
    party.round++;
    App.sfx.win();
    between(root, plus, h('div', null, title ? h('b', null, title) : h('b', null, g.name + ' is klaar'), detail || null));
  }

  /* ---------- podium ---------- */
  function podium(root) {
    const st = standings();
    const champ = st[0];
    const shared = st.filter((r) => r.pts === champ.pts);
    // voortgang: elke profielspeler krijgt de spelavond op zijn naam
    const active = App.profile.active().id;
    party.players.forEach((p, i) => {
      if (!p.profile) return;
      App.profile.setActive(p.profile);
      PR.record({ game: 'party', mode: 'party-end', win: party.points[i] === champ.pts, players: party.players.length });
    });
    App.profile.setActive(active);
    App.confetti(); App.sfx.win(); App.vibrate([10, 40, 10]);
    const order = [st[1], st[0], st[2]].filter(Boolean);
    const done = party;
    party = null;
    S.page(root, 'Spelavond', 'Eindstand', [
      h('div', { class: 'podium' }, order.map((r) => h('div', { class: 'pd pd-' + (st.indexOf(r) + 1) },
        App.profile.avatar(r.p, st.indexOf(r) === 0 ? 72 : 52), h('b', null, r.p.name), h('small', null, r.pts + ' pt'),
        h('div', { class: 'pd-block' }, st.indexOf(r) + 1)))),
      h('h1', { class: 'party-champ' }, shared.length > 1 ? 'Gedeelde winst: ' + shared.map((r) => r.p.name).join(' en ') : champ.p.name + ' is de kampioen!'),
      st.length > 3 ? h('div', { class: 'party-board' }, st.slice(3).map((r, k) => h('div', { class: 'pb-row' }, h('span', { class: 'lb-rank' }, k + 4), App.profile.avatar(r.p, 26), h('b', null, r.p.name), h('span', { class: 'lb-sc' }, r.pts + ' pt')))) : null,
      h('div', { class: 'party-recap' }, done.log.map((l) => {
        const g = App.byId[l.game];
        const w = l.plus.indexOf(Math.max(...l.plus));
        return h('div', null, h('span', null, g ? g.name : l.game), h('b', null, Math.max(...l.plus) ? done.players[w].avatar + ' ' + done.players[w].name : 'niemand'));
      })),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: () => S.go('#/') }, 'Menu'),
        h('button', { class: 'btn primary', onclick: () => S.screens.party(root) }, 'Nieuwe spelavond')),
      h('button', { class: 'btn block', onclick: () => App.share({ text: '🏆 Spelavond in Speelkamer\n' + st.map((r, k) => (k + 1) + '. ' + r.p.avatar + ' ' + r.p.name + ' · ' + r.pts + ' pt').join('\n'), url: location.origin + location.pathname }) }, icon('share'), 'Deel de uitslag'),
    ]);
  }
})(window.App);
