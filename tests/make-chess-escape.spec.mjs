import { test, expect } from '@playwright/test';
import { skipIntros, watchErrors, autoLoad } from './helpers.mjs';

// these tests read the games' editors directly: load the game files (lazy loading, js/core/loader.js)
test.beforeEach(({ page }) => autoLoad(page, ['chess-puzzles', 'escape-room']));

/* Make for Chess Puzzles ('unique': the first move is the only one that forces mate) and Escape room ('beaten': the
   maker plays it out in Test). Valid and broken creations through App.creator.check, then the editors and playing
   a shared link through the UI. */

/** App.creator.check of a creation; returns ok and the state per check item. */
const check = (page, game, data, title = 'My creation', proof = false) => page.evaluate(({ game, data, title, proof }) => {
  const g = App.byId[game];
  const d = { title, data, proof: proof ? { hash: App.creator.fingerprint(data), win: true } : null };
  const r = App.creator.check(g, d);
  return { ok: r.ok, items: Object.fromEntries(r.items.map((i) => [i.id, i.state])), msgs: r.items.filter((i) => i.msg).map((i) => i.msg) };
}, { game, data, title, proof });

/* ---------- Chess Puzzles ---------- */
const BACK_RANK = { v: 1, fen: '2r3k1/5ppp/8/8/8/8/4RPPP/4R1K1 w', line: ['e2e8', 'c8e8', 'e1e8'] }; // mate in 2 from the bank

test('chess puzzles: the check proves a unique key move and refuses broken puzzles', async ({ page }) => {
  await page.goto('./');
  let r = await check(page, 'chess-puzzles', BACK_RANK);
  expect(r.ok, r.msgs.join(' ')).toBe(true);
  expect(r.items.unique).toBe('ok');
  // a mate in 3 from the bank
  r = await check(page, 'chess-puzzles', { v: 1, fen: 'r4rk1/5Npp/8/8/8/1Q6/5PPP/6K1 w', line: ['f7h6', 'g8h8', 'b3g8', 'f8g8', 'h6f7'] });
  expect(r.ok, r.msgs.join(' ')).toBe(true);
  // two rooks: both reach the back rank, so the key is not unique
  r = await check(page, 'chess-puzzles', { v: 1, fen: '6k1/5ppp/8/8/8/8/5PPP/R2R2K1 w', line: ['d1d8'] });
  expect(r.items.rules).toBe('ok');
  expect(r.items.unique).toBe('fail');
  // a line that does not end in mate, an impossible move, no solution, a damaged position, nonsense
  for (const data of [
    { v: 1, fen: BACK_RANK.fen, line: ['e2e8', 'c8e8'] },
    { v: 1, fen: BACK_RANK.fen, line: ['e2e9'] },
    { v: 1, fen: BACK_RANK.fen, line: ['a1a8'] },
    { v: 1, fen: BACK_RANK.fen, line: [] },
    { v: 1, fen: '9/8/8/8/8/8/8/8 w', line: ['e2e8'] },
    { v: 1, fen: '8/8/8/8/8/8/8/8 w', line: ['e2e8'] },
    { v: 1, fen: 'K7/8/8/8/8/8/8/7k w', line: 'e2e8' },
    { v: 1, fen: '6k1/8/8/8/8/8/8/R5K1 b', line: ['g8g7'] }, // a legal move, but no mate
    null,
  ]) {
    const x = await check(page, 'chess-puzzles', data);
    expect(x.ok, JSON.stringify(data)).toBe(false);
    expect(x.items.rules, JSON.stringify(data)).toBe('fail');
  }
  // the side that is not to move may not be in check
  r = await check(page, 'chess-puzzles', { v: 1, fen: '6k1/8/8/8/8/8/8/r5K1 b', line: ['a1a2'] });
  expect(r.msgs.join(' ')).toContain('is in check');
});

