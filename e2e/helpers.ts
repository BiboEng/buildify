import { mkdirSync } from 'node:fs';

import { expect, type Page } from '@playwright/test';

import type { DemoApi } from '../src/api/demo/create-demo-api';

declare global {
  // The demo puts itself here on web, so tests can reach states that are hard to reach by hand.
  var __buildifyDemo: DemoApi;
  var __buildifyTextScale: number | undefined;
}

interface OpenOptions {
  /** Logs in to the ready-made account, which has a team, matches and chats. */
  asDemoAccount?: boolean;
  /** Pretends the phone is set to larger text. */
  textScale?: number;
}

/**
 * Opens the app in demo mode. Going to another address loads the page again and with it a fresh
 * demo, so move around by tapping, or with `goTo`.
 */
export async function openApp(page: Page, { asDemoAccount = false, textScale }: OpenOptions = {}) {
  if (textScale) {
    await page.addInitScript((scale) => {
      globalThis.__buildifyTextScale = scale;
    }, textScale);
  }
  await page.goto('/');
  await page.waitForFunction(() => globalThis.__buildifyDemo !== undefined);
  await page.evaluate(() => globalThis.__buildifyDemo.controls.setLatency(20));
  if (asDemoAccount) {
    await page.evaluate(async () => {
      const { auth, demoAccount } = globalThis.__buildifyDemo;
      if (demoAccount) await auth.logIn(demoAccount);
    });
    await expect(page.getByTestId('top-card')).toBeVisible();
  }
}

/** Opens a screen by its path without reloading the page. */
export async function goTo(page: Page, path: string) {
  await page.evaluate((to) => {
    history.pushState({}, '', to);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

/** Saves what is on screen to `.screens/`, which is not committed. */
export async function screenshot(page: Page, name: string) {
  mkdirSync('.screens', { recursive: true });
  // Long enough for photos and transitions to settle.
  await page.waitForTimeout(500);
  await page.screenshot({ path: `.screens/${name}.png` });
}

/** Collects anything the browser complains about, to check at the end of a test. */
export function watchForProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  return problems;
}
