import { errorCode, type ErrorCode } from '@/domain/errors';
import { cardTarget } from '@/domain/cards';
import type { DeckCard, DeckContext, ProfileChanges, ProjectInput } from '@/domain/types';

import { createDemoApi, type DemoApi } from './create-demo-api';
import { DEMO_LOGIN } from './sample-data';

const DAY = 24 * 60 * 60 * 1000;
const password = 'password-1';

/** An empty demo with helpers for switching between several real accounts. */
function setUp() {
  let time = Date.parse('2026-06-01T12:00:00Z');
  const api = createDemoApi({ withSampleData: false, now: () => time });

  const as = async (name: string) => {
    if (await api.auth.getSession()) await api.auth.logOut();
    await api.auth.logIn({ email: `${name}@example.com`, password });
    return api;
  };
  const join = async (name: string, changes: ProfileChanges = {}) => {
    if (await api.auth.getSession()) await api.auth.logOut();
    await api.auth.signUp({ email: `${name}@example.com`, password, isAdult: true });
    await api.profiles.completeStep('about', { name, bio: 'Hi', city: 'Porto', ...changes });
    await api.profiles.completeStep('skills', { skills: changes.skills ?? ['cad'] });
    await api.profiles.completeStep('interests', { interests: ['art'], hoursPerWeek: 5 });
    await api.profiles.completeStep('intent', { intent: changes.intent ?? 'looking' });
    return (await api.auth.getSession())!.userId;
  };
  return { api, as, join, skipDays: (days: number) => (time += days * DAY) };
}

const arm: ProjectInput = {
  title: 'Arm',
  pitch: 'A robot arm.',
  description: '',
  stage: 'idea',
  isRemote: false,
  city: 'Porto',
  school: null,
  links: [],
  roles: [
    { skill: 'cad', spots: 1 },
    { skill: 'firmware', spots: 1 },
  ],
};

const names = (cards: DeckCard[]) =>
  cards.map((card) => (card.kind === 'project' ? card.project.title : card.person.name));

async function expectError(promise: Promise<unknown>, code: ErrorCode) {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error && errorCode(error)).toBe(code);
}

/** Ana owns a project and has matched with Ben on it. */
async function matchedOnProject() {
  const world = setUp();
  const { api, as, join } = world;
  const ana = await join('ana', { intent: 'has_project' });
  const project = await api.projects.create(arm);
  const ben = await join('ben', { skills: ['cad'] });
  await api.deck.swipe({ targetId: ana, projectId: project.id, direction: 'like' });
  await as('ana');
  const { match } = await api.deck.swipe({
    targetId: ben,
    projectId: project.id,
    direction: 'like',
  });
  return { ...world, ana, ben, project, match: match! };
}

const roleFor = (project: { roles: { id: string; skill: string }[] }, skill: string) =>
  project.roles.find((role) => role.skill === skill)!.id;

