import { expect, test, type Page } from '@playwright/test';

import { goTo, openApp, screenshot, watchForProblems } from './helpers';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const topCard = (page: Page) => page.getByTestId('top-card');
const savedProfile = (page: Page) => page.evaluate(() => globalThis.__buildifyDemo.profiles.me());

async function openOwnProfile(page: Page) {
  await openApp(page, { asDemoAccount: true });
  await page.getByRole('tab', { name: 'Profile' }).click();
  await expect(button(page, 'Edit profile')).toBeVisible();
}

test('your own profile, the way other people see it', async ({ page }) => {
  const problems = watchForProblems(page);
  await openOwnProfile(page);
  await expect(page.getByText('Robin Vale')).toBeVisible();
  await expect(page.getByText('I build small web tools for people on my street.')).toBeVisible();
  await expect(page.getByText('Has a project and is looking for more')).toBeVisible();
  await expect(page.getByLabel('UI design', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'example on GitHub' })).toBeVisible();
  await expect(page.getByText('Local community, Repair, Open source, Cycling')).toBeVisible();
  await screenshot(page, 'profile');

  await button(page, 'Settings').click();
  await expect(page).toHaveURL(/\/settings$/);
  expect(problems).toEqual([]);
});

test('editing a profile', async ({ page }) => {
  const problems = watchForProblems(page);
  await openOwnProfile(page);
  await button(page, 'Edit profile').click();
  await field(page, 'Name').fill('Robin A. Vale');
  await button(page, 'Remove photo').click();
  await page.getByTestId('is-looking').click();
  await button(page, 'More: Hours a week').click();

  await button(page, 'Change skills').click();
  await page.getByTestId('skill-backend').click();
  await page.getByTestId('skill-photography').click();
  await expect(page.getByText('3 of 10 chosen')).toBeVisible();
  await screenshot(page, 'profile-edit-skills');
  await button(page, 'Done').click();
  await button(page, 'Change interests').click();
  await page.getByTestId('interest-space').click();
  await button(page, 'Done').click();
  await button(page, 'Remove link 1').click();
  await screenshot(page, 'profile-edit');
  await button(page, 'Save changes').click();

  await expect(page.getByText('Profile saved.')).toBeVisible();
  await expect(page.getByText('Robin A. Vale')).toBeVisible();
  await expect(page.getByLabel('Photography', { exact: true })).toBeVisible();
  await expect(page.getByText('9 hours a week')).toBeVisible();
  expect(await savedProfile(page)).toMatchObject({
    name: 'Robin A. Vale',
    photoUrl: null,
    intent: 'has_project',
    hoursPerWeek: 9,
    skills: ['web', 'ui-design', 'photography'],
    interests: ['local-community', 'repair', 'open-source', 'cycling', 'space'],
    portfolioUrls: [],
    githubUrl: 'https://github.com/example',
  });
  expect(problems).toEqual([]);
});

test('a form with mistakes is not saved, and says which fields to look at', async ({ page }) => {
  await openOwnProfile(page);
  await button(page, 'Edit profile').click();
  await field(page, 'City').fill('');
  await field(page, 'Link 1').fill('http://example.com');
  await button(page, 'Save changes').click();
  await expect(page.getByText('Check these first: city, other links.')).toBeVisible();
  await expect(page.getByText('Enter the city you live in.')).toBeVisible();
  await expect(field(page, 'City')).toBeFocused();
  await screenshot(page, 'profile-edit-errors');
  expect((await savedProfile(page)).city).toBe('Toronto');
});

test('a save that fails keeps the form, and can be tried again', async ({ page }) => {
  await openOwnProfile(page);
  await button(page, 'Edit profile').click();
  await field(page, 'Bio').fill('I build things that survive the weather.');
  await page.evaluate(() => globalThis.__buildifyDemo.controls.setOnline(false));
  await button(page, 'Save changes').click();
  await expect(page.getByRole('alert')).toContainText("You're offline");
  await expect(field(page, 'Bio')).toHaveValue('I build things that survive the weather.');

  await page.evaluate(() => globalThis.__buildifyDemo.controls.setOnline(true));
  await button(page, 'Save changes').click();
  await expect(page.getByText('Profile saved.')).toBeVisible();
  await expect(page.getByText('I build things that survive the weather.')).toBeVisible();
});

