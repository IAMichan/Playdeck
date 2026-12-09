/* Social play: quick reactions, spectators and the room menu, for every Nearby and Online room.

   Reactions are a fixed set of emoji and preset phrases (no free text, so nothing needs moderation). On the wire a
   reaction is only { k: 'rx', id }: every device shows it in its own language. They travel in their own envelope
   (room envelope 'sx', or { _sx } on a 2-player transport, js/core/net.js), so games never see them, and every
   device checks them strictly: only known ids, and at most 1 per second and 5 per 10 seconds per sender (the
   receiver allows a little more, since a poll can bring two at once).

   App.social.bar(link, opts) → { el, destroy() }: the row under the mode banner with the reaction button, the
   spectator count and the room menu (mute reactions on this device, allow spectators, add a spectator Nearby).
   link is a room (js/core/room.js) or a raw 2-player transport. Bubbles float up near the sender's seat: any element
   with data-seat="N" (board game player chips have it), otherwise next to the bar; a polite live region reads them.
   App.social.lobbyInfo(room) → a line for lobbies: how many are watching, and the host's "Allow spectators" switch.
   At your pace has no reactions: its games only store moves on the server (no live channel to send them over). */
(function (App) {
  'use strict';
  const { h, icon } = App;
  const T = App.T;

  const REACTIONS = [
    { id: 'thumbs', e: '👍', label: () => T('Thumbs up', 'Duim omhoog') },
    { id: 'clap', e: '👏', label: () => T('Applause', 'Applaus') },
    { id: 'laugh', e: '😂', label: () => T('Laughing', 'Lachen') },
    { id: 'wow', e: '😮', label: () => T('Wow', 'Wauw') },
    { id: 'sad', e: '😢', label: () => T('Sad', 'Verdrietig') },
    { id: 'fire', e: '🔥', label: () => T('On fire', 'In vorm') },
    { id: 'heart', e: '❤️', label: () => T('Heart', 'Hartje') },
    { id: 'party', e: '🎉', label: () => T('Party', 'Feest') },
    { id: 'good', label: () => T('Good move!', 'Goede zet!') },
    { id: 'oops', label: () => T('Oops', 'Oeps') },
    { id: 'turn', label: () => T('Your turn', 'Jouw beurt') },
    { id: 'hurry', label: () => T('Hurry up', 'Schiet op') },
    { id: 'think', label: () => T('Let me think…', 'Even denken…') },
    { id: 'wp', label: () => T('Well played', 'Goed gespeeld') },
    { id: 'gg', label: () => 'GG' },
    { id: 'again', label: () => T('Again?', 'Nog een keer?') },
  ];
  const BY_ID = Object.fromEntries(REACTIONS.map((r) => [r.id, r]));
  const SEND = { gap: 1000, per: 5, window: 10000 }; // what a device may send
  const ACCEPT = { per: 6, window: 10000 }; // what a device accepts from one sender (one extra: polls can bunch)

  const muted = () => !!App.store.get('social:mute', false);
  const noSpectators = () => !!App.store.get('social:nospec', false);

  /* ---------- checking ---------- */
  const seen = new Map(); // sender key → arrival times
  /** A clean reaction { k: 'rx', id } or null. With a key, also counts it against that sender's limit. */
  function check(d, key) {
    if (!d || typeof d !== 'object' || Array.isArray(d) || d.k !== 'rx' || typeof d.id !== 'string' || !Object.hasOwn(BY_ID, d.id)) return null;
    if (key != null) {
      const now = Date.now();
      const list = (seen.get(key) || []).filter((t) => now - t < ACCEPT.window);
      if (list.length >= ACCEPT.per) { seen.set(key, list); return null; }
      list.push(now);
      seen.set(key, list);
      if (seen.size > 200) seen.delete(seen.keys().next().value);
    }
    return { k: 'rx', id: d.id };
  }
  /** This device's own sending limit: ms to wait before the next reaction may go (0 = now). */
  const sent = [];
  function wait() {
    const now = Date.now();
    while (sent.length && now - sent[0] >= SEND.window) sent.shift();
    const last = sent.length ? sent[sent.length - 1] : -Infinity;
    const byGap = last + SEND.gap - now;
    const byWindow = sent.length >= SEND.per ? sent[0] + SEND.window - now : 0;
    return Math.max(0, byGap, byWindow);
  }

  const textOf = (id) => { const r = BY_ID[id]; return r ? r.e || r.label() : ''; };
  const spoken = (id) => { const r = BY_ID[id]; return r ? r.label() : ''; };

  /* ---------- bubbles and the live region ---------- */
  let layer = null, live = null;
  function ensureLayer() {
    if (layer && layer.isConnected) return;
    live = h('div', { class: 'sx-live', role: 'status', 'aria-live': 'polite' });
    layer = h('div', { class: 'sx-layer', 'aria-hidden': 'true' });
    document.body.append(layer, live);
  }
  function anchorFor(seat, scope) {
    if (seat == null || seat < 0) return null;
    const roots = [scope, document].filter(Boolean);
    for (const r of roots) {
      const list = r.querySelectorAll('[data-seat="' + seat + '"]');
      for (const el of list) if (el.offsetParent !== null || el.getClientRects().length) return el;
    }
    return null;
  }
  /** Shows a reaction near the sender's seat, or next to `fallback` with the sender's name. */
  function bubble(id, who, seat, scope, fallback) {
    if (!BY_ID[id]) return;
    ensureLayer();
    live.textContent = '';
    // a new text node each time, so screen readers announce the same reaction twice in a row too
    setTimeout(() => { if (live) live.textContent = (who ? who + ': ' : '') + spoken(id); }, 30);
    const anchor = anchorFor(seat, scope);
    const el = h('div', { class: 'sx-bubble' + (BY_ID[id].e ? ' emoji' : '') },
      h('span', { class: 'sx-text' }, textOf(id)),
      !anchor && who ? h('small', null, who) : null);
    const at = (anchor || fallback || document.body).getBoundingClientRect();
    const x = Math.max(12, Math.min(window.innerWidth - 12, at.left + at.width / 2));
    const y = Math.max(12, anchor ? at.top : at.bottom + 8);
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    while (layer.childElementCount >= 6) layer.firstElementChild.remove();
    layer.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  /* ---------- the bar ---------- */
  /** A room, or a raw 2-player transport made to look like one. */
  function adapt(link, opts) {
    if (link && link.players && link.onSocial) return link;
    return {
      raw: true, seat: 0, players: null, spectators: 0, spectator: false, tv: false, host: !!(opts && opts.host),
      sendSocial: (d) => { const c = check(d, null); if (c && link.sendSocial) link.sendSocial(c); },
      onSocial: (fn) => (link && link.onSocial ? link.onSocial((d) => { const c = check(d, 'legacy'); if (c) fn(c, 1); }) : () => {}),
      onSpectators: () => () => {},
      onClose: link && link.onClose ? (fn) => link.onClose(fn) : () => () => {},
    };
  }
  const nameOf = (room, seat, opts) => {
    if (room.raw) return seat === 0 ? App.profile.active().name : (opts && opts.opponent) || T('Opponent', 'Tegenstander');
    const p = room.players && room.players[seat];
    return p ? p.name : '';
  };
  const watchLabel = (n) => (n === 1 ? T('1 watching', '1 kijkt mee') : T(`${n} watching`, `${n} kijken mee`));

  const bars = new WeakMap(); // one bar per room: a game that remounts every round (a race) doesn't pile them up
  /** opts: { scope (element where seats live), opponent (name, raw transports), big (TV: no button, larger bubbles) } */
  function bar(link, opts) {
    opts = opts || {};
    if (link && bars.get(link)) bars.get(link).destroy();
    const room = adapt(link, opts);
    const offs = [];
    const canReact = !room.spectator && !(room.tv && room.host) && !opts.watchOnly;
    const el = h('div', { class: 'sx-bar' + (opts.big ? ' big' : '') });
    const picker = h('div', { class: 'sx-pick', hidden: true, role: 'group', 'aria-label': T('Reactions', 'Reacties') });
    const note = h('span', { class: 'sx-note', 'aria-live': 'polite' });
    let pickerOpen = false;
    const reactBtn = canReact ? h('button', {
      type: 'button', class: 'btn sm sx-react', 'aria-expanded': 'false', 'aria-haspopup': 'true',
      onclick: () => toggle(!pickerOpen),
    }, h('span', { 'aria-hidden': 'true' }, '😊'), T('React', 'Reageer')) : null;
    const watching = h('span', { class: 'sx-watch', hidden: true });
    const watchMe = room.spectator ? h('span', { class: 'sx-chip' }, '👀 ', T("You're watching", 'Je kijkt mee')) : null;
    const menuBtn = h('button', { type: 'button', class: 'icon-btn sx-menu', title: T('Room menu', 'Kamermenu'), 'aria-label': T('Room menu', 'Kamermenu'), onclick: () => menu(room, opts) }, icon('settings'));

    function toggle(open) {
      pickerOpen = open;
      picker.hidden = !open;
      if (reactBtn) reactBtn.setAttribute('aria-expanded', String(open));
      if (open) { drawPicker(); const f = picker.querySelector('button'); if (f) f.focus({ preventScroll: true }); }
    }
    function drawPicker() {
      picker.replaceChildren(
        h('div', { class: 'sx-emoji' }, REACTIONS.filter((r) => r.e).map((r) => h('button', { type: 'button', class: 'sx-opt', title: r.label(), 'aria-label': r.label(), onclick: () => send(r.id) }, r.e))),
        h('div', { class: 'sx-phrases' }, REACTIONS.filter((r) => !r.e).map((r) => h('button', { type: 'button', class: 'chip sx-opt', onclick: () => send(r.id) }, r.label()))));
    }
    function send(id) {
      const w = wait();
      if (w > 0) {
        note.textContent = T('Easy… wait a moment', 'Rustig aan… even wachten');
        el.classList.add('limited');
        clearTimeout(send.t);
        send.t = setTimeout(() => { note.textContent = ''; el.classList.remove('limited'); }, Math.min(w, 3000));
        return false;
      }
      sent.push(Date.now());
      room.sendSocial({ k: 'rx', id });
      toggle(false);
      if (reactBtn) reactBtn.focus({ preventScroll: true });
      bubble(id, nameOf(room, room.seat, opts), room.seat, opts.scope, el);
      return true;
    }
    function showCount(n) {
      watching.hidden = !n;
      watching.textContent = n ? '👀 ' + n : '';
      watching.setAttribute('aria-label', watchLabel(n));
      watching.title = watchLabel(n);
    }
    showCount(room.spectators || 0);
    offs.push(room.onSpectators((n) => showCount(n)));
    offs.push(room.onSocial((d, fromSeat) => {
      if (muted() || fromSeat === room.seat) return;
      bubble(d.id, nameOf(room, fromSeat, opts), fromSeat, opts.scope, el);
    }));
    const onKey = (e) => { if (e.key === 'Escape' && pickerOpen) { toggle(false); if (reactBtn) reactBtn.focus(); } };
    const onDoc = (e) => { if (pickerOpen && !el.contains(e.target)) toggle(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDoc);
    App.append(el, [reactBtn, watchMe, watching, note, h('span', { class: 'sx-gap' }), menuBtn, picker]);
    const ctl = {
      el,
      send,
      destroy() {
        if (link && bars.get(link) === ctl) bars.delete(link);
        offs.splice(0).forEach((off) => { try { off && off(); } catch (_e) {} });
        document.removeEventListener('keydown', onKey);
        document.removeEventListener('pointerdown', onDoc);
        el.remove();
      },
    };
    if (link && typeof link === 'object') bars.set(link, ctl);
    return ctl;
  }

  /* ---------- room menu ---------- */
  function menu(room, opts) {
    App.modal((close) => {
      const muteBtn = h('button', { type: 'button', class: 'btn block sx-mute', 'aria-pressed': String(muted()) });
      const drawMute = () => {
        muteBtn.replaceChildren(icon(muted() ? 'mute' : 'volume'), muted() ? T('Reactions are muted on this device', 'Reacties staan uit op dit toestel') : T('Mute reactions on this device', 'Reacties uitzetten op dit toestel'));
        muteBtn.setAttribute('aria-pressed', String(muted()));
      };
      muteBtn.onclick = () => { App.store.set('social:mute', !muted()); drawMute(); };
      drawMute();
      const specLine = h('p', { class: 'sub' }, room.raw
        ? T('Spectators can watch group rooms and big-screen rooms.', 'Toeschouwers kunnen meekijken in groepskamers en kamers op een groot scherm.')
        : room.spectators ? watchLabel(room.spectators) : T('Nobody is watching.', 'Niemand kijkt mee.'));
      const allow = room.host && !room.raw ? specSwitch(room) : null;
      const add = room.host && room.via === 'nearby' && room.createNearbyOffer ? h('button', { type: 'button', class: 'btn block', onclick: () => { close(); addSpectator(room); } }, icon('qr'), T('Add a spectator', 'Toeschouwer toevoegen')) : null;
      return [
        h('h2', null, T('Room', 'Kamer')),
        h('div', { class: 'sx-menu-list' },
          muteBtn,
          h('h3', null, T('Spectators', 'Toeschouwers')),
          specLine,
          allow,
          add,
          opts && opts.extra ? opts.extra(close) : null),
      ];
    });
  }

  /** The host's switch: may other devices watch? Remembered on this device for the next room. */
  function specSwitch(room) {
    const btn = h('button', { type: 'button', class: 'btn block sx-allow', role: 'switch' });
    const draw = () => {
      const on = room.spectatorsAllowed;
      btn.setAttribute('aria-checked', String(on));
      btn.replaceChildren(icon(on ? 'check' : 'x'), on ? T('Spectators allowed', 'Toeschouwers toegestaan') : T('Spectators not allowed', 'Toeschouwers niet toegestaan'));
    };
    btn.onclick = () => {
      room.setSpectatorsAllowed(!room.spectatorsAllowed);
      App.store.set('social:nospec', !room.spectatorsAllowed);
      draw();
    };
    draw();
    return btn;
  }

  /** Nearby host: one QR code for a device that only watches (also while a round is running). */
  async function addSpectator(room) {
    let offer;
    try { offer = await room.createNearbyOffer({ spectator: true }); } catch (e) { App.toast((e && e.message) || T('Could not create code', 'Code maken mislukt')); return; }
    if (!offer) return;
    const awake = App.qr.keepAwake ? App.qr.keepAwake() : null;
    const status = h('p', { class: 'sub' }, T('Let the spectator scan this code with "Join" on the Nearby screen, then scan the code on their screen.', 'Laat de toeschouwer deze code scannen met "Doe mee" op het scherm Dichtbij en scan daarna de code op hun scherm.'));
    App.modal((close) => [
      h('h2', null, T('Add a spectator', 'Toeschouwer toevoegen')),
      h('div', { class: 'qr-box', html: App.qr.svg(offer.code, 4) || '' }),
      status,
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn', onclick: () => App.share({ text: offer.code }) }, icon('copy'), T('Copy code', 'Kopieer code')),
        h('button', {
          type: 'button', class: 'btn primary', id: 'sx-scan',
          onclick: async () => {
            const code = await App.qr.scan({ title: T('Scan the reply', 'Scan het antwoord') });
            if (!code) return;
            status.textContent = T('Connecting…', 'Verbinden…');
            try { await offer.accept(code); close(); App.toast(T('A spectator is watching', 'Er kijkt een toeschouwer mee')); }
            catch (e) { status.textContent = (e && e.message) || T('Could not connect', 'Verbinden mislukt'); }
          },
        }, icon('scan'), T('Scan reply', 'Scan antwoord'))),
    ], { onClose: () => { try { offer.cancel(); } catch (_e) {} if (awake) awake(); } });
  }

  /** A line for lobbies: how many devices watch, and the host's switch. Keeps itself up to date. */
  function lobbyInfo(room) {
    if (!room || !room.onSpectators) return null;
    const text = h('span', { class: 'sx-count' });
    const add = room.host && room.via === 'nearby' && room.createNearbyOffer
      ? h('button', { type: 'button', class: 'btn sm', onclick: () => addSpectator(room) }, icon('qr'), T('Add a spectator', 'Toeschouwer toevoegen')) : null;
    const el = h('div', { class: 'sx-lobby' }, h('span', { 'aria-hidden': 'true' }, '👀'), text, room.host ? specSwitch(room) : null, add);
    const draw = (n) => {
      text.textContent = n ? watchLabel(n) : room.spectatorsAllowed ? T('Others can join to watch', 'Anderen kunnen meekijken') : T('No spectators', 'Geen toeschouwers');
    };
    draw(room.spectators || 0);
    const off = room.onSpectators((n) => { if (!el.isConnected) { off(); return; } draw(n); });
    return el;
  }

  const CSS = `
  .sx-bar { position: relative; display: flex; align-items: center; gap: 8px; width: 100%; max-width: 640px; margin: 0 auto 8px; flex-wrap: wrap; }
  .sx-bar .sx-gap { flex: 1; }
  .sx-bar .btn.sm { height: 36px; }
  .sx-bar.limited .sx-react { opacity: .6; }
  .sx-note { font-size: 12.5px; color: var(--muted); }
  .sx-watch, .sx-chip { display: inline-flex; align-items: center; gap: 4px; height: 30px; padding: 0 10px; border: 2px solid var(--edge, var(--line)); border-radius: 99px; background: var(--surface); font: 750 13px var(--round, inherit); }
  .sx-pick { position: absolute; top: calc(100% + 6px); left: 0; z-index: 30; width: min(340px, calc(100vw - 32px)); padding: 10px; border: 2px solid var(--edge, var(--line)); border-radius: 16px; background: var(--surface); box-shadow: var(--shadow-lg); display: flex; flex-direction: column; gap: 8px; }
  .sx-emoji { display: grid; grid-template-columns: repeat(8, 1fr); gap: 4px; }
  .sx-emoji .sx-opt { height: 38px; border: 0; border-radius: 10px; background: var(--surface-2); font-size: 21px; cursor: pointer; }
  .sx-emoji .sx-opt:hover, .sx-emoji .sx-opt:focus-visible { background: var(--surface-3); }
  .sx-phrases { display: flex; flex-wrap: wrap; gap: 6px; }
  .sx-phrases .sx-opt { height: 32px; padding: 0 11px; font-size: 13px; cursor: pointer; }
  .sx-layer { position: fixed; inset: 0; pointer-events: none; z-index: 60; }
  .sx-bubble { position: fixed; transform: translate(-50%, -100%); display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 6px 12px; border: 2px solid var(--edge, var(--ink)); border-radius: 16px; background: var(--surface); color: var(--ink); box-shadow: 0 3px 0 var(--edge, var(--ink)); font: 800 15px var(--round, inherit); white-space: nowrap; animation: sx-up 2.6s ease-out forwards; }
  .sx-bubble.emoji .sx-text { font-size: 26px; line-height: 1.1; }
  .sx-bubble small { font: 650 11px var(--font); color: var(--muted); }
  @keyframes sx-up { 0% { opacity: 0; margin-top: 6px; } 12% { opacity: 1; margin-top: 0; } 75% { opacity: 1; } 100% { opacity: 0; margin-top: -34px; } }
  @media (prefers-reduced-motion: reduce) { .sx-bubble { animation: sx-fade 2.6s linear forwards; } @keyframes sx-fade { 0%, 80% { opacity: 1; } 100% { opacity: 0; } } }
  .sx-live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; }
  .sx-menu-list { display: flex; flex-direction: column; gap: 10px; text-align: left; }
  .sx-menu-list h3 { margin: 8px 0 0; font-size: 15px; }
  .sx-menu-list .sub { margin: 0; }
  .sx-lobby { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13.5px; color: var(--ink-2); }
  .sx-lobby .sx-count { flex: 1; min-width: 120px; }
  .sx-lobby .btn { height: 34px; width: auto; font-size: 13px; }
  body.tv-big .sx-bubble { font-size: 26px; padding: 10px 18px; }
  body.tv-big .sx-bubble.emoji .sx-text { font-size: 48px; }
  `;
  App.injectCss('social', CSS);

  App.social = { REACTIONS, check, wait, bar, bubble, menu, lobbyInfo, specSwitch, addSpectator, muted, noSpectators, label: spoken };
})(window.App);
