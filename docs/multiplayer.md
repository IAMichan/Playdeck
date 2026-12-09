# Playing together

Playdeck has seven ways to play with other people. Most of them need no code in the game at all.

| Way | Where | How it works | Server? |
|---|---|---|---|
| **Together on one device** | `players: { min, max }` in the contract | Taking turns or split screen; the players are in `ctx.players` | No |
| **Game night** | `js/shell/party.js`, `#/party` | 2 to 8 players play a series of rounds on one device: games with players are played together, games with a score in turn with the same seed. 3/2/1 points per round and a podium | No |
| **Tournaments** | `js/shell/tournament.js`, `#/tournament` | 3 to 16 players on one device: knockout with byes, round robin, or mixed (a different game each round). Matches are played in the app (the result comes from `ctx.finish`: `winner`, `ranking` or `points`; score games as a race with the same seed) or in real life and entered by hand. Saved on the device; a podium and share image at the end. Across devices is future work | No |
| **Duels** | `js/core/duel.js`, `#/duel/<code>` | Play a round, share a link or QR code; the other person gets exactly the same puzzle (same seed and options) and sees who wins. Arcade games carry a "ghost" (the challenger's score over time) | No |
| **Nearby** | `js/core/net.js`, `js/shell/lobby.js`, `#/nearby` | 2 to 6 devices connect directly over WebRTC, paired by scanning QR codes. Works over Wi-Fi or a phone's hotspot without internet | No |
| **Online** | `js/core/online.js`, `js/core/room.js`, `#/online`, `#/join/<code>` | Rooms on the Playdeck server with a room code, a share link and a Join QR code; friends and leaderboards | Yes |
| **At your pace** | `js/shell/turns.js`, `#/turns` | Turn-based games against a friend where each player moves whenever it suits them, with a push notification when it's your turn | Yes |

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

## Nearby without internet

Nearby pairs two devices with two QR codes (offer and answer) and then talks directly over WebRTC data channels on the
same Wi-Fi network or one phone's hotspot (the hotspot itself does not need internet). When the device is online, the
public STUN server `stun.l.google.com` is used to find network addresses; offline, only local addresses are used.
Nothing about the game passes through a server.

Browsers cannot act as a Bluetooth peripheral, so there is no Bluetooth mode.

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

See [testing.md](testing.md) for how to run them.