test('leaving with unsaved changes asks first', async ({ page }) => {
  await openOwnProfile(page);
  await button(page, 'Edit profile').click();
  const back = page.getByRole('link', { name: 'Buildify, back' });
  // Nothing typed yet, so there is nothing to ask.
  await back.click();
  await expect(button(page, 'Edit profile')).toBeVisible();

  await button(page, 'Edit profile').click();
  await field(page, 'Name').fill('Somebody else');
  await back.click();
  await expect(page.getByText('Leave without saving?')).toBeVisible();
  await button(page, 'Cancel').click();
  await expect(page.getByText('Leave without saving?')).toBeHidden();
  await expect(field(page, 'Name')).toHaveValue('Somebody else');

  await back.click();
  await page.getByTestId('confirm').click();
  await expect(button(page, 'Edit profile')).toBeVisible();
  await expect(page.getByText('Robin Vale')).toBeVisible();
  expect((await savedProfile(page)).name).toBe('Robin Vale');
});

test('the deck can send someone straight to their skills', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await goTo(page, '/profile/edit?section=skills');
  await expect(button(page, 'Change skills')).toBeInViewport();
  await expect(page.getByLabel('UI design, one of your skills')).toBeInViewport();
});

test("someone else's profile, opened from the deck", async ({ page }) => {
  const problems = watchForProblems(page);
  await openApp(page, { asDemoAccount: true });
  await button(page, 'Pass').click();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Maya/);
  await topCard(page).click();
  await expect(page).toHaveURL(/\/person\/maya$/);
  // The deck is still underneath, so look at the last one of each. The reason is the same on both.
  await expect(page.getByText('I lay out small circuit boards.').last()).toBeVisible();
  await expect(page.getByText("Has 4 skills you don't").last()).toBeVisible();
  await expect(page.getByLabel("PCB design, you don't have it")).toBeVisible();
  await expect(page.getByText('You both like open source and repair.')).toBeVisible();
  await expect(button(page, 'Edit profile')).toBeHidden();
  await screenshot(page, 'person');

  await button(page, 'More options').click();
  await button(page, 'Report Maya').click();
  await expect(page).toHaveURL(/\/report\?personId=maya/);
  expect(problems).toEqual([]);
});

test('blocking someone from their profile takes them out of the app', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await button(page, 'Pass').click();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Maya/);
  await topCard(page).click();
  await button(page, 'More options').click();
  await button(page, 'Block Maya').click();
  await expect(page.getByText('Block Maya Okafor?')).toBeVisible();
  await page.getByTestId('confirm').click();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Elena/);

  await goTo(page, '/person/maya');
  await expect(page.getByText("This isn't available any more")).toBeVisible();
  await expect(button(page, 'More options')).toBeHidden();
  await expect(button(page, 'Try again')).toBeHidden();
  await screenshot(page, 'person-gone');
});

test('a profile that does not load says so and can be tried again', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await page.evaluate(() => globalThis.__buildifyDemo.controls.hang('profiles.get'));
  await goTo(page, '/person/theo');
  await expect(page.getByRole('progressbar', { name: 'Loading the profile' })).toBeVisible();
  await page.evaluate(() => globalThis.__buildifyDemo.controls.clearFaults());
  await expect(page.getByText('Give me a bracket that keeps snapping')).toBeVisible();

  await page.evaluate(() => globalThis.__buildifyDemo.controls.fail('profiles.get', 'offline'));
  await goTo(page, '/person/kit');
  await expect(page.getByText("You're offline")).toBeVisible();
  await button(page, 'Try again').click();
  await expect(page.getByText('Illustrator who keeps ending up on game jams.')).toBeVisible();
});
