import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros } from './helpers.mjs';

/* Escape room: three devices connect over Nearby (WebRTC with QR codes, the camera replaced as in
   multiplayer.spec.mjs) and play the Cellar to the end. Checks that positions and locks reach everyone in realtime. */
test.describe('Escape room over Nearby @local @chromium-only', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'WebRTC between contexts is only tested in Chromium');

  async function player(browser, name) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false }));
    const page = await context.newPage();
    const errors = watchErrors(page);
    await skipIntros(page);
    await page.goto('./');
    await page.evaluate((n) => {
      App.profile.update(App.profile.active().id, { name: n });
      App.store.set(App.profile.key('g:escape-room:set:sab'), 'off');
      const svg = App.qr.svg;
      App.qr.svg = (t, s) => { window.__qr = t; return svg(t, s); };
      App.qr.scan = () => new Promise((res) => { window.__scan = res; });
    }, name);
    return { page, context, errors };
  }
  const qr = (p) => p.evaluate(() => window.__qr || '');
  const view = (p) => p.evaluate(() => { const v = App.escapeRoom.view(); return v && { D: v.D, seat: v.seat, W: { locks: v.W.locks, rooms: v.W.rooms.length } }; });

  async function connect(host, guest) {
    await host.page.evaluate(() => { window.__qr = ''; });
    await host.page.getByRole('button', { name: 'Add a player' }).click();
    await expect.poll(() => qr(host.page)).toMatch(/^SPKO2:/);
    const offer = await qr(host.page);
    await guest.page.goto('./#/escape-room');
    await guest.page.getByRole('button', { name: 'Scan code' }).click();
    await guest.page.evaluate((c) => window.__scan(c), offer);
    await expect.poll(() => qr(guest.page)).toMatch(/^SPKA2:/);
    const answer = await qr(guest.page);
    await host.page.locator('#er-scan').click();
    await host.page.evaluate((c) => window.__scan(c), answer);
    await expect(guest.page.getByText('Waiting for Anna to start the game')).toBeVisible({ timeout: 20_000 });
  }

  test('three players escape from the Cellar', async ({ browser }) => {
    const A = await player(browser, 'Anna'), B = await player(browser, 'Bram'), C = await player(browser, 'Cleo');
    const all = [A, B, C];
    await A.page.goto('./#/escape-room');
    await A.page.getByRole('button', { name: 'Nearby' }).click();
    await connect(A, B);
    await connect(A, C);
    await expect(A.page.getByText('Crew (3 of 6)')).toBeVisible();
    await expect(C.page.locator('.er-pl')).toHaveCount(3);

    await A.page.getByRole('button', { name: 'Start the escape' }).click();
    for (const p of all) {
      await expect(p.page.locator('.er-card h2')).toHaveText('Crew', { timeout: 20_000 });
      await p.page.getByRole('button', { name: "Let's go" }).click();
      await expect(p.page.locator('.er-tok')).toHaveCount(3);
    }

    // realtime: Bram walks to the storage room, Anna and Cleo see it
    await B.page.locator('.er-hit[data-room="1"]').click();
    for (const p of [A, C]) await expect.poll(async () => (await view(p.page)).D.pos[1]).toBe(1);
    await expect(B.page.locator('.er-rh b')).toHaveText('Storage');

    // lock 1: the safe in the stairwell, opened by Anna with the (generated) code
    const v = await view(A.page);
    const safe = v.W.locks[0];
    await A.page.locator('.er-oh', { hasText: 'Safe' }).click();
    // a wrong code first: costs 30 seconds, everyone sees it
    const wrong = safe.code === '000' ? '111' : '000';
    for (const d of wrong) await A.page.locator('.er-key', { hasText: new RegExp('^' + d + '$') }).click();
    await A.page.locator('.er-key.ok').click();
    await expect(C.page.locator('.er-log')).toContainText('Wrong code');
    for (const d of safe.code) await A.page.locator('.er-key', { hasText: new RegExp('^' + d + '$') }).click();
    await A.page.locator('.er-key.ok').click();
    for (const p of all) await expect.poll(async () => (await view(p.page)).D.sol[0]).toBe(1);

    // lock 2: the fuse box in the boiler room, only the player with the toolkit can switch
    const kitSeat = (await view(A.page)).D.tools.kit, kit = all[kitSeat];
    if ((await view(kit.page)).D.pos[kitSeat] !== 0) {
      await kit.page.locator('.er-hit[data-room="0"]').click();
      await expect(kit.page.locator('.er-rh b')).toHaveText('Stairwell');
    }
    await kit.page.locator('.er-hit[data-room="2"]').click();
    await expect(kit.page.locator('.er-rh b')).toHaveText('Boiler room');
    await kit.page.locator('.er-oh', { hasText: 'Fuse box' }).click();
    const fuse = v.W.locks[1];
    for (let i = 0; i < fuse.target.length; i++) {
      if (!fuse.target[i]) continue;
      await kit.page.locator('.er-sw').nth(i).click();
      await expect(kit.page.locator('.er-sw').nth(i)).toHaveClass(/on/);
    }
    await kit.page.getByRole('button', { name: /Power up/ }).click();
    for (const p of all) await expect.poll(async () => (await view(p.page)).D.sol[1]).toBe(1);

    // the exit: into the wine cellar, the code from the two tags
    await kit.page.locator('.er-hit[data-room="3"]').click();
    await expect(kit.page.locator('.er-rh b')).toHaveText('Wine cellar');
    await kit.page.locator('.er-oh', { hasText: 'Exit door' }).click();
    for (const d of v.W.locks[2].code) await kit.page.locator('.er-key', { hasText: new RegExp('^' + d + '$') }).click();
    await kit.page.locator('.er-key.ok').click();
    for (const p of all) await expect(p.page.locator('.modal h2')).toHaveText('You escaped!', { timeout: 10_000 });

    expect(A.errors.concat(B.errors, C.errors)).toEqual([]);
    for (const p of all) await p.context.close();
  });
});

