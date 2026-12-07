/* Service worker: maakt Playdeck volledig offline.
   - Bij installatie: de shell en elk spel uit js/games/registry.js in de cache.
   - Daarna stale-while-revalidate: direct uit de cache, op de achtergrond bijwerken.
   - Alleen eigen bestanden (GET, zelfde origin); verkeer naar de server gaat altijd live.
   VERSION blijft in de repository 'dev': tools/build.mjs en tools/serve.mjs vullen hier een hash
   van alle sitebestanden in (tools/version.mjs). Pas deze regel niet met de hand aan. */
const VERSION = 'dev';
importScripts('js/games/registry.js');
const META = 'sk-meta';

const SHELL = [
  './', 'manifest.webmanifest',
  'css/app.css', 'css/shell.css', 'css/toy.css', 'css/welkom.css',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-180.png',
  'js/config.js',
  'js/core/registry.js', 'js/core/store.js', 'js/core/utils.js', 'js/core/dom.js', 'js/core/rng.js', 'js/core/feedback.js',
  'js/core/modal.js', 'js/core/profile.js', 'js/core/progress.js', 'js/core/levels.js', 'js/core/duel.js', 'js/core/context.js', 'js/core/turnbased.js',
  'js/core/qr.js', 'js/core/net.js', 'js/core/online.js', 'js/core/loader.js', 'js/core/cloud.js',
  'js/vendor/qrcode.js', 'js/vendor/jsqr.js',
  'js/games/registry.js',
  'js/shell/state.js', 'js/shell/gameart.js', 'js/shell/uiart.js', 'js/shell/chrome.js', 'js/shell/home.js', 'js/shell/view.js', 'js/shell/results.js',
  'js/shell/screens.js', 'js/shell/levels.js', 'js/shell/party.js', 'js/shell/lobby.js', 'js/shell/turns.js', 'js/shell/settings.js', 'js/shell/login.js', 'js/shell/welkom.js', 'js/shell/main.js',
];
const GAMES = (self.PLAYDECK_GAMES || []).map((id) => 'js/games/' + id + '.js');

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // per bestand, zodat één ontbrekend spel de installatie niet breekt
    await Promise.all(SHELL.concat(GAMES).map((u) => cache.add(new Request(u, { cache: 'reload' })).catch((err) => console.warn('[sw] niet gecachet:', u, err))));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // sk-meta bewaart de gegevens voor beurtmeldingen (Op je gemak), die blijven staan
    for (const k of await caches.keys()) if (k !== VERSION && k !== META) await caches.delete(k);
    await self.clients.claim();
  })());
});

/** Een doorgestuurd antwoord uit een oudere cache opnieuw opbouwen, zodat de browser het als pagina accepteert. */
function clean(res) {
  if (!res || !res.redirected) return res;
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // over/ stuurt alleen door naar de welkomstpagina; altijd live ophalen, niet als app tonen.
  if (url.pathname.startsWith(new URL('over', self.registration.scope).pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    // Elke pagina is dezelfde app: navigaties delen één cache-item, de startpagina './'.
    // Niet 'index.html': Cloudflare stuurt die door naar '/', en een doorgestuurd antwoord
    // mag een browser niet als pagina tonen (ERR_FAILED bij herladen en offline).
    const nav = req.mode === 'navigate';
    const key = nav ? './' : req;
    const hit = clean(await cache.match(key, { ignoreSearch: true }));
    const fresh = fetch(req).then((res) => {
      if (res && res.ok && res.type === 'basic' && !res.redirected) cache.put(key, res.clone());
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(fresh); return hit; }
    return (await fresh) || (nav ? clean(await cache.match('./')) : null) || Response.error();
  })());
});

/* ---------- Op je gemak: melding als je aan zet bent ----------
   De app zet in de cache sk-meta wat nodig is ({ url, key, id, secret, seen, names }).
   Waar de browser periodieke achtergrondsynchronisatie ondersteunt (geïnstalleerde app in Chrome/Edge op
   Android en desktop), kijkt de service worker zo nu en dan of je aan zet bent, ook als de app dicht is. */
async function checkTurns() {
  const cache = await caches.open(META);
  const res = await cache.match('beurten');
  if (!res) return;
  const m = await res.json();
  if (!m.url || !m.id) return;
  const r = await fetch(m.url.replace(/\/$/, '') + '/rpc/sk_async_inbox', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: m.key, Authorization: 'Bearer ' + m.key },
    body: JSON.stringify({ p_id: m.id, p_secret: m.secret }),
  });
  if (!r.ok) return;
  const box = await r.json();
  const seen = m.seen || {}, next = {};
  // als de app zelf open en zichtbaar is, meldt die het al
  const visible = (await self.clients.matchAll({ type: 'window' })).some((c) => c.visibilityState === 'visible');
  for (const g of box.games || []) {
    next[g.id] = g.updated_at;
    if (seen[g.id] === g.updated_at || visible) continue;
    await self.registration.showNotification('Jij bent aan zet', {
      body: (g.from || 'Je tegenstander') + ' heeft gezet in ' + ((m.names || {})[g.game] || 'een potje'),
      tag: 'beurt-' + g.id, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: '#/beurt/' + g.id },
    });
  }
  m.seen = next;
  await cache.put('beurten', new Response(JSON.stringify(m)));
  if (self.navigator.setAppBadge) (box.my_turn ? self.navigator.setAppBadge(box.my_turn) : self.navigator.clearAppBadge()).catch(() => {});
}
// Web Push van server/functions/beurtpush: altijd een melding tonen (iOS trekt het abonnement anders in)
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Jij bent aan zet', {
    body: d.body || 'Je tegenstander heeft gezet.', tag: d.tag || 'beurt', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: d.url || '#/beurten' },
  }));
});

self.addEventListener('periodicsync', (e) => { if (e.tag === 'beurten') e.waitUntil(checkTurns().catch(() => {})); });

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL('./' + ((e.notification.data && e.notification.data.url) || ''), self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const win = wins.find((c) => c.url.startsWith(self.registration.scope));
    if (win) { await win.focus(); return win.navigate ? win.navigate(url).catch(() => win.postMessage({ go: url })) : win.postMessage({ go: url }); }
    return self.clients.openWindow(url);
  })());
});
