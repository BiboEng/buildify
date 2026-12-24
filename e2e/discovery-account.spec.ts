import { expect, test, type Page } from '@playwright/test';

import { openApp, watchForProblems } from './helpers';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });

test('a forgotten password is replaced with a code', async ({ page }) => {
  const problems = watchForProblems(page);
  await openApp(page);
  await button(page, 'Log in').click();
  await field(page, 'Email').fill('robin@example.com');
  await button(page, 'Forgot your password?').click();
  await expect(page).toHaveURL(/forgot-password/);
  await page.getByRole('button', { name: 'Send the code' }).click();

  await button(page, 'Change password').click();
  await expect(page.getByText('Enter the numbers from the email.')).toBeVisible();
  await field(page, 'Code').fill('999999');
  await field(page, 'New password').fill('a-new-password');
  await button(page, 'Change password').click();
  await expect(page.getByRole('alert')).toContainText("That code doesn't work");

  await field(page, 'Code').fill('123 456');
  await button(page, 'Change password').click();
  await expect(page.getByText('Your password is changed.')).toBeVisible();
  await expect(page.getByTestId('top-card')).toBeVisible();
  expect(problems).toEqual([]);
});

test('someone new who comes from Google still has to confirm their age', async ({ page }) => {
  const problems = watchForProblems(page);
  await openApp(page);
  await button(page, 'Create an account').click();
  await button(page, 'Continue with Google').click();
  await expect(page.getByText('Step 1 of 4')).toBeVisible();

  await field(page, 'Name').fill('Alex Novak');
  await field(page, 'Bio').fill('I fix old radios.');
  await field(page, 'City').fill('Toronto');
  await button(page, 'Save and continue').click();
  await expect(page.getByText('You need to be 18 or older to use Buildify.')).toBeVisible();
  await page.getByTestId('is-adult').click();
  await button(page, 'Save and continue').click();
  await expect(page.getByText('Step 2 of 4')).toBeVisible();

  // The next time it is the same account, which is not asked again.
  await button(page, 'Previous step').click();
  await expect(field(page, 'Name')).toHaveValue('Alex Novak');
  await expect(page.getByTestId('is-adult')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('a problem with Google is explained, and can be tried again', async ({ page }) => {
  await openApp(page);
  await button(page, 'Log in').click();
  await page.evaluate(() =>
    globalThis.__buildifyDemo.controls.fail('auth.logInWithGoogle', 'unknown'),
  );
  await button(page, 'Continue with Google').click();
  await expect(page.getByRole('alert')).toContainText('Something went wrong');
  await button(page, 'Continue with Google').click();
  await expect(page.getByText('Step 1 of 4')).toBeVisible();
});
