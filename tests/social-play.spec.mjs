import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros } from './helpers.mjs';

/* Playing together, livelier (js/core/social.js, js/shell/tv.js, docs/multiplayer.md): reactions with their rate
   limits, a spectator who sees the moves but cannot move, and the big screen with phones as players. */

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'apikey, authorization, content-type',
  'access-control-allow-methods': 'POST, GET, OPTIONS',
};

/** In-memory Infaris Auth + sk_party_* RPCs (as in tests/room-multiplayer.spec.mjs, matching server/schema.sql). */
function fakeOnlineServer() {
  const parties = {};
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
        parties[code] = { room, code, game: a.p_game, seed: 42, options: a.p_options || {}, host: me, hostName: (players[me] && players[me].name) || 'Host', members: new Set([me]), status: 'open' };
        return json({ room, code, game: a.p_game, seed: 42, options: parties[code].options, host: true, me, after: mid });
      }
      if (fn === 'sk_party_join') {
        const r = parties[a.p_code];
        if (!r || r.status !== 'open') return json({ message: 'room not found' }, 400);
        r.members.add(me);
        return json({ room: r.room, code: a.p_code, game: r.game, seed: r.seed, options: r.options, host: false, me, hostId: r.host, hostName: r.hostName, hostAvatar: '🦊', after: mid });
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
      return json(null);
    });
  };
}

async function devices(browser, names, attach) {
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
      // keep a handle on the room this device hosts or joins, to test the limits behind the buttons
      for (const k of ['hostOnline', 'joinOnline']) {
        const orig = App.room[k];
        App.room[k] = async (...a) => { const r = await orig.apply(App.room, a); window.__room = r; return r; };
      }
    }, n);
    devs.push({ name: n, context, page, errors });
  }
  return devs;
}

