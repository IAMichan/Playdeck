import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros, loadGames } from './helpers.mjs';

/* Imposter: own name entry, pass-the-phone reveal (tap and hold-to-peek), vote, the caught imposter's guess,
   points over several rounds without repeating words, the talk timer, and a ranked finish for game night. */

async function open(page, session, settings = {}) {
  await skipIntros(page);
  await page.addInitScript(() => localStorage.setItem('playdeck:sound', 'false'));
  await page.goto('./');
  await loadGames(page, ['imposter']);
  await page.evaluate(([session, settings]) => {
    for (const k in settings) App.profile.set('g:imposter:set:' + k, settings[k]);
    App.shell.mount(App.byId.imposter, document.getElementById('app'), session);
    App.shell.current().session.onFinish = (o) => { window.__fin = o; };
  }, [session, settings]);
}

/** Passes the phone round: every player looks at their card. Returns { imps: [names], word }. */
async function revealAll(page, n, { peekFirst = false } = {}) {
  const imps = [];
  let word = null;
  for (let k = 0; k < n; k++) {
    const me = page.locator('.imposter-play').getByRole('button', { name: /^I'm / });
    const name = (await me.textContent()).replace("I'm ", '').trim();
    await me.click();
    const flip = page.locator('.imposter-flip');
    const done = page.locator('.imposter-stage .btn.primary');
    await expect(done).toBeDisabled(); // look first
    if (peekFirst && k === 0) {
      // hold to peek: open while pressed, hidden again after letting go
      const box = await flip.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await expect(flip).toHaveClass(/shown/);
      await page.waitForTimeout(500);
      await page.mouse.up();
      await expect(flip).not.toHaveClass(/shown/);
      await expect(done).toBeEnabled();
    }
    await flip.click(); // a short tap keeps it open
    await expect(flip).toHaveClass(/shown/);
    if (await flip.evaluate((e) => e.classList.contains('is-imp'))) imps.push(name);
    else {
      const w = (await page.locator('.imposter-back .imposter-word').textContent()).trim();
      if (word) expect(w).toBe(word); // the crew all have the same word
      word = w;
    }
    await done.click();
  }
  await page.getByRole('button', { name: 'Start talking' }).click();
  await expect(page.locator('.imposter-play')).toHaveCount(0);
  return { imps, word };
}

test('own players: reveal, vote, steal, scores over rounds and a ranked finish', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { mode: 'solo', seed: 21 }, { time: 0, hint: 'cat', cat: 'animals' });

  // 4 default players → 3, and give them names
  await expect(page.locator('.imposter-names input')).toHaveCount(4);
  await page.getByRole('button', { name: 'One player less' }).click();
  await expect(page.getByRole('button', { name: 'One player less' })).toBeDisabled(); // minimum 3
  const inputs = page.locator('.imposter-names input');
  await expect(inputs).toHaveCount(3);
  for (const [i, n] of ['Ann', 'Bob', 'Cas'].entries()) await inputs.nth(i).fill(n);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  expect(await page.evaluate(() => App.profile.get('g:imposter:set:names'))).toEqual(['Ann', 'Bob', 'Cas']);

  // round 1: catch the imposter, who guesses right and steals the win
  const r1 = await revealAll(page, 3, { peekFirst: true });
  expect(r1.imps).toHaveLength(1);
  await expect(page.locator('.imposter-card h3')).toHaveText(/ starts$/);
  await expect(page.locator('.imposter-card')).toContainText('Animals');
  await expect(page.locator('.imposter-timer')).toHaveCount(0); // timer off
  await page.getByRole('button', { name: 'Vote' }).click();
  await page.locator('.imposter-grid').getByRole('button', { name: r1.imps[0] }).click();
  await expect(page.locator('.imposter-verdict')).toHaveText('…the imposter!');
  await page.getByRole('button', { name: `${r1.imps[0]} guesses the word` }).click();
  await expect(page.locator('.imposter-grid .btn')).toHaveCount(6);
  await page.locator('.imposter-grid').getByRole('button', { name: r1.word, exact: true }).click();
  await expect(page.locator('.imposter-banner')).toContainText('The imposter wins!');
  await expect(page.locator('.imposter-secret')).toHaveText(r1.word);
  const pts1 = await page.evaluate(() => Array.from(document.querySelectorAll('.imposter-board li')).map((li) => [li.querySelector('.nm').textContent, +li.querySelector('.pts').textContent]));
  expect(pts1[0]).toEqual([r1.imps[0], 3]);

  // round 2: a new word and a new imposter; vote out a crew member → the imposter gets away
  await page.getByRole('button', { name: 'Next round' }).click();
  const r2 = await revealAll(page, 3);
  expect(r2.word).not.toBe(r1.word);
  expect(r2.imps[0]).not.toBe(r1.imps[0]);
  await page.getByRole('button', { name: 'Vote' }).click();
  const crew = ['Ann', 'Bob', 'Cas'].find((n) => n !== r2.imps[0]);
  await page.locator('.imposter-grid').getByRole('button', { name: crew }).click();
  await expect(page.locator('.imposter-verdict')).toHaveText('…not the imposter!');
  await page.getByRole('button', { name: 'See who it was' }).click();
  await expect(page.locator('.imposter-banner')).toContainText('The imposter wins!');

  // round 3: caught, wrong guess → the crew wins
  await page.getByRole('button', { name: 'Next round' }).click();
  const r3 = await revealAll(page, 3);
  expect([r1.word, r2.word]).not.toContain(r3.word);
  await page.getByRole('button', { name: 'Vote' }).click();
  await page.locator('.imposter-grid').getByRole('button', { name: r3.imps[0] }).click();
  await page.getByRole('button', { name: `${r3.imps[0]} guesses the word` }).click();
  const wrong = page.locator('.imposter-grid .btn').filter({ hasNotText: new RegExp(`^${r3.word}$`) }).first();
  await wrong.click();
  await expect(page.locator('.imposter-banner')).toContainText('The crew wins!');

  // expected points: steal +3, survive +2, crew +1 each
  const exp = { Ann: 0, Bob: 0, Cas: 0 };
  exp[r1.imps[0]] += 3;
  exp[r2.imps[0]] += 2;
  for (const n of Object.keys(exp)) if (n !== r3.imps[0]) exp[n] += 1;
  await page.getByRole('button', { name: 'End game' }).click();
  const fin = await page.evaluate(() => window.__fin);
  expect(fin.points).toEqual([exp.Ann, exp.Bob, exp.Cas]);
  const best = Math.max(...fin.points);
  expect(fin.points[fin.ranking[0]]).toBe(best);
  expect(fin.data).toMatchObject({ n: 3, rounds: 3, steals: 1 });
  if (fin.points.filter((p) => p === best).length > 1) expect(fin.winner).toBe(-1);
  else expect(fin.winner).toBe(fin.ranking[0]);
  expect(errors).toEqual([]);
});

