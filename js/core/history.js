/* History: the last rounds of every game per profile, for the statistics screen (js/shell/stats.js, loaded lazily).
   App.progress.record() adds every finished round here (App.history.add). Bounded: the last LIMIT rounds per game, in
   compact entries under the profile key 'hist:<game id>', so it syncs like the rest of your progress.
   Totals from before this history existed come from the profile's stats (played and won per game) and the game's
   records ('rec:<options>' from js/shell/results.js), so a long-time player sees a full picture from day one. */
(function (App) {
  'use strict';
  const LIMIT = 100;
  const key = (id) => 'hist:' + id;
  /** Options as a short stable key, the same as the records in js/shell/results.js ('level=hard&size=9'). */
  const optKey = (o) => Object.keys((o = App.withoutLang(o || {}))).filter((k) => o[k] != null && typeof o[k] !== 'object').sort().map((k) => k + '=' + o[k]).join('&');

  /** Adds a finished round: { t: seconds since 1970, w: 1|0, s: score|null, h: hints, m: mode, o: options key, z?: 1 }. */
  function add(ev) {
    if (!ev || !App.byId[ev.game] || ev.mode === 'party-end') return;
    const list = App.profile.get(key(ev.game), []) || [];
    const e = { t: Math.round(Date.now() / 1000), w: ev.win ? 1 : 0, s: typeof ev.score === 'number' && Number.isFinite(ev.score) ? ev.score : null, h: ev.hints || 0, m: ev.mode || 'solo', o: optKey(ev.options) };
    if (ev.mode === 'zen') { e.z = 1; e.s = null; }
    if (ev.mode === 'level' && ev.level) e.l = ev.level;
    list.push(e);
    App.profile.set(key(ev.game), list.slice(-LIMIT));
  }
  const list = (id) => App.profile.get(key(id), []) || [];

  // stats(id), games() and the labels are added by js/shell/stats.js, which loads with the statistics screen
  App.history = { LIMIT, add, list };
})(window.App);
