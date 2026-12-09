# The game contract and `ctx`

Every game is one file, `js/games/<id>.js`, that calls `App.register({...})` (or `App.registerBoardGame({...})` for a
turn-based board game). The shell does everything around it: the home screen card, help, settings, the end screen,
XP, records, achievements, daily challenge, duels, levels, leaderboards and offline caching.

The contract is enforced in two places:

- `App.validateGame` in [`js/core/registry.js`](../js/core/registry.js) checks every field at runtime. A game that
  breaks the contract is not registered, and the rest of the app keeps working.
- [`tools/check.mjs`](../tools/check.mjs) checks the registry, the credits fields (`by`, `added`, `changes`), the
  performance budget and that every game registers in the sandbox used for lazy loading.

Contents: [Adding a game](#adding-a-game) · [The contract](#the-contract) · [Lazy loading rules](#lazy-loading-rules) ·
[ctx](#ctx-in-short) · [Tune and the Sandbox](#tune-feel-settings-and-the-sandbox) · [Levels](#levels) · [Board games](#board-games) · [Make your own](#make-your-own-editor-and-gallery) ·
[Weekly tasks, family leaderboard and share images](#weekly-tasks-family-leaderboard-and-share-images) ·
[Languages](#languages) · [Quality rules](#quality-rules)

For 2 to 6 devices playing together, see [multiplayer.md](multiplayer.md).

## Adding a game

```bash
npm run new-game                                                    # asks a few questions

node tools/new-game.mjs <id> "<English name>" <category> ["<Dutch name>"] [--multiplayer | --board] [--by <github-username>] [--start]
node tools/new-game.mjs spaceship "Spaceship" arcade                # solo game
node tools/new-game.mjs heist "Heist" logic --multiplayer           # 2–6 player Online + Offline room game
node tools/new-game.mjs hex "Hex" board --board                     # 2–4 player turn-based board game
```

1. `tools/new-game.mjs` creates `js/games/<id>.js` from a working template, adds the id to the end of
   `js/games/registry.js` and brings `README.md` up to date (`tools/readme.mjs`). Your GitHub username goes into `by`
   (from `--by`, `git config github.user`, the GitHub CLI or the owner of your fork) and today's date into `added`.
2. Build the game in `mount(root, ctx)`.
3. Run `node tools/check.mjs`. The game shows up on the home screen, works offline and automatically gets XP,
   records, achievements and (with `score`) duels and leaderboards. `tests/games.spec.mjs` smoke-tests it in
   Chromium and WebKit without any extra work.

Categories (`cat`) are internal keys: `logic`, `puzzle`, `words`, `arcade`, `board`, `cards`, `trivia`. Display them
with `App.catLabel(cat)`. A new category is one line in `App.CATS` (`js/core/registry.js`) plus a colour in
`css/app.css`.

## The contract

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
  order: 10,                    // position on the home screen (default: the order in js/games/registry.js)
  featured: true,               // featured on the home screen; preview(el) can draw an illustration
  score: { unit: 'time' | 'points' | 'moves', better: 'min' | 'max' },  // → records, duels, leaderboards
  daily: true,                  // takes part in the daily challenge (requires score)
  duel: false,                  // turn duels off (on whenever there is a score)
  players: { min: 2, max: 4 },  // players on one device; they are then in ctx.players
  multiplayer: { min: 2, max: 6, devicesOnly: true }, // custom 2–6p Online + Offline game using ctx.multiplayer()
  online: false,                // no Nearby/Online: on by default for board games and games with players.max >= 2
  computer: true,               // has its own computer opponent (board games always do); shown on the game's web page
  async: false,                 // turn off At your pace for a board game
  setup: true,                  // the game picks its own players; otherwise the shell shows 'Play together'
  surprise: false,              // needs other players or devices: left out of 'Surprise me' on the home screen
  // ctx.finish in mode 'local': pass winner (index, -1 = draw) and preferably ranking and points,
  // so the game counts towards game night. Games with a score automatically take part as a race (2–6p Nearby/Online).
  bestLabel: (rec) => T(rec.get('stat:wins', 0) + ' won', rec.get('stat:wins', 0) + ' gewonnen'),   // line on the card
  achievements: [{ id: 'fast', name: T('Fast', 'Snel'), desc: T('Win in under 1 minute', 'Win onder 1 minuut'), icon: 'bolt', test: (ev) => ev.win && ev.score < 60 }],
  // ev = { game, mode, win, score, hints, options, level?, levelStars?, data? }; data = ctx.finish({ data })
  levels: {                     // level map with stars and unlocking (#/<id>/levels), see Levels below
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
  tune: [                       // required by tools/check.mjs: values players may change, each within a range you tested,
    { key: 'speed', name: T('Speed', 'Snelheid'), min: 0.5, max: 2, step: 0.1, def: 1 },   // only in the Sandbox
    { key: 'sens', name: T('Sensitivity', 'Gevoeligheid'), min: 0.5, max: 2, def: 1, feel: true },  // in every mode
  ],                            //   read with ctx.tune('speed'); see "Tune: feel settings and the Sandbox" below
  create: { … },                // Make: an editor for players' own puzzles and maps, see below
});
```

Unknown fields are rejected, so a typo in a field name shows up as a console error and a failing smoke test.

Every game automatically gets achievements for playing and winning, and with `levels` also for levels and stars.

## Lazy loading rules

The build (`tools/meta.mjs`) runs every game once in a sandbox and writes the data fields above into
`js/games/meta.js`. The app starts on that alone and only loads `js/games/<id>.js` when the game opens
(`js/core/loader.js`). So:

- Keep `name`, `desc`, `levels.count`/`worlds` and `achievements` (without `test`) plain data that does not depend on
  anything outside your file.
- Don't read another game's file at load time without listing it in `needs`.
- Put large data (word lists, puzzle banks) in `js/data/<name>.js` and list it in `data` and in `PLAYDECK_DATA`.

`tools/check.mjs` enforces a performance budget: at most 300 kB per game file, at most 8 kB per game in
`js/games/meta.js`, and at most 900 kB of scripts and CSS before the first screen.

`js/games/meta.js` is generated, never committed (it is in `.gitignore`). Without it (for example with `npx serve .`)
the loader simply loads every game at startup.

## ctx in short

`ctx` ([`js/core/context.js`](../js/core/context.js)) is the only API a game uses.

| Part | What |
|---|---|
| `ctx.rng`, `ctx.rand(n)`, `ctx.pick(a)`, `ctx.shuffle(a)` | **Seeded** randomness. Never use `Math.random()` for game content, or daily challenges and duels break. |
| `ctx.mode`, `ctx.session` | `solo`, `daily`, `duel`, `level`, `local`, `nearby`, `online`, `async` (At your pace), `custom` (a creation from Make) |
| `ctx.tune(key)`, `ctx.sandbox` | A value from the game's `tune` list, always within its range. `ctx.sandbox` is true in the Sandbox (a solo round where nothing counts). See below. |
| `ctx.players` | The players on one device when the game declares `players` |
| `ctx.multiplayer(cfg)` | **Drop-in 2–6 player Online + Offline component**: renders host/join/QR/code/lobby UI and passes a unified `room` to `onStart(room, stage, info)`. See [multiplayer.md](multiplayer.md). |
| `ctx.room`, `ctx.net` | Unified room object (and transport) in shell-launched Nearby/Online games |
| `ctx.custom` | The data of a player's own creation to play (Make), or `null` |
| `ctx.option(key, def)` / `ctx.optionSeg(key, [[v, label]], def)` | Settings (difficulty, size) as a compact choice button. Fixed in daily/duel/level; changing one restarts the game. |
| `ctx.finish({ win, score, hints?, title?, text?, stats?, shareGrid?, data? })` | Always call at the end. The shell handles sound, confetti, XP, records, duel, daily, weekly tasks and the end screen. `shareGrid` (an array of emoji rows) goes into the share text and the share image. |
| `ctx.bar([...])`, `ctx.choice()`, `ctx.seg()`, `ctx.btn()`, `ctx.toggle()`, `ctx.timer()` | UI building blocks in the house style. `choice` for settings (drop-down menu; put them together in one `g-row`), `seg` for buttons used during play (e.g. Fill/Cross) |
| `ctx.settings(rows)` / `App.settingsCard(rows)` | Settings card for a start or lobby screen: one row per setting, name left, control right. `rows` holds `[label, control]` pairs or `ctx.choice`/`ctx.optionSeg` controls (name from their label). Not for the in-game `g-row`: those move behind the gear in levels. |
| `ctx.canvas(w, h)`, `ctx.loop(fn)`, `ctx.swipe(el, fn)`, `ctx.keys(fn)` | For arcade games |
| `ctx.on()`, `ctx.interval()`, `ctx.timeout()`, `ctx.cleanup()` | Cleaned up automatically on leaving or restarting |
| `ctx.save(state)`, `ctx.load()`, `ctx.clearSave()` | Resume a game (separate per mode) |
| `ctx.live(score)`, `ctx.elapsed()` | Live score for ghost duels. Games with a `points` score whose highlighted bar item (`hl: true`) shows the score report it automatically; others call `ctx.live` when the score changes. |
| `ctx.setting()`, `ctx.stat()`, `ctx.best()` | Per-game storage within the active profile |
| `ctx.sfx.tap/good/bad/win`, `ctx.vibrate()`, `ctx.toast()` | Feedback |
| `ctx.h`, `ctx.svg`, `ctx.icon`, `ctx.put(el, ...kids)` | DOM helpers (`js/core/dom.js`) |

## Tune: feel settings and the Sandbox

Every game lists the values players may change in `tune` (required by `tools/check.mjs`, with at least one Sandbox
value). The shell builds all the screens; the game only reads the values with `ctx.tune(key)`.

```js
tune: [
  { key: 'sens', name: T('Sensitivity', 'Gevoeligheid'), desc: T('How far …', 'Hoe ver …'),
    min: 0.5, max: 2, step: 0.05, def: 1, feel: true, fmt: (v) => Math.round(v * 100) + '%' },
  { key: 'grav', name: T('Gravity', 'Zwaartekracht'), min: 300, max: 2600, step: 50, def: 1400 },
  { key: 'size', name: T('Board size', 'Bordgrootte'), min: 6, max: 14, step: 1, def: 9, restart: true },
],
```

| Field | What |
|---|---|
| `key` | Letters and digits, unique. `ctx.tune(key)` returns the value. |
| `name`, `desc?` | Shown with the slider, in both languages with `T()`. |
| `min`, `max`, `def`, `step?` | The range and the default (the value the game had before). `ctx.tune()` never returns anything outside the range or off the step, also when storage holds something else. |
| `feel?` | `true`: a **feel setting**. It sits under the gear in every mode, also in daily challenges, duels and levels, so it may only change how the game *feels* (sensitivity, smoothing, animation speed, sound), never how hard it is or what the score means. |
| `restart?` | `true`: the value is read once (size, count, layout); changing it starts a new round. Without it the value must apply at once: read it where you use it (every frame, every move), not once at the start. |
| `fmt?` | `(value) => text` next to the slider, e.g. a percentage of the default or a unit. |

**The Sandbox** (`#/<id>/sandbox`, from the gear: *Sandbox*) is a solo round (`ctx.mode` is `'solo'`, `ctx.sandbox` is
`true`) with every value on a slider above the game. Its values are a separate copy, so the normal game never changes.
Nothing counts there: the shell skips records, XP, achievements, weekly tasks and duels, `ctx.setBest` and `ctx.setStat`
do nothing, and the save is separate. A game that writes progress itself (`App.records(...).set`) must check
`ctx.sandbox` first.

Rules for choosing values (`tests/tune.spec.mjs` plays every game with all values at the minimum, the maximum and mixed):

- **Nothing may break.** Pick ranges the game handles at every combination: no crashes, no endless loops, no
  unsolvable or unwinnable states that freeze the game, no physics that tunnel through walls, nothing off the screen or
  too slow to render. When a value has a limit in the code (a step size, a grid that must fit, a generator that must
  find a solution), stay inside it. Test the extremes yourself.
- **Interesting, not exhaustive.** Three to eight values that visibly change how the game plays: speeds, gravity, time
  limits, lives, counts, sizes, the computer's strength, how forgiving it is. Not internal details nobody notices.
- **The default is the real game.** `def` is exactly the value the game used before, so normal play is unchanged.
- **Feel only when it truly is.** If it can make the game easier or harder, it is not `feel`.
- Values that are fixed by daily challenges, duels or levels (`ctx.option`) stay options; `tune` is for what was a
  constant in the code.

## Levels

A game takes part in levels by passing `levels` (full description in [`js/core/levels.js`](../js/core/levels.js)):

```js
levels: {
  count: 60,                                   // number of levels
  get(n) → {                                   // n = 1..count, must always return the same for the same n
    options: { level: 'hard', ... },           // fixed options (as in the daily challenge, via ctx.option)
    goal?: 'Solve within 3 minutes',           // short task, shown in the bar and on the map
    pass?(res) → boolean,                      // passed? (default: res.win). res = { win, score, hints, draw, data }
    stars?: [one, two, three] | (res) → 0..3,  // thresholds for res.score in the direction of game.score.better
  },
  worlds?: [['Start', 1], ['Advanced', 21, 'attic']], // optional chapters on the level map; the third item picks a scene
}
```

In a level `ctx.mode === 'level'`, `ctx.session.level` is the number, and `ctx.rng` and the options are fixed, so level
n is the same for everyone. Board games get 30 standard levels against an ever stronger computer unless they pass their
own `levels` (or `levels: false`).

## Board games

Turn-based games use `App.registerBoardGame` and only supply rules and a view. That gives them for free: playing
against the computer (minimax with alpha-beta based on `evaluate`), together on one device, 2–6 player Nearby and
Online, and At your pace.

```js
App.registerBoardGame({
  id, name, cat, desc, icon, help?, css?, players: { min, max },
  options?: [{ key, label, choices: [[value, label]], def }],
  rules: {
    setup(rng, options, nPlayers) → state        // JSON-serializable, with state.turn (index of the player to move)
    moves(state) → move[]                         // legal moves of the player to move
    apply(state, move) → state                    // pure: return a new state
    result(state) → null | { winner: index | -1 } // -1 = draw
    evaluate?(state, player) → number             // for the default AI (minimax)
    ai?(state, level, rng) → move                 // custom AI (overrides minimax)
    autoPass?: true                               // with no moves the turn passes automatically (Reversi)
    pass?(state) → state                          // how a turn is passed
    valid?(state, move) → bool                    // for games with too many moves to enumerate
  },
  view: { mount(el, api) → { render(state, info) } },
  undo?: false                                    // no 'Undo' against the computer (hidden information)
});
```

`api.move(m)` makes a move for the player to move (if that player is local), `api.legal(state)` returns the legal
moves and `api.ctx` is the regular game context.

At your pace replays a game from the seed using the list of moves stored on the server. That is why `setup` and `apply`
must be deterministic and moves small and JSON-serializable (at most 2 kB per move). Games with too many possible moves
to enumerate (such as Word Board, `js/games/word-board.js`) supply `rules.valid(state, move)`. If a game should not be
playable At your pace, pass `async: false`.

The full contract is in the header of [`js/core/turnbased.js`](../js/core/turnbased.js);
[`js/games/tic-tac-toe.js`](../js/games/tic-tac-toe.js) is a complete, short example.

## Make your own (editor and gallery)

A game can let players build their own puzzles, levels or maps by adding a `create` block to `App.register`. The shell
then gives it everything else: a draft on the device, a live checklist, Test, a share link, publishing to the gallery,
likes, reports and a leaderboard per creation ([`js/shell/make.js`](../js/shell/make.js), routes `#/make`,
`#/gallery`, `#/c/<code>`).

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

In `mount`, play `ctx.custom` (the creation's data) instead of a generated round when it is set; `ctx.mode` is then
`'custom'` and nothing is saved. [`js/games/murderdoku.js`](../js/games/murderdoku.js) is the full example. The generic
check (`App.creator.check` in [`js/core/creator.js`](../js/core/creator.js)) runs size, name, texts, `validate` and then
the proof of its kind; `tests/make.spec.mjs` opens the editor of every game that has one.

Publishing to the gallery needs the online server; see [server/README.md](../server/README.md#make-and-gallery).

## Weekly tasks, family leaderboard and share images

- **Weekly tasks** (`App.progress.weeklyQuests`, `weekState` in `js/core/progress.js`): every Monday three tasks,
  picked from a seed per week, so everyone gets the same ones without a server (for example "Play Sudoku 3 times",
  "Win 2 games on Hard", "Play 3 games with others"). Every finished round counts automatically via
  `App.progress.record`; a task gives +60 XP, all three another +100 XP. Progress is stored per profile under
  `week:<monday>`. Shown on the home screen, the daily challenge screen and the end screen.
- **Family leaderboard** (`App.progress.familyBoard`): all profiles on this device ranked by XP, on the profile screen.
- **Share image** (`js/core/sharecard.js`): the end screen and the daily challenge screen can share a result as a PNG
  card with the game's art, score and (with `shareGrid`) an emoji grid. Without file sharing the image is shown to save
  or copy.

## Languages

English is the default language; Dutch can be selected in Settings. The choice is stored on the device and switching
reloads the app, so every text is built again in the new language. The core is
[`js/core/i18n.js`](../js/core/i18n.js), which is loaded before everything else except `js/config.js` and
`js/core/legacy.js`:

- `App.T('English', 'Nederlands')` returns the text for the active language. Every user-visible string in the app and
  in the games is written this way, so each text sits right next to its translation.
- `App.lang` is `'en'` or `'nl'`; `App.locale` (`'en-GB'` or `'nl-NL'`) is for numbers and dates.
- Category keys (`logic`, `puzzle`, …) are internal; show them with `App.catLabel(cat)`.
- Games with word lists or questions carry real content for both languages and pick it by `App.lang`.
- Ids, storage keys and option values are English and never shown. Renaming a stored id or option value? Add it to the
  maps in [`js/core/legacy.js`](../js/core/legacy.js) so existing progress, links and duel codes keep working.

Adding a third language is a larger change (every `App.T` call takes exactly two strings); open an issue first.

## Quality rules

- UI text is in English and Dutch via `App.T`; short and direct.
- Only colours from the CSS variables (`--ink`, `--surface`, `--accent` …), so light and dark both look right.
- Works with mouse, touch and keyboard; no hover-dependent controls.
- Playable at 360 px wide.
- All randomness through `ctx.rng`, so daily challenges, duels, levels and races are the same for everyone.
- No network requests in games; online goes exclusively through `ctx.net`/`ctx.room`/`App.online`.
- No external scripts, fonts or images: the Content-Security-Policy only allows the site's own files and the app must
  work fully offline.
