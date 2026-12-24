import type { CardFacts, PersonCard, Profile, Project, ProjectCard } from '@/domain/types';

import { matchedPerson, matchWords } from './match-words';

const noFacts: CardFacts = {
  matchedSkills: [],
  newSkills: [],
  sharedInterests: [],
  sameSchool: false,
  sameCity: false,
};

const maya: Profile = {
  id: 'maya',
  name: 'Maya Okafor',
  photoUrl: null,
  bio: 'I lay out circuit boards.',
  school: null,
  city: 'Toronto',
  skills: ['pcb-design', 'soldering'],
  interests: ['robots'],
  hoursPerWeek: 8,
  githubUrl: null,
  portfolioUrls: [],
  intent: 'looking',
};

const greenhouse: Project = {
  id: 'greenhouse',
  ownerId: 'dana',
  owner: { id: 'dana', name: 'Dana Whitlock', photoUrl: null },
  title: 'Greenhouse that texts you',
  pitch: '',
  description: '',
  coverUrl: null,
  stage: 'idea',
  status: 'open',
  isRemote: true,
  city: null,
  school: null,
  links: [],
  roles: [],
  createdAt: '2026-06-01T12:00:00Z',
};

const personCard = (facts: Partial<CardFacts>, projectId: string | null): PersonCard => ({
  kind: 'person',
  person: maya,
  projectId,
  facts: { ...noFacts, ...facts },
});

it('names the project you liked and what it needs from you', () => {
  const card: ProjectCard = {
    kind: 'project',
    project: greenhouse,
    facts: { ...noFacts, matchedSkills: ['web', 'ui-design'], sameCity: true },
  };
  expect(matchedPerson(card).name).toBe('Dana Whitlock');
  expect(matchWords(card, null)).toEqual({
    matchedOn: 'You matched on Greenhouse that texts you.',
    reason: 'It needs 2 of your skills.',
  });
});

it('names your own project and who has what you need', () => {
  const card = personCard({ matchedSkills: ['soldering'] }, 'arm');
  expect(matchWords(card, 'Rover arm')).toEqual({
    matchedOn: 'You matched on Rover arm.',
    reason: 'Maya has 1 skill you need.',
  });
});

it('says that two people without a project are both looking', () => {
  const card = personCard({ newSkills: ['pcb-design', 'soldering'] }, null);
  expect(matchWords(card, null)).toEqual({
    matchedOn: 'You are both looking for something to build.',
    reason: "Maya has 2 skills you don't.",
  });
});

it('leaves the reason out when there is no real one', () => {
  expect(matchWords(personCard({}, null), null).reason).toBeNull();
  expect(matchWords(personCard({ sameSchool: true }, null), null).reason).toBe('Same school.');
});
