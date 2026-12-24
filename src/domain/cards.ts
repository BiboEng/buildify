import type { DeckCard, SwipeTarget } from './types';

/** The same person can be in the deck twice, for two different projects. */
export function cardKey(card: DeckCard): string {
  return card.kind === 'project'
    ? `project:${card.project.id}`
    : `person:${card.person.id}:${card.projectId ?? 'none'}`;
}

/** Who a swipe on this card is about. Swiping on a project is a swipe on its owner. */
export function cardTarget(card: DeckCard): SwipeTarget {
  return card.kind === 'project'
    ? { targetId: card.project.ownerId, projectId: card.project.id }
    : { targetId: card.person.id, projectId: card.projectId };
}
