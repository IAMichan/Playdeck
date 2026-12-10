import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { stubVotes, watchErrors } from './helpers.mjs';
import { expandKit, KIT_TAG } from '../server/functions/game-builder/kit.js';

/* Build with AI in the app (js/builder/): the function is mocked at /__ai (same origin, so the CSP allows it).
   The games run in the real sandbox (sandbox.html, served at /sandbox like the host does). */

test.use({ serviceWorkers: 'block' });

/** The frame the game runs in (the app loads sandbox.html at /sandbox, its address on the host). */
const sandboxFrame = (page) => page.frames().find((f) => new URL(f.url()).pathname === '/sandbox');

const CONFIG = readFileSync(new URL('../js/config.js', import.meta.url), 'utf8') + "\nApp.config.builder = { url: '/__ai' };\n";
const game = (label, extra = '') => `<!DOCTYPE html><html><head><title>${label}</title><style>button{font-size:24px}</style></head><body>
<button id="tap">${label}</button><button id="end">End</button><button id="boom">Break</button><p id="saved"></p>
<script>
let n = 0;
tap.onclick = () => { n++; playdeck.score(n); };
end.onclick = () => { localStorage.setItem('best', String(n)); playdeck.gameOver({ score: n, win: true }); };
boom.onclick = () => { missingFunction(); };
saved.textContent = 'saved:' + (localStorage.getItem('best') || '-');
${extra}
</script></body></html>`;
const stream = (events) => events.map((e) => 'data: ' + JSON.stringify(e) + '\n\n').join('');

const ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect x="1" y="1" width="46" height="46" rx="11" fill="#3A78C9" stroke="#231F2A" stroke-width="2"/><circle cx="24" cy="26" r="10" fill="#4E9F5E"/></svg>';
/** The mocked function: answers the credits question and every build with the next of these replies. */
async function mockBuilder(page, replies, reviews) {
  const seen = [];
  let left = 8;
  await page.route('**/js/config.js', (route) => route.fulfill({ body: CONFIG, contentType: 'text/javascript' }));
  await page.route('**/__ai', async (route) => {
    const body = route.request().postDataJSON();
    if (body.quota) return route.fulfill({ json: { left, limit: 8, models: [{ id: 'gemini-flash', label: 'Gemini Flash', free: true }, { id: 'groq', label: 'Groq', free: true }, { id: 'claude', label: 'Claude', free: false }] } });
    if (body.icon) { seen.push({ body }); left--; return route.fulfill({ json: { left, limit: 8, svg: ICON_SVG } }); }
    if (body.review) { seen.push({ body, auth: route.request().headers().authorization }); left--; return route.fulfill({ json: { left, limit: 8, ...((reviews && reviews.shift()) || { ok: true, ticket: '1999999999.' + 'a'.repeat(64) }) } }); }
    seen.push({ body, auth: route.request().headers().authorization });
    left--;
    const r = replies.shift() || [{ t: 'error', code: 'upstream' }];
    if (r.status) return route.fulfill({ status: r.status, json: { error: r.error } });
    return route.fulfill({ status: 200, contentType: 'text/event-stream', body: stream([{ t: 'quota', left, limit: 8 }, ...r]) });
  });
  return seen;
}
async function open(page, hash) {
  await page.goto('/' + hash);
  await page.waitForFunction(() => window.App && App.cloud);
  await page.evaluate(() => { App.cloud.onlineAuth = async () => ({ token: 'player-token', user: { id: 'u1' } }); });
}
const write = (label, text, extra) => [{ t: 'status', s: 'thinking' }, { t: 'text', d: text }, { t: 'tool', name: 'write_game' }, { t: 'code', n: 1400, lines: 30 },
  { t: 'game', html: game(label, extra), title: label, kind: 'write', edits: 0 }, { t: 'text', d: ' Have fun!' }, { t: 'done', stop: 'end_turn' }];
