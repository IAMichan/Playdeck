/* Instellingen: thema, geluid, trillen, account en cloud, en voortgang wissen. */
(function (App) {
  'use strict';
  const { h, icon, store } = App;
  const S = App.shell;
  const C = App.cloud;

  const row = (title, sub, ctrl) => h('div', { class: 'settings-row' }, h('div', null, h('b', null, title), h('small', null, sub)), ctrl);
  const toggle = (k, d) => { const i = h('input', { type: 'checkbox', checked: store.get(k, d), onchange: () => store.set(k, i.checked) }); return h('label', { class: 'toggle' }, i, h('i')); };
  const cloudOn = () => C && C.available();
  const time = (t) => new Date(t).toLocaleString('nl-NL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

  /** Kaart met account en cloudsync; werkt zichzelf bij zolang hij in de pagina staat. */
  S.cloudCard = function () {
    const box = h('div', { class: 'cloud-card' });
    const draw = () => {
      if (!box.isConnected && box.dataset.drawn) { off(); return; }
      box.dataset.drawn = '1';
      const u = C.user(), st = C.status();
      if (!u) {
        box.replaceChildren(
          h('div', { class: 'cc-ic' }, icon('cloud')),
          h('div', { class: 'cc-main' },
            h('b', null, 'Bewaar je voortgang in de cloud'),
            h('small', null, 'Optioneel. Log in of maak een Infaris-account aan, dan zie je dezelfde spelers, records en prestaties op al je apparaten.')),
          h('button', { class: 'btn sm accent', disabled: !navigator.onLine, onclick: () => C.signIn() }, 'Inloggen'));
        return;
      }
      const line = st.busy ? 'Bezig met synchroniseren…'
        : st.error ? 'Synchroniseren lukte niet, we proberen het later opnieuw'
          : !navigator.onLine ? 'Offline: wijzigingen gaan mee zodra je weer online bent'
            : st.last ? 'Gesynchroniseerd op ' + time(st.last) : 'Nog niet gesynchroniseerd';
      box.replaceChildren(
        h('div', { class: 'cc-ic on' }, icon('cloud')),
        h('div', { class: 'cc-main' }, h('b', null, u.email || 'Ingelogd'), h('small', null, line)),
        h('div', { class: 'cc-actions' },
          h('button', { class: 'btn sm', disabled: st.busy || !navigator.onLine, onclick: () => C.sync().catch(() => App.toast('Synchroniseren lukte niet')) }, 'Nu synchroniseren'),
          h('button', { class: 'btn sm ghost', onclick: () => { C.signOut(); App.toast('Uitgelogd. Je voortgang blijft op dit toestel.'); } }, 'Uitloggen')));
    };
    const off = C.on(draw);
    draw();
    return box;
  };

  /** Eerste keer koppelen terwijl zowel de cloud als dit toestel voortgang heeft. */
  if (C) C.ask = (info) => new Promise((resolve) => {
    let done = false;
    const pick = (v, close) => { done = true; close(); resolve(v); };
    App.modal((close) => [
      h('h2', null, 'Er staat al voortgang in je account'),
      h('p', { class: 'sub' }, 'Dit toestel heeft ook eigen voortgang. Kies welke je wilt houden; de andere wordt vervangen.'
        + (info && info.updated_at ? ' De cloud is bijgewerkt op ' + time(info.updated_at) + '.' : '')),
      h('div', { class: 'actions stack' },
        h('button', { class: 'btn primary', onclick: () => pick('download', close) }, 'Voortgang uit de cloud gebruiken'),
        h('button', { class: 'btn', onclick: () => pick('upload', close) }, 'Voortgang van dit toestel gebruiken'),
        h('button', { class: 'btn ghost', onclick: () => pick(null, close) }, 'Annuleren en uitloggen')),
    ], { dismiss: false, onClose: () => { if (!done) resolve(null); } });
  });

  S.openSettings = function () {
    const themeSeg = h('div', { class: 'seg' }, [['auto', 'Auto'], ['light', 'Licht'], ['dark', 'Donker']].map(([v, l]) =>
      h('button', { class: store.get('theme', 'auto') === v ? 'active' : '', onclick: (e) => {
        S.theme.set(v);
        e.target.parentNode.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === e.target));
      } }, l)));
    const synced = () => cloudOn() && C.signedIn();
    App.modal((close) => [
      h('h2', null, 'Instellingen'),
      h('p', { class: 'sub' }, synced() ? 'Je voortgang staat op dit apparaat en in je Infaris-account.' : 'Alles wordt alleen op dit apparaat opgeslagen.'),
      cloudOn() ? h('div', { style: { marginTop: '12px' } }, S.cloudCard()) : null,
      h('div', { style: { marginTop: '10px' } },
        row('Thema', 'Volgt standaard je systeem', themeSeg),
        row('Geluid', 'Korte, subtiele effecten', toggle('sound', true)),
        row('Trillen', 'Haptische feedback op mobiel', toggle('haptics', true)),
        row('Over Playdeck', 'Open source: speel mee of bouw mee', h('button', { class: 'btn sm', onclick: () => { close(); S.go('#/welkom'); } }, 'Bekijk')),
        row('Voortgang wissen', synced() ? 'Scores, statistieken en opgeslagen spellen, ook in de cloud' : 'Scores, statistieken en opgeslagen spellen', h('button', { class: 'btn sm', style: { color: 'var(--bad)' }, onclick: () => {
          if (!confirm(synced() ? 'Weet je zeker dat je alle voortgang wilt wissen, op al je apparaten?' : 'Weet je zeker dat je alle voortgang wilt wissen?')) return;
          const t = store.get('theme', 'auto');
          store.clearAll(); store.set('theme', t);
          if (synced()) C.sync().catch(() => {});
          close(); App.toast('Voortgang gewist');
        } }, 'Wissen')),
        synced() ? row('Cloudgegevens verwijderen', 'Haalt alles uit je account en logt uit; dit toestel houdt zijn voortgang', h('button', { class: 'btn sm', style: { color: 'var(--bad)' }, onclick: () => {
          if (!confirm('Alle voortgang uit je Infaris-account verwijderen? Je andere apparaten synchroniseren dan niet meer.')) return;
          C.deleteCloudData().then(() => { close(); App.toast('Cloudgegevens verwijderd'); }).catch(() => App.toast('Verwijderen lukte niet, probeer het opnieuw'));
        } }, 'Verwijderen')) : null),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: close }, 'Klaar')),
    ], { onClose: () => S.render() });
  };
})(window.App);