test('chess puzzles: set up a position, record the solution, share it and solve it', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/make/chess-puzzles');
  await expect(page).toHaveURL(/#\/edit\//);
  const id = page.url().split('#/edit/')[1];
  const sq = (name) => page.locator(`.mk-cp-grid .ch-sq[aria-label^="${name}"]`);

  // the blank board has the two kings; add a rook and three pawns by picking from the palette and tapping
  await page.getByRole('button', { name: 'Clear board' }).click();
  await page.getByRole('button', { name: 'white rook', exact: true }).click();
  await sq('d1').click();
  await page.getByRole('button', { name: 'black pawn', exact: true }).click();
  for (const s of ['f7', 'g7', 'h7']) await sq(s).click();
  // drag a knight from the palette onto b1, then drag it off the board again
  const drag = async (from, to) => {
    // the palette and the bottom rows of the board in view. Through the DOM: the editor rebuilds the palette on every
    // render (also when the check finishes), so a locator waiting for it to be stable can lose it on a slow machine.
    await page.evaluate(() => document.querySelector('.mk-cp-palette').scrollIntoView({ block: 'nearest', behavior: 'instant' }));
    // a palette button replaced while it is measured has no box: measure the new one
    const box = async (l) => { for (let i = 0; i < 40; i++) { const r = await l.boundingBox().catch(() => null); if (r) return r; await page.waitForTimeout(50); } throw new Error('no box'); };
    const a = await box(from), b = to ? await box(to) : { x: 2, y: 2, width: 0, height: 0 };
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 + 20, { steps: 3 });
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 });
    await page.mouse.up();
  };
  await drag(page.getByRole('button', { name: 'white knight', exact: true }), sq('b1'));
  await expect(sq('b1')).toHaveAttribute('aria-label', 'b1, white knight');
  await drag(sq('b1'), null);
  await expect(sq('b1')).toHaveAttribute('aria-label', 'b1');
  await expect.poll(() => page.evaluate((id) => App.creator.draft(id).data.fen, id)).toBe('6k1/5ppp/8/8/8/8/8/3R2K1 w');

  // record the solution on the board
  await page.locator('.mk-title').fill('Back rank');
  await page.getByRole('button', { name: 'Solution', exact: true }).click();
  await sq('d1').click();
  await sq('d8').click();
  await expect(page.locator('.mk-cp-status')).toContainText('mate in 1');
  const unique = page.locator('.mk-ci', { hasText: 'Exactly one solution' });
  await expect(unique).toHaveClass(/ok/);
  await expect(page.getByRole('button', { name: 'Share link' })).toBeEnabled();

  // play it from a link
  await page.waitForTimeout(400); // the draft is saved after a short pause
  const link = await page.evaluate((id) => { const d = App.creator.draft(id); return App.creator.link(App.byId[d.game], d); }, id);
  await page.goto(link);
  await expect(page.locator('.mk-h1')).toHaveText('Back rank');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page).toHaveURL(/#\/play\//);
  const psq = (name) => page.locator(`.ch-grid .ch-sq[aria-label^="${name}"]`);
  await psq('d1').click();
  await psq('d8').click();
  await expect(page.locator('.modal h2')).toHaveText('Solved!', { timeout: 15_000 });
  expect(errors).toEqual([]);
});

test('chess puzzles: a mate in 2 from a link, the defender answers', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  const link = await page.evaluate((data) => App.creator.link(App.byId['chess-puzzles'], { title: 'Two rooks', data }), BACK_RANK);
  await page.goto(link);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  const psq = (name) => page.locator(`.ch-grid .ch-sq[aria-label^="${name}"]`);
  await psq('e2').click();
  await psq('e8').click();
  await expect(psq('e8')).toHaveAttribute('aria-label', /black rook/, { timeout: 5000 }); // c8xe8
  await psq('e1').click();
  await psq('e8').click();
  await expect(page.locator('.modal h2')).toHaveText('Solved!', { timeout: 15_000 });
  expect(errors).toEqual([]);
});

