import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros } from './helpers.mjs';

/* At your pace ("Op je gemak"): two players take turns, each at their own moment.
   The server (sk_async_* in server/schema.sql) is simulated here in Node, so the test
   needs no real database. Both browser contexts talk to the same fake server.
   As in real life, each device gets an anonymous Infaris Auth account; the server recognises a player by
   the token (owner), and only the inbox (service worker) works with id and secret. */

function fakeServer() {
  const players = new Map(), games = new Map();
  let seq = 0;
  const err = (message) => ({ status: 400, body: { message } });
  let user = null; // the user of the token of the current request
  const auth = (a) => { const p = players.get(a.p_id); if (!p || p.owner !== user) throw err('not owner'); return p; };
  const bySecret = (a) => { const p = players.get(a.p_id); if (!p || p.secret !== a.p_secret) throw err('unauthorized'); return p; };
  const row = (g, pid) => {
    const seat = g.p0 === pid ? 0 : 1;
    const pub = (id) => { const p = players.get(id); return p ? { name: p.name, avatar: p.avatar, friend_code: p.code } : null; };
    return { id: g.id, code: g.code, game: g.game, options: g.options, seed: g.seed, seat, turn: g.turn, n: g.moves.length, status: g.status,
      winner: g.winner, resigned: g.resigned, updated_at: g.updated_at, my_turn: g.status === 'active' && [g.p0, g.p1][g.turn] === pid,
      unseen: Math.max(0, g.moves.length - g.seen[seat]), players: [pub(g.p0), pub(g.p1)] };
  };
  const sockets = new Set(); // fake Realtime: { ws, subs: [{ topic, table, filter }] }
  /** A change in sk_async reaches every Realtime subscription whose filter (<column>=eq.<value>) matches the row. */
  const matches = (g, f) => { if (!f) return true; const [col, val] = f.split('=eq.'); return String(g[col]) === val; };
  const notify = (g) => sockets.forEach((s) => s.subs.filter((c) => c.table === 'sk_async' && matches(g, c.filter))
    .forEach((c) => s.ws.send(JSON.stringify({ topic: c.topic, event: 'postgres_changes', ref: null, payload: { data: { type: 'UPDATE', table: 'sk_async', record: { id: g.id } } } }))));
  const touch = (g) => { g.updated_at = new Date(Date.now() + ++seq).toISOString(); notify(g); };
  const fns = {
    sk_register: (a) => { const id = 'p' + ++seq, code = 'CODE' + String(seq).padStart(2, '0'); players.set(id, { id, secret: 's' + id, name: a.p_name, avatar: a.p_avatar, code, owner: user }); return { id, secret: 's' + id, friend_code: code }; },
    sk_update_profile: (a) => { const p = auth(a); p.name = a.p_name; return { friend_code: p.code }; },
    sk_friends: (a) => { const p = auth(a); return [...players.values()].map((f) => ({ name: f.name, avatar: f.avatar, friend_code: f.code, xp: 0, level: 1, last_seen: new Date().toISOString(), today: {} })).filter((f) => f.friend_code !== p.code).concat([{ name: p.name, avatar: p.avatar, friend_code: p.code, xp: 0, level: 1, last_seen: new Date().toISOString(), today: {} }]); },
    sk_async_create: (a) => {
      const p = auth(a), f = [...players.values()].find((x) => x.code === a.p_friend);
      if (a.p_friend && !f) throw err('unknown code');
      const g = { id: 'g' + ++seq, code: f ? null : 'INV' + seq, game: a.p_game, options: a.p_options || {}, seed: 12345, p0: p.id, p1: f ? f.id : null,
        turn: 0, moves: [], status: f ? 'active' : 'open', winner: null, resigned: null, seen: [0, 0] };
      touch(g); games.set(g.id, g); return row(g, p.id);
    },
    sk_async_join: (a) => { const p = auth(a), g = [...games.values()].find((x) => x.code === a.p_code); if (!g) throw err('game not found'); if (g.status === 'open' && g.p0 !== p.id) { g.p1 = p.id; g.status = 'active'; touch(g); } return row(g, p.id); },
    sk_async_list: (a) => { const p = auth(a); return [...games.values()].filter((g) => g.p0 === p.id || g.p1 === p.id).map((g) => row(g, p.id)); },
    sk_async_get: (a) => { const p = auth(a), g = games.get(a.p_game); if (!g) throw err('game not found'); const r = row(g, p.id); g.seen[r.seat] = g.moves.length; return Object.assign(r, { moves: g.moves.slice(a.p_after || 0) }); },
    sk_async_move: (a) => {
      const p = auth(a), g = games.get(a.p_game);
      if (g.status !== 'active') throw err('game not active');
      if ([g.p0, g.p1][g.turn] !== p.id) throw err('not your turn');
      if (a.p_n !== g.moves.length) throw err('out of sync');
      g.moves.push(a.p_move); g.turn = a.p_next; if (a.p_winner != null) { g.status = 'done'; g.winner = a.p_winner; }
      touch(g); return row(g, p.id);
    },
    sk_async_resign: (a) => { const p = auth(a), g = games.get(a.p_game), seat = g.p0 === p.id ? 0 : 1; g.status = 'done'; g.winner = 1 - seat; g.resigned = seat; touch(g); return row(g, p.id); },
    sk_async_inbox: (a) => {
      const p = bySecret(a), mine = [...games.values()].filter((g) => g.status === 'active' && [g.p0, g.p1][g.turn] === p.id);
      return { my_turn: mine.length, games: mine.map((g) => ({ id: g.id, game: g.game, updated_at: g.updated_at, from: players.get(g.p0 === p.id ? g.p1 : g.p0).name })) };
    },
  };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey, authorization, content-type' };
  let users = 0;
  /** Infaris Auth: one anonymous account per browser context (no bot check). */
  const authRoute = async (route) => {
    const url = route.request().url();
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (url.endsWith('/challenge')) return route.fulfill({ status: 404, headers: cors, json: {} });
    if (url.endsWith('/signup/anonymous')) { const id = 'u' + ++users; return route.fulfill({ headers: cors, json: { access_token: 'tok-' + id, refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 900, user: { id } } }); }
    return route.fulfill({ status: 404, headers: cors, json: {} });
  };
  const rpcRoute = async (route) => {
    const fn = route.request().url().split('/rpc/')[1];
    const args = JSON.parse(route.request().postData() || '{}');
    const bearer = (route.request().headers().authorization || '').replace('Bearer ', '');
    user = bearer.startsWith('tok-') ? bearer.slice(4) : null;
    try {
      if (!fns[fn]) throw err('unknown function ' + fn);
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fns[fn](args)) });
    } catch (e) {
      await route.fulfill({ status: e.status || 500, contentType: 'application/json', body: JSON.stringify(e.body || { message: String(e) }) });
    }
  };
  const setup = async (context) => {
    await context.route('**/rpc/**', rpcRoute);
    await context.route('https://hosting-api.infaris.com/auth/v1/**', authRoute);
  };
  /** A fake Realtime server for this page: joins succeed and changes in sk_async are pushed. */
  setup.realtime = (page) => page.routeWebSocket(/\/realtime\/v1\/websocket/, (ws) => {
    const s = { ws, subs: [], joins: 0 };
    sockets.add(s);
    ws.onMessage((raw) => {
      const m = JSON.parse(raw);
      if (m.event === 'phx_join') {
        s.joins++;
        const changes = m.payload.config.postgres_changes || [];
        changes.forEach((c) => s.subs.push({ topic: m.topic, table: c.table, filter: c.filter }));
        ws.send(JSON.stringify({ topic: m.topic, event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: { postgres_changes: changes.map((c, i) => Object.assign({ id: i + 1 }, c)) } } }));
      } else if (m.event === 'phx_leave') s.subs = s.subs.filter((c) => c.topic !== m.topic);
    });
    ws.onClose(() => sockets.delete(s));
  });
  setup.sockets = sockets;
  return setup;
}

