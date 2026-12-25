import { expect, test, type Page } from '@playwright/test';

import { goTo, openApp, screenshot, watchForProblems } from './helpers';

const TESS = '/chat/chat:robin-tess';

async function openChat(page: Page, path: string) {
  await openApp(page, { asDemoAccount: true });
  await goTo(page, path);
  await expect(page.getByRole('textbox', { name: 'Message' })).toBeVisible();
}

async function send(page: Page, text: string) {
  await page.getByRole('textbox', { name: 'Message' }).fill(text);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Message' })).toHaveValue('');
}

/** How often a message was really stored, whatever the screen says. */
const timesPosted = (page: Page, body: string) =>
  page.evaluate(
    (text) =>
      globalThis.__buildifyDemo.controls.backend.store.messages.filter((row) => row.body === text)
        .length,
    body,
  );

test('reading and sending messages', async ({ page }) => {
  const problems = watchForProblems(page);
  await openChat(page, TESS);
  await expect(page.getByText('After six works. I will bring the list.')).toBeVisible();
  await expect(page.getByText('Yesterday')).toBeVisible();
  await screenshot(page, 'chat');

  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
  await send(page, 'Thursday it is.');
  await expect(page.getByText('Thursday it is.')).toBeVisible();
  await expect.poll(() => timesPosted(page, 'Thursday it is.')).toBe(1);

  // Tess answers by herself, and it shows up without doing anything.
  await expect(page.getByText(/^Hi Robin! Street tool library sounds good/)).toBeVisible();
  expect(problems).toEqual([]);
});

test('a message that fails stays put until you try again or delete it', async ({ page }) => {
  await openChat(page, TESS);
  await page.evaluate(() => globalThis.__buildifyDemo.controls.fail('chats.send', 'unknown', 2));

  await send(page, 'First try');
  await expect(page.getByText('Not sent')).toBeVisible();
  await screenshot(page, 'chat-not-sent');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Not sent')).toBeVisible();
  expect(await timesPosted(page, 'First try')).toBe(0);

  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Not sent')).toBeHidden();
  await expect(page.getByText('Sending')).toBeHidden();
  await expect(page.getByText('First try')).toBeVisible();
  expect(await timesPosted(page, 'First try')).toBe(1);

  await page.evaluate(() => globalThis.__buildifyDemo.controls.fail('chats.send', 'unknown'));
  await send(page, 'Never mind');
  await expect(page.getByText('Not sent')).toBeVisible();
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Never mind')).toBeHidden();
  expect(await timesPosted(page, 'Never mind')).toBe(0);
});

test('a message written offline goes out by itself later', async ({ page }) => {
  await openChat(page, TESS);
  await page.evaluate(() => globalThis.__buildifyDemo.controls.setOnline(false));
  // The deck underneath says so too.
  await expect(page.getByText(/^You're offline/).filter({ visible: true })).toBeVisible();

  await send(page, 'From the basement');
  await expect(page.getByText("Not sent. It goes out when you're back online.")).toBeVisible();
  await screenshot(page, 'chat-offline');

  // Leaving the chat does not lose it.
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('textbox', { name: 'Message' })).toBeHidden();
  expect(await timesPosted(page, 'From the basement')).toBe(0);
  await page.evaluate(() => globalThis.__buildifyDemo.controls.setOnline(true));
  await expect.poll(() => timesPosted(page, 'From the basement')).toBe(1);

  await goTo(page, TESS);
  await expect(page.getByText('From the basement')).toBeVisible();
  await expect(page.getByText(/^Not sent/)).toBeHidden();
});

test('older messages load as you scroll up', async ({ page }) => {
  await openChat(page, TESS);
  const oldest = page.getByText('Hi Robin! The tool library sounds like something');
  await expect(page.getByText('After six works.')).toBeVisible();
  await expect(oldest).toHaveCount(0);

  await page.mouse.move(195, 420);
  await expect(async () => {
    await page.mouse.wheel(0, -900);
    await expect(oldest).toBeInViewport({ timeout: 200 });
  }).toPass();
  await expect(page.getByText(/^You matched with Tess Moreau on/)).toBeVisible();

  // Every message once, with none skipped between the pages.
  const loaded = await page.evaluate(async () => {
    const { chats } = globalThis.__buildifyDemo;
    const first = await chats.messages('chat:robin-tess');
    const second = await chats.messages('chat:robin-tess', first.nextCursor);
    return { ids: [...first.messages, ...second.messages].map(({ id }) => id), end: second };
  });
  expect(new Set(loaded.ids).size).toBe(loaded.ids.length);
  expect(loaded.end.nextCursor).toBeNull();

  // Two ways back down: the button, and sending something.
  const toNewest = page.getByRole('button', { name: /^Go to the newest message/ });
  await toNewest.click();
  await expect(page.getByText('After six works.')).toBeInViewport();
  await expect(toNewest).toBeHidden();
  await page.mouse.wheel(0, -1500);
  await expect(toNewest).toBeVisible();
  await send(page, 'Down here');
  await expect(page.getByText('Down here')).toBeInViewport();
});

test('older messages that fail to load can be tried again', async ({ page }) => {
  await openChat(page, TESS);
  await expect(page.getByText('After six works.')).toBeVisible();
  await page.evaluate(() => globalThis.__buildifyDemo.controls.fail('chats.messages', 'offline'));
  await page.mouse.move(195, 420);
  await expect(async () => {
    await page.mouse.wheel(0, -900);
    await expect(page.getByText("Older messages didn't load.")).toBeInViewport({ timeout: 200 });
  }).toPass();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText("Older messages didn't load.")).toBeHidden();
  await expect(page.getByText('That is exactly the bit I have been avoiding.')).toHaveCount(1);
});

