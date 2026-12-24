import { defineConfig } from '@playwright/test';

import base from './playwright.config';

/**
 * Pictures of every screen in every state: `npm run screens`. Not a test of behaviour, so it is not
 * part of `npm run test:e2e`. The contact sheets end up in `.screens/sheets/`.
 */
export default defineConfig(base, {
  testDir: 'e2e/gallery',
  outputDir: '.tmp/gallery-results',
  retries: 0,
  globalSetup: './e2e/gallery/clear.ts',
  globalTeardown: './e2e/gallery/sheets.ts',
});
