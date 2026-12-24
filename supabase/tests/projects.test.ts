import { randomUUID } from 'node:crypto';

import type { ProjectInput } from '@/domain/types';
import { LIMITS } from '@/domain/validation';

import { sql } from './support/local-supabase';
import {
  addToTeam,
  arm,
  cleanUp,
  deckOf,
  expectError,
  join,
  match,
  matchedOnProject,
  names,
  roleFor,
} from './support/people';

afterAll(cleanUp);

describe('a project', () => {
  it('is saved with everything in the form, and starts with its owner and a team chat', async () => {
    const ana = await join('ana');
    const input: ProjectInput = {
      title: '  Greenhouse   that texts you ',
      pitch: 'It cooks itself every July.',
      description: 'First.\r\n\r\n\r\n\r\nSecond.',
      stage: 'in_progress',
      isRemote: false,
      city: 'Porto',
      school: 'ISEP',
      links: ['example.com', 'https://github.com/ana/greenhouse'],
      roles: [
        { skill: 'web', spots: 2 },
        { skill: 'soldering', spots: 1 },
        { skill: 'cad', spots: 9 },
      ],
    };
    const project = await ana.api.projects.create(input);
    const owner = { id: ana.id, name: 'ana', photoUrl: null };
    expect(project).toEqual({
      ...input,
      id: expect.any(String),
      ownerId: ana.id,
      owner,
      title: 'Greenhouse that texts you',
      description: 'First.\n\nSecond.',
      links: ['https://example.com', 'https://github.com/ana/greenhouse'],
      coverUrl: null,
      status: 'open',
      createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/),
      // In the order of the form, not of the alphabet.
      roles: input.roles.map((role) => ({ ...role, id: expect.any(String), filled: 0 })),
      members: [
        { person: owner, isOwner: true, roleId: null, skill: null, joinedAt: project.createdAt },
      ],
      teamChatId: expect.any(String),
    });
    expect(await ana.api.projects.get(project.id)).toEqual(project);
    expect(await ana.api.chats.list()).toMatchObject([
      { kind: 'team', id: project.teamChatId, memberCount: 1, lastMessage: null, unreadCount: 0 },
    ]);
  });

  it('has no city when it is remote', async () => {
    const ana = await join('ana');
    const project = await ana.api.projects.create({ ...arm, isRemote: true, city: 'Porto' });
    expect(project).toMatchObject({ isRemote: true, city: null });
  });

  it('is listed under the people on it: their own first, then the ones they joined', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    await addToTeam(ana, ben, made.id, roleFor(project, 'cad'));
    const older = await ben.api.projects.create({ ...arm, title: 'Older' });
    const newer = await ben.api.projects.create({ ...arm, title: 'Newer' });
    await ben.api.projects.setStatus(older.id, 'closed');
    expect(await ben.api.projects.mine()).toMatchObject([
      { id: newer.id, isOwner: true, memberCount: 1, teamChatId: newer.teamChatId },
      { id: older.id, isOwner: true, status: 'closed' },
      { id: project.id, isOwner: false, memberCount: 2, teamChatId: project.teamChatId },
    ]);
    expect((await ana.api.projects.mine()).map(({ id }) => id)).toEqual([project.id]);
  });

  const valid = { ...arm, roles: [{ skill: 'cad', spots: 1 }] };
  const many = (count: number, spots = 1) =>
    ['cad', 'web', 'music', 'mobile', 'sensors', 'events', 'sewing']
      .slice(0, count)
      .map((skill) => ({ skill, spots }));

  it.each([
    ['no title', { title: '' }],
    ['a long title', { title: 'x'.repeat(LIMITS.title + 1) }],
    ['no pitch', { pitch: ' ' }],
    ['a long pitch', { pitch: 'x'.repeat(LIMITS.pitch + 1) }],
    ['a long description', { description: 'x'.repeat(LIMITS.description + 1) }],
    ['an unknown stage', { stage: 'finished' }],
    ['no stage', { stage: null }],
    ['no city and not remote', { city: null }],
    ['a city although it is remote', { isRemote: true }],
    ['a long school', { school: 'x'.repeat(LIMITS.school + 1) }],
    ['a link without https', { links: ['http://example.com'] }],
    ['a script as a link', { links: ['javascript:alert(1)'] }],
    ['too many links', { links: Array.from({ length: 6 }, (_, i) => `https://example.com/${i}`) }],
    ['no roles', { roles: [] }],
    ['no list of roles', { roles: null }],
    ['too many roles', { roles: many(LIMITS.roles + 1) }],
    ['the same skill twice', { roles: [...many(1), ...many(1)] }],
    ['an unknown skill', { roles: [{ skill: 'mind-reading', spots: 1 }] }],
    ['a role without spots', { roles: many(1, 0) }],
    ['a role with too many spots', { roles: many(1, LIMITS.spotsPerRole + 1) }],
    ['half a spot', { roles: many(1, 1.5) }],
  ])('is refused by the database itself with %s', async (_what, changes) => {
    const ana = await shared;
    const { cover: _cover, ...form } = { ...valid, ...changes };
    const created = await ana.client.rpc('create_project', { p_input: form });
    expect(created.error).not.toBeNull();

    const [own] = await ana.api.projects.mine();
    const saved = await ana.client.rpc('update_project', { p_project_id: own!.id, p_input: form });
    expect(saved.error).not.toBeNull();
    expect(await ana.api.projects.mine()).toEqual([own]);
  });

  const shared = join('ana').then(async (ana) => {
    await ana.api.projects.create(arm);
    return ana;
  });

  it('can be exactly as big as the form allows', async () => {
    const ana = await join('ana');
    const input = {
      ...arm,
      title: 'x'.repeat(LIMITS.title),
      pitch: 'x'.repeat(LIMITS.pitch),
      description: 'x'.repeat(LIMITS.description),
      links: Array.from({ length: LIMITS.projectLinks }, (_, i) => `https://example.com/${i}`),
      roles: many(LIMITS.roles, LIMITS.spotsPerRole) as ProjectInput['roles'],
    };
    expect(await ana.api.projects.create(input)).toMatchObject(input);
  });
});