describe('accounts and onboarding', () => {
  it('refuses a second account with the same email', async () => {
    const { api, join } = setUp();
    await join('ana');
    await expectError(
      api.auth.signUp({ email: 'ana@example.com', password, isAdult: true }),
      'email_taken',
    );
  });

  it('refuses a wrong password', async () => {
    const { api, join } = setUp();
    await join('ana');
    await expectError(
      api.auth.logIn({ email: 'ana@example.com', password: 'nope' }),
      'wrong_password',
    );
  });

  it('resumes onboarding at the step you left', async () => {
    const { api, as } = setUp();
    await api.auth.signUp({ email: 'ana@example.com', password, isAdult: true });
    expect((await api.profiles.me()).onboardingStep).toBe('about');
    await api.profiles.completeStep('about', { name: 'Ana', bio: 'Hi', city: 'Porto' });
    await as('ana');
    expect(await api.profiles.me()).toMatchObject({ name: 'Ana', onboardingStep: 'skills' });
  });

  it('keeps your progress when you go back and change an earlier step', async () => {
    const { api } = setUp();
    await api.auth.signUp({ email: 'ana@example.com', password, isAdult: true });
    await api.profiles.completeStep('about', { name: 'Ana', bio: 'Hi', city: 'Porto' });
    await api.profiles.completeStep('skills', { skills: ['cad'] });
    const me = await api.profiles.completeStep('about', {
      name: 'Ana C',
      bio: 'Hi',
      city: 'Porto',
    });
    expect(me).toMatchObject({ name: 'Ana C', onboardingStep: 'interests' });
  });

  it('does not finish onboarding with an empty profile', async () => {
    const { api } = setUp();
    await api.auth.signUp({ email: 'ana@example.com', password, isAdult: true });
    for (const step of ['about', 'skills', 'interests'] as const) {
      await api.profiles.completeStep(step, {});
    }
    await expectError(api.profiles.completeStep('intent', { intent: 'looking' }), 'invalid');
    expect((await api.profiles.me()).onboardingStep).toBe('intent');
  });

  it('does not let someone swipe or start a project before onboarding is done', async () => {
    const { api, join } = setUp();
    const ana = await join('ana');
    await api.auth.logOut();
    await api.auth.signUp({ email: 'half@example.com', password, isAdult: true });
    await expectError(
      api.deck.swipe({ targetId: ana, projectId: null, direction: 'like' }),
      'not_allowed',
    );
    await expectError(api.projects.create(arm), 'not_allowed');
  });

  it('hides people who have not finished onboarding', async () => {
    const { api, join } = setUp();
    await api.auth.signUp({ email: 'half@example.com', password, isAdult: true });
    const half = (await api.auth.getSession())!.userId;
    await join('ana');
    expect(await api.deck.cards({ mode: 'looking' })).toEqual([]);
    await expectError(api.profiles.get(half), 'not_found');
  });
});

describe('the deck', () => {
  it('shows projects and other people who are looking, best fit first', async () => {
    const { api, join } = setUp();
    await join('owner', { intent: 'has_project' });
    await api.projects.create({ ...arm, title: 'No fit', roles: [{ skill: 'music', spots: 1 }] });
    await api.projects.create({ ...arm, title: 'Good fit' });
    await join('other', { skills: ['cad'], intent: 'looking' });
    await join('ana', { skills: ['cad', 'firmware'] });
    expect(names(await api.deck.cards({ mode: 'looking' }))).toEqual([
      'Good fit',
      'other',
      'No fit',
    ]);
  });

  it('shows an owner people for one project, and never the people already on it', async () => {
    const { api, as, project, match } = await matchedOnProject();
    await api.teams.invite({ matchId: match.id, roleId: roleFor(project, 'cad') });
    await as('ben');
    await api.teams.answer((await api.teams.invites())[0]!.id, true);
    await as('ana');
    expect(await api.deck.cards({ mode: 'hiring', projectId: project.id })).toEqual([]);
  });

  it("refuses to show people for someone else's project", async () => {
    const { api, as, project } = await matchedOnProject();
    await as('ben');
    await expectError(api.deck.cards({ mode: 'hiring', projectId: project.id }), 'not_allowed');
  });

  it('moves people who liked you up without saying so', async () => {
    const { api, as, join } = setUp();
    const ana = await join('ana', { intent: 'has_project' });
    const project = await api.projects.create(arm);
    await join('two-skills', { skills: ['cad', 'firmware'] });
    await join('fan', { skills: ['cad'] });
    await api.deck.swipe({ targetId: ana, projectId: project.id, direction: 'like' });
    await as('ana');
    const cards = await api.deck.cards({ mode: 'hiring', projectId: project.id });
    expect(names(cards)).toEqual(['fan', 'two-skills']);
    expect(Object.keys(cards[0]!).sort()).toEqual(['facts', 'kind', 'person', 'projectId']);
    expect(JSON.stringify(cards)).not.toMatch(/liked|score|rank/i);
  });

  it('brings passed cards back after 30 days, and never liked ones', async () => {
    const { api, join, skipDays } = setUp();
    const passed = await join('passed');
    const liked = await join('liked');
    await join('ana');
    await api.deck.swipe({ targetId: passed, projectId: null, direction: 'pass' });
    await api.deck.swipe({ targetId: liked, projectId: null, direction: 'like' });
    expect(await api.deck.cards({ mode: 'looking' })).toEqual([]);
    skipDays(29);
    expect(await api.deck.cards({ mode: 'looking' })).toEqual([]);
    skipDays(2);
    expect(names(await api.deck.cards({ mode: 'looking' }))).toEqual(['passed']);
  });

  it('leaves out projects that are paused or closed, and refuses new likes for them', async () => {
    const { api, as, join, ana, project } = await matchedOnProject();
    for (const status of ['paused', 'closed'] as const) {
      await as('ana');
      await api.projects.setStatus(project.id, status);
      expect(await api.deck.cards({ mode: 'hiring', projectId: project.id })).toEqual([]);
      await join(`new-${status}`);
      expect(names(await api.deck.cards({ mode: 'looking' }))).not.toContain('Arm');
      await expectError(
        api.deck.swipe({ targetId: ana, projectId: project.id, direction: 'like' }),
        'project_not_open',
      );
    }
  });
});

