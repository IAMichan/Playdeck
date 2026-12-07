/* Service worker: makes Playdeck fully offline.
   - On install: caches the shell and every game from js/games/registry.js.
   - After that stale-while-revalidate: serve from the cache, update in the background.
   - Own files only (GET, same origin); traffic to the server always goes live.
   VERSION stays 'dev' in the repository: tools/build.mjs and tools/serve.mjs fill in a hash
   of all site files here (tools/version.mjs). Don't edit this line by hand. */
const VERSION = 'dev';
importScripts('js/games/registry.js');

const SHELL = [
  './', 'manifest.webmanifest',
  'css/app.css', 'css/shell.css', 'css/toy.css',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-180.png',
  'js/config.js', 'js/core/i18n.js',
  'js/core/registry.js', 'js/core/store.js', 'js/core/utils.js', 'js/core/dom.js', 'js/core/rng.js', 'js/core/feedback.js',
  'js/core/modal.js', 'js/core/profile.js', 'js/core/progress.js', 'js/core/levels.js', 'js/core/duel.js', 'js/core/context.js', 'js/core/turnbased.js',
  'js/core/qr.js', 'js/core/net.js', 'js/core/online.js', 'js/core/loader.js',
  'js/vendor/qrcode.js', 'js/vendor/jsqr.js',
  'js/games/registry.js',
  'js/shell/state.js', 'js/shell/gameart.js', 'js/shell/uiart.js', 'js/shell/chrome.js', 'js/shell/home.js', 'js/shell/view.js', 'js/shell/results.js',
  'js/shell/screens.js', 'js/shell/levels.js', 'js/shell/party.js', 'js/shell/lobby.js', 'js/shell/settings.js', 'js/shell/main.js',
];
const GAMES = (self.PLAYDECK_GAMES || []).map((id) => 'js/games/' + id + '.js');

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // per file, so one missing game does not break the install
    await Promise.all(SHELL.concat(GAMES).map((u) => cache.add(new Request(u, { cache: 'reload' })).catch((err) => console.warn('[sw] not cached:', u, err))));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

/** Rebuild a redirected response from an older cache, so the browser accepts it as a page. */
function clean(res) {
  if (!res || !res.redirected) return res;
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // The landing page (over/) is an ordinary web page, not part of the app: always fetch it live.
  if (url.pathname.startsWith(new URL('over', self.registration.scope).pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    // Every page is the same app: navigations share one cache entry, the start page './'.
    // Not 'index.html': Cloudflare redirects it to '/', and a browser may not show
    // a redirected response as a page (ERR_FAILED on reload and offline).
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
