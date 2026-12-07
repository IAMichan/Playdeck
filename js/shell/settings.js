/* Settings: language, theme, sound, vibration, account and cloud, and clearing progress. */
(function (App) {
  'use strict';
  const { h, icon, store, T } = App;
  const S = App.shell;
  const C = App.cloud;

  const row = (title, sub, ctrl) => h('div', { class: 'settings-row' }, h('div', null, h('b', null, title), h('small', null, sub)), ctrl);
  const toggle = (k, d) => { const i = h('input', { type: 'checkbox', checked: store.get(k, d), onchange: () => store.set(k, i.checked) }); return h('label', { class: 'toggle' }, i, h('i')); };
  const seg = (opts, current, pick) => h('div', { class: 'seg' }, opts.map(([v, l]) =>
    h('button', { class: current === v ? 'active' : '', onclick: (e) => {
      e.target.parentNode.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === e.target));
      pick(v);
    } }, l)));
  const cloudOn = () => C && C.available();
  const time = (t) => new Date(t).toLocaleString(App.locale, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

  /** Card with account and cloud sync; keeps itself up to date while it is in the page. */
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
            h('b', null, T('Save your progress in the cloud', 'Bewaar je voortgang in de cloud')),
            h('small', null, T('Optional. Sign in or create an Infaris account to see the same players, records and achievements on all your devices.', 'Optioneel. Log in of maak een Infaris-account aan, dan zie je dezelfde spelers, records en prestaties op al je apparaten.'))),
          h('button', { class: 'btn sm accent', disabled: !navigator.onLine, onclick: () => C.signIn() }, T('Sign in', 'Inloggen')));
        return;
      }
      const online = navigator.onLine;
      // the automatic sync runs every minute: keep the line steady then and only let the cloud pulse
      const mode = !online ? 'offline' : st.busy && (!st.last || st.error) ? 'busy' : st.error ? 'error' : 'ok';
      const auto = T('Automatic sync on', 'Automatisch synchroniseren aan');
      const line = mode === 'busy' ? T('Syncing…', 'Bezig met synchroniseren…')
        : mode === 'offline' ? T('Offline: changes will sync once you are back online', 'Offline: wijzigingen gaan mee zodra je weer online bent')
          : mode === 'error' ? T('Syncing failed, we will try again shortly', 'Synchroniseren lukte niet, we proberen het zo opnieuw')
            : auto + ' · ' + (st.last ? T('last synced ', 'laatst op ') + time(st.last) : T('not synced yet', 'nog niet gesynchroniseerd'));
      const badge = mode === 'ok' ? icon('check') : mode === 'error' ? icon('x') : null;
      box.replaceChildren(
        h('div', { class: 'cc-ic on ' + mode + (st.busy ? ' busy' : ''), role: 'img', 'aria-label': mode === 'ok' ? auto : line, title: mode === 'ok' ? auto : line }, icon('cloud'), badge ? h('span', { class: 'cc-badge' }, badge) : null),
        h('div', { class: 'cc-main' }, h('b', null, u.email || T('Signed in', 'Ingelogd')), h('small', { class: 'cc-line ' + mode }, line)),
        h('div', { class: 'cc-actions' },
          h('button', { class: 'btn sm', disabled: st.busy || !navigator.onLine, onclick: () => C.sync().catch(() => App.toast(T('Syncing failed', 'Synchroniseren lukte niet'))) }, T('Sync now', 'Nu synchroniseren')),
          h('button', { class: 'btn sm ghost', onclick: () => { C.signOut(); App.toast(T('Signed out. Your progress stays on this device.', 'Uitgelogd. Je voortgang blijft op dit toestel.')); } }, T('Sign out', 'Uitloggen'))));
    };
    const off = C.on(draw);
    draw();
    return box;
  };

  /** First link while both the cloud and this device have progress. */
  if (C) C.ask = (info) => new Promise((resolve) => {
    let done = false;
    const pick = (v, close) => { done = true; close(); resolve(v); };
    App.modal((close) => [
      h('h2', null, T('Your account already has progress', 'Er staat al voortgang in je account')),
      h('p', { class: 'sub' }, T('This device has its own progress too. Choose which one to keep; the other will be replaced.', 'Dit toestel heeft ook eigen voortgang. Kies welke je wilt houden; de andere wordt vervangen.')
        + (info && info.updated_at ? T(' The cloud was last updated on ', ' De cloud is bijgewerkt op ') + time(info.updated_at) + '.' : '')),
      h('div', { class: 'actions stack' },
        h('button', { class: 'btn primary', onclick: () => pick('download', close) }, T('Use the progress from the cloud', 'Voortgang uit de cloud gebruiken')),
        h('button', { class: 'btn', onclick: () => pick('upload', close) }, T('Use the progress from this device', 'Voortgang van dit toestel gebruiken')),
        h('button', { class: 'btn ghost', onclick: () => pick(null, close) }, T('Cancel and sign out', 'Annuleren en uitloggen'))),
    ], { dismiss: false, onClose: () => { if (!done) resolve(null); } });
  });

  S.openSettings = function () {
    const langSeg = seg(Object.entries(App.LANGS), App.lang, (v) => App.setLang(v));
    const themeSeg = seg([['auto', 'Auto'], ['light', T('Light', 'Licht')], ['dark', T('Dark', 'Donker')]], store.get('theme', 'auto'), (v) => S.theme.set(v));
    const synced = () => cloudOn() && C.signedIn();
    App.modal((close) => [
      h('h2', null, T('Settings', 'Instellingen')),
      h('p', { class: 'sub' }, synced() ? T('Your progress is stored on this device and in your Infaris account.', 'Je voortgang staat op dit apparaat en in je Infaris-account.') : T('Everything is stored on this device only.', 'Alles wordt alleen op dit apparaat opgeslagen.')),
      cloudOn() ? h('div', { style: { marginTop: '12px' } }, S.cloudCard()) : null,
      h('div', { style: { marginTop: '10px' } },
        row(T('Language', 'Taal'), T('Language of the app and the games', 'Taal van de app en de spellen'), langSeg),
        row(T('Theme', 'Thema'), T('Follows your system by default', 'Volgt standaard je systeem'), themeSeg),
        row(T('Sound', 'Geluid'), T('Short, subtle effects', 'Korte, subtiele effecten'), toggle('sound', true)),
        row(T('Vibration', 'Trillen'), T('Haptic feedback on mobile', 'Haptische feedback op mobiel'), toggle('haptics', true)),
        row(T('About Playdeck', 'Over Playdeck'), T('Open source: play along or build along', 'Open source: speel mee of bouw mee'), h('button', { class: 'btn sm', onclick: () => { close(); S.go('#/welcome'); } }, T('View', 'Bekijk'))),
        row(T('Clear progress', 'Voortgang wissen'), synced() ? T('Scores, statistics and saved games, in the cloud too', 'Scores, statistieken en opgeslagen spellen, ook in de cloud') : T('Scores, statistics and saved games', 'Scores, statistieken en opgeslagen spellen'), h('button', { class: 'btn sm', style: { color: 'var(--bad)' }, onclick: () => {
          if (!confirm(synced() ? T('Are you sure you want to clear all progress, on all your devices?', 'Weet je zeker dat je alle voortgang wilt wissen, op al je apparaten?') : T('Are you sure you want to clear all progress?', 'Weet je zeker dat je alle voortgang wilt wissen?'))) return;
          const t = store.get('theme', 'auto');
          store.clearAll(); store.set('theme', t); store.set('lang', App.lang);
          if (synced()) C.sync().catch(() => {});
          close(); App.toast(T('Progress cleared', 'Voortgang gewist'));
        } }, T('Clear', 'Wissen'))),
        synced() ? row(T('Delete cloud data', 'Cloudgegevens verwijderen'), T('Removes everything from your account and signs you out; this device keeps its progress', 'Haalt alles uit je account en logt uit; dit toestel houdt zijn voortgang'), h('button', { class: 'btn sm', style: { color: 'var(--bad)' }, onclick: () => {
          if (!confirm(T('Delete all progress from your Infaris account? Your other devices will then stop syncing.', 'Alle voortgang uit je Infaris-account verwijderen? Je andere apparaten synchroniseren dan niet meer.'))) return;
          C.deleteCloudData().then(() => { close(); App.toast(T('Cloud data deleted', 'Cloudgegevens verwijderd')); }).catch(() => App.toast(T('Deleting failed, please try again', 'Verwijderen lukte niet, probeer het opnieuw')));
        } }, T('Delete', 'Verwijderen'))) : null),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: close }, T('Done', 'Klaar'))),
    ], { onClose: () => S.render() });
  };
})(window.App);
