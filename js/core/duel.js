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

  App.duel = {
    /** @param d { game, seed, options, score, win, name, avatar } */
    encode(d) {
      const payload = b64url.enc(JSON.stringify({ g: d.game, s: d.seed, o: d.options || {}, c: d.score, w: d.win ? 1 : 0, n: (d.name || '').slice(0, 20), a: d.avatar || '', t: Date.now() }));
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
        return { game: g, seed: o.s >>> 0, options: App.legacy.options(g, o.o || {}), score: o.c, win: !!o.w, name: o.n || T('Someone', 'Iemand'), avatar: o.a || '🎲', time: o.t, code };
      } catch (e) { return null; }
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
