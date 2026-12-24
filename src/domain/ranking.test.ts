import { cardReasons, peopleFacts, projectFacts, RANK, rankScore } from './ranking';
import type { CardFacts, PersonCard, Profile, Project, ProjectCard } from './types';

const person = (changes: Partial<Profile> = {}): Profile => ({
  id: 'ana',
  name: 'Ana',
  photoUrl: null,
  bio: '',
  school: null,
  city: 'Porto',
  skills: ['cad'],
  interests: [],
  hoursPerWeek: 5,
  githubUrl: null,
  portfolioUrls: [],
  intent: 'looking',
  ...changes,
});

const project = (changes: Partial<Project> = {}): Project => ({
  id: 'arm',
  ownerId: 'ben',
  owner: { id: 'ben', name: 'Ben', photoUrl: null },
  title: 'Arm',
  pitch: '',
  description: '',
  coverUrl: null,
  stage: 'idea',
  status: 'open',
  isRemote: false,
  city: 'Lisbon',
  school: null,
  links: [],
  roles: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  ...changes,
});

const role = (skill: Project['roles'][number]['skill'], spots = 1, filled = 0) => ({
  id: skill,
  skill,
  spots,
  filled,
});

const noFacts: CardFacts = {
  matchedSkills: [],
  newSkills: [],
  sharedInterests: [],
  sameSchool: false,
  sameCity: false,
};

describe('projectFacts', () => {
  it('counts only skills that still have an open spot', () => {
    const facts = projectFacts(
      person({ skills: ['cad', 'firmware', 'web'] }),
      project({ roles: [role('cad'), role('firmware', 1, 1), role('welding')] }),
    );
    expect(facts.matchedSkills).toEqual(['cad']);
  });

  it('compares schools and cities without caring about case or spacing', () => {
    const facts = projectFacts(
      person({ school: ' mcgill  university', city: 'MONTREAL' }),
      project({ school: 'McGill University', city: 'Montreal' }),
    );
    expect(facts).toMatchObject({ sameSchool: true, sameCity: true });
  });

  it('never treats two missing schools as the same school', () => {
    expect(projectFacts(person(), project()).sameSchool).toBe(false);
  });

  it('does not claim a remote project is in your city', () => {
    const facts = projectFacts(person(), project({ isRemote: true, city: null }));
    expect(facts.sameCity).toBe(false);
  });
});

describe('peopleFacts', () => {
  it('finds skills in areas you have none in, and interests you share', () => {
    const facts = peopleFacts(
      person({ skills: ['cad'], interests: ['games', 'art'] }),
      person({ skills: ['mechanical-design', 'web', 'music'], interests: ['art', 'food'] }),
    );
    expect(facts.newSkills).toEqual(['web', 'music']);
    expect(facts.sharedInterests).toEqual(['art']);
  });
});

describe('rankScore', () => {
  const oneSkill = rankScore({ ...noFacts, matchedSkills: ['cad'] });
  const school = rankScore({ ...noFacts, sameSchool: true });
  const city = rankScore({ ...noFacts, sameCity: true });

  it('puts skills first, then school, then city', () => {
    expect(oneSkill).toBeGreaterThan(school + city);
    expect(school).toBeGreaterThan(city);
    expect(city).toBeGreaterThan(0);
  });

  it('counts every matched skill', () => {
    expect(rankScore({ ...noFacts, matchedSkills: ['cad', 'web'] })).toBe(oneSkill * 2);
  });

  it('never ranks a remote project below the same project in your own city', () => {
    expect(rankScore(noFacts, { isRemote: true })).toBe(city);
    expect(rankScore({ ...noFacts, sameCity: true }, { isRemote: true })).toBe(city);
  });

  it('stops counting people who list everything', () => {
    const everything = rankScore({
      ...noFacts,
      newSkills: ['web', 'data-analysis', 'soldering', 'firmware', 'cad', 'welding'],
    });
    expect(everything).toBe(RANK.newSkillArea * RANK.maxNewSkillAreas);
  });

  it('moves people who liked you up, but not above everyone', () => {
    const likedYou = rankScore({ ...noFacts, matchedSkills: ['cad'] }, { likedYou: true });
    expect(likedYou).toBeGreaterThan(rankScore({ ...noFacts, matchedSkills: ['cad', 'web'] }));
    expect(likedYou).toBeLessThan(
      rankScore({ ...noFacts, matchedSkills: ['cad', 'web', 'music'] }),
    );
  });
});

describe('cardReasons', () => {
  const projectCard = (facts: Partial<CardFacts>): ProjectCard => ({
    kind: 'project',
    project: project(),
    facts: { ...noFacts, ...facts },
  });
  const personCard = (facts: Partial<CardFacts>): PersonCard => ({
    kind: 'person',
    person: person(),
    projectId: null,
    facts: { ...noFacts, ...facts },
  });

  it('says how many of your skills a project needs', () => {
    expect(cardReasons(projectCard({ matchedSkills: ['cad', 'web'] }))).toEqual([
      'Needs 2 of your skills',
    ]);
  });

  it('says what a person brings to your project', () => {
    expect(cardReasons(personCard({ matchedSkills: ['cad'] }))).toEqual(['Has 1 skill you need']);
    expect(cardReasons(personCard({ matchedSkills: ['cad', 'web'] }))).toEqual([
      'Has 2 skills you need',
    ]);
  });

  it('lists the strongest reason first', () => {
    const facts = {
      newSkills: ['web'] as const,
      sharedInterests: ['art', 'food'] as const,
      sameSchool: true,
      sameCity: true,
    };
    expect(
      cardReasons(
        personCard({
          ...facts,
          newSkills: [...facts.newSkills],
          sharedInterests: [...facts.sharedInterests],
        }),
      ),
    ).toEqual(["Has 1 skill you don't", '2 shared interests', 'Same school', 'Same city']);
  });

  it('says nothing when there is no real reason', () => {
    expect(cardReasons(projectCard({}))).toEqual([]);
  });

  it('never shows a percentage', () => {
    const all = cardReasons(
      projectCard({ matchedSkills: ['cad'], sameSchool: true, sameCity: true }),
    );
    expect(all.join(' ')).not.toMatch(/%|percent|score/i);
  });
});
