/* Backup and transfer, the screens: save all progress to a file, read it back (preview, then merge or replace, with an
   undo), and move it to another device over Nearby without an account. The logic is in js/core/backup.js.
   Loaded on demand by js/shell/backup.js (the settings row), so it costs nothing at startup. */
(function (App) {
  'use strict';
  const { h, icon } = App;
  const S = App.shell;
  const T = App.T;
  const B = App.backup;
  S.backupUI = {};

  const CSS = `
.bk-sec { margin-top: 14px; padding-top: 12px; border-top: 2px dashed var(--line); }
.bk-sec:first-of-type { border-top: 0; padding-top: 0; }
.bk-sec h3 { margin: 0 0 4px; font-family: var(--round); font-weight: 850; font-size: 16px; }
.bk-sec p { margin: 0 0 10px; color: var(--ink-2); font-size: 14px; }
.bk-row { display: flex; flex-wrap: wrap; gap: 8px; }
.bk-row .btn { flex: 1 1 140px; }
.bk-err { color: var(--bad); font-weight: 650; margin: 10px 0 0; }
.bk-err:empty { display: none; }
.bk-list { display: flex; flex-direction: column; gap: 6px; margin: 8px 0 4px; }
.bk-p { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 2px solid var(--edge); border-radius: 13px; background: var(--surface); box-shadow: var(--toy-sm); }
.bk-p .bk-name { flex: 1; min-width: 0; }
.bk-p b { display: block; font-family: var(--round); font-weight: 800; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bk-p small { color: var(--muted); font-variant-numeric: tabular-nums; }
.bk-p .bk-xp { font-family: var(--round); font-weight: 850; font-variant-numeric: tabular-nums; white-space: nowrap; }
.bk-h { margin: 12px 0 0; font-family: var(--round); font-weight: 800; font-size: 13px; color: var(--muted); }
.bk-note { font-size: 13px; color: var(--ink-2); margin: 10px 0 0; }
.bk-progress { height: 12px; border: 2px solid var(--edge); border-radius: 99px; background: var(--surface-2); overflow: hidden; margin: 10px 0 4px; }
.bk-progress i { display: block; height: 100%; width: 0; background: var(--hi, #F2C641); transition: width .2s; }
@media (prefers-reduced-motion: reduce) { .bk-progress i { transition: none; } }`;
  const css = () => App.injectCss('backup', CSS);
  const when = (t) => new Date(t).toLocaleString(App.locale, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const kb = (n) => (n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + ' kB' : (n / 1024 / 1024).toFixed(1) + ' MB');

  function download(f) {
    const url = URL.createObjectURL(f);
    const a = h('a', { href: url, download: f.name, hidden: true });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  const canShareFile = (f) => { try { return !!(navigator.share && navigator.canShare && navigator.canShare({ files: [f] })); } catch { return false; } };

  /** The main sheet: file, transfer and undo. */
  S.backupUI.open = function () {
    css();
    App.modal((close) => {
      const err = h('p', { class: 'bk-err', role: 'alert' });
      const input = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, class: 'bk-file', onchange: () => {
        const f = input.files && input.files[0];
        input.value = '';
        if (!f) return;
        err.textContent = '';
        if (f.size > 64 * 1024 * 1024) { err.textContent = T('This file is too large to be a Playdeck backup.', 'Dit bestand is te groot voor een Playdeck-back-up.'); return; }
        f.text().then((txt) => { const p = B.parse(txt); close(); S.backupUI.preview(p, txt.length); }).catch((e) => { err.textContent = e.code ? e.message : T("This file couldn't be read.", 'Dit bestand kon niet gelezen worden.'); });
      } });
      const f0 = B.file();
      const undoBox = h('div');
      B.lastSnapshot().then((s) => {
        if (!s || !undoBox.isConnected) return;
        undoBox.replaceChildren(h('div', { class: 'bk-sec' },
          h('h3', null, T('Undo the last import', 'Laatste import ongedaan maken')),
          h('p', null, T('Before every import we save a snapshot of this device. Saved on ', 'Voor elke import bewaren we een momentopname van dit toestel. Bewaard op ') + when(s.at) + '.'),
          h('div', { class: 'bk-row' },
            h('button', { class: 'btn', onclick: () => { if (!confirm(T('Put this device back as it was before the last import?', 'Dit toestel terugzetten zoals het was voor de laatste import?'))) return; B.undo().then(() => restart('undo')); } }, icon('undo'), T('Undo import', 'Import terugdraaien')),
            h('button', { class: 'btn', onclick: () => download(new File([s.text], 'playdeck-snapshot-' + App.today(new Date(s.at)) + '.json', { type: 'application/json' })) }, icon('download'), T('Save snapshot', 'Momentopname bewaren')))));
      });
      const nearby = App.net && App.net.supported();
      return [
        h('h2', null, T('Backup and transfer', 'Back-up en overzetten')),
        h('p', { class: 'sub' }, T('Everything stays on your devices: no account and no internet needed.', 'Alles blijft op je eigen toestellen: geen account en geen internet nodig.')),
        h('div', { class: 'bk-sec' },
          h('h3', null, T('Save a backup', 'Back-up maken')),
          h('p', null, T(`All players, XP, records, levels and achievements on this device in one file (${kb(f0.size)}). Sign-in details are never included.`, `Alle spelers, XP, records, levels en prestaties op dit toestel in één bestand (${kb(f0.size)}). Inloggegevens gaan nooit mee.`)),
          h('div', { class: 'bk-row' },
            h('button', { class: 'btn primary bk-export', onclick: () => download(B.file()) }, icon('download'), T('Save to file', 'Opslaan als bestand')),
            canShareFile(f0) ? h('button', { class: 'btn bk-share', onclick: () => navigator.share({ files: [B.file()], title: 'Playdeck' }).catch(() => {}) }, icon('share'), T('Share file', 'Bestand delen')) : null)),
        h('div', { class: 'bk-sec' },
          h('h3', null, T('Restore from a file', 'Terugzetten uit een bestand')),
          h('p', null, T('You see what is in it first, then choose to merge or replace.', 'Je ziet eerst wat erin staat en kiest dan samenvoegen of vervangen.')),
          h('div', { class: 'bk-row' }, h('button', { class: 'btn bk-import', onclick: () => input.click() }, icon('rows'), T('Choose file', 'Kies bestand')), input),
          err),
        nearby ? h('div', { class: 'bk-sec' },
          h('h3', null, T('Move to another device', 'Overzetten naar een ander toestel')),
          h('p', null, T('Both devices on the same Wi-Fi or hotspot (internet is not needed). Scan each other\'s code once.', 'Beide toestellen op dezelfde wifi of hotspot (internet is niet nodig). Scan één keer elkaars code.')),
          h('div', { class: 'bk-row' },
            h('button', { class: 'btn bk-send', onclick: () => { close(); S.backupUI.send(); } }, icon('qr'), T('Send from here', 'Vanaf hier versturen')),
            h('button', { class: 'btn bk-receive', onclick: () => { close(); S.backupUI.receive(); } }, icon('scan'), T('Receive here', 'Hier ontvangen')))) : null,
        undoBox,
        h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: close }, T('Done', 'Klaar'))),
      ];
    }, { wide: true });
  };

  const profileRow = (p) => h('div', { class: 'bk-p' },
    App.profile.avatar({ avatar: p.avatar || '🙂', color: p.color || 'var(--surface-3)' }, 34),
    h('div', { class: 'bk-name' }, h('b', null, p.name),
      h('small', null, T(`Level ${p.level} · ${p.played} games · ${p.records} records · ${p.achievements} achievements`, `Niveau ${p.level} · ${p.played} potjes · ${p.records} records · ${p.achievements} prestaties`))),
    h('span', { class: 'bk-xp' }, App.fmtNum(p.xp) + ' XP'));

  /** What is in a backup, and the choice: merge, replace or cancel (the same pattern as the cloud's first link). */
  S.backupUI.preview = function (parsed, size) {
    css();
    const theirs = B.summary(parsed.data), mine = B.current();
    let busy = false;
    App.modal((close) => {
      const go = (mode) => async () => {
        if (busy) return;
        busy = true;
        try { await B.importBackup(parsed, mode); close(); restart(mode); }
        catch { busy = false; App.toast(T('Importing failed, nothing was changed', 'Inlezen lukte niet, er is niets veranderd'), 4000); }
      };
      return [
        h('h2', null, T('Import this backup?', 'Deze back-up inlezen?')),
        h('p', { class: 'sub' }, (parsed.created ? T('Made on ', 'Gemaakt op ') + when(parsed.created) : T('Backup', 'Back-up')) + (size ? ' · ' + kb(size) : '')
          + ' · ' + T(`${theirs.length} ${theirs.length === 1 ? 'player' : 'players'}`, `${theirs.length} ${theirs.length === 1 ? 'speler' : 'spelers'}`)),
        h('div', { class: 'bk-list bk-theirs' }, theirs.map(profileRow)),
        h('p', { class: 'bk-h' }, T('On this device now', 'Nu op dit toestel')),
        h('div', { class: 'bk-list bk-mine' }, mine.map(profileRow)),
        h('p', { class: 'bk-note' }, T('Before importing we save a snapshot of this device, so you can undo it in Backup and transfer.', 'Voor het inlezen bewaren we een momentopname van dit toestel, zodat je het kunt terugdraaien bij Back-up en overzetten.')),
        h('div', { class: 'actions stack' },
          h('button', { class: 'btn lg primary bk-merge', onclick: go('merge') }, icon('plus'), T('Merge: keep the best of both', 'Samenvoegen: het beste van beide')),
          h('button', { class: 'btn lg bk-replace', onclick: go('replace') }, icon('phone'), T('Replace this device with the backup', 'Dit toestel vervangen door de back-up')),
          h('button', { class: 'btn', onclick: close }, T('Cancel', 'Annuleren'))),
      ];
    }, { wide: true, dismiss: false });
  };

  /** After an import or undo the app starts again, so every screen reads the new progress (js/shell/backup.js
      shows the result with an Undo button after the restart). */
  function restart(what) {
    if (App.cloud && App.cloud.signedIn && App.cloud.signedIn()) App.cloud.sync().catch(() => {});
    S.backupRestart(what);
  }

  /* ---------- device to device ---------- */
  let session = null; // { cancel(), release() } of a running transfer
  const stop = () => { if (session) { try { session.cancel(); } catch {} if (session.release) session.release(); session = null; } };
  const progressBar = () => { const i = h('i'); const el = h('div', { class: 'bk-progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' }, i); el.set = (f) => { const p = Math.round(f * 100); i.style.width = p + '%'; el.setAttribute('aria-valuenow', String(p)); }; return el; };

  /** Old device: shows its code, scans the reply, then sends everything. */
  S.backupUI.send = async function () {
    css();
    stop();
    const status = h('p', { class: 'sub bk-status', role: 'status' }, T('Creating code…', 'Code maken…'));
    const box = h('div', { class: 'qr-box big' });
    const bar = progressBar(); bar.hidden = true;
    const scanBtn = h('button', { class: 'btn primary block bk-scan', disabled: true, onclick: () => scan() }, icon('scan'), T('Scan reply', 'Scan antwoord'));
    const close = App.modal(() => [
      h('h2', null, T('Send to another device', 'Versturen naar een ander toestel')),
      h('p', { class: 'sub' }, T('1. On the new device open Settings, Backup and transfer, Receive here, and scan this code.', '1. Open op het nieuwe toestel Instellingen, Back-up en overzetten, Hier ontvangen, en scan deze code.')),
      box,
      h('p', { class: 'sub' }, T('2. Then scan the code that appears on the new device.', '2. Scan daarna de code die op het nieuwe toestel verschijnt.')),
      scanBtn, bar, status,
    ], { wide: true, onClose: stop });
    const me = App.profile.active();
    let host;
    try { host = await App.net.webrtc.host({ k: 'bk', n: String(me.name).slice(0, 20), a: me.avatar }); }
    catch (e) { status.textContent = e.message || T('Could not create a code', 'Kon geen code maken'); return; }
    session = { cancel: host.cancel, release: App.qr.keepAwake() };
    box.innerHTML = App.qr.svg(host.code, 4) || '';
    box.append(h('button', { class: 'btn sm', onclick: () => App.share({ text: host.code }) }, icon('copy'), T('Copy code', 'Kopieer code')));
    status.textContent = host.noNetwork ? T('No network: turn on Wi-Fi or a hotspot on both devices.', 'Geen netwerk: zet wifi of een hotspot aan op beide toestellen.') : '';
    scanBtn.disabled = false;
    async function scan() {
      const code = await App.qr.scan({ title: T('Scan the reply', 'Scan het antwoord') });
      if (!code) return;
      scanBtn.disabled = true;
      status.textContent = T('Connecting…', 'Verbinden…');
      try {
        const net = await host.accept(code);
        session.cancel = () => net.close();
        status.textContent = T('Sending…', 'Versturen…');
        bar.hidden = false;
        await B.send(net, B.text(), (f) => bar.set(f));
        App.sfx.good();
        status.textContent = T('Sent! Choose on the new device whether to merge or replace.', 'Verstuurd! Kies op het nieuwe toestel of je samenvoegt of vervangt.');
        setTimeout(() => { net.close(); if (session) { session.release && session.release(); session = null; } }, 1500);
      } catch (e) { status.textContent = e.message; scanBtn.disabled = false; }
    }
    return close;
  };

  /** New device: scans the old device's code, shows its reply, receives, then the usual preview. */
  S.backupUI.receive = async function () {
    css();
    stop();
    App.net.webrtc.warm();
    const code = await App.qr.scan({ title: T('Scan the code on the old device', 'Scan de code op het oude toestel') });
    if (!code) { App.net.webrtc.cool(); return; }
    let j;
    try { j = await App.net.webrtc.join(code, { k: 'bk-in' }); }
    catch (e) { App.toast(e.message, 4000); return; }
    if (!j.meta || j.meta.k !== 'bk') { j.cancel(); App.toast(T('This is not a transfer code. On the old device tap Send from here in Backup and transfer.', 'Dit is geen overzetcode. Tik op het oude toestel op Vanaf hier versturen bij Back-up en overzetten.'), 5000); return; }
    session = { cancel: j.cancel, release: App.qr.keepAwake() };
    const status = h('p', { class: 'sub bk-status', role: 'status' }, T('Waiting for ', 'Wachten op ') + (j.meta.a ? j.meta.a + ' ' : '') + (j.meta.n || T('the other device', 'het andere toestel')) + '…');
    const bar = progressBar(); bar.hidden = true;
    let finished = false;
    const close = App.modal(() => [
      h('h2', null, T('Receive from another device', 'Ontvangen van een ander toestel')),
      h('p', { class: 'sub' }, T('Let the old device scan this code.', 'Laat het oude toestel deze code scannen.')),
      h('div', { class: 'qr-box big', html: App.qr.svg(j.code, 4) || '' }),
      h('button', { class: 'btn sm', onclick: () => App.share({ text: j.code }) }, icon('copy'), T('Copy code', 'Kopieer code')),
      bar, status,
    ], { wide: true, onClose: () => { if (!finished) stop(); } });
    try {
      const net = await j.ready;
      session.cancel = () => net.close();
      status.textContent = T('Receiving…', 'Ontvangen…');
      bar.hidden = false;
      const body = await B.receive(net, (f) => bar.set(f));
      const parsed = B.parse(body);
      finished = true;
      setTimeout(() => net.close(), 1000);
      if (session) { session.release && session.release(); session = null; }
      App.sfx.good();
      close();
      S.backupUI.preview(parsed, body.length);
    } catch (e) { status.textContent = e.message; }
  };
})(window.App);
