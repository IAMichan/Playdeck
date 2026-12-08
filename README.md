<img src="icons/icon.svg" alt="Playdeck logo" width="96" align="right">

# Playdeck

[![CI](https://github.com/IAMichan/playdeck/actions/workflows/ci.yml/badge.svg)](https://github.com/IAMichan/playdeck/actions/workflows/ci.yml)
[![Live](https://github.com/IAMichan/playdeck/actions/workflows/live.yml/badge.svg)](https://github.com/IAMichan/playdeck/actions/workflows/live.yml)
[![CodeQL](https://github.com/IAMichan/playdeck/actions/workflows/codeql.yml/badge.svg)](https://github.com/IAMichan/playdeck/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/IAMichan/playdeck/badge)](https://scorecard.dev/viewer/?uri=github.com/IAMichan/playdeck)
[![Website](https://img.shields.io/website?url=https%3A%2F%2Fplaydeck.infaris.app&label=playdeck.infaris.app)](https://playdeck.infaris.app)
[![License: MIT](https://img.shields.io/github/license/IAMichan/playdeck)](LICENSE)
<br>
[![Games](https://img.shields.io/badge/games-56-E5382B)](js/games/registry.js)
[![PWA](https://img.shields.io/badge/PWA-works_offline-5A0FC8?logo=pwa)](https://playdeck.infaris.app)
[![No dependencies](https://img.shields.io/badge/runtime_dependencies-0-brightgreen)](package.json)
[![Tested with Playwright](https://img.shields.io/badge/tested_with-Playwright-2EAD33?logo=playwright)](tests)
[![Biome](https://img.shields.io/badge/lint-Biome-60A5FA?logo=biome)](biome.json)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen)](CONTRIBUTING.md)

A PWA with dozens of games you can play solo, together on one device, with someone next to you without internet (Nearby), online against friends, or At your pace: taking turns, each whenever it suits you, with a notification when it's your move. With a daily challenge, duels via link/QR, levels, streaks and achievements.

Live: **https://playdeck.infaris.app** · Open source under the [MIT license](LICENSE).

The app is in English by default; Dutch can be chosen in Settings. See [Languages](#languages).

No bundler, no dependencies: plain JavaScript files, served directly from any static host (`tools/build.mjs` only copies the site files to `dist/`). See [CONCEPT.md](CONCEPT.md) for the product idea.

```bash
npm start                   # run locally on http://localhost:3000 (or: npx serve .)
node tools/check.mjs        # syntax, registry and offline cache
npm ci && npm test          # Playwright tests (dev tools only, the app itself has no dependencies)
node tools/new-game.mjs spaceship "Spaceship" arcade                # solo game
node tools/new-game.mjs heist "Heist" logic --multiplayer           # 2–6p Online + Offline game
node tools/new-game.mjs hex "Hex" board --board                     # 2–4p turn-based board game
```

## Folders

```
index.html               welcome page (plain HTML for new visitors and search engines) and loads core → games/registry.js → loader → shell
css/app.css              design tokens (light/dark) and shared components
css/shell.css            screens outside a game (profile, game night, lobby)
js/core/                 no UI screens, only building blocks
  legacy.js              migrates data from the old Dutch internal names (game ids, storage prefix); loaded first
  i18n.js                App.T(), App.lang, App.locale: English by default, Dutch optional
  registry.js            App.register(), the game contract and its validation
  store.js · utils.js · dom.js · rng.js · feedback.js · modal.js
  profile.js             profiles; all progress belongs to the active profile
  progress.js            XP, levels, streaks, achievements, rivals, daily challenge, weekly tasks, family leaderboard
  duel.js                duel codes and sharing
  sharecard.js           a result as a share image (canvas → PNG), shared via the share sheet or saved
  context.js             ctx: the only API a game uses
  turnbased.js           board game engine (AI, together, 2–6p Nearby & Online, At your pace)
  net.js · qr.js         transports (Nearby via WebRTC + QR) and QR codes
  online.js              connection to the server (friends, rooms, party rooms, leaderboards)
  room.js                unified 2–8p Online & Offline room engine + drop-in ctx.multiplayer() component
  loader.js              loads all games from js/games/registry.js
js/games/registry.js     THE list of games (one line per game), plus PLAYDECK_DATA: shared data files
js/data/<name>.js        shared data, such as the dictionaries of Word Duel and Word Board
js/games/<id>.js         one file per game
js/shell/                screens: home, game, results, daily, duel, profile, game night, lobby
  turns.js               At your pace: games, invitations and turn notifications
  welcome.js              welcome page: interactivity, Dutch texts and the language toggle
sw.js                    service worker; reads js/games/registry.js for the offline cache
server/                  database schema and functions for the online part
tools/                   new-game.mjs, check.mjs, build.mjs, version.mjs (cache version), seo.mjs (games in the welcome page, robots.txt, sitemap.xml), og.mjs (share image)
```

## Adding a game

1. `node tools/new-game.mjs <id> "<Name>" <Category>` creates `js/games/<id>.js` from the template and adds the id to `js/games/registry.js` (pass `--multiplayer` for a 2–6 player Online + Offline room game, or `--board` for a turn-based board game).
2. Build the game in `mount(root, ctx)`.
3. Run `node tools/check.mjs` and you're done. The game shows up on the home screen, works offline and automatically gets XP, records, achievements and (with `score`) duels and leaderboards.

### The contract

```js
const T = App.T;                // every user-visible string: T('English', 'Nederlands')
App.register({
  id: 'mygame',                 // required: lowercase letters, digits, -
  name: T('My game', 'Mijn spel'),  // required
  cat: 'puzzle',                // required: logic | puzzle | words | arcade | board | cards | trivia
                                //   (internal keys; display with App.catLabel(cat))
  desc: T('One sentence.', 'Eén zin.'),  // required
  by: 'your-github-name',       // required by tools/check.mjs: your GitHub username, or a list of them
  added: '2026-12-07',          // required by tools/check.mjs: the day the game was added
                                //   → shown with the game, in the changelog (#/changelog) and the credits (#/credits)
  icon: '<path d="…"/>',        // required: SVG content, viewBox 0 0 24 24, stroke 1.8
  mount(root, ctx) {},          // required: build the game in root

  help: T('<p>Rules…</p>', '<p>Regels…</p>'),  // how to play (shown automatically the first time)
  css: '.mygame { … }',         // own CSS, only loaded when the game opens; prefix your classes
  tags: 'search words',
  badge: T('New', 'Nieuw'),
  score: { unit: 'time' | 'points' | 'moves', better: 'min' | 'max' },  // → records, duels, leaderboards
  daily: true,                  // takes part in the daily challenge (requires score)
  duel: false,                  // turn duels off (on whenever there is a score)
  players: { min: 2, max: 4 },  // players on one device; they are then in ctx.players
  multiplayer: { min: 2, max: 6, devicesOnly: true }, // custom 2–6p Online + Offline game using ctx.multiplayer()
  setup: true,                  // the game picks its own players; otherwise the shell shows 'Play together'
  surprise: false,              // needs other players or devices: left out of 'Surprise me' on the home screen
  // ctx.finish in mode 'local': pass winner (index, -1 = draw) and preferably ranking and points,
  // so the game counts towards game night. Games with a score automatically take part as a race (2–6p Nearby/Online).
  bestLabel: (rec) => T(rec.get('stat:wins', 0) + ' won', rec.get('stat:wins', 0) + ' gewonnen'),   // line on the card
  achievements: [{ id: 'snel', name: T('Fast', 'Snel'), desc: T('Win in under 1 minute', 'Win onder 1 minuut'), icon: 'bolt', test: (ev) => ev.win && ev.score < 60 }],
  // ev = { game, mode, win, score, hints, options, level?, levelStars?, data? }; data = ctx.finish({ data })
  levels: {                     // level map with stars and unlocking (#/<id>/levels), see js/core/levels.js
    count: 60,
    worlds: [[T('Beginner', 'Begin'), 1], [T('Advanced', 'Gevorderd'), 21], [T('Expert', 'Expert'), 41]],
    get: (n) => ({ options: { level: n < 20 ? 'easy' : 'hard' }, goal: T('Solve within 3 minutes', 'Los op binnen 3 minuten'), stars: [300, 180, 120] }),
  },
  credits: T('Sounds by …', 'Geluiden van …'),  // optional thanks: inspiration, sounds, word lists by others
  changes: [                    // optional: every change to the game after it was added, oldest first
    { by: 'your-github-name', date: '2026-12-09', what: T('Added a hard mode', 'Moeilijke stand toegevoegd') },
  ],                            //   → shown in the game's settings (gear at the top), the changelog and the credits
  art: '<rect .../>',           // custom illustrated icon (viewBox 0 0 48 48); otherwise from js/shell/gameart.js
  needs: ['chess'],             // only if your file uses another game's file (App.chess): that one loads first
  data: ['dict-nl'],            // shared data files your game reads (js/data/<name>.js → App.DATA['dict-nl']), loaded first;
                                //   list new ones in PLAYDECK_DATA in js/games/registry.js
});
```

**Games load lazily.** The build (`tools/meta.mjs`) runs every game once and writes the data fields above into
`js/games/meta.js`; the app starts on that alone and only loads `js/games/<id>.js` when the game opens. So keep
`name`, `desc`, `levels.count`/`worlds` and `achievements` (without `test`) plain data that doesn't depend on
anything outside your file, and don't read another game's file at load time without `needs`.

Every game automatically gets achievements for playing and winning, and with `levels` also for levels and stars.
In a level `ctx.mode === 'level'`, `ctx.session.level` is the number, and `ctx.rng` and the options are fixed,
so level n is the same for everyone. Board games get 30 standard levels against an ever stronger computer.

### ctx in short

| Part | What |
|---|---|
| `ctx.rng`, `ctx.rand(n)`, `ctx.pick(a)`, `ctx.shuffle(a)` | **Seeded** randomness. Never use `Math.random()` for game content, or daily challenges and duels break. |
| `ctx.mode`, `ctx.session` | `solo`, `daily`, `duel`, `level`, `local`, `nearby`, `online`, `async` (At your pace) |
| `ctx.multiplayer(cfg)` | **Drop-in 2–6 player Online + Offline component**: renders host/join/QR/code/lobby UI and passes a unified `room` (`room.send`, `room.sendTo`, `room.sendToHost`, `room.onMessage`, `room.players`, `room.seat`, `room.host`, `room.returnToLobby`) to `onStart(room, stage, info)`. |
| `ctx.room` | Unified room object in shell-launched Nearby/Online games (2–6 players). |
| `ctx.option(key, def)` / `ctx.optionSeg(key, [[v, label]], def)` | Settings (difficulty, size) as a compact choice button. Fixed in daily/duel; changing one restarts the game. |
| `ctx.finish({ win, score, hints?, title?, text?, stats?, shareGrid? })` | Always call at the end. The shell handles sound, confetti, XP, records, duel, daily, weekly tasks and the end screen. `shareGrid` (an array of emoji rows) goes into the share text and the share image. |
| `ctx.bar([...])`, `ctx.choice()`, `ctx.seg()`, `ctx.btn()`, `ctx.toggle()`, `ctx.timer()` | UI building blocks in the house style. `choice` for settings (drop-down menu; put them together in one `g-row`), `seg` for buttons used during play (e.g. Fill/Cross) |
| `ctx.canvas(w, h)`, `ctx.loop(fn)`, `ctx.swipe(el, fn)`, `ctx.keys(fn)` | For arcade games |
| `ctx.on()`, `ctx.interval()`, `ctx.timeout()`, `ctx.cleanup()` | Cleaned up automatically on leaving or restarting |
| `ctx.save(state)`, `ctx.load()`, `ctx.clearSave()` | Resume a game (separate per mode) |
| `ctx.live(score)`, `ctx.elapsed()` | Live score for ghost duels. Games with a `points` score whose highlighted bar item (`hl: true`) shows the score report it automatically; others call `ctx.live` when the score changes. |
| `ctx.setting()`, `ctx.stat()`, `ctx.best()` | Per-game storage within the active profile |
| `ctx.sfx.tap/good/bad/win`, `ctx.vibrate()`, `ctx.toast()` | Feedback |

### Board games

Turn-based games use `App.registerBoardGame` and only supply rules and a view. That gives them for free: playing against the computer (minimax based on `evaluate`), together on one device, 2–6 player Nearby & Online, and At your pace.

At your pace replays a game from the seed using the list of moves stored on the server. That is why `setup` and `apply` must be deterministic and moves small and JSON-serializable (at most 2 kB per move). Games with too many possible moves to enumerate (such as Woordbord) supply `rules.valid(state, move)`. If a game should not be playable At your pace, pass `async: false`. See `js/core/turnbased.js` for the contract and `js/games/bke.js` for a complete 80-line example.

### Multiplayer (2 to 6 devices, Online & Offline)

Every multiplayer game in Playdeck shares one room engine (`js/core/room.js`) that works identically over **Offline Nearby** (a star of WebRTC data channels paired by QR code, no internet required) and **Online** (room codes, shareable `#/join/<code>` links, and scannable Join QR codes via `sk_party_*` in `server/schema.sql`).

- **Score races & board games**: get 2–6 player Nearby and Online lobbies automatically from the shell — no networking code needed in the game.
- **Custom real-time / hidden-role games**: scaffold with `node tools/new-game.mjs my-game "My Game" logic --multiplayer`, declare `multiplayer: { min: 2, max: 6, devicesOnly: true }`, and drop `ctx.multiplayer({...})` into `mount(root, ctx)`:

```js
const mp = ctx.multiplayer({
  min: 2, max: 6,
  options: [{ key: 'mode', label: T('Mode', 'Stand'), choices: [['a', 'A'], ['b', 'B']], def: 'a' }],
  beforeStart(room) { return { seed: App.randomSeed(), privateFor: (seat) => ({ secret: seat === 0 }) }; },
  onStart(room, stage, info) {
    room.onMessage((msg, fromSeat) => { /* broadcast, host, or private messages */ });
    // room.send(msg) · room.sendToHost(msg) · room.sendTo(seat, msg) · room.players · room.seat · room.host
  },
  onStop() { /* clean up round timers/listeners */ },
});
// After a round finishes, call mp.showLobby() to play another round without reconnecting.
```

`js/games/escape-room.js` is a full real-world example of `ctx.multiplayer()` with 2–6 players, secret roles, and real-time state sync.

### Make your own (editor and gallery)

A game can let players build their own puzzles, levels or maps by adding a `create` block to `App.register`. The shell then gives it everything else: a draft on the device, a live checklist, Test, a share link, publishing to the gallery, likes, reports and a leaderboard per creation (`js/shell/make.js`, routes `#/make`, `#/gallery`, `#/c/<code>`).

```js
create: {
  check: 'unique',        // how Playdeck proves a creation works before it can be shared:
                          //   'unique'  the game's solver finds exactly one solution (logic puzzles)
                          //   'beaten'  the maker played it to the end in Test (maps and levels)
                          //   'valid'   the rules are enough (word lists, quiz questions)
  sizes: [[6, '6×6'], ...],          // optional: what to pick when starting (passed to blank)
  blank(size) { return { ... } },    // a new creation: plain JSON, at most 16 kB
  editor(el, ed) { ... },            // build the editor; ed is a ctx (seg, btn, on, canvas, ...) plus
                                     //   ed.data (mutate it), ed.change() after every change,
                                     //   ed.reset(data) to replace it, ed.onCheck(fn) for every check result
  validate(data) { return [] },      // rule errors in words for the maker (also guards against damaged data)
  solve(data) { return { count } },  // 'unique' only: count up to 2; optional msg and at (cells) for the editor
  texts(data) { return [...] },      // optional: every text the maker typed, checked for bad language
  summary(data), thumb(data),        // optional: one line and a 48×48 SVG for the gallery
  options(data),                     // optional: options to lock while playing (e.g. { level: 'hard' })
  css: '...',                        // optional: styles for the editor
}
```

In `mount`, play `ctx.custom` (the creation's data) instead of a generated round when it is set; `ctx.mode` is then `'custom'` and nothing is saved. `js/games/murderdoku.js` is the full example. The generic check (`App.creator.check` in `js/core/creator.js`) runs size, name, texts, `validate` and then the proof of its kind; `tests/make.spec.mjs` opens the editor of every game that has one.

## Weekly tasks, family leaderboard and share images

- **Weekly tasks** (`App.progress.weeklyQuests`, `weekState`): every Monday three tasks, picked from a seed per week, so
  everyone gets the same ones without a server (for example "Play Sudoku 3 times", "Win 2 games on Hard", "Play 3 games with others").
  Every finished round counts automatically via `App.progress.record`; a task gives +60 XP, all three another +100 XP.
  Progress is stored per profile under `week:<monday>`. Shown on the home screen, the daily challenge screen and the end screen.
- **Family leaderboard** (`App.progress.familyBoard`): all profiles on this device ranked by XP, on the profile screen.
- **Share image** (`js/core/sharecard.js`): the end screen and the daily challenge screen can share a result as a PNG card with the
  game's art, score and (with `shareGrid`) an emoji grid. Without file sharing the image is shown to save or copy.

## Languages

English is the default language; Dutch can be selected in Settings. The choice is stored on the device and
switching reloads the app, so every text is built again in the new language. The core is `js/core/i18n.js`,
which is loaded before everything else:

- `App.T('English', 'Nederlands')` returns the text for the active language. Every user-visible string in the
  app and in the games is written this way, so each text sits right next to its translation.
- `App.lang` is `'en'` or `'nl'`; `App.locale` (`'en-GB'` or `'nl-NL'`) is for numbers and dates.
- Category keys (`logic`, `puzzle`, …) are internal; show them with `App.catLabel(cat)`.
- Games with word lists or questions carry real content for both languages and pick it by `App.lang`.

## Quality rules

- UI text is in English and Dutch via `App.T`; short and direct.
- Only colours from the CSS variables (`--ink`, `--surface`, `--accent` …), so light and dark both look right.
- Works with mouse, touch and keyboard; no hover-dependent controls.
- Playable at 360 px wide.
- No network requests in games; online goes exclusively through `ctx.net`/`App.online`.


## Online (server)

- Guard Hosting, personal workspace: site `playdeck.infaris.app` (Cloudflare), database `speelkamer` (PostgreSQL 17, internal name) with Data API.
- Schema: `server/schema.sql`, apply with `infaris-guard hosting db change <databaseId> --file ...` (first `--dry-run`).
- One-off migrations live in `server/migrations/` (e.g. `2026-12-english-game-ids.sql`, which converts the old Dutch game ids); apply them the same way, once, after deploying the matching app version.
- Every player has an Infaris Auth identity: the account they sign in with, or otherwise an anonymous account of the device (created on the first online action). All `sk_*` functions are SECURITY INVOKER; RLS policies on the tables decide what a user may do (`auth.uid()` = a player's `owner_id`). Only leaderboards and counts also work without a token (role anon).
- A player moves to another user (signing in, new device) with their secret via `sk_claim`; the secret is stored hashed in the database.
- `js/config.js` only contains the public (publishable) key. Never put a secret key in the code.
- At your pace uses the table `sk_async` and the functions `sk_async_create`, `_join`, `_list`, `_get`, `_move`, `_resign`, `_inbox` and `_move_secret` (expose them in the Data API); `sk_async_row` stays closed. The server guards whose turn it is and the order of the moves; the game rules run in the app.
- Turn notifications: in the app (home screen, toast, app badge), as a system notification while Playdeck is open in the background, and as a real push notification when the app is closed, also on iPhone (Playdeck on the Home Screen, iOS 16.4 or newer).
- Push service: a trigger on `sk_async` puts messages in `sk_push_queue`; the private edge function `server/functions/turn-push` (Deno, no dependencies) sends them every minute as Web Push with VAPID. Configuration in `server/infaris.toml`, deploy with `infaris-guard hosting dev push --file server/infaris.toml`. In the Data API: `sk_push_subscribe`, `sk_push_unsubscribe`, `sk_push_take` and `sk_push_forget` (the last two only with the function's token). Secrets only on Hosting: `infaris-guard hosting functions secrets set turn-push PUSH_TOKEN --value-stdin` and likewise `VAPID_PRIVATE_JWK`; the hash of the token is in `sk_push_config`. The public VAPID key is in `js/config.js`.

- Realtime (`js/core/realtime.js`, no SDK): one WebSocket to Infaris Hosting Realtime, address in `js/config.js` (`online.realtime`, from `infaris-guard hosting db realtime <db> --json`). It publishes `sk_messages`, `sk_rooms`, `sk_async` and `sk_cloud`, and is used only as a signal: on a change the app fetches the news through the usual `sk_*` functions right away. Polling stays as the safety net, just much slower while Realtime is live (rooms 3 s, an open game 30 s, the inbox 5 min, the cloud every 5 min), so a blocked WebSocket only makes things slower. Channels are private (topics `pd:…`, policy `pd_realtime_read` on `realtime.messages`) and every change passes the RLS of its table; subscriptions filter on the player's own rows. Check with `infaris-guard hosting db realtime lint <db>`.
- Moves from the background: a move made without a connection waits in the outbox (localStorage, with a copy in IndexedDB for the service worker). Where the browser has Background Sync (Chrome, Edge, Android) the service worker sends it as soon as there is a connection again, also with the app closed, through `sk_async_move_secret` (player id and secret instead of a token, SECURITY DEFINER, exposed for anon, idempotent). Elsewhere the app sends it on the next start, as before.
- Storage: localStorage first; a value that no longer fits moves to IndexedDB (`js/core/idb.js`, `js/core/store.js`) and is read back into memory before the app starts, so nothing is lost on a full device.

- Daily challenge among friends: the daily screen and the end screen rank your friends with `sk_friends` (no extra server function).
- Make & gallery: tables `sk_creations`, `sk_creation_plays`, `sk_creation_likes`, `sk_creation_reports` and the functions `sk_creation_publish`, `_update`, `_get`, `_me`, `_play`, `_finish`, `_like`, `_report`, `sk_creations_mine` and `sk_gallery` (expose them in the Data API; `sk_gallery` and `sk_creation_get` also for anon). Migration: `server/migrations/2026-12-creations.sql`. Publishing needs a signed-in player (at most 20 a day); a creation is hidden from the gallery after reports from 3 different signed-in players. To keep one up after a look, set `reviewed = true`; to take it down, `status = 'deleted'`.
- Streak reminder (Settings, optional): the app keeps its streak on the server with `sk_reminder_set` (expose it in the Data API for `authenticated`). The `turn-push` function calls `sk_push_remind` every minute (only with its token, like `sk_push_take`), which queues one reminder per day for players who played yesterday but not yet today, after the hour they chose. The reminder uses the same push subscription as the turn notifications.

### Account and cloud (optional)

- Signing in is never required: without an account everything stays local, exactly as always.
- Anyone who wants to sync signs in (or creates an account) via the hosted login page of Infaris Auth, project `playdeck` (code by email or passkey). The app uses PKCE without an SDK: `js/core/cloud.js`.
- With an access token the Data API runs as role `authenticated` and `auth.uid()` is the user. The `sk_cloud_*` functions in `server/schema.sql` are SECURITY INVOKER: RLS on `sk_cloud` lets every user see only their own rows, and anon cannot access it.
- What syncs: everything under `playdeck:` except language, theme, sound, vibration, active player and the home screen filter (those stay per device). Per key the latest change wins.
- First sign-in on a device with its own progress while the cloud has progress too: the app asks which one to keep.
- Signing out leaves the progress on the device. Under Settings the player can delete the cloud data themselves.
- Production: the `sk_cloud_*` functions must be exposed in the Data API for role `authenticated` and the auth project must allow new accounts (`signupPolicy` open).

## Welcome page and SEO

New visitors to `/` first see the welcome page (`#welcome` in `index.html`, `js/shell/welcome.js`, `css/welcome.css`);
anyone who has played before or installed the app goes straight to the home screen. `#/welcome` always opens it, also via
Settings and the footer of the home screen.

- The content is plain HTML in `index.html`, in English, with meta tags, Open Graph, structured data (WebApplication, FAQ) and `icons/og.png`.
  The Dutch texts are in `js/shell/welcome.js` (keys in `data-i18n` / `data-i18n-attr`); the NL/EN button switches language.
- At build time (and in `npm start`) `tools/seo.mjs` puts the game cards and an ItemList of all games into the page and creates
  `robots.txt` and `sitemap.xml`. In the repository those markers stay empty, so a new game doesn't cause conflicts.
- `npm run og` regenerates the share image. `/over/` redirects to the welcome page.

## Publishing

Merge to `main`: Infaris Hosting builds and deploys https://playdeck.infaris.app automatically, and the
[Live](.github/workflows/live.yml) workflow then checks the real site. The service worker's cache version is a hash
of all site files that `tools/build.mjs` writes into `dist/sw.js`; in the repository it stays `'dev'`, so pull requests
don't conflict on it.

## Self-hosting

Playdeck works without a server: empty `online.url` in `js/config.js` and everything except Online and Friends keeps working.
Want online play on your own installation too? Use your own PostgreSQL with a PostgREST-style Data API:
apply `server/schema.sql`, expose the `sk_*` functions in the API (not `sk_me`) and provide sign-in with JWTs whose `sub`
ends up in `auth.uid()`, with anonymous accounts enabled (like Infaris Auth). Put your own URLs and public key in `js/config.js`. The bundled key only works from playdeck.infaris.app.

## CI/CD

| Workflow | When | What |
| --- | --- | --- |
| [CI](.github/workflows/ci.yml) | every push and pull request | `check.mjs`, Biome, Playwright: all games on desktop (Chromium) and iPhone (WebKit), a Nearby match between two browsers without internet, offline mode |
| Deploy | merge to `main` | Infaris Hosting runs `node tools/build.mjs` and deploys `dist/` once CI is green (check, Chromium and WebKit); every pull request gets a preview link |
| [Live](.github/workflows/live.yml) | after every deploy and every 6 hours | waits until the new version is live and tests https://playdeck.infaris.app |
| [CodeQL](.github/workflows/codeql.yml) | push, pull request, weekly | security analysis of the JavaScript and the workflows |
| [Scorecard](.github/workflows/scorecard.yml) | push to `main`, weekly | OpenSSF security score of the project |
| [Release](.github/workflows/release.yml) | tag `v*.*.*` | GitHub release with release notes and a zip of the site |

Dependabot keeps the dev tools and actions up to date. See [CONTRIBUTING.md](CONTRIBUTING.md) to get involved.

## Contributing

New games are welcome. Start with `node tools/new-game.mjs`, stick to the contract above and run
`node tools/check.mjs` before you open a pull request ([CONTRIBUTING.md](CONTRIBUTING.md)). All randomness goes through `ctx.rng`, so daily challenges,
duels and races are the same for everyone. UI text is in English and Dutch via `App.T`.

## License

MIT, see [LICENSE](LICENSE). Third-party code is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
