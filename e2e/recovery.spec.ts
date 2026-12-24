import { expect, test } from '@playwright/test';

import { goTo, openApp } from './helpers';

for (const choice of ['Pass', 'Like']) {
  test(`${choice} on someone who deleted their account moves on to the next card`, async ({
    page,
  }) => {
    await openApp(page, { asDemoAccount: true });
    const top = page.getByTestId('top-card');
    const before = await top.getAttribute('aria-label');
    await page.evaluate(async () => {
      const { controls, deck } = globalThis.__buildifyDemo;
      const card = (await deck.cards({ mode: 'looking' }))[0]!;
      const gone = card.kind === 'project' ? card.project.ownerId : card.person.id;
      controls.backend.deleteAccount(gone);
    });
    const swiped = page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const { deck } = globalThis.__buildifyDemo;
          const swipe = deck.swipe;
          deck.swipe = (input) => swipe(input).finally(() => setTimeout(resolve, 300));
        }),
    );
    await page.getByRole('button', { name: choice, exact: true }).click();
    await swiped;
    await expect(top).toBeVisible();
    expect(await top.getAttribute('aria-label')).not.toBe(before);
    await expect(page.getByRole('alert')).toHaveCount(choice === 'Like' ? 1 : 0);
  });
}

test('a message the server did not answer can be sent again while online', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await goTo(page, '/chat/chat:robin-tess');
  await page.evaluate(() => globalThis.__buildifyDemo.controls.fail('chats.send', 'offline'));
  await page.getByLabel('Message', { exact: true }).fill('Are you there');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('Not sent', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Not sent', { exact: true })).toBeHidden();
  await expect(page.getByText('Are you there')).toBeVisible();
});

test('matches say so when invites did not load, and do not call it empty', async ({ page }) => {
  await openApp(page);
  await page.evaluate(async () => {
    const demo = globalThis.__buildifyDemo;
    demo.chats.list = async () => [];
    demo.controls.fail('teams.invites', 'offline', 99);
    if (demo.demoAccount) await demo.auth.logIn(demo.demoAccount);
  });
  await page.getByRole('tab', { name: /Matches/ }).click();
  await expect(page.getByText("You're offline", { exact: true })).toBeVisible();
  await expect(page.getByText('Your toolbox is empty')).toBeHidden();
  await page.evaluate(() => globalThis.__buildifyDemo.controls.clearFaults());
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText("You're offline", { exact: true })).toBeHidden();
});

test('says that the account is deleted, also when the server finishes late', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await page.evaluate(() => {
    const { auth } = globalThis.__buildifyDemo;
    const deleteAccount = auth.deleteAccount;
    // Like the real one: the session ends first, and the call is done a little later.
    auth.deleteAccount = async () => {
      await deleteAccount();
      await new Promise((resolve) => setTimeout(resolve, 300));
    };
  });
  await goTo(page, '/settings/delete-account');
  await page.getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await page.getByTestId('confirm').click();
  await expect(page.getByText('Your account is deleted.')).toBeVisible();
});
