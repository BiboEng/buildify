import { mkdirSync } from 'node:fs';

import { test, type Page } from '@playwright/test';

import { goTo, openApp } from '../helpers';

const SMALL = { width: 360, height: 640 };
const LARGE = { width: 430, height: 932 };

type Account = 'nobody' | 'robin' | 'new';
type State = 'normal' | 'large text' | 'long text' | 'empty' | 'loading' | 'error' | 'offline';

interface ScreenPlan {
  name: string;
  path: string;
  account: Account;
  /** The API methods this screen waits for. Without any there is nothing to load or to fail. */
  loads?: string[];
  /** Whether it has something to show when there is no data. Uses a brand-new account. */
  canBeEmpty?: boolean;
  /** Anything to do once the screen is open, such as opening a menu. */
  then?: (page: Page) => Promise<void>;
}

/** A demo account that exists but has not done anything yet. */
async function logInAsNewcomer(page: Page, step: string | null) {
  await page.evaluate(async (onboardingStep) => {
    const { auth, controls } = globalThis.__buildifyDemo;
    const { backend } = controls;
    const user = backend.signUp({ email: 'new@example.com', password: 'password-1' });
    const isPartWay = onboardingStep !== 'about';
    Object.assign(backend.profileRow(user.id), {
      onboardingStep,
      ...(isPartWay
        ? { name: 'Alex Novak', bio: 'I like old radios.', city: 'Ottawa', skills: ['sewing'] }
        : {}),
      ...(onboardingStep === null ? { interests: ['fashion'], intent: 'both' } : {}),
    });
    await auth.logIn({ email: 'new@example.com', password: 'password-1' });
  }, step);
}

/** Every text at the longest it is allowed to be, with a name that has nowhere to break. */
async function makeEverythingLong(page: Page) {
  await page.evaluate(() => {
    const { store } = globalThis.__buildifyDemo.controls.backend;
    const words = (length: number) =>
      'A rather long and winding piece of text that somebody really did type in here '
        .repeat(30)
        .slice(0, length)
        .trim();
    store.profiles.forEach((profile, index) => {
      profile.name =
        index % 2 === 0
          ? 'Wolfeschlegelsteinhausenbergerdorff-Montgomery'
          : 'Maria del Carmen Fernandez de la Vega y Santos';
      profile.bio = words(160);
      profile.city = 'Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliog';
      profile.school = 'The International University of Applied Sciences and Engineering, North';
    });
    store.projects.forEach((project) => {
      project.title = 'An unusually long project title that uses every letter it can';
      project.pitch = words(120);
      project.description = words(2000);
      if (!project.isRemote) project.city = 'Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliog';
      project.links = [
        'https://a-very-long-domain-name-that-goes-on-for-ever.example.com/and/a/path',
        'https://github.com/example/a-repository-with-a-very-long-name-indeed',
      ];
    });
    store.messages.forEach((message, index) => {
      if (index % 3 === 0) message.body = words(500);
      if (index % 7 === 0) message.body = `https://example.com/${'long'.repeat(40)}`;
    });
  });
}

const PLANS: ScreenPlan[] = [
  { name: 'welcome', path: '/', account: 'nobody' },
  { name: 'sign-up', path: '/sign-up', account: 'nobody' },
  { name: 'log-in', path: '/log-in', account: 'nobody' },
  { name: 'forgot-password', path: '/forgot-password', account: 'nobody' },
  {
    name: 'forgot-password-code',
    path: '/forgot-password?email=robin@example.com',
    account: 'nobody',
    then: async (page) => {
      await page.getByRole('button', { name: 'Send the code' }).click();
      await page.waitForTimeout(400);
    },
  },
  { name: 'deck-looking', path: '/', account: 'robin', loads: ['deck.cards'], canBeEmpty: true },
  { name: 'matches', path: '/matches', account: 'robin', loads: ['chats.list'], canBeEmpty: true },
  {
    name: 'projects',
    path: '/projects',
    account: 'robin',
    loads: ['projects.mine'],
    canBeEmpty: true,
  },
  { name: 'profile', path: '/profile', account: 'robin' },
  { name: 'profile-edit', path: '/profile/edit', account: 'robin' },
  { name: 'person', path: '/person/maya', account: 'robin', loads: ['profiles.get'] },
  { name: 'person-no-photo', path: '/person/marc', account: 'robin' },
  {
    name: 'chat-direct',
    path: '/chat/chat:robin-tess',
    account: 'robin',
    loads: ['chats.messages', 'chats.get'],
  },
  { name: 'chat-invite', path: '/chat/chat:omar-robin', account: 'robin' },
  { name: 'chat-new', path: '/chat/chat:robin-walt', account: 'robin' },
  { name: 'chat-team', path: '/chat/team:tool-library', account: 'robin' },
  {
    name: 'project-owner',
    path: '/project/tool-library',
    account: 'robin',
    loads: ['projects.get'],
  },
  { name: 'project-visitor', path: '/project/greenhouse', account: 'robin' },
  { name: 'project-new', path: '/project/new', account: 'robin' },
  {
    name: 'project-together',
    path: '/project/new?matchId=match:robin-walt',
    account: 'robin',
  },
  { name: 'project-edit', path: '/project/tool-library/edit', account: 'robin' },
  { name: 'report', path: '/report?personId=maya', account: 'robin' },
  { name: 'settings', path: '/settings', account: 'robin' },
  {
    name: 'settings-blocked',
    path: '/settings/blocked',
    account: 'robin',
    loads: ['safety.blocked'],
    canBeEmpty: true,
  },
  { name: 'settings-delete', path: '/settings/delete-account', account: 'robin' },
  { name: 'not-found', path: '/nothing-here', account: 'robin' },
];

