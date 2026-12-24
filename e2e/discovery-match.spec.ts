import { expect, test, type Page } from '@playwright/test';

import { openApp, screenshot, watchForProblems } from './helpers';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const topCard = (page: Page) => page.getByTestId('top-card');

declare global {
  var __taps: number;
}

/** Counts the haptic taps, which are vibrations in a browser. */
async function countTaps(page: Page) {
  await page.addInitScript(() => {
    globalThis.__taps = 0;
    navigator.vibrate = () => {
      globalThis.__taps += 1;
      return true;
    };
  });
  return () => page.evaluate(() => globalThis.__taps);
}

test('a match shows both names and why, and opens the chat', async ({ page }) => {
  const problems = watchForProblems(page);
  const taps = await countTaps(page);
  await openApp(page, { asDemoAccount: true });
  await button(page, 'Like').click();

  await expect(page.getByText('Robin Vale and Dana Whitlock')).toBeVisible();
  await expect(page.getByText('You matched on Greenhouse that texts you.')).toBeVisible();
  await expect(page.getByText('It needs 2 of your skills.')).toBeVisible();
  // Gone once the moment has played, which is when the buttons work.
  await expect(page.getByTestId('skip-moment')).toHaveCount(0);
  expect(await taps()).toBe(1);
  await screenshot(page, 'match');

  await button(page, 'Send a message').click();
  await expect(page).toHaveURL(/\/chat\//);
  await expect(page.getByTestId('match-moment')).toBeHidden();
  const chatId = decodeURIComponent(new URL(page.url()).pathname.split('/').pop() ?? '');
  const matchedWith = await page.evaluate(async (id) => {
    const chat = await globalThis.__buildifyDemo.chats.get(id);
    return chat.kind === 'direct' ? chat.person.name : null;
  }, chatId);
  expect(matchedWith).toBe('Dana Whitlock');
  expect(problems).toEqual([]);
});

test('tapping skips to the end, and Keep swiping goes back to the deck', async ({ page }) => {
  const taps = await countTaps(page);
  await openApp(page, { asDemoAccount: true });
  await button(page, 'Like').click();
  const skip = page.getByTestId('skip-moment');
  await skip.click();
  await expect(skip).toHaveCount(0);
  await expect(page.getByText('Robin Vale and Dana Whitlock')).toBeVisible();
  expect(await taps()).toBe(1);

  await button(page, 'Keep swiping').click();
  await expect(page.getByTestId('match-moment')).toBeHidden();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Maya/);
  // A match cannot be undone.
  await expect(button(page, 'Undo the last swipe')).toBeHidden();
});

test('two quick likes that both match are shown one after the other', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await page.evaluate(() => globalThis.__buildifyDemo.controls.setLatency(700));
  await button(page, 'Like').click();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Maya/);
  await button(page, 'Like').click();

  await expect(page.getByText('Robin Vale and Dana Whitlock')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() =>
        globalThis.__buildifyDemo.controls.backend.store.matches.some(
          (match) => match.people.includes('maya') && match.people.includes('robin'),
        ),
      ),
    )
    .toBe(true);
  await page.waitForTimeout(300);
  await expect(page.getByTestId('skip-moment')).toHaveCount(0);
  await button(page, 'Keep swiping').click();
  await expect(page.getByText('Robin Vale and Maya Okafor')).toBeVisible();
  await expect(page.getByText('You are both looking for something to build.')).toBeVisible();
  await expect(page.getByText("Maya has 4 skills you don't.")).toBeVisible();
  await expect(page.getByTestId('skip-moment')).toHaveCount(0);
  await button(page, 'Keep swiping').click();
  await expect(page.getByTestId('match-moment')).toBeHidden();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Elena/);
});

test('a match while finding people names the project', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await page.getByTestId('switch-deck').click();
  await button(page, 'People for Street tool library').click();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Jonas/);
  await button(page, 'Like').click();
  await expect(page.getByText('Robin Vale and Jonas Weber')).toBeVisible();
  await expect(page.getByText('You matched on Street tool library.')).toBeVisible();
  await expect(page.getByText('Jonas has 1 skill you need.')).toBeVisible();
});

test('the last card in the deck can still have its moment', async ({ page }) => {
  await openApp(page);
  await page.evaluate(async () => {
    const { auth, controls, demoAccount } = globalThis.__buildifyDemo;
    const { store } = controls.backend;
    store.projects.forEach((project) => {
      if (project.ownerId !== 'robin') project.status = 'closed';
    });
    store.profiles.forEach((person) => {
      if (person.id !== 'robin' && person.id !== 'maya') person.intent = 'has_project';
    });
    if (demoAccount) await auth.logIn(demoAccount);
  });
  await button(page, 'Like').click();
  await expect(page.getByText('Robin Vale and Maya Okafor')).toBeVisible();
  // The deck behind it has already found out that it is empty, without starting the moment again.
  await expect(page.getByTestId('skip-moment')).toHaveCount(0);
  await page.waitForTimeout(300);
  await expect(page.getByTestId('skip-moment')).toHaveCount(0);
  await button(page, 'Keep swiping').click();
  await expect(page.getByText('Nothing new right now')).toBeVisible();
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the finished moment is there straight away', async ({ page }) => {
    const taps = await countTaps(page);
    await openApp(page, { asDemoAccount: true });
    await button(page, 'Like').click();
    await expect(page.getByText('Robin Vale and Dana Whitlock')).toBeVisible();
    await expect(page.getByTestId('skip-moment')).toHaveCount(0, { timeout: 100 });
    expect(await taps()).toBe(1);
    await screenshot(page, 'match-reduced-motion');
  });
});
