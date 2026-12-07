import { defineConfig, devices } from '@playwright/test';

// Locally and in CI, Playwright tests against tools/serve.mjs; with BASE_URL against another environment (e.g. live).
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
        // Safari is the most important browser on phones; WebRTC between two contexts is only tested in Chromium
        { name: 'webkit-mobile', use: { ...devices['iPhone 13'] }, grepInvert: /@chromium-only/ },
      ],
  webServer: live ? undefined : { command: 'node tools/serve.mjs 4173', url: baseURL, reuseExistingServer: !process.env.CI },
});
