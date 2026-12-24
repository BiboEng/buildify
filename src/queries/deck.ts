import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/api';
import { cardKey, cardTarget } from '@/domain/cards';
import { errorCode } from '@/domain/errors';
import type { DeckCard, DeckContext, SwipeDirection } from '@/domain/types';

import { keys } from './keys';

/** The deck keeps its order while you swipe. It only reloads when it runs out or you ask. */
export function useDeck(context: DeckContext, { enabled = true } = {}) {
  return useQuery({
    queryKey: keys.deck(context),
    queryFn: () => api.deck.cards(context),
    staleTime: Infinity,
    enabled,
  });
}

/**
 * Swipes and undos are sent one after the other, in the order they were made. Otherwise a quick
 * second swipe could overtake the first, and "undo my last swipe" would mean the wrong one.
 */
const inOrder = { id: 'swipes' };

function without(cards: DeckCard[] | undefined, card: DeckCard): DeckCard[] {
  return (cards ?? []).filter((item) => cardKey(item) !== cardKey(card));
}

/**
 * Takes the card off the deck straight away, and puts it back on top if the swipe fails. Not when
 * the person or project is gone: that card would fail every time and block the ones under it.
 */
export function useSwipe(context: DeckContext) {
  const client = useQueryClient();
  const deckKey = keys.deck(context);
  return useMutation({
    scope: inOrder,
    mutationFn: ({ card, direction }: { card: DeckCard; direction: SwipeDirection }) =>
      api.deck.swipe({ ...cardTarget(card), direction }),
    onMutate: ({ card }) => {
      client.setQueryData<DeckCard[]>(deckKey, (cards) => without(cards, card));
    },
    onError: (error, { card }) => {
      if (errorCode(error) === 'not_found') return;
      client.setQueryData<DeckCard[]>(deckKey, (cards) => [card, ...without(cards, card)]);
    },
    onSuccess: ({ match }) => {
      if (match) void client.invalidateQueries({ queryKey: keys.chats });
    },
  });
}

/** Puts the last card back on top. */
export function useUndoSwipe(context: DeckContext) {
  const client = useQueryClient();
  return useMutation({
    scope: inOrder,
    mutationFn: (card: DeckCard) => api.deck.undo(cardTarget(card)),
    onSuccess: (_result, card) => {
      client.setQueryData<DeckCard[]>(keys.deck(context), (cards) => [
        card,
        ...without(cards, card),
      ]);
    },
  });
}
