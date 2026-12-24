import { cardReasons } from '@/domain/ranking';
import type { DeckCard, PersonSummary } from '@/domain/types';
import { firstNameOf } from '@/features/teams/names';

export function matchedPerson(card: DeckCard): PersonSummary {
  return card.kind === 'project' ? card.project.owner : card.person;
}

/** On a card the reason sits next to a name or a title. Here it has to say who or what it is about. */
function reasonFor(card: DeckCard): string | null {
  const [reason] = cardReasons(card);
  if (!reason) return null;
  const name = firstNameOf(matchedPerson(card));
  return `${reason.replace(/^Has /, `${name} has `).replace(/^Needs /, 'It needs ')}.`;
}

interface MatchWords {
  /** The project, or that neither of you has one yet. */
  matchedOn: string;
  /** The strongest real reason, or null when there is none. */
  reason: string | null;
}

/** `hiringFor` is the title of the project you were finding people for, if any. */
export function matchWords(card: DeckCard, hiringFor: string | null): MatchWords {
  const project = card.kind === 'project' ? card.project.title : hiringFor;
  return {
    matchedOn: project
      ? `You matched on ${project}.`
      : 'You are both looking for something to build.',
    reason: reasonFor(card),
  };
}