/* Online: three devices in one party room on a simulated server (Infaris Auth and the sk_party_* functions in memory).
   The simulation follows server/schema.sql: messages for everyone or for one player, never your own. */
test.describe('Escape room online (party room)', () => {
  test.use({ serviceWorkers: 'block' });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey, authorization, content-type', 'access-control-allow-methods': 'POST, GET, OPTIONS' };

  function fakeParty() {
    const rooms = {}, msgs = [];
    let mid = 0, uid = 0;
    return async function connect(context) {
      const me = 'player-' + ++uid, user = 'user-' + uid;
      await context.route('https://hosting-api.infaris.com/auth/v1/**', (route) => {
        const req = route.request(), url = new URL(req.url());
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
        if (url.pathname.endsWith('/challenge')) return route.fulfill({ headers: cors, json: { algorithm: 'SHA-256', challenge: 'x', maxnumber: 1, salt: 's', signature: 'sig' } });
        return route.fulfill({ headers: cors, json: { access_token: 'tok-' + uid, refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 900, user: { id: user, is_anonymous: true } } });
      });
      await context.route(/\/rest\/v1\/rpc\//, (route) => {
        const req = route.request();
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
        const fn = new URL(req.url()).pathname.split('/').pop(), a = req.postDataJSON() || {};
        const json = (body) => route.fulfill({ headers: cors, json: body });
        if (fn === 'sk_register') return json({ id: me, secret: 's', friend_code: 'F' + uid });
        if (fn === 'sk_party_create') {
          const code = String(1000 + Object.keys(rooms).length), room = 'room-' + code;
          rooms[code] = { room, host: me, members: new Set([me]), status: 'open' };
          return json({ room, code, seed: 1, options: {}, host: true, me, after: 0 });
        }
        if (fn === 'sk_party_join') {
          const r = rooms[a.p_code];
          if (!r || r.status !== 'open') return route.fulfill({ status: 400, headers: cors, json: { message: 'room not found' } });
          r.members.add(me);
          return json({ room: r.room, code: a.p_code, host: false, me, hostId: r.host, hostName: 'Anna', hostAvatar: '🦊', after: mid });
        }
        if (fn === 'sk_party_send') { msgs.push({ id: ++mid, room: a.p_room, sender: me, to: a.p_to, body: a.p_body }); return json(mid); }
        if (fn === 'sk_party_poll') return json(msgs.filter((m) => m.room === a.p_room && m.id > a.p_after && m.sender !== me && (!m.to || m.to === me)).map((m) => ({ id: m.id, sender: m.sender, body: m.body, status: 'open' })));
        return json(null);
      });
    };
  }

  test('host with a room code, two players join, positions arrive in realtime', async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'three contexts at once: Chromium only');
    const connect = fakeParty(), players = [];
    for (const n of ['Anna', 'Bram', 'Cleo']) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await connect(context);
      const page = await context.newPage();
      const errors = watchErrors(page);
      await skipIntros(page);
      await page.goto('./');
      await page.evaluate((n) => { App.profile.update(App.profile.active().id, { name: n }); App.store.set(App.profile.key('g:escape-room:set:sab'), 'on'); }, n);
      players.push({ page, context, errors });
    }
    const [A, B, C] = players;
    await A.page.goto('./#/escape-room');
    await A.page.getByRole('button', { name: 'Online' }).click();
    await expect(A.page.locator('.room-code b')).toHaveText('1000');
    // Bram via the escape room itself, Cleo via the general Online screen
    await B.page.goto('./#/escape-room');
    await B.page.getByLabel('Room code').fill('1000');
    await B.page.getByRole('button', { name: 'Join', exact: true }).click();
    await C.page.goto('./#/join/1000');
    for (const p of [B, C]) await expect(p.page.getByText('Waiting for Anna to start the game')).toBeVisible({ timeout: 15_000 });
    await expect(A.page.getByText('Crew (3 of 6)')).toBeVisible();
    await expect(C.page.locator('.er-pl')).toHaveCount(3);

    await A.page.getByRole('button', { name: 'Start the escape' }).click();
    for (const p of players) await expect(p.page.locator('.er-card')).toBeVisible({ timeout: 15_000 });
    // exactly one saboteur, and only that device knows it
    const roles = await Promise.all(players.map((p) => p.page.evaluate(() => App.escapeRoom.view().sab)));
    expect(roles.filter(Boolean)).toHaveLength(1);
    for (const p of players) await p.page.getByRole('button', { name: "Let's go" }).click();
    const cSeat = await C.page.evaluate(() => App.escapeRoom.view().seat);
    await C.page.locator('.er-hit[data-room="1"]').click();
    for (const p of [A, B]) await expect.poll(() => p.page.evaluate((s) => App.escapeRoom.view().D.pos[s], cSeat), { timeout: 10_000 }).toBe(1);

    // a guest leaves: the others see it
    await B.page.goto('./#/');
    await expect(A.page.locator('.er-log')).toContainText('Bram left the game', { timeout: 10_000 });
    expect(A.errors.concat(B.errors, C.errors)).toEqual([]);
    for (const p of players) await p.context.close();
  });
});
