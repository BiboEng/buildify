import { expect, test, type Page } from '@playwright/test';

import { openApp, screenshot, watchForProblems } from './helpers';

const EMAIL = 'ana@example.com';
const PASSWORD = 'soldering-1';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const nextStep = (page: Page) => button(page, 'Save and continue').click();

async function signUp(page: Page) {
  await button(page, 'Create an account').click();
  await field(page, 'Email').fill(EMAIL);
  await field(page, 'Password').fill(PASSWORD);
  await page.getByTestId('is-adult').click();
  await button(page, 'Create account').click();
  await expect(page.getByText('Step 1 of 4')).toBeVisible();
}

async function fillInAbout(page: Page) {
  await field(page, 'Name').fill('Ana Costa');
  await field(page, 'Bio').fill('I fix old radios.');
  await field(page, 'City').fill('Toronto');
}

const savedProfile = (page: Page) => page.evaluate(() => globalThis.__buildifyDemo.profiles.me());

test('signing up checks the form and asks for your age', async ({ page }) => {
  const problems = watchForProblems(page);
  await openApp(page);
  await expect(page.getByText('Find someone to build a project with.')).toBeVisible();
  await screenshot(page, 'welcome');

  await button(page, 'Create an account').click();
  await button(page, 'Create account').click();
  await expect(page.getByText('Enter your email address.')).toBeVisible();
  await expect(page.getByText('Use at least 8 characters.')).toBeVisible();
  await expect(page.getByText('You need to be 18 or older to use Buildify.')).toBeVisible();
  await screenshot(page, 'sign-up-errors');

  await field(page, 'Email').fill('ana@example');
  await expect(page.getByText('This email address looks incomplete.')).toBeVisible();
  await field(page, 'Email').fill(EMAIL);
  await field(page, 'Password').fill(PASSWORD);
  await expect(page.getByText('Use at least 8 characters.')).toBeHidden();

  // Everything is right except the age, so there is still no account.
  await button(page, 'Create account').click();
  await expect(page.getByText('You need to be 18 or older to use Buildify.')).toBeVisible();
  await page.getByTestId('is-adult').click();
  await button(page, 'Create account').click();
  await expect(page.getByText('Step 1 of 4')).toBeVisible();
  expect(problems).toEqual([]);
});

test('an email that already has an account says so and keeps what was typed', async ({ page }) => {
  await openApp(page);
  await button(page, 'Create an account').click();
  await field(page, 'Email').fill('robin@example.com');
  await field(page, 'Password').fill(PASSWORD);
  await page.getByTestId('is-adult').click();
  await button(page, 'Create account').click();
  await expect(page.getByText('This email already has an account')).toBeVisible();
  await expect(field(page, 'Email')).toHaveValue('robin@example.com');
});

test('when the email has to be confirmed first, it says what to do', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    Object.assign(globalThis.__buildifyDemo.auth, { signUp: async () => 'confirm_email' });
  });
  await button(page, 'Create an account').click();
  await field(page, 'Email').fill(EMAIL);
  await field(page, 'Password').fill(PASSWORD);
  await page.getByTestId('is-adult').click();
  await button(page, 'Create account').click();
  await expect(page.getByText('Open the link in your email')).toBeVisible();
  await expect(page.getByText(`We sent it to ${EMAIL}`)).toBeVisible();
  await screenshot(page, 'sign-up-confirm-email');

  await button(page, 'Use another email').click();
  await expect(field(page, 'Email')).toHaveValue(EMAIL);
  await button(page, 'Create account').click();
  await button(page, 'Log in').click();
  await expect(page.getByText('This is the demo')).toBeVisible();
});

