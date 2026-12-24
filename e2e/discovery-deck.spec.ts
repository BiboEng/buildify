import { expect, test, type Page } from '@playwright/test';

import { openApp, screenshot, watchForProblems } from './helpers';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const topCard = (page: Page) => page.getByTestId('top-card');
const undo = (page: Page) => button(page, 'Undo the last swipe');

/** What Robin has swiped on, without the likes the demo starts with. */
const swipedOn = (page: Page) =>
  page.evaluate(() =>
    globalThis.__buildifyDemo.controls.backend.store.swipes
      .filter((swipe) => swipe.actorId === 'robin')
      .slice(4)
      .map(({ targetId, direction }) => `${direction} ${targetId}`),
  );

/** Leaves only these people and projects in the deck, by taking everything else out of the demo. */
async function keepOnly(page: Page, ids: string[]) {
  await page.evaluate((keep) => {
    const { store } = globalThis.__buildifyDemo.controls.backend;
    for (const project of store.projects) {
      if (project.ownerId !== 'robin' && !keep.includes(project.id)) project.status = 'closed';
    }
    for (const person of store.profiles) {
      if (person.id !== 'robin' && !keep.includes(person.id)) person.intent = 'has_project';
    }
  }, ids);
}

/** Logs in after the demo was changed, so the first deck already shows it. */
async function logInAsRobin(page: Page) {
  await page.evaluate(async () => {
    const { auth, demoAccount } = globalThis.__buildifyDemo;
    if (demoAccount) await auth.logIn(demoAccount);
  });
}

test('the last swipe can be undone, once, and only the last one', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await expect(undo(page)).toBeHidden();
  await button(page, 'Pass').click();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Maya Okafor/);
  await undo(page).click();
  await expect(topCard(page)).toHaveAccessibleName(/^Project: Greenhouse/);
  await expect(undo(page)).toBeHidden();
  expect(await swipedOn(page)).toEqual([]);

  await button(page, 'Pass').click();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Maya/);
  await button(page, 'Pass').click();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Elena/);
  await undo(page).click();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Maya/);
  await expect(undo(page)).toBeHidden();
  expect(await swipedOn(page)).toEqual(['pass dana']);
});

test('a swipe that fails puts the card back and says what happened', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await page.evaluate(() => globalThis.__buildifyDemo.controls.setOnline(false));
  await button(page, 'Like').click();
  await expect(page.getByRole('alert')).toContainText("You're offline");
  await expect(topCard(page)).toHaveAccessibleName(/^Project: Greenhouse/);
  await expect(undo(page)).toBeHidden();
  await screenshot(page, 'deck-swipe-failed');
  await button(page, 'Close this message').click();
  await expect(page.getByRole('alert')).toBeHidden();

  await page.evaluate(() => globalThis.__buildifyDemo.controls.setOnline(true));
  await button(page, 'Pass').click();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Maya/);
  expect(await swipedOn(page)).toEqual(['pass dana']);
});

test('switching between looking for a project and finding people for one', async ({ page }) => {
  const problems = watchForProblems(page);
  await openApp(page, { asDemoAccount: true });
  await button(page, 'Pass').click();
  await expect(undo(page)).toBeVisible();

  await page.getByTestId('switch-deck').click();
  await expect(page.getByText('What are you looking for?')).toBeVisible();
  await screenshot(page, 'deck-switcher');
  await button(page, 'People for Street tool library').click();
  await expect(page.getByTestId('switch-deck')).toHaveAccessibleName(
    'Find people. For Street tool library',
  );
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Jonas Weber.*Has 1 skill you need/);
  // The last swipe was in the other deck.
  await expect(undo(page)).toBeHidden();
  await screenshot(page, 'deck-hiring');

  await page.getByTestId('switch-deck').click();
  await button(page, 'A project to join').click();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Maya Okafor/);
  expect(problems).toEqual([]);
});

