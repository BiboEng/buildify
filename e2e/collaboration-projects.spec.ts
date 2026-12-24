import { expect, test, type Locator, type Page } from '@playwright/test';

import { goTo, openApp, screenshot, watchForProblems } from './helpers';

const LIBRARY = '/project/tool-library';

async function open(page: Page, path: string) {
  await openApp(page, { asDemoAccount: true });
  await goTo(page, path);
}

/** What is stored, whatever the screen says. */
const stored = (page: Page, title: string) =>
  page.evaluate(
    (name) =>
      globalThis.__buildifyDemo.controls.backend.store.projects.find((row) => row.title === name),
    title,
  );

/** The screens underneath are still in the page, only hidden, and can hold the same words. */
const onScreen = (locator: Locator) => locator.filter({ visible: true });

const headerBack = (page: Page) => onScreen(page.getByRole('link', { name: /back$/ }));

test('creating a project, and finding it on the projects tab', async ({ page }) => {
  const problems = watchForProblems(page);
  await openApp(page, { asDemoAccount: true });
  await page.getByRole('tab', { name: 'Projects' }).click();
  await expect(page.getByRole('button', { name: /^Street tool library, / })).toBeVisible();
  await screenshot(page, 'projects');
  await page.getByRole('button', { name: 'Start a new project' }).click();

  // Nothing filled in: it says what is missing and stays where it is.
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByText('Check these first: Title, Pitch, Roles.')).toBeVisible();
  await expect(page.getByText('Give your project a title.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'City' })).toHaveValue('Toronto');

  await page.getByRole('textbox', { name: 'Title' }).fill('Bench that folds away');
  await page.getByRole('textbox', { name: 'Pitch' }).fill('A workbench for people without a shed.');
  await page.getByRole('radio', { name: 'Prototype' }).click();
  await page.getByRole('button', { name: 'Choose roles' }).click();
  await page.getByRole('checkbox', { name: 'Woodworking' }).click();
  await page.getByRole('checkbox', { name: 'CAD' }).click();
  await screenshot(page, 'project-roles');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'More: People for Woodworking' }).click();
  await page.getByRole('textbox', { name: 'Link 1' }).fill('http://example.com');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByText('Check these first: Links.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Link 1' }).fill('example.com/bench');
  await screenshot(page, 'project-new');
  await page.getByRole('button', { name: 'Create project' }).click();

  await expect(page.getByLabel('Woodworking, still needed, 2 open spots')).toBeVisible();
  await expect(onScreen(page.getByLabel('CAD, still needed'))).toBeVisible();
  await expect(page.getByRole('link', { name: 'example.com' })).toBeVisible();
  expect(await stored(page, 'Bench that folds away')).toMatchObject({
    ownerId: 'robin',
    stage: 'prototype',
    status: 'open',
    links: ['https://example.com/bench'],
  });

  await headerBack(page).click();
  await expect(page.getByRole('button', { name: /^Bench that folds away, / })).toHaveAccessibleName(
    'Bench that folds away, Looking for people, 3 open spots, only you so far',
  );
  expect(problems).toEqual([]);
});

test('editing keeps what you typed when saving fails or you nearly leave', async ({ page }) => {
  await open(page, LIBRARY);
  await expect(page.getByLabel('Mobile apps, filled by, Tess Moreau')).toBeVisible();
  await screenshot(page, 'project');
  await page.getByRole('button', { name: 'Edit project' }).click();

  // Tess has this role, so it cannot be taken off or shrunk, and the form says why.
  await expect(page.getByText(/^Tess Moreau has this role\./)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove Mobile apps' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Fewer: People for Mobile apps' })).toBeDisabled();
  await page.getByRole('button', { name: 'Add or remove roles' }).click();
  await expect(page.getByRole('checkbox', { name: 'Mobile apps' })).toBeDisabled();
  await page.getByRole('button', { name: 'Done' }).click();

  const title = page.getByRole('textbox', { name: 'Title' });
  await title.fill('Street tool shed');
  await page.getByRole('button', { name: 'Remove Copywriting' }).click();
  await screenshot(page, 'project-edit');

  await headerBack(page).click();
  await expect(page.getByText('Leave without saving?')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(title).toHaveValue('Street tool shed');

  await page.evaluate(() => globalThis.__buildifyDemo.controls.fail('projects.update', 'offline'));
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText("You're offline", { exact: true })).toBeVisible();
  await expect(title).toHaveValue('Street tool shed');

  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved.')).toBeVisible();
  await expect(onScreen(page.getByText('Street tool shed'))).toBeVisible();
  await expect(page.getByLabel('Copywriting, still needed')).toHaveCount(0);
  expect((await stored(page, 'Street tool shed'))?.roles.map(({ skill }) => skill)).toEqual([
    'mobile',
    'sensors',
  ]);
});

test('leaving an edit without saving changes nothing', async ({ page }) => {
  await open(page, LIBRARY);
  await page.getByRole('button', { name: 'Edit project' }).click();
  await page.getByRole('textbox', { name: 'Title' }).fill('Something else');
  await headerBack(page).click();
  await page.getByRole('button', { name: 'Leave without saving' }).click();
  await expect(page.getByRole('button', { name: 'Edit project' })).toBeVisible();
  expect(await stored(page, 'Something else')).toBeUndefined();

  // With nothing changed there is nothing to ask.
  await page.getByRole('button', { name: 'Edit project' }).click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Street tool library');
  await headerBack(page).click();
  await expect(page.getByRole('button', { name: 'Edit project' })).toBeVisible();
});

test('pausing, resuming, closing and reopening a project', async ({ page }) => {
  await open(page, LIBRARY);
  const status = async () => (await stored(page, 'Street tool library'))?.status;

  await page.getByRole('button', { name: 'More options' }).click();
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByText('Paused', { exact: true })).toBeVisible();
  expect(await status()).toBe('paused');
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect(page.getByText('Looking for people')).toBeVisible();
  expect(await status()).toBe('open');

  await page.getByRole('button', { name: 'More options' }).click();
  await page.getByRole('button', { name: 'Close the project' }).click();
  await expect(page.getByText('Close Street tool library?')).toBeVisible();
  await page.getByTestId('confirm').click();
  await expect(page.getByText('Closed', { exact: true })).toBeVisible();
  expect(await status()).toBe('closed');
  await screenshot(page, 'project-closed');

  await page.getByRole('button', { name: 'Reopen' }).click();
  await expect(page.getByText('Looking for people')).toBeVisible();
  expect(await status()).toBe('open');
});

test('a visitor sees which open roles they could fill', async ({ page }) => {
  await open(page, '/project/greenhouse');
  await expect(onScreen(page.getByText('Needs 2 of your skills'))).toBeVisible();
  await expect(page.getByLabel('Web, still needed, and you have it')).toBeVisible();
  await expect(onScreen(page.getByLabel('Soldering, still needed'))).toBeVisible();
  await screenshot(page, 'project-visitor');
  await expect(page.getByRole('button', { name: 'Edit project' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /team chat/ })).toHaveCount(0);
});

test('a project that is gone says so', async ({ page }) => {
  await open(page, '/project/does-not-exist');
  await expect(page.getByText("This isn't available any more")).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
});
