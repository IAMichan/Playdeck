/* Service worker: maakt Speelkamer volledig offline.
   - Bij installatie: de shell en elk spel uit js/games/registry.js in de cache.
   - Daarna stale-while-revalidate: direct uit de cache, op de achtergrond bijwerken.
   - Alleen eigen bestanden (GET, zelfde origin); verkeer naar de server gaat altijd live.
   VERSION wordt door tools/check.mjs bijgewerkt als bestanden veranderen. */
const VERSION = 'sk-7bf19fd1d9';
importScripts('js/games/registry.js');

const SHELL = [
  './', 'index.html', 'manifest.webmanifest',
  'css/app.css', 'css/shell.css', 'css/toy.css',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-180.png',
  'js/config.js',
  'js/core/registry.js', 'js/core/store.js', 'js/core/utils.js', 'js/core/dom.js', 'js/core/rng.js', 'js/core/feedback.js',
  'js/core/modal.js', 'js/core/profile.js', 'js/core/progress.js', 'js/core/levels.js', 'js/core/duel.js', 'js/core/context.js', 'js/core/turnbased.js',
  'js/core/qr.js', 'js/core/net.js', 'js/core/online.js', 'js/core/loader.js',
  'js/vendor/qrcode.js', 'js/vendor/jsqr.js',
  'js/games/registry.js',
  'js/shell/state.js', 'js/shell/gameart.js', 'js/shell/uiart.js', 'js/shell/chrome.js', 'js/shell/home.js', 'js/shell/view.js', 'js/shell/results.js',
  'js/shell/screens.js', 'js/shell/levels.js', 'js/shell/party.js', 'js/shell/lobby.js', 'js/shell/settings.js', 'js/shell/main.js',
];
const GAMES = (self.SPEELKAMER_GAMES || []).map((id) => 'js/games/' + id + '.js');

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
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const key = req.mode === 'navigate' ? 'index.html' : req;
    const hit = await cache.match(key, { ignoreSearch: true });
    const fresh = fetch(req).then((res) => {
      if (res && res.ok && res.type === 'basic') cache.put(key, res.clone());
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(fresh); return hit; }
    return (await fresh) || (req.mode === 'navigate' ? cache.match('index.html') : Response.error());
  })());
});
