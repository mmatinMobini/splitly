import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;

/**
 * Playwright normally drives its own bundled Chromium (`npx playwright install chromium`).
 * Set PLAYWRIGHT_CHANNEL=chrome or msedge to use a browser that is already installed
 * instead — handy on locked-down machines or when the Playwright CDN is unreachable.
 */
const requestedChannel = process.env.PLAYWRIGHT_CHANNEL;
const CHANNEL: 'chrome' | 'msedge' | undefined =
  requestedChannel === 'chrome' || requestedChannel === 'msedge'
    ? requestedChannel
    : undefined;
const BROWSER_CHANNEL = CHANNEL ? { channel: CHANNEL } : {};

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    // The app honours prefers-reduced-motion, so asking for reduced motion keeps
    // entrance/sheet animations out of the way of clickability checks.
    reducedMotion: 'reduce',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], ...BROWSER_CHANNEL },
    },
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 7'], ...BROWSER_CHANNEL },
    },
  ],
});