describe('swiping and matching', () => {
  it('matches two people without a project once both like each other', async () => {
    const { api, as, join } = setUp();
    const ana = await join('ana');
    const ben = await join('ben');
    const first = await api.deck.swipe({ targetId: ana, projectId: null, direction: 'like' });
    expect(first.match).toBeNull();
    await as('ana');
    const second = await api.deck.swipe({ targetId: ben, projectId: null, direction: 'like' });
    expect(second.match).not.toBeNull();
    expect(await api.chats.list()).toHaveLength(1);
  });

  it('is new for the one who liked first, until they have seen it', async () => {
    const { api, as, match } = await matchedOnProject();
    const isNew = async () => {
      const chat = await api.chats.get(match.chatId);
      return chat.kind === 'direct' && chat.isNew;
    };
    expect(await isNew()).toBe(false);
    await api.chats.markMatchesSeen([match.id]);
    await as('ben');
    expect(await isNew()).toBe(true);
    await api.chats.markMatchesSeen([match.id]);
    expect(await isNew()).toBe(false);
  });

  it('does not match likes for different projects', async () => {
    const { api, as, join } = setUp();
    const ana = await join('ana', { intent: 'both' });
    const project = await api.projects.create(arm);
    const ben = await join('ben');
    await api.deck.swipe({ targetId: ana, projectId: null, direction: 'like' });
    await as('ana');
    const input = { targetId: ben, projectId: project.id, direction: 'like' } as const;
    expect((await api.deck.swipe(input)).match).toBeNull();
  });

  it('refuses a swipe on a project neither of you owns', async () => {
    const { api, join, project } = await matchedOnProject();
    const cal = await join('cal');
    await join('dee');
    await expectError(
      api.deck.swipe({ targetId: cal, projectId: project.id, direction: 'like' }),
      'not_allowed',
    );
  });

  it('undoes the last swipe, but not an older one or a match', async () => {
    const { api, as, join, ana, ben, project } = await matchedOnProject();
    await expectError(api.deck.undo({ targetId: ben, projectId: project.id }), 'cannot_undo');
    const cal = await join('cal');
    await as('ben');
    await api.deck.swipe({ targetId: cal, projectId: null, direction: 'pass' });
    await expectError(api.deck.undo({ targetId: ana, projectId: project.id }), 'cannot_undo');
    expect(await api.deck.cards({ mode: 'looking' })).toEqual([]);
    await api.deck.undo({ targetId: cal, projectId: null });
    expect(names(await api.deck.cards({ mode: 'looking' }))).toEqual(['cal']);
  });
});

