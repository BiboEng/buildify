import { expect, test, type Page } from '@playwright/test';

import { goTo, openApp, screenshot, watchForProblems } from './helpers';

const row = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name}, `) });

/** The screen underneath is still in the page, only hidden, and can hold the same words. */
const onScreen = (page: Page, text: string) => page.getByText(text).filter({ visible: true });

test('the toolbox shows invites, new matches and chats, and unread counts go away', async ({
  page,
}) => {
  const problems = watchForProblems(page);
  await openApp(page, { asDemoAccount: true });
  await expect(page.getByRole('tab', { name: 'Matches, 4 new' })).toBeVisible();
  await page.getByRole('tab', { name: /^Matches/ }).click();

  await expect(page.getByRole('button', { name: 'Join Flat-pack pedalboard' })).toBeVisible();
  await expect(row(page, 'Walt Ferris')).toHaveAccessibleName(/new match$/);
  await expect(row(page, 'Tess Moreau')).toHaveAccessibleName(/Matched on Street tool library/);
  await screenshot(page, 'matches');

  await expect(row(page, 'Kit Adeyemi')).toHaveAccessibleName(/, 2 unread, /);
  await row(page, 'Kit Adeyemi').click();
  await expect(onScreen(page, 'I keep wanting to draw a map of all of them.')).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(row(page, 'Kit Adeyemi')).not.toHaveAccessibleName(/unread/);
  await expect(page.getByRole('tab', { name: 'Matches, 2 new' })).toBeVisible();

  // A message that comes in while you are elsewhere counts, and moves the chat to the top.
  await page.evaluate(() =>
    globalThis.__buildifyDemo.controls.backend.send('tess', {
      id: 'from-tess',
      chatId: 'chat:robin-tess',
      body: 'Mrs Ito says hi.',
    }),
  );
  await expect(row(page, 'Tess Moreau')).toHaveAccessibleName(/, 1 unread, .*Mrs Ito says hi\./);

  // Writing the first message moves a match out of the tray and into the chats.
  await row(page, 'Walt Ferris').click();
  await expect(page.getByText("You're both into repair.")).toBeVisible();
  await screenshot(page, 'chat-new');
  await page.getByRole('textbox', { name: 'Message' }).fill('Hello Walt');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(onScreen(page, 'Hello Walt')).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(row(page, 'Walt Ferris')).toHaveAccessibleName(/Hello Walt|Hi Robin!/);
  await expect(page.getByText('New matches')).toBeHidden();
  expect(problems).toEqual([]);
});

test('accepting an invite puts you on the team and in its chat', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await goTo(page, '/matches');
  await page.getByRole('button', { name: 'Join Flat-pack pedalboard' }).click();

  await expect(page.getByText("You're on the team")).toBeVisible();
  await expect(page.getByLabel('Web, filled by Robin Vale')).toBeVisible();
  await screenshot(page, 'joined');
  await page.getByRole('button', { name: 'Open the team chat' }).click();

  await expect(page.getByRole('button', { name: 'Flat-pack pedalboard, 2 people' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Message' }).fill('Hello from the web');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('Hello from the web')).toBeVisible();

  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByText('Waiting for your answer')).toBeHidden();
  await expect(row(page, 'Flat-pack pedalboard')).toHaveAccessibleName(/Team chat, 2 people/);
});

test('declining an invite keeps the chat', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await goTo(page, '/matches');
  await page.getByRole('button', { name: 'Decline the invite to Flat-pack pedalboard' }).click();
  await expect(page.getByText('Invite declined. You can still chat with Omar.')).toBeVisible();
  await expect(page.getByText('Waiting for your answer')).toBeHidden();
  await expect(row(page, 'Omar Reyes')).toBeVisible();
});

test('losing the role to someone else says why the invite is gone', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await goTo(page, '/matches');
  const join = page.getByRole('button', { name: 'Join Flat-pack pedalboard' });
  await expect(join).toBeVisible();
  // Theo gets the only spot a moment before, and this phone has not heard about it yet.
  await page.evaluate(() => {
    const { store } = globalThis.__buildifyDemo.controls.backend;
    const joinedAt = new Date().toISOString();
    const roleId = 'pedalboard:web';
    store.members.push({ projectId: 'pedalboard', personId: 'theo', roleId, joinedAt });
    store.invites.forEach((invite) => (invite.status = 'cancelled'));
  });
  await join.click();
  await expect(
    page.getByText('The Web role was just filled. Omar can invite you to another one.'),
  ).toBeVisible();
  await expect(page.getByText('Waiting for your answer')).toBeHidden();
  await expect(page.getByText("You're on the team")).toBeHidden();
});

test('an answer that does not get through can be given again', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await goTo(page, '/matches');
  await page.evaluate(() => globalThis.__buildifyDemo.controls.fail('teams.answer', 'offline'));
  const join = page.getByRole('button', { name: 'Join Flat-pack pedalboard' });
  await join.click();
  await expect(page.getByText("You're offline", { exact: true })).toBeVisible();
  await join.click();
  await expect(page.getByText("You're on the team")).toBeVisible();
});

test('an empty toolbox leads to the deck', async ({ page }) => {
  await openApp(page);
  await page.evaluate(async () => {
    const { auth, controls } = globalThis.__buildifyDemo;
    const user = controls.backend.signUp({ email: 'new@example.com', password: 'password-1' });
    Object.assign(controls.backend.profileRow(user.id), {
      name: 'Alex Novak',
      bio: 'I like old radios.',
      city: 'Ottawa',
      skills: ['sewing'],
      interests: ['fashion'],
      intent: 'looking',
      onboardingStep: null,
    });
    await auth.logIn({ email: 'new@example.com', password: 'password-1' });
  });
  await page.getByRole('tab', { name: 'Matches' }).click();
  await expect(page.getByText('Your toolbox is empty')).toBeVisible();
  await screenshot(page, 'matches-empty');
  await page.getByRole('button', { name: 'Find people and projects' }).click();
  await expect(page.getByTestId('top-card')).toBeVisible();
});
