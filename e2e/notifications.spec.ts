import { expect, test, type Page } from '@playwright/test';

import type { NotificationState } from '../src/domain/types';
import { goTo, openApp, screenshot, watchForProblems } from './helpers';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const topCard = (page: Page) => page.getByTestId('top-card');
const offer = (page: Page) => page.getByText('Hear about it when they like you back?');

const allow = (page: Page, state: NotificationState, answer: NotificationState = 'on') =>
  page.evaluate(([now, then]) => globalThis.__buildifyDemo.controls.allowNotifications(now, then), [
    state,
    answer,
  ] as const);

/** Nobody in the deck has liked you yet, so a like never turns into a match. */
const forgetLikes = (page: Page) =>
  page.evaluate(() => {
    const { store } = globalThis.__buildifyDemo.controls.backend;
    store.swipes = store.swipes.filter(({ targetId }) => targetId !== 'robin');
  });

test('they are offered once, after the first like', async ({ page }) => {
  const problems = watchForProblems(page);
  await openApp(page, { asDemoAccount: true });
  await allow(page, 'not_asked');
  await forgetLikes(page);

  const first = await topCard(page).getAttribute('aria-label');
  await button(page, 'Pass').click();
  await expect(topCard(page)).not.toHaveAccessibleName(first ?? '');
  await page.waitForTimeout(300);
  await expect(offer(page)).toBeHidden();

  await button(page, 'Like').click();
  await expect(offer(page)).toBeVisible();
  await screenshot(page, 'notifications-offer');
  await button(page, 'Turn on notifications').click();
  await expect(offer(page)).toBeHidden();
  await expect
    .poll(() => page.evaluate(() => globalThis.__buildifyDemo.notifications.state()))
    .toBe('on');

  await button(page, 'Like').click();
  await page.waitForTimeout(500);
  await expect(offer(page)).toBeHidden();
  expect(problems).toEqual([]);
});

test('saying no leaves them for Settings', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await allow(page, 'not_asked');
  await forgetLikes(page);
  await button(page, 'Like').click();
  await expect(offer(page)).toBeVisible();
  await button(page, 'Cancel').click();
  await expect(offer(page)).toBeHidden();
  await button(page, 'Like').click();
  await page.waitForTimeout(500);
  await expect(offer(page)).toBeHidden();

  await goTo(page, '/settings');
  const row = page.getByRole('button', { name: /^Turn on notifications, Off\./ });
  await screenshot(page, 'settings-notifications');
  await page.evaluate(() =>
    globalThis.__buildifyDemo.controls.fail('notifications.turnOn', 'offline'),
  );
  await row.click();
  await expect(page.getByText(/offline/i).first()).toBeVisible();
  await row.click();
  await expect(page.getByRole('button', { name: /^Notifications are on, / })).toBeVisible();
});

test('nothing about them shows where there are none', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await forgetLikes(page);
  await button(page, 'Like').click();
  await page.waitForTimeout(500);
  await expect(offer(page)).toBeHidden();
  await goTo(page, '/settings');
  await expect(page.getByText('Blocked people')).toBeVisible();
  await expect(page.getByText(/notifications/i)).toBeHidden();
});

test('tapping one opens what it is about', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  const tap = (path: '/matches' | `/chat/${string}`) =>
    page.evaluate((to) => globalThis.__buildifyDemo.controls.tapNotification(to), path);

  await tap('/chat/chat:robin-tess');
  await expect(page).toHaveURL(/\/chat\//);
  await expect(page.getByRole('textbox', { name: 'Message' })).toBeVisible();

  // From inside a chat, a match goes back to the tabs, where its moment plays.
  await page.evaluate(() => {
    const { backend } = globalThis.__buildifyDemo.controls;
    backend.store.swipes = backend.store.swipes.filter(
      ({ actorId, targetId }) => actorId !== 'maya' && targetId !== 'maya',
    );
    backend.swipe('robin', { targetId: 'maya', projectId: null, direction: 'like' });
    backend.swipe('maya', { targetId: 'robin', projectId: null, direction: 'like' });
  });
  await tap('/matches');
  await expect(page).toHaveURL(/\/matches$/);
  await expect(page.getByText('Robin Vale and Maya Okafor')).toBeVisible();
  await button(page, 'Not now').click();
  await expect(page.getByRole('tab', { name: /^Matches/ })).toHaveCount(1);
});
