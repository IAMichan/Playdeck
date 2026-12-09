import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { stubVotes, watchErrors } from './helpers.mjs';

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

/** The mocked function: answers the credits question and every build with the next of these replies. */
async function mockBuilder(page, replies) {
  const seen = [];
  let left = 8;
  await page.route('**/js/config.js', (route) => route.fulfill({ body: CONFIG, contentType: 'text/javascript' }));
  await page.route('**/__ai', async (route) => {
    const body = route.request().postDataJSON();
    if (body.quota) return route.fulfill({ json: { left, limit: 8, models: [{ id: 'gemini-flash', label: 'Gemini Flash', free: true }, { id: 'groq', label: 'Groq', free: true }, { id: 'claude', label: 'Claude', free: false }] } });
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
const write = (label, text) => [{ t: 'status', s: 'thinking' }, { t: 'text', d: text }, { t: 'tool', name: 'write_game' }, { t: 'code', n: 1400, lines: 30 },
  { t: 'game', html: game(label), title: label, kind: 'write', edits: 0 }, { t: 'text', d: ' Have fun!' }, { t: 'done', stop: 'end_turn' }];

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
    const seen = await mockBuilder(page, [write('Breaker', 'Here it is.'), write('Breaker', 'Fixed.')]);
    await open(page, '#/build');
    await page.getByRole('textbox', { name: /Describe your game|Beschrijf je spel/ }).fill('A game');
    await page.getByRole('button', { name: /^(Build it|Bouw het)$/ }).click();
    const frame = page.frameLocator('.bd-frame');
    await frame.getByRole('button', { name: 'Break', exact: true }).click();
    const banner = page.locator('.bd-err');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('missingFunction');
    await banner.getByRole('button', { name: /Fix with AI|Laat AI het oplossen/ }).click();
    await expect.poll(() => seen.length).toBe(2);
    expect(seen[1].body.messages.at(-1).text).toContain('missingFunction');
    if (!isMobile) await expect(page.locator('.bd-msg.ai').last()).toContainText('Fixed.');

    if (isMobile) await page.getByRole('tab', { name: /Game|Spel/ }).click();
    await page.getByRole('button', { name: /^(Full screen|Volledig scherm)$/ }).click();
    await expect(page).toHaveURL(/\/play$/);
    await expect(page.frameLocator('.bd-frame').getByRole('button', { name: 'Breaker', exact: true })).toBeVisible();
    await page.getByRole('button', { name: /Back to the chat|Terug naar de chat/ }).click();
    await expect(page).toHaveURL(/#\/build\/[a-z0-9]+$/);
  });

  test('a game whose script does not parse: the banner says what is missing and where, in every browser', async ({ page }) => {
    const broken = game('Frog').replace('let n = 0;', 'let n = 0;\nfunction hop() {\n  if (n) {\n    n++;\n}');
    await mockBuilder(page, [[{ t: 'tool', name: 'write_game' }, { t: 'game', html: broken, title: 'Frog', kind: 'write', edits: 0 }, { t: 'done' }]]);
    await open(page, '#/build');
    await page.getByRole('textbox', { name: /Describe your game|Beschrijf je spel/ }).fill('A frog');
    await page.getByRole('button', { name: /^(Build it|Bouw het)$/ }).click();
    const banner = page.locator('.bd-err');
    await expect(banner).toContainText('SyntaxError: Unexpected end of input (missing })');
    await expect(banner).toContainText(/(line|regel) 3(?!\d)/);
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
});
