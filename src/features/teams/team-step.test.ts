import type { SkillId } from '@/domain/skills';
import type { DirectChat, Invite, PersonSummary, ProjectDetail } from '@/domain/types';

import { projectsToOffer, teamProjectIds, teamSteps } from './team-step';

const person = (id: string): PersonSummary => ({ id, name: id, photoUrl: null });
const ME = person('robin');
const TESS = person('tess');

/** Owned by the first person on the team. One role, with one spot, unless you say otherwise. */
function makeProject(
  id: string,
  team: PersonSummary[],
  changes: Partial<ProjectDetail> = {},
): ProjectDetail {
  const owner = team[0]!;
  return {
    id,
    ownerId: owner.id,
    owner,
    title: id,
    coverUrl: null,
    pitch: '',
    description: '',
    stage: 'idea',
    status: 'open',
    isRemote: true,
    city: null,
    school: null,
    links: [],
    roles: [{ id: `${id}:cad`, skill: 'cad', spots: 1, filled: team.length - 1 }],
    createdAt: '2026-06-01T12:00:00.000Z',
    members: team.map((member, index) => ({
      person: member,
      isOwner: index === 0,
      roleId: index === 0 ? null : `${id}:cad`,
      skill: index === 0 ? null : ('cad' as SkillId),
      joinedAt: '2026-06-01T12:00:00.000Z',
    })),
    teamChatId: null,
    ...changes,
  };
}

const makeChat = (project: ProjectDetail | null): DirectChat => ({
  kind: 'direct',
  id: 'chat',
  matchId: 'match',
  matchedAt: '2026-06-01T12:00:00.000Z',
  isNew: false,
  person: TESS,
  project,
  lastMessage: null,
  unreadCount: 0,
  lastActivityAt: '2026-06-01T12:00:00.000Z',
});

const makeInvite = (
  project: ProjectDetail,
  from: PersonSummary,
  to: PersonSummary,
  chatId = 'chat',
): Invite => ({
  id: `${project.id}:${to.id}`,
  chatId,
  project,
  roleId: project.roles[0]!.id,
  skill: 'cad',
  from,
  to,
  status: 'pending',
  createdAt: '2026-06-01T12:00:00.000Z',
});

const steps = (chat: DirectChat, projects: ProjectDetail[], invites: Invite[] = []) =>
  teamSteps({ chat, myId: ME.id, projects, invites });

describe('when you matched on your own project', () => {
  const mine = makeProject('mine', [ME]);

  it('offers to invite them', () => {
    expect(steps(makeChat(mine), [mine])).toEqual([{ kind: 'invite', project: mine }]);
  });

  it('waits once they are invited', () => {
    const invite = makeInvite(mine, ME, TESS);
    expect(steps(makeChat(mine), [mine], [invite])).toEqual([{ kind: 'waiting', invite }]);
  });

  it('leads to the team once they have joined', () => {
    const joined = makeProject('mine', [ME, TESS]);
    expect(steps(makeChat(joined), [joined])).toEqual([{ kind: 'together', project: joined }]);
  });

  it.each([
    ['full', makeProject('mine', [ME, person('kit')])],
    ['closed', makeProject('mine', [ME], { status: 'closed' })],
  ])('says why you cannot invite them: %s', (why, project) => {
    expect(steps(makeChat(project), [project])).toMatchObject([{ kind: 'project', why }]);
  });

  it('can still invite while the project is paused, because you already matched', () => {
    const paused = makeProject('mine', [ME], { status: 'paused' });
    expect(steps(makeChat(paused), [paused])).toMatchObject([{ kind: 'invite' }]);
  });

  it('shows the project while the rest is loading', () => {
    expect(steps(makeChat(mine), [])).toMatchObject([
      { kind: 'project', project: { id: 'mine' }, why: 'unknown' },
    ]);
  });
});

describe('when you matched on their project', () => {
  const theirs = makeProject('theirs', [TESS]);

  it('leaves the inviting to them', () => {
    expect(steps(makeChat(theirs), [theirs])).toMatchObject([{ kind: 'project', why: 'theirs' }]);
  });

  it('asks for your answer when they invite you', () => {
    const invite = makeInvite(theirs, TESS, ME);
    expect(steps(makeChat(theirs), [theirs], [invite])).toEqual([{ kind: 'answer', invite }]);
  });

  it('does not offer your own projects in that chat', () => {
    expect(teamProjectIds(makeChat(theirs), [{ id: 'mine' }])).toEqual(['theirs']);
  });
});

describe('when you matched without a project', () => {
  const chat = makeChat(null);

  it('lets you start one, and invite them to one you have', () => {
    expect(steps(chat, [])).toEqual([{ kind: 'start', canInvite: false }]);
    expect(steps(chat, [makeProject('mine', [ME])])).toEqual([{ kind: 'start', canInvite: true }]);
  });

  it('ignores teams that only one of you is on', () => {
    const other = makeProject('other', [person('kit'), ME]);
    expect(steps(chat, [other])).toEqual([{ kind: 'start', canInvite: false }]);
  });

  it('puts an invite for you before one of yours, and leaves out other chats', () => {
    const mine = makeProject('mine', [ME]);
    const theirs = makeProject('theirs', [TESS]);
    const invites = [
      makeInvite(mine, ME, TESS),
      makeInvite(theirs, TESS, ME),
      makeInvite(mine, ME, person('kit'), 'another chat'),
    ];
    expect(steps(chat, [mine], invites).map(({ kind }) => kind)).toEqual(['answer', 'waiting']);
  });

  it('only offers projects with room that they are not on or invited to', () => {
    const open = makeProject('open', [ME]);
    const invited = makeProject('invited', [ME]);
    const projects = [
      open,
      invited,
      makeProject('joined', [ME, TESS], {
        roles: [{ id: 'joined:cad', skill: 'cad', spots: 2, filled: 1 }],
      }),
      makeProject('full', [ME, person('kit')]),
      makeProject('closed', [ME], { status: 'closed' }),
      makeProject('not mine', [person('kit'), ME], {
        roles: [{ id: 'x', skill: 'cad', spots: 2, filled: 1 }],
      }),
    ];
    const invites = [makeInvite(invited, ME, TESS)];
    expect(projectsToOffer({ chat, myId: ME.id, projects, invites })).toEqual([open]);
  });
});
