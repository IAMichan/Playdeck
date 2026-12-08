# Contributing to Playdeck

Great that you want to help! New games, levels, improvements and bug fixes are welcome.

## Getting started

```bash
git clone https://github.com/IAMichan/playdeck.git && cd playdeck
npm ci                      # dev tools only: Biome and Playwright
npm start                   # http://localhost:3000
```

The app itself has no build step and no dependencies: plain JavaScript files in the browser.

## A new game

```bash
node tools/new-game.mjs spaceship "Spaceship" arcade
```

That creates `js/games/spaceship.js` and adds the game to the registry. Your GitHub username goes into `by`
(pass `--by <username>` or set `git config github.user`) and today's date into `added`: that is how you get the
credits with your game, in the changelog and on the credits page. Built on someone else's work (sounds, a word list,
a game idea)? Thank them in `credits`. The game contract lives in `js/core/registry.js`, and `ctx` (the only API a game uses) in `js/core/context.js`.

## Improving an existing game

Changed how a game plays or looks (a new mode, levels, a better computer opponent, a redesign)? Add a line at the
end of `changes` in that game's file, so your name shows up with the game:

```js
changes: [
  { by: 'your-github-name', date: '2026-12-09', what: T('Added a hard mode', 'Moeilijke stand toegevoegd') },
],
```

`by` is your GitHub username (or a list), `date` the day of the change and `what` one short sentence in both
languages. Each pull request gets its own line, so a game that has been improved often can have a long list: the
game's settings (the gear at the top of the game) show all of it as a timeline. Small fixes such as a typo or a
one-line bug fix don't need a line. `node tools/check.mjs` checks the format.

## Languages

English is the default language and Dutch can be selected in Settings. All UI text is written as
`App.T('English', 'Nederlands')` (see `js/core/i18n.js`), so every text sits next to its translation:

```js
const T = App.T;
ctx.toast(T('Well done!', 'Goed gedaan!'));
ctx.finish({ win: true, score, title: T(`${n} solved`, `${n} opgelost`) });
```

- Wrap every user-visible string, including help, achievements, level goals, labels, toasts and aria-labels.
- Ids, storage keys, option values and category keys (`logic`, `puzzle`, …) are English and never shown directly;
  categories are displayed with `App.catLabel(cat)`. Renaming a stored id or option value? Add it to the maps in
  `js/core/legacy.js` so existing progress, links and duel codes keep working.
- Use `App.locale` for numbers and dates.
- Word games and quizzes need real content in both languages, chosen by `App.lang`.

## Before you open a pull request

```bash
git fetch origin && git rebase origin/main   # update with main, so the pull request stays mergeable
node tools/check.mjs        # syntax, registry and offline cache
npm run lint                # Biome
npx playwright install chromium && npm test -- --project=chromium
```

You don't need to update the service worker's cache version: it isn't stored in the repository but computed during the build (`tools/version.mjs`). Leave `const VERSION = 'dev';` in `sw.js`.

## Avoiding merge conflicts

- Keep a pull request small and about one topic; the shorter it stays open, the smaller the chance of conflicts.
- Update your branch with `git rebase origin/main` (or `git merge origin/main`) before asking for review and when GitHub reports a conflict.
- New game: only add your own line to `js/games/registry.js` (that's what `tools/new-game.mjs` does). If that line conflicts with another new game, keep both lines.
- Don't change code your pull request doesn't need: no reformatting, renaming or cleanup in files you don't otherwise touch.

CI runs for every pull request:

- check and lint
- every game on desktop (Chromium) and phone (WebKit, iPhone)
- a Nearby match between two browsers without internet
- offline mode
- CodeQL

After the merge, Infaris Hosting deploys `main` automatically. The **Live** workflow then tests the real site.

## Guidelines

- UI text is in English and Dutch via `App.T`.
- Commit messages, pull requests, issues and release notes are written in English.
- No external scripts, trackers or CDNs: the app must work fully offline.
- Small, focused pull requests with a short explanation and, for UI changes, a screenshot.
- By contributing you agree to the [MIT license](LICENSE) and the [code of conduct](CODE_OF_CONDUCT.md).