test('running out of cards, and what to do next', async ({ page }) => {
  await openApp(page);
  await keepOnly(page, ['one-screen', 'theo']);
  await logInAsRobin(page);
  await expect(topCard(page)).toHaveAccessibleName(/^Project: A mystery on one screen/);
  await button(page, 'Pass').click();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Theo/);
  await button(page, 'Pass').click();
  await expect(page.getByText('Nothing new right now')).toBeVisible();
  await expect(page.getByText('can come back after 30 days')).toBeVisible();
  await expect(button(page, 'Like')).toBeHidden();
  await screenshot(page, 'deck-empty');

  // The last card can still be undone, and swiped away again.
  await undo(page).click();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Theo/);
  await button(page, 'Pass').click();
  await expect(page.getByText('Nothing new right now')).toBeVisible();

  // Checking without a connection says so, and does not pretend that there was nothing new.
  await page.evaluate(() => globalThis.__buildifyDemo.controls.setOnline(false));
  await button(page, 'Check again').click();
  await expect(page.getByRole('alert')).toContainText("You're offline");
  await page.evaluate(() => globalThis.__buildifyDemo.controls.setOnline(true));

  // Someone new starts looking.
  await page.evaluate(() => {
    globalThis.__buildifyDemo.controls.backend.profileRow('sam').intent = 'looking';
  });
  await button(page, 'Check again').click();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Sam Whitfield/);
  await button(page, 'Pass').click();

  await button(page, 'Find people for your project').click();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Theo/);
  await button(page, 'Pass').click();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Sam/);
  await button(page, 'Pass').click();
  await expect(page.getByText('Nobody new right now')).toBeVisible();
  await screenshot(page, 'deck-empty-hiring');
  await button(page, 'Change the roles').click();
  await expect(page).toHaveURL(/\/project\/tool-library\/edit$/);
});

test('a deck with more cards than fit at once loads the rest', async ({ page }) => {
  await openApp(page);
  await keepOnly(page, ['theo']);
  await logInAsRobin(page);
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Theo/);
  await page.evaluate(() => {
    globalThis.__buildifyDemo.controls.backend.profileRow('nora').intent = 'both';
  });
  await button(page, 'Pass').click();
  await expect(topCard(page)).toHaveAccessibleName(/^Person: Nora/);
});

test('a project that is paused, closed or full says why nobody is shown', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await page.getByTestId('switch-deck').click();
  await button(page, 'People for Street tool library').click();
  await expect(topCard(page)).toBeVisible();

  const setStatus = (status: 'open' | 'paused' | 'closed') =>
    page.evaluate((to) => globalThis.__buildifyDemo.projects.setStatus('tool-library', to), status);
  await setStatus('paused');
  await expect(page.getByText('Street tool library is paused')).toBeVisible();
  await expect(button(page, 'Like')).toBeHidden();
  await setStatus('closed');
  await expect(page.getByText('Street tool library is closed')).toBeVisible();
  await screenshot(page, 'deck-closed');
  await setStatus('open');
  await expect(topCard(page)).toBeVisible();

  await page.evaluate(() => {
    const { backend } = globalThis.__buildifyDemo.controls;
    for (const [index, skill] of ['sensors', 'copywriting'].entries()) {
      backend.store.members.push({
        projectId: 'tool-library',
        personId: index === 0 ? 'jonas' : 'elena',
        roleId: `tool-library:${skill}`,
        joinedAt: new Date().toISOString(),
      });
    }
    backend.onEvent('robin', { type: 'project', projectId: 'tool-library' });
  });
  await expect(page.getByText('The team is full')).toBeVisible();
  await button(page, 'Go to the project').click();
  await expect(page).toHaveURL(/\/project\/tool-library$/);
});

test('someone with a project adds it first', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    const { profileRow } = globalThis.__buildifyDemo.controls.backend;
    const { store } = globalThis.__buildifyDemo.controls.backend;
    profileRow.call(globalThis.__buildifyDemo.controls.backend, 'robin').intent = 'has_project';
    store.projects.splice(
      store.projects.findIndex((project) => project.id === 'tool-library'),
      1,
    );
    store.members = store.members.filter((member) => member.projectId !== 'tool-library');
    store.chats = store.chats.filter((chat) => chat.id !== 'team:tool-library');
    store.matches = store.matches.filter((match) => match.projectId !== 'tool-library');
  });
  await logInAsRobin(page);
  await expect(page.getByText('Add your project first')).toBeVisible();
  await expect(page.getByTestId('switch-deck')).toBeHidden();
  await screenshot(page, 'deck-needs-project');
  await button(page, 'Add a project').click();
  await expect(page).toHaveURL(/\/project\/new$/);
});

test('a deck that cannot load says so, and loads by itself once back online', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    const { controls } = globalThis.__buildifyDemo;
    controls.fail('deck.cards', 'offline', 99);
  });
  await logInAsRobin(page);
  await expect(page.getByText("You're offline")).toBeVisible();
  await expect(button(page, 'Like')).toBeHidden();
  await button(page, 'Try again').click();
  await expect(page.getByText("You're offline")).toBeVisible();

  await page.evaluate(() => globalThis.__buildifyDemo.controls.setOnline(false));
  await expect(page.getByText("Changes won't save until you're back.")).toBeVisible();
  await page.evaluate(() => {
    const { controls } = globalThis.__buildifyDemo;
    controls.clearFaults();
    controls.setOnline(true);
  });
  await expect(topCard(page)).toBeVisible();
});