test('links in messages open, and only https ones', async ({ page }) => {
  await openChat(page, TESS);
  await page.evaluate(() => {
    // Opening a page for real would leave the test.
    globalThis.open = (url) => {
      document.title = `opened ${String(url)}`;
      return null;
    };
    globalThis.__buildifyDemo.controls.backend.send('tess', {
      id: 'links',
      chatId: 'chat:robin-tess',
      body: 'The repo is https://github.com/example/tool-library. Not http://example.com/old.',
    });
  });
  const link = page.getByRole('link', { name: 'https://github.com/example/tool-library' });
  await expect(link).toBeVisible();
  await expect(page.getByRole('link', { name: /old/ })).toHaveCount(0);
  await link.click();
  await expect(page).toHaveTitle('opened https://github.com/example/tool-library');
});

test('what you were writing is still there when you come back', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await page.getByRole('tab', { name: /^Matches/ }).click();
  const chatWith = (name: string) => page.getByRole('button', { name: new RegExp(`^${name}, `) });
  const box = page.getByRole('textbox', { name: 'Message' });

  await chatWith('Tess Moreau').click();
  await box.fill('I will bring the');
  await page.getByRole('button', { name: 'Back' }).click();
  await chatWith('Kit Adeyemi').click();
  await expect(box).toHaveValue('');
  await page.getByRole('button', { name: 'Back' }).click();
  await chatWith('Tess Moreau').click();
  await expect(box).toHaveValue('I will bring the');

  await send(page, 'I will bring the ladders.');
  await page.getByRole('button', { name: 'Back' }).click();
  await chatWith('Tess Moreau').click();
  await expect(box).toHaveValue('');
});

test('a queued message does not pretend to be the start of the chat', async ({ page }) => {
  await openApp(page, { asDemoAccount: true });
  await page.getByRole('tab', { name: /^Matches/ }).click();
  await page.evaluate(() => globalThis.__buildifyDemo.controls.setOnline(false));
  await page.getByRole('button', { name: /^Tess Moreau, / }).click();
  await expect(page.getByText("You're offline", { exact: true })).toBeVisible();

  await send(page, 'Written without the rest of the chat');
  await expect(page.getByText("Older messages didn't load.")).toBeVisible();
  await expect(page.getByText(/^You matched with Tess Moreau on/)).toHaveCount(0);

  // Once the connection is back, the rest loads and the message goes out, both by themselves.
  await page.evaluate(() => globalThis.__buildifyDemo.controls.setOnline(true));
  // Only in the chat itself. The list underneath shows the same words until Tess answers.
  await expect(
    page.getByText('After six works. I will bring the list.').filter({ visible: true }),
  ).toHaveCount(1);
  await expect.poll(() => timesPosted(page, 'Written without the rest of the chat')).toBe(1);
  await expect(page.getByText(/^Not sent/)).toBeHidden();
});

test('a chat that ends while you are in it closes at once', async ({ page }) => {
  await openChat(page, TESS);
  await expect(page.getByText('After six works.')).toBeVisible();
  await page.evaluate(() =>
    globalThis.__buildifyDemo.controls.backend.unmatch('tess', 'match:robin-tess'),
  );
  await expect(page.getByText('This chat is closed')).toBeVisible();
  await expect(page.getByText('After six works.')).toBeHidden();
  await expect(page.getByRole('textbox', { name: 'Message' })).toBeHidden();
  await page.getByRole('button', { name: 'Go to your matches' }).click();
  await expect(page.getByRole('tab', { name: /^Matches/ })).toBeVisible();
});
