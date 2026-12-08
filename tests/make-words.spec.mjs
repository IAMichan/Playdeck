import { test, expect } from '@playwright/test';
import { skipIntros, watchErrors, autoLoad } from './helpers.mjs';

// these tests read the games' editors directly: load the game files (lazy loading, js/core/loader.js)
test.beforeEach(({ page }) => autoLoad(page, ['hangman', 'letter-lock', 'word-search', 'word-hunt', 'word-duel']));

/* Make for the word games: hangman, letter-lock, word-search, word-hunt and word-duel.
   Per game: a valid creation passes the check, broken, damaged and rude ones don't, the editor shows it as ready,
   and a shared link plays it to the end through the normal play screen. */

/** App.creator.check for a creation; returns { ok, states: { id: state } }. */
const check = (page, id, data, title = 'Test') => page.evaluate(([id, data, title]) => {
  const r = App.creator.check(App.byId[id], { title, data, proof: null });
  return { ok: r.ok, states: Object.fromEntries(r.items.map((i) => [i.id, i.state])), msgs: r.items.filter((i) => i.msg).map((i) => i.msg) };
}, [id, data, title]);

/** Opens the creation in the editor as a draft: every line of the checklist is green. */
async function openInEditor(page, id, data) {
  const draft = await page.evaluate(([id, data]) => {
    const d = App.creator.newDraft(App.byId[id]);
    d.data = data; d.title = 'Test';
    App.creator.saveDraft(d);
    return d.id;
  }, [id, data]);
  await page.goto('./#/edit/' + draft);
  await expect(page.locator('.mk-stage')).not.toBeEmpty();
  await expect(page.locator('.mk-ci').first()).toBeVisible();
  await expect(page.locator('.mk-ci:not(.ok)')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Share link' })).toBeEnabled();
}

/** Opens the share link and presses Play. */
async function playLink(page, id, data) {
  const link = await page.evaluate(([id, data]) => App.creator.link(App.byId[id], { title: 'Test', data }), [id, data]);
  await page.goto(link);
  await expect(page.locator('.mk-h1')).toHaveText('Test');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page).toHaveURL(/#\/play\//);
}

async function typeWord(page, w) {
  for (const c of w) await page.keyboard.press(c);
}

test.beforeEach(async ({ page }) => {
  await skipIntros(page);
  await page.goto('./');
  await page.waitForFunction(() => window.App && App.creator && App.byId && App.byId['word-duel']);
});

test('hangman: your own list of words', async ({ page }) => {
  const errors = watchErrors(page);
  const data = { v: 1, lives: 10, words: [{ w: 'lighthouse', hint: 'Building' }, { w: 'kite', hint: '' }] };
  expect((await check(page, 'hangman', data)).ok).toBe(true);
  // broken, rude and damaged
  expect((await check(page, 'hangman', { ...data, words: [{ w: 'ab', hint: '' }] })).states.rules).toBe('fail');
  expect((await check(page, 'hangman', { ...data, words: [{ w: 'kite' }, { w: 'kite' }] })).states.rules).toBe('fail');
  expect((await check(page, 'hangman', { ...data, lives: 3 })).states.rules).toBe('fail');
  expect((await check(page, 'hangman', { ...data, words: [{ w: 'shit', hint: '' }] })).states.texts).toBe('fail');
  expect((await check(page, 'hangman', { ...data, words: [{ w: 'kite', hint: 'fuck you' }] })).states.texts).toBe('fail');
  expect((await check(page, 'hangman', { v: 1, words: 'x' })).ok).toBe(false);
  expect((await check(page, 'hangman', null)).ok).toBe(false);
  // the gallery never shows the words
  const pub = await page.evaluate((d) => { const s = App.byId.hangman.create; return s.summary(d) + s.thumb(d); }, data);
  expect(pub).not.toMatch(/lighthouse|kite/i);

  await openInEditor(page, 'hangman', data);
  await expect(page.locator('.hm-mk-word')).toHaveCount(2);

  await playLink(page, 'hangman', data);
  await expect(page.locator('.hm-cat')).toHaveText('Building');
  await typeWord(page, 'lighthouse');
  await expect(page.locator('.hm-cat')).toHaveText('Word 2 of 2');
  await typeWord(page, 'kite');
  await expect(page.locator('.modal h2')).toHaveText('Solved!');
  expect(errors).toEqual([]);
});

test('letter lock: your own secret word', async ({ page }) => {
  const errors = watchErrors(page);
  const data = { v: 1, lang: 'en', mode: 'std', word: 'apple' };
  expect((await check(page, 'letter-lock', data)).ok).toBe(true);
  expect((await check(page, 'letter-lock', { ...data, lang: 'nl', word: 'appel', mode: 'strict' })).ok).toBe(true);
  expect((await check(page, 'letter-lock', { ...data, word: 'qzxvw' })).states.rules).toBe('fail');
  expect((await check(page, 'letter-lock', { ...data, word: 'apples' })).states.rules).toBe('fail');
  expect((await check(page, 'letter-lock', { ...data, lang: 'fr' })).states.rules).toBe('fail');
  expect((await check(page, 'letter-lock', { ...data, word: 'bitch' })).states.texts).toBe('fail');
  expect((await check(page, 'letter-lock', { v: 1 })).ok).toBe(false);
  const pub = await page.evaluate((d) => { const s = App.byId['letter-lock'].create; return s.summary(d) + s.thumb(d); }, data);
  expect(pub).not.toMatch(/apple/i);

  await openInEditor(page, 'letter-lock', data);
  await expect(page.locator('.ll-mk-status')).toHaveClass(/ok/);

  await playLink(page, 'letter-lock', data);
  await expect(page.locator('.letter-lock-plate')).toBeVisible();
  await typeWord(page, 'apple');
  await page.keyboard.press('Enter');
  await expect(page.locator('.modal h2')).toHaveText('Solved!');
  expect(errors).toEqual([]);
});

test('word search: your own word list', async ({ page }) => {
  const errors = watchErrors(page);
  const data = { v: 1, lang: 'en', size: 8, dirs: 'fwd', theme: 'Pets', words: ['cat', 'dog', 'fish', 'bird', 'hamster'], seed: 1 };
  expect((await check(page, 'word-search', data)).ok).toBe(true);
  expect((await check(page, 'word-search', { ...data, words: ['cat', 'cats', 'dog'] })).states.rules).toBe('fail'); // cat is inside cats
  expect((await check(page, 'word-search', { ...data, words: ['cat', 'dog', 'grasshopper'] })).states.rules).toBe('fail'); // too long for 8×8
  expect((await check(page, 'word-search', { ...data, words: ['cat', 'dog'] })).states.rules).toBe('fail'); // too few
  expect((await check(page, 'word-search', { ...data, size: 9 })).states.rules).toBe('fail');
  expect((await check(page, 'word-search', { ...data, words: ['cat', 'dog', 'shit'] })).states.texts).toBe('fail');
  expect((await check(page, 'word-search', { ...data, theme: 'porn' })).states.texts).toBe('fail');
  expect((await check(page, 'word-search', { v: 1, words: [1, 2, 3] })).ok).toBe(false);
  // the same data always gives the same grid
  const same = await page.evaluate((d) => {
    const b = App.byId['word-search']._ws.buildCustom;
    return JSON.stringify(b(d)) === JSON.stringify(b(JSON.parse(JSON.stringify(d))));
  }, data);
  expect(same).toBe(true);

  await openInEditor(page, 'word-search', data);
  await expect(page.locator('.ws-mk-chip')).toHaveCount(5);
  await expect(page.locator('.ws-mk-grid .ws-cells div')).toHaveCount(64);

  const words = await page.evaluate((d) => App.byId['word-search']._ws.buildCustom(d).words.map((w) => [w.cells[0], w.cells[w.cells.length - 1]]), data);
  await playLink(page, 'word-search', data);
  await expect(page.locator('.ws-head b')).toHaveText('Pets');
  const cells = page.locator('.ws-cells div');
  for (const [a, b] of words) {
    await cells.nth(a).click();
    await cells.nth(b).click();
  }
  await expect(page.locator('.modal h2')).toHaveText('Solved!');
  expect(errors).toEqual([]);
});

test('word hunt: your own secret word', async ({ page }) => {
  const errors = watchErrors(page);
  const data = { v: 1, lang: 'en', word: 'account', tries: 6 };
  expect((await check(page, 'word-hunt', data)).ok).toBe(true);
  expect((await check(page, 'word-hunt', { ...data, lang: 'nl', word: 'appel', tries: 4 })).ok).toBe(true);
  expect((await check(page, 'word-hunt', { ...data, word: 'abc' })).states.rules).toBe('fail');
  expect((await check(page, 'word-hunt', { ...data, word: 'qqqqq' })).states.rules).toBe('fail');
  expect((await check(page, 'word-hunt', { ...data, tries: 12 })).states.rules).toBe('fail');
  expect((await check(page, 'word-hunt', { ...data, word: 'shit' })).states.texts).toBe('fail');
  expect((await check(page, 'word-hunt', 'nonsense')).ok).toBe(false);
  const pub = await page.evaluate((d) => { const s = App.byId['word-hunt'].create; return s.summary(d) + s.thumb(d); }, data);
  expect(pub).not.toMatch(/account/i);

  await openInEditor(page, 'word-hunt', data);
  await expect(page.locator('.wh-mk-status')).toHaveClass(/ok/);

  await playLink(page, 'word-hunt', data);
  await expect(page.locator('.wh-row').first().locator('.wh-t')).toHaveCount(7);
  await typeWord(page, 'account');
  await page.keyboard.press('Enter');
  await expect(page.locator('.modal h2')).toHaveText('Solved!');
  expect(errors).toEqual([]);
});

test('word duel: your own seven letters', async ({ page }) => {
  const errors = watchErrors(page);
  const data = { v: 1, lang: 'en', letters: 'balance', time: 0, minLen: 3, target: 0 };
  expect((await check(page, 'word-duel', data)).ok).toBe(true);
  expect((await check(page, 'word-duel', { ...data, lang: 'nl', letters: 'gebruik', time: 90, target: 10 })).ok).toBe(true);
  expect((await check(page, 'word-duel', { ...data, letters: 'abc' })).states.rules).toBe('fail');
  expect((await check(page, 'word-duel', { ...data, letters: 'zzzzzzz' })).states.rules).toBe('fail'); // no words
  expect((await check(page, 'word-duel', { ...data, target: 99999 })).states.rules).toBe('fail');
  expect((await check(page, 'word-duel', { ...data, time: 33 })).states.rules).toBe('fail');
  expect((await check(page, 'word-duel', { ...data, letters: 'bitches' })).states.texts).toBe('fail');
  expect((await check(page, 'word-duel', [])).ok).toBe(false);

  await openInEditor(page, 'word-duel', data);
  await expect(page.locator('.wd-mk-info')).toHaveClass(/ok/);
  await expect(page.locator('.wd-mk-found .list span').first()).toBeVisible();

  await playLink(page, 'word-duel', data);
  await expect(page.locator('.wd-tiles button')).toHaveCount(7);
  await typeWord(page, 'balance');
  await page.keyboard.press('Enter');
  await expect(page.locator('.wd-found .list span')).toHaveCount(1);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('.modal h2')).toHaveText('Solved!');
  expect(errors).toEqual([]);
});
