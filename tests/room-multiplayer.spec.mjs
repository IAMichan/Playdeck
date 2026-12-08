import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros } from './helpers.mjs';

/* Comprehensive verification of Playdeck's unified 2–6 player Online & Offline (Nearby) room engine
   and drop-in ctx.multiplayer() component. */

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'apikey, authorization, content-type',
  'access-control-allow-methods': 'POST, GET, OPTIONS',
};

/** In-memory simulation of Infaris Auth + sk_party_* & sk_room_* RPCs (matching server/schema.sql). */
function fakeOnlineServer() {
  const parties = {};
  const rooms = {};
  const msgs = [];
  let mid = 0;
  let uid = 0;

  return async function attach(context) {
    const me = 'player-' + ++uid;
    const user = 'user-' + uid;
    const players = {};
    await context.route('https://hosting-api.infaris.com/auth/v1/**', (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      if (url.pathname.endsWith('/challenge')) {
        return route.fulfill({ headers: CORS, json: { algorithm: 'SHA-256', challenge: 'x', maxnumber: 1, salt: 's', signature: 'sig' } });
      }
      return route.fulfill({
        headers: CORS,
        json: { access_token: 'tok-' + uid, refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 900, user: { id: user, is_anonymous: true } },
      });
    });
    await context.route(/\/rest\/v1\/rpc\//, (route) => {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      const fn = new URL(req.url()).pathname.split('/').pop();
      const a = req.postDataJSON() || {};
      const json = (body, status = 200) => route.fulfill({ status, headers: CORS, json: body });

      if (fn === 'sk_register') {
        players[me] = { name: a.p_name || 'Player', avatar: a.p_avatar || '🦊' };
        return json({ id: me, secret: 's-' + uid, friend_code: 'F' + uid });
      }
      if (fn === 'sk_party_create') {
        const code = String(2000 + Object.keys(parties).length);
        const room = 'party-' + code;
        parties[code] = {
          room, code, game: a.p_game, seed: a.p_seed || 42, options: a.p_options || {},
          host: me, hostName: (players[me] && players[me].name) || 'Host', hostAvatar: (players[me] && players[me].avatar) || '🦊',
          members: new Set([me]), status: 'open',
        };
        return json({ room, code, game: a.p_game, seed: parties[code].seed, options: parties[code].options, host: true, me, after: mid });
      }
      if (fn === 'sk_party_join') {
        const r = parties[a.p_code];
        if (!r || r.status !== 'open') return json({ message: 'room not found' }, 400);
        r.members.add(me);
        return json({
          room: r.room, code: a.p_code, game: r.game, seed: r.seed, options: r.options,
          host: false, me, hostId: r.host, hostName: r.hostName, hostAvatar: r.hostAvatar, after: mid,
        });
      }
      if (fn === 'sk_party_send') {
        msgs.push({ id: ++mid, room: a.p_room, sender: me, to: a.p_to || null, body: a.p_body });
        return json(mid);
      }
      if (fn === 'sk_party_poll') {
        const out = msgs
          .filter((m) => m.room === a.p_room && m.id > a.p_after && m.sender !== me && (!m.to || m.to === me))
          .map((m) => ({ id: m.id, sender: m.sender, body: m.body, status: 'open' }));
        return json(out);
      }
      if (fn === 'sk_room_create') {
        const code = String(3000 + Object.keys(rooms).length);
        const room = 'room-' + code;
        rooms[code] = { room, code, game: a.p_game, seed: a.p_seed || 7, options: a.p_options || {}, host: me, status: 'open' };
        return json({ room, code, game: a.p_game, seed: rooms[code].seed, options: rooms[code].options, host: true });
      }
      if (fn === 'sk_room_join') {
        const r = rooms[a.p_code];
        if (!r || r.status !== 'open') return json({ message: 'room not found' }, 400);
        r.status = 'playing';
        return json({ room: r.room, code: a.p_code, game: r.game, seed: r.seed, options: r.options, host: false, peer: 'Host', avatar: '🦊' });
      }
      return json(null);
    });
  };
}