/* ---------- Escape room ---------- */
const ROOM2 = {
  v: 1, min: 10, story: 'Locked in the study.',
  rooms: [
    { k: 'hall', lock: { t: 'code', code: '427' }, notes: [{ title: 'Receipt', text: 'The code is four, two, seven.' }] },
    { k: 'study', lock: { t: 'word', q: 'What has keys but cannot open a single door?', a: 'piano / a piano' }, notes: [] },
  ],
};

test('escape room: valid rooms need to be beaten, broken rooms are refused', async ({ page }) => {
  await page.goto('./');
  let r = await check(page, 'escape-room', ROOM2, 'The study', true);
  expect(r.ok, r.msgs.join(' ')).toBe(true);
  r = await check(page, 'escape-room', ROOM2, 'The study', false);
  expect(r.ok).toBe(false);
  expect(r.items.rules).toBe('ok');
  expect(r.items.beaten).toBe('todo');
  // every kind of lock, six rooms
  const six = {
    v: 1, min: 15, story: '',
    rooms: [
      { k: 'lobby', lock: { t: 'seq', seq: [0, 3, 5, 3], at: 0 }, notes: [] },
      { k: 'office', lock: { t: 'fuse', rows: 2, cols: 3, on: [1, 0, 1, 0, 0, 1], at: 0 }, notes: [] },
      { k: 'archive', lock: { t: 'code', code: '9021' }, notes: [{ title: '', text: 'Nine, zero, two, one.' }] },
      { k: 'lab', lock: { t: 'word', q: 'What gets wetter the more it dries?', a: 'a towel/towel' }, notes: [] },
      { k: 'server', lock: { t: 'seq', seq: [1, 1, 2], at: 2 }, notes: [] },
      { k: 'vault', lock: { t: 'code', code: '000' }, notes: [] },
    ],
  };
  r = await check(page, 'escape-room', six, 'Every lock', true);
  expect(r.ok, r.msgs.join(' ')).toBe(true);

  const broken = (f) => { const d = JSON.parse(JSON.stringify(ROOM2)); f(d); return d; };
  for (const data of [
    broken((d) => { d.rooms[0].lock.code = '42a'; }), // not digits
    broken((d) => { d.rooms[0].notes = []; }), // no clue for the code anywhere
    broken((d) => { d.rooms[1].lock.a = ' / '; }), // no answer
    broken((d) => { d.rooms[1].lock.q = ''; }), // no riddle
    broken((d) => { d.rooms[1].k = 'hall'; }), // two of the same room
    broken((d) => { d.rooms[1].lock = { t: 'seq', seq: [1, 2, 3], at: 1 }; d.rooms[0].lock = { t: 'seq', seq: [1, 2, 3], at: 1 }; }), // screen behind the locked door
    broken((d) => { d.rooms[1].lock = { t: 'fuse', rows: 2, cols: 3, on: [0, 0, 0, 0, 0, 0], at: 0 }; }), // nothing to switch
    broken((d) => { d.rooms[1].lock = { t: 'fuse', rows: 2, cols: 3, on: [1], at: 0 }; }), // damaged
    broken((d) => { d.rooms[1].lock = { t: 'dance' }; }),
    broken((d) => { d.rooms.push({ k: 'attic', lock: { t: 'code', code: '123' }, notes: [] }, { k: 'kitchen', lock: { t: 'code', code: '123' }, notes: [] }, { k: 'dining', lock: { t: 'code', code: '123' }, notes: [] }); }), // 5 rooms
    broken((d) => { d.min = 999; }),
    broken((d) => { d.rooms[0].notes = 'hello'; }),
    broken((d) => { d.rooms[0].notes[0].text = 'x'.repeat(500); }),
    { v: 1 },
    'nonsense',
  ]) {
    const x = await check(page, 'escape-room', data, 'Broken', true);
    expect(x.ok, JSON.stringify(data)).toBe(false);
    expect(x.items.rules, JSON.stringify(data)).toBe('fail');
  }
  // bad language in a note
  r = await check(page, 'escape-room', broken((d) => { d.rooms[0].notes[0].text = 'Shit, the code is 427'; }), 'The study', true);
  expect(r.items.texts).toBe('fail');
});