describe('who can see a project', () => {
  it('is everyone while it is open, and afterwards only people who have to do with it', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    const stranger = await join('stranger');
    expect((await stranger.api.projects.get(project.id)).teamChatId).toBeNull();

    for (const status of ['paused', 'closed'] as const) {
      await ana.api.projects.setStatus(project.id, status);
      await expectError(stranger.api.projects.get(project.id), 'not_found');
      expect((await ben.api.projects.get(project.id)).status).toBe(status);
      expect((await ana.api.projects.get(project.id)).status).toBe(status);
    }
    await ben.api.safety.unmatch(made.id);
    await expectError(ben.api.projects.get(project.id), 'not_found');
    await expectError(stranger.api.projects.get(randomUUID()), 'not_found');
  });

  it('includes someone with a waiting invite, until they answer', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    const { id: matchId } = await match(ana, ben);
    const project = await ana.api.projects.create(arm, { matchId, skill: 'cad' });
    await ana.api.projects.setStatus(project.id, 'paused');
    expect((await ben.api.projects.get(project.id)).title).toBe('Arm');
    await ben.api.teams.answer((await ben.api.teams.invites())[0]!.id, false);
    await expectError(ben.api.projects.get(project.id), 'not_found');
  });
});

describe('changing a project', () => {
  it('is only for its owner, also for people on the team', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    await addToTeam(ana, ben, made.id, roleFor(project, 'cad'));
    await expectError(ben.api.projects.update(project.id, arm), 'not_allowed');
    await expectError(ben.api.projects.setStatus(project.id, 'closed'), 'not_allowed');
    await expectError(ana.api.projects.update(randomUUID(), arm), 'not_found');
    await expectError(ana.api.projects.setStatus(randomUUID(), 'closed'), 'not_found');
    expect(await ana.api.projects.get(project.id)).toMatchObject({ title: 'Arm', status: 'open' });
  });

  it('keeps a role, its people and its invites as long as it stays on the list', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    const cy = await join('cy');
    const withCy = await match(ana, cy, project.id);
    const [cad, firmware] = [roleFor(project, 'cad'), roleFor(project, 'firmware')];
    await addToTeam(ana, ben, made.id, cad);
    await ana.api.teams.invite({ matchId: withCy.id, roleId: firmware });

    const saved = await ana.api.projects.update(project.id, {
      ...arm,
      title: 'Bigger arm',
      roles: [
        { skill: 'music', spots: 1 },
        { id: firmware, skill: 'firmware', spots: 2 },
        { id: cad, skill: 'cad', spots: 3 },
      ],
    });
    expect(saved.roles).toEqual([
      { id: expect.any(String), skill: 'music', spots: 1, filled: 0 },
      { id: firmware, skill: 'firmware', spots: 2, filled: 0 },
      { id: cad, skill: 'cad', spots: 3, filled: 1 },
    ]);
    expect(saved.createdAt).toBe(project.createdAt);
    expect(await cy.api.teams.invites()).toHaveLength(1);
  });

  it('can swap the skills of two empty roles', async () => {
    const ana = await join('ana');
    const project = await ana.api.projects.create(arm);
    const [first, second] = project.roles;
    const saved = await ana.api.projects.update(project.id, {
      ...arm,
      roles: [
        { id: first!.id, skill: second!.skill, spots: 1 },
        { id: second!.id, skill: first!.skill, spots: 1 },
      ],
    });
    expect(saved.roles.map(({ id, skill }) => [id, skill])).toEqual([
      [first!.id, 'firmware'],
      [second!.id, 'cad'],
    ]);
  });

  it('cannot remove, change or shrink a role below the people in it', async () => {
    const {
      ana,
      ben,
      project,
      match: made,
    } = await matchedOnProject({
      ...arm,
      roles: [
        { skill: 'cad', spots: 2 },
        { skill: 'web', spots: 1 },
      ],
    });
    const cy = await join('cy');
    const withCy = await match(ana, cy, project.id);
    const cad = roleFor(project, 'cad');
    await addToTeam(ana, ben, made.id, cad);
    await addToTeam(ana, cy, withCy.id, cad);

    const refused: ProjectInput['roles'][] = [
      [{ skill: 'web', spots: 1 }],
      [{ skill: 'cad', spots: 2 }],
      [{ id: cad, skill: 'web', spots: 2 }],
      [{ id: cad, skill: 'cad', spots: 1 }],
    ];
    for (const roles of refused) {
      const change = ana.api.projects.update(project.id, { ...arm, title: 'Changed', roles });
      await expectError(change, 'role_in_use');
    }
    const unchanged = await ana.api.projects.get(project.id);
    expect(unchanged).toMatchObject({
      title: 'Arm',
      roles: [{ spots: 2, filled: 2 }, { spots: 1 }],
    });
    const fewer = [{ id: cad, skill: 'cad', spots: 2 }] satisfies ProjectInput['roles'];
    expect(
      (await ana.api.projects.update(project.id, { ...arm, roles: fewer })).roles,
    ).toHaveLength(1);
  });

  it('cancels the invites for a role that is taken off the list', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    const invite = await ana.api.teams.invite({
      matchId: made.id,
      roleId: roleFor(project, 'cad'),
    });
    const roles = [{ id: roleFor(project, 'firmware'), skill: 'firmware' as const, spots: 1 }];
    await ana.api.projects.update(project.id, { ...arm, roles });
    expect(await ben.api.teams.invites()).toEqual([]);
    // The role is gone, not taken, so this is not `role_full`.
    await expectError(ben.api.teams.answer(invite.id, true), 'invite_not_open');
  });

  it('closes it to new people, cancels its invites, and can open it again', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    const invite = await ana.api.teams.invite({
      matchId: made.id,
      roleId: roleFor(project, 'cad'),
    });
    const cy = await join('cy');
    const inDeck = async () => names(await deckOf(cy, [ana]));
    expect(await inDeck()).toEqual(['Arm']);

    // Pausing only takes it out of the deck. People who were already asked can still say yes.
    await ana.api.projects.setStatus(project.id, 'paused');
    expect(await inDeck()).toEqual([]);
    expect(await ana.api.deck.cards({ mode: 'hiring', projectId: project.id })).toEqual([]);
    expect(await ben.api.teams.invites()).toHaveLength(1);

    await ana.api.projects.setStatus(project.id, 'closed');
    expect(await ben.api.teams.invites()).toEqual([]);
    await expectError(ben.api.teams.answer(invite.id, true), 'invite_not_open');
    await expectError(
      ana.api.teams.invite({ matchId: made.id, roleId: roleFor(project, 'cad') }),
      'project_not_open',
    );

    await ana.api.projects.setStatus(project.id, 'open');
    expect(await inDeck()).toEqual(['Arm']);
  });
});

it('keeps text from people as text, whatever is in it', async () => {
  const ana = await join('ana');
  const title = `'; drop table projects; --`;
  const description = '<script>alert(1)</script> {"photoUrl": "x"} \\ %s $1 🛠️';
  const project = await ana.api.projects.create({ ...arm, title, description });
  expect(await ana.api.projects.get(project.id)).toMatchObject({ title, description });
  expect(await sql('select title from projects where id = $1', [project.id])).toEqual([{ title }]);
});
