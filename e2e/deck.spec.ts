import { expect, test } from '@playwright/test';

import { openApp, screenshot, watchForProblems } from './helpers';

test('swiping, with the buttons and by hand', async ({ page }) => {
  const problems = watchForProblems(page);
  await openApp(page, { asDemoAccount: true });
  const card = page.getByTestId('top-card');
  await expect(card).toHaveAccessibleName(/^Project: Greenhouse that texts you/);
  await screenshot(page, 'deck');

  await page.getByRole('button', { name: 'Pass', exact: true }).click();
  await expect(card).toHaveAccessibleName(/^Person: Maya Okafor/);

  const box = (await card.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + 150;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y, { steps: 5 });
  await page.mouse.move(x + 160, y, { steps: 5 });
  await page.mouse.up();
  await expect(card).toHaveAccessibleName(/^Person: Elena Marsh/);

  // The card leaves before the swipe is saved, so wait for the saving too.
  const savedSwipes = () =>
    page.evaluate(() =>
      globalThis.__buildifyDemo.controls.backend.store.swipes
        .filter((swipe) => swipe.actorId === 'robin')
        .slice(-2)
        .map(({ targetId, projectId, direction }) => ({ targetId, projectId, direction })),
    );
  await expect.poll(savedSwipes).toEqual([
    { targetId: 'dana', projectId: 'greenhouse', direction: 'pass' },
    { targetId: 'maya', projectId: null, direction: 'like' },
  ]);
  expect(problems).toEqual([]);
});