/** Registers a tiny drop-in multiplayer test game inside a page using ctx.multiplayer(). */
async function registerMiniGame(page) {
  await page.evaluate(() => {
    if (App.byId['mini-mp']) return;
    const T = App.T;
    window.__miniState = { rounds: 0, inbox: [], left: [], room: null, mp: null };
    App.register({
      id: 'mini-mp',
      name: T('Mini Party', 'Mini Feest'),
      cat: 'arcade',
      by: 'test',
      added: '2026-12-08',
      desc: T('Drop-in multiplayer test game.', 'Instap-multiplayer testspel.'),
      icon: '<circle cx="12" cy="12" r="8"/>',
      online: true,
      setup: true,
      surprise: false,
      multiplayer: { min: 2, max: 6, devicesOnly: true },
      mount(root, ctx) {
        const { h, put } = ctx;
        let offMsg = null;
        let offLeave = null;
        const mp = ctx.multiplayer({
          min: 2,
          max: 6,
          options: [{ key: 'mode', label: 'Mode', choices: [['fast', 'Fast'], ['slow', 'Slow']], def: 'fast' }],
          beforeStart(room) {
            return {
              seed: 12345 + window.__miniState.rounds,
              options: { mode: ctx.setting('mode', 'fast') },
              privateFor: (seat) => ({ secret: 'S' + seat }),
            };
          },
          onStart(room, stage, info) {
            if (offMsg) offMsg();
            if (offLeave) offLeave();
            window.__miniState.rounds++;
            window.__miniState.room = room;
            window.__miniState.lastInfo = { seat: room.seat, count: room.players.length, secret: info.private && info.private.secret, mode: info.options && info.options.mode };
            const log = h('div', { class: 'mini-log' });
            const render = () => {
              put(stage,
                h('div', { class: 'mini-head' }, `Seat ${room.seat} · ${room.players.length} players · ${info.private ? info.private.secret : ''}`),
                h('button', { class: 'btn mini-bcast', onclick: () => room.send({ k: 'hi', from: room.seat }) }, 'Broadcast'),
                h('button', { class: 'btn mini-host', onclick: () => room.sendToHost({ k: 'toHost', from: room.seat }) }, 'To host'),
                h('button', { class: 'btn mini-priv', onclick: () => room.sendTo(room.seat === 0 ? 1 : 0, { k: 'priv', from: room.seat }) }, 'Private'),
                room.host ? h('button', { class: 'btn mini-back', onclick: () => mp.showLobby() }, 'Back to lobby') : null,
                log);
            };
            offMsg = room.onMessage((m, fromSeat, meta) => {
              window.__miniState.inbox.push({ m, fromSeat, kind: meta && meta.kind });
              log.textContent = JSON.stringify(window.__miniState.inbox);
            });
            offLeave = room.onLeave((p) => {
              window.__miniState.left.push(p.name);
            });
            render();
          },
          onStop() {
            if (offMsg) { offMsg(); offMsg = null; }
            if (offLeave) { offLeave(); offLeave = null; }
          },
        });
        window.__miniState.mp = mp;
      },
    });
  });
}

