/* Level map (#/<id>/levels), the level bar in a game and the end screen of a level. */
(function (App) {
  'use strict';
  const { h, icon } = App;
  const S = App.shell;
  const L = App.levels;
  const T = App.T;

  const starRow = (n, cls) => h('span', { class: 'lv-stars ' + (cls || '') }, [0, 1, 2].map((i) => icon(i < n ? 'starFill' : 'star', i < n ? 'on' : '')));

  /* ---------- level map ---------- */
  S.screens.levels = function (root, game) {
    const t = L.totals(game), top = L.unlocked(game), d = L.data(game.id);
    const worlds = game.levels.worlds && game.levels.worlds.length ? game.levels.worlds : defaultWorlds(game.levels.count);
    const groups = worlds.map(([name, from], i) => {
      const to = i + 1 < worlds.length ? worlds[i + 1][1] - 1 : game.levels.count;
      const tiles = [];
      for (let n = from; n <= to; n++) {
        const st = d[n] || 0, locked = n > top, cur = n === top && !st;
        const c = locked ? null : L.cfg(game, n);
        tiles.push(h('button', {
          class: 'lv-tile' + (locked ? ' locked' : '') + (cur ? ' cur' : '') + (st ? ' done' : '') + (st === 3 ? ' perfect' : ''),
          disabled: locked,
          title: locked ? T('Still locked', 'Nog op slot') : c.goal || 'Level ' + n,
          'aria-label': 'Level ' + n + (locked ? T(', locked', ', op slot') : st ? ', ' + st + T(st === 1 ? ' star' : ' stars', ' sterren') : ''),
          onclick: () => S.go('#/' + game.id + '/level/' + n),
        }, h('b', null, n), locked ? icon('lock', 'lk') : starRow(st)));
      }
      const done = tiles.filter((x) => x.classList.contains('done')).length;
      return h('section', { class: 'pg-sec' },
        h('div', { class: 'pg-h-row' }, h('h2', { class: 'pg-h' }, name), h('span', { class: 'pg-note' }, done + '/' + tiles.length)),
        h('div', { class: 'lv-grid' }, tiles));
    });
    const next = Math.min(top, game.levels.count);
    S.page(root, game.name, 'Levels', [
      h('div', { class: 'lv-head' },
        S.gameIcon(game, 'lg'),
        h('div', { class: 'lv-sum' },
          h('div', { class: 'lv-nums' },
            h('div', null, h('b', null, t.passed + '/' + t.count), h('span', null, 'levels')),
            h('div', null, h('b', null, t.stars + '/' + t.count * 3), h('span', null, T('stars', 'sterren'))),
            h('div', null, h('b', null, t.three), h('span', null, 'perfect'))),
          h('div', { class: 'progress' }, h('i', { style: { width: (t.stars / (t.count * 3)) * 100 + '%' } }))),
        h('button', { class: 'btn primary', onclick: () => S.go('#/' + game.id + '/level/' + next) }, icon('play'), t.passed >= t.count ? T('Play again', 'Speel opnieuw') : 'Level ' + next)),
      ...groups,
    ], { back: () => S.go('#/' + game.id) });
    const cur = root.querySelector('.lv-tile.cur');
    if (cur && top > 20) setTimeout(() => cur.scrollIntoView({ block: 'center' }), 60);
  };
  function defaultWorlds(count) {
    const names = [T('Beginner', 'Begin'), T('Warming up', 'Op dreef'), T('Advanced', 'Gevorderd'), T('Tricky', 'Lastig'), 'Expert', T('Master', 'Meester'), T('Legend', 'Legende'), T('Impossible', 'Onmogelijk')];
    const size = count <= 30 ? 10 : 20, out = [];
    for (let f = 1, i = 0; f <= count; f += size, i++) out.push([names[Math.min(i, names.length - 1)], f]);
    return out;
  }

  /* ---------- bar in the game ---------- */
  /** Solo: progress and a button to the level map. Level: the number, the task and the stars so far. */
  S.levelBar = function (game, session) {
    if (session.mode === 'level') {
      const n = session.level, st = L.starsOf(game.id, n);
      return h('div', { class: 'mode-banner level' }, S.art('flag'),
        h('span', null, h('b', null, 'Level ' + n), session.goal ? ' · ' + session.goal : ''),
        st ? starRow(st, 'sm') : null,
        h('button', { class: 'btn sm', onclick: () => S.go('#/' + game.id + '/levels') }, T('All levels', 'Alle levels')));
    }
    const t = L.totals(game), top = L.unlocked(game);
    return h('div', { class: 'mode-banner level' }, S.art('flag'),
      h('span', { class: 'mb-two' }, h('b', null, 'Levels'), h('small', null, t.passed + '/' + t.count + T(' passed · ', ' gehaald · ') + t.stars + ' ★')),
      h('button', { class: 'btn sm', onclick: () => S.go('#/' + game.id + '/levels') }, T('Map', 'Kaart')),
      h('button', { class: 'btn sm primary', onclick: () => S.go('#/' + game.id + '/level/' + top) }, t.passed >= t.count ? T('Play again', 'Opnieuw') : 'Level ' + top),
      h('button', { class: 'btn sm lb-gear', title: T('Settings', 'Instellingen'), 'aria-label': T('Settings', 'Instellingen'), 'aria-haspopup': 'dialog', onclick: (e) => S.openGameOptions(game, e.currentTarget.closest('.stage')) }, App.icon('settings')));
  };

  /* ---------- end screen of a level ---------- */
  S.levelFinish = function (game, ctx, o, hooks) {
    const n = ctx.session.level;
    const res = { win: o.win === undefined && game.score && o.score != null ? true : !!o.win, score: o.score, hints: o.hints || 0, draw: o.winner === -1, data: o.data };
    const g = L.grade(game, n, res);
    const prog = App.progress.record({ game: game.id, mode: 'level', win: g.pass, score: res.score, hints: res.hints, options: o.options, level: n, levelStars: g.stars, newStars: g.newStars, players: o.players, data: o.data });
    hooks.played(g.pass);
    if (g.pass) { App.sfx.win(); if (g.stars === 3) App.confetti(); App.vibrate([10, 40, 10]); } else { App.sfx.lose(); App.vibrate(30); }
    if (prog.after.level > prog.before.level) setTimeout(() => App.toast(T(`Reached level ${prog.after.level} · ${prog.after.title}`, 'Niveau ' + prog.after.level + ' bereikt · ' + prog.after.title)), 900);
    const big = h('div', { class: 'lv-big' }, [0, 1, 2].map((i) => h('span', { class: i < g.stars ? 'on' : '', style: { animationDelay: 180 + i * 220 + 'ms' } }, icon('starFill'))));
    const stats = (o.stats || []).slice();
    App.modal((close) => {
      const go = (hash) => { close(); S.go(hash); };
      const actions = [
        h('button', { class: 'btn', onclick: () => go('#/' + game.id + '/levels') }, 'Levels'),
        h('button', { class: 'btn' + (g.pass && g.next ? '' : ' primary'), onclick: () => { close(); ctx.restart(); } }, g.pass ? T('Play again', 'Opnieuw') : T('Try again', 'Probeer opnieuw')),
      ];
      if (g.pass && g.next) actions.push(h('button', { class: 'btn primary', onclick: () => go('#/' + game.id + '/level/' + g.next) }, 'Level ' + g.next, icon('arrowR')));
      return [
        big,
        h('h2', { style: { textAlign: 'center' } }, g.pass ? T(`Level ${n} passed`, 'Level ' + n + ' gehaald') : T(`Level ${n} not passed`, 'Level ' + n + ' niet gehaald')),
        h('p', { class: 'sub', style: { textAlign: 'center' }, html: o.text || (g.goal ? T('Goal: ', 'Opdracht: ') + g.goal : '') }),
        g.pass && g.prev && g.stars <= g.prev ? h('p', { class: 'sub', style: { textAlign: 'center' } }, T(`Your best stays at ${g.prev} ${g.prev === 1 ? 'star' : 'stars'}.`, 'Je beste resultaat blijft ' + g.prev + (g.prev === 1 ? ' ster.' : ' sterren.'))) : null,
        g.pass && g.stars < 3 ? h('p', { class: 'pg-note', style: { textAlign: 'center' } }, starHint(game, ctx.session.level)) : null,
        stats.length ? h('div', { class: 'stats' }, stats.map((s) => h('div', { class: s[2] ? 'new' : '' }, h('span', null, s[0]), h('b', null, s[1])))) : null,
        S.xpBar(prog),
        prog.newAch.length ? h('div', { class: 'ach-new' }, prog.newAch.map((a) => h('div', { class: 'ach-chip' }, S.medal(a.icon || 'medal'), h('div', null, h('b', null, a.name), h('small', null, a.desc))))) : null,
        h('div', { class: 'actions' }, actions),
      ];
    });
  };
  function starHint(game, n) {
    const c = L.cfg(game, n);
    if (Array.isArray(c.stars) && game.score) {
      const f = (v) => App.progress.formatScore(game, v);
      return T('Stars: ', 'Sterren: ') + c.stars.map((t, i) => (i + 1) + '★ ' + (game.score.better === 'min' ? '≤ ' : '≥ ') + f(t)).join(' · ');
    }
    if (c.starsText) return c.starsText;
    return T('Get three stars without hints or undo.', 'Drie sterren haal je zonder hints of ongedaan maken.');
  }
})(window.App);
