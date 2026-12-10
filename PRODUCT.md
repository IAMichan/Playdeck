# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Everyone who wants a quick game: alone on the couch or on a plane, together around one phone or tablet at a game night, with someone sitting next to them, or with friends far away. Families share one device with several profiles. Most people use Playdeck as an installed app on their phone.

## Product Purpose

One app with dozens of games (60 today, more on the way) that you play alone, together on one device, with people nearby without internet, or online with friends. Every round counts towards your level, your streak and your rivalry with friends. Success: opening the app and playing within seconds, and coming back every day.

## Positioning

No account, no ads, and no internet needed: everything works offline as a PWA, and multiplayer works without internet via Nearby (QR + WebRTC over one phone's hotspot). Each game is one file, and the home screen, lobby and modes build themselves from the registry, so new games and modes appear without hand-written screens.

## Operating Context

- Modes: solo, daily challenge (same puzzles for everyone, seeded by date), weekly tasks, duels by link or QR, game night (2 to 8 players), Nearby, Online, At your pace (turn-based), Friends and leaderboards, Make (your own puzzles and maps) and Gallery (made by players).
- Progress: XP and levels 1 to 50 with titles, daily streak, achievements, rivals, favourites, recent games, records per game.
- English by default, Dutch selectable; all UI text through `App.T(en, nl)`.

## Capabilities and Constraints

- Plain JavaScript, no framework, no build step for the app shell; DOM built with `App.h`.
- Nothing on the home screen is hardcoded per game: everything comes from `js/games/registry.js` and game metadata.
- Games load lazily; the home screen must work before a game file is loaded.
- Must keep working offline and on small phone screens; light and dark themes.
- The game count will grow (100 to 200 games), and new modes and features will be added over time.

## Brand Commitments

- The toy look is binding: dark outlines, hard shadows underneath, illustrated tiles in the same style as the game icons, saturated category colours, a warm paper light theme and a dark theme. (Confirmed by the user, 2026-12-08.)
- Name: Playdeck. Logo in `icons/icon.svg` and `js/shell/uiart.js`.

## Evidence on Hand

- Illustrated game icons for every game (`js/shell/gameart.js`) and UI illustrations (`js/shell/uiart.js`).
- Game previews (for example Murderdoku's `preview`) for the home screen suggestion card.
- No user counts, ratings or testimonials exist; don't invent them.

## Product Principles

- Play first: every screen moves someone towards a round.
- Built from data: adding a game or a mode never needs a layout change.
- Offline is normal, not an error state.
- Personal without an account: the device remembers what you play.
- One hand on a phone is the main case; a desktop is a bigger phone, not a different product.
