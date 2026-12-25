import type {
  CardFacts,
  DirectChat,
  PersonCard,
  Profile,
  Project,
  ProjectCard,
} from '@/domain/types';

import { matchedPerson, matchWords, missedWords } from './match-words';

const noFacts: CardFacts = {
  matchedSkills: [],
  newSkills: [],
  sharedInterests: [],
  sameSchool: false,
  sameCity: false,
};

const robin = { id: 'robin', name: 'Robin Vale', photoUrl: null };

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
  expect(matchWords(robin, card, null)).toEqual({
    title: 'Robin Vale and Dana Whitlock',
    matchedOn: 'You matched on Greenhouse that texts you.',
    reason: 'It needs 2 of your skills.',
  });
});

it('names your own project and who has what you need', () => {
  const card = personCard({ matchedSkills: ['soldering'] }, 'arm');
  expect(matchWords(robin, card, 'Rover arm')).toEqual({
    title: 'Robin Vale and Maya Okafor',
    matchedOn: 'You matched on Rover arm.',
    reason: 'Maya has 1 skill you need.',
  });
});

it('says that two people without a project are both looking', () => {
  const card = personCard({ newSkills: ['pcb-design', 'soldering'] }, null);
  expect(matchWords(robin, card, null)).toEqual({
    title: 'Robin Vale and Maya Okafor',
    matchedOn: 'You are both looking for something to build.',
    reason: "Maya has 2 skills you don't.",
  });
});

it('leaves the reason out when there is no real one', () => {
  expect(matchWords(robin, personCard({}, null), null).reason).toBeNull();
  expect(matchWords(robin, personCard({ sameSchool: true }, null), null).reason).toBe(
    'Same school.',
  );
});

describe('matches that happened while you were away', () => {
  const chatWith = (name: string, title: string | null = null): DirectChat => ({
    kind: 'direct',
    id: name,
    matchId: name,
    matchedAt: '2026-06-01T12:00:00Z',
    isNew: true,
    person: { id: name, name, photoUrl: null },
    project: title ? { id: title, ownerId: name, title, coverUrl: null } : null,
    lastMessage: null,
    unreadCount: 0,
    lastActivityAt: '2026-06-01T12:00:00Z',
  });

  it('says who liked you back and on what', () => {
    expect(missedWords(robin, [chatWith('Maya Okafor', 'Rover arm')])).toEqual({
      title: 'Robin Vale and Maya Okafor',
      matchedOn: 'You matched on Rover arm.',
      reason: 'Maya liked you back.',
    });
    expect(missedWords(robin, [chatWith('Maya')]).matchedOn).toBe(
      'You are both looking for something to build.',
    );
  });

  it.each([
    [['Ana', 'Ben'], 'Ana and Ben liked you back.'],
    [['Ana', 'Ben', 'Cy'], 'Ana, Ben and Cy liked you back.'],
    [['Ana', 'Ben', 'Cy', 'Dee', 'Eli'], 'Ana, Ben, Cy and 2 more liked you back.'],
  ])('puts several in one moment: %j', (people, matchedOn) => {
    expect(
      missedWords(
        robin,
        people.map((name) => chatWith(name)),
      ),
    ).toEqual({
      title: `You have ${people.length} new matches`,
      matchedOn,
      reason: null,
    });
  });
});
