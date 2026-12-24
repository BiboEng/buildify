import { randomUUID } from 'node:crypto';

import { DemoBackend } from '@/api/demo/backend';
import { emptyStore, type Store } from '@/api/demo/store';
import { PASS_RETURNS_AFTER_DAYS, RANK, rankScore } from '@/domain/ranking';
import { INTERESTS, SKILLS, type SkillId } from '@/domain/skills';
import type { CardFacts, DeckContext, Intent } from '@/domain/types';

import { Dice } from './support/dice';
import { loadStore } from './support/load-store';
import { sql } from './support/local-supabase';
import { arm, cleanUp, deckOf, join, type Person } from './support/people';

const strangers: string[] = [];
afterAll(async () => {
  await sql('delete from auth.users where id = any($1)', [strangers]);
  await cleanUp();
});

const noFacts: CardFacts = {
  matchedSkills: [],
  newSkills: [],
  sharedInterests: [],
  sameSchool: false,
  sameCity: false,
};

describe('the score', () => {
  it('is the same as in the app for every combination that matters', async () => {
    // One skill from each of five areas, because the app counts areas and not skills.
    const areas: SkillId[] = ['web', 'soldering', 'cad', 'music', 'photography'];
    const interests = INTERESTS.map(({ id }) => id);
    const rows = await sql<Record<'matched' | 'areas' | 'shared' | 'score', number> & Flags>(
      `select matched, areas, shared, school, city, remote, liked,
         private.rank_score(matched, areas, shared, school, city or remote, liked) as score
       from generate_series(0, 6) matched
       cross join generate_series(0, 5) areas
       cross join generate_series(0, 5) shared
       cross join (values (true), (false)) as a (school)
       cross join (values (true), (false)) as b (city)
       cross join (values (true), (false)) as c (remote)
       cross join (values (true), (false)) as d (liked)`,
    );
    expect(rows).toHaveLength(7 * 6 * 6 * 16);
    for (const row of rows) {
      const facts: CardFacts = {
        matchedSkills: SKILLS.slice(0, row.matched).map(({ id }) => id),
        newSkills: areas.slice(0, row.areas),
        sharedInterests: interests.slice(0, row.shared),
        sameSchool: row.school,
        sameCity: row.city,
      };
      const expected = rankScore(facts, { isRemote: row.remote, likedYou: row.liked });
      expect(row).toEqual({ ...row, score: expected });
    }
  });

  it('would notice if one of the numbers changed', () => {
    expect(rankScore({ ...noFacts, sameCity: true })).toBe(RANK.sameCity);
    expect(new Set(Object.values(RANK)).size).toBe(Object.values(RANK).length - 1);
  });
});

type Flags = Record<'school' | 'city' | 'remote' | 'liked', boolean>;

const CITIES = ['Porto', 'porto', 'Montréal', 'MONTRÉAL', 'New  York', 'new york', 'Oslo'];
const SCHOOLS = [null, null, 'McGill University', 'mcgill  university', 'NTNU', 'ntnu'];
const DAY = 24 * 60 * 60 * 1000;

/** People and projects around one real person, with every reason there is to show or hide a card. */
function randomWorld(me: Person, seed: number): Store {
  const dice = new Dice(seed);
  const store = emptyStore();
  const skills = SKILLS.map(({ id }) => id);
  const interests = INTERESTS.map(({ id }) => id);
  let minutes = 0;
  // Every row gets a time of its own, because the two may order a real tie differently.
  const earlier = () => new Date(Date.now() - 2 * DAY - (minutes += 7) * 60_000).toISOString();
  const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString();

  const addPerson = (id: string, intent: Intent) =>
    store.profiles.push({
      id,
      name: `Person ${store.profiles.length}`,
      photoUrl: null,
      bio: 'Hi',
      school: dice.pick(SCHOOLS),
      city: dice.pick(CITIES),
      skills: dice.some(skills, 1, 7),
      interests: dice.some(interests, 1, 7),
      hoursPerWeek: 5,
      githubUrl: null,
      portfolioUrls: [],
      intent,
      onboardingStep: null,
      createdAt: earlier(),
    });

  addPerson(me.id, 'both');
  for (let i = 0; i < 24; i++) {
    const id = randomUUID();
    strangers.push(id);
    store.users.push({ id, email: `${id}@example.com`, password: '', isSample: false });
    addPerson(id, dice.pick(['has_project', 'looking', 'looking', 'both']));
    if (dice.chance(0.1)) store.profiles.at(-1)!.onboardingStep = 'intent';
  }
  const others = store.profiles.slice(1);
  const finished = others.filter((row) => row.onboardingStep === null);

  for (let i = 0; i < 16; i++) {
    const isRemote = dice.chance(0.3);
    const owner = i < 3 ? me.id : dice.pick(finished).id;
    const createdAt = earlier();
    const project = {
      id: randomUUID(),
      ownerId: owner,
      title: `Project ${i}`,
      pitch: 'One line.',
      description: '',
      coverUrl: null,
      stage: 'idea' as const,
      status:
        i < 3 || dice.chance(0.8) ? ('open' as const) : dice.pick(['paused', 'closed'] as const),
      isRemote,
      city: isRemote ? null : dice.pick(CITIES),
      school: dice.pick(SCHOOLS),
      links: [],
      roles: dice.some(skills, 2, 6).map((skill) => ({
        id: randomUUID(),
        skill,
        spots: dice.chance(0.7) ? 1 : 2,
      })),
      createdAt,
    };
    store.projects.push(project);
    store.members.push({
      projectId: project.id,
      personId: owner,
      roleId: null,
      joinedAt: createdAt,
    });
    // Some roles are filled, some half filled, and now and then I am on the team myself.
    const team = dice
      .some([...finished.map(({ id }) => id), me.id], 0, 6)
      .filter((id) => id !== owner);
    project.roles.slice(0, dice.chance(0.2) ? 6 : 2).forEach((role, index) => {
      const personId = team[index];
      if (personId) {
        store.members.push({
          projectId: project.id,
          personId,
          roleId: role.id,
          joinedAt: createdAt,
        });
      }
    });
  }

  const swipe = (actorId: string, targetId: string, projectId: string | null, days: number) =>
    store.swipes.push({
      actorId,
      targetId,
      projectId,
      direction: dice.chance(0.6) ? 'like' : 'pass',
      createdAt: daysAgo(days),
    });
  const mine = store.projects.slice(0, 3);
  for (const { id } of finished) {
    for (const projectId of [null, ...mine.map((row) => row.id)]) {
      if (dice.chance(0.3)) swipe(id, me.id, projectId, 3);
      if (dice.chance(0.25)) swipe(me.id, id, projectId, dice.pick([1, 29, 31, 90]));
    }
  }
  for (const project of store.projects.slice(3)) {
    if (dice.chance(0.3)) swipe(project.ownerId, me.id, project.id, 3);
    if (dice.chance(0.25)) swipe(me.id, project.ownerId, project.id, dice.pick([1, 29, 31, 90]));
  }
  for (const { id } of dice.some(finished, 2, 4)) {
    const people: [string, string] = id < me.id ? [id, me.id] : [me.id, id];
    const projectId = dice.roll() < 0.5 ? null : mine[0]!.id;
    const endedAt = dice.chance(0.5) ? daysAgo(1) : null;
    store.matches.push({ id: randomUUID(), people, projectId, createdAt: daysAgo(2), endedAt });
  }
  const [byMe, byThem] = dice.some(finished, 2, 2);
  store.blocks.push({ blockerId: me.id, blockedId: byMe!.id, createdAt: daysAgo(1) });
  store.blocks.push({ blockerId: byThem!.id, blockedId: me.id, createdAt: daysAgo(1) });
  return store;
}

