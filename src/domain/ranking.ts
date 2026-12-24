import { skillArea, type InterestId, type SkillId } from './skills';
import type { CardFacts, DeckCard, Profile, Project } from './types';

/**
 * How cards are ordered. `supabase/migrations` has the same numbers in SQL, where the real
 * ranking happens. The demo uses this copy, and a database test checks that they agree.
 *
 * One matched skill always outweighs school and city together, and school outweighs city.
 */
export const RANK = {
  matchedSkill: 100,
  newSkillArea: 40,
  maxNewSkillAreas: 3,
  sharedInterest: 25,
  maxSharedInterests: 3,
  sameSchool: 30,
  sameCity: 15,
  /** Moves people who already liked you up, without always putting them first and giving it away. */
  likedYou: 150,
} as const;

/** Passed cards can come back after this many days. */
export const PASS_RETURNS_AFTER_DAYS = 30;

function samePlace(a: string | null, b: string | null): boolean {
  const clean = (value: string | null) => (value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  return clean(a) !== '' && clean(a) === clean(b);
}

/** Skills with at least one spot left. */
export function openSkills(project: Pick<Project, 'roles'>): SkillId[] {
  return project.roles.filter((role) => role.filled < role.spots).map((role) => role.skill);
}

/** The facts are the same whichever of the two is looking at the card. */
export function projectFacts(
  person: Pick<Profile, 'skills' | 'school' | 'city'>,
  project: Pick<Project, 'roles' | 'school' | 'city' | 'isRemote'>,
): CardFacts {
  return {
    matchedSkills: openSkills(project).filter((skill) => person.skills.includes(skill)),
    newSkills: [],
    sharedInterests: [],
    sameSchool: samePlace(person.school, project.school),
    sameCity: !project.isRemote && samePlace(person.city, project.city),
  };
}

export function peopleFacts(
  me: Pick<Profile, 'skills' | 'interests' | 'school' | 'city'>,
  them: Pick<Profile, 'skills' | 'interests' | 'school' | 'city'>,
): CardFacts {
  const myAreas = new Set(me.skills.map((skill) => skillArea(skill).id));
  return {
    matchedSkills: [],
    newSkills: them.skills.filter((skill) => !myAreas.has(skillArea(skill).id)),
    sharedInterests: them.interests.filter((interest: InterestId) =>
      me.interests.includes(interest),
    ),
    sameSchool: samePlace(me.school, them.school),
    sameCity: samePlace(me.city, them.city),
  };
}

export function rankScore(
  facts: CardFacts,
  { isRemote = false, likedYou = false }: { isRemote?: boolean; likedYou?: boolean } = {},
): number {
  const newAreas = new Set(facts.newSkills.map((skill) => skillArea(skill).id)).size;
  return (
    facts.matchedSkills.length * RANK.matchedSkill +
    Math.min(newAreas, RANK.maxNewSkillAreas) * RANK.newSkillArea +
    Math.min(facts.sharedInterests.length, RANK.maxSharedInterests) * RANK.sharedInterest +
    (facts.sameSchool ? RANK.sameSchool : 0) +
    // A remote project is as close as one in your own city.
    (facts.sameCity || isRemote ? RANK.sameCity : 0) +
    (likedYou ? RANK.likedYou : 0)
  );
}

function count(amount: number, one: string, many: string): string {
  return `${amount} ${amount === 1 ? one : many}`;
}

/**
 * The reasons shown on a card, strongest first. Returns nothing when there is no real reason,
 * and the card then leaves that line out.
 */
export function cardReasons(card: DeckCard): string[] {
  const { matchedSkills, newSkills, sharedInterests, sameSchool, sameCity } = card.facts;
  const reasons: string[] = [];

  if (matchedSkills.length > 0) {
    reasons.push(
      card.kind === 'project'
        ? `Needs ${matchedSkills.length} of your skills`
        : `Has ${count(matchedSkills.length, 'skill', 'skills')} you need`,
    );
  }
  if (newSkills.length > 0) {
    reasons.push(`Has ${count(newSkills.length, 'skill', 'skills')} you don't`);
  }
  if (sharedInterests.length > 0) {
    reasons.push(count(sharedInterests.length, 'shared interest', 'shared interests'));
  }
  if (sameSchool) reasons.push('Same school');
  if (sameCity) reasons.push('Same city');

  return reasons;
}
