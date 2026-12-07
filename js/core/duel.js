/* Duel codes: share a round as a challenge without a server.
   Code = version + base64url(JSON) + checksum. The recipient plays exactly
   the same puzzle (same seed and options) and then sees who wins. */
(function (App) {
  'use strict';
  const T = App.T;
  const VERSION = 'D1';

  const b64url = {
    enc(str) { return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
    dec(str) { str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; return decodeURIComponent(escape(atob(str))); },
  };
  const check = (s) => (App.hash('duel:' + s) % 1679616).toString(36).padStart(4, '0');

  /* Ghost: the challenger's score over time, at most GHOST_POINTS samples so the link stays short.
     Packed flat as [tenths of a second, score, ...]; the last sample is the end of the round. */
  const GHOST_POINTS = 24;
  function packGhost(tl) {
    if (!Array.isArray(tl) || tl.length < 2) return null;
    // samples spread over the score (arcade scores only go up), so both a quick start and a long finish keep their shape
    const last = tl[tl.length - 1], out = [tl[0]];
    let j = 0;
    for (let k = 1; k < GHOST_POINTS - 1; k++) {
      const want = (last[1] * k) / (GHOST_POINTS - 1);
      while (j < tl.length - 2 && tl[j][1] < want) j++;
      if (out[out.length - 1] !== tl[j]) out.push(tl[j]);
    }
    if (out[out.length - 1] !== last) out.push(last);
    return [].concat(...out.map(([t, v]) => [Math.round(t * 10), Math.round(v)]));
  }
  function unpackGhost(h) {
    if (!Array.isArray(h) || h.length < 4 || h.length % 2 || h.length > GHOST_POINTS * 2 + 2) return null;
    const out = [];
    for (let i = 0; i < h.length; i += 2) {
      const t = h[i] / 10, v = h[i + 1];
      if (!Number.isFinite(t) || !Number.isFinite(v) || t < 0 || (out.length && t < out[out.length - 1][0])) return null;
      out.push([t, v]);
    }
    return out;
  }

  App.duel = {
    /** @param d { game, seed, options, score, win, name, avatar, ghost? } ghost = [[seconds, score], ...] (ctx.timeline) */
    encode(d) {
      const o = { g: d.game, s: d.seed, o: d.options || {}, c: d.score, w: d.win ? 1 : 0, n: (d.name || '').slice(0, 20), a: d.avatar || '', t: Date.now() };
      const gh = packGhost(d.ghost);
      if (gh) o.h = gh;
      const payload = b64url.enc(JSON.stringify(o));
      return VERSION + '.' + payload + '.' + check(payload);
    },
    /** Returns the duel, or null if the code is invalid or corrupted. */
    decode(code) {
      try {
        code = String(code).trim().replace(/^.*#\/duel\//, '');
        const [v, payload, sum] = code.split('.');
        if (v !== VERSION || !payload || check(payload) !== sum) return null;
        const o = JSON.parse(b64url.dec(payload));
        const g = App.legacy.gameId(o.g); // codes from before the rename carry Dutch ids and option values
        if (!App.byId[g]) return null;
        return { game: g, seed: o.s >>> 0, options: App.legacy.options(g, o.o || {}), score: o.c, win: !!o.w, name: o.n || T('Someone', 'Iemand'), avatar: o.a || '🎲', time: o.t, ghost: unpackGhost(o.h), code };
      } catch (e) { return null; }
    },
    /** The ghost's score at a moment in the round (a step function: the last sample before t). */
    ghostAt(ghost, t) {
      let v = 0;
      for (const [at, s] of ghost) { if (at > t) break; v = s; }
      return v;
    },
    link(code) { return location.origin + location.pathname + '#/duel/' + code; },
    canDuel: (game) => !!game.score && game.duel !== false,
  };

  /** Shares text/link via the device's share sheet, or copies it to the clipboard. */
  App.share = async function (o) {
    const text = o.text + (o.url ? '\n' + o.url : '');
    if (navigator.share) {
      try { await navigator.share({ title: o.title || 'Playdeck', text: o.text, url: o.url }); return 'shared'; }
      catch (e) { if (e && e.name === 'AbortError') return 'aborted'; }
    }
    try { await navigator.clipboard.writeText(text); App.toast(T('Copied to the clipboard', 'Gekopieerd naar het klembord')); return 'copied'; }
    catch (e) { prompt(T('Copy this text:', 'Kopieer deze tekst:'), text); return 'prompt'; }
  };
})(window.App);
