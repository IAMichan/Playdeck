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
async function mockBuilder(page, replies, reviews) {
  const seen = [];
  let left = 8;
  await page.route('**/js/config.js', (route) => route.fulfill({ body: CONFIG, contentType: 'text/javascript' }));
  await page.route('**/__ai', async (route) => {
    const body = route.request().postDataJSON();
    if (body.quota) return route.fulfill({ json: { left, limit: 8, models: [{ id: 'gemini-flash', label: 'Gemini Flash', free: true }, { id: 'groq', label: 'Groq', free: true }, { id: 'claude', label: 'Claude', free: false }] } });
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

  /* Publishing in the gallery: three tests must pass (the game works, you played it to the end, the AI checked it).
     The server side is stubbed in the page (App.online); its SQL is in server/migrations/2026-12-ai-gallery.sql. */
  const PUB_GAME = `<!DOCTYPE html><html><head><title>Hop</title></head><body><h1 id="t">Hop 0</h1><button id="end">End</button>
<script>let n = 0; addEventListener('pointerdown', () => { n++; t.textContent = 'Hop ' + n; }); addEventListener('keydown', () => { n++; t.textContent = 'Hop ' + n; });
end.onclick = (e) => { e.stopPropagation(); playdeck.gameOver({ score: n, win: true }); };</script></body></html>`;
  const STILL_GAME = `<!DOCTYPE html><html><head><title>Still</title></head><body><h1>Nothing happens here</h1><button id="end">End</button>
<script>end.onclick = () => playdeck.gameOver({ score: 1 });</script></body></html>`;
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

    await openPublish(page);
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
    expect(seen.at(-1).body).toMatchObject({ review: true, title: 'Hop', html: PUB_GAME });
    expect(seen.at(-1).auth).toBe('Bearer player-token');
    expect(await page.evaluate(() => window.__calls.filter((c) => c.fn === 'sk_ai_publish').length)).toBe(0);

    // the next check passes: published with the ticket and what the tests found
    await publishBtn.click();
    await expect(page.locator('.bd-pub-done')).toContainText(/in the gallery|in de galerij/);
    const pub = await page.evaluate(() => window.__calls.find((c) => c.fn === 'sk_ai_publish').args);
    expect(pub).toMatchObject({ p_title: 'Hop', p_html: PUB_GAME, p_ticket: '1999999999.' + 'a'.repeat(64), p_test: { v: 1, works: true, played: true, seen: true, changed: true, errors: 0 } });
    await page.getByRole('button', { name: /^(View|Bekijken)$/ }).click();
    await expect(page).toHaveURL(/#\/c\/hop1234$/);
    // back in the studio the menu points to the gallery
    await page.goBack();
    await page.getByRole('button', { name: /^(More|Meer)$/ }).click();
    await expect(page.locator('.bd-menu-item', { hasText: /In the gallery|In de galerij/ })).toBeVisible();
    expect(errors.filter((e) => !/rest\/v1|Failed to fetch|NetworkError|Load failed/.test(e))).toEqual([]);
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

  test('an AI game in the gallery: a card, the tests it passed, play it and your own copy', async ({ page }) => {
    await mockBuilder(page, []);
    await open(page, '#/');
    const row = { code: 'hop1234', game: 'ai', title: 'Hop', data: { v: 1, kb: 1 }, check: 'tested', proof: { v: 1, works: true, played: true }, created_at: new Date().toISOString(), author: 'Anna', avatar: '🦊', author_code: 'A1', plays: 5, finishes: 2, likes: 1, trend: 1 };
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
    await expect(card.locator('.mk-thumb.ai')).toBeVisible();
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
  });
});

