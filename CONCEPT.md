# Playdeck: concept

**One app with dozens of games you play alone, together on one device, with people nearby (without internet) or online against friends. Every round counts towards your level, your streak and your rivalry with friends.**

The idea in one sentence: *"Wordle feeling × game night × rivalry with your friends, and it even works on a plane."*

---

## 1. Five ways to play

| Mode | What | Internet needed? |
|---|---|---|
| **Solo** | Just play, with levels, records and achievements | No |
| **Daily challenge** | Every day the same Murderdoku, Sudoku, Word Hunt and more for everyone in the world (via a seed based on the date, no server). With a streak and a shareable result ("Murderdoku #142 · 3:12 · 0 hints") | No |
| **Duel (challenge)** | Play a round and challenge someone with a link, QR code or short code. That person gets *exactly the same puzzle* and then sees who wins. Results are tracked per rival | No (the link is shared via WhatsApp and the like) |
| **Together on one device** | Taking turns (board games), split screen (Table Tennis, Reaction Duel for 2 to 4 players on one tablet) and **Game night**: 2 to 8 players, a series of games, round scores and a podium | No |
| **Nearby** | Two devices connecting directly. You scan a QR code and connect over the same Wi-Fi network or **one phone's hotspot** (that hotspot doesn't need internet itself) | No |
| **Online** (phase 3) | Add friends, play live against each other, worldwide leaderboard for the daily challenge | Yes, plus a small server |

> **About Bluetooth, honestly:** a web app can't talk directly to another phone over Bluetooth (browsers aren't allowed to be a Bluetooth "transmitter"). The hotspot + QR route gives the same feeling: no internet, phones side by side. Real Bluetooth or Nearby can come later via a native shell (Capacitor) around the same code, without rewriting the games.

## 2. Why people keep playing

- **Level and XP**: every round earns XP (more for winning, difficulty and no hints). Levels 1 to 50 with titles (Sleuth, Cracker, Mastermind...).
- **Streaks**: the number of days in a row you've played the daily challenge, with a flame icon. You earn a "streak freeze" with achievements.
- **Achievements**: about 60 badges, spread across games and modes ("First case solved", "Sudoku Expert in under 10 minutes", "Win 10 duels", "Game night with 6 players").
- **Rivals**: every opponent gets their own card with the score between you ("You 7 – 5 Sanne"). That's the engine behind "just one more round".
- **Profiles on one device**: handy for families. Each profile has an avatar and colour, plus a family leaderboard.
- **Weekly theme**: three bonus tasks every week (seed per week), for example "Win 2 games on Hard". Built: home screen, daily screen, +60 XP per task.
- **Shareable results**: a neat card (image) or text with an emoji grid, just like Wordle.

## 3. Games (current plus new)

**Logic**: Murderdoku ★, Sudoku, Binairo, Nonogram, Codebreaker, Lights Out, *Transit* (new: draw metro lines, get every passenger home), *Kakuro*
**Puzzle**: Double Up, Block Fit, Gem Swap, Minesweeper, Sliding Puzzle, Memory, *Merge* (slide and merge numbered orbs)
**Word**: Word Hunt, Hangman, *Letter Lock* (crack a five-letter word in six tries), Word Search, *Word Duel* (new: the same letters, who makes the most words in 60 seconds), *Draw & Guess* (one draws, the others guess), *Word Spies* (team word game with one-word hints)
**Arcade**: Snake, Tower Stack, Sky Hopper, Brick Breaker, Table Tennis (1 or 2 players), Sequence, Reflex, *Reaction Duel* (new: 2 to 4 players on one screen), *Hoops*, *Darts*, *Blaster Duel* (shots fly from one phone to the other), *Scrap Climb* (new: climb a junk tower with a plunger on a stick)
**Board**: Tic-Tac-Toe, Four in a Row, Reversi, Dots and Boxes, *Sea Battle* (new, ideal for Nearby), *Pool*, *Checkers* (international 10×10 and English 8×8), *Mancala*, *Dice Five* (dice game for 1 to 6 players)
**Card**: Solitaire, *Crazy Eights* (new, 2 to 4 players, ideal for Nearby)
**Party** (new): *Murderdoku race* (same case, who solves it first), *Quiz* (offline question bank), *Who am I?* (phone on your forehead, tilt to answer)

Each game declares which modes it supports; the home screen and the lobby show this automatically.

## 4. Architecture (modular, adding a game = one file)

```
js/core/      i18n · registry · store · utils · dom · feedback · modal · context · loader
              rng (seeded) · profile · progress (XP, streak, achievements) · duel (codes) · net (transports) · qr
js/shell/     state · chrome · home · view · settings · main · lobby · profile-screen · daily
js/games/     registry.js (the only list) + one file per game
tools/        new-game.mjs (scaffold) · check.mjs (contract and determinism test)
sw.js         precache from registry.js, stale-while-revalidate
```

**Languages**: English by default, Dutch selectable in Settings. All UI text is written as `App.T('English', 'Nederlands')` (`js/core/i18n.js`).

**The game contract is extended with:**
- `modes: ['solo','daily','duel','local','nearby']`
- `score: { unit: 'time'|'points'|'moves', better: 'min'|'max' }`: with this, duels, records and leaderboards work automatically for every game
- `ctx.rng`: all randomness goes through a seeded generator. The same seed gives the same puzzle, and that's what the daily challenge and the duels run on
- `ctx.finish({ win, score })`: one call, and the shell handles XP, records, achievements, the duel result and the end screen
- **Board games** only supply their rules (`init`, `moves`, `apply`, `winner`, optionally `ai`). One shared engine plays them against the computer, taking turns on one device or via Nearby/Online. A new board game gets every multiplayer mode for free.

**Transports** (`core/net`) share one interface (`send`, `onMessage`), with three implementations: local (same device), WebRTC via QR (Nearby) and later WebSocket (Online). Games don't know which transport they use.

**Duel code**: `SPK-<game>-<level>-<seed>-<score>-<name>` in base32 with a check digit, as a link `…/#/duel/<code>` or as a QR code. Without a server cheating can't be ruled out. Among friends that's fine; the online leaderboard gets server-side validation.

**Ghost duels**: for arcade games the duel code also carries the challenger's score over time (at most 24 samples). While you play, their "ghost" runs alongside: their score at the same moment, or for puzzles against the clock their finishing time.

## 5. Phases

1. **Phase 1, foundation and solo fun**: all 23 games, seeded rng, daily challenge, profiles, XP, streaks, achievements and duel codes.
2. **Phase 2, together**: Game night, split-screen games, the board game engine, Nearby via QR + WebRTC, and the new games Sea Battle, Crazy Eights and Murderdoku race.
3. **Phase 3, online**: small server (friends, live rounds, worldwide daily challenge leaderboard). Optional: a native shell for Bluetooth and the app stores.
