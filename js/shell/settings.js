/* Settings: language, theme, sound, vibration and clearing progress. */
(function (App) {
  'use strict';
  const { h, store, T } = App;
  const S = App.shell;

  const row = (title, sub, ctrl) => h('div', { class: 'settings-row' }, h('div', null, h('b', null, title), h('small', null, sub)), ctrl);
  const toggle = (k, d) => { const i = h('input', { type: 'checkbox', checked: store.get(k, d), onchange: () => store.set(k, i.checked) }); return h('label', { class: 'toggle' }, i, h('i')); };
  const seg = (opts, current, pick) => h('div', { class: 'seg' }, opts.map(([v, l]) =>
    h('button', { class: current === v ? 'active' : '', onclick: (e) => {
      e.target.parentNode.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === e.target));
      pick(v);
    } }, l)));

  S.openSettings = function () {
    const langSeg = seg(Object.entries(App.LANGS), App.lang, (v) => App.setLang(v));
    const themeSeg = seg([['auto', 'Auto'], ['light', T('Light', 'Licht')], ['dark', T('Dark', 'Donker')]], store.get('theme', 'auto'), (v) => S.theme.set(v));
    App.modal((close) => [
      h('h2', null, T('Settings', 'Instellingen')),
      h('p', { class: 'sub' }, T('Everything is stored on this device only.', 'Alles wordt alleen op dit apparaat opgeslagen.')),
      h('div', { style: { marginTop: '10px' } },
        row(T('Language', 'Taal'), T('Language of the app and the games', 'Taal van de app en de spellen'), langSeg),
        row(T('Theme', 'Thema'), T('Follows your system by default', 'Volgt standaard je systeem'), themeSeg),
        row(T('Sound', 'Geluid'), T('Short, subtle effects', 'Korte, subtiele effecten'), toggle('sound', true)),
        row(T('Vibration', 'Trillen'), T('Haptic feedback on mobile', 'Haptische feedback op mobiel'), toggle('haptics', true)),
        row(T('About Playdeck', 'Over Playdeck'), T('Open source: play along or build along', 'Open source: speel mee of bouw mee'), h('a', { class: 'btn sm', href: 'over/', style: { textDecoration: 'none' } }, T('View', 'Bekijk'))),
        row(T('Clear progress', 'Voortgang wissen'), T('Scores, statistics and saved games', 'Scores, statistieken en opgeslagen spellen'), h('button', { class: 'btn sm', style: { color: 'var(--bad)' }, onclick: () => {
          if (!confirm(T('Are you sure you want to clear all progress?', 'Weet je zeker dat je alle voortgang wilt wissen?'))) return;
          const t = store.get('theme', 'auto');
          store.clearAll(); store.set('theme', t); store.set('lang', App.lang);
          close(); App.toast(T('Progress cleared', 'Voortgang gewist'));
        } }, T('Clear', 'Wissen')))),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: close }, T('Done', 'Klaar'))),
    ], { onClose: () => S.render() });
  };
})(window.App);
