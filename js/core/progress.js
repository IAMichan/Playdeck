/* Voortgang per profiel: XP en niveaus, dagelijkse reeks, prestaties en rivalen.
   Eén ingang: App.progress.record(event) na elk afgerond potje. */
(function (App) {
  'use strict';
  const P = App.profile;

  /* ---------- niveaus ---------- */
  const TITLES = ['Nieuwkomer', 'Speler', 'Liefhebber', 'Speurneus', 'Kraker', 'Strateeg', 'Kenner', 'Meesterbrein', 'Grootmeester', 'Legende', 'Mythe'];
  const xpForLevel = (l) => 30 * l * (l - 1); // totaal-XP nodig om niveau l te bereiken
  function levelInfo(xp) {
    let l = 1;
    while (xp >= xpForLevel(l + 1)) l++;
    const base = xpForLevel(l), next = xpForLevel(l + 1);
    return { level: l, xp, into: xp - base, need: next - base, pct: (xp - base) / (next - base), title: TITLES[Math.min(TITLES.length - 1, Math.floor((l - 1) / 5))] };
  }

  /* ---------- score ---------- */
  function formatScore(game, v) {
    if (v == null || !game || !game.score) return v == null ? '–' : String(v);
    if (game.score.unit === 'time') return App.fmtTime(v);
    if (game.score.unit === 'moves') return v + (v === 1 ? ' zet' : ' zetten');
    return App.fmtNum(v);
  }
  /** Vergelijkt twee resultaten { win, score }: 1 = a wint, -1 = b wint, 0 = gelijk. */
  function compare(game, a, b) {
    if (!!a.win !== !!b.win) return a.win ? 1 : -1;
    if (!game.score || a.score == null || b.score == null || a.score === b.score) return 0;
    const better = game.score.better === 'min' ? a.score < b.score : a.score > b.score;
    return better ? 1 : -1;
  }

  /* ---------- prestaties ---------- */
  // test(ev, s): ev = het zojuist gespeelde potje { game, mode, win, score, hints, options, level?, levelStars?, data? },
  //   s = totale statistieken van het profiel. ev.data is wat het spel als ctx.finish({ data }) meegaf.
  const ACH = [
    { id: 'first', name: 'Eerste potje', desc: 'Speel je eerste spel uit.', icon: 'play', test: (e, s) => s.played >= 1 },
    { id: 'p25', name: 'Vaste gast', desc: 'Speel 25 potjes.', icon: 'chart', test: (e, s) => s.played >= 25 },
    { id: 'p100', name: 'Verslaafd', desc: 'Speel 100 potjes.', icon: 'chart', test: (e, s) => s.played >= 100 },
    { id: 'p500', name: 'Huisbewoner', desc: 'Speel 500 potjes.', icon: 'chart', test: (e, s) => s.played >= 500 },
    { id: 'w10', name: 'Winnaar', desc: 'Win 10 potjes.', icon: 'trophy', test: (e, s) => s.wins >= 10 },
    { id: 'w100', name: 'Kampioen', desc: 'Win 100 potjes.', icon: 'trophy', test: (e, s) => s.wins >= 100 },
    { id: 'var5', name: 'Veelzijdig', desc: 'Speel 5 verschillende spellen.', icon: 'star', test: (e, s) => Object.keys(s.perGame).length >= 5 },
    { id: 'var15', name: 'Alleskunner', desc: 'Speel 15 verschillende spellen.', icon: 'star', test: (e, s) => Object.keys(s.perGame).length >= 15 },
    { id: 'allcats', name: 'Rondje huis', desc: 'Speel een spel uit elke categorie.', icon: 'globe', test: (e, s) => Object.keys(App.CATS).every((c) => s.cats[c]) },
    { id: 'daily1', name: 'Dagelijkse kost', desc: 'Voltooi een dagelijkse uitdaging.', icon: 'calendar', test: (e, s) => s.daily >= 1 },
    { id: 'streak3', name: 'Op dreef', desc: 'Een reeks van 3 dagen.', icon: 'flame', test: (e, s) => s.bestStreak >= 3 },
    { id: 'streak7', name: 'Week vol vuur', desc: 'Een reeks van 7 dagen.', icon: 'flame', test: (e, s) => s.bestStreak >= 7 },
    { id: 'streak30', name: 'Onstuitbaar', desc: 'Een reeks van 30 dagen.', icon: 'flame', test: (e, s) => s.bestStreak >= 30 },
    { id: 'dailyall', name: 'Volle agenda', desc: 'Voltooi alle dagelijkse uitdagingen op één dag.', icon: 'calendar', test: () => App.progress.dailyDoneCount() >= App.progress.dailyGames().length && App.progress.dailyGames().length > 0 },
    { id: 'duel1', name: 'Handschoen', desc: 'Win je eerste duel.', icon: 'swords', test: (e, s) => s.duelWins >= 1 },
    { id: 'duel10', name: 'Duellist', desc: 'Win 10 duels.', icon: 'swords', test: (e, s) => s.duelWins >= 10 },
    { id: 'rivals5', name: 'Gewild', desc: 'Speel duels tegen 5 verschillende mensen.', icon: 'users', test: () => Object.keys(App.progress.rivals()).length >= 5 },
    { id: 'party', name: 'Spelavond', desc: 'Speel een spelavond uit.', icon: 'party', test: (e, s) => s.parties >= 1 },
    { id: 'party6', name: 'Huis vol', desc: 'Spelavond met 6 of meer spelers.', icon: 'party', test: (e) => e.mode === 'party-end' && e.players >= 6 },
    { id: 'async', name: 'Rustig aan', desc: 'Speel een potje Op je gemak uit.', icon: 'clock', test: (e, s) => s.modes.async >= 1 },
    { id: 'nearby', name: 'Zonder internet', desc: 'Speel een potje via Dichtbij.', icon: 'wifi', test: (e, s) => s.modes.nearby >= 1 },
    { id: 'online1', name: 'Wereldburger', desc: 'Speel een online potje.', icon: 'globe', test: (e, s) => s.modes.online >= 1 },
    { id: 'night', name: 'Nachtuil', desc: 'Win een potje tussen 0:00 en 5:00.', icon: 'moon', test: (e) => e.win && new Date().getHours() < 5 },
    { id: 'nohint', name: 'Zonder hulp', desc: 'Win een puzzel zonder hints.', icon: 'bulb', test: (e) => e.win && e.hints === 0 && App.byId[e.game] && App.byId[e.game].cat === 'Logica' },
    { id: 'lvl10', name: 'Niveau 10', desc: 'Bereik niveau 10.', icon: 'medal', test: (e, s) => levelInfo(s.xp).level >= 10 },
    { id: 'lvl25', name: 'Niveau 25', desc: 'Bereik niveau 25.', icon: 'crown', test: (e, s) => levelInfo(s.xp).level >= 25 },
    { id: 'lvl50', name: 'Niveau 50', desc: 'Bereik niveau 50.', icon: 'crown', test: (e, s) => levelInfo(s.xp).level >= 50 },
    { id: 'lv1', name: 'Op weg', desc: 'Haal je eerste level.', icon: 'flag', test: () => App.levels.totalsAll().passed >= 1 },
    { id: 'lv50', name: 'Levelvreter', desc: 'Haal 50 levels in totaal.', icon: 'flag', test: () => App.levels.totalsAll().passed >= 50 },
    { id: 'lv250', name: 'Wereldreiziger', desc: 'Haal 250 levels in totaal.', icon: 'globe', test: () => App.levels.totalsAll().passed >= 250 },
    { id: 'lv1000', name: 'Duizendpoot', desc: 'Haal 1000 levels in totaal.', icon: 'crown', test: () => App.levels.totalsAll().passed >= 1000 },
    { id: 'st100', name: 'Sterrenkijker', desc: 'Verzamel 100 sterren.', icon: 'starFill', test: () => App.levels.totalsAll().stars >= 100 },
    { id: 'st500', name: 'Melkweg', desc: 'Verzamel 500 sterren.', icon: 'starFill', test: () => App.levels.totalsAll().stars >= 500 },
    { id: 'gam10', name: 'Proeverij', desc: 'Haal een level in 10 verschillende spellen.', icon: 'star', test: () => App.games.filter((g) => App.levels.has(g) && App.levels.totals(g).passed > 0).length >= 10 },
    { id: 'p1000', name: 'Playdeck-legende', desc: 'Speel 1000 potjes.', icon: 'crown', test: (e, s) => s.played >= 1000 },
  ];
  /** Prestaties die elk spel automatisch krijgt: spelen, winnen en (met levels) levels en sterren. */
  function autoAchievements(g) {
    const pg = (s) => s.perGame[g.id] || { played: 0, wins: 0 };
    const list = [
      { id: 'auto:p10', name: g.name + ': vaste gast', desc: 'Speel 10 potjes ' + g.name + '.', icon: 'chart', test: (e, s) => pg(s).played >= 10 },
      { id: 'auto:p50', name: g.name + ': fanaat', desc: 'Speel 50 potjes ' + g.name + '.', icon: 'chart', test: (e, s) => pg(s).played >= 50 },
      { id: 'auto:w25', name: g.name + ': kampioen', desc: 'Win 25 potjes ' + g.name + '.', icon: 'trophy', test: (e, s) => pg(s).wins >= 25 },
    ];
    if (App.levels && App.levels.has(g)) {
      const t = () => App.levels.totals(g), c = g.levels.count;
      const steps = [10, 25, 50, 100].filter((x) => x < c);
      steps.forEach((x) => list.push({ id: 'auto:lv' + x, name: g.name + ': level ' + x, desc: 'Haal ' + x + ' levels van ' + g.name + '.', icon: 'flag', test: () => t().passed >= x }));
      list.push({ id: 'auto:lvall', name: g.name + ': uitgespeeld', desc: 'Haal alle ' + c + ' levels van ' + g.name + '.', icon: 'crown', test: () => t().passed >= c });
      list.push({ id: 'auto:three10', name: g.name + ': perfectionist', desc: 'Haal 10 levels van ' + g.name + ' met drie sterren.', icon: 'starFill', test: () => t().three >= Math.min(10, c) });
      list.push({ id: 'auto:allstars', name: g.name + ': sterrenregen', desc: 'Alle sterren in ' + g.name + '.', icon: 'starFill', test: () => t().stars >= c * 3 });
    }
    return list;
  }
  function allAchievements() {
    const extra = [];
    App.games.forEach((g) => {
      autoAchievements(g).forEach((a) => extra.push(Object.assign({ game: g.id }, a, { id: g.id + ':' + a.id })));
      (g.achievements || []).forEach((a) => extra.push(Object.assign({ icon: 'star', game: g.id }, a, { id: g.id + ':' + a.id })));
    });
    return ACH.concat(extra);
  }

  /* ---------- stats ---------- */
  const blank = () => ({ played: 0, wins: 0, xp: 0, perGame: {}, cats: {}, modes: {}, daily: 0, duelWins: 0, duelLosses: 0, parties: 0, streak: 0, bestStreak: 0, lastDaily: null });
  const stats = () => Object.assign(blank(), P.get('stats', {}));

  function xpFor(ev, game) {
    let xp = 10;
    if (ev.win) xp += 15;
    if (ev.mode === 'daily') xp += 25;
    if (ev.mode === 'level') xp += 5 * (ev.newStars || 0) + (ev.win ? 5 : 0);
    if (ev.mode === 'duel') xp += ev.duelResult > 0 ? 30 : 10;
    if (ev.mode === 'nearby' || ev.mode === 'online' || ev.mode === 'async') xp += 15;
    if (ev.record) xp += 10;
    if (ev.win && ev.hints === 0 && game && game.cat === 'Logica') xp += 10;
    const lv = ev.options && (ev.options.level || ev.options.lvl);
    if (ev.win && (lv === 'hard' || lv === 'expert' || lv === 2)) xp += 15;
    return xp;
  }

  App.progress = {
    TITLES, levelInfo, formatScore, compare, allAchievements, stats,
    unlocked: () => P.get('ach', {}),
    /** Verwerkt een afgerond potje. Geeft { xp, before, after, newAch, streak } terug. */
    record(ev) {
      const game = App.byId[ev.game];
      const s = stats();
      const before = levelInfo(s.xp);
      s.played++;
      if (ev.win) s.wins++;
      const pg = (s.perGame[ev.game] = s.perGame[ev.game] || { played: 0, wins: 0 });
      pg.played++; if (ev.win) pg.wins++;
      if (game) s.cats[game.cat] = (s.cats[game.cat] || 0) + 1;
      s.modes[ev.mode] = (s.modes[ev.mode] || 0) + 1;
      if (ev.mode === 'duel' && ev.duelResult > 0) s.duelWins++;
      if (ev.mode === 'duel' && ev.duelResult < 0) s.duelLosses++;
      let streakUp = false;
      if (ev.mode === 'daily') {
        s.daily++;
        const today = App.today();
        if (s.lastDaily !== today) {
          const y = new Date(); y.setDate(y.getDate() - 1);
          s.streak = s.lastDaily === App.today(y) ? s.streak + 1 : 1;
          s.lastDaily = today;
          s.bestStreak = Math.max(s.bestStreak, s.streak);
          streakUp = true;
        }
      }
      if (ev.mode === 'party-end') s.parties++;
      const xp = ev.mode === 'party-end' ? 40 : xpFor(ev, game);
      s.xp += xp;
      P.set('stats', s);
      // prestaties
      const got = P.get('ach', {}), newAch = [];
      allAchievements().forEach((a) => {
        if (got[a.id]) return;
        if (a.game && a.game !== ev.game) return;
        let ok = false;
        try { ok = a.test(ev, s); } catch (e) {}
        if (ok) { got[a.id] = Date.now(); newAch.push(a); }
      });
      P.set('ach', got);
      return { xp, before, after: levelInfo(s.xp), newAch, streak: s.streak, streakUp };
    },
    /** Huidige reeks; 0 als gisteren en vandaag geen dagelijkse uitdaging is gespeeld. */
    currentStreak() {
      const s = stats(), y = new Date(); y.setDate(y.getDate() - 1);
      return s.lastDaily === App.today() || s.lastDaily === App.today(y) ? s.streak : 0;
    },

    /* ---------- dagelijkse uitdaging ---------- */
    dailyGames: () => App.games.filter((g) => g.daily),
    /** Vaste opties per spel voor de dag (iedereen dezelfde). */
    dailyOptions(game, date) {
      const r = App.makeRng(App.dailySeed(game.id + ':opts', date));
      const presets = {
        moorddoku: () => ({ level: r.pick(['easy', 'normal', 'normal', 'hard']) }),
        sudoku: () => ({ level: r.pick(['easy', 'medium', 'medium', 'hard']) }),
        binairo: () => ({ size: r.pick([6, 8, 8]) }),
        nonogram: () => ({ size: 10 }),
        codekraker: () => ({ len: 4 }),
        lichtjes: () => ({ lvl: r.pick([1, 2]) }),
      };
      return (presets[game.id] || (() => ({})))();
    },
    dailyResult: (gameId, date) => P.get('daily:' + (date || App.today()) + ':' + gameId, null),
    setDailyResult(gameId, res, date) { P.set('daily:' + (date || App.today()) + ':' + gameId, res); },
    dailyDoneCount: (date) => App.progress.dailyGames().filter((g) => App.progress.dailyResult(g.id, date)).length,

    /* ---------- rivalen ---------- */
    rivals: () => P.get('rivals', {}),
    recordRival(name, result, gameId) {
      if (!name) return;
      const r = App.progress.rivals();
      const k = name.trim().slice(0, 20);
      const x = (r[k] = r[k] || { w: 0, l: 0, d: 0, games: {} });
      if (result > 0) x.w++; else if (result < 0) x.l++; else x.d++;
      x.last = Date.now();
      x.games[gameId] = (x.games[gameId] || 0) + 1;
      P.set('rivals', r);
      return x;
    },
  };
})(window.App);
