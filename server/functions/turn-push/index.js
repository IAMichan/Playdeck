/* turn-push: sends the turn notifications of At your pace and the streak reminders as Web Push.
   Private edge function (Deno) on Infaris Hosting. Hosting calls it every minute (see infaris.toml);
   a private function is only reachable with Hosting's signature, not by visitors.
   It fetches the queue with sk_push_take (Data API, public key + own token) and sends an encrypted
   notification per device. Devices that no longer exist (404/410) are forgotten.

   The server doesn't know the player's language, so the payload carries the English text plus the Dutch
   text under `nl`; the service worker (sw.js) picks the one matching the language the app cached.

   Variables:   DATA_URL, DATA_KEY (public, in infaris.toml)
   Secrets:     PUSH_TOKEN (token for sk_push_take), VAPID_PRIVATE_JWK (JSON with d, x, y)
                set with: infaris-guard hosting functions secrets set turn-push <KEY> --value-stdin */
import { importVapid, sendPush } from './webpush.js';

// game names for the notification; an unknown game becomes 'a game' / 'een potje'
const NAMES = {
  en: { 'tic-tac-toe': 'Tic-Tac-Toe', 'four-in-a-row': 'Four in a Row', reversi: 'Reversi', chess: 'Chess', 'dots-and-boxes': 'Dots and Boxes', 'sea-battle': 'Sea Battle', 'crazy-eights': 'Crazy Eights', 'word-board': 'Word Board' },
  nl: { 'tic-tac-toe': 'Boter, kaas en eieren', 'four-in-a-row': 'Vier op een rij', reversi: 'Reversi', chess: 'Schaken', 'dots-and-boxes': 'Kamertje verhuren', 'sea-battle': 'Zeeslag', 'crazy-eights': 'Pesten', 'word-board': 'Woordbord' },
};
// game ids from before the rename (see js/core/legacy.js), for messages queued before the migration
const OLD_IDS = { bke: 'tic-tac-toe', vieropeenrij: 'four-in-a-row', schaken: 'chess', kamertje: 'dots-and-boxes', zeeslag: 'sea-battle', pesten: 'crazy-eights', woordbord: 'word-board' };

/** Text of a notification in the given language ('en' default, or 'nl'). */
export function message(item, lang = 'en') {
  const nl = lang === 'nl', T = (en, d) => (nl ? d : en);
  const game = NAMES[nl ? 'nl' : 'en'][OLD_IDS[item.game] || item.game] || T('a game', 'een potje'), from = item.from || T('Your opponent', 'Je tegenstander');
  const url = '#/turn/' + item.game_id;
  switch (item.kind) {
    case 'streak': {
      const n = item.streak || 0;
      return {
        title: T('Keep your streak alive', 'Houd je reeks vast'),
        body: T('Your ' + n + '-day streak ends at midnight. Today\'s daily challenge takes just a few minutes.', 'Je reeks van ' + n + (n === 1 ? ' dag' : ' dagen') + ' stopt om middernacht. De uitdaging van vandaag kost maar een paar minuten.'),
        url: '#/daily',
      };
    }
    case 'challenge': return { title: T('New challenge', 'Nieuwe uitdaging'), body: T(from + ' challenges you to ' + game + '. ' + from + ' goes first.', from + ' daagt je uit voor ' + game + '. ' + from + ' begint.'), url };
    case 'join': return { title: T('Your move', 'Jij bent aan zet'), body: T(from + ' joined ' + game + '. You go first.', from + ' doet mee met ' + game + '. Jij begint.'), url };
    case 'resign': return { title: T('You won!', 'Gewonnen!'), body: T(from + ' resigned in ' + game + '.', from + ' heeft opgegeven in ' + game + '.'), url };
    case 'end': return {
      title: item.result > 0 ? T('You won!', 'Gewonnen!') : item.result === 0 ? T('Draw', 'Gelijkspel') : T('Game over', 'Potje afgelopen'),
      body: item.result > 0 ? T('You beat ' + from + ' at ' + game + '.', 'Je wint ' + game + ' van ' + from + '.')
        : item.result === 0 ? T(game + ' against ' + from + ' ends in a draw.', game + ' tegen ' + from + ' eindigt gelijk.')
        : T(from + ' wins ' + game + '.', from + ' wint ' + game + '.'),
      url,
    };
    default: return { title: T('Your move', 'Jij bent aan zet'), body: T(from + ' made a move in ' + game + '.', from + ' heeft gezet in ' + game + '.'), url };
  }
}

async function rpc(env, fn, args) {
  const res = await fetch(env.DATA_URL.replace(/\/$/, '') + '/rpc/' + fn, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: env.DATA_KEY, Authorization: 'Bearer ' + env.DATA_KEY },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(fn + ': ' + res.status + ' ' + text.slice(0, 200));
  return text ? JSON.parse(text) : null; // sk_push_forget returns nothing
}

/** One round: queue the streak reminders that are due, then empty the queue. Returns { sent, gone, failed, reminders }. */
export async function drain(env, opts = {}) {
  const vapid = await importVapid(JSON.parse(env.VAPID_PRIVATE_JWK));
  const out = { sent: 0, gone: 0, failed: 0, reminders: 0 };
  // an older database without sk_push_remind keeps sending the turn notifications
  try { out.reminders = (await rpc(env, 'sk_push_remind', { p_token: env.PUSH_TOKEN })) || 0; } catch (e) { console.warn('turn-push: reminders skipped', String(e).slice(0, 200)); }
  for (let round = 0; round < 5; round++) {
    const items = await rpc(env, 'sk_push_take', { p_token: env.PUSH_TOKEN, p_limit: 200 });
    if (!items.length) break;
    await Promise.all(items.map(async (it) => {
      const m = message(it), d = message(it, 'nl');
      try {
        const streak = it.kind === 'streak';
        const status = await sendPush(it, { title: m.title, body: m.body, url: m.url, tag: streak ? 'streak' : 'turn-' + it.game_id, nl: { title: d.title, body: d.body } }, vapid, { fetch: opts.fetch, topic: streak ? 'streak' : 'b' + String(it.game_id).replace(/-/g, '').slice(0, 30) });
        if (status === 404 || status === 410) { out.gone++; await rpc(env, 'sk_push_forget', { p_token: env.PUSH_TOKEN, p_endpoint: it.endpoint }); }
        else if (status >= 200 && status < 300) out.sent++;
        else { out.failed++; console.warn('turn-push: push service returned ' + status + ' for ' + new URL(it.endpoint).host); }
      } catch (e) { out.failed++; console.warn('turn-push: sending failed', String(e).slice(0, 200)); }
    }));
    if (items.length < 200) break;
  }
  return out;
}

/** Hosting calls the default export (the schedule, every minute). */
export default {
  async fetch() {
    const env = typeof Deno !== 'undefined' ? Deno.env.toObject() : {};
    if (!env.PUSH_TOKEN || !env.VAPID_PRIVATE_JWK || !env.DATA_URL) return Response.json({ error: 'not configured' }, { status: 500 });
    try {
      const r = await drain(env);
      if (r.sent || r.gone || r.failed || r.reminders) console.log('turn-push', JSON.stringify(r));
      return Response.json(r);
    } catch (e) {
      console.error('turn-push', String(e).slice(0, 300));
      return Response.json({ error: 'failed' }, { status: 500 });
    }
  },
};
