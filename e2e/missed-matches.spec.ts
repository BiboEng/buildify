import { expect, test, type Page } from '@playwright/test';

import { goTo, openApp, screenshot, watchForProblems } from './helpers';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const moment = (page: Page) => page.getByTestId('match-moment');

/** You like these people first, and then they like you back. */
const likeBack = (page: Page, ...people: string[]) =>
  page.evaluate((ids) => {
    const { backend } = globalThis.__buildifyDemo.controls;
    for (const id of ids) {
      const { store } = backend;
      const isYours = (row: { actorId: string; targetId: string }) =>
        [row.actorId, row.targetId].includes(id) && [row.actorId, row.targetId].includes('robin');
      store.swipes = store.swipes.filter((row) => !isYours(row));
      backend.swipe('robin', { targetId: id, projectId: null, direction: 'like' });
      backend.swipe(id, { targetId: 'robin', projectId: null, direction: 'like' });
    }
  }, people);

const logOut = (page: Page) => page.evaluate(() => globalThis.__buildifyDemo.auth.logOut());
const logIn = (page: Page) =>
  page.evaluate(async () => {
    const { auth, demoAccount } = globalThis.__buildifyDemo;
    if (demoAccount) await auth.logIn(demoAccount);
  });

/** Switches to another app, or back. */
const setHidden = (page: Page, isHidden: boolean) =>
  page.evaluate((hidden) => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => (hidden ? 'hidden' : 'visible'),
    });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event('visibilitychange'));
  }, isHidden);

test('someone who liked you back while you were logged out gets their moment, once', async ({
  page,
}) => {
  const problems = watchForProblems(page);
  await openApp(page, { asDemoAccount: true });
  await logOut(page);
  await expect(button(page, 'Create an account')).toBeVisible();
  await likeBack(page, 'maya');
  await logIn(page);

  await expect(moment(page)).toBeVisible();
  await expect(page.getByText('Robin Vale and Maya Okafor')).toBeVisible();
  await expect(page.getByText('Maya liked you back.')).toBeVisible();
  await expect(page.getByTestId('skip-moment')).toHaveCount(0);
  await screenshot(page, 'missed-match');
  await button(page, 'Not now').click();
  await expect(moment(page)).toBeHidden();
  await expect(page.getByRole('tab', { name: 'Matches, 4 new' })).toBeVisible();

  await logOut(page);
  await expect(button(page, 'Create an account')).toBeVisible();
  await logIn(page);
  await expect(page.getByTestId('top-card')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(moment(page)).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('its button opens the chat', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await logOut(page);
  await likeBack(page, 'maya');
  await logIn(page);
  await button(page, 'Send a message').click();
  await expect(page).toHaveURL(/\/chat\//);
  await expect(moment(page)).toBeHidden();
  await expect(page.getByText('You matched with Maya')).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByTestId('top-card')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(moment(page)).toHaveCount(0);
});

test('several share one moment, which leads to Matches', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await logOut(page);
  await likeBack(page, 'maya', 'elena');
  await logIn(page);
  await expect(page.getByText('You have 2 new matches')).toBeVisible();
  await expect(page.getByText('Elena and Maya liked you back.')).toBeVisible();
  await expect(page.getByTestId('skip-moment')).toHaveCount(0);
  await screenshot(page, 'missed-matches');
  await button(page, 'See your matches').click();
  await expect(page).toHaveURL(/\/matches$/);
  await expect(page.getByRole('button', { name: /^Maya Okafor, .*new match$/ })).toBeVisible();
  await expect(moment(page)).toHaveCount(0);
});

test('coming back to the app plays it, also when the phone needs a moment to load', async ({
  page,
}) => {
  await openApp(page, { asDemoAccount: true });
  await setHidden(page, true);
  await page.evaluate(() => globalThis.__buildifyDemo.controls.setOnline(false));
  await likeBack(page, 'maya');
  await setHidden(page, false);
  await page.waitForTimeout(300);
  await expect(moment(page)).toHaveCount(0);
  await page.evaluate(() => globalThis.__buildifyDemo.controls.setOnline(true));
  await expect(page.getByText('Robin Vale and Maya Okafor')).toBeVisible();
});

test('while you are swiping it only counts, and plays when you open Matches', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await expect(page.getByRole('tab', { name: 'Matches, 4 new' })).toBeVisible();
  await likeBack(page, 'maya');
  await expect(page.getByRole('tab', { name: 'Matches, 5 new' })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(moment(page)).toHaveCount(0);

  await page.getByRole('tab', { name: /^Matches/ }).click();
  await expect(page.getByText('Robin Vale and Maya Okafor')).toBeVisible();
  await button(page, 'Not now').click();
  await expect(page.getByRole('tab', { name: 'Matches, 4 new' })).toBeVisible();
});

test('it never interrupts a chat, and waits until you leave it', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await goTo(page, '/chat/chat:robin-tess');
  const input = page.getByRole('textbox', { name: 'Message' });
  await input.fill('Hello');
  await likeBack(page, 'maya');
  await setHidden(page, true);
  await setHidden(page, false);
  await page.waitForTimeout(700);
  await expect(moment(page)).toHaveCount(0);
  await expect(input).toHaveValue('Hello');
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByText('Robin Vale and Maya Okafor')).toBeVisible();
});

test('it does not come back at once when the server could not be told', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await likeBack(page, 'maya');
  await page.evaluate(() =>
    globalThis.__buildifyDemo.controls.fail('chats.markMatchesSeen', 'unknown', 5),
  );
  await page.getByRole('tab', { name: /^Matches/ }).click();
  await button(page, 'Not now').click();
  await expect(moment(page)).toBeHidden();
  await page.getByRole('tab', { name: 'Find' }).click();
  await page.getByRole('tab', { name: /^Matches/ }).click();
  await page.waitForTimeout(500);
  await expect(moment(page)).toHaveCount(0);
});
