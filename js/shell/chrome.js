/* Gedeelde shell-onderdelen: merkteken, spelicoon en de bovenbalk. */
(function (App) {
  'use strict';
  const { h, icon } = App;
  const S = App.shell;
  const T = App.T;

  S.brandMark = () => S.art('brand', 'brand-mark');
  S.brandMarkFlat = () => App.svg('<rect x="2" y="2" width="28" height="28" rx="8" fill="currentColor" stroke="none"/><rect x="8" y="8" width="7" height="7" rx="2" fill="var(--bg)" stroke="none"/><rect x="17" y="8" width="7" height="7" rx="3.5" fill="var(--bg)" stroke="none"/><rect x="8" y="17" width="7" height="7" rx="3.5" fill="var(--bg)" stroke="none"/><rect x="17" y="17" width="7" height="7" rx="2" fill="#2B59FF" stroke="none"/>', 'brand-mark', '0 0 32 32');

  /** Spelicoon: de geïllustreerde tegel als die er is, anders het lijnicoon. */
  S.gameIcon = (g, cls) => {
    const art = g.art || (App.GAME_ART || {})[g.id];
    if (art) return h('div', { class: 'gi art ' + (cls || '') }, App.svg(art, null, '0 0 48 48'));
    return h('div', { class: 'gi ' + (cls || ''), style: { '--c': App.CATS[g.cat].color } }, App.svg(g.icon));
  };

  S.topbar = function (game, session) {
    if (!game) {
      return h('header', { class: 'topbar' }, h('div', { class: 'wrap' },
        h('a', { class: 'brand', href: '#/' }, S.brandMark(), 'Playdeck'),
        h('div', { class: 'spacer' }),
        S.pwa.canInstall() ? h('button', { class: 'btn sm', onclick: S.pwa.install }, icon('download'), T('Install', 'Installeer')) : null,
        h('button', { class: 'icon-btn', title: T('Theme', 'Thema'), 'aria-label': T('Toggle theme', 'Thema wisselen'), onclick: () => { S.theme.toggle(); S.render(); } }, icon(S.theme.current() === 'dark' ? 'sun' : 'moon')),
        h('button', { class: 'icon-btn', title: T('Settings', 'Instellingen'), 'aria-label': T('Settings', 'Instellingen'), onclick: S.openSettings }, icon('settings'))));
    }
    return h('header', { class: 'topbar game-top' }, h('div', { class: 'wrap' },
      h('button', { class: 'icon-btn bordered', 'aria-label': T('Back', 'Terug'), onclick: () => S.go(backTarget()) }, icon('back')),
      h('div', { class: 'game-title' }, h('b', null, game.name), h('small', null, App.catLabel(game.cat))),
      h('div', { class: 'spacer' }),
      h('button', { class: 'icon-btn', title: T('How to play', 'Uitleg'), 'aria-label': T('How to play', 'Uitleg'), onclick: () => S.openHelp(game) }, icon('help')),
      noRestart(session) ? null : h('button', { class: 'icon-btn', title: T('Restart', 'Opnieuw'), 'aria-label': T('Restart', 'Opnieuw'), onclick: () => { App.sfx.soft(); S.remount(); } }, icon('restart'))));
  };
  /** Waar 'terug' heen gaat: naar het scherm waar het spel vandaan kwam. */
  function backTarget() {
    const hs = location.hash;
    if (hs.startsWith('#/daily/')) return '#/daily';
    if (hs === '#/party') return '#/party';
    const lv = /^#\/([a-z0-9-]+)\/level\//.exec(hs);
    if (lv) return '#/' + lv[1] + '/levels';
    const m = /^#\/(nearby|online|join)/.exec(hs);
    return m ? '#/' + (m[1] === 'join' ? 'online' : m[1]) : '#/';
  }
  const noRestart = (s) => !!(s && /^(nearby|online|race|party)$/.test(s.mode));
})(window.App);