test.describe('At your pace (turn by turn, simulated server) @local', () => {
  test('challenge, take turns, notification and result', async ({ browser }) => {
    const server = fakeServer();
    async function player(name) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await server(context);
      const page = await context.newPage();
      const errors = watchErrors(page);
      await skipIntros(page);
      await page.addInitScript(() => localStorage.setItem('playdeck:turns:asked', 'true'));
      await page.goto('./');
      await page.evaluate((n) => App.profile.update(App.profile.active().id, { name: n }), name);
      return { page, context, errors };
    }
    const A = await player('Anna'), B = await player('Bram');
    // Bram needs an account (friend code) to be challenged
    const code = await B.page.evaluate(() => App.online.account().then((a) => a.friend_code));

    // Anna picks Tic-Tac-Toe and challenges Bram with his friend code
    await A.page.goto('./#/turns/new/tic-tac-toe');
    await A.page.locator('input.input').fill(code);
    await A.page.getByRole('button', { name: 'Challenge' }).click();
    await expect(A.page).toHaveURL(/#\/turn\/g\d+/);
    await expect(A.page.locator('.mode-banner.async')).toContainText('At your pace');
    const cell = (p, i) => p.locator('.ttt.board button').nth(i);
    await expect(cell(A.page, 0)).toBeEnabled();
    await cell(A.page, 0).click();
    await expect(A.page.locator('.toast', { hasText: 'gets a notification' })).toBeVisible();
    await expect(cell(A.page, 4)).toBeDisabled();

    // Bram sees on the home screen that it's his move
    await B.page.evaluate(() => App.shell.turns.poll());
    await B.page.goto('./#/');
    await expect(B.page.locator('.turn-alert')).toContainText('Your move');
    await B.page.locator('.turn-alert').click();
    await expect(B.page.locator('.tn-row.mine')).toContainText('Anna');
    await B.page.locator('.tn-row.mine').click();
    await expect(cell(B.page, 0).locator('svg')).toHaveCount(1); // Anna's move has been replayed
    await cell(B.page, 4).click();

    // Anna still has the game open: Bram's move arrives by itself
    await expect(cell(A.page, 4).locator('svg')).toHaveCount(1, { timeout: 30_000 });
    await cell(A.page, 1).click();
    await expect(cell(B.page, 1).locator('svg')).toHaveCount(1, { timeout: 30_000 });
    await cell(B.page, 8).click();
    await expect(cell(A.page, 8).locator('svg')).toHaveCount(1, { timeout: 30_000 });
    await cell(A.page, 2).click(); // three in a row: Anna wins
    await expect(A.page.locator('.g-msg')).toContainText('Anna wins');
    await expect(B.page.locator('.g-msg')).toContainText('Anna wins', { timeout: 30_000 });

    // reopening gives no second result (and no double XP)
    await B.page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
    await B.page.goto('./#/turns');
    await expect(B.page.locator('.tn-row.done')).toContainText('Lost');
    await B.page.locator('.tn-row.done').click();
    await expect(B.page.locator('.g-msg')).toContainText('Anna wins');
    await B.page.waitForTimeout(1000);
    await expect(B.page.locator('.modal-bg')).toHaveCount(0);

    expect(A.errors.concat(B.errors)).toEqual([]);
    await A.context.close(); await B.context.close();
  });

  test('invite link and resign', async ({ browser }) => {
    const server = fakeServer();
    const ctxs = [];
    async function player(name) {
      const context = await browser.newContext({ viewport: { width: 360, height: 760 }, serviceWorkers: 'block' });
      ctxs.push(context);
      await server(context);
      const page = await context.newPage();
      const errors = watchErrors(page);
      await skipIntros(page);
      await page.addInitScript(() => localStorage.setItem('playdeck:turns:asked', 'true'));
      await page.goto('./');
      await page.evaluate((n) => App.profile.update(App.profile.active().id, { name: n }), name);
      return { page, errors };
    }
    const A = await player('Anna'), B = await player('Bram');
    await A.page.evaluate(() => { App.share = (o) => { window.__shared = o; return Promise.resolve(); }; });
    await A.page.goto('./#/turns/new/four-in-a-row');
    await A.page.getByRole('button', { name: 'Create an invite link' }).click();
    await A.page.getByRole('button', { name: 'Share link' }).click();
    const url = await A.page.evaluate(() => window.__shared.url);
    expect(url).toMatch(/#\/turns\/join\/INV\d+$/);

    await B.page.goto('./' + url.slice(url.indexOf('#')));
    await expect(B.page).toHaveURL(/#\/turn\/g\d+/);
    await expect(B.page.locator('.v4-grid')).toBeVisible();
    await expect(B.page.locator('.tb-player.turn')).toContainText('Anna');
    const overflow = await B.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    await B.page.getByRole('button', { name: 'Resign' }).click();
    await B.page.locator('.modal').getByRole('button', { name: 'Resign' }).click();
    await expect(B.page.locator('.g-msg')).toContainText('Bram resigned');

    await A.page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
    await A.page.goto('./#/');
    await A.page.goto('./#/turns');
    await expect(A.page.locator('.tn-row.done')).toContainText('Won, Bram resigned');
    expect(A.errors.concat(B.errors)).toEqual([]);
    for (const c of ctxs) await c.close();
  });
  test('a move made offline waits in the outbox, survives closing the app and arrives later', async ({ browser }) => {
    const server = fakeServer();
    const ctxs = [];
    async function player(name) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      ctxs.push(context);
      await server(context);
      const page = await context.newPage();
      const errors = watchErrors(page);
      await skipIntros(page);
      await page.addInitScript(() => localStorage.setItem('playdeck:turns:asked', 'true'));
      await page.goto('./');
      await page.evaluate((n) => App.profile.update(App.profile.active().id, { name: n }), name);
      return { page, context, errors };
    }
    const A = await player('Anna'), B = await player('Bram');
    const code = await B.page.evaluate(() => App.online.account().then((a) => a.friend_code));
    await A.page.goto('./#/turns/new/tic-tac-toe');
    await A.page.locator('input.input').fill(code);
    await A.page.getByRole('button', { name: 'Challenge' }).click();
    await expect(A.page).toHaveURL(/#\/turn\/g\d+/);
    const gameHash = new URL(A.page.url()).hash;
    const cell = (p, i) => p.locator('.ttt.board button').nth(i);
    await expect(cell(A.page, 0)).toBeEnabled();

    // no connection: the game still opens from the device, the move goes into the outbox
    await A.page.goto('./#/');
    await A.context.setOffline(true);
    await A.page.goto('./' + gameHash);
    await expect(cell(A.page, 0)).toBeEnabled();
    await cell(A.page, 0).click();
    await expect(A.page.locator('.toast', { hasText: 'Move saved' })).toBeVisible();
    expect(await A.page.evaluate(() => App.shell.turnsOutbox.count())).toBe(1);
    await A.page.goto('./#/turns');
    await expect(A.page.locator('.tn-stale')).toBeVisible();
    await expect(A.page.locator('.tn-row')).toContainText('sent as soon as');
    await expect(A.page.locator('.sync-chip.off')).toBeVisible();

    // close the app, come back online, open it again: the move goes out by itself
    await A.page.close();
    await A.context.setOffline(false);
    const page = await A.context.newPage();
    const errors = watchErrors(page);
    await page.goto('./#/');
    await expect.poll(() => page.evaluate(() => App.shell.turnsOutbox.count()), { timeout: 20_000 }).toBe(0);

    // Bram gets the move
    await B.page.evaluate(() => App.shell.turns.poll());
    await B.page.goto('./#/turns');
    await B.page.locator('.tn-row.mine').click();
    await expect(cell(B.page, 0).locator('svg')).toHaveCount(1);
    expect(A.errors.concat(B.errors, errors)).toEqual([]);
    for (const c of ctxs) await c.close();
  });
  test('with Realtime the other player\'s move arrives right away, without waiting for a poll', async ({ browser }) => {
    const server = fakeServer();
    const ctxs = [];
    async function player(name, realtime) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      ctxs.push(context);
      await server(context);
      const page = await context.newPage();
      const errors = watchErrors(page);
      await skipIntros(page);
      if (realtime) await server.realtime(page);
      await page.addInitScript(() => localStorage.setItem('playdeck:turns:asked', 'true'));
      await page.goto('./');
      await page.evaluate((n) => App.profile.update(App.profile.active().id, { name: n }), name);
      return { page, errors };
    }
    const A = await player('Anna', true), B = await player('Bram', false);
    const code = await B.page.evaluate(() => App.online.account().then((a) => a.friend_code));
    await A.page.goto('./#/turns/new/tic-tac-toe');
    await A.page.locator('input.input').fill(code);
    await A.page.getByRole('button', { name: 'Challenge' }).click();
    await expect(A.page).toHaveURL(/#\/turn\/g\d+/);
    const cell = (p, i) => p.locator('.ttt.board button').nth(i);
    await cell(A.page, 0).click();
    await expect(A.page.locator('.toast', { hasText: 'gets a notification' })).toBeVisible();
    // Anna's game listens on its own channel, and her inbox on another
    await expect.poll(() => [...new Set([...server.sockets].flatMap((s) => s.subs.map((c) => c.topic.replace(/:[^:]+$/, ''))))].sort()).toEqual(['realtime:pd:async', 'realtime:pd:inbox']);
    await A.page.waitForTimeout(4500); // past the check 4 s after a sent move: from now on only Realtime or the 30 s safety net

    await B.page.evaluate(() => App.shell.turns.poll());
    await B.page.goto('./#/turns');
    await B.page.locator('.tn-row.mine').click();
    await cell(B.page, 4).click();
    // well within the 30 s safety net: this can only be Realtime
    await expect(cell(A.page, 4).locator('svg')).toHaveCount(1, { timeout: 4000 });
    expect(A.errors.concat(B.errors)).toEqual([]);
    for (const c of ctxs) await c.close();
  });
});