test('App.room.loopback(6) and parseJoinCode handle 6 players, routing, returnToLobby and rematch tiebreak', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');

  const result = await page.evaluate(async () => {
    const parsed = {
      offer: App.room.parseJoinCode('SPKO2:abc'),
      answer: App.room.parseJoinCode('SPKA2:xyz'),
      url: App.room.parseJoinCode('https://playdeck.infaris.app/#/join/4821'),
      digits: App.room.parseJoinCode('48 21'),
      junk: App.room.parseJoinCode('hello world'),
    };

    const rooms = App.room.loopback(6);
    const inbox = rooms.map(() => []);
    const starts = rooms.map(() => null);
    const backs = rooms.map(() => 0);
    const rematches = rooms.map(() => []);
    const leaves = rooms.map(() => []);

    rooms.forEach((r, i) => {
      r.onMessage((m, from, meta) => inbox[i].push({ m, from, kind: meta && meta.kind }));
      r.onStart((info) => { starts[i] = info; });
      r.onBack(() => { backs[i]++; });
      r.onRematch((info) => rematches[i].push(info.seed));
      r.onLeave((p) => leaves[i].push(p.seat));
    });

    const flush = () => new Promise((r) => setTimeout(r, 15));
    await flush();
    rooms[0].start({ seed: 999, options: { level: 'hard' }, privateFor: (seat) => ({ card: 'C' + seat }) });
    await flush();
    // Broadcast from guest 3 -> everyone else (0,1,2,4,5) receives it
    rooms[3].send({ t: 'ping', v: 3 });
    // Private from host -> guest 4 only
    rooms[0].sendTo(4, { t: 'secret', v: 'only4' });
    // Private from guest 2 -> guest 5 only (relayed through host)
    rooms[2].sendTo(5, { t: 'whisper', v: '2to5' });
    // sendToHost from guest 1 -> host only
    rooms[1].sendToHost({ t: 'act', v: '1to0' });
    // Simultaneous rematch tiebreak: lowest seed wins across all 6 devices
    rooms[0].rematch(500);
    rooms[2].rematch(120);
    await flush();
    // Return to lobby without disconnecting
    rooms[0].returnToLobby();
    await flush();
    // Guest 5 disconnects
    rooms[5].close();
    await flush();

    const out = {
      parsed,
      counts: rooms.map((r) => r.players.length),
      seats: rooms.map((r) => r.seat),
      cards: starts.map((s) => s && s.private && s.private.card),
      inbox,
      backs,
      finalRematchSeeds: rematches.map((arr) => arr[arr.length - 1]),
      hostSawLeave: leaves[0],
    };
    rooms.forEach((r) => r.close());
    return out;
  });

  expect(result.parsed.offer).toEqual({ kind: 'nearby-offer', code: 'SPKO2:abc' });
  expect(result.parsed.answer).toEqual({ kind: 'nearby-answer', code: 'SPKA2:xyz' });
  expect(result.parsed.url).toEqual({ kind: 'online-code', code: '4821' });
  expect(result.parsed.digits).toEqual({ kind: 'online-code', code: '4821' });
  expect(result.parsed.junk).toBeNull();

  expect(result.seats).toEqual([0, 1, 2, 3, 4, 5]);
  expect(result.cards).toEqual(['C0', 'C1', 'C2', 'C3', 'C4', 'C5']);
  // Broadcast from seat 3 reached seats 0,1,2,4,5 (not 3)
  for (const s of [0, 1, 2, 4, 5]) {
    expect(result.inbox[s].some((x) => x.m.t === 'ping' && x.from === 3)).toBe(true);
  }
  expect(result.inbox[3].some((x) => x.m.t === 'ping')).toBe(false);
  // Private host -> seat 4 only
  expect(result.inbox[4].some((x) => x.m.t === 'secret' && x.from === 0)).toBe(true);
  expect(result.inbox[1].some((x) => x.m.t === 'secret')).toBe(false);
  // Private guest 2 -> guest 5 only
  expect(result.inbox[5].some((x) => x.m.t === 'whisper' && x.from === 2)).toBe(true);
  expect(result.inbox[0].some((x) => x.m.t === 'whisper')).toBe(false);
  // sendToHost guest 1 -> host only
  expect(result.inbox[0].some((x) => x.m.t === 'act' && x.from === 1)).toBe(true);
  expect(result.inbox[2].some((x) => x.m.t === 'act')).toBe(false);
  // Rematch tiebreak: all 6 converge on lowest seed 120
  expect(result.finalRematchSeeds).toEqual([120, 120, 120, 120, 120, 120]);
  // Return to lobby reached all 6
  expect(result.backs).toEqual([1, 1, 1, 1, 1, 1]);
  // Leave observed by host
  expect(result.hostSawLeave).toEqual([5]);
  expect(errors).toEqual([]);
});

