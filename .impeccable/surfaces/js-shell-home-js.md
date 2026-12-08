---
version: 1
slug: "js-shell-home-js"
primary_target: "js/shell/home.js"
related_targets: ["css/shell.css"]
---

## Scope

Playdeck home screen (`#/`, js/shell/home.js) plus the shared tab bar that joins home, Vandaag, Samen, Maken and Ik. Mode: Operate. Code-led (no image generation round; the user chose from HTML concept sketches in .impeccable/mocks/home/).

## Audience and job

Someone opening the installed app on a phone who wants to be playing within seconds, and who comes back daily. Must stay clear at 100 to 200 games and absorb new modes without layout changes. Personal from what this device remembers.

## Chosen direction

Concept D "In balans", with the daily path from concept B, category shelves and the bottom tab bar from concept A (user choice, 2026-12-08).

## Direction contract

THESIS: The home is a toy shelf, not a dashboard: one bright "Vandaag" card, then shelves of illustrated game tiles you flick through. It refuses the category default of stacked same-size status cards plus one endless grid.

OWN-WORLD: The incumbent toy world unchanged: paper ground with dot grid (dark: aubergine night), 2px ink outlines, hard 3px ink shadow underneath, illustrated 48-unit tiles, saturated category colours, rounded display face. The Vandaag card is the one Committed field: game-yellow fill (#F2C641) with ink text in both themes.

STORY: You see today's streak and the three daily puzzles as a path with checkmarks, and one button that starts the next one. Below: continue where you left off, the featured game, how to play together, and every game by category. The tab bar takes you to Vandaag, Samen, Maken and Ik from anywhere.

FIRST VIEWPORT: Phone 390px: compact top bar; greeting in two lines; the yellow Vandaag card (title, streak badge, three-step path of game tiles at ~64px, full-width ink "Speel …" button, week-task strip); start of the "Verder spelen" shelf. Fixed toy tab bar at the bottom with the active tab in yellow. Desktop: same order in a 1100px column; Vandaag card and Verder spelen side by side; tab bar becomes a centred floating dock.

FORM: Structure D (balanced) with B's path and A's shelves and tab bar; position 4 of 4 concepts shown. seed: none (pinned) "D · In balans" + "Daily path from B, Category shelves from A, Tab bar from A".

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Constraints

Everything from the registry and progress APIs; no per-game hardcoding. Modes come from one list (S.modes) used by the home row and the Samen hub. Search and category filter keep the existing card grid with favourites and best lines. Offline, light/dark, EN/NL, reduced motion.
