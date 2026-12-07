/* beurtpush: verstuurt de beurtmeldingen van Op je gemak als Web Push.
   Private edge function (Deno) op Infaris Hosting. Hosting roept hem elke minuut aan (zie infaris.toml);
   een private function is alleen bereikbaar met de ondertekening van Hosting, niet voor bezoekers.
   Hij haalt de wachtrij op met sk_push_take (Data API, publieke sleutel + eigen token) en stuurt per toestel
   een versleutelde melding. Toestellen die niet meer bestaan (404/410) worden vergeten.

   Variabelen:  DATA_URL, DATA_KEY (publiek, staan in infaris.toml)
   Geheimen:    PUSH_TOKEN (token voor sk_push_take), VAPID_PRIVATE_JWK (JSON met d, x, y)
                zetten met: infaris-guard hosting functions secrets set beurtpush <KEY> --value-stdin */
import { importVapid, sendPush } from './webpush.js';

// spelnamen voor in de melding; een onbekend spel wordt 'een potje'
const NAMES = {
  bke: 'Boter, kaas en eieren', vieropeenrij: 'Vier op een rij', reversi: 'Reversi', schaken: 'Schaken',
  kamertje: 'Kamertje verhuren', zeeslag: 'Zeeslag', pesten: 'Pesten', woordbord: 'Woordbord',
};

/** Tekst van een melding, in de taal van de app. */
export function message(item) {
  const game = NAMES[item.game] || 'een potje', from = item.from || 'Je tegenstander';
  const url = '#/beurt/' + item.game_id;
  switch (item.kind) {
    case 'challenge': return { title: 'Nieuwe uitdaging', body: from + ' daagt je uit voor ' + game + '. ' + from + ' begint.', url };
    case 'join': return { title: 'Jij bent aan zet', body: from + ' doet mee met ' + game + '. Jij begint.', url };
    case 'resign': return { title: 'Gewonnen!', body: from + ' heeft opgegeven in ' + game + '.', url };
    case 'end': return { title: item.result > 0 ? 'Gewonnen!' : item.result === 0 ? 'Gelijkspel' : 'Potje afgelopen', body: item.result > 0 ? 'Je wint ' + game + ' van ' + from + '.' : item.result === 0 ? game + ' tegen ' + from + ' eindigt gelijk.' : from + ' wint ' + game + '.', url };
    default: return { title: 'Jij bent aan zet', body: from + ' heeft gezet in ' + game + '.', url };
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
  return text ? JSON.parse(text) : null; // sk_push_forget geeft niets terug
}

/** Eén ronde: wachtrij leeg maken. Geeft { sent, gone, failed }. */
export async function drain(env, opts = {}) {
  const vapid = await importVapid(JSON.parse(env.VAPID_PRIVATE_JWK));
  const out = { sent: 0, gone: 0, failed: 0 };
  for (let round = 0; round < 5; round++) {
    const items = await rpc(env, 'sk_push_take', { p_token: env.PUSH_TOKEN, p_limit: 200 });
    if (!items.length) break;
    await Promise.all(items.map(async (it) => {
      const m = message(it);
      try {
        const status = await sendPush(it, { title: m.title, body: m.body, url: m.url, tag: 'beurt-' + it.game_id }, vapid, { fetch: opts.fetch, topic: 'b' + String(it.game_id).replace(/-/g, '').slice(0, 30) });
        if (status === 404 || status === 410) { out.gone++; await rpc(env, 'sk_push_forget', { p_token: env.PUSH_TOKEN, p_endpoint: it.endpoint }); }
        else if (status >= 200 && status < 300) out.sent++;
        else { out.failed++; console.warn('beurtpush: pushdienst gaf ' + status + ' voor ' + new URL(it.endpoint).host); }
      } catch (e) { out.failed++; console.warn('beurtpush: versturen mislukt', String(e).slice(0, 200)); }
    }));
    if (items.length < 200) break;
  }
  return out;
}

/** Hosting roept de default export aan (de planning, elke minuut). */
export default {
  async fetch() {
    const env = typeof Deno !== 'undefined' ? Deno.env.toObject() : {};
    if (!env.PUSH_TOKEN || !env.VAPID_PRIVATE_JWK || !env.DATA_URL) return Response.json({ error: 'niet ingesteld' }, { status: 500 });
    try {
      const r = await drain(env);
      if (r.sent || r.gone || r.failed) console.log('beurtpush', JSON.stringify(r));
      return Response.json(r);
    } catch (e) {
      console.error('beurtpush', String(e).slice(0, 300));
      return Response.json({ error: 'mislukt' }, { status: 500 });
    }
  },
};
