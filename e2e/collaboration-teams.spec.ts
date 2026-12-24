import { expect, test, type Page } from '@playwright/test';

import { goTo, openApp, screenshot, watchForProblems } from './helpers';

async function open(page: Page, path: string) {
  await openApp(page, { asDemoAccount: true });
  await goTo(page, path);
}

const members = (page: Page, projectId: string) =>
  page.evaluate(
    (id) =>
      globalThis.__buildifyDemo.controls.backend.store.members
        .filter((row) => row.projectId === id)
        .map((row) => row.personId),
    projectId,
  );

test('inviting a match into a role puts their tool on the board', async ({ page }) => {
  const problems = watchForProblems(page);
  await open(page, '/chat/chat:robin-walt');
  await page.getByRole('button', { name: 'Invite Walt to one of your projects' }).click();

  await expect(page.getByText('Invite Walt to Street tool library')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send invite' })).toBeDisabled();
  await page.getByRole('radio', { name: /^Sensors/ }).click();
  await screenshot(page, 'invite');
  await page.getByRole('button', { name: 'Send invite' }).click();
  await expect(page.getByText('Invited to the Sensors role. No answer yet.')).toBeVisible();

  // The owner sees who is invited on the board as well, until Walt says yes by himself.
  await page.getByRole('button', { name: /^Street tool library, Invited/ }).click();
  await expect(page.getByLabel('Sensors, still needed, Walt is invited')).toBeVisible();
  await expect(page.getByLabel('Sensors, filled by, Walt Ferris')).toBeVisible();
  await screenshot(page, 'project-joined');
  expect(await members(page, 'tool-library')).toEqual(['robin', 'tess', 'walt']);

  await page.getByRole('link', { name: /back$/ }).filter({ visible: true }).click();
  await expect(page.getByText('You and Walt are on this team')).toBeVisible();
  await page.getByRole('button', { name: 'Team chat' }).click();
  await expect(page.getByRole('button', { name: 'Street tool library, 3 people' })).toBeVisible();
  expect(problems).toEqual([]);
});

test('the owner is told when someone joins while they are in the chat', async ({ page }) => {
  await open(page, '/chat/chat:robin-walt');
  await page.getByRole('button', { name: 'Invite Walt to one of your projects' }).click();
  await page.getByRole('radio', { name: /^Copywriting/ }).click();
  await page.getByRole('button', { name: 'Send invite' }).click();
  await expect(page.getByText('Walt joined Street tool library.')).toBeVisible();
  await expect(page.getByText('You and Walt are on this team')).toBeVisible();
});

test('taking back an invite', async ({ page }) => {
  await open(page, '/chat/chat:robin-walt');
  // Walt would accept within seconds, so nobody reacts in this one.
  await page.evaluate(() => {
    globalThis.__buildifyDemo.controls.backend.onActivity = () => {};
  });
  await page.getByRole('button', { name: 'Invite Walt to one of your projects' }).click();
  await page.getByRole('radio', { name: /^Sensors/ }).click();
  await page.getByRole('button', { name: 'Send invite' }).click();
  await page.getByRole('button', { name: 'Cancel invite' }).click();
  await expect(page.getByText(/^You matched without a project/)).toBeVisible();
  expect(await members(page, 'tool-library')).toEqual(['robin', 'tess']);
});

test('starting a project together', async ({ page }) => {
  await open(page, '/chat/chat:robin-walt');
  await page.getByRole('button', { name: 'Start a project' }).click();
  await expect(page.getByText(/^You own the project\. Walt gets an invite/)).toBeVisible();

  await page.getByRole('textbox', { name: 'Title' }).fill('Repair night');
  await page.getByRole('textbox', { name: 'Pitch' }).fill('One evening a month, bring what broke.');
  await page.getByRole('button', { name: 'Choose roles' }).click();
  await page.getByRole('checkbox', { name: 'Events' }).click();
  await page.getByRole('checkbox', { name: 'Welding' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  // The role Walt can do is suggested, and any other can be chosen.
  await expect(page.getByRole('radio', { name: 'Welding, Walt has this skill' })).toBeChecked();
  await screenshot(page, 'project-together');
  await page.getByRole('button', { name: 'Create and invite Walt' }).click();

  await expect(page.getByText('Project created. Walt has an invite.')).toBeVisible();
  await expect(page.getByLabel('Welding, still needed, Walt is invited')).toBeVisible();
  await expect(page.getByLabel('Welding, filled by, Walt Ferris')).toBeVisible();

  // Back goes to the chat you came from, and not to the form.
  await page.getByRole('link', { name: /back$/ }).filter({ visible: true }).click();
  await expect(page.getByText('You and Walt are on this team')).toBeVisible();
});

test('leaving a team opens the role again', async ({ page }) => {
  await open(page, '/project/pedalboard');
  await page.getByRole('button', { name: 'Join Flat-pack pedalboard' }).click();
  await page.getByRole('button', { name: 'See the project' }).click();
  const role = page.getByLabel('Web, filled by, Robin Vale').filter({ visible: true });
  await expect(role).toBeVisible();

  await page.getByRole('button', { name: 'More options' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Leave the team' }).click();
  await expect(page.getByText('Leave Flat-pack pedalboard?')).toBeVisible();
  await page.getByTestId('confirm').click();
  await expect(page.getByText('You left Flat-pack pedalboard.')).toBeVisible();
  expect(await members(page, 'pedalboard')).toEqual(['omar']);

  await goTo(page, '/matches');
  await expect(page.getByRole('button', { name: /^Omar Reyes, / })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Flat-pack pedalboard, / })).toHaveCount(0);
});

test('removing someone from the team', async ({ page }) => {
  await open(page, '/project/tool-library');
  await page.getByRole('button', { name: 'Options for Tess Moreau' }).click();
  await page.getByRole('button', { name: 'Remove from the team' }).click();
  await expect(page.getByText('Remove Tess Moreau from the team?')).toBeVisible();
  await page.getByTestId('confirm').click();
  await expect(page.getByText('Tess is off the team.')).toBeVisible();
  await expect(page.getByLabel('Mobile apps, still needed')).toBeVisible();
  expect(await members(page, 'tool-library')).toEqual(['robin']);
});