describe('chats', () => {
  it('counts unread messages until you read them', async () => {
    const { api, as, match } = await matchedOnProject();
    const { chatId } = match;
    await api.chats.send({ id: 'm1', chatId, body: 'Hello' });
    await api.chats.send({ id: 'm2', chatId, body: 'Are you there?' });
    expect((await api.chats.get(chatId)).unreadCount).toBe(0);
    await as('ben');
    expect(await api.chats.get(chatId)).toMatchObject({
      unreadCount: 2,
      lastMessage: { body: 'Are you there?', senderName: 'ana' },
    });
    await api.chats.markRead(chatId);
    expect((await api.chats.get(chatId)).unreadCount).toBe(0);
  });

  it('posts a retried message only once', async () => {
    const { api, match } = await matchedOnProject();
    const message = { id: 'm1', chatId: match.chatId, body: 'Hello' };
    api.controls.fail('chats.send', 'offline');
    await expectError(api.chats.send(message), 'offline');
    await api.chats.send(message);
    await api.chats.send(message);
    expect((await api.chats.messages(match.chatId)).messages).toHaveLength(1);
  });

  it('pages through old messages without gaps or repeats', async () => {
    const { api, match } = await matchedOnProject();
    for (let i = 0; i < 70; i++) {
      await api.chats.send({ id: `m${i}`, chatId: match.chatId, body: `${i}` });
    }
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page: Awaited<ReturnType<typeof api.chats.messages>> = await api.chats.messages(
        match.chatId,
        cursor,
      );
      seen.push(...page.messages.map((message) => message.body));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toEqual(Array.from({ length: 70 }, (_, i) => `${69 - i}`));
  });

  it('keeps other people out', async () => {
    const { api, join, match } = await matchedOnProject();
    await join('cal');
    await expectError(api.chats.messages(match.chatId), 'not_found');
    await expectError(api.chats.send({ id: 'x', chatId: match.chatId, body: 'Hi' }), 'not_found');
  });

  it('tells the other person that something arrived, but not what', async () => {
    const { api, ben, match } = await matchedOnProject();
    const events: unknown[] = [];
    api.controls.backend.onEvent = (personId, event) => {
      if (personId === ben) events.push(event);
    };
    await api.chats.send({ id: 'm1', chatId: match.chatId, body: 'A secret' });
    expect(events).toEqual([{ type: 'message', chatId: match.chatId }]);
  });
});

