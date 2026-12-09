import { test, expect } from '@playwright/test';
import { skipIntros, watchErrors, autoLoad } from './helpers.mjs';

// these tests read the games' editors directly: load the game files (lazy loading, js/core/loader.js)
test.beforeEach(({ page }) => autoLoad(page, ['quiz', 'who-am-i', 'word-spies', 'draw-guess', 'memory']));

/* Make your own for the party and content games: quiz, who-am-i, word-spies, draw-guess and memory.
   Per game: a valid creation passes the check, broken and rude ones fail, the editor opens and edits it,
   and a shared link plays the custom content. */

const check = (page, id, data, title) => page.evaluate(([id, data, title]) => {
  const r = App.creator.check(App.byId[id], { title: title || 'Test', data });
  return { ok: r.ok, fail: r.items.filter((i) => i.state !== 'ok').map((i) => i.id + ': ' + i.msg) };
}, [id, data, title]);

/** Open a creation through its share link and press Play. */
async function playLink(page, id, data, title) {
  const link = await page.evaluate(([id, data, title]) => App.creator.link(App.byId[id], { title, data }), [id, data, title]);
  await page.goto(link);
  await expect(page.locator('.mk-h1')).toHaveText(title);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page).toHaveURL(/#\/play\//);
}

/** A new draft of a game in the editor, filled with data. */
async function openEditor(page, id, data) {
  await page.goto('./#/make/' + id);
  await expect(page).toHaveURL(/#\/edit\//);
  const draft = page.url().split('#/edit/')[1];
  // leave the editor first: it autosaves its blank draft 300 ms after opening, which could overwrite the data below
  await page.evaluate(() => App.go('#/make'));
  await expect(page.locator('.mk-games')).toBeVisible(); // the route ran, so the editor saved and closed
  await page.evaluate(([draft, data]) => { const d = App.creator.draft(draft); d.data = data; App.creator.saveDraft(d); }, [draft, data]);
  await page.goto('./#/edit/' + draft);
  await page.reload();
  return draft;
}
const rules = (page) => page.locator('.mk-ci').filter({ has: page.locator('b', { hasText: /^Rules$/ }) });

/* ---------- quiz ---------- */
const QUIZ = {
  v: 1, topic: 'Grandpa', secs: 15, mix: false,
  qs: [
    { q: 'Where was grandpa born?', a: ['Utrecht', 'Amsterdam', 'Delft'], ok: 0, c: '' },
    { q: 'What is his favourite food?', a: ['Pizza', 'Pea soup'], ok: 1, c: 'E' },
    { q: 'What was his first car?', a: ['Beetle', 'Mini', 'DAF', 'Fiat'], ok: 2, c: '' },
    { q: 'Which sport did he play?', a: ['Korfball', 'Football'], ok: 0, c: 'S' },
    { q: 'How many grandchildren does he have?', a: ['Five', 'Seven', 'Nine'], ok: 1, c: '' },
  ],
};

test('quiz: own questions are checked, edited and played', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  expect((await check(page, 'quiz', QUIZ)).ok).toBe(true);
  const bad = async (mut) => (await check(page, 'quiz', mut(JSON.parse(JSON.stringify(QUIZ))))).ok;
  expect(await bad((d) => { d.qs.pop(); return d; })).toBe(false); // too few
  expect(await bad((d) => { d.qs[0].ok = 5; return d; })).toBe(false); // no right answer
  expect(await bad((d) => { d.qs[1].a = ['Pizza', 'pizza']; return d; })).toBe(false); // same answers
  expect(await bad((d) => { d.qs[2].a = ['Only one']; d.qs[2].ok = 0; return d; })).toBe(false); // one answer
  expect(await bad((d) => { d.qs[3].q = d.qs[0].q; return d; })).toBe(false); // asked twice
  expect(await bad((d) => { d.qs[0].q = 'Is grandpa a shit cook?'; return d; })).toBe(false); // rude
  expect(await bad((d) => { d.qs = 'nope'; return d; })).toBe(false); // damaged
  expect(await bad((d) => { d.qs[0] = null; return d; })).toBe(false); // damaged question

  // the editor: shows the questions, a change is picked up by the check
  await openEditor(page, 'quiz', QUIZ);
  await expect(page.locator('.qzm-card')).toHaveCount(5);
  await expect(rules(page)).toHaveClass(/ok/);
  await page.locator('.qzm-card').nth(4).getByRole('button', { name: 'Remove question' }).click();
  await expect(rules(page)).toHaveClass(/fail/);
  await page.getByRole('button', { name: 'Add question' }).click();
  const last = page.locator('.qzm-card').last();
  await last.locator('textarea').fill('What is his dog called?');
  await last.locator('.qzm-a input').nth(0).fill('Bobby');
  await last.locator('.qzm-a input').nth(1).fill('Rex');
  await last.locator('.qzm-a input').nth(2).fill('Max');
  await last.getByRole('button', { name: 'Remove answer' }).last().click();
  await expect(rules(page)).toHaveClass(/ok/);

  await playLink(page, 'quiz', QUIZ, 'All about grandpa');
  await expect(page.locator('.qz-q')).toHaveText('Where was grandpa born?');
  await expect(page.locator('.qz-cat')).toHaveText('Grandpa');
  await page.locator('.qz-opts button', { hasText: 'Utrecht' }).click();
  await expect(page.locator('.qz-fb')).toContainText('Correct');
  expect(errors).toEqual([]);
});