test.describe('Reactions, spectators and the big screen @chromium-only', () => {
  test.use({ serviceWorkers: 'block' });
  test.skip(({ browserName }) => browserName !== 'chromium', 'Several browser contexts: Chromium only');

  test('a reaction arrives and is rate-limited; a spectator sees the moves but cannot move', async ({ browser }) => {
    const devs = await devices(browser, ['Anna', 'Bram', 'Cleo'], fakeOnlineServer());
    const [host, guest, watcher] = devs;

    await host.page.goto('./#/online/dots-and-boxes');
    await host.page.getByRole('button', { name: /Create a room/i }).click();
    await expect(host.page.locator('.room-code b')).toHaveText(/^\d{4}$/, { timeout: 10_000 });
    const code = (await host.page.locator('.room-code b').textContent()).trim();

    await guest.page.goto('./#/join/' + code);
    await expect(host.page.getByText('Players (2 of')).toBeVisible({ timeout: 15_000 });
    // the spectator joins with the same code, without taking a seat
    await watcher.page.goto('./#/watch/' + code);
    await expect(watcher.page.getByText('Waiting for the game to start…')).toBeVisible({ timeout: 15_000 });
    await expect(host.page.locator('.sx-lobby')).toContainText('1 watching', { timeout: 15_000 });
    await expect(host.page.getByText('Players (2 of')).toBeVisible();

    await host.page.getByRole('button', { name: 'Start game' }).click();
    for (const d of devs) await expect(d.page.locator('.tb-player')).toHaveCount(2, { timeout: 15_000 });
    await expect(watcher.page.locator('.sx-chip', { hasText: "You're watching" })).toBeVisible();
    await expect(watcher.page.locator('.sx-react')).toHaveCount(0);
    await expect(host.page.locator('.sx-watch')).toHaveText(/1/);

    // the player to move makes a move: everyone, the spectator too, sees it
    const seatNames = await host.page.locator('.tb-player b').allTextContents();
    const first = devs.find((d) => seatNames[0].includes(d.name));
    const second = devs.find((d) => d !== first && d !== watcher);
    await first.page.locator('.db-hit').nth(0).click();
    for (const d of devs) await expect(d.page.locator('.db-line.on')).toHaveCount(1, { timeout: 10_000 });

    // the spectator cannot move: the board takes no taps (pointer-events: none while waiting), and a click that
    // gets through anyway changes nothing, here or anywhere
    await watcher.page.locator('.db-hit').nth(4).dispatchEvent('click');
    await watcher.page.waitForTimeout(1500);
    for (const d of devs) await expect(d.page.locator('.db-line.on')).toHaveCount(1);
    // and the room drops what it tries to send
    await watcher.page.evaluate(() => window.__room.send({ t: 'move', n: 1, p: 1, m: 4 }));
    await second.page.waitForTimeout(1500);
    for (const d of devs) await expect(d.page.locator('.db-line.on')).toHaveCount(1);

    // count the reactions the second player receives from the first
    await second.page.evaluate(() => { window.__rx = []; window.__room.onSocial((d, from) => window.__rx.push([d.id, from])); });
    await first.page.locator('.sx-react').click();
    await first.page.getByRole('button', { name: 'Thumbs up' }).click();
    await expect(second.page.locator('.sx-bubble', { hasText: '👍' })).toBeVisible({ timeout: 10_000 });
    await expect(watcher.page.locator('.sx-bubble', { hasText: '👍' })).toBeVisible({ timeout: 10_000 });
    await expect(second.page.locator('.sx-live')).toContainText('Thumbs up', { timeout: 5000 });

    // a second reaction right away is held back on the sender's device
    await first.page.locator('.sx-react').click();
    await first.page.getByRole('button', { name: 'Applause' }).click();
    await expect(first.page.locator('.sx-note')).toHaveText(/wait a moment/);

    // a modified client that floods: the receiver takes at most 6 in 10 seconds from one sender; unknown ids never pass
    await first.page.evaluate(() => {
      for (let i = 0; i < 10; i++) window.__room.sendSocial({ k: 'rx', id: 'clap' });
      window.__room.sendSocial({ k: 'rx', id: 'free text' });
    });
    await second.page.waitForTimeout(3000);
    const rx = await second.page.evaluate(() => window.__rx);
    expect(rx.length).toBe(6);
    expect(rx.every(([id]) => id === 'thumbs' || id === 'clap')).toBe(true);
    expect(rx[0][0]).toBe('thumbs');

    // mute: no more bubbles on this device
    await second.page.locator('.sx-menu').click();
    await second.page.getByRole('button', { name: /Mute reactions/ }).click();
    expect(await second.page.evaluate(() => App.social.muted())).toBe(true);

    for (const d of devs) {
      expect(d.errors).toEqual([]);
      await d.context.close();
    }
  });

  test('the big screen hosts a Quiz room: phones join and answer, the TV shows the shared view', async ({ browser }) => {
    test.slow(); // three browser contexts and a timed question: give a busy test machine room
    const attach = fakeOnlineServer();
    const tvContext = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
    await attach(tvContext);
    const tv = await tvContext.newPage();
    const tvErrors = watchErrors(tv);
    await skipIntros(tv);
    await tv.goto('./#/together');
    await tv.getByRole('button', { name: /Big screen/ }).click();
    await expect(tv).toHaveURL(/#\/tv$/);
    await tv.getByRole('button', { name: 'Quiz', exact: true }).click({ timeout: 15_000 });
    await tv.getByRole('button', { name: /Online room/ }).click();
    await expect(tv.locator('.tv-code')).toHaveText(/^\d{4}$/, { timeout: 10_000 });
    await expect(tv.locator('.tv-join svg')).toBeVisible();
    const code = (await tv.locator('.tv-code').textContent()).trim();

    const phones = await devices(browser, ['Anna', 'Bram'], attach);
    for (const p of phones) await p.page.goto('./#/join/' + code);
    for (const p of phones) await expect(p.page.getByText('Look at the big screen').first()).toBeVisible({ timeout: 15_000 });
    await expect(tv.locator('.tv-pl')).toHaveCount(2, { timeout: 15_000 });
    await expect(tv.getByText('Players (2 of 8)')).toBeVisible();

    await tv.getByRole('button', { name: 'Start game' }).click();
    // the question on the TV; the phones get answer buttons, the TV none
    await expect(tv.locator('.tvg-big')).not.toHaveText('Get ready…', { timeout: 10_000 });
    await expect(tv.locator('.tvg-opt')).toHaveCount(4, { timeout: 10_000 });
    await expect(tv.locator('button.tvg-opt')).toHaveCount(0);
    await expect(tv.locator('.tvg-board .tv-pl')).toHaveCount(2);
    await expect(tv.locator('.tv-codechip')).toContainText(code);
    for (const p of phones) await expect(p.page.locator('button.tvg-opt')).toHaveCount(4, { timeout: 10_000 });

    // a phone reacts: the TV shows it big
    await phones[0].page.locator('.sx-react').click({ timeout: 10_000 });
    await phones[0].page.getByRole('button', { name: 'Party' }).click({ timeout: 10_000 });
    await expect(tv.locator('.sx-bubble', { hasText: '🎉' })).toBeVisible({ timeout: 10_000 });

    // both answer; the TV reveals and each phone hears only its own result
    for (const p of phones) await p.page.locator('button.tvg-opt').first().click({ timeout: 10_000 });
    await expect(tv.getByText(/The right answer:/)).toBeVisible({ timeout: 10_000 });
    for (const p of phones) await expect(p.page.locator('.tvg-big')).toHaveText(/Right!|Wrong…/, { timeout: 10_000 });

    for (const p of phones) {
      expect(p.errors).toEqual([]);
      await p.context.close();
    }
    expect(tvErrors).toEqual([]);
    await tvContext.close();
  });
});
