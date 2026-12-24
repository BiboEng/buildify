import { expect, test, type Page } from '@playwright/test';

import { goTo, openApp } from './helpers';

const SCREEN = { width: 390, height: 844 };
const KEYBOARD = 336;

/** Browsers on a computer have no keyboard on screen, but the form loses the same room this way. */
async function openKeyboard(page: Page) {
  await page.setViewportSize({ ...SCREEN, height: SCREEN.height - KEYBOARD });
}

/** Whether all of a field is above the save button, which sits right on top of the keyboard. */
async function expectInView(page: Page, name: string, button: string) {
  await expect(async () => {
    const box = await page.getByRole('textbox', { name, exact: true }).boundingBox();
    const footer = await page.getByRole('button', { name: button, exact: true }).boundingBox();
    expect(box!.y).toBeGreaterThan(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(footer!.y);
  }).toPass({ timeout: 4_000 });
}

for (const name of ['Bio', 'City', 'School, optional']) {
  test(`the keyboard does not cover ${name} while editing a profile`, async ({ page }) => {
    await openApp(page, { asDemoAccount: true });
    await goTo(page, '/profile/edit');
    await page.getByRole('textbox', { name, exact: true }).click();
    await openKeyboard(page);
    await expectInView(page, name, 'Save changes');
  });
}

test('the keyboard does not cover the city of a new project', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await goTo(page, '/project/new');
  const city = page.getByRole('textbox', { name: 'City', exact: true });
  await city.click();
  await openKeyboard(page);
  await expectInView(page, 'City', 'Create project');
});