test('Play together players, 2 imposters, talk timer runs out', async ({ page }) => {
  const errors = watchErrors(page);
  const players = ['Ann', 'Bob', 'Cas', 'Dex', 'Eva', 'Fay'].map((name, i) => ({ name, avatar: ['🦊', '🐻', '🐼', '🐸', '🐯', '🐨'][i] }));
  await open(page, { mode: 'local', seed: 9, players }, { time: 1, imps: '2', hint: 'none' });
  await expect(page.locator('.imposter-chip')).toHaveCount(6);
  await expect(page.locator('.imposter-names')).toHaveCount(0); // names come from the shell
  await page.clock.install();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const r = await revealAll(page, 6);
  expect(r.imps).toHaveLength(2);
  await expect(page.locator('.imposter-card')).not.toContainText('Animals'); // no hint: no category on screen
  await expect(page.locator('.imposter-timer')).toHaveText('1:00');
  await page.clock.runFor(30_000);
  await expect(page.locator('.imposter-timer')).toHaveText('0:30');
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.clock.runFor(10_000);
  await expect(page.locator('.imposter-timer')).toHaveText('0:30');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.clock.runFor(31_000);
  await expect(page.locator('.imposter-timer')).toHaveText("Time's up!");
  await page.getByRole('button', { name: 'Vote' }).click();
  await page.locator('.imposter-grid').getByRole('button', { name: r.imps[1] }).click();
  await page.clock.runFor(2000);
  await page.getByRole('button', { name: `${r.imps[1]} guesses the word` }).click();
  await page.locator('.imposter-grid').getByRole('button', { name: r.word, exact: true }).click();
  await page.clock.runFor(2000);
  await expect(page.locator('.imposter-banner')).toContainText('The imposters win!');
  await expect(page.locator('.imposter-board .tag')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('undercover: the imposter gets a related word and does not know it', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { mode: 'solo', seed: 4 }, { time: 0, hint: 'under', names: ['Ann', 'Bob', 'Cas', 'Dex'] });
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const words = [];
  for (let k = 0; k < 4; k++) {
    await page.locator('.imposter-play').getByRole('button', { name: /^I'm / }).click();
    await page.locator('.imposter-flip').click();
    await expect(page.locator('.imposter-back small')).toHaveText('Your word');
    words.push((await page.locator('.imposter-back .imposter-word').textContent()).trim());
    await page.locator('.imposter-stage .btn.primary').click();
  }
  const counts = words.reduce((m, w) => m.set(w, (m.get(w) || 0) + 1), new Map());
  expect(counts.size).toBe(2); // three crew words and one undercover word
  expect([...counts.values()].sort()).toEqual([1, 3]);
  expect(errors).toEqual([]);
});