describe('the deck', () => {
  it.each([1, 2, 3, 4, 5, 6])(
    'has the same cards in the same order, for the same reasons, as in the demo (%i)',
    async (seed) => {
      const me = await join('viewer', { intent: 'both' });
      const store = randomWorld(me, seed);
      await loadStore(store);
      const demo = new DemoBackend({ store, now: Date.now, newId: randomUUID });
      const world = store.profiles.map((row) => ({ ...me, id: row.id }));

      const contexts: DeckContext[] = [
        { mode: 'looking' },
        ...store.projects
          .slice(0, 3)
          .map(({ id }): DeckContext => ({ mode: 'hiring', projectId: id })),
      ];
      const sizes: number[] = [];
      for (const context of contexts) {
        const expected = demo.deck(me.id, context);
        sizes.push(expected.length);
        expect(await deckOf(me, world, context)).toEqual(expected);
      }
      // Enough cards to say something about their order, and few enough to see them all.
      expect(Math.max(...sizes)).toBeLessThan(30);
      expect(sizes[0]).toBeGreaterThan(5);
      expect(sizes[1]! + sizes[2]! + sizes[3]!).toBeGreaterThan(15);
    },
  );

  it('stops at the 30 best', async () => {
    const owner = await join('owner', { intent: 'has_project' });
    const project = await owner.api.projects.create(arm);
    const store = emptyStore();
    for (let i = 0; i < 34; i++) {
      const id = randomUUID();
      strangers.push(id);
      store.users.push({ id, email: `${id}@example.com`, password: '', isSample: false });
      store.profiles.push({
        id,
        name: `Person ${i}`,
        photoUrl: null,
        bio: 'Hi',
        school: null,
        city: 'Oslo',
        // The first four have nothing the project needs.
        skills: i < 4 ? ['music'] : ['cad', 'firmware'],
        interests: ['art'],
        hoursPerWeek: 5,
        githubUrl: null,
        portfolioUrls: [],
        intent: 'looking',
        onboardingStep: null,
        createdAt: new Date(Date.now() - i * 60_000).toISOString(),
      });
    }
    await loadStore(store);
    const cards = await owner.api.deck.cards({ mode: 'hiring', projectId: project.id });
    expect(cards).toHaveLength(30);
    const best = store.profiles.slice(4).map(({ id }) => id);
    const shown = cards.map((card) => card.kind === 'person' && card.person.id);
    // Other tests may have a perfect fit in there too, but never anyone from the first four.
    expect(shown.filter((id) => store.profiles.slice(0, 4).some((row) => row.id === id))).toEqual(
      [],
    );
    expect(shown.filter((id) => id && best.includes(id)).length).toBeGreaterThan(20);
  });

  it('brings a passed card back after exactly as many days as the app says', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    await ana.api.deck.swipe({ targetId: ben.id, projectId: null, direction: 'pass' });
    const age = (days: number) =>
      sql(
        `update swipes set created_at = now() - make_interval(days => $2)
         where actor_id = $1 and target_id = $3`,
        [ana.id, days, ben.id],
      );
    await age(PASS_RETURNS_AFTER_DAYS - 1);
    expect(await deckOf(ana, [ben])).toEqual([]);
    await age(PASS_RETURNS_AFTER_DAYS);
    expect(await deckOf(ana, [ben])).toHaveLength(1);
  });
});
