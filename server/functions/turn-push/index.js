/* turn-push: sends the turn notifications of At your pace, the streak reminders, the news from groups (someone passed
   you this week, last week's winner, others did today's daily challenge) and news for makers (a creation in the gallery
   reached a number of players or likes) as Web Push.
   Private edge function (Deno) on Infaris Hosting. Hosting calls it every minute (see infaris.toml);
   a private function is only reachable with Hosting's signature, not by visitors.
   It queues the reminders and group news that are due (sk_push_remind, sk_push_groups), fetches the queue with
   sk_push_take (Data API, public key + own token) and sends an encrypted notification per device. Devices that no longer exist (404/410) are forgotten.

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
  const n = Number(item.num) || 0, group = item.title || T('your group', 'je groep'), groupUrl = '#/group/' + item.game_id;
  switch (item.kind) {
    case 'passed': return {
      title: T(from + ' passed you', from + ' is je voorbij'),
      body: T(from + ' now has ' + n + ' XP this week in ' + group + '. One round and you are back in front.', from + ' heeft deze week ' + n + ' XP in ' + group + '. Eén potje en je staat weer voor.'),
      url: groupUrl,
    };
    case 'week': return item.result > 0
      ? { title: T('You won the week!', 'Jij wint de week!'), body: T('Most XP in ' + group + ' last week: ' + n + '. A new week starts now.', 'De meeste XP in ' + group + ' vorige week: ' + n + '. Er begint nu een nieuwe week.'), url: groupUrl }
      : { title: T(from + ' won the week', from + ' wint de week'), body: T(from + ' earned the most XP in ' + group + ' last week (' + n + '). Everyone starts at 0 again.', from + ' verdiende vorige week de meeste XP in ' + group + ' (' + n + '). Iedereen begint weer op 0.'), url: groupUrl };
    case 'gdaily': return {
      title: T('Your group is playing', 'Je groep speelt'),
      body: T(n + ' others in ' + group + ' did today\'s daily challenge. Join in before midnight?', n + ' anderen in ' + group + ' deden de uitdaging van vandaag al. Doe je mee voor middernacht?'),
      url: '#/daily',
    };
    case 'plays':
    case 'likes': {
      const what = '"' + (item.title || T('your creation', 'je creatie')) + '"';
      const likes = item.kind === 'likes';
      return {
        title: likes ? T(n === 1 ? 'Your first like!' : n + ' likes!', n === 1 ? 'Je eerste hartje!' : n + ' hartjes!') : T(n === 1 ? 'Someone played your creation' : n + ' players!', n === 1 ? 'Iemand speelde je creatie' : n + ' spelers!'),
        body: likes
          ? T(n === 1 ? 'Someone liked ' + what + '.' : what + ' now has ' + n + ' likes.', n === 1 ? 'Iemand vindt ' + what + ' leuk.' : what + ' heeft nu ' + n + ' hartjes.')
          : T(n === 1 ? what + ' was played for the first time.' : n + ' people have played ' + what + '. Make another one?', n === 1 ? what + ' is voor het eerst gespeeld.' : n + ' mensen speelden ' + what + '. Maak je er nog een?'),
        url: '#/c/' + (item.ref || ''),
      };
    }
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

/** Where a notification may replace an older one (tag) and how the push service may collapse it (topic, max 32 chars). */
function slot(it) {
  if (it.kind === 'streak' || it.kind === 'gdaily') return { tag: 'streak', topic: 'streak' };
  if (it.kind === 'passed' || it.kind === 'week') return { tag: it.kind + '-' + it.game_id, topic: (it.kind[0] + String(it.game_id).replace(/-/g, '')).slice(0, 32) };
  if (it.kind === 'plays' || it.kind === 'likes') return { tag: 'made-' + it.ref, topic: ('m' + String(it.ref || '')).slice(0, 32) };
  return { tag: 'turn-' + it.game_id, topic: 'b' + String(it.game_id).replace(/-/g, '').slice(0, 30) };
}

/** One round: queue the streak reminders and group news that are due, then empty the queue.
    Returns { sent, gone, failed, reminders, groups }. */
export async function drain(env, opts = {}) {
  const vapid = await importVapid(JSON.parse(env.VAPID_PRIVATE_JWK));
  const out = { sent: 0, gone: 0, failed: 0, reminders: 0, groups: 0 };
  // an older database without sk_push_remind or sk_push_groups keeps sending the turn notifications
  try { out.reminders = (await rpc(env, 'sk_push_remind', { p_token: env.PUSH_TOKEN })) || 0; } catch (e) { console.warn('turn-push: reminders skipped', String(e).slice(0, 200)); }
  try { out.groups = (await rpc(env, 'sk_push_groups', { p_token: env.PUSH_TOKEN })) || 0; } catch (e) { console.warn('turn-push: group news skipped', String(e).slice(0, 200)); }
  for (let round = 0; round < 5; round++) {
    const items = await rpc(env, 'sk_push_take', { p_token: env.PUSH_TOKEN, p_limit: 200 });
    if (!items.length) break;
    await Promise.all(items.map(async (it) => {
      const m = message(it), d = message(it, 'nl');
      try {
        const { tag, topic } = slot(it);
        const status = await sendPush(it, { title: m.title, body: m.body, url: m.url, tag, nl: { title: d.title, body: d.body } }, vapid, { fetch: opts.fetch, topic });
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
      if (r.sent || r.gone || r.failed || r.reminders || r.groups) console.log('turn-push', JSON.stringify(r));
      return Response.json(r);
    } catch (e) {
      console.error('turn-push', String(e).slice(0, 300));
      return Response.json({ error: 'failed' }, { status: 500 });
    }
  },
};
