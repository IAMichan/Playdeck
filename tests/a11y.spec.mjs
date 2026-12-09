import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { allowlist } from './a11y-allowlist.mjs';
import { gameIds, skipIntros } from './helpers.mjs';

/* Automated accessibility checks with axe-core: WCAG 2.0 and 2.1, levels A and AA, on the main shell screens (light and
   dark) and on the start screen of every game. Known problems live in tests/a11y-allowlist.mjs with a reason; anything
   else fails. Chromium only: the rules hardly depend on the engine, and one browser keeps the run short. */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

const allowed = (rule, where) => allowlist.some((a) => a.rule === rule && (a.where === '*' || a.where === where));

/** Scans the page and fails on every violation that is not on the allowlist, with enough detail to find it. */
async function check(page, where) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const found = new Set(violations.map((v) => v.id));
  // allowlist entries for exactly this screen or game that did not fire: probably fixed, so the entry can go
  for (const a of allowlist) if (a.where === where && !found.has(a.rule)) test.info().annotations.push({ type: 'a11y', description: `allowlist entry ${a.rule} for ${where} did not fire; remove it if it is fixed` });
  const report = violations.filter((v) => !allowed(v.id, where)).map((v) =>
    `${v.id} (${v.impact}): ${v.help}\n  ${v.helpUrl}\n` + v.nodes.slice(0, 5).map((n) => `  - ${n.target.join(' ')}\n    ${n.failureSummary.replace(/\n\s*/g, ' ')}`).join('\n'));
  expect(report, `accessibility violations on ${where} (fix them, or add a reasoned entry to tests/a11y-allowlist.mjs)`).toEqual([]);
}

/** A returning player on the home screen, without the real backend: requests that leave localhost fail (so @local:
    against the live site this would block the site itself). */
async function open(page, hash, scheme = 'light') {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
  await page.route((url) => !/^(localhost|127\.0\.0\.1)$/.test(url.hostname), (route) => route.abort());
  await skipIntros(page);
  await page.goto('./' + hash);
  await page.waitForFunction(() => window.App && App.games && App.games.length);
  await page.waitForTimeout(400); // screens draw in a frame or two after the route
}

const SCREENS = ['', 'profile', 'daily', 'achievements', 'party', 'together', 'changelog', 'credits', 'make'];

test.describe('accessibility @local @chromium-only', () => {
  for (const scheme of ['light', 'dark']) {
    for (const s of SCREENS) {
      test(`screen ${s || 'home'} (${scheme})`, async ({ page }) => {
        await open(page, '#/' + s, scheme);
        await check(page, 'screen:' + (s || 'home'));
      });
    }

    test(`settings (${scheme})`, async ({ page }) => {
      await open(page, '#/', scheme);
      await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
      await expect(page.locator('.modal-bg')).toBeVisible();
      await page.waitForTimeout(300);
      await check(page, 'screen:settings');
    });

    test(`welcome page (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.route((url) => !/^(localhost|127\.0\.0\.1)$/.test(url.hostname), (route) => route.abort());
      await page.goto('./');
      await expect(page.locator('#welcome')).toBeVisible();
      await page.waitForTimeout(300);
      await check(page, 'screen:welcome');
    });
  }

  test('level map of a game', async ({ page }) => {
    await open(page, '#/sudoku/levels');
    await expect(page.locator('#app main')).toBeVisible();
    await check(page, 'screen:levels');
  });

  for (const id of gameIds) {
    test(`game ${id}`, async ({ page }) => {
      await open(page, '#/' + id);
      await expect(page.locator('.placeholder', { hasText: "couldn't start" })).toHaveCount(0);
      // a game's first-play introduction or options dialog would hide the game itself
      await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
      await check(page, 'game:' + id);
    });
  }
});