test('the four steps of onboarding, there and back', async ({ page }) => {
  const problems = watchForProblems(page);
  await openApp(page);
  await signUp(page);

  // 1. About
  await nextStep(page);
  await expect(page.getByText('Enter your name.')).toBeVisible();
  await expect(field(page, 'Name')).toBeFocused();
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Choose a photo').click();
  await (await chooser).setFiles('assets/demo/tess.jpg');
  await expect(button(page, 'Change photo')).toBeVisible();
  await fillInAbout(page);
  await screenshot(page, 'onboarding-about');
  await nextStep(page);

  // 2. Skills
  await expect(page.getByText('Step 2 of 4')).toBeVisible();
  await nextStep(page);
  await expect(page.getByText('Pick at least one skill.')).toBeVisible();
  await page.getByTestId('skill-web').click();
  await page.getByTestId('skill-soldering').click();
  await expect(page.getByText('2 of 10 chosen')).toBeVisible();
  await screenshot(page, 'onboarding-skills');

  // Going back keeps the answers of both steps, saved or not.
  await button(page, 'Previous step').click();
  await expect(field(page, 'Name')).toHaveValue('Ana Costa');
  await field(page, 'Name').fill('Ana Costa Lima');
  await nextStep(page);
  await expect(page.getByText('2 of 10 chosen')).toBeVisible();
  await nextStep(page);

  // 3. Interests and hours
  await expect(page.getByText('Step 3 of 4')).toBeVisible();
  await nextStep(page);
  await expect(page.getByText('Pick at least one interest.')).toBeVisible();
  await button(page, 'More: Hours a week').click();
  await expect(page.getByText('6 hours a week')).toBeVisible();
  await page.getByTestId('interest-repair').click();
  await screenshot(page, 'onboarding-interests');
  await nextStep(page);

  // 4. What you are here for
  await expect(page.getByText('Step 4 of 4')).toBeVisible();
  await button(page, 'Finish').click();
  await expect(page.getByText('Choose at least one.')).toBeVisible();
  await page.getByTestId('is-looking').click();
  await field(page, 'GitHub, optional').fill('ana');
  await field(page, 'Link 1').fill('http://example.com');
  await button(page, 'Finish').click();
  await expect(page.getByText('Links have to start with https://')).toBeVisible();
  await field(page, 'Link 1').fill('example.com/ana');
  await screenshot(page, 'onboarding-intent');
  await button(page, 'Finish').click();

  await expect(page.getByTestId('top-card')).toBeVisible();
  expect(await savedProfile(page)).toMatchObject({
    name: 'Ana Costa Lima',
    bio: 'I fix old radios.',
    city: 'Toronto',
    school: null,
    skills: ['web', 'soldering'],
    interests: ['repair'],
    hoursPerWeek: 6,
    intent: 'looking',
    githubUrl: 'https://github.com/ana',
    portfolioUrls: ['https://example.com/ana'],
    photoUrl: expect.any(String),
    onboardingStep: null,
  });
  expect(problems).toEqual([]);
});

test('stopping half way and carrying on after logging in again', async ({ page }) => {
  await openApp(page);
  await signUp(page);
  await fillInAbout(page);
  await nextStep(page);
  await page.getByTestId('skill-cad').click();
  await nextStep(page);
  await expect(page.getByText('Step 3 of 4')).toBeVisible();

  await button(page, 'Log out').click();
  await expect(page.getByText('The steps you finished are saved.')).toBeVisible();
  await page.getByTestId('confirm').click();
  await button(page, 'Log in').click();
  await field(page, 'Email').fill(EMAIL);
  await field(page, 'Password').fill(PASSWORD);
  await button(page, 'Log in').click();

  await expect(page.getByText('Step 3 of 4')).toBeVisible();
  await button(page, 'Previous step').click();
  await expect(page.getByText('1 of 10 chosen')).toBeVisible();
  await button(page, 'Previous step').click();
  await expect(field(page, 'Name')).toHaveValue('Ana Costa');
});

test('a step that could not be saved stays as it was and can be tried again', async ({ page }) => {
  await openApp(page);
  await signUp(page);
  await fillInAbout(page);
  await page.evaluate(() => globalThis.__buildifyDemo.controls.setOnline(false));
  await nextStep(page);
  await expect(page.getByRole('alert')).toContainText("You're offline");
  await expect(field(page, 'Name')).toHaveValue('Ana Costa');
  await screenshot(page, 'onboarding-offline');

  await page.evaluate(() => globalThis.__buildifyDemo.controls.setOnline(true));
  await nextStep(page);
  await expect(page.getByText('Step 2 of 4')).toBeVisible();
});

test('logging in, with a wrong password and as the ready-made account', async ({ page }) => {
  await openApp(page);
  await button(page, 'Log in').click();
  // Both screens have a button with this name, so wait for the second screen.
  await expect(field(page, 'Email')).toBeVisible();
  await button(page, 'Log in').click();
  await expect(page.getByText('Enter your password.')).toBeVisible();
  await field(page, 'Email').fill('robin@example.com');
  await field(page, 'Password').fill('not-this-one');
  await field(page, 'Password').press('Enter');
  await expect(page.getByText("That email and password don't match")).toBeVisible();
  await screenshot(page, 'log-in-wrong');

  await button(page, 'Log in as Robin').click();
  await expect(page.getByTestId('top-card')).toBeVisible();
});
