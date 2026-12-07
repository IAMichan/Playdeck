import { defineConfig, devices } from '@playwright/test';

// Lokaal en in CI test Playwright tegen tools/serve.mjs; met BASE_URL tegen een andere omgeving (bijv. live).
const live = !!process.env.BASE_URL;
const baseURL = process.env.BASE_URL || 'http://localhost:4173';

export default defineConfig({
  testDir: 'tests',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: { baseURL, trace: 'off', screenshot: 'only-on-failure' },
  projects: live
    ? [{ name: 'chromium-live', use: { ...devices['Desktop Chrome'] }, grepInvert: /@local/ }]
    : [
        { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
        // Safari is de belangrijkste browser op telefoons; WebRTC tussen twee contexten test alleen Chromium
        { name: 'webkit-mobile', use: { ...devices['iPhone 13'] }, grepInvert: /@chromium-only/ },
      ],
  webServer: live ? undefined : { command: 'node tools/serve.mjs 4173', url: baseURL, reuseExistingServer: !process.env.CI },
});