test.describe('6-player Online & drop-in ctx.multiplayer() @chromium-only', () => {
  test.use({ serviceWorkers: 'block' });
  test.skip(({ browserName }) => browserName !== 'chromium', '6 concurrent browser contexts: Chromium only');

  test('6 players join a drop-in ctx.multiplayer() game online, 7th is rejected, play 2 rounds via lobby', async ({ browser }) => {
    const attach = fakeOnlineServer();
    const names = ['Anna', 'Bram', 'Cleo', 'Daan', 'Eva', 'Finn', 'Gert'];
    const devs = [];

    for (const n of names) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await attach(context);
      const page = await context.newPage();
      const errors = watchErrors(page);
      await skipIntros(page);
      await page.goto('./');
      await page.evaluate((name) => App.profile.update(App.profile.active().id, { name }), n);
      await registerMiniGame(page);
      devs.push({ name: n, context, page, errors });
    }

    const [host, g1, g2, g3, g4, g5, extra] = devs;

    // Verify the brand-new drop-in game automatically shows up in #/online and #/nearby
    await host.page.goto('./#/online');
    await expect(host.page.locator('.grid .card', { hasText: 'Mini Party' })).toBeVisible();
    await host.page.goto('./#/nearby');
    await expect(host.page.locator('.grid .card', { hasText: 'Mini Party' })).toBeVisible();

    // Host opens the game and starts an Online room
    await host.page.goto('./#/mini-mp');
    await host.page.getByRole('button', { name: 'Online' }).click();
    await expect(host.page.locator('.room-code b')).toHaveText(/^\d{4}$/, { timeout: 10_000 });
    const code = (await host.page.locator('.room-code b').textContent()).trim();

    // Toggle the Online Join QR code to verify it renders an SVG QR
    await host.page.getByRole('button', { name: /QR code/i }).click();
    await expect(host.page.locator('.rm-join-qr svg')).toBeVisible();

    // Guest 1 joins via the game's room code input
    await g1.page.goto('./#/mini-mp');
    await g1.page.getByLabel('Room code').fill(code);
    await g1.page.getByRole('button', { name: 'Join' }).click();

    // Guest 2 joins via the shareable #/join/<code> deep link
    await g2.page.goto('./#/join/' + code);

    // Guest 3 joins via the #/online hub code input
    await g3.page.goto('./#/online');
    await g3.page.getByLabel('Room code').fill(code);
    await g3.page.getByRole('button', { name: 'Join' }).click();

    // Guests 4 & 5 join via #/join/<code>
    await g4.page.goto('./#/join/' + code);
    await g5.page.goto('./#/join/' + code);

    // All 6 devices see 6 of 6 players in the lobby
    await expect(host.page.getByText('Players (6 of 6)')).toBeVisible({ timeout: 15_000 });
    for (const g of [g1, g2, g3, g4, g5]) {
      await expect(g.page.locator('.rm-pl')).toHaveCount(6, { timeout: 15_000 });
    }

    // 7th player tries to join: rejected cleanly (room is full)
    await extra.page.goto('./#/mini-mp');
    await extra.page.getByLabel('Room code').fill(code);
    await extra.page.getByRole('button', { name: 'Join' }).click();
    await expect(extra.page.locator('.toast')).toContainText(/full|already started/i, { timeout: 10_000 });

    // Host starts round 1; all 6 devices receive unique seats 0..5 and matching per-seat secrets
    await host.page.getByRole('button', { name: 'Start game' }).click();
    const bySeat = [];
    for (const d of [host, g1, g2, g3, g4, g5]) {
      await expect(d.page.locator('.mini-head')).toContainText('6 players', { timeout: 15_000 });
      const info = await d.page.evaluate(() => window.__miniState.lastInfo);
      expect(info.secret).toBe('S' + info.seat);
      bySeat[info.seat] = d;
    }
    expect(bySeat.map((d) => !!d)).toEqual([true, true, true, true, true, true]);
    expect(bySeat[0]).toBe(host);

    // Seat 3 broadcasts -> host (seat 0) and seat 5 both receive it
    await bySeat[3].page.locator('.mini-bcast').click();
    await expect.poll(() => host.page.evaluate(() => window.__miniState.inbox.some((x) => x.m.k === 'hi' && x.fromSeat === 3)), { timeout: 10_000 }).toBe(true);
    await expect.poll(() => bySeat[5].page.evaluate(() => window.__miniState.inbox.some((x) => x.m.k === 'hi' && x.fromSeat === 3)), { timeout: 10_000 }).toBe(true);

    // Host sends private message to seat 1 -> seat 1 gets it, seat 2 does not
    await host.page.locator('.mini-priv').click();
    await expect.poll(() => bySeat[1].page.evaluate(() => window.__miniState.inbox.some((x) => x.m.k === 'priv' && x.fromSeat === 0)), { timeout: 10_000 }).toBe(true);
    const s2GotPriv = await bySeat[2].page.evaluate(() => window.__miniState.inbox.some((x) => x.m.k === 'priv'));
    expect(s2GotPriv).toBe(false);

    // Seat 4 sends to host
    await bySeat[4].page.locator('.mini-host').click();
    await expect.poll(() => host.page.evaluate(() => window.__miniState.inbox.some((x) => x.m.k === 'toHost' && x.fromSeat === 4)), { timeout: 10_000 }).toBe(true);

    // Seat 5 leaves mid-game -> host sees onLeave(bySeat[5].name)
    const leaverName = bySeat[5].name;
    await bySeat[5].page.goto('./#/');
    await expect.poll(() => host.page.evaluate((nm) => window.__miniState.left.includes(nm), leaverName), { timeout: 10_000 }).toBe(true);

    // Host returns everyone to lobby without reconnecting and starts round 2 with the remaining 5 players
    await host.page.locator('.mini-back').click();
    await expect(host.page.getByText('Players (5 of 6)')).toBeVisible({ timeout: 10_000 });
    for (let i = 1; i < 5; i++) {
      await expect(bySeat[i].page.getByText(/Waiting for Anna to start/)).toBeVisible({ timeout: 10_000 });
    }
    await host.page.getByRole('button', { name: 'Start game' }).click();
    for (let i = 0; i < 5; i++) {
      await expect(bySeat[i].page.locator('.mini-head')).toContainText('5 players', { timeout: 15_000 });
    }

    for (const d of devs) {
      expect(d.errors).toEqual([]);
      await d.context.close();
    }
  });
});

