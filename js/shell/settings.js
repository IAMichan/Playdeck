/* Instellingen: thema, geluid, trillen en voortgang wissen. */
(function (App) {
  'use strict';
  const { h, store } = App;
  const S = App.shell;

  const row = (title, sub, ctrl) => h('div', { class: 'settings-row' }, h('div', null, h('b', null, title), h('small', null, sub)), ctrl);
  const toggle = (k, d) => { const i = h('input', { type: 'checkbox', checked: store.get(k, d), onchange: () => store.set(k, i.checked) }); return h('label', { class: 'toggle' }, i, h('i')); };

  S.openSettings = function () {
    const themeSeg = h('div', { class: 'seg' }, [['auto', 'Auto'], ['light', 'Licht'], ['dark', 'Donker']].map(([v, l]) =>
      h('button', { class: store.get('theme', 'auto') === v ? 'active' : '', onclick: (e) => {
        S.theme.set(v);
        e.target.parentNode.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === e.target));
      } }, l)));
    App.modal((close) => [
      h('h2', null, 'Instellingen'),
      h('p', { class: 'sub' }, 'Alles wordt alleen op dit apparaat opgeslagen.'),
      h('div', { style: { marginTop: '10px' } },
        row('Thema', 'Volgt standaard je systeem', themeSeg),
        row('Geluid', 'Korte, subtiele effecten', toggle('sound', true)),
        row('Trillen', 'Haptische feedback op mobiel', toggle('haptics', true)),
        row('Over Playdeck', 'Open source: speel mee of bouw mee', h('button', { class: 'btn sm', onclick: () => { close(); S.go('#/welkom'); } }, 'Bekijk')),
        row('Voortgang wissen', 'Scores, statistieken en opgeslagen spellen', h('button', { class: 'btn sm', style: { color: 'var(--bad)' }, onclick: () => {
          if (!confirm('Weet je zeker dat je alle voortgang wilt wissen?')) return;
          const t = store.get('theme', 'auto');
          store.clearAll(); store.set('theme', t);
          close(); App.toast('Voortgang gewist');
        } }, 'Wissen'))),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: close }, 'Klaar')),
    ], { onClose: () => S.render() });
  };
})(window.App);
