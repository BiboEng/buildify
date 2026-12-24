import { expect, test, type Page } from '@playwright/test';

import { goTo, openApp, screenshot, watchForProblems } from './helpers';

async function open(page: Page, path: string) {
  await openApp(page, { asDemoAccount: true });
  await goTo(page, path);
}

const store = (page: Page) =>
  page.evaluate(() => {
    const { reports, blocks, users, projects, matches } =
      globalThis.__buildifyDemo.controls.backend.store;
    return {
      reports: reports.map(({ createdAt: _createdAt, ...report }) => report),
      blocks: blocks.map(({ blockerId, blockedId }) => `${blockerId} blocked ${blockedId}`),
      users: users.map(({ id }) => id),
      projects: projects.map(({ id }) => id),
      openMatches: matches.filter(({ endedAt }) => endedAt === null).map(({ id }) => id),
    };
  });

/** Closes the question, and waits until it has slid away. */
async function cancel(page: Page, question: string) {
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText(question)).toBeHidden();
}

const chatRow = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name}, `) });

test('reporting someone, blocking them too, and unblocking them later', async ({ page }) => {
  const problems = watchForProblems(page);
  await open(page, '/chat/chat:omar-robin');
  await page.getByRole('button', { name: 'More options' }).click();
  await page.getByRole('button', { name: 'Report Omar' }).click();

  // A report needs a reason, and "Something else" needs words.
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByText('Choose what fits best.')).toBeVisible();
  await page.getByRole('radio', { name: 'Something else' }).click();
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByText('Say what is wrong in a few words.')).toBeVisible();
  expect((await store(page)).reports).toEqual([]);

  await page.getByRole('radio', { name: 'Spam or a scam' }).click();
  await page.getByRole('textbox', { name: /^What happened/ }).fill('Wants me to pay for plywood.');
  await screenshot(page, 'report');
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByText('Report sent')).toBeVisible();
  await screenshot(page, 'report-sent');
  expect((await store(page)).reports).toEqual([
    {
      reporterId: 'robin',
      personId: 'omar',
      reason: 'spam',
      details: 'Wants me to pay for plywood.',
    },
  ]);

  await page.getByRole('button', { name: 'Block Omar' }).click();
  await expect(page.getByText('Omar is blocked. You can undo this in Settings.')).toBeVisible();
  await expect(page.getByRole('tab', { name: /^Matches/ })).toBeVisible();
  expect((await store(page)).blocks).toEqual(['robin blocked omar']);

  // Omar, the chat and the invite are gone from the toolbox.
  await goTo(page, '/matches');
  await expect(chatRow(page, 'Tess Moreau')).toBeVisible();
  await expect(chatRow(page, 'Omar Reyes')).toHaveCount(0);
  await expect(page.getByText('Waiting for your answer')).toHaveCount(0);

  await goTo(page, '/settings');
  await screenshot(page, 'settings');
  await page.getByRole('button', { name: 'Blocked people' }).click();
  await screenshot(page, 'settings-blocked');
  await page.getByRole('button', { name: 'Unblock Omar Reyes' }).click();
  await expect(page.getByText("You haven't blocked anyone")).toBeVisible();
  expect((await store(page)).blocks).toEqual([]);
  expect(problems).toEqual([]);
});

test('reporting one message shows which one', async ({ page }) => {
  await open(page, '/chat/chat:omar-robin');
  const box = (await page.getByLabel(/In a flat box that I also cut myself/).boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 20);
  await page.mouse.down();
  await expect(page.getByText('Message from Omar Reyes')).toBeVisible();
  await page.mouse.up();
  await page.getByRole('button', { name: 'Report this message' }).click();

  await expect(page.getByText('About a message they sent')).toBeVisible();
  await expect(
    page.getByText('In a flat box that I also cut myself.').filter({ visible: true }),
  ).toBeVisible();
  await page.getByRole('radio', { name: 'Harassment or threats' }).click();
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByText('Report sent')).toBeVisible();
  expect((await store(page)).reports).toMatchObject([
    { personId: 'omar', messageId: 'chat:omar-robin:2', reason: 'harassment' },
  ]);

  // Done goes back to the chat, which is still there because nobody was blocked.
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('textbox', { name: 'Message' })).toBeVisible();
});

test('reporting a project from its page', async ({ page }) => {
  await open(page, '/project/greenhouse');
  await page.getByRole('button', { name: 'More options' }).click();
  await page.getByRole('button', { name: 'Report this project' }).click();
  await expect(page.getByText('About the project Greenhouse that texts you')).toBeVisible();
  await page.getByRole('radio', { name: 'Pretending to be someone else' }).click();
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByText('Report sent')).toBeVisible();
  expect((await store(page)).reports).toMatchObject([
    { personId: 'dana', projectId: 'greenhouse', reason: 'fake_profile' },
  ]);
});

test('a report that fails to send can be sent again', async ({ page }) => {
  await open(page, '/report?personId=maya');
  await page.evaluate(() => globalThis.__buildifyDemo.controls.fail('safety.report', 'offline'));
  await page.getByRole('radio', { name: 'Spam or a scam' }).click();
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByText("You're offline", { exact: true })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Spam or a scam' })).toBeChecked();
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByText('Report sent')).toBeVisible();
});

test('unmatching closes the chat, and only after asking', async ({ page }) => {
  await open(page, '/matches');
  await chatRow(page, 'Kit Adeyemi').click();
  await page.getByRole('button', { name: 'More options' }).click();
  await page.getByRole('button', { name: 'Unmatch' }).click();
  await expect(page.getByText('Unmatch Kit Adeyemi?')).toBeVisible();
  await cancel(page, 'Unmatch Kit Adeyemi?');
  expect((await store(page)).openMatches).toContain('match:kit-robin');

  await page.getByRole('button', { name: 'More options' }).click();
  await page.getByRole('button', { name: 'Unmatch' }).click();
  await page.getByTestId('confirm').click();
  await expect(page.getByText('You unmatched Kit.')).toBeVisible();
  await expect(chatRow(page, 'Tess Moreau')).toBeVisible();
  await expect(chatRow(page, 'Kit Adeyemi')).toHaveCount(0);
  expect((await store(page)).openMatches).not.toContain('match:kit-robin');
});

test('logging out, with a warning about messages that were not sent', async ({ page }) => {
  await open(page, '/chat/chat:robin-tess');
  await page.evaluate(() => globalThis.__buildifyDemo.controls.fail('chats.send', 'unknown'));
  await page.getByRole('textbox', { name: 'Message' }).fill('Lost');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('Not sent')).toBeVisible();

  await goTo(page, '/settings');
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByText('One message has not been sent yet and will be lost.')).toBeVisible();
  await page.getByTestId('confirm').click();
  await expect(page.getByRole('tab', { name: /^Matches/ })).toHaveCount(0);
  expect((await store(page)).users).toContain('robin');
});

test('deleting the account says what goes and takes two steps', async ({ page }) => {
  await open(page, '/settings');
  await page.getByRole('button', { name: 'Delete account' }).click();
  await expect(page.getByText('Street tool library. One other person loses it too.')).toBeVisible();
  await expect(page.getByText('Your 4 matches and every message you wrote')).toBeVisible();
  await screenshot(page, 'settings-delete');

  const button = page.getByRole('button', { name: 'Delete my account' });
  await expect(button).toBeDisabled();
  await page.getByRole('checkbox', { name: "I understand that this can't be undone" }).click();
  await button.click();
  await expect(page.getByText('Delete your account for good?')).toBeVisible();
  await cancel(page, 'Delete your account for good?');
  expect((await store(page)).users).toContain('robin');

  await button.click();
  await page.getByTestId('confirm').click();
  await expect(page.getByText('Your account is deleted.')).toBeVisible();
  await expect(page.getByRole('tab', { name: /^Matches/ })).toHaveCount(0);
  const { users, projects, openMatches } = await store(page);
  expect(users).not.toContain('robin');
  expect(projects).not.toContain('tool-library');
  expect(openMatches).toEqual([]);
});