test.describe('6-player Offline Nearby (WebRTC star, no internet) @local @chromium-only', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'WebRTC between 6 contexts: Chromium only');

  async function offlineDev(browser, name) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false }));
    const page = await context.newPage();
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./');
    await page.evaluate((n) => {
      App.profile.update(App.profile.active().id, { name: n });
      const svg = App.qr.svg;
      App.qr.svg = (t, s) => { window.__qr = t; return svg(t, s); };
      App.qr.scan = () => new Promise((res) => { window.__scan = res; });
    }, name);
    await registerMiniGame(page);
    return { name, context, page, errors };
  }
  const qr = (p) => p.evaluate(() => window.__qr || '');

  async function pairNearby(host, guest, testWrongQr = false) {
    await host.page.evaluate(() => { window.__qr = ''; });
    await host.page.getByRole('button', { name: 'Add a player' }).click();
    await expect.poll(() => qr(host.page)).toMatch(/^SPKO2:/);
    const offer = await qr(host.page);

    await guest.page.goto('./#/mini-mp');
    await guest.page.evaluate(() => { window.__qr = ''; });
    await guest.page.getByRole('button', { name: 'Scan code' }).click();
    await guest.page.evaluate((c) => window.__scan(c), offer);
    await expect.poll(() => qr(guest.page)).toMatch(/^SPKA2:/);
    const answer = await qr(guest.page);

    if (testWrongQr) {
      // Scanning a wrong QR must show a helpful toast without cancelling the active offer
      await host.page.locator('#rm-scan').click();
      await host.page.evaluate(() => window.__scan('not-a-valid-code'));
      await expect(host.page.locator('.toast')).toContainText(/not a Playdeck code|not an answer/i);
      await expect(host.page.locator('#rm-scan')).toBeVisible();
    }

    await host.page.locator('#rm-scan').click();
    await host.page.evaluate((c) => window.__scan(c), answer);
    await expect(guest.page.getByText(/Waiting for Anna to start/)).toBeVisible({ timeout: 20_000 });
  }

  test('6 offline devices connect over Nearby QR star, survive wrong QR & kick, and relay messages', async ({ browser }) => {
    test.setTimeout(90_000);
    const names = ['Anna', 'Bram', 'Cleo', 'Daan', 'Eva', 'Finn'];
    const devs = [];
    for (const n of names) devs.push(await offlineDev(browser, n));
    const [host, ...guests] = devs;

    await host.page.goto('./#/mini-mp');
    await host.page.getByRole('button', { name: 'Nearby' }).click();

    // Pair first guest while also testing wrong-QR recovery
    await pairNearby(host, guests[0], true);
    // Pair remaining 4 guests (total 6 devices!)
    for (let i = 1; i < guests.length; i++) await pairNearby(host, guests[i]);

    await expect(host.page.getByText('Players (6 of 6)')).toBeVisible({ timeout: 15_000 });
    await expect(guests[4].page.locator('.rm-pl')).toHaveCount(6);

    // Kick Finn from lobby, verify count drops to 5, then re-add Finn to confirm 6-player recovery
    await host.page.locator('.rm-pl', { hasText: 'Finn' }).getByRole('button', { name: /Remove/i }).click();
    await expect(host.page.getByText('Players (5 of 6)')).toBeVisible({ timeout: 10_000 });
    await expect(guests[4].page.locator('.toast')).toContainText(/removed/i, { timeout: 10_000 });
    await pairNearby(host, guests[4]);
    await expect(host.page.getByText('Players (6 of 6)')).toBeVisible({ timeout: 15_000 });

    // Start the 6-player offline game
    await host.page.getByRole('button', { name: 'Start game' }).click();
    for (let i = 0; i < 6; i++) {
      await expect(devs[i].page.locator('.mini-head')).toContainText(`Seat ${i} · 6 players · S${i}`, { timeout: 15_000 });
    }

    // Star relay: guest 2 broadcasts -> host AND guest 5 receive it offline!
    await guests[1].page.locator('.mini-bcast').click();
    await expect.poll(() => host.page.evaluate(() => window.__miniState.inbox.some((x) => x.m.k === 'hi' && x.fromSeat === 2))).toBe(true);
    await expect.poll(() => guests[4].page.evaluate(() => window.__miniState.inbox.some((x) => x.m.k === 'hi' && x.fromSeat === 2))).toBe(true);

    // Private message host -> guest 1 only
    await host.page.locator('.mini-priv').click();
    await expect.poll(() => guests[0].page.evaluate(() => window.__miniState.inbox.some((x) => x.m.k === 'priv' && x.fromSeat === 0))).toBe(true);
    expect(await guests[3].page.evaluate(() => window.__miniState.inbox.some((x) => x.m.k === 'priv'))).toBe(false);

    for (const d of devs) {
      expect(d.errors).toEqual([]);
      await d.context.close();
    }
  });
});