/* ---------- word lists: who-am-i, word-spies, draw-guess ---------- */
const words = (n, prefix) => Array.from({ length: n }, (_, i) => prefix + ' ' + 'abcdefghijklmnopqrstuvwxyz'[i % 26] + (i >= 26 ? 'abcdefghijklmnopqrstuvwxyz'[Math.floor(i / 26) % 26] : ''));

test('who-am-i: an own deck is checked, edited and played', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  const deck = { v: 1, time: 30, words: ['Uncle Bob', 'The garden shed', 'Aunt Mia'].concat(words(9, 'Thing')) };
  expect((await check(page, 'who-am-i', deck)).ok).toBe(true);
  expect((await check(page, 'who-am-i', { ...deck, words: deck.words.slice(0, 9) })).ok).toBe(false); // too few
  expect((await check(page, 'who-am-i', { ...deck, words: deck.words.concat('uncle bob') })).ok).toBe(false); // twice
  expect((await check(page, 'who-am-i', { ...deck, words: deck.words.concat('<script>') })).ok).toBe(false); // characters
  expect((await check(page, 'who-am-i', { ...deck, words: deck.words.concat('Bitch please') })).ok).toBe(false); // rude
  expect((await check(page, 'who-am-i', { ...deck, time: 45 })).ok).toBe(false); // time
  expect((await check(page, 'who-am-i', { ...deck, words: [1, 2, 3] })).ok).toBe(false); // damaged

  // the editor: add a word and paste a list
  await openEditor(page, 'who-am-i', { v: 1, time: 60, words: [] });
  await page.locator('.wai-mk-add input').fill('Uncle Bob');
  await page.locator('.wai-mk-add input').press('Enter');
  await expect(page.locator('.wai-mk-row')).toHaveCount(1);
  await page.getByRole('button', { name: 'Paste list' }).click();
  await page.locator('.modal textarea').fill(words(10, 'Party').join('\n') + '\nuncle bob');
  await page.locator('.modal').getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.locator('.wai-mk-row')).toHaveCount(11);
  await expect(rules(page)).toHaveClass(/ok/);
  await page.locator('.wai-mk-row input').nth(1).fill('Uncle Bob');
  await expect(page.locator('.wai-mk-row').nth(1)).toContainText('Already in the list');
  await expect(rules(page)).toHaveClass(/fail/);

  await playLink(page, 'who-am-i', deck, 'Family deck');
  await expect(page.locator('.who-am-i-card').first()).toContainText('Family deck');
  await page.getByRole('button', { name: /Practice alone/ }).click();
  await page.locator('.who-am-i-card .btn.primary').first().click();
  // the countdown, then one of your own words
  await expect(page.locator('.who-am-i-word')).toHaveText(new RegExp('^(' + deck.words.join('|') + ')$'), { timeout: 8000 });
  expect(errors).toEqual([]);
});

