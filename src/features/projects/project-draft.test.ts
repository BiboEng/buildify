import type { Project } from '@/domain/types';
import { checkProject } from '@/domain/validation';

import { draftOf, emptyDraft, hasChanges, problemSummary, toggleRole } from './project-draft';

const project = {
  id: 'arm',
  title: 'Arm',
  pitch: 'A robot arm.',
  description: '',
  stage: 'prototype',
  isRemote: true,
  city: null,
  school: null,
  links: ['https://example.com'],
  roles: [
    { id: 'r1', skill: 'cad', spots: 2, filled: 1 },
    { id: 'r2', skill: 'firmware', spots: 1, filled: 0 },
  ],
} as unknown as Project;

it('starts empty, except for the city you live in', () => {
  expect(emptyDraft({ city: 'Porto' })).toMatchObject({ title: '', city: 'Porto', roles: [] });
  expect(emptyDraft(undefined).city).toBe('');
});

it('turns a saved project into a form and back without changing it', () => {
  const draft = draftOf(project);
  expect(draft).toMatchObject({ city: '', school: '' });
  expect(checkProject(draft)).toMatchObject({
    ok: true,
    value: {
      title: 'Arm',
      city: null,
      school: null,
      roles: [
        { id: 'r1', skill: 'cad', spots: 2 },
        { id: 'r2', skill: 'firmware', spots: 1 },
      ],
    },
  });
});

describe('hasChanges', () => {
  const saved = draftOf(project);

  it.each([
    ['nothing', {}, false],
    ['an empty box for another link', { links: ['https://example.com', ' '] }, false],
    ['a word', { title: 'Arms' }, true],
    ['a new cover', { cover: { uri: 'file://photo.jpg' } }, true],
    ['a cover that was taken off', { cover: null }, true],
    ['one more spot', { roles: [{ id: 'r1', skill: 'cad' as const, spots: 3 }] }, true],
  ])('notices %s', (_what, changes, expected) => {
    expect(hasChanges({ ...saved, ...changes }, saved)).toBe(expected);
  });
});

describe('toggleRole', () => {
  const { roles } = draftOf(project);

  it('adds a new role with one spot, at the end', () => {
    expect(toggleRole(roles, 'web', roles).at(-1)).toEqual({ skill: 'web', spots: 1 });
  });

  it('gives a role that comes back its old id and spots', () => {
    const without = toggleRole(roles, 'cad', roles);
    expect(without.map(({ skill }) => skill)).toEqual(['firmware']);
    expect(toggleRole(without, 'cad', roles).at(-1)).toEqual({ id: 'r1', skill: 'cad', spots: 2 });
  });
});

it('names the fields to look at, in the order they are on the form', () => {
  expect(problemSummary({ roles: 'Add at least one.', title: 'Give it a title.' })).toBe(
    'Check these first: Title, Roles.',
  );
  expect(problemSummary({})).toBeUndefined();
});