/** A game on the kit (server/functions/game-builder/kit.js), as the function sends it: with the kit put in. */
const KIT_GAME = expandKit(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Tapper</title>
${KIT_TAG}
</head>
<body>
<script>
'use strict';
Kit.game({
  title: 'Tapper', icon: '👆', howTo: 'Tap three times.', width: 400, height: 600,
  init(g) { g.lives = 3; },
  update(dt, g) { if (g.pressed('action')) { g.addScore(1, 200, 300); g.burst(200, 300); Kit.sfx('coin'); if (g.score >= 3) g.win('Three taps!'); } },
  draw(ctx, g) { g.text('Tap!', 200, 300, { size: 40 }); g.emoji('👆', 200, 380, 60); },
});
</script>
</body>
</html>`);

test.describe('Build with AI', () => {
  // not skipIntros: its init script would also run inside the sandbox, where localStorage throws. Only the Realtime stub.
  test.beforeEach(async ({ page }) => { await page.context().routeWebSocket(/\/realtime\/v1\/websocket/, () => {}); await stubVotes(page); });

  test('from an idea to a playable game, a change, versions and back after a reload', async ({ page, isMobile }) => {
    const errors = watchErrors(page);
    const seen = await mockBuilder(page, [
      write('Tap Race', 'I made Tap Race.'),
      [{ t: 'status', s: 'thinking' }, { t: 'tool', name: 'edit_game' }, { t: 'game', html: game('Tap Faster'), title: 'Tap Faster', kind: 'edit', edits: 1 }, { t: 'text', d: 'The button now says Tap Faster.' }, { t: 'done' }],
    ]);
    await open(page, '#/make');
    await page.getByRole('button', { name: /Build it with AI|Bouw het met AI/ }).click();
    await expect(page).toHaveURL(/#\/build$/);
    const idea = page.getByRole('textbox', { name: /Describe your game|Beschrijf je spel/ });
    await idea.fill('A game where you tap as fast as you can');
    await page.getByRole('button', { name: /^(Build it|Bouw het)$/ }).click();
    await expect(page).toHaveURL(/#\/build\/[a-z0-9]+$/);

    // the request: the idea, the language and the player's token
    await expect.poll(() => seen.length).toBe(1);
    expect(seen[0].auth).toBe('Bearer player-token');
    expect(seen[0].body.messages.at(-1)).toMatchObject({ role: 'user', text: 'A game where you tap as fast as you can' });
    expect(seen[0].body.html).toBe('');

    // the game runs in the sandbox (a phone switches to the game by itself)
    const frame = page.frameLocator('.bd-frame');
    await expect(frame.getByRole('button', { name: 'Tap Race' })).toBeVisible();
    await expect(page.locator('.bd-title b')).toHaveText('Tap Race');
    await frame.getByRole('button', { name: 'Tap Race' }).click();
    await frame.getByRole('button', { name: 'Tap Race' }).click();
    await expect(page.locator('.bd-score')).toHaveText(/2/);
    await frame.getByRole('button', { name: 'End' }).click();
    await expect(page.locator('.bd-title small')).toContainText('2');

    // the sandbox has no access to the app
    const leaked = await sandboxFrame(page).evaluate(() => {
      try { return String(window.parent.document.title); } catch (e) { return 'blocked'; }
    });
    expect(leaked).toBe('blocked');
    // and no network, also after the game wrote itself into the page (the meta policy in sandbox.html)
    const net = await sandboxFrame(page).evaluate(() =>
      fetch('/js/config.js').then(() => 'reached', () => 'blocked'));
    expect(net).toBe('blocked');
    for (let i = errors.length - 1; i >= 0; i--) if (/config\.js.*Content Security Policy|Content Security Policy.*config\.js|Refused to connect/.test(errors[i])) errors.splice(i, 1); // the blocks just caused

    // the chat: the answer with a version chip; credits left in the top bar
    if (isMobile) await page.getByRole('tab', { name: /Chat/ }).click();
    await expect(page.locator('.bd-msg.ai').last()).toContainText('I made Tap Race. Have fun!');
    await expect(page.locator('.bd-vchip').last()).toContainText(/1/);
    await expect(page.locator('.bd-credits')).toContainText('7');

    // a change sends the current game along and becomes version 2
    const input = page.getByRole('textbox', { name: /Message to the AI|Bericht aan de AI/ });
    await input.fill('Call the button Tap Faster');
    await page.getByRole('button', { name: /^(Send|Versturen)$/ }).click();
    await expect.poll(() => seen.length).toBe(2);
    expect(seen[1].body.html).toContain('Tap Race');
    expect(seen[1].body.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
    if (isMobile) await page.getByRole('tab', { name: /Game|Spel/ }).click();
    await expect(frame.getByRole('button', { name: 'Tap Faster' })).toBeVisible();
    // the game's own localStorage was kept for this project
    await expect(frame.getByText('saved:2')).toBeVisible();

    // back to version 1 and again to 2 through the versions sheet
    await page.locator('.bd-ver').click();
    await page.locator('.bd-vrow', { hasText: /(Version|Versie) 1/ }).click();
    await expect(frame.getByRole('button', { name: 'Tap Race' })).toBeVisible();

    // everything is still there after a reload
    await page.reload();
    await page.waitForFunction(() => window.App && App.builder);
    if (isMobile) await page.getByRole('tab', { name: /Game|Spel/ }).click();
    await expect(frame.getByRole('button', { name: 'Tap Race' })).toBeVisible();
    await page.goto('/#/build');
    await expect(page.locator('.bd-row')).toHaveCount(1);
    await expect(page.locator('.bd-row')).toContainText('Tap Faster');
    expect(errors).toEqual([]);
  });

  test('an error in the game can go to the AI, and full screen plays the game', async ({ page, isMobile }) => {
    const seen = await mockBuilder(page, [write('Breaker', 'Here it is.'), write('Breaker', 'Fixed.'), write('Breaker', 'Fixed again.')]);
    await open(page, '#/build');
    await page.getByRole('textbox', { name: /Describe your game|Beschrijf je spel/ }).fill('A game');
    await page.getByRole('button', { name: /^(Build it|Bouw het)$/ }).click();
    const frame = page.frameLocator('.bd-frame');
    // a new game that breaks at once goes back to the AI by itself
    await frame.getByRole('button', { name: 'Break', exact: true }).click();
    await expect.poll(() => seen.length).toBe(2);
    expect(seen[1].body.messages.at(-1).text).toContain('missingFunction');
    expect(seen[1].body.messages.at(-1).text).toMatch(/right after it started|meteen na het starten/);
    // that fix doesn't do it again: now the player decides
    if (isMobile) await page.getByRole('tab', { name: /Game|Spel/ }).click();
    await expect(page.locator('.bd-ver')).toContainText('2');
    await frame.getByRole('button', { name: 'Break', exact: true }).click();
    const banner = page.locator('.bd-err');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('missingFunction');
    expect(seen).toHaveLength(2);
    await banner.getByRole('button', { name: /Fix with AI|Laat AI het oplossen/ }).click();
    await expect.poll(() => seen.length).toBe(3);
    expect(seen[2].body.messages.at(-1).text).toContain('missingFunction');
    if (!isMobile) await expect(page.locator('.bd-msg.ai').last()).toContainText('Fixed again.');

    if (isMobile) await page.getByRole('tab', { name: /Game|Spel/ }).click();
    await page.getByRole('button', { name: /^(Full screen|Volledig scherm)$/ }).click();
    await expect(page).toHaveURL(/\/play$/);
    await expect(page.frameLocator('.bd-frame').getByRole('button', { name: 'Breaker', exact: true })).toBeVisible();
    await page.getByRole('button', { name: /Back to the chat|Terug naar de chat/ }).click();
    await expect(page).toHaveURL(/#\/build\/[a-z0-9]+$/);
  });

  test('on the whole screen a game is as wide as the other games, and full width is an option that is remembered', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the width button is only there on wide screens');
    await page.setViewportSize({ width: 1400, height: 900 });
    await mockBuilder(page, [write('Wide', 'Here it is.')]);
    await open(page, '#/build');
    await page.getByRole('textbox', { name: /Describe your game|Beschrijf je spel/ }).fill('A game');
    await page.getByRole('button', { name: /^(Build it|Bouw het)$/ }).click();
    await expect(page.frameLocator('.bd-frame').getByRole('button', { name: 'Wide', exact: true })).toBeVisible();
    await page.getByRole('button', { name: /^(Full screen|Volledig scherm)$/ }).click();
    await expect(page).toHaveURL(/\/play$/);
    const stageWidth = () => page.locator('.bd-full .bd-stage').evaluate((el) => el.getBoundingClientRect().width);
    await expect(page.locator('.bd-full')).toHaveClass(/bd-narrow/);
    expect(await stageWidth()).toBeLessThanOrEqual(760);
    await page.getByRole('button', { name: /^(Full width|Volle breedte)$/ }).click();
    await expect(page.locator('.bd-full')).not.toHaveClass(/bd-narrow/);
    expect(await stageWidth()).toBe(1400);
    await expect(page.getByRole('button', { name: /^(Normal width|Normale breedte)$/ })).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(page.locator('.bd-full')).not.toHaveClass(/bd-narrow/);
    await page.getByRole('button', { name: /^(Normal width|Normale breedte)$/ }).click();
    await expect(page.locator('.bd-full')).toHaveClass(/bd-narrow/);
  });

  test('a game that breaks while it loads is fixed once by itself, not again after that fix', async ({ page, isMobile }) => {
    // on the kit: an error in init while the page loads is reported with its real message, also in Safari
    const broken = [{ t: 'tool', name: 'write_game' }, { t: 'game', html: KIT_GAME.replace('init(g) { g.lives = 3; }', 'init(g) { g.lives = g.missing.length; }'), title: 'Crash', kind: 'write', edits: 0 }, { t: 'text', d: 'Here.' }, { t: 'done' }];
    const seen = await mockBuilder(page, [broken, broken]);
    await open(page, '#/build');
    await page.getByRole('textbox', { name: /Describe your game|Beschrijf je spel/ }).fill('A game');
    await page.getByRole('button', { name: /^(Build it|Bouw het)$/ }).click();
    await expect.poll(() => seen.length).toBe(2);
    expect(seen[1].body.messages.at(-1).text).toMatch(/right after it started|meteen na het starten/);
    expect(seen[1].body.messages.at(-1).text).toContain('TypeError');
    expect(seen[1].body.messages.at(-1).text).toContain('length');
    if (isMobile) await page.getByRole('tab', { name: /Game|Spel/ }).click();
    await expect(page.locator('.bd-err')).toBeVisible();
    await expect(page.locator('.bd-ver')).toContainText('2');
    await page.waitForTimeout(500);
    expect(seen).toHaveLength(2);
    if (isMobile) await page.getByRole('tab', { name: /Chat/ }).click();
    await expect(page.locator('.bd-msg.me')).toHaveCount(2);
  });

  test('a game on the kit: start screen, input, score, the win screen and the best score in the app', async ({ page, isMobile }) => {
    const errors = watchErrors(page);
    await mockBuilder(page, [[{ t: 'tool', name: 'write_game' }, { t: 'game', html: KIT_GAME, title: 'Tapper', kind: 'write', edits: 0 }, { t: 'text', d: 'Tap away.' }, { t: 'done' }]]);
    await open(page, '#/build');
    await page.getByRole('textbox', { name: /Describe your game|Beschrijf je spel/ }).fill('A tapping game');
    await page.getByRole('button', { name: /^(Build it|Bouw het)$/ }).click();
    const frame = page.frameLocator('.bd-frame');
    await expect(frame.getByRole('heading', { name: 'Tapper' })).toBeVisible();
    await expect(frame.getByText('Tap three times.')).toBeVisible();
    await frame.getByRole('button', { name: /Play/ }).click();
    await expect(frame.locator('.kit-hud')).toBeVisible();
    await expect(frame.locator('.kit-pill').nth(1)).toHaveText('❤️❤️❤️');
    for (let i = 0; i < 3; i++) {
      if (isMobile) await frame.locator('canvas').tap({ position: { x: 150, y: 300 } });
      else await page.keyboard.press('Space');
      await page.waitForTimeout(120);
    }
    await expect(page.locator('.bd-score')).toHaveText(/3/);
    await expect(frame.getByRole('heading', { name: 'You win!' })).toBeVisible();
    await expect(frame.getByText('Three taps!')).toBeVisible();
    await expect(frame.getByText('New best!')).toBeVisible();
    await expect(page.locator('.bd-title small')).toContainText('3');
    // play again starts a fresh round
    await frame.getByRole('button', { name: /Play again/ }).click();
    await expect(frame.locator('.kit-pill').first()).toHaveText('⭐ 0');
    expect(errors).toEqual([]);
  });

  test('add to my games: on the home screen, a round gives XP, an update after a change, and removing it', async ({ page, isMobile }) => {
    const errors = watchErrors(page);
    await mockBuilder(page, [
      [{ t: 'tool', name: 'write_game' }, { t: 'game', html: KIT_GAME, title: 'Tapper', kind: 'write', edits: 0 }, { t: 'text', d: 'Tap away.' }, { t: 'done' }],
      [{ t: 'tool', name: 'edit_game' }, { t: 'game', html: game('Tap Faster'), title: 'Tapper', kind: 'edit', edits: 1 }, { t: 'text', d: 'Faster now.' }, { t: 'done' }],
    ]);
    await open(page, '#/build');
    await page.getByRole('textbox', { name: /Describe your game|Beschrijf je spel/ }).fill('A tapping game');
    await page.getByRole('button', { name: /^(Build it|Bouw het)$/ }).click();
    await expect(page.frameLocator('.bd-frame').getByRole('heading', { name: 'Tapper' })).toBeVisible();
    if (isMobile) await page.getByRole('tab', { name: /^(Game|Spel)/ }).click();
    const shelf = page.locator('.bd-shelf');
    await expect(shelf).toHaveAttribute('aria-label', 'Add to My games on the home screen');
    await shelf.click();
    await expect(shelf).toHaveAttribute('aria-label', 'In My games on the home screen');
    await page.locator('.toast').getByRole('button', { name: 'Show' }).click();

    // the home screen: a section with the game, its emoji and an AI badge
    const section = page.getByRole('region', { name: 'My games' });
    await expect(section.locator('.my-tile')).toHaveCount(1);
    await expect(section.locator('.my-tile')).toContainText('Tapper');
    await expect(section.locator('.my-glyph')).toHaveText('👆');
    const xp0 = await page.evaluate(() => App.progress.stats().xp);
    await section.locator('.my-tile').click();
    await expect(page).toHaveURL(/#\/my\//);
    const frame = page.frameLocator('.bd-frame');
    await expect(frame.getByRole('heading', { name: 'Tapper' })).toBeVisible();
    await page.waitForTimeout(2100); // a round shorter than 2 seconds gives no XP
    await frame.getByRole('button', { name: /Play/ }).click();
    for (let i = 0; i < 3; i++) {
      if (isMobile) await frame.locator('canvas').tap({ position: { x: 150, y: 300 } });
      else await page.keyboard.press('Space');
      await page.waitForTimeout(120);
    }
    await expect(frame.getByRole('heading', { name: 'You win!' })).toBeVisible();
    await expect(page.locator('.toast').filter({ hasText: '+8 XP' })).toContainText('New best: 3');
    await expect(page.locator('.bd-best')).toHaveText('Best 3');
    expect(await page.evaluate(() => App.progress.stats().xp)).toBe(xp0 + 8);

    // a change in the studio doesn't reach the home screen until the player updates it
    await page.getByRole('button', { name: 'Change with AI' }).click();
    if (isMobile) await page.getByRole('tab', { name: /^Chat/ }).click();
    await page.getByRole('textbox', { name: /Message to the AI/ }).fill('Make it faster');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.locator('.bd-ver')).toContainText('2');
    if (isMobile) await page.getByRole('tab', { name: /^(Game|Spel)/ }).click();
    await expect(shelf).toHaveAttribute('aria-label', /My games has version 1: replace it with version 2/);
    await shelf.click();
    await expect(page.locator('.toast').filter({ hasText: 'My games now plays version 2' })).toBeVisible();
    await expect(shelf).toHaveAttribute('aria-label', 'In My games on the home screen');
    const id = await page.evaluate(() => location.hash.split('/')[2]);
    await page.goto('/#/my/' + id);
    await expect(page.frameLocator('.bd-frame').getByRole('button', { name: 'Tap Faster' })).toBeVisible();

    // removing it from My games keeps the game in Build with AI
    await page.goto('/#/build/' + id);
    if (isMobile) await page.getByRole('tab', { name: /^(Game|Spel)/ }).click();
    await page.locator('.bd-shelf').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
    await expect(page.locator('.bd-shelf')).toHaveAttribute('aria-label', 'Add to My games on the home screen');
    await page.goto('/#/');
    await expect(page.locator('main.home:not(#wc-content) .search')).toBeVisible();
    await expect(page.getByRole('region', { name: 'My games' })).toHaveCount(0);
    expect(await page.evaluate((pid) => App.store.get('build:index', []).some((r) => r.id === pid), id)).toBe(true);
    expect(errors).toEqual([]);
  });

  test('an icon for the game: drawn by the AI, or an emoji, and shown in My games', async ({ page, isMobile }) => {
    const errors = watchErrors(page);
    const seen = await mockBuilder(page, [
      [{ t: 'tool', name: 'write_game' }, { t: 'game', html: KIT_GAME, title: 'Tapper', kind: 'write', edits: 0 }, { t: 'text', d: 'Tap away.' }, { t: 'done' }],
    ]);
    await open(page, '#/build');
    await page.getByRole('textbox', { name: /Describe your game|Beschrijf je spel/ }).fill('A tapping game');
    await page.getByRole('button', { name: /^(Build it|Bouw het)$/ }).click();
    await expect(page.frameLocator('.bd-frame').getByRole('heading', { name: 'Tapper' })).toBeVisible();
    if (isMobile) await page.getByRole('tab', { name: /^Chat/ }).click();

    // a suggestion while the game has no icon; the AI draws one from a wish
    await page.getByRole('button', { name: 'Make an icon' }).click();
    const dlg = page.getByRole('dialog');
    await dlg.getByRole('textbox', { name: 'What should the icon show?' }).fill('a hand with a star');
    await dlg.getByRole('button', { name: 'Let AI draw it' }).click();
    await expect(dlg.locator('.bd-icon-prev img')).toHaveAttribute('src', /^data:image\/svg\+xml/);
    expect(seen.at(-1).body).toMatchObject({ icon: true, title: 'Tapper', hint: 'a hand with a star' });
    expect(seen.at(-1).body.html).toContain('Kit.game');
    await dlg.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('button', { name: 'Make an icon' })).toHaveCount(0);
    const id = await page.evaluate(() => location.hash.split('/')[2]);
    expect(await page.evaluate((pid) => App.store.get('build:index', []).find((r) => r.id === pid).art.type, id)).toBe('svg');

    // in My games on the home screen, as an image
    if (isMobile) await page.getByRole('tab', { name: /^(Game|Spel)/ }).click();
    await page.locator('.bd-shelf').click();
    await expect(page.locator('.bd-shelf')).toHaveAttribute('aria-label', 'In My games on the home screen');
    await page.goto('/#/');
    const section = page.getByRole('region', { name: 'My games' });
    await expect(section.locator('.my-art')).toHaveAttribute('src', /^data:image\/svg\+xml/);

    // a photo stays on the device: it never goes to the gallery
    expect(await page.evaluate(() => App.builder.galleryArt({ type: 'img', data: 'data:image/jpeg;base64,AAAA' }))).toBeNull();

    // an emoji instead, through the menu
    await page.goto('/#/build/' + id);
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Icon', exact: true }).click();
    await expect(page.getByRole('dialog').locator('.bd-icon-prev')).toBeVisible(); // the menu has closed
    await page.getByRole('dialog').getByRole('button', { name: 'Emoji', exact: true }).click();
    await page.getByRole('dialog').getByRole('textbox', { name: 'Emoji' }).fill('🐸');
    await expect(page.getByRole('dialog').locator('.bd-icon-prev .my-glyph')).toHaveText('🐸');
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await page.goto('/#/');
    await expect(page.getByRole('region', { name: 'My games' }).locator('.my-glyph')).toHaveText('🐸');
    expect(errors).toEqual([]);
  });

  test('a game whose script does not parse: the AI and the banner hear what is missing and where, in every browser', async ({ page, isMobile }) => {
    const broken = game('Frog').replace('let n = 0;', 'let n = 0;\nfunction hop() {\n  if (n) {\n    n++;\n}');
    const reply = [{ t: 'tool', name: 'write_game' }, { t: 'game', html: broken, title: 'Frog', kind: 'write', edits: 0 }, { t: 'done' }];
    // the first error of a new game goes back to the AI by itself; its "fix" here is the same game, so the banner shows
    const seen = await mockBuilder(page, [reply, reply]);
    await open(page, '#/build');
    await page.getByRole('textbox', { name: /Describe your game|Beschrijf je spel/ }).fill('A frog');
    await page.getByRole('button', { name: /^(Build it|Bouw het)$/ }).click();
    const banner = page.locator('.bd-err');
    await expect(banner).toContainText('SyntaxError: Unexpected end of input (missing })');
    await expect(banner).toContainText(/(line|regel) 3(?!\d)/);
    expect(seen).toHaveLength(2);
    const asked = seen[1].body.messages.at(-1).text;
    expect(asked).toContain('Unexpected end of input (missing })');
    expect(asked).toMatch(/line 3(?!\d)/);
    if (isMobile) await page.getByRole('tab', { name: /^(Game|Spel)/ }).click(); // the chat tab shows the AI's answer
    await expect(page.frameLocator('.bd-frame').getByRole('button', { name: 'Frog', exact: true })).toBeVisible();
  });

  test('out of credits: the chat explains it and offers to sign in', async ({ page }) => {
    await mockBuilder(page, [{ status: 429, error: 'limit' }]);
    await open(page, '#/build');
    await page.getByRole('textbox', { name: /Describe your game|Beschrijf je spel/ }).fill('A game');
    await page.getByRole('button', { name: /^(Build it|Bouw het)$/ }).click();
    const fail = page.locator('.bd-fail');
    await expect(fail).toContainText(/credits|tegoed/);
    await expect(fail.getByRole('button', { name: /Sign in|Inloggen/ })).toBeVisible();
    await expect(fail.getByRole('button', { name: /Try again|Opnieuw proberen/ })).toHaveCount(0);
  });

  test('the more button on a row in Your games renames and deletes a game without opening it', async ({ page }) => {
    await mockBuilder(page, []);
    await open(page, '#/build');
    await page.evaluate(() => { App.builder.create('Paper Wings'); App.builder.create('Jumping Frog'); });
    await expect(page.locator('.bd-row')).toHaveCount(2);
    await page.getByRole('button', { name: /^(More for|Meer voor) Paper Wings$/ }).click();
    await page.getByRole('button', { name: /^(Rename|Hernoemen)$/ }).click();
    await page.getByRole('textbox', { name: /^(Name|Naam)$/ }).fill('Paper Planes');
    await page.getByRole('button', { name: /^(Save|Opslaan)$/ }).click();
    await expect(page.locator('.bd-row').filter({ hasText: 'Paper Planes' })).toHaveCount(1);
    expect(await page.evaluate(() => location.hash)).toBe('#/build');
    await page.getByRole('button', { name: /^(More for|Meer voor) Jumping Frog$/ }).click();
    await page.getByRole('button', { name: /^(Delete|Verwijderen)$/ }).click();
    await page.getByRole('button', { name: /^(Delete|Verwijderen)$/ }).click();
    await expect(page.locator('.bd-row')).toHaveCount(1);
    await expect(page.locator('.bd-row')).toContainText('Paper Planes');
    expect(await page.evaluate(() => App.store.get('build:index', []).map((r) => r.title))).toEqual(['Paper Planes']);
  });

  test('without a configured function the screen says so instead of failing', async ({ page }) => {
    await page.route('**/js/config.js', (route) => route.fulfill({ body: CONFIG.replace("url: '/__ai'", "url: ''"), contentType: 'text/javascript' }));
    await open(page, '#/build');
    await expect(page.locator('.bd-warn')).toContainText(/not set up|nog niet ingesteld/);
    await expect(page.getByRole('button', { name: /^(Build it|Bouw het)$/ })).toBeDisabled();
  });

  test('pick a model; a model that fails is replaced and its text is dropped', async ({ page }) => {
    const errors = watchErrors(page);
    const seen = await mockBuilder(page, [[
      { t: 'model', id: 'groq', label: 'Groq', free: true }, { t: 'text', d: 'Half an ans' }, { t: 'reset' },
      { t: 'model', id: 'gemini-flash', label: 'Gemini Flash', free: true }, ...write('Hop', 'I made Hop.'),
    ]]);
    await open(page, '#/build');
    await page.getByRole('textbox', { name: /Describe your game|Beschrijf je spel/ }).fill('A jumping game');
    await page.getByRole('button', { name: /^(Build it|Bouw het)$/ }).click();
    await expect(page.frameLocator('.bd-frame').getByRole('button', { name: 'Hop' })).toBeVisible();
    expect(seen[0].body.model).toBe('auto');
    if (await page.getByRole('tab', { name: /Chat/ }).isVisible()) await page.getByRole('tab', { name: /Chat/ }).click();
    const reply = page.locator('.bd-msg.ai').last();
    await expect(reply.locator('.bd-text')).toHaveText('I made Hop. Have fun!');
    await expect(reply.locator('.bd-model')).toHaveText('Gemini Flash');

    // the menu: AI model, Automatic by default; pick Groq for the next message
    await page.getByRole('button', { name: /^(More|Meer)$/ }).click();
    await page.getByRole('button', { name: /AI model: Automatic|AI-model: Automatisch/ }).click();
    await expect(page.getByRole('button', { name: /Automatic|Automatisch/ })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: /^Groq/ }).click();
    await page.getByRole('textbox', { name: /Message to the AI|Bericht aan de AI/ }).fill('Make it faster');
    await page.getByRole('button', { name: /^(Send|Versturen)$/ }).click();
    await expect.poll(() => seen.length).toBe(2);
    expect(seen[1].body.model).toBe('groq');
    expect(errors).toEqual([]);
  });

  /* Publishing in the gallery: three tests must pass (the game works, you played it to the end, the AI checked it).
     The server side is stubbed in the page (App.online); its SQL is in server/migrations/2026-12-ai-gallery.sql. */
  const PUB_GAME = `<!DOCTYPE html><html><head><title>Hop</title></head><body><h1 id="t">Hop 0</h1><button id="end">End</button>
<script>let n = 0; addEventListener('pointerdown', () => { n++; t.textContent = 'Hop ' + n; }); addEventListener('keydown', () => { n++; t.textContent = 'Hop ' + n; });
end.onclick = (e) => { e.stopPropagation(); playdeck.gameOver({ score: n, win: true }); };</script></body></html>`;
  const STILL_GAME = `<!DOCTYPE html><html><head><title>Still</title></head><body><h1>Nothing happens here</h1><button id="end">End</button>
<script>end.onclick = () => playdeck.gameOver({ score: 1 });</script></body></html>`;
  /* A game that opens on a start screen, like many AI games: the screen comes a moment after loading, the sound button
     comes first, and nothing moves or listens until "Speel Nu" is pressed. */
  const START_GAME = `<!DOCTYPE html><html lang="nl"><head><title>Vleugels</title><style>html,body{margin:0;height:100%;overflow:hidden;background:#7ab8f5}
canvas{display:block}#ov{position:fixed;inset:0;display:flex;align-items:center;justify-content:center}.card{background:#f3eadb;padding:16px;border-radius:12px;text-align:center}</style></head>
<body><canvas id="c"></canvas><script>
const c = document.getElementById('c'), x = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight;
let run = false, y = 40, v = 0;
setTimeout(() => {
  const ov = document.createElement('div'); ov.id = 'ov';
  ov.innerHTML = '<div class="card"><button id="snd">Geluid aan</button><h1>Papieren Vleugels</h1><button id="go">Speel Nu</button></div>';
  document.body.append(ov);
  document.getElementById('snd').onclick = (e) => { e.target.textContent = 'Geluid uit'; };
  document.getElementById('go').onclick = () => { ov.remove(); run = true; requestAnimationFrame(loop); };
}, 1200);
addEventListener('keydown', (e) => { if (run && e.key === ' ') v = -4; });
function loop() { v += 0.2; y = Math.min(y + v, c.height - 10); x.fillStyle = '#7ab8f5'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.fillRect(60, y, 30, 12); if (run) requestAnimationFrame(loop); }
</script></body></html>`;
  const writeHtml = (title, html) => [{ t: 'status', s: 'thinking' }, { t: 'tool', name: 'write_game' }, { t: 'game', html, title, kind: 'write', edits: 0 }, { t: 'text', d: 'Here it is.' }, { t: 'done', stop: 'end_turn' }];
  /** Signed in, with the gallery's server functions answered in the page. */
  async function stubServer(page) {
    await page.evaluate(() => {
      window.__calls = [];
      App.online.enabled = () => true;
      App.online.canRank = () => true;
      App.online.call = async (fn, args) => { window.__calls.push({ fn, args }); return fn === 'sk_ai_publish' ? { id: 'x', code: 'hop1234' } : { ok: true }; };
    });
  }
  const openPublish = async (page) => {
    await page.getByRole('button', { name: /^(More|Meer)$/ }).click();
    await page.locator('.bd-menu-item', { hasText: /Publish in the gallery|Publiceren in de galerij/ }).click();
  };

  test('publish: the game is tested, must be played to the end, and the AI checks it before it goes in the gallery', async ({ page }) => {
    const errors = watchErrors(page);
    const seen = await mockBuilder(page, [writeHtml('Hop', PUB_GAME)], [{ ok: false, problems: [{ kind: 'network', text: 'Remove the link.' }] }]);
    await open(page, '#/build');
    await page.getByRole('textbox', { name: /Describe your game|Beschrijf je spel/ }).fill('A hopping game');
    await page.getByRole('button', { name: /^(Build it|Bouw het)$/ }).click();
    await expect(page.frameLocator('.bd-frame').locator('#t')).toHaveText('Hop 0');
    await stubServer(page);
    // an icon drawn by the AI: it goes along to the check and the gallery
    await page.getByRole('button', { name: /^(More|Meer)$/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Icon', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Let AI draw it' }).click();
    await expect(page.getByRole('dialog').locator('.bd-icon-prev img')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();

    await openPublish(page);
    await expect(page.locator('.bd-pub-icon')).toContainText('This icon goes along');
    const tests = page.locator('.bd-test');
    await expect(tests).toHaveCount(3);
    // 1. the test run: starts, shows something, changes on input, no errors
    await expect(tests.nth(0)).toHaveClass(/ok/, { timeout: 15000 });
    // 2. not played yet: publishing waits
    await expect(tests.nth(1)).not.toHaveClass(/ok/);
    const publishBtn = page.locator('.bd-pub .actions .btn.primary');
    await expect(publishBtn).toBeDisabled();
    await tests.nth(1).getByRole('button', { name: /Play now|Nu spelen/ }).click();
    await expect(page.locator('.modal')).toHaveCount(0);
    await page.frameLocator('.bd-frame').getByRole('button', { name: 'End' }).click();
    await openPublish(page);
    await expect(tests.nth(0)).toHaveClass(/ok/, { timeout: 15000 });
    await expect(tests.nth(1)).toHaveClass(/ok/);
    await expect(publishBtn).toBeEnabled();

    // 3. the AI finds a problem: shown, nothing published, the fix goes to the chat
    await publishBtn.click();
    await expect(tests.nth(2)).toHaveClass(/fail/);
    await expect(tests.nth(2)).toContainText('Remove the link.');
    expect(await page.locator('.bd-pub').innerText()).not.toMatch(/\bnull\b/);
    expect(seen.at(-1).body).toMatchObject({ review: true, title: 'Hop', html: PUB_GAME, art: { type: 'svg', data: ICON_SVG } });
    expect(seen.at(-1).auth).toBe('Bearer player-token');
    expect(await page.evaluate(() => window.__calls.filter((c) => c.fn === 'sk_ai_publish').length)).toBe(0);

    // the next check passes: published with the ticket and what the tests found
    await publishBtn.click();
    await expect(page.locator('.bd-pub-done')).toContainText(/in the gallery|in de galerij/);
    const pub = await page.evaluate(() => window.__calls.find((c) => c.fn === 'sk_ai_publish').args);
    expect(pub).toMatchObject({ p_title: 'Hop', p_html: PUB_GAME, p_ticket: '1999999999.' + 'a'.repeat(64), p_test: { v: 1, works: true, played: true, seen: true, changed: true, errors: 0 }, p_art: { type: 'svg', data: ICON_SVG } });
    await page.getByRole('button', { name: /^(View|Bekijken)$/ }).click();
    await expect(page).toHaveURL(/#\/c\/hop1234$/);
    // back in the studio the menu points to the gallery
    await page.goBack();
    await page.getByRole('button', { name: /^(More|Meer)$/ }).click();
    await expect(page.locator('.bd-menu-item', { hasText: /In the gallery|In de galerij/ })).toBeVisible();
    expect(errors.filter((e) => !/rest\/v1|Failed to fetch|NetworkError|Load failed|Preflight response is not successful/.test(e))).toEqual([]);
  });

  test('publish: a game that does not respond to the player does not pass the test run', async ({ page }) => {
    await mockBuilder(page, [writeHtml('Still', STILL_GAME)]);
    await open(page, '#/build');
    await page.getByRole('textbox', { name: /Describe your game|Beschrijf je spel/ }).fill('A still game');
    await page.getByRole('button', { name: /^(Build it|Bouw het)$/ }).click();
    await expect(page.frameLocator('.bd-frame').getByRole('heading')).toHaveText('Nothing happens here');
    await stubServer(page);
    await openPublish(page);
    const works = page.locator('.bd-test').first();
    await expect(works).toHaveClass(/fail/, { timeout: 15000 });
    await expect(works).toContainText(/Nothing changed|Er veranderde niets/);
    await expect(works.getByRole('button', { name: /Fix with AI|Laat AI het oplossen/ })).toBeVisible();
    await expect(page.locator('.bd-pub .actions .btn.primary')).toBeDisabled();
  });

  test('publish: a game with a start screen passes the test run: the probe waits for it and presses Speel Nu', async ({ page }) => {
    await mockBuilder(page, [writeHtml('Vleugels', START_GAME)]);
    await open(page, '#/build');
    await page.getByRole('textbox', { name: /Describe your game|Beschrijf je spel/ }).fill('A paper plane game');
    await page.getByRole('button', { name: /^(Build it|Bouw het)$/ }).click();
    await expect(page.frameLocator('.bd-frame').getByRole('button', { name: 'Speel Nu' })).toBeVisible();
    await stubServer(page);
    await openPublish(page);
    const works = page.locator('.bd-test').first();
    await expect(works).toHaveClass(/ok/, { timeout: 20000 });
    await expect(works).not.toContainText(/nothing to see|niets te zien/i);
  });

  test('an AI game in the gallery: a card, the tests it passed, play it and your own copy', async ({ page }) => {
    await mockBuilder(page, []);
    await open(page, '#/');
    const row = { code: 'hop1234', game: 'ai', title: 'Hop', data: { v: 1, kb: 1, art: { type: 'svg', data: ICON_SVG } }, check: 'tested', proof: { v: 1, works: true, played: true }, created_at: new Date().toISOString(), author: 'Anna', avatar: '🦊', author_code: 'A1', plays: 5, finishes: 2, likes: 1, trend: 1 };
    await page.evaluate(({ row, html }) => {
      window.__calls = [];
      App.online.enabled = () => true;
      App.online.rpc = async (fn, args) => {
        window.__calls.push({ fn, args });
        if (fn === 'sk_gallery') return [row];
        if (fn === 'sk_creation_get') return { ...row, board: [{ name: 'Bram', avatar: '🐻', score: 7 }] };
        if (fn === 'sk_ai_game') return { code: row.code, html };
        return null;
      };
      App.online.call = async (fn, args) => { window.__calls.push({ fn, args }); return fn === 'sk_creation_me' ? { played: false, finished: false, liked: false, mine: false } : { ok: true }; };
    }, { row, html: PUB_GAME });

    await page.evaluate(() => { location.hash = '#/gallery/ai'; });
    const card = page.locator('.mk-card');
    await expect(card).toHaveCount(1);
    await expect(card).toContainText(/Made with AI|Gemaakt met AI/);
    await expect(card.locator('.mk-thumb.ai img.mk-ai-art')).toHaveAttribute('src', /^data:image\/svg\+xml/);
    expect(await page.evaluate(() => window.__calls.find((c) => c.fn === 'sk_gallery').args.p_game)).toBe('ai');

    await card.click();
    await expect(page.locator('.mk-h1')).toHaveText('Hop');
    await expect(page.locator('.mk-tested li')).toHaveCount(3);
    await expect(page.locator('.mk-board')).toContainText('Bram');
    await expect(page.locator('.mk-detail')).toBeVisible();
    expect(await page.locator('.page-wrap, main').first().innerText()).not.toMatch(/\bnull\b/);

    await page.getByRole('button', { name: /^(Play|Spelen)$/ }).click();
    await expect(page).toHaveURL(/#\/play\/hop1234$/);
    const frame = page.frameLocator('.bd-frame');
    await expect(frame.locator('#t')).toHaveText('Hop 0');
    await frame.locator('#t').click();
    await frame.getByRole('button', { name: 'End' }).click();
    await expect(page.locator('.modal h2')).toHaveText(/Well played|Goed gespeeld/);
    const fin = await page.evaluate(() => window.__calls.find((c) => c.fn === 'sk_creation_finish').args);
    expect(fin).toMatchObject({ p_code: 'hop1234', p_score: 2, p_better: 'max' }); // the tap and the press on End
    await page.getByRole('button', { name: /Like or share|Liken of delen/ }).click();
    await expect(page).toHaveURL(/#\/c\/hop1234$/);

    await page.getByRole('button', { name: /Make your own version|Maak je eigen versie/ }).click();
    await expect(page).toHaveURL(/#\/build\/[a-z0-9]+$/);
    await expect(page.locator('.bd-title b')).toHaveText('Hop');
    await expect(page.frameLocator('.bd-frame').locator('#t')).toHaveText('Hop 0');
    // the copy keeps the game's icon
    expect(await page.evaluate(() => App.builder.get(location.hash.split('/')[2]).art)).toEqual({ type: 'svg', data: ICON_SVG });
  });
});