describe('teams', () => {
  it('forms a team of three with a shared chat, and the full project leaves the deck', async () => {
    const { api, as, join, ana, project, match } = await matchedOnProject();
    await api.teams.invite({ matchId: match.id, roleId: roleFor(project, 'cad') });

    const cy = await join('cy', { skills: ['firmware'] });
    await api.deck.swipe({ targetId: ana, projectId: project.id, direction: 'like' });
    await as('ana');
    const second = await api.deck.swipe({
      targetId: cy,
      projectId: project.id,
      direction: 'like',
    });
    await api.teams.invite({ matchId: second.match!.id, roleId: roleFor(project, 'firmware') });

    for (const name of ['ben', 'cy']) {
      await as(name);
      await api.teams.answer((await api.teams.invites())[0]!.id, true);
    }
    const detail = await api.projects.get(project.id);
    expect(detail.members.map((member) => [member.person.name, member.skill])).toEqual([
      ['ana', null],
      ['ben', 'cad'],
      ['cy', 'firmware'],
    ]);

    await api.chats.send({ id: 't1', chatId: detail.teamChatId!, body: 'Hello team' });
    await as('ben');
    const team = (await api.chats.list()).find((chat) => chat.kind === 'team');
    expect(team).toMatchObject({ memberCount: 3, unreadCount: 1 });

    await join('dee');
    expect(names(await api.deck.cards({ mode: 'looking' }))).not.toContain('Arm');
    await expectError(
      api.deck.swipe({ targetId: ana, projectId: project.id, direction: 'like' }),
      'project_not_open',
    );
  });

  it('refuses a second invite, a full role and someone already on the team', async () => {
    const { api, as, project, match } = await matchedOnProject();
    const cad = roleFor(project, 'cad');
    await api.teams.invite({ matchId: match.id, roleId: cad });
    await expectError(api.teams.invite({ matchId: match.id, roleId: cad }), 'already_invited');
    await as('ben');
    await api.teams.answer((await api.teams.invites())[0]!.id, true);
    await as('ana');
    await expectError(api.teams.invite({ matchId: match.id, roleId: cad }), 'already_on_team');
  });

  it('says a role is taken when someone else got the last spot first', async () => {
    const { api, as, join, ana, project, match } = await matchedOnProject();
    const roleId = roleFor(project, 'cad');
    await api.teams.invite({ matchId: match.id, roleId });
    const cy = await join('cy', { skills: ['cad'] });
    await api.deck.swipe({ targetId: ana, projectId: project.id, direction: 'like' });
    await as('ana');
    const like = { targetId: cy, projectId: project.id, direction: 'like' } as const;
    const second = await api.deck.swipe(like);
    await api.teams.invite({ matchId: second.match!.id, roleId });

    await as('ben');
    const forBen = (await api.teams.invites())[0]!;
    await as('cy');
    const forCy = (await api.teams.invites())[0]!;
    await api.teams.answer(forCy.id, true);
    await as('ben');
    await expectError(api.teams.answer(forBen.id, true), 'role_full');
  });

  it('lets someone open the project they are invited to, even while it is paused', async () => {
    const { api, as, join } = setUp();
    const ana = await join('ana');
    const ben = await join('ben');
    await api.deck.swipe({ targetId: ana, projectId: null, direction: 'like' });
    await as('ana');
    const { match } = await api.deck.swipe({ targetId: ben, projectId: null, direction: 'like' });
    const project = await api.projects.create(arm, { matchId: match!.id, skill: 'cad' });
    await api.projects.setStatus(project.id, 'paused');
    await as('ben');
    expect((await api.projects.get(project.id)).title).toBe('Arm');
    await api.teams.answer((await api.teams.invites())[0]!.id, false);
    await expectError(api.projects.get(project.id), 'not_found');
  });

  it('only lets the owner invite, and only the invited person answer', async () => {
    const { api, as, project, match } = await matchedOnProject();
    const invite = await api.teams.invite({ matchId: match.id, roleId: roleFor(project, 'cad') });
    await expectError(api.teams.answer(invite.id, true), 'not_found');
    await as('ben');
    await expectError(
      api.teams.invite({ matchId: match.id, roleId: roleFor(project, 'firmware') }),
      'not_allowed',
    );
  });

  it('opens the role again when someone leaves or is removed, and closes the chat to them', async () => {
    const { api, as, ben, project, match } = await matchedOnProject();
    const joinTeam = async () => {
      await as('ana');
      await api.teams.invite({ matchId: match.id, roleId: roleFor(project, 'cad') });
      await as('ben');
      await api.teams.answer((await api.teams.invites())[0]!.id, true);
      return (await api.projects.get(project.id)).teamChatId!;
    };
    const teamChatId = await joinTeam();
    await api.teams.leave(project.id);
    await expectError(api.chats.messages(teamChatId), 'not_found');
    expect((await api.projects.get(project.id)).roles[0]).toMatchObject({ filled: 0 });

    await joinTeam();
    await as('ana');
    await api.teams.remove(project.id, ben);
    expect((await api.projects.get(project.id)).members).toHaveLength(1);
    await as('ben');
    await expectError(api.chats.messages(teamChatId), 'not_found');
  });

  it('protects a filled role from being removed', async () => {
    const { api, as, project, match } = await matchedOnProject();
    await api.teams.invite({ matchId: match.id, roleId: roleFor(project, 'cad') });
    await as('ben');
    await api.teams.answer((await api.teams.invites())[0]!.id, true);
    await as('ana');
    await expectError(
      api.projects.update(project.id, { ...arm, roles: [{ skill: 'music', spots: 1 }] }),
      'role_in_use',
    );
  });

  it('cancels a waiting invite when fewer spots leave no room for it', async () => {
    const { api, as, join } = setUp();
    const ana = await join('ana');
    const project = await api.projects.create({ ...arm, roles: [{ skill: 'cad', spots: 2 }] });
    const roleId = project.roles[0]!.id;
    for (const name of ['ben', 'cal']) {
      const person = await join(name);
      await api.deck.swipe({ targetId: ana, projectId: project.id, direction: 'like' });
      await as('ana');
      const { match } = await api.deck.swipe({
        targetId: person,
        projectId: project.id,
        direction: 'like',
      });
      await api.teams.invite({ matchId: match!.id, roleId });
    }
    await as('ben');
    await api.teams.answer((await api.teams.invites())[0]!.id, true);
    await as('cal');
    const waiting = (await api.teams.invites())[0]!;
    await as('ana');
    await api.projects.update(project.id, {
      ...arm,
      roles: [{ id: roleId, skill: 'cad', spots: 1 }],
    });
    expect(await api.teams.invites()).toEqual([]);
    await as('cal');
    expect(await api.teams.invites()).toEqual([]);
    await expectError(api.teams.answer(waiting.id, true), 'role_full');
  });

  it('starts a project together, and the other person still has to accept', async () => {
    const { api, as, join } = setUp();
    const ana = await join('ana');
    const ben = await join('ben');
    await api.deck.swipe({ targetId: ana, projectId: null, direction: 'like' });
    await as('ana');
    const { match } = await api.deck.swipe({ targetId: ben, projectId: null, direction: 'like' });
    const project = await api.projects.create(arm, { matchId: match!.id, skill: 'cad' });
    expect(project.members).toHaveLength(1);
    await as('ben');
    const [invite] = await api.teams.invites();
    expect(invite).toMatchObject({ skill: 'cad', from: { name: 'ana' }, chatId: match!.chatId });
    await api.teams.answer(invite!.id, true);
    expect((await api.projects.get(project.id)).members).toHaveLength(2);
  });
});