test('word-spies: an own word list is checked, edited and dealt on the grid', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  const list = { v: 1, words: words(30, 'Spy').map((w) => w.replace(' ', '')) };
  expect((await check(page, 'word-spies', list)).ok).toBe(true);
  expect((await check(page, 'word-spies', { v: 1, words: list.words.slice(0, 24) })).ok).toBe(false); // too few for a board
  expect((await check(page, 'word-spies', { v: 1, words: list.words.concat('Supercalifragilistic') })).ok).toBe(false); // too long
  expect((await check(page, 'word-spies', { v: 1, words: list.words.concat('R2D2') })).ok).toBe(false); // digits
  expect((await check(page, 'word-spies', { v: 1, words: list.words.concat('Nazi') })).ok).toBe(false); // rude
  expect((await check(page, 'word-spies', { v: 1 })).ok).toBe(false); // damaged

  await openEditor(page, 'word-spies', list);
  await expect(page.locator('.wsp-mk-row')).toHaveCount(30);
  await expect(rules(page)).toHaveClass(/ok/);
  await page.locator('.wsp-mk-row').first().getByRole('button', { name: /^Remove/ }).click();
  await page.locator('.wsp-mk-row').first().getByRole('button', { name: /^Remove/ }).click();
  await page.locator('.wsp-mk-row').first().getByRole('button', { name: /^Remove/ }).click();
  await page.locator('.wsp-mk-row').first().getByRole('button', { name: /^Remove/ }).click();
  await page.locator('.wsp-mk-row').first().getByRole('button', { name: /^Remove/ }).click();
  await page.locator('.wsp-mk-row').first().getByRole('button', { name: /^Remove/ }).click();
  await expect(page.locator('.wsp-mk-count')).toContainText('24 words');
  await expect(rules(page)).toHaveClass(/fail/);
  // reorder: the second word moves up
  const second = await page.locator('.wsp-mk-row input').nth(1).inputValue();
  await page.locator('.wsp-mk-row').nth(1).getByRole('button', { name: 'Move up' }).click();
  await expect(page.locator('.wsp-mk-row input').first()).toHaveValue(second);

  await playLink(page, 'word-spies', list, 'Spy words');
  await expect(page.locator('.ws-grid .ws-card')).toHaveCount(25);
  const shown = await page.locator('.ws-grid .ws-card span').allTextContents();
  expect(shown.every((w) => list.words.includes(w))).toBe(true);
  expect(errors).toEqual([]);
});

test('draw-guess: an own word list is checked and offered to the drawer', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  const list = { v: 1, words: ['Birthday cake', 'Our dog', 'Camping', 'Grandma’s bike', 'Sandcastle', 'Snowman', 'Treehouse', 'Rainbow', 'Pancakes'] };
  expect((await check(page, 'draw-guess', list)).ok).toBe(true);
  expect((await check(page, 'draw-guess', { v: 1, words: list.words.slice(0, 8) })).ok).toBe(false); // too few
  expect((await check(page, 'draw-guess', { v: 1, words: list.words.concat('Our  dog ') })).ok).toBe(false); // twice
  expect((await check(page, 'draw-guess', { v: 1, words: list.words.concat('Porn') })).ok).toBe(false); // rude
  expect((await check(page, 'draw-guess', { v: 1, words: list.words.concat('a') })).ok).toBe(false); // too short

  await openEditor(page, 'draw-guess', { v: 1, words: [] });
  await page.locator('.dg-mk-add input').fill('Camping, Snowman; Rainbow');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.locator('.dg-mk-row')).toHaveCount(3);
  await expect(page.locator('.dg-mk-count')).toContainText('3 words');

  await playLink(page, 'draw-guess', list, 'Holiday drawings');
  await expect(page.locator('.dg')).toContainText('Holiday drawings');
  await page.getByRole('button', { name: /Play together/ }).click();
  // the shell's player picker: add a second player and start
  const picker = page.locator('.modal');
  await expect(picker).toBeVisible();
  await picker.locator('.pp-add input').fill('Sam');
  await picker.locator('.pp-add input').press('Enter');
  await picker.getByRole('button', { name: 'Start', exact: true }).click();
  await page.locator('.dg-card .btn.primary').click();
  const offered = await page.locator('.dg-words .btn').allTextContents();
  expect(offered.length).toBe(3);
  expect(offered.every((w) => list.words.includes(w.trim()))).toBe(true);
  expect(errors).toEqual([]);
});

