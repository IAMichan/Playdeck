/* Creator: puzzles, levels and maps that players make themselves (Make), and the gallery where they share them.

   A game takes part by adding a `create` block to App.register (see docs/game-contract.md, "Make your own"):
     create: {
       check: 'unique' | 'beaten' | 'valid',
         // how Playdeck proves that a creation works before it can be published:
         //   unique: the game's solver finds exactly one solution (logic puzzles)
         //   beaten: the maker played it to the end in Test (maps and levels: proof that it can be done)
         //   valid:  the rules below are enough (a word list, quiz questions)
       blank(opts) → data,             // a new, empty creation (opts: what the maker picked in sizes)
       sizes?: [[value, label], ...],  // optional choice when starting (board size, difficulty)
       editor(el, ed),                 // builds the editor in el; ed is a game context (ctx) plus ed.data, ed.change(),
                                       // ed.onCheck(fn): called with every check result (to mark cells, say)
       validate(data) → [message, ...] // rule errors in words for the maker; empty = fine
       solve?(data) → { count, solution?, at? }  // for check 'unique': count up to 2 (0, 1 or 2 = "more than one")
       texts?(data) → [string, ...]    // every text the maker typed (names, words, questions): checked for bad language
       summary?(data) → string         // one line for the gallery ("8×8 · 7 suspects")
       thumb?(data) → SVG string       // small picture for the gallery, viewBox 0 0 48 48
     }
   And in mount(): if ctx.custom is set, play that creation instead of a generated or built-in one.

   The check is generic: size, title, texts, the game's rules, then the proof of its kind. Everything runs in the app;
   the server (server/schema.sql, sk_creation_*) stores, counts and moderates. Drafts live per profile on the device
   (and sync with the cloud like the rest of your progress). */