describe('safety', () => {
  it('hides both people from each other everywhere after a block', async () => {
    const { api, as, ana, ben, project, match } = await matchedOnProject();
    await api.teams.invite({ matchId: match.id, roleId: roleFor(project, 'cad') });
    await as('ben');
    await api.teams.answer((await api.teams.invites())[0]!.id, true);
    const teamChatId = (await api.projects.get(project.id)).teamChatId!;

    await as('ana');
    await api.safety.block(ben);
    expect((await api.chats.list()).map((chat) => chat.kind)).toEqual(['team']);
    expect((await api.projects.get(project.id)).members).toHaveLength(1);
    expect(await api.safety.blocked()).toEqual([{ id: ben, name: 'ben', photoUrl: null }]);
    await expectError(api.profiles.get(ben), 'not_found');

    await as('ben');
    expect(await api.chats.list()).toEqual([]);
    expect(await api.deck.cards({ mode: 'looking' })).toEqual([]);
    await expectError(api.profiles.get(ana), 'not_found');
    await expectError(api.projects.get(project.id), 'not_found');
    await expectError(api.chats.messages(match.chatId), 'not_found');
    await expectError(api.chats.messages(teamChatId), 'not_found');
    expect(await api.safety.blocked()).toEqual([]);
  });

  it('closes the chat for both people after an unmatch, for good', async () => {
    const { api, as, ana, project, match } = await matchedOnProject();
    await api.safety.unmatch(match.id);
    expect((await api.chats.list()).map((chat) => chat.kind)).toEqual(['team']);
    await as('ben');
    await expectError(api.chats.get(match.chatId), 'not_found');
    const again = { targetId: ana, projectId: project.id, direction: 'like' } as const;
    expect((await api.deck.swipe(again)).match).toBeNull();
  });

  it('deletes everything that belongs to an account', async () => {
    const { api, as, ana, project } = await matchedOnProject();
    await api.auth.deleteAccount();
    expect(await api.auth.getSession()).toBeNull();
    await expectError(api.auth.logIn({ email: 'ana@example.com', password }), 'wrong_password');
    await as('ben');
    expect(await api.chats.list()).toEqual([]);
    await expectError(api.projects.get(project.id), 'not_found');
    await expectError(api.profiles.get(ana), 'not_found');
  });

  it('never shows an email address in anything about someone else', async () => {
    const { api, as, project, match } = await matchedOnProject();
    await as('ben');
    const everything = await Promise.all([
      api.projects.get(project.id),
      api.chats.list(),
      api.chats.messages(match.chatId),
      api.deck.cards({ mode: 'looking' }),
      api.teams.invites(),
    ]);
    expect(JSON.stringify(everything)).not.toContain('ana@example.com');
  });
});

