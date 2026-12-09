import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros } from './helpers.mjs';

// Take turns via AirDrop (js/shell/relay.js): a board game passed on as a link, without any network.
// The share sheet is stubbed: navigator.share keeps the link, which the test opens on the other "phone".

async function phone(browser, name, relayOn = true) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = watchErrors(page);
  await skipIntros(page);
  await page.addInitScript(() => {
    window.__shared = [];
    navigator.share = (d) => { window.__shared.push(d); return Promise.resolve(); };
  });
  await page.goto('./');
  await page.evaluate(([n, on]) => { App.profile.update(App.profile.active().id, { name: n }); App.store.set('relay', on); }, [name, relayOn]);
  return { page, context, errors };
}
const lastLink = (p) => p.evaluate(() => window.__shared[window.__shared.length - 1].url);
const cell = (p, i) => p.locator('.ttt.board button').nth(i);
const closeModal = (p) => p.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));

test('off by default, turned on in Settings', async ({ browser }) => {
  const A = await phone(browser, 'Anna', false);
  await A.page.evaluate(() => localStorage.removeItem('playdeck:relay'));
  await A.page.goto('./#/tic-tac-toe');
  await expect(A.page.locator('.tb-mode', { hasText: 'At your pace' })).toBeVisible();
  await expect(A.page.locator('.tb-mode', { hasText: 'AirDrop' })).toHaveCount(0);
  await A.page.goto('./#/settings');
  const row = A.page.locator('.settings-row', { hasText: 'Take turns via AirDrop' });
  await expect(row.locator('input')).not.toBeChecked();
  await row.locator('label.toggle').click();
  await expect(row.locator('input')).toBeChecked();
  await A.page.goto('./#/tic-tac-toe');
  await expect(A.page.locator('.tb-mode', { hasText: 'AirDrop' })).toBeVisible();
  expect(A.errors).toEqual([]);
  await A.context.close();
});

test('two phones play Tic-Tac-Toe by sending the link back and forth', async ({ browser }) => {
  const A = await phone(browser, 'Anna'), B = await phone(browser, 'Bram');

  await A.page.goto('./#/tic-tac-toe');
  await A.page.locator('.tb-mode', { hasText: 'AirDrop' }).click();
  await expect(A.page).toHaveURL(/#\/relay\/B1\./);
  await expect(A.page.locator('.rl-panel')).toBeHidden(); // Anna starts
  await cell(A.page, 0).click();
  await expect(A.page.locator('.rl-panel')).toContainText('Send your move to Player 2');
  await expect(A.page.locator('.rl-panel', { hasText: 'Take back' })).toBeVisible();
  await A.page.locator('.rl-panel').getByRole('button', { name: 'Send' }).click();
  await expect(A.page.locator('.rl-sent')).toBeVisible();
  await expect(cell(A.page, 4)).toBeDisabled();

  // Bram opens the link: he takes the seat whose turn it is, with his own name
  await B.page.goto(await lastLink(A.page));
  await expect(cell(B.page, 0).locator('svg')).toHaveCount(1);
  await expect(B.page.locator('.tb-player').nth(1)).toContainText('Bram');
  await cell(B.page, 4).click();
  await B.page.locator('.rl-panel').getByRole('button', { name: 'Send' }).click();

  // Bram opening his own link again waits for Anna instead of playing for her
  await B.page.goto('./#/');
  await B.page.goto(await lastLink(B.page));
  await expect(B.page.locator('main.page')).toContainText('Waiting for Anna');

  await A.page.goto(await lastLink(B.page));
  await expect(cell(A.page, 4).locator('svg')).toHaveCount(1);
  await cell(A.page, 1).click();
  await A.page.locator('.rl-panel').getByRole('button', { name: 'Send' }).click();

  await B.page.goto(await lastLink(A.page));
  await cell(B.page, 8).click();
  await B.page.locator('.rl-panel').getByRole('button', { name: 'Send' }).click();
  await A.page.goto(await lastLink(B.page));
  await cell(A.page, 2).click(); // three in a row
  await expect(A.page.locator('.g-msg')).toContainText('Anna wins');
  await expect(A.page.locator('.modal').getByRole('button', { name: 'Send the result' })).toBeVisible();
  await A.page.locator('.modal').getByRole('button', { name: 'Send the result' }).click();

  await B.page.goto(await lastLink(A.page));
  await expect(B.page.locator('.g-msg')).toContainText('Anna wins');
  await expect(B.page.locator('.modal h2')).toContainText('You lost');
  // opening the same link again gives no second result
  await closeModal(B.page);
  await B.page.reload();
  await expect(B.page.locator('.g-msg')).toContainText('Anna wins');
  await B.page.waitForTimeout(1000);
  await expect(B.page.locator('.modal-bg')).toHaveCount(0);

  // both games show up in the list
  await B.page.goto('./#/relay');
  await expect(B.page.locator('.rp-item')).toContainText('Finished');

  expect(A.errors.concat(B.errors)).toEqual([]);
  await A.context.close(); await B.context.close();
});

test('take back a move before sending, and a damaged link', async ({ browser }) => {
  const A = await phone(browser, 'Anna');
  await A.page.goto('./#/tic-tac-toe');
  await A.page.locator('.tb-mode', { hasText: 'AirDrop' }).click();
  await cell(A.page, 0).click();
  await A.page.locator('.rl-panel').getByRole('button', { name: 'Take back' }).click();
  await expect(cell(A.page, 0).locator('svg')).toHaveCount(0);
  await expect(cell(A.page, 0)).toBeEnabled();
  await expect(A.page.locator('.rl-panel')).toBeHidden();

  await A.page.goto('./#/relay/B1.eyJ4IjoxfQ.zzzz');
  await expect(A.page.locator('main.page')).toContainText('incomplete or damaged');
  expect(A.errors).toEqual([]);
  await A.context.close();
});
