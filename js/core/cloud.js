/* Cloud: optioneel inloggen met een Infaris-account (Infaris Auth via Guard Hosting) en je voortgang
   synchroniseren tussen apparaten. Zonder inloggen blijft alles zoals het was: alleen lokaal.

   Inloggen: ons eigen scherm (js/shell/login.js) vraagt via Infaris Auth een code per e-mail aan (/otp) en
   wisselt die in voor een sessie (/verify); een nieuw adres krijgt daarbij meteen een account. Lukt dat zo niet
   (bijvoorbeeld een tweede stap met een authenticator-app), dan de gehoste loginpagina van Infaris Auth met
   PKCE; terug op de app met ?code=, die we inwisselen voor een sessie. Het access token (15 min) wordt
   ververst met het refresh token. De sessie staat in localStorage onder SESSION, buiten "speelkamer:", zodat
   hij niet zelf gesynchroniseerd of gewist wordt.

   Sync: per sleutel uit App.store. Lokaal houden we bij welke sleutels veranderd zijn (dirty); de server geeft
   elke wijziging een oplopend rev, zodat een toestel "alles na rev X" ophaalt. Eerst ophalen (lokale dirty
   sleutels winnen), dan versturen. Laatste schrijver wint per sleutel. */
(function (App) {
  'use strict';
  const { store } = App;
  const SESSION = 'speelkamer-cloud:session', STATE = 'speelkamer-cloud:state', PKCE = 'speelkamer-cloud:pkce', BACK = 'speelkamer-cloud:back';
  const ANON = 'speelkamer-cloud:anon'; // anoniem Infaris-account van dit toestel, alleen voor online spelen
  /** Blijft per toestel: thema, geluid, trillen, actieve speler, filter op het startscherm. */
  const LOCAL = /^(theme|sound|haptics|activeProfile|filter)$/;
  const cfg = () => (App.config && App.config.cloud) || {};
  const key = () => (App.config && App.config.online && App.config.online.key) || '';
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  let session = read(SESSION, null);
  let state = read(STATE, null) || {}; // { user, rev, dirty: {key: 1}, linked, last }
  let applying = false, timer = null, running = null, again = false;
  const listeners = new Set();
  const saveState = () => write(STATE, state);
  const emit = () => listeners.forEach((fn) => { try { fn(); } catch (e) {} });
  const syncable = (k) => !LOCAL.test(k);

  /* ---------- Infaris Auth ---------- */
  const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const verifier = () => b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = async (v) => b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
  const returnUrl = () => location.origin + location.pathname;

  async function authRequest(path, body, token, method) {
    const headers = { apikey: key() };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = 'Bearer ' + token;
    const res = await fetch(cfg().auth.replace(/\/$/, '') + path, { method: method || 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store' });
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) { const e = new Error((data && data.error && data.error.message) || res.statusText); e.status = res.status; e.code = data && data.error && data.error.code; e.retryAfter = Number(res.headers.get('retry-after')) || 0; throw e; }
    return data;
  }
  function setSession(s) {
    session = s;
    write(SESSION, s);
    emit();
  }
  /** Een geldig access token, zo nodig ververst; null als je (niet meer) ingelogd bent. */
  async function token() {
    if (!session) return null;
    if (session.expires_at - 60 > Date.now() / 1000) return session.access_token;
    const fresh = read(SESSION, null); // een ander tabblad kan al ververst hebben
    if (fresh && fresh.refresh_token !== session.refresh_token && fresh.expires_at - 60 > Date.now() / 1000) { session = fresh; return session.access_token; }
    try {
      setSession(await authRequest('/token?grant_type=refresh_token', { refresh_token: session.refresh_token }));
      return session.access_token;
    } catch (e) {
      if (e.status === 400 || e.status === 401) { signedOut(); App.toast('Je bent uitgelogd. Log opnieuw in om te synchroniseren.', 4000); }
      throw e;
    }
  }
  function signedOut() {
    clearTimeout(timer);
    setSession(null);
    state = {};
    saveState();
    emit();
  }

  /* ---------- anonieme identiteit voor online spelen ----------
     Online spelen (vrienden, kamers, dagelijkse ranglijst) gaat met een Infaris Auth-token. Wie niet is ingelogd
     krijgt bij de eerste online actie een anoniem account voor dit toestel: geen e-mail, alleen een id. */
  let anon = read(ANON, null), anonBusy = null;
  const live = (s) => s && s.expires_at - 60 > Date.now() / 1000;
  const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  /** Botbescherming (ALTCHA): het getal n met sha256(salt + n) == challenge, in porties zodat de app blijft reageren. */
  async function solvePow(c) {
    const enc = new TextEncoder();
    for (let start = 0; start <= c.maxnumber; start += 500) {
      const end = Math.min(start + 499, c.maxnumber), tries = [];
      for (let n = start; n <= end; n++) tries.push(crypto.subtle.digest('SHA-256', enc.encode(c.salt + n)));
      const found = (await Promise.all(tries)).findIndex((h) => hex(h) === c.challenge);
      if (found >= 0) return btoa(JSON.stringify({ algorithm: c.algorithm, challenge: c.challenge, number: start + found, salt: c.salt, signature: c.signature }));
    }
    throw new Error('Geen oplossing voor de botcontrole');
  }
  function setAnon(s) { anon = s; write(ANON, s); }
  async function anonToken() {
    const stored = read(ANON, null); // een ander tabblad kan al ververst of aangemaakt hebben
    if (live(stored)) { anon = stored; return anon.access_token; }
    if (stored) {
      try { setAnon(await authRequest('/token?grant_type=refresh_token', { refresh_token: stored.refresh_token })); return anon.access_token; }
      catch (e) { if (e.status !== 400 && e.status !== 401) throw e; setAnon(null); }
    }
    let altcha = null;
    try { altcha = await solvePow(await authRequest('/challenge', undefined, null, 'GET')); } catch (e) { if (e.status && e.status !== 404) throw e; } // 404: botbescherming uit
    setAnon(await authRequest('/signup/anonymous', altcha ? { altcha } : {}));
    return anon.access_token;
  }
  /** Token en gebruiker voor online spelen: je eigen account als je bent ingelogd, anders het anonieme van dit toestel. */
  async function onlineAuth() {
    if (session) {
      try { const t = await token(); if (t) return { token: t, user: session.user.id }; } catch (e) { if (session) throw e; }
    }
    if (!anonBusy) anonBusy = anonToken().finally(() => { anonBusy = null; });
    const t = await anonBusy;
    return { token: t, user: anon.user.id };
  }

  /* ---------- inloggen met een code per e-mail, in de app zelf ---------- */
  let pending = null; // { email, verifier, codeLength }
  let powNext = null;
  /** De botcontrole alvast oplossen terwijl je je adres typt; null als het project hem niet vraagt. */
  function prepareBotCheck() {
    if (!powNext) {
      powNext = authRequest('/challenge', undefined, null, 'GET').then(solvePow)
        .catch((e) => { if (e.status === 404) return null; powNext = null; throw e; });
    }
    return powNext;
  }
  /** Een code naar dit adres sturen. Geeft { codeLength, expiresIn }. Altijd hetzelfde antwoord, ook voor een onbekend adres. */
  async function requestCode(email) {
    const altcha = await prepareBotCheck();
    powNext = null; // een oplossing werkt één keer
    const v = verifier();
    const res = await authRequest('/otp', { email, flow_challenge: await challenge(v), flow_challenge_method: 'S256', language: 'nl', ...(altcha ? { altcha } : {}) });
    pending = { email, verifier: v, codeLength: (res && res.code_length) || 6 };
    return { codeLength: pending.codeLength, expiresIn: (res && res.expires_in) || 600 };
  }
  /** De code uit de mail inwisselen voor een sessie. Gooit een fout met code 'mfa_required' als er een tweede stap nodig is. */
  async function verifyCode(code) {
    if (!pending) throw Object.assign(new Error('Vraag eerst een code aan'), { code: 'no_code' });
    const res = await authRequest('/verify', { email: pending.email, code, flow_verifier: pending.verifier });
    if (!res || res.mfa_required || !res.access_token) throw Object.assign(new Error('Tweede stap nodig'), { code: 'mfa_required' });
    pending = null;
    setSession(res);
    cloud.sync().catch(() => {});
    return res.user;
  }

  /** Terug van de loginpagina: ?code= inwisselen voor een sessie. */
  async function handleRedirect() {
    const url = new URL(location.href);
    const code = url.searchParams.get('code'), err = url.searchParams.get('error');
    const v = sessionStorage.getItem(PKCE);
    if (!(code || err) || !v) return;
    url.searchParams.delete('code'); url.searchParams.delete('error'); url.searchParams.delete('error_description');
    const back = sessionStorage.getItem(BACK);
    sessionStorage.removeItem(PKCE); sessionStorage.removeItem(BACK);
    history.replaceState(history.state, '', url.toString());
    if (back && back !== location.hash) location.hash = back; // terug naar het scherm waar je op Inloggen drukte
    if (err) { App.toast('Inloggen is niet gelukt'); return; }
    try {
      setSession(await authRequest('/token?grant_type=pkce', { auth_code: code, code_verifier: v }));
      App.toast('Ingelogd als ' + session.user.email);
      return true;
    } catch (e) {
      App.toast('Inloggen is niet gelukt, probeer het opnieuw');
    }
  }

  /* ---------- Data API ---------- */
  async function rpc(fn, args) {
    const c = App.config.online || {}, t = await token();
    if (!t) throw new Error('signed out');
    const res = await fetch(c.url.replace(/\/$/, '') + '/rpc/' + fn, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: c.key, Authorization: 'Bearer ' + t },
      body: JSON.stringify(args || {}),
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    if (!res.ok) { const e = new Error((data && (data.message || data.error)) || res.statusText); e.status = res.status; throw e; }
    return data;
  }

  /* ---------- sync ---------- */
  store.onChange = (k) => {
    if (applying || !session || !state.linked || !syncable(k)) return;
    state.dirty = state.dirty || {};
    state.dirty[k] = 1;
    saveState();
    schedule(3000);
  };
  function schedule(ms) {
    clearTimeout(timer);
    if (session && state.linked) timer = setTimeout(() => cloud.sync().catch(() => {}), ms);
  }
  const rawValue = (k) => { try { const v = localStorage.getItem(store.PREFIX + k); return v == null ? null : JSON.parse(v); } catch (e) { return null; } };
  function applyRemote(rows) {
    applying = true;
    try {
      rows.forEach((r) => {
        if (!syncable(r.key) || (state.dirty && state.dirty[r.key])) return;
        if (r.value == null) store.del(r.key); else store.set(r.key, r.value);
      });
    } finally { applying = false; }
  }
  async function pull() {
    let changed = false;
    for (;;) {
      const rows = await rpc('sk_cloud_pull', { p_after: state.rev || 0 });
      if (!rows || !rows.length) break;
      applyRemote(rows);
      state.rev = rows[rows.length - 1].rev;
      saveState();
      changed = true;
      if (rows.length < 500) break;
    }
    return changed;
  }
  async function push() {
    const keys = Object.keys(state.dirty || {});
    for (let i = 0; i < keys.length; i += 200) {
      const part = keys.slice(i, i + 200);
      const items = part.map((k) => ({ k, v: rawValue(k) }));
      await rpc('sk_cloud_push', { p_items: items });
      // alleen afvinken wat intussen niet opnieuw veranderd is
      items.forEach((i) => { if (JSON.stringify(rawValue(i.k)) === JSON.stringify(i.v)) delete state.dirty[i.k]; });
      saveState();
    }
  }
  /** Heeft dit toestel eigen voortgang (meer dan het lege standaardprofiel)? */
  const hasLocalProgress = () => store.keys('p:').some((k) => !/:online$/.test(k));
  const markAllDirty = () => { state.dirty = {}; store.keys().filter(syncable).forEach((k) => (state.dirty[k] = 1)); saveState(); };
  function replaceLocal() {
    applying = true;
    try { store.keys().filter(syncable).forEach((k) => store.del(k)); } finally { applying = false; }
    state.dirty = {};
    state.rev = 0;
  }

  /** Eerste keer met deze gebruiker op dit toestel: kiezen welke voortgang blijft. */
  async function link() {
    const info = await rpc('sk_cloud_info');
    const cloudHas = info && info.keys > 0;
    let choice = 'upload';
    if (cloudHas && !hasLocalProgress()) choice = 'download';
    else if (cloudHas) choice = await cloud.ask(info);
    if (!choice) { await cloud.signOut(); return false; }
    state.user = session.user.id;
    state.linked = true;
    if (choice === 'download') replaceLocal();
    else {
      if (cloudHas) await rpc('sk_cloud_reset');
      state.rev = 0;
      markAllDirty();
    }
    saveState();
    return true;
  }

  const cloud = {
    /** Ingesteld (en er is een sleutel)? Zonder configuratie verschijnt er niets van de cloud in de app. */
    available: () => !!(cfg().auth && key() && App.config.online && App.config.online.url),
    user: () => (session && session.user) || null,
    /** { token, user } voor de Data API van online spelen; maakt zo nodig een anoniem account aan. */
    onlineAuth,
    signedIn: () => !!session,
    status: () => ({ last: state.last || null, busy: !!running, error: state.error || null, pending: Object.keys(state.dirty || {}).length }),
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    /** Inloggen: ons eigen scherm als de schil dat levert (cloud.login), anders de gehoste loginpagina. */
    signIn() { return cloud.login ? cloud.login() : cloud.signInHosted(); },
    prepareBotCheck,
    requestCode,
    verifyCode,
    /** Naar de gehoste loginpagina van Infaris Auth (ook voor een nieuw account of een tweede stap). */
    async signInHosted() {
      if (!navigator.onLine) { App.toast('Je bent offline'); return; }
      const v = verifier();
      sessionStorage.setItem(PKCE, v);
      sessionStorage.setItem(BACK, location.hash || '');
      const url = new URL(cfg().auth.replace(/\/$/, '') + '/login');
      url.searchParams.set('redirect_to', returnUrl());
      url.searchParams.set('code_challenge', await challenge(v));
      url.searchParams.set('lang', 'nl');
      location.assign(url.toString());
    },
    /** Uitloggen: je voortgang blijft op dit toestel staan. */
    async signOut() {
      const t = session && session.access_token;
      if (t && session.expires_at > Date.now() / 1000) authRequest('/logout?scope=local', undefined, t).catch(() => {});
      signedOut();
    },
    /** Ophalen en versturen. Gelijktijdige aanroepen wachten op elkaar. */
    async sync() {
      if (!session || !navigator.onLine) return;
      if (running) { again = true; return running; }
      clearTimeout(timer);
      running = (async () => {
        emit();
        try {
          if (!state.linked || state.user !== session.user.id) { state = { dirty: {} }; if (!(await link())) return; }
          const changed = await pull();
          await push();
          state.last = Date.now();
          state.error = null;
          saveState();
          if (changed) App.shell && App.shell.render && App.shell.render();
        } catch (e) {
          state.error = e.message;
          saveState();
          throw e;
        } finally {
          running = null;
          emit();
          if (again) { again = false; schedule(500); }
        }
      })();
      return running;
    },
    /** Alles van dit account uit de cloud verwijderen en uitloggen; dit toestel houdt zijn voortgang. */
    async deleteCloudData() {
      await rpc('sk_cloud_reset');
      await cloud.signOut();
    },
    /** Keuzedialoog; de shell vult hem in (js/shell/settings.js). Geeft 'download', 'upload' of null. */
    ask: async () => 'download',
  };
  App.cloud = cloud;

  /* ---------- start ---------- */
  if (cloud.available()) {
    const start = async () => {
      await handleRedirect();
      if (session) cloud.sync().catch(() => {});
    };
    (App.ready ? App.ready : Promise.resolve()).then(start);
    window.addEventListener('online', () => cloud.sync().catch(() => {}));
    document.addEventListener('visibilitychange', () => {
      if (!session || !state.linked) return;
      if (document.hidden) { if (Object.keys(state.dirty || {}).length) cloud.sync().catch(() => {}); }
      else cloud.sync().catch(() => {});
    });
    // een ander tabblad logde in of uit
    window.addEventListener('storage', (e) => {
      if (e.key === SESSION) { session = read(SESSION, null); emit(); }
      if (e.key === STATE) state = read(STATE, null) || {};
    });
  }
})(window.App);
