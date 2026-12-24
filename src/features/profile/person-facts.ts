import { peopleFacts, projectFacts } from '@/domain/ranking';
import type { MyProject, PersonCard, Profile } from '@/domain/types';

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