test.describe('4-player Board Game & 3-player Race (Online & Offline) @local @chromium-only', () => {
  test.use({ serviceWorkers: 'block' });
  test.skip(({ browserName }) => browserName !== 'chromium', 'Multi-context WebRTC & Online rooms: Chromium only');

  test('4 players play Dots and Boxes online with synced turns across all 4 seats', async ({ browser }) => {
    const attach = fakeOnlineServer();
    const names = ['Anna', 'Bram', 'Cleo', 'Daan'];
    const devs = [];
    for (const n of names) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await attach(context);
      const page = await context.newPage();
      const errors = watchErrors(page);
      await skipIntros(page);
      await page.goto('./');
      await page.evaluate((name) => App.profile.update(App.profile.active().id, { name }), n);
      devs.push({ name: n, context, page, errors });
    }
    const [host, g1, g2, g3] = devs;

    await host.page.goto('./#/online/dots-and-boxes');
    await host.page.getByRole('button', { name: /Create a room/i }).click();
    await expect(host.page.locator('.room-code b')).toHaveText(/^\d{4}$/, { timeout: 10_000 });
    const code = (await host.page.locator('.room-code b').textContent()).trim();

    for (const g of [g1, g2, g3]) await g.page.goto('./#/join/' + code);

    await expect(host.page.getByText('Players (4 of 4)')).toBeVisible({ timeout: 15_000 });
    await host.page.getByRole('button', { name: 'Start game' }).click();

    // All 4 screens open Dots and Boxes with 4 player chips; play 4 turns in actual assigned seat order
    for (const d of devs) {
      await expect(d.page.locator('.tb-player')).toHaveCount(4, { timeout: 15_000 });
    }
    const seatNames = await host.page.locator('.tb-player b').allTextContents();
    const order = seatNames.map((txt) => devs.find((d) => txt.includes(d.name)));
    expect(order.every(Boolean)).toBe(true);

    for (let seat = 0; seat < 4; seat++) {
      await expect(order[seat].page.locator('.tb-player').nth(seat)).toHaveClass(/turn/, { timeout: 10_000 });
      await order[seat].page.locator('.db-hit').nth(seat * 3).click();
      for (const d of devs) {
        await expect(d.page.locator('.db-line.on')).toHaveCount(seat + 1, { timeout: 10_000 });
      }
    }

    for (const d of devs) {
      expect(d.errors).toEqual([]);
      await d.context.close();
    }
  });

  test('3 players play Dots and Boxes offline over Nearby QR star', async ({ browser }) => {
    const names = ['Anna', 'Bram', 'Cleo'];
    const devs = [];
    for (const n of names) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false }));
      const page = await context.newPage();
      const errors = watchErrors(page);
      await skipIntros(page);
      await page.goto('./');
      await page.evaluate((name) => {
        App.profile.update(App.profile.active().id, { name });
        const svg = App.qr.svg;
        App.qr.svg = (t, s) => { window.__qr = t; return svg(t, s); };
        App.qr.scan = () => new Promise((res) => { window.__scan = res; });
      }, n);
      devs.push({ name: n, context, page, errors });
    }
    const [host, g1, g2] = devs;
    const qr = (p) => p.evaluate(() => window.__qr || '');

    await host.page.goto('./#/nearby/dots-and-boxes');
    await host.page.getByRole('button', { name: /I'll host/i }).click();
    for (const g of [g1, g2]) {
      await host.page.evaluate(() => { window.__qr = ''; });
      await host.page.getByRole('button', { name: 'Add a player' }).click();
      await expect.poll(() => qr(host.page)).toMatch(/^SPKO2:/);
      const offer = await qr(host.page);
      await g.page.goto('./#/nearby/dots-and-boxes');
      await g.page.getByRole('button', { name: /I'll join/i }).click();
      await g.page.evaluate((c) => window.__scan(c), offer);
      await expect.poll(() => qr(g.page)).toMatch(/^SPKA2:/);
      const answer = await qr(g.page);
      await host.page.locator('#lb-scan').click();
      await host.page.evaluate((c) => window.__scan(c), answer);
      await expect(g.page.getByText(/Waiting for Anna to start/)).toBeVisible({ timeout: 20_000 });
    }

    await expect(host.page.getByText('Players (3 of 4)')).toBeVisible();
    await host.page.getByRole('button', { name: 'Start game' }).click();
    for (const d of devs) await expect(d.page.locator('.tb-player')).toHaveCount(3, { timeout: 15_000 });

    // Seat 0 -> 1 -> 2 each draw a line, synced to all 3 offline devices
    for (let seat = 0; seat < 3; seat++) {
      await expect(devs[seat].page.locator('.tb-player').nth(seat)).toHaveClass(/turn/, { timeout: 10_000 });
      await devs[seat].page.locator('.db-hit').nth(seat * 3).click();
      for (const d of devs) await expect(d.page.locator('.db-line.on')).toHaveCount(seat + 1, { timeout: 10_000 });
    }

    for (const d of devs) {
      expect(d.errors).toEqual([]);
      await d.context.close();
    }
  });

  test('3 players race a score game online, see live standings, ranked podium and group rematch', async ({ browser }) => {
    const attach = fakeOnlineServer();
    const names = ['Anna', 'Bram', 'Cleo'];
    const devs = [];
    for (const n of names) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await attach(context);
      const page = await context.newPage();
      const errors = watchErrors(page);
      await skipIntros(page);
      await page.goto('./');
      await page.evaluate((name) => {
        App.profile.update(App.profile.active().id, { name });
        // Register a quick deterministic score game so all 3 players can finish with controlled scores
        App.register({
          id: 'quick-race',
          name: 'Quick Race',
          cat: 'arcade',
          by: 'test',
          added: '2026-12-08',
          desc: 'Fast race test.',
          icon: '<circle cx="12" cy="12" r="8"/>',
          score: { unit: 'points', better: 'max' },
          mount(root, ctx) {
            window.__raceCtx = ctx;
            root.append(ctx.h('div', { class: 'qr-seed' }, 'seed:' + ctx.seed));
          },
        });
      }, n);
      devs.push({ name: n, context, page, errors });
    }
    const [host, g1, g2] = devs;

    await host.page.goto('./#/online/quick-race');
    await host.page.getByRole('button', { name: /Create a room/i }).click();
    await expect(host.page.locator('.room-code b')).toHaveText(/^\d{4}$/, { timeout: 10_000 });
    const code = (await host.page.locator('.room-code b').textContent()).trim();
    for (const g of [g1, g2]) await g.page.goto('./#/join/' + code);

    await expect(host.page.getByText('Players (3 of 6)')).toBeVisible({ timeout: 15_000 });
    await host.page.getByRole('button', { name: 'Start game' }).click();

    // All 3 receive the exact same seed
    await expect(host.page.locator('.qr-seed')).toBeVisible({ timeout: 15_000 });
    const seed0 = await host.page.locator('.qr-seed').textContent();
    await expect(g1.page.locator('.qr-seed')).toHaveText(seed0, { timeout: 15_000 });
    await expect(g2.page.locator('.qr-seed')).toHaveText(seed0, { timeout: 15_000 });

    // Anna finishes first (score 80) -> sees waiting modal
    await host.page.evaluate(() => window.__raceCtx.finish({ win: true, score: 80 }));
    await expect(host.page.locator('.modal')).toContainText(/Waiting for/i, { timeout: 10_000 });

    // Bram finishes second (score 120) -> both Anna and Bram wait for Cleo
    await g1.page.evaluate(() => window.__raceCtx.finish({ win: true, score: 120 }));
    await expect(host.page.locator('.modal')).toContainText('Bram', { timeout: 10_000 });

    // Cleo finishes third (score 95) -> everyone sees final podium: Bram #1 (120), Cleo #2 (95), Anna #3 (80)
    await g2.page.evaluate(() => window.__raceCtx.finish({ win: true, score: 95 }));
    await expect(g1.page.locator('.modal h2')).toHaveText('You win the race!', { timeout: 10_000 });
    await expect(host.page.locator('.modal h2')).toContainText('#3', { timeout: 10_000 });
    await expect(g2.page.locator('.modal h2')).toContainText('#2', { timeout: 10_000 });
    await expect(g2.page.locator('.modal')).toContainText('120', { timeout: 10_000 });

    // Group rematch starts round 2 with a new shared seed across all 3 devices
    await g1.page.locator('.modal').getByRole('button', { name: 'Rematch' }).click();
    await expect.poll(() => host.page.locator('.qr-seed').textContent(), { timeout: 10_000 }).not.toBe(seed0);
    const seed1 = await host.page.locator('.qr-seed').textContent();
    await expect(g1.page.locator('.qr-seed')).toHaveText(seed1, { timeout: 10_000 });
    await expect(g2.page.locator('.qr-seed')).toHaveText(seed1, { timeout: 10_000 });

    for (const d of devs) {
      expect(d.errors).toEqual([]);
      await d.context.close();
    }
  });
});
