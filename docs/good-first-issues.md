# Good first issues

Small, well-scoped tasks for a first contribution, found by reading the code and by the automated checks
(`tests/a11y.spec.mjs` and its allowlist). Each one names the files to look at and when it is done. Want one? Check
whether it is already an [issue](https://github.com/IAMichan/playdeck/labels/good%20first%20issue), say in the issue that
you're on it, and read [CONTRIBUTING.md](../CONTRIBUTING.md) first.

The maintainer turns these into GitHub issues with `node tools/issues.mjs` (see [How this list becomes issues](#how-this-list-becomes-issues)).
When you finish a task, remove it from this file in the same pull request.

**Every task**: run `node tools/check.mjs`, `npx biome ci .` and the Playwright tests for what you touched (at least
`npx playwright test --project=chromium tests/a11y.spec.mjs` for accessibility tasks). Every visible or spoken text
goes through `App.T('English', 'Nederlands')`; if you don't speak Dutch, put the English in both and say so.

## Issues

### Kakuro: put the board's cells in rows

**Labels:** `good first issue`, `accessibility`, `bug`
**Files:** `js/games/kakuro.js`, `tests/a11y-allowlist.mjs`

The board has `role="grid"`, but its cells (`role="gridcell"`) sit directly in the grid. Assistive technology expects
`grid → row → gridcell`, so screen readers cannot announce rows and columns. axe reports `aria-required-children` and
`aria-required-parent` for Kakuro.

Acceptance criteria:
- [ ] Every row of cells is wrapped in an element with `role="row"` (or `display: contents` rows, so the CSS grid layout stays the same), both in play and in the Make editor (`kk-mk-board`).
- [ ] The two Kakuro entries are removed from `tests/a11y-allowlist.mjs` and `tests/a11y.spec.mjs` passes.
- [ ] Playing with mouse, touch and keyboard works as before; `tests/kakuro-letterlock.spec.mjs` passes.

### Minesweeper: give the minefield real grid semantics

**Labels:** `good first issue`, `accessibility`, `bug`
**Files:** `js/games/minesweeper.js`, `tests/a11y-allowlist.mjs`

The minefield has `role="grid"`, but its children are plain buttons, without rows or gridcells (`aria-required-children`).
Either add `role="row"` wrappers with `role="gridcell"` cells, or drop the grid role and keep the buttons in a labelled
group. The arrow-key navigation around line 630 must keep working.

Acceptance criteria:
- [ ] No `aria-required-children` on Minesweeper; its entry is removed from `tests/a11y-allowlist.mjs`.
- [ ] Arrow keys, Enter/Space and flagging still work; `tests/make-puzzle.spec.mjs` (the Minesweeper editor) passes.
- [ ] The board looks the same at 360 px and on desktop.

### Codebreaker: name the peg buttons and the hidden code

**Labels:** `good first issue`, `accessibility`, `bug`
**Files:** `js/games/codebreaker.js`, `tests/a11y-allowlist.mjs`

The pegs of the current guess (`.ck-peg`, around line 243) are buttons without a name, so a screen reader says only
"button" (`button-name`). The hidden code is a `<div>` with an `aria-label` but no role (`aria-prohibited-attr`).

Acceptance criteria:
- [ ] Every peg button has a name such as "Position 2: colour 3" or "Position 2: empty" (both languages).
- [ ] The hidden code gets `role="img"` or `role="group"`, or the `aria-label` moves to an element that may have one.
- [ ] Both Codebreaker entries are removed from `tests/a11y-allowlist.mjs` and the a11y spec passes.

### Link Up, Merge Tiles and Little Bot: give the focusable boards a role

**Labels:** `good first issue`, `accessibility`, `bug`
**Files:** `js/games/link-up.js`, `js/games/merge-tiles.js`, `js/games/little-bot.js`, `tests/a11y-allowlist.mjs`

These boards are focusable `<div tabindex="0">`s with an `aria-label` but no role, so the label is ignored
(`aria-prohibited-attr`). Link Up's board `<svg role="img">` also has no name (`svg-img-alt`).

Acceptance criteria:
- [ ] Each board has a role that allows a label (`role="group"` or `role="application"` for boards that take arrow keys; explain your choice in the pull request).
- [ ] Link Up's SVG has an `aria-label` (or a `<title>`) that describes the board.
- [ ] The four entries are removed from `tests/a11y-allowlist.mjs`; arrow keys and swiping still work.

### Alchemy and Dice Five: make the visible label part of the button's name

**Labels:** `good first issue`, `accessibility`, `bug`
**Files:** `js/games/alchemy.js`, `js/games/dice-five.js`, `tests/a11y-allowlist.mjs`

WCAG 2.5.3 (label in name): someone using voice control says what they see. Alchemy's slots show "Pick 1st" but are
named "First element slot"; Dice Five's score rows show "Three alike … sum" but are named "Three alike: open".

Acceptance criteria:
- [ ] Each accessible name starts with the visible text, for example "Pick 1st, first element slot" and "Three alike, sum, open", or the `aria-label` is removed where the visible text is enough.
- [ ] The `label-content-name-mismatch` entries for both games are removed from `tests/a11y-allowlist.mjs`.
- [ ] `tests/dice-merge.spec.mjs` still passes.

### Chess Puzzles: board squares whose name matches what you see

**Labels:** `good first issue`, `accessibility`, `bug`
**Files:** `js/games/chess-puzzles.js`, `tests/a11y-allowlist.mjs`

The squares (`.ch-sq`) are named "a8, black queen" but contain the piece as a visible glyph, which axe reports as
`label-content-name-mismatch`. The name is good; the glyph should be hidden from assistive technology.

Acceptance criteria:
- [ ] The piece glyph inside a square has `aria-hidden="true"` (or is drawn so it has no text), and the square keeps its name.
- [ ] The Chess Puzzles entry is removed from `tests/a11y-allowlist.mjs`; `tests/make-chess-escape.spec.mjs` passes.

### Colour contrast: Alchemy, Murderdoku, Werewolves and Who am I

**Labels:** `good first issue`, `accessibility`, `bug`
**Files:** `js/games/alchemy.js`, `js/games/murderdoku.js`, `js/games/werewolves.js`, `js/games/who-am-i.js`, `tests/a11y-allowlist.mjs`

Small text must have a contrast of at least 4.5:1 (WCAG 1.4.3). Too light now: Alchemy's "Pick 1st" placeholder
(3.7:1), the 0/8 counter in Murderdoku's heading (`opacity: .45`, 2.7:1), the green "Balanced" in Werewolves' setup
(3.95:1) and the green and red "Tilt" hints in Who am I (3.4:1).

Acceptance criteria:
- [ ] Each text reaches 4.5:1 in the light and the dark theme (a darker shade, or `var(--ink-2)` / `var(--muted)` instead of opacity).
- [ ] The four `color-contrast` entries are removed from `tests/a11y-allowlist.mjs` and the a11y spec passes.
- [ ] Screenshots before and after in the pull request.

### Colour contrast: Sequence, Reaction Duel, Word Spies and Solitaire

**Labels:** `good first issue`, `accessibility`, `bug`
**Files:** `js/games/sequence.js`, `js/games/reaction-duel.js`, `js/games/word-spies.js`, `js/games/solitaire.js`, `tests/a11y-allowlist.mjs`

Also under 4.5:1: "tap here" on Sequence's red pad (3.6:1), white names on Reaction Duel's player colours (4.45:1),
"Team Red" in Word Spies (4.3:1) and the red card ranks in Solitaire (3.8:1). The illustration palette (`--p-red`,
`--p-blue` in `css/toy.css`) is shared by every game, so prefer a darker shade in the game itself over changing the
palette.

Acceptance criteria:
- [ ] Each text reaches 4.5:1 in both themes, and red cards still read as red at a glance.
- [ ] The four `color-contrast` entries are removed from `tests/a11y-allowlist.mjs` and the a11y spec passes.

### Solitaire: make the cards buttons

**Labels:** `help wanted`, `accessibility`, `enhancement`
**Files:** `js/games/solitaire.js`, `tests/a11y-allowlist.mjs`

Every card and slot is a `<div>` with an `aria-label` but no role (46 at once in a fresh deal), so the labels are
ignored and the game cannot be played without a mouse or touch. Bigger than the other tasks, but well contained in
one file.

Acceptance criteria:
- [ ] Face-up cards and the stock are focusable buttons (or have `role="button"` and `tabindex`) with their name ("7 of hearts"); face-down cards are hidden from assistive technology.
- [ ] A card can be moved with the keyboard: Enter picks it up, Enter on a target pile puts it down, Escape cancels.
- [ ] The Solitaire `aria-prohibited-attr` entry is removed from `tests/a11y-allowlist.mjs`, and a new spec plays one move with the keyboard.

### Nonogram: play with the keyboard

**Labels:** `good first issue`, `accessibility`, `enhancement`
**Files:** `js/games/nonogram.js`, `tests/`

The cells of the board are plain `<div class="cl">`s that only react to the pointer (around line 490), so Nonogram
cannot be played with a keyboard at all (WCAG 2.1.1). Minesweeper (`js/games/minesweeper.js`, around line 630) shows the
pattern for arrow keys on a board.

Acceptance criteria:
- [ ] The board can be focused; arrow keys move a visible cursor, Space or Enter fills, X (or the Fill/Cross switch) crosses.
- [ ] The row and column highlight follows the keyboard cursor like it follows the pointer.
- [ ] A spec in `tests/` solves a small nonogram with the keyboard only.
- [ ] The help text mentions the keys, in both languages.

### Lights Out: arrow keys between the lights

**Labels:** `good first issue`, `accessibility`, `enhancement`
**Files:** `js/games/lights-out.js`

The lights are buttons, so Tab and Enter already work, but a 7×7 board means up to 49 Tab stops before you reach the
buttons below it. Use one Tab stop for the board (roving `tabindex`) and arrow keys to move between lights.

Acceptance criteria:
- [ ] Tab enters the board once; arrow keys move the focus; Enter and Space toggle; Tab leaves the board.
- [ ] Each light's name says its position and state, for example "Light 3, 2: on".
- [ ] A spec presses a few keys and checks that the right lights toggled.

### Codebreaker: keyboard shortcuts for colours

**Labels:** `good first issue`, `enhancement`
**Files:** `js/games/codebreaker.js`

Codebreaker has no keyboard handling (`keydown`). On a computer it would be much quicker to type a guess.

Acceptance criteria:
- [ ] Number keys place the colour with that number (1 is the first colour of the palette) in the next empty peg, Backspace clears the last peg, Enter checks the guess.
- [ ] Keys do nothing while a dialog is open or after the game is over.
- [ ] The help text mentions the keys in both languages; a spec plays one guess with the keyboard.

### Pool: add achievements

**Labels:** `good first issue`, `enhancement`
**Files:** `js/games/pool.js`, `docs/game-contract.md` (the `achievements` field)

Pool is one of the few games without any achievements. It is a board game (`App.registerBoardGame`), so the data an
achievement can test on comes from the finished game: `js/games/tic-tac-toe.js` (`collect` and `achievements`, around
line 143) shows how a board game passes extra facts such as "against the computer" or "a draw".

Acceptance criteria:
- [ ] Four to six achievements in both languages, for example "pot the black from a break", "clear your group without a foul", "win against the hardest computer".
- [ ] Each `test` only uses data the game really passes (add the facts it needs, like tic-tac-toe does).
- [ ] A `changes` line credits you (see CONTRIBUTING, Improving an existing game); `node tools/check.mjs` passes.

### Reversi: a spec for the rules

**Labels:** `good first issue`, `tests`
**Files:** `tests/reversi.spec.mjs` (new), `js/games/reversi.js`

Reversi has no spec of its own; only the smoke test opens it. Its rules are exposed as `App.byId.reversi.rules`
(`setup`, `moves`, `apply`, `pass`, `result`). `tests/checkers-mancala.spec.mjs` shows how to test rules of a board game.

Acceptance criteria:
- [ ] Tests for: the opening has four legal moves, a move flips in every direction it encloses, no flips across an empty square or a hole (`start: 'holes'`), a player without moves passes, and the result at a full board.
- [ ] The spec uses `loadGames` from `tests/helpers.mjs` and runs in both projects.

### Crazy Eights: a spec for the rules

**Labels:** `good first issue`, `tests`
**Files:** `tests/crazy-eights.spec.mjs` (new), `js/games/crazy-eights.js`

Crazy Eights has no spec of its own. Its rules are exposed as `App.byId['crazy-eights'].rules`, like other board games.

Acceptance criteria:
- [ ] Tests for: a card can be played on the same suit or rank, an eight can always be played and sets the suit, drawing when you cannot play, and the end of a round.
- [ ] The spec uses `loadGames` from `tests/helpers.mjs` and fixed states (no randomness).

### Game contract: an accessibility checklist for game makers

**Labels:** `good first issue`, `documentation`, `accessibility`
**Files:** `docs/game-contract.md`, `docs/testing.md`

The quality rules in `docs/game-contract.md` mention keyboard and touch, but not what the accessibility check
(`tests/a11y.spec.mjs`) expects from a game. Most entries in `tests/a11y-allowlist.mjs` are the same few mistakes.

Acceptance criteria:
- [ ] A short checklist in the quality rules: a role on every element with an `aria-label`, `grid → row → gridcell` for grids, a name on every button, the visible text at the start of a button's name, 4.5:1 contrast for small text, no information by colour alone.
- [ ] Each point links to the matching axe rule or WCAG criterion, and the section links to `docs/testing.md#accessibility`.

### Accessibility checks: also games in the dark theme and on a level

**Labels:** `good first issue`, `tests`, `accessibility`
**Files:** `tests/a11y.spec.mjs`, `tests/a11y-allowlist.mjs`

The accessibility spec checks the shell screens in both themes, but every game only in the light theme and only on
its first screen. Dark-theme contrast problems and problems on level screens are not caught yet.

Acceptance criteria:
- [ ] The game loop also runs in the dark theme, and on level 1 for games with levels (`#/<id>/level/1`).
- [ ] New violations are fixed when small, or added to the allowlist with a reason (and a new task in this file).
- [ ] The spec still finishes in under two minutes on CI (`--project=chromium`).

## How this list becomes issues

`tools/issues.mjs` reads the `### ` sections under "Issues" above: the heading is the title, the `**Labels:**` line the
labels, and everything else the body. It only prints what it would do unless you ask it to create:

```bash
node tools/issues.mjs                      # dry run (default): prints every issue with its labels
node tools/issues.mjs --only 3,5           # dry run of issues 3 and 5 (numbered in order of this file)
node tools/issues.mjs --create             # creates the issues with the GitHub CLI (gh auth login first)
node tools/issues.mjs --create --create-labels   # also creates labels that don't exist yet
```

With `--create` it skips issues whose title already exists (open or closed), and labels that don't exist unless
`--create-labels` is given. Maintainers only: contributors pick up the issues, not create them.
