import { cardReasons } from '@/domain/ranking';
import type { DeckCard, DirectChat, PersonSummary } from '@/domain/types';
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
  title: string;
  /** The project, or that neither of you has one yet. */
  matchedOn: string;
  /** The strongest real reason, or null when there is none. */
  reason: string | null;
}

const matchedOn = (project: string | null | undefined) =>
  project ? `You matched on ${project}.` : 'You are both looking for something to build.';

/** `hiringFor` is the title of the project you were finding people for, if any. */
export function matchWords(
  me: PersonSummary,
  card: DeckCard,
  hiringFor: string | null,
): MatchWords {
  return {
    title: `${me.name} and ${matchedPerson(card).name}`,
    matchedOn: matchedOn(card.kind === 'project' ? card.project.title : hiringFor),
    reason: reasonFor(card),
  };
}

const NAMES_SHOWN = 3;

/** "Ana", "Ana and Ben", "Ana, Ben and Cy" or "Ana, Ben, Cy and 2 more" */
function listNames(names: string[]): string {
  const rest = names.length - NAMES_SHOWN;
  const parts = rest > 0 ? [...names.slice(0, NAMES_SHOWN), `${rest} more`] : names;
  const last = parts.at(-1) ?? '';
  return parts.length < 2 ? last : `${parts.slice(0, -1).join(', ')} and ${last}`;
}

/** For matches that happened while you were away. Several of them share one moment. */
export function missedWords(me: PersonSummary, matches: DirectChat[]): MatchWords {
  const [first] = matches;
  if (first && matches.length === 1) {
    return {
      title: `${me.name} and ${first.person.name}`,
      matchedOn: matchedOn(first.project?.title),
      reason: `${firstNameOf(first.person)} liked you back.`,
    };
  }
  return {
    title: `You have ${matches.length} new matches`,
    matchedOn: `${listNames(matches.map(({ person }) => firstNameOf(person)))} liked you back.`,
    reason: null,
  };
}
