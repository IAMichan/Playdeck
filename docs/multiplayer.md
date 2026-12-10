# Playing together

Playdeck has eight ways to play with other people. Most of them need no code in the game at all.

| Way | Where | How it works | Server? |
|---|---|---|---|
| **Together on one device** | `players: { min, max }` in the contract | Taking turns or split screen; the players are in `ctx.players` | No |
| **Game night** | `js/shell/party.js`, `#/party` | 2 to 8 players play a series of rounds on one device: games with players are played together, games with a score in turn with the same seed. 3/2/1 points per round and a podium | No |
| **Tournaments** | `js/shell/tournament.js`, `#/tournament` | 3 to 16 players on one device: knockout with byes, round robin, or mixed (a different game each round). Matches are played in the app (the result comes from `ctx.finish`: `winner`, `ranking` or `points`; score games as a race with the same seed) or in real life and entered by hand. Saved on the device; a podium and share image at the end. Across devices is future work | No |
| **Duels** | `js/core/duel.js`, `#/duel/<code>` | Play a round, share a link or QR code; the other person gets exactly the same puzzle (same seed and options) and sees who wins. Arcade games carry a "ghost" (the challenger's score over time) | No |
| **Nearby** | `js/core/net.js`, `js/shell/lobby.js`, `#/nearby` | 2 to 6 devices connect directly over WebRTC, paired by scanning QR codes. Works over Wi-Fi or a phone's hotspot without internet | No |
| **Online** | `js/core/online.js`, `js/core/room.js`, `#/online`, `#/join/<code>` | Rooms on the Playdeck server with a room code, a share link and a Join QR code; friends and leaderboards | Yes |
| **At your pace** | `js/shell/turns.js`, `#/turns` | Turn-based games against a friend where each player moves whenever it suits them, with a push notification when it's your turn | Yes |
| **Via AirDrop** (option, off by default) | `js/shell/relay.js`, `#/relay` | Board games without any network: after every move the player sends a link (AirDrop, Quick Share or a QR code) that holds the whole game | No |

What a game gets automatically:

- **Games with a `score`**: duels, leaderboards, and a 2–6 player **race** over Nearby and Online (the same puzzle at the
  same time, live standings and a rematch).
- **Board games** (`App.registerBoardGame`): playing against the computer, together on one device, 2–6 player Nearby and
  Online via `ctx.room`, and At your pace. See [game-contract.md](game-contract.md#board-games).
- **Custom real-time games** (hidden roles, simultaneous play): use `ctx.multiplayer()` below.

## The room engine (2 to 6 devices, Online and Offline)

Every multiplayer game in Playdeck shares one room engine ([`js/core/room.js`](../js/core/room.js)) that works
identically over **Offline Nearby** (a star of WebRTC data channels paired by QR code, no internet required) and
**Online** (room codes, shareable `#/join/<code>` links, and scannable Join QR codes via the `sk_party_*` functions in
[`server/schema.sql`](../server/schema.sql)).

Transports share one interface, `{ send(obj), onMessage(fn), onClose(fn), close(), peer }`, with three
implementations: `App.net.loopback()` (two linked transports on one device, used in tests), `App.net.webrtc` (Nearby)
and `App.online.room()` (Online). Games never know which one they use.

### Custom real-time and hidden-role games

Scaffold with `npm run new-game` (pick the 2–6 players kind) or `node tools/new-game.mjs my-game "My Game" logic --multiplayer`, declare
`multiplayer: { min: 2, max: 6, devicesOnly: true }`, and drop `ctx.multiplayer({...})` into `mount(root, ctx)`:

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

[`js/games/escape-room.js`](../js/games/escape-room.js) is a full real-world example of `ctx.multiplayer()` with 2–6
players, secret roles, and real-time state sync.

**Fast real-time games: Nearby only.** Online rooms pass every message through the database, which is fine for a move
every few seconds but not for a game that sends several messages a second. Such a game declares
`multiplayer: { min, max, nearbyOnly: true }`: the room screen then only offers Nearby, `#/online/<id>` sends players
to `#/nearby/<id>`, the Online game list leaves it out and `App.netRange(game).nearbyOnly` is `true`.
[`js/games/inkland.js`](../js/games/inkland.js) shows the pattern for an arena game in lockstep: the host runs the
clock and sends each tick's turns (`{ t: 'k', n, i }`), every device runs the same deterministic simulation from the
round's seed, a hash every 20 ticks catches a device that drifted, and that device asks the host for the full state.

### Room API

The same object over Nearby, Online, legacy 2-player transports and the in-memory loopback:

| Member | What |
|---|---|
| `room.via` | `'nearby'`, `'online'` or `'loopback'` |
| `room.host`, `room.seat`, `room.me` | `true` on seat 0; this device's seat index; the local player |
| `room.players` | `[{ seat, id, name, avatar, color, seatColor, host, local, remote, connected }]` |
| `room.seed`, `room.options`, `room.code` | Shared round seed, shared host options, 4-digit room code (Online) or `null` |
| `room.started`, `room.closed`, `room.status` | State; status is `'ok'`, `'reconnecting'` or `'closed'` |
| `room.send(msg)` | Broadcast to all other players (one hop online, relayed by the host nearby) |
| `room.sendToHost(msg)` | Send directly to seat 0 (no-op on the host) |
| `room.sendTo(seat, msg)` | Private message to one seat (server RLS online, direct channel nearby) |
| `room.onMessage(fn)` | `fn(msg, fromSeat, meta)`, `meta.kind` is `'broadcast'`, `'host'` or `'private'` |
| `room.onPlayers`, `onLobby`, `onStart`, `onBack`, `onLeave`, `onClose`, `onStatus`, `onRematch` | Events |
| `room.setOptions(opts)`, `room.start(extra?)`, `room.kick(seat)`, `room.returnToLobby()` | Host only |
| `room.rematch(seed?, data?)` | Request another round (simultaneous clicks are resolved by a tiebreak) |
| `room.close()` | Leave or close cleanly |
| `room.tv` | `true` when the host is a big screen that holds no seat: the players are the phones, seats 0..N-1 |
| `room.spectator`, `room.spectators`, `room.spectatorsAllowed` | This device only watches (seat `-1`); how many watch; host: `room.setSpectatorsAllowed(bool)` |
| `room.setSnapshot(fn)` | Host: `fn()` returns JSON state a spectator who joins mid-round gets as `startInfo.snapshot` |
| `room.sendSocial(d)`, `room.onSocial(fn)`, `room.onSpectators(fn)` | Reactions and the spectator count (below); games never see these |

## Reactions

Every Nearby and Online room, and every game played over a room or a 2-player connection, has a **React** button
(`js/core/social.js`): eight emoji and eight short phrases ("Good move!", "Oops", "Your turn", "GG", "Hurry up"…), in
both languages. There is no free text, so there is nothing to moderate. A reaction floats up next to the sender's seat
(any element with `data-seat="N"`, such as the board game chips and the lobby roster; otherwise near the top) and is
read out through an `aria-live` region.

- **On the wire** a reaction is `{ k: 'rx', id }` in the room envelope `{ _r: 1, t: 'sx' }`, or `{ _sx: 1, d }` on a
  legacy 2-player transport (`js/core/net.js`). The room engine and the transport take these out before
  `room.onMessage` / `net.onMessage`, so games never see them.
- **Strict checks**: only known ids pass (`App.social.check`); anything else is dropped. The sender may react once a
  second and five times in ten seconds; every receiver also drops more than six per ten seconds from one sender, so a
  modified client cannot flood the room.
- **Mute** in the room menu (the ⋯ button next to React): per device (`social:mute`), reactions are then neither shown
  nor read out.
- **At your pace** has no reactions: the server only stores moves, there is no live channel to carry them.

## Spectators

Extra devices can join a Nearby or Online room to **watch**: they get no seat, receive what the players see and cannot
act (`room.send`, `sendToHost`, `sendTo` and `rematch` do nothing on a spectator). The number of seats does not change.

- **Online**: on the Online screen, enter the room code and tap **Watch** (`#/watch/<code>`). The spectator joins the
  party room like a player and says so in its hello; the host's device keeps it out of the roster. Private messages
  (`room.sendTo`) carry the server's `to_id`, so a spectator never receives another player's hidden information.
- **Nearby**: the host taps **Add a spectator** (room menu or lobby) and shows a spectator code; the spectator scans it
  with the normal **Join** and shows its reply code, like a player.
- **Joining late** works: a spectator who joins mid-round gets the round's start plus `startInfo.snapshot` from the
  host's `room.setSnapshot(fn)`. Board games (`js/core/turnbased.js`) send the seed and the moves so far, so the
  spectator sees the board as it is and every move after it. Races show live standings. Other room games show the
  players and their reactions.
- **The host decides**: a switch in the room menu (remembered per device as `social:nospec`) turns spectators off;
  current spectators are then sent away with the reason `'nospec'`. Players see how many watch (👀 N).
- **Server**: nothing new is needed to watch. `sk_party_remove` (migration `2026-12-party-spectators.sql`) lets the host
  end a removed player's or a refused spectator's membership, so the server stops passing them messages.

## Big screen (TV mode)

`#/tv` turns a laptop or a TV browser into the shared board: it hosts the room but holds **no seat** (`room.tv`), and
the phones join by scanning its QR code (Online) or pairing one by one (Nearby). The big screen shows the room code,
the QR code, the players, the scores and the reactions in large type, and never anything private. Every game page with
a supported game also has **Show on big screen**. `js/shell/tv.js` loads on first use (stand-ins at the end of
`js/shell/lobby.js`).

- **Board games**: the board, large and read-only (`turnbased.js` kind `'watch'`); the phones play.
- **Games with a score**: everyone plays the race on their phone, the big screen shows live standings.
- **Games with a `tv` contract** have their own layout: the big screen runs the round, each phone gets its private view.
  Quiz (questions on the TV, answers on the phones), Imposter (each phone shows its own secret, voting on the phones),
  Explain It (only the explainer's phone shows the words, the TV keeps time and score) and How well do you know each
  other? (the TV asks and reveals, the phones answer and guess in secret).

```js
tv: {
  min: 3, max: 8,
  options: [{ key: 'rounds', label: T('Rounds', 'Rondes'), choices: [['3', '3'], ['5', '5']], def: '3' }],
  screen(stage, room, info, api) { /* the big screen: runs the round, room.send / room.sendTo(seat) */ },
  phone(stage, room, info, api) { /* every phone: room.sendToHost; api.fromScreen(fn) hears only the big screen */ },
},
```

`api`: `options`, `rng` (from the round seed), `timeout`, `interval`, `cleanup` (all stop with the round), `fromScreen(fn)`,
`fromPhone(fn(msg, seat))`, `timer(secs, onEnd)` (a time bar), `board(scores)` (standings), `name(seat)`, `again()` and
`lobby()` (big screen only). The big screen sends as seat `-1`, so a phone can tell its messages from another phone's.

## Nearby without internet

Nearby pairs two devices with two QR codes (offer and answer) and then talks directly over WebRTC data channels on the
same Wi-Fi network or one phone's hotspot (the hotspot itself does not need internet). When the device is online, the
public STUN server `stun.l.google.com` is used to find network addresses; offline, only local addresses are used.
Nothing about the game passes through a server.

Browsers cannot act as a Bluetooth peripheral, so there is no Bluetooth mode.

## Via AirDrop (no network at all)

An option, off by default: Settings → **Take turns via AirDrop**. Board games that support At your pace (deterministic
rules, small moves) then get a **Via AirDrop or Quick Share** button. After every move the player sends a link with
the share sheet (`navigator.share`, only the URL, so it opens straight in the browser on the other side). AirDrop and
Quick Share talk directly between devices over Bluetooth and peer-to-peer Wi-Fi, so this also works on a plane with
Wi-Fi and Bluetooth on and no network. A QR code is the fallback between an iPhone and an Android phone without
Quick Share–AirDrop support.

The link (`#/relay/B1.<base64url JSON>.<checksum>`) holds the whole game: a random game id, seed, options, players
and every move; the board game engine replays it (mode `relay`). A device remembers which seats it plays per game id
(`relay:games`); a device without a seat takes the seat whose turn it is, and a device that opens its own link again
is told to wait (with a way to play that seat anyway when one device is passed around). A received link opens in the
browser, not in an installed web app, so the app has to be cached in the browser once before going offline.

## At your pace

A two-player board game stored on the server. Each player moves whenever it suits them; the moves are replayed from the
seed by the board game engine, so rules must be deterministic and moves small and JSON-serializable (at most 2 kB).
The server only stores moves and guards whose turn it is and the order of the moves; the game rules run in the app.

Notifications arrive in the app (home screen, toast, app badge), as a system notification while Playdeck is open in the
background, and as a real Web Push notification when the app is closed, also on iPhone (Playdeck on the Home Screen,
iOS 16.4 or newer).

A move made without a connection waits in an outbox (localStorage, with a copy in IndexedDB for the service worker).
Where the browser has Background Sync (Chrome, Edge, Android) the service worker sends it as soon as there is a
connection again, also with the app closed. Elsewhere the app sends it on the next start.

Server side: tables, functions, push and Realtime are described in [server/README.md](../server/README.md).

## Testing multiplayer

- `tests/multiplayer.spec.mjs` and `tests/room-multiplayer.spec.mjs` connect two or more browser contexts over real
  WebRTC (tagged `@chromium-only`: WebRTC between two contexts is only tested in Chromium).
- `tests/async.spec.mjs` simulates the At your pace server (tagged `@local`, skipped against the live site).
- `App.net.loopback()` gives two linked transports on one page for unit-style tests.
- `tests/social-play.spec.mjs` covers reactions (arrival and rate limit), a spectator who sees moves but cannot move,
  and the big screen with phones (`@chromium-only`, with a fake Online server).

See [testing.md](testing.md) for how to run them.
