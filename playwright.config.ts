import { defineConfig, devices } from '@playwright/test';

const PORT = 8090;
/** Point this at the dev server to try one test without building first. */
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

/** Drives the web build at phone size, in demo mode. `npm run test:e2e` builds it first, whatever .env says. */
export default defineConfig({
  testDir: 'e2e',
  outputDir: process.env.E2E_OUTPUT ?? 'test-results',
  fullyParallel: true,
  workers: 4,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL,
    ...devices['Pixel 7'],
    viewport: { width: 390, height: 844 },
    trace: 'retain-on-failure',
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'node scripts/serve-web.mjs',
        env: { PORT: String(PORT) },
        url: baseURL,
        reuseExistingServer: false,
      },
});
