import type { BoardSlot } from '@/components/tools/shadow-board';
import { peopleFacts, projectFacts } from '@/domain/ranking';
import type { MyProject, PersonCard, Profile } from '@/domain/types';
import { cardSlots } from '@/features/deck/card-content';

/**
 * Why someone is worth a look, worked out the same way as on their card, so the tools that were
 * green in the deck are still green on their profile. Null when there is nothing to compare: it is
 * you, or one of you only came with a project of their own.
 */
export function asCard(
  me: Profile,
  person: Profile,
  project: MyProject | undefined,
): PersonCard | null {
  if (person.id === me.id) return null;
  if (project) {
    return {
      kind: 'person',
      person,
      projectId: project.id,
      facts: projectFacts(person, project),
    };
  }
  if (me.intent === 'has_project' || person.intent === 'has_project') return null;
  return { kind: 'person', person, projectId: null, facts: peopleFacts(me, person) };
}

/** Someone's own tools. The words for screen readers say why a tool is green. */
export function profileSlots(person: Profile, card: PersonCard | null): BoardSlot[] {
  if (!card) {
    return person.skills.map((skill) => ({ key: skill, skill, state: 'hung', spoken: '' }));
  }
  const why = card.projectId ? 'your project needs it' : "you don't have it";
  return cardSlots(card).map((slot) => ({ ...slot, spoken: slot.state === 'lit' ? why : '' }));
}