function statesFor({ loads, canBeEmpty, account }: ScreenPlan): State[] {
  const states: State[] = ['normal', 'large text'];
  if (account === 'robin') states.push('long text');
  if (canBeEmpty) states.push('empty');
  if (loads) states.push('loading', 'error', 'offline');
  return states;
}

async function open(page: Page, plan: ScreenPlan, state: State) {
  await openApp(page, { textScale: state === 'large text' ? 1.6 : undefined });
  const account = state === 'empty' ? 'new' : plan.account;
  if (state === 'long text') await makeEverythingLong(page);
  if (state === 'loading' || state === 'error') {
    await page.evaluate(
      ({ methods, isError }) => {
        const { controls } = globalThis.__buildifyDemo;
        for (const method of methods) {
          if (isError) controls.fail(method, 'unknown', 99);
          else controls.hang(method);
        }
      },
      { methods: plan.loads ?? [], isError: state === 'error' },
    );
  }

  if (account === 'new') await logInAsNewcomer(page, null);
  if (account === 'robin') {
    await page.evaluate(async () => {
      const { auth, demoAccount } = globalThis.__buildifyDemo;
      if (demoAccount) await auth.logIn(demoAccount);
    });
  }
  await page.waitForTimeout(500);
  if (state === 'offline') {
    await page.evaluate(() => globalThis.__buildifyDemo.controls.setOnline(false));
  }
  if (plan.path !== '/') await goTo(page, plan.path);
  // A failed request is tried again before the screen gives up on it.
  await page.waitForTimeout(state === 'error' ? 4500 : 700);
  await plan.then?.(page);
}

async function capture(page: Page, name: string, state: State, size: 'small' | 'large') {
  mkdirSync('.screens/gallery', { recursive: true });
  const file = `${name}--${state}--${size}`.replaceAll(' ', '-');
  await page.screenshot({ path: `.screens/gallery/${file}.png`, animations: 'disabled' });
}

const only = process.env.SCREEN;

for (const plan of PLANS.filter(({ name }) => !only || name.startsWith(only))) {
  for (const state of statesFor(plan)) {
    test(`${plan.name}, ${state}`, async ({ page }) => {
      await page.setViewportSize(SMALL);
      await open(page, plan, state);
      await capture(page, plan.name, state, 'small');
      await page.setViewportSize(LARGE);
      await page.waitForTimeout(300);
      await capture(page, plan.name, state, 'large');
    });
  }
}

for (const step of ['about', 'skills', 'interests', 'intent']) {
  if (only && !'onboarding'.startsWith(only)) continue;
  for (const state of ['normal', 'large text'] as const) {
    test(`onboarding ${step}, ${state}`, async ({ page }) => {
      await page.setViewportSize(SMALL);
      await openApp(page, { textScale: state === 'large text' ? 1.6 : undefined });
      await logInAsNewcomer(page, step);
      await page.waitForTimeout(900);
      await capture(page, `onboarding-${step}`, state, 'small');
      await page.setViewportSize(LARGE);
      await page.waitForTimeout(300);
      await capture(page, `onboarding-${step}`, state, 'large');
    });
  }
}