describe('with sample people', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const logInToDemo = async (): Promise<DemoApi> => {
    const api = createDemoApi();
    await api.auth.logIn(DEMO_LOGIN);
    return api;
  };

  it('has an account with a team, matches, unread messages and an invite', async () => {
    const api = await logInToDemo();
    const chats = await api.chats.list();
    expect(chats.some((chat) => chat.kind === 'team' && chat.memberCount === 2)).toBe(true);
    expect(chats.filter((chat) => chat.kind === 'direct')).toHaveLength(4);
    expect(chats.some((chat) => chat.unreadCount > 0)).toBe(true);
    expect(await api.teams.invites()).toHaveLength(1);
  });

  it('lets the demo account match in both kinds of deck', async () => {
    const api = await logInToDemo();
    const matchesIn = async (context: DeckContext) => {
      let matches = 0;
      for (const card of await api.deck.cards(context)) {
        const { match } = await api.deck.swipe({ ...cardTarget(card), direction: 'like' });
        if (match) matches += 1;
      }
      return matches;
    };
    expect(await matchesIn({ mode: 'looking' })).toBe(2);
    expect(await matchesIn({ mode: 'hiring', projectId: 'tool-library' })).toBe(1);
  });

  it('answers messages and accepts invites, so one person can try the whole flow', async () => {
    const api = createDemoApi();
    await api.auth.signUp({ email: 'me@example.com', password, isAdult: true });
    await api.profiles.completeStep('about', { name: 'Me', bio: 'Hi', city: 'Toronto' });
    await api.profiles.completeStep('skills', { skills: ['web'] });
    await api.profiles.completeStep('interests', { interests: ['robots'], hoursPerWeek: 5 });
    await api.profiles.completeStep('intent', { intent: 'has_project' });
    const project = await api.projects.create(arm);

    const cards = await api.deck.cards({ mode: 'hiring', projectId: project.id });
    const matches: { id: string; chatId: string; name: string }[] = [];
    for (const card of cards) {
      if (card.kind !== 'person') continue;
      const { match } = await api.deck.swipe({
        targetId: card.person.id,
        projectId: project.id,
        direction: 'like',
      });
      if (match) matches.push({ ...match, name: card.person.name });
    }
    expect(matches.length).toBeGreaterThanOrEqual(2);

    await api.chats.send({ id: 'mine', chatId: matches[0]!.chatId, body: 'Hi there' });
    await jest.advanceTimersByTimeAsync(5000);
    expect((await api.chats.messages(matches[0]!.chatId)).messages).toHaveLength(2);

    await api.teams.invite({ matchId: matches[0]!.id, roleId: roleFor(project, 'cad') });
    await api.teams.invite({ matchId: matches[1]!.id, roleId: roleFor(project, 'firmware') });
    await jest.advanceTimersByTimeAsync(5000);
    expect((await api.projects.get(project.id)).members).toHaveLength(3);
  });
});
