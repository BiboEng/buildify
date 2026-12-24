import type { BoardSlot } from '@/components/tools/shadow-board';
import type { SkillId } from '@/domain/skills';
import type { PersonCard, ProjectCard } from '@/domain/types';

import { cardSlots, describeCard, toolsThatFit } from './card-content';

const slots = (...skills: SkillId[]): BoardSlot[] =>
  skills.map((skill) => ({ key: skill, skill, state: 'hung' }));

const facts = {
  matchedSkills: [],
  newSkills: [],
  sharedInterests: [],
  sameSchool: false,
  sameCity: false,
};

const project: ProjectCard = {
  kind: 'project',
  project: {
    id: 'arm',
    ownerId: 'ines',
    owner: { id: 'ines', name: 'Ines Duarte', photoUrl: null },
    title: 'Rover arm',
    pitch: 'An arm that is gentle.',
    description: '',
    coverUrl: null,
    stage: 'prototype',
    status: 'open',
    isRemote: false,
    city: 'Montreal',
    school: null,
    links: [],
    roles: [
      { id: 'a', skill: 'firmware', spots: 1, filled: 1 },
      { id: 'b', skill: 'pcb-design', spots: 1, filled: 0 },
      { id: 'c', skill: 'cad', spots: 2, filled: 1 },
    ],
    createdAt: '2026-06-01T12:00:00Z',
  },
  facts: { ...facts, matchedSkills: ['cad'] },
};

const person: PersonCard = {
  kind: 'person',
  person: {
    id: 'theo',
    name: 'Theo Lindqvist',
    photoUrl: null,
    bio: 'Give me a bracket.',
    school: null,
    city: 'Montreal',
    skills: ['cad', '3d-printing'],
    interests: [],
    hoursPerWeek: 1,
    githubUrl: null,
    portfolioUrls: [],
    intent: 'looking',
  },
  projectId: 'arm',
  facts: { ...facts, matchedSkills: ['3d-printing'] },
};

describe('cardSlots', () => {
  it('shows only the roles that are still open, with yours first and lit', () => {
    expect(cardSlots(project)).toEqual([
      { key: 'c', skill: 'cad', state: 'lit' },
      { key: 'b', skill: 'pcb-design', state: 'missing' },
    ]);
  });

  it("shows a person's own tools, with the ones that matter first and lit", () => {
    expect(cardSlots(person)).toEqual([
      { key: '3d-printing', skill: '3d-printing', state: 'lit' },
      { key: 'cad', skill: 'cad', state: 'hung' },
    ]);
  });
});

describe('toolsThatFit', () => {
  const narrow = 288;
  const usual = 318;

  it('hangs four when their names are short', () => {
    expect(toolsThatFit(slots('web', 'ui-design', 'soldering', 'firmware'), usual, 1)).toBe(4);
  });

  it('hangs three when a word would not fit, such as Fundraising', () => {
    const long = slots('project-management', 'events', 'fundraising', 'copywriting');
    expect(toolsThatFit(long, narrow, 1)).toBe(3);
    expect(toolsThatFit(long, usual, 1)).toBe(3);
  });

  it('hangs fewer when the text is large, but never less than two', () => {
    expect(toolsThatFit(slots('web', 'ui-design', 'soldering'), usual, 1.6)).toBe(2);
    expect(toolsThatFit(slots('photography', 'woodworking'), narrow, 3)).toBe(2);
  });
});

describe('describeCard', () => {
  it('reads the whole card in one go', () => {
    expect(describeCard(project)).toBe(
      'Project: Rover arm. By Ines Duarte. Montreal. Prototype. Needs 1 of your skills. ' +
        'An arm that is gentle. Needs CAD, PCB design',
    );
    expect(describeCard(person)).toBe(
      'Person: Theo Lindqvist. Montreal. 1 hour a week. Has 1 skill you need. ' +
        'Give me a bracket. Has CAD, 3D printing',
    );
  });
});
