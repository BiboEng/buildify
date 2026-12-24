import type { MyProject, Profile } from '@/domain/types';

import { asCard } from './person-facts';

const person = (id: string, changes: Partial<Profile>): Profile => ({
  id,
  name: id,
  photoUrl: null,
  bio: '',
  school: null,
  city: 'Porto',
  skills: [],
  interests: [],
  hoursPerWeek: 5,
  githubUrl: null,
  portfolioUrls: [],
  intent: 'looking',
  ...changes,
});

const ana = person('ana', { skills: ['web'] });
const ben = person('ben', { skills: ['cad', 'web'], city: 'Lisbon' });

it('compares two people who are both looking', () => {
  expect(asCard(ana, ben, undefined)?.facts).toMatchObject({
    newSkills: ['cad'],
    matchedSkills: [],
  });
});

it('compares someone with the project you are finding people for', () => {
  const project = {
    id: 'arm',
    isRemote: true,
    roles: [{ id: 'role', skill: 'cad', spots: 1, filled: 0 }],
  } as unknown as MyProject;
  expect(asCard(ana, ben, project)).toMatchObject({
    projectId: 'arm',
    facts: { matchedSkills: ['cad'], newSkills: [] },
  });
});

it('has nothing to compare when it is you, or when one of you is not looking', () => {
  expect(asCard(ana, ana, undefined)).toBeNull();
  expect(asCard({ ...ana, intent: 'has_project' }, ben, undefined)).toBeNull();
  expect(asCard(ana, { ...ben, intent: 'has_project' }, undefined)).toBeNull();
});
