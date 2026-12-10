import { createHash } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { skipIntros, watchErrors } from './helpers.mjs';

/* Growing together (js/shell/grow.js): a group with the people you just played with, a name before others see you,
   notification switches, news for makers, and the pages per situation (tools/pages.mjs, USES).
   On a simulated Infaris Auth and Data API, like tests/online.spec.mjs. */
test.use({ serviceWorkers: 'block' });

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey, authorization, content-type', 'access-control-allow-methods': 'POST, GET, OPTIONS' };

/** A server with one group to make or join (code FAM123), push settings, and two published creations. */
async function fakeServer(context, opts = {}) {
  const sent = [];
  const salt = 'zout?expires=1', number = 1234;
  const challenge = createHash('sha256').update(salt + number).digest('hex');
  await context.route('https://hosting-api.infaris.com/auth/v1/**', async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (url.pathname.endsWith('/challenge')) return route.fulfill({ headers: cors, json: { algorithm: 'SHA-256', challenge, maxnumber: 5000, salt, signature: 'sig' } });
    if (url.pathname.endsWith('/anonymous')) return route.fulfill({ headers: cors, json: { access_token: 'anon-token', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 900, user: { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', is_anonymous: true } } });
    return route.fulfill({ status: 404, headers: cors });
  });
  const group = (extra) => Object.assign({ id: 'g1', code: 'FAM123', name: 'Familie', icon: 'home', owner: false, members: 3 }, extra);
  let groups = opts.member ? [group()] : [];
  let off = opts.off || [];
  let mine = opts.mine || [];
  await context.route(/\/rest\/v1\/rpc\//, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const fn = new URL(req.url()).pathname.split('/').pop(), args = req.postDataJSON() || {};
    sent.push({ fn, args });
    const json = (body) => route.fulfill({ headers: cors, json: body });
    if (fn === 'sk_register') return json({ id: 'nieuw-id', secret: 'geheim', friend_code: 'NIEUW1' });
    if (fn === 'sk_claim') return json({ friend_code: 'NIEUW1' });
    if (fn === 'sk_update_profile') return json({ friend_code: 'NIEUW1' });
    if (fn === 'sk_groups') return json(groups);
    if (fn === 'sk_group_create') { groups = [group({ name: args.p_name, icon: args.p_icon, owner: true, members: 1 })]; return json(groups[0]); }
    if (fn === 'sk_group_join') { groups = [group()]; return json(groups[0]); }
    if (fn === 'sk_group_board') return json(Object.assign(group(groups[0]), { members: [{ name: 'Sam', avatar: '🦊', friend_code: 'NIEUW1', xp: 900, week_xp: 120, level: 4, last_seen: new Date().toISOString(), me: true, owner: true, today: {} }] }));
    if (fn === 'sk_push_prefs') return opts.oldServer ? route.fulfill({ status: 404, headers: cors, json: { message: 'Could not find the function sk_push_prefs' } }) : json({ off });
    if (fn === 'sk_push_pref') { off = args.p_on ? off.filter((t) => t !== args.p_topic) : [...off, args.p_topic]; return json({ off }); }
    if (fn === 'sk_creations_mine') return json(mine);
    if (fn === 'sk_async_inbox') return json({ games: [] });
    if (fn === 'sk_async_list' || fn === 'sk_friends' || fn === 'sk_top_players') return json([]);
    return json(null);
  });
  return { sent, calls: (fn) => sent.filter((s) => s.fn === fn), setMine: (rows) => { mine = rows; } };
}

/** Waits until js/shell/grow.js (loaded while idle) is there. */
const growReady = (page) => page.waitForFunction(() => window.App && App.shell && App.shell.groupPrompt && App.shell.askName);

/** Plays a 3-player knockout with results entered by hand, up to the podium. */
async function finishTournament(page) {
  await page.goto('./#/tournament');
  await expect(page.locator('.cup-start')).toBeVisible();
  for (const name of ['Ann', 'Bob']) {
    await page.getByPlaceholder("Guest's name").fill(name);
    await page.getByRole('button', { name: 'Guest', exact: true }).click();
  }
  await page.locator('.cup-format[data-format="knockout"]').click();
  await page.locator('.cup-games .party-g[data-game=""]').click(); // in real life
  await page.locator('.cup-start').click();
  for (let i = 0; i < 2; i++) {
    await expect(page.locator('.cup-next')).toBeVisible();
    await page.locator('.cup-next .cup-enter').click();
    await page.locator('.modal .cup-win-a').click();
  }
  await expect(page.locator('.party-champ')).toContainText('is the champion!');
}

test('after a tournament: make a group, pick a name, everyone scans one QR code', async ({ page, context }) => {
  const srv = await fakeServer(context);
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/');
  await growReady(page);
  await finishTournament(page);
  const card = page.locator('.gw-card');
  await expect(card).toContainText('Keep playing together?');
  await card.getByRole('button', { name: 'Make a group' }).click();

  // still called "Player": the group should see a real name first
  const ask = page.getByRole('dialog');
  await expect(ask.getByRole('heading')).toHaveText('What do the others call you?');
  await ask.getByRole('button', { name: 'Continue' }).click();
  await expect(ask.getByRole('alert')).toHaveText('Type the name the others know you by.');
  await ask.getByLabel('Name').fill('Sam');
  await ask.getByRole('radio', { name: '🐙' }).click();
  await ask.getByRole('button', { name: 'Continue' }).click();

  const invite = page.getByRole('dialog');
  await expect(invite.getByRole('heading')).toHaveText('Group created!');
  await expect(invite.locator('.qr-box svg')).toBeVisible();
  await expect(invite.locator('.gw-code .fc')).toHaveText('FAM123');
  expect(srv.calls('sk_group_create')[0].args).toMatchObject({ p_name: 'Tournament', p_icon: 'trophy' });
  // the new name went to the server before the group was made
  expect(srv.calls('sk_update_profile').at(-1).args).toMatchObject({ p_name: 'Sam', p_avatar: '🐙' });
  await expect(card).toHaveCount(0); // done: the card is gone
  await invite.getByRole('button', { name: 'Open the group' }).click();
  await expect(page).toHaveURL(/#\/group\/g1$/);
  expect(errors).toEqual([]);
});

test('"Not now" hides the group card for a while', async ({ page, context }) => {
  await fakeServer(context);
  await skipIntros(page);
  await page.goto('./#/');
  await growReady(page);
  await finishTournament(page);
  await page.locator('.gw-card').getByRole('button', { name: 'Not now' }).click();
  await expect(page.locator('.gw-card')).toHaveCount(0);
  await page.reload();
  await growReady(page);
  await page.goto('./#/');
  await page.goto('./#/tournament');
  await expect(page.locator('.party-champ')).toBeVisible();
  await expect(page.locator('.gw-card')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('playdeck:grow:quiet:tournament')) > Date.now() + 13 * 864e5)).toBe(true);
});

test('a duel result offers a group with the opponent, already in a group also an invite to it', async ({ page, context }) => {
  const srv = await fakeServer(context, { member: true });
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.addInitScript(() => {
    localStorage.setItem('playdeck:profiles', JSON.stringify([{ id: 'p1', name: 'Sam', avatar: '🦊', color: '#2B59FF', created: 1 }]));
    localStorage.setItem('playdeck:p:p1:groups', JSON.stringify([{ id: 'g1', code: 'FAM123', name: 'Familie', icon: 'home', members: 3 }]));
  });
  await page.goto('./#/');
  await growReady(page);
  // the end screen of a duel against Anna, as S.finish draws it
  await page.evaluate(() => {
    App.shell.finish(App.byId.snake, { session: { duel: { name: 'Anna', avatar: '🦉', win: true, score: 10 } }, mode: 'duel', seed: 7, restart() {} }, { win: true, score: 20, options: {} }, { played() {}, home() {} });
  });
  const card = page.locator('.gw-card');
  await expect(card).toContainText('Keep playing with Anna?');
  await card.getByRole('button', { name: 'Invite to "Familie"' }).click();
  await expect(page.getByRole('dialog').filter({ hasText: 'Invite to "Familie"' }).locator('.gw-code .fc')).toHaveText('FAM123');
  await page.keyboard.press('Escape');
  await card.getByRole('button', { name: 'Make a group' }).click();
  await expect(page.getByRole('dialog').filter({ hasText: 'Group created!' })).toBeVisible();
  expect(srv.calls('sk_group_create')[0].args).toMatchObject({ p_name: 'Sam & Anna', p_icon: 'friends' }); // no name asked: Sam has one
  expect(errors).toEqual([]);
});

test('an invite link asks for a name first; cancelling does not join', async ({ page, context }) => {
  const srv = await fakeServer(context);
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/group/join/FAM123');
  const ask = page.getByRole('dialog');
  await expect(ask.getByRole('heading')).toHaveText('What do the others call you?');
  await page.keyboard.press('Escape');
  await expect(page.locator('.placeholder')).toContainText('Join whenever you like with the code.');
  expect(srv.calls('sk_group_join')).toHaveLength(0);

  await page.goto('./#/');
  await page.goto('./#/group/join/FAM123');
  await page.getByRole('dialog').getByLabel('Name').fill('Oma Jansen');
  await page.getByRole('dialog').getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/#\/group\/g1$/);
  expect(srv.calls('sk_group_join')).toHaveLength(1);
  expect(srv.calls('sk_update_profile').at(-1).args).toMatchObject({ p_name: 'Oma Jansen' });
  // the invite button now shows the QR code
  await page.getByRole('button', { name: 'Invite' }).click();
  await expect(page.getByRole('dialog').locator('.qr-box svg')).toBeVisible();
  expect(errors).toEqual([]);
});

test('notifications from a group can be turned off and on', async ({ page, context }) => {
  const srv = await fakeServer(context, { member: true, off: ['group:g1'] });
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.addInitScript(() => {
    // a device that already allows notifications (as after a turn at your pace)
    window.Notification = { permission: 'granted', requestPermission: () => Promise.resolve('granted') };
    localStorage.setItem('playdeck:p:p1:online', JSON.stringify({ id: 'nieuw-id', secret: 'geheim', friend_code: 'NIEUW1' }));
  });
  await page.goto('./#/');
  await growReady(page);
  await page.goto('./#/group/g1');
  const row = page.locator('.gw-push');
  await expect(row).toContainText('Notifications from this group');
  const box = row.locator('input[type=checkbox]');
  await expect(box).not.toBeChecked(); // off on the server
  await page.evaluate(() => { App.shell.turns.ask = async () => 'granted'; }); // no real push service in a test
  await row.locator('.toggle').click();
  await expect(box).toBeChecked();
  const prefs = () => srv.calls('sk_push_pref').map(({ args }) => ({ topic: args.p_topic, on: args.p_on }));
  await expect.poll(prefs).toEqual([{ topic: 'group:g1', on: true }]);
  await row.locator('.toggle').click();
  await expect(box).not.toBeChecked();
  await expect.poll(prefs).toEqual([{ topic: 'group:g1', on: true }, { topic: 'group:g1', on: false }]);
  expect(errors).toEqual([]);
});

test('an older server without push settings hides the switch', async ({ page, context }) => {
  await fakeServer(context, { member: true, oldServer: true });
  await skipIntros(page);
  await page.addInitScript(() => localStorage.setItem('playdeck:p:p1:online', JSON.stringify({ id: 'nieuw-id', secret: 'geheim', friend_code: 'NIEUW1' })));
  await page.goto('./#/');
  await growReady(page);
  await page.goto('./#/group/g1');
  await expect(page.locator('.gr-board .gr-member')).toHaveCount(1);
  await expect(page.locator('.gw-push')).toHaveCount(0);
});

test('makers see on the home screen how often their creations were played since they last looked', async ({ page, context }) => {
  const row = (plays, likes) => ({ code: 'abc1234', game: 'sudoku', title: 'Zondag', created_at: new Date().toISOString(), plays, finishes: 0, likes, rating: null, ratings: 0, hidden: false });
  const srv = await fakeServer(context, { mine: [row(3, 1)] });
  await skipIntros(page);
  await page.addInitScript(() => {
    localStorage.setItem('playdeck-cloud:session', JSON.stringify({ access_token: 'user-token', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 900, user: { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', email: 'test@example.com' } }));
    localStorage.setItem('playdeck:p:p1:online', JSON.stringify({ id: 'nieuw-id', secret: 'geheim', friend_code: 'NIEUW1', owner: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' }));
  });
  await page.goto('./#/');
  // the first look is no news
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('playdeck:p:p1:made:seen')))).toEqual({ plays: 3, likes: 1 });
  await expect(page.locator('.gw-maker')).toHaveCount(0);
  // a day later: 12 players and 4 likes
  srv.setMine([row(15, 5)]);
  await page.evaluate(() => { const k = 'playdeck:p:p1:made:last'; const v = JSON.parse(localStorage.getItem(k)); v.at = 0; localStorage.setItem(k, JSON.stringify(v)); });
  await page.reload();
  const card = page.locator('.gw-maker');
  await expect(card).toContainText('12 new players and 4 new likes');
  await card.click();
  await expect(page).toHaveURL(/#\/make$/);
  // the switch for notifications, where this browser can show them (not iPhone Safari outside the Home Screen)
  if (await page.evaluate(() => App.shell.turns.can())) await expect(page.locator('.gw-push')).toContainText('News about my creations');
  else await expect(page.locator('.gw-push')).toHaveCount(0);
  await page.goto('./#/');
  await expect(page.locator('.home-top')).toBeVisible();
  await expect(page.locator('.gw-maker')).toHaveCount(0);
});

test('the pages for game night and the classroom open the right screen, in both languages', async ({ page, request }) => {
  for (const [path, lang, app] of [['/for/game-night/', 'en', '/?lang=en#/party'], ['/nl/voor/spelavond/', 'nl', '/?lang=nl#/party'], ['/for/classroom/', 'en', '/?lang=en#/groups'], ['/nl/voor/klas/', 'nl', '/?lang=nl#/groups']]) {
    const html = await (await request.get('.' + path)).text();
    expect(html, path).toContain(`<html lang="${lang}">`);
    expect(html, path).toContain(`<link rel="canonical" href="https://playdeck.infaris.app${path}">`);
    expect(html, path).toContain('hreflang="nl"');
    expect(html, path).toContain(`href="${app}"`);
    expect(html, path).toContain('"@type":"HowTo"');
  }
  const xml = await (await request.get('./sitemap.xml')).text();
  for (const path of ['/for/game-night/', '/nl/voor/spelavond/', '/for/classroom/', '/nl/voor/klas/']) expect(xml).toContain(`<loc>https://playdeck.infaris.app${path}</loc>`);
  // the welcome page links to them
  await page.goto('./#/welcome');
  await expect(page.locator('#welcome a[href="for/classroom/"]')).toHaveText('Playdeck in the classroom');
  await page.goto('/for/classroom/');
  await expect(page.locator('h1')).toHaveText('Playdeck in the classroom');
  await expect(page.locator('.pg-steps li')).toHaveCount(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