/** Play ROOM2 to the end: the keypad in the hall, then the riddle in the study. */
async function escapeRoom2(page) {
  await page.getByRole('button', { name: "Let's go" }).click();
  await page.locator('.er-oh', { hasText: 'Receipt' }).click();
  await expect(page.locator('.er-paper')).toContainText('four, two, seven');
  await page.locator('.er-oh', { hasText: 'Code lock' }).click();
  for (const k of ['4', '2', '7', 'OK']) await page.locator('.er-key', { hasText: new RegExp('^' + k + '$') }).click();
  await expect(page.locator('.er-locks b')).toHaveText('1/2');
  await page.locator('.er-exitbtn', { hasText: 'Study' }).click();
  await expect(page.locator('.er-rh b')).toHaveText('Study', { timeout: 5000 });
  await page.locator('.er-oh', { hasText: 'Riddle' }).click();
  await expect(page.locator('.er-riddle')).toContainText('cannot open a single door');
  await page.locator('.er-ans').fill('the organ');
  await page.getByRole('button', { name: 'Answer', exact: true }).click();
  await expect(page.locator('.er-log')).toContainText('Wrong answer');
  await page.locator('.er-ans').fill('Piano!');
  await page.getByRole('button', { name: 'Answer', exact: true }).click();
}

test('escape room: build a room in the editor, beat it in Test, share it and escape', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./#/make/escape-room');
  await page.locator('.mk-sizes .btn').first().click(); // 2 rooms
  await expect(page).toHaveURL(/#\/edit\//);
  const id = page.url().split('#/edit/')[1];
  await page.locator('.mk-title').fill('The study');

  // room 1: a code and a note with the clue, through the editor
  await page.locator('.mk-er-code').fill('427');
  await page.getByRole('button', { name: 'Add note' }).click();
  await page.locator('.mk-er-note input').fill('Receipt');
  await page.locator('.mk-er-note textarea').fill('The code is four, two, seven.');
  // room 2: a riddle
  await page.locator('.mk-er-room').nth(1).click();
  await expect(page.locator('.mk-er-panel h3').first()).toHaveText('Room 2');
  await page.locator('.mk-er-types button', { hasText: 'Riddle' }).click();
  await page.locator('.mk-er-lock textarea').fill('What has keys but cannot open a single door?');
  await page.locator('.mk-er-lock input').fill('piano / a piano');
  const rules = page.locator('.mk-ci').filter({ has: page.locator('b', { hasText: /^Rules$/ }) });
  await expect(rules).toHaveClass(/ok/);
  const beaten = page.locator('.mk-ci', { hasText: 'Beaten by you' });
  await expect(beaten).not.toHaveClass(/ok/);
  await expect(page.getByRole('button', { name: 'Share link' })).toBeDisabled();
  await page.waitForTimeout(400);
  const data = await page.evaluate((id) => App.creator.draft(id).data, id);
  expect(data.rooms[0]).toEqual({ k: 'hall', lock: { t: 'code', code: '427' }, notes: [{ title: 'Receipt', text: 'The code is four, two, seven.' }] });

  // test it: escaping is the proof
  await page.getByRole('button', { name: 'Test', exact: true }).click();
  await expect(page).toHaveURL(/#\/test\//);
  await escapeRoom2(page);
  await expect(page.locator('.modal h2')).toHaveText('You beat it', { timeout: 10_000 });
  await page.locator('.modal').getByRole('button', { name: 'Editor' }).click();
  await expect(beaten).toHaveClass(/ok/);
  await expect(page.getByRole('button', { name: 'Share link' })).toBeEnabled();

  // share it and escape as someone else would
  const link = await page.evaluate((id) => { const d = App.creator.draft(id); return App.creator.link(App.byId[d.game], d); }, id);
  await page.goto(link);
  await expect(page.locator('.mk-h1')).toHaveText('The study');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page).toHaveURL(/#\/play\//);
  await escapeRoom2(page);
  await expect(page.locator('.modal h2')).toHaveText('Solved!', { timeout: 10_000 });
  expect(errors).toEqual([]);
});