(function (App) {
  'use strict';
  const T = App.T;
  const P = App.profile;
  const MAX_BYTES = 16000;

  /* ---------- texts: a short list of words that never belong in a shared creation ---------- */
  const BAD = ['kanker', 'tering', 'tyfus', 'kut', 'hoer', 'neuk', 'lul', 'flikker', 'mongool', 'nikker', 'neger', 'homo',
    'fuck', 'shit', 'cunt', 'bitch', 'whore', 'slut', 'nigger', 'nigga', 'faggot', 'retard', 'dick', 'pussy', 'porn', 'porno', 'sex', 'nazi', 'hitler'];
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't').replace(/\$/g, 's').replace(/@/g, 'a');
  /** Does a text contain bad language? Whole words, plus long bad words hidden inside other words. */
  function rude(text) {
    const s = norm(text), words = s.split(/[^a-z]+/).filter(Boolean), joined = s.replace(/[^a-z]/g, '');
    return BAD.some((b) => words.includes(b) || (b.length >= 5 && joined.includes(b)));
  }
  /** Does a text contain control or invisible direction characters (that could garble a shared creation)? */
  function badChars(text) {
    return Array.from(String(text == null ? '' : text)).some((ch) => {
      const c = ch.codePointAt(0);
      return c < 0x20 || c === 0x7f || (c >= 0x200b && c <= 0x200f) || (c >= 0x2028 && c <= 0x202e) || (c >= 0x2066 && c <= 0x2069) || c === 0xfeff;
    });
  }

  /* ---------- stable JSON and a fingerprint of the data ---------- */
  function stable(v) {
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  const fingerprint = (data) => (App.hash('creation:' + stable(data)) >>> 0).toString(36);
  const clone = (v) => JSON.parse(JSON.stringify(v));

  /* ---------- drafts (per profile) ---------- */
  const drafts = () => P.get('creations', {}) || {};
  const saveAll = (all) => P.set('creations', all);
  const newId = () => Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36).padStart(2, '0');

  /* ---------- share links without the server: the creation itself in the link ---------- */
  const b64 = {
    enc(str) { return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
    dec(str) { str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; return decodeURIComponent(escape(atob(str))); },
  };
  const sum = (s) => (App.hash('make:' + s) % 1679616).toString(36).padStart(4, '0');

  const KINDS = ['unique', 'beaten', 'valid'];
  const isSpec = (c) => !!(c && typeof c === 'object' && KINDS.includes(c.check) && typeof c.blank === 'function' && typeof c.editor === 'function' && typeof c.validate === 'function' && (c.check !== 'unique' || typeof c.solve === 'function'));

  const creator = {
    MAX_BYTES,
    rude,
    badChars,
    fingerprint,
    stable,
    /** Errors in a game's create block (empty = fine); used by App.validateGame. */
    specErrors(c) {
      if (c == null) return [];
      if (!c || typeof c !== 'object') return ['"create" must be an object'];
      const e = [];
      if (!KINDS.includes(c.check)) e.push('"create.check" must be ' + KINDS.join(', '));
      ['blank', 'editor', 'validate'].forEach((k) => { if (typeof c[k] !== 'function') e.push(`"create.${k}" must be a function`); });
      if (c.check === 'unique' && typeof c.solve !== 'function') e.push('"create.solve" is required for check "unique"');
      ['solve', 'texts', 'summary', 'thumb'].forEach((k) => { if (c[k] != null && typeof c[k] !== 'function') e.push(`"create.${k}" must be a function`); });
      if (c.sizes != null && !Array.isArray(c.sizes)) e.push('"create.sizes" must be a list of [value, label]');
      return e;
    },
    // a game that is not loaded yet (a stub from js/games/meta.js) only carries { check }: load it before using the editor
    has: (game) => !!(game && (isSpec(game.create) || (App.loaded && !App.loaded(game) && game.create && KINDS.includes(game.create.check)))),
    games: () => App.games.filter((g) => creator.has(g)),

    /* drafts */
    drafts() { return Object.values(drafts()).filter((d) => App.byId[d.game]).sort((a, b) => b.updated - a.updated); },
    draft(id) { return drafts()[id] || null; },
    newDraft(game, opt) {
      const d = { id: newId(), game: game.id, title: '', data: game.create.blank(opt), created: Date.now(), updated: Date.now(), proof: null, published: null };
      const all = drafts(); all[d.id] = d; saveAll(all);
      return d;
    },
    /** A copy of someone's creation (from the gallery or a link) as your own draft, to change and publish yourself. */
    remix(game, data, title) {
      const d = { id: newId(), game: game.id, title: (title || '').slice(0, 40), data: clone(data), created: Date.now(), updated: Date.now(), proof: null, published: null };
      const all = drafts(); all[d.id] = d; saveAll(all);
      return d;
    },
    saveDraft(d) { const all = drafts(); d.updated = Date.now(); all[d.id] = d; saveAll(all); return d; },
    deleteDraft(id) { const all = drafts(); delete all[id]; saveAll(all); },

    /** Proof that the maker beat it in Test: only valid for exactly this data. */
    proofFor(d) { return d && d.proof && d.proof.hash === fingerprint(d.data) && d.proof.win ? d.proof : null; },

    /**
     * The full check of a creation. Returns { ok, items: [{ id, label, state: 'ok'|'fail'|'todo'|'warn', msg }], solve }.
     * Every item is a line in the editor's checklist; publishing needs all of them 'ok'.
     */
    check(game, d) {
      const spec = game.create, data = d.data, items = [];
      const add = (id, label, state, msg) => items.push({ id, label, state, msg: msg || '' });
      let bytes = 0;
      try { bytes = new Blob([JSON.stringify(data)]).size; } catch (e) { bytes = Infinity; }
      add('size', T('Size', 'Grootte'), bytes <= MAX_BYTES ? 'ok' : 'fail', bytes <= MAX_BYTES ? '' : T('This creation is too big to share. Make it smaller.', 'Deze creatie is te groot om te delen. Maak hem kleiner.'));

      const title = (d.title || '').trim();
      if (title.length < 2) add('title', T('Name', 'Naam'), 'todo', T('Give it a name of at least 2 characters.', 'Geef hem een naam van minstens 2 tekens.'));
      else if (title.length > 40) add('title', T('Name', 'Naam'), 'fail', T('The name can be at most 40 characters.', 'De naam mag maximaal 40 tekens zijn.'));
      else if (rude(title)) add('title', T('Name', 'Naam'), 'fail', T('Choose a different name: this one contains a word that is not allowed.', 'Kies een andere naam: hier zit een woord in dat niet mag.'));
      else add('title', T('Name', 'Naam'), 'ok');

      let texts = [];
      try { texts = spec.texts ? spec.texts(data) || [] : []; } catch (e) { texts = []; }
      const bad = texts.filter(rude);
      if (spec.texts) add('texts', T('Texts', 'Teksten'), bad.length ? 'fail' : 'ok', bad.length ? T('Not allowed: ', 'Niet toegestaan: ') + bad.slice(0, 3).map((t) => '"' + String(t).slice(0, 24) + '"').join(', ') : '');

      let errors = [];
      try { errors = spec.validate(data) || []; } catch (e) { console.error('[Playdeck] create.validate of ' + game.id, e); errors = [T('The editor could not check this creation.', 'De editor kon deze creatie niet controleren.')]; }
      add('rules', T('Rules', 'Regels'), errors.length ? 'fail' : 'ok', errors.join(' '));

      let solve = null;
      if (spec.check === 'unique') {
        if (errors.length) add('unique', T('Exactly one solution', 'Precies één oplossing'), 'todo', T('First fix the rules above.', 'Los eerst de regels hierboven op.'));
        else {
          try { solve = spec.solve(data) || { count: 0 }; } catch (e) { console.error('[Playdeck] create.solve of ' + game.id, e); solve = { count: -1 }; }
          const n = solve.count;
          add('unique', T('Exactly one solution', 'Precies één oplossing'), n === 1 ? 'ok' : 'fail',
            n === 1 ? '' : n === 0 ? T('There is no solution: no player can solve this.', 'Er is geen oplossing: niemand kan dit oplossen.')
              : n < 0 ? T('The solver gave up on this one. Make it a bit simpler.', 'De oplosser kwam hier niet uit. Maak hem iets eenvoudiger.')
                : solve.msg || T('There is more than one solution. Add a clue or a given so there is only one.', 'Er is meer dan één oplossing. Voeg een aanwijzing of gegeven toe zodat er maar één is.'));
        }
      } else if (spec.check === 'beaten') {
        const ok = !!creator.proofFor(d);
        add('beaten', T('Beaten by you', 'Door jou uitgespeeld'), errors.length ? 'todo' : ok ? 'ok' : 'todo',
          errors.length ? T('First fix the rules above.', 'Los eerst de regels hierboven op.') : ok ? '' : T('Play it to the end with Test, so everyone knows it can be done.', 'Speel hem uit met Testen, zodat iedereen weet dat het kan.'));
      }
      return { ok: items.every((i) => i.state === 'ok'), items, solve };
    },

    /* ---------- playing a creation ---------- */
    /** Session for S.mount: the game reads ctx.custom (the data) instead of generating a round. */
    session(game, c, extra) {
      return Object.assign({ mode: 'custom', seed: App.hash('custom:' + fingerprint(c.data)) >>> 0, custom: clone(c.data), creation: c }, extra || {});
    },

    /** A link that carries the whole creation (works without the server and without signing in). */
    link(game, d) {
      const payload = b64.enc(JSON.stringify({ g: game.id, t: (d.title || '').slice(0, 40), d: d.data, n: (P.active().name || '').slice(0, 20) }));
      return location.origin + location.pathname + '#/c/~1.' + payload + '.' + sum(payload);
    },
    /** Decode a link made by link(), or null. */
    fromLink(code) {
      try {
        const [v, payload, s] = String(code).replace(/^~/, '').split('.');
        if (v !== '1' || !payload || sum(payload) !== s) return null;
        const o = JSON.parse(b64.dec(payload));
        const g = App.byId[App.legacy.gameId(o.g)];
        if (!g || !creator.has(g) || !o.d || typeof o.d !== 'object') return null;
        return { game: g.id, title: String(o.t || '').slice(0, 40), data: o.d, author: String(o.n || '').slice(0, 20), local: true };
      } catch (e) { return null; }
    },
    reported: (code) => !!App.store.get('creation:reported:' + code, false),
    setReported: (code) => App.store.set('creation:reported:' + code, Date.now()),

    /* ---------- the server ---------- */
    online: {
      enabled: () => !!(App.online && App.online.enabled()),
      canPublish: () => !!(App.online && App.online.canRank()),
      publish: (game, d, proof) => App.online.call('sk_creation_publish', { p_game: game.id, p_title: d.title.trim(), p_data: d.data, p_check: game.create.check, p_proof: proof || null }),
      gallery: (sort, game, offset) => App.online.rpc('sk_gallery', { p_sort: sort, p_game: game || null, p_limit: 24, p_offset: offset || 0, p_with_data: true }),
      get: (code, game) => App.online.rpc('sk_creation_get', { p_code: code, p_better: (game && game.score && game.score.better) || null }),
      me: (code) => App.online.call('sk_creation_me', { p_code: code }),
      play: (code) => App.online.call('sk_creation_play', { p_code: code }),
      finish: (code, game, score) => App.online.call('sk_creation_finish', { p_code: code, p_score: score == null ? null : Math.round(score), p_better: (game.score && game.score.better) || null }),
      like: (code, on) => App.online.call('sk_creation_like', { p_code: code, p_on: !!on }),
      /** Stars (1 to 5, null removes your rating) and up to 3 quick tags; only after playing it. Needs sk_creation_rate. */
      rate: (code, stars, tags) => App.online.call('sk_creation_rate', { p_code: code, p_stars: stars == null ? null : Math.round(stars), p_tags: tags || [] }),
      report: (code, reason) => App.online.call('sk_creation_report', { p_code: code, p_reason: reason }),
      mine: () => App.online.call('sk_creations_mine', {}),
      rename: (code, title) => App.online.call('sk_creation_update', { p_code: code, p_title: title, p_delete: false }),
      remove: (code) => App.online.call('sk_creation_update', { p_code: code, p_title: null, p_delete: true }),
      /* games made with Build with AI (game 'ai', check 'tested'): the ticket comes from the content check of the
         game-builder function, test from the app's own tests (server/migrations/2026-12-ai-gallery.sql) */
      /* art: the game's icon ({ type: 'svg' | 'emoji', data }), checked with the game and covered by the ticket
         (server/migrations/2026-12-ai-gallery-icon.sql); without one the call stays the one with five arguments */
      aiPublish: (title, html, test, ticket, art) => App.online.call('sk_ai_publish', Object.assign({ p_title: title.trim(), p_html: html, p_test: test, p_ticket: ticket }, art ? { p_art: art } : {}), 30000),
      aiGame: (code) => App.online.rpc('sk_ai_game', { p_code: code }, false, 20000),
    },
    /** The pseudo game of AI games in the gallery: a score where higher is better, no editor. */
    AI: { id: 'ai', score: { better: 'max' } },
  };
  App.creator = creator;
})(window.App);