/* ---------- memory ---------- */
test('memory: own pairs are checked, edited and played', async ({ page }) => {
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.goto('./');
  const set = { v: 1, pairs: [['🐶', 'dog'], ['🐱', 'cat'], ['🍎', ''], ['hello', 'hallo']] };
  expect((await check(page, 'memory', set)).ok).toBe(true);
  expect((await check(page, 'memory', { v: 1, pairs: set.pairs.slice(0, 2) })).ok).toBe(false); // too few
  expect((await check(page, 'memory', { v: 1, pairs: set.pairs.concat([['dog', '']]) })).ok).toBe(false); // a face in two pairs
  expect((await check(page, 'memory', { v: 1, pairs: set.pairs.concat([['a very long word here', '']]) })).ok).toBe(false); // too long
  expect((await check(page, 'memory', { v: 1, pairs: set.pairs.concat([['shit', '💩']]) })).ok).toBe(false); // rude
  expect((await check(page, 'memory', { v: 1, pairs: set.pairs.concat([['x\u0007', '']]) })).ok).toBe(false); // control character
  expect((await check(page, 'memory', { v: 1, pairs: Array.from({ length: 19 }, (_, i) => ['w' + i, '']) })).ok).toBe(false); // too many
  expect((await check(page, 'memory', { v: 1, pairs: [{}, {}, {}] })).ok).toBe(false); // damaged

  // the editor: the palette adds pairs, a card box can be filled from it
  await openEditor(page, 'memory', { v: 1, pairs: [] });
  await page.locator('.mm-mk-em').nth(0).click();
  await page.locator('.mm-mk-em').nth(1).click();
  await expect(page.locator('.mm-mk-row')).toHaveCount(2);
  await page.locator('.mm-mk-row').nth(1).locator('input').nth(1).click();
  await page.locator('.mm-mk-em').nth(0).click(); // the same emoji as pair 1: not allowed
  await expect(page.locator('.mm-mk-row').nth(1)).toContainText('Also in another pair');
  await page.locator('.mm-mk-row').nth(1).locator('input').nth(1).fill('cat');
  await page.getByRole('button', { name: 'Random emoji' }).click();
  await expect(page.locator('.mm-mk-row')).toHaveCount(8);
  await expect(rules(page)).toHaveClass(/ok/);

  await playLink(page, 'memory', set, 'Animal words');
  await expect(page.locator('.mm .mm-c')).toHaveCount(8);
  await expect(page.locator('.mm .mm-f .mm-t', { hasText: 'hallo' })).toHaveCount(1);
  // find a pair of two different faces: 🐶 and dog
  const faces = await page.locator('.mm .mm-f').allTextContents();
  await page.locator('.mm .mm-c').nth(faces.indexOf('🐶')).click();
  await page.locator('.mm .mm-c').nth(faces.indexOf('dog')).click();
  await expect(page.locator('.mm .mm-c.got')).toHaveCount(2);
  expect(errors).toEqual([]);
});
