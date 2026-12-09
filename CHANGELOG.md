# Changelog

Playdeck is continuously deployed: every merge to `main` goes live at https://playdeck.infaris.app. There are three
places to see what changed:

- **In the app**: Settings → Changelog (`#/changelog`) shows every game with who added it and when, and every later
  change to a game (from the `by`, `added` and `changes` fields of the game files). Each game's own settings show its
  history too.
- **GitHub Releases**: every version tag (`v*.*.*`) gets a [release](https://github.com/IAMichan/playdeck/releases) with
  notes generated from the merged pull requests, grouped by label (see [docs/releasing.md](docs/releasing.md)).
- **This file**: changes that matter to people who self-host or contribute (server migrations, configuration, tooling,
  the game contract), which neither of the above shows well. Format based on
  [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org).

## [Unreleased]

### Added

- Tournaments (`#/tournament`, under Together): 3 to 16 players on one device, as knockout with byes, round robin or
  mixed (a different game every round), seeded at random or by Playdeck level. Matches played in the app fill in their
  own result from `ctx.finish`; matches played in real life are entered by hand. The tournament is saved on the device
  (key `tournament`, not synced) and continues from the home screen; a podium with confetti and a share image at the
  end. A tournament across several devices is left for later.
- Replays for every board game (`App.registerBoardGame`): the engine records seed, options, players and moves of
  each finished round and keeps the last 5 per game, 20 in total (`App.replays`, per profile, not synced). *Watch
  replay* on the end screen and `#/replay` open a viewer with play/pause, step, scrubber and speed in the game's own
  view (mode `'replay'`); a replay is shared as a link and QR code (`#/replay/<code>`, `R1.` + base64url + checksum,
  at most 6000 characters, checked field by field and replayed through the game's rules). Opt out with
  `replay: false`.
- New files, loaded on demand (precached in `sw.js`, not in `index.html`): `js/shell/tournament.js`,
  `js/shell/replay.js`, `css/tournament.css`, `css/replay.css`.

- Build with AI (`#/build`, from the Make tab): describe a game in a chat, or add a photo of a drawing, and an AI model
  writes it; play it right away and keep asking for changes. Every change is a version to go back to; games stay on
  the device and can be downloaded as an HTML file. Works on phones (chat and game as tabs, the composer above the
  keyboard) and side by side on wider screens. New: `js/builder/`, `css/builder.css` (both loaded on demand),
  `sandbox.html` (the sandboxed player, with its own Content-Security-Policy in `_headers`), the public edge function
  `server/functions/game-builder` and the migration
  `server/migrations/2026-12-ai-builder.sql` (daily credits: expose `sk_ai_quota` and `sk_ai_take`). Set
  `builder.url` in `js/config.js` and add the function's address to `connect-src` after deploying; see
  [server/README.md](server/README.md#game-builder-setup).
- Build with AI works with free models: Gemini, OpenRouter, Cloudflare Workers AI and Groq, plus Claude as a paid
  option. When a model is busy or out of credits, the next one takes over within the same message. Players can pick a
  model under AI model in the menu (Automatic by default); the reply shows which model answered. Secrets:
  `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `CLOUDFLARE_API_TOKEN` (with `CLOUDFLARE_ACCOUNT_ID`), `GROQ_API_KEY`,
  `ANTHROPIC_API_KEY`, each optional.
- Static pages for search engines, generated from the games by `tools/pages.mjs` (no JavaScript, own title, canonical,
  `hreflang` and JSON-LD): `/games/` and `/games/<id>/` in English, `/nl/spellen/` and `/nl/spellen/<id>/` in Dutch, a
  noindex `/404.html` and `/llms.txt`. `sitemap.xml` now lists all of them with their language alternates. Styles in
  `css/page.css`.
- A `?lang=en` / `?lang=nl` query parameter opens the app in that language, remembers it and is removed from the
  address. The static pages use it on their Play buttons.
- `id` in `manifest.webmanifest`, and a short name and description for each app shortcut.
- Documentation for contributors and self-hosters: [docs/](docs/README.md) (architecture, game contract, multiplayer,
  testing, releasing, self-hosting), [server/README.md](server/README.md) and [tools/README.md](tools/README.md).
- Community files: [SUPPORT.md](SUPPORT.md), [GOVERNANCE.md](GOVERNANCE.md), [CITATION.cff](CITATION.cff),
  `.github/CODEOWNERS`, and issue forms for new games, documentation and questions.
- Release notes get "New games" and "Documentation" sections; dependency updates are left out.
- `npm run new-game`: a short wizard that creates a working game (name, Dutch name, kind, category, one sentence), finds
  your GitHub username for the credits and opens the app on the new game. The arguments of `tools/new-game.mjs` still work.
- `tools/readme.mjs` (`npm run readme`) generates the games badge, the counts and the Games table in `README.md`;
  `tools/check.mjs` fails when they are out of date. Nobody has to edit them by hand any more.

### Changed

- The board game template of `tools/new-game.mjs --board` follows the contract of `App.registerBoardGame` (`result`,
  `view.mount`); before, the generated game did not show its board.
- **Self-hosting:** unknown paths now get a real 404 with `404.html` instead of the app. `tools/serve.mjs` no longer falls
  back to `index.html`, and a host must serve `404.html` for unknown paths and the generated folders as
  `<folder>/index.html` (see [docs/self-hosting.md](docs/self-hosting.md)).
- The service worker only serves the start page as the app; other pages (the static pages, `over/`, unknown addresses)
  come from the network, with an offline copy or else the same game in the app. Tabs that an older service worker
  showed as the app at such an address are reloaded once when the new one takes over.
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) now contains the full Contributor Covenant 2.1.
- [SECURITY.md](SECURITY.md) has a scope, response targets, a disclosure policy and a safe harbour statement.

### Server

The schema in `server/schema.sql` already includes everything below. Databases created before these changes need the
migration once (see [server/README.md](server/README.md#migrations)):

- `2026-12-english-game-ids.sql`: English game ids (only for databases that stored the old Dutch ids).
- `2026-12-creations.sql`: Make and the gallery.
- `2026-12-leaderboards-signed-in.sql`: only signed-in players on leaderboards.
- `2026-12-realtime-background-moves.sql`: Realtime and moves sent from the background.

[Unreleased]: https://github.com/IAMichan/playdeck/commits/main
