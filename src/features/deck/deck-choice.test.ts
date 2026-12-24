import type { MyProject, ProjectStatus } from '@/domain/types';

import { canFindPeople, deckContext, deckOptions, hiringState, optionKey } from './deck-choice';

function project(id: string, changes: Partial<MyProject> = {}): MyProject {
  return {
    id,
    ownerId: 'ana',
    owner: { id: 'ana', name: 'Ana', photoUrl: null },
    title: id,
    pitch: 'A pitch.',
    description: '',
    coverUrl: null,
    stage: 'idea',
    status: 'open',
    isRemote: true,
    city: null,
    school: null,
    links: [],
    roles: [{ id: 'role', skill: 'cad', spots: 2, filled: 1 }],
    createdAt: '2026-06-01T12:00:00Z',
    isOwner: true,
    memberCount: 2,
    teamChatId: 'team',
    ...changes,
  };
}

const keys = (...input: Parameters<typeof deckOptions>) => deckOptions(...input).map(optionKey);

describe('what someone can switch between', () => {
  it('starts people who do both with looking, then their projects', () => {
    expect(keys('both', [project('arm')])).toEqual(['looking', 'arm']);
  });

  it('does not offer looking to people who only have a project', () => {
    expect(keys('has_project', [project('arm')])).toEqual(['arm']);
  });

  it('lets someone who came to look find people once they own an open project', () => {
    expect(keys('looking', [])).toEqual(['looking']);
    expect(keys('looking', [project('arm')])).toEqual(['looking', 'arm']);
    expect(keys('looking', [project('arm', { status: 'paused' })])).toEqual(['looking']);
  });

  it('leaves out projects they joined but do not own', () => {
    expect(keys('looking', [project('theirs', { isOwner: false })])).toEqual(['looking']);
    expect(keys('has_project', [project('theirs', { isOwner: false })])).toEqual([]);
  });

  it('puts projects that are looking for people first and closed ones last', () => {
    const withStatus = (status: ProjectStatus) => project(status, { status });
    const projects = [withStatus('closed'), withStatus('paused'), withStatus('open')];
    expect(keys('has_project', projects)).toEqual(['open', 'paused', 'closed']);
  });

  it('has nothing to show yet for someone with a project they have not added', () => {
    expect(deckOptions('has_project', [])).toEqual([]);
    expect(canFindPeople('has_project', [])).toBe(true);
    expect(canFindPeople('looking', [])).toBe(false);
  });
});

describe('hiringState', () => {
  it('says why a project has nobody to show', () => {
    expect(hiringState(project('arm'))).toBe('hiring');
    expect(hiringState(project('arm', { status: 'paused' }))).toBe('paused');
    expect(hiringState(project('arm', { status: 'closed' }))).toBe('closed');
    const filled = [{ id: 'role', skill: 'cad', spots: 1, filled: 1 }] as const;
    expect(hiringState(project('arm', { roles: [...filled] }))).toBe('full');
  });
});

it('asks for the right deck', () => {
  expect(deckContext({ kind: 'looking' })).toEqual({ mode: 'looking' });
  expect(deckContext({ kind: 'hiring', project: project('arm') })).toEqual({
    mode: 'hiring',
    projectId: 'arm',
  });
});
