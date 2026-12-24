import { useRef, useState } from 'react';

import { cardKey } from '@/domain/cards';
import { errorCode } from '@/domain/errors';
import type { DeckCard, DeckContext, SwipeDirection } from '@/domain/types';
import { useDeck, useSwipe, useUndoSwipe } from '@/queries/deck';

interface LastSwipe {
  card: DeckCard;
  direction: SwipeDirection;
}

export interface NewMatch {
  card: DeckCard;
  chatId: string;
}

/** Everything that happens to one deck while someone swipes through it. */
export function useSwiping(context: DeckContext, { enabled }: { enabled: boolean }) {
  const deck = useDeck(context, { enabled });
  const swipe = useSwipe(context);
  const undo = useUndoSwipe(context);

  const [last, setLast] = useState<LastSwipe | null>(null);
  const [returning, setReturning] = useState<{ key: string; from: SwipeDirection } | null>(null);
  const [error, setError] = useState<unknown>(null);
  // Two quick likes can both match. The second waits for its turn.
  const [matches, setMatches] = useState<NewMatch[]>([]);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const swipes = useRef(0);

  const cards = deck.data;

  const swipeCard = async (card: DeckCard, direction: SwipeDirection) => {
    const isLastCard = cards?.length === 1;
    const swipeNumber = ++swipes.current;
    setError(null);
    setLast(null);
    if (isLastCard) setIsLoadingMore(true);
    try {
      const { match } = await swipe.mutateAsync({ card, direction });
      if (match) setMatches((waiting) => [...waiting, { card, chatId: match.chatId }]);
      // Only the very last swipe can be taken back, and not once it has matched.
      else if (swipeNumber === swipes.current) setLast({ card, direction });
      // A deck holds a limited number of cards, so there can be more.
      if (isLastCard) await deck.refetch();
    } catch (reason) {
      if (errorCode(reason) === 'not_found') {
        // The card stays away. After a pass that is what they wanted, so only a like needs a word.
        if (direction === 'like') setError(reason);
        if (isLastCard) await deck.refetch();
      } else {
        setReturning({ key: cardKey(card), from: direction });
        setError(reason);
      }
    } finally {
      if (isLastCard) setIsLoadingMore(false);
    }
  };

  const undoLast = async () => {
    if (!last || undo.isPending) return;
    setError(null);
    setReturning({ key: cardKey(last.card), from: last.direction });
    try {
      await undo.mutateAsync(last.card);
      setLast(null);
    } catch (reason) {
      setError(reason);
      if (errorCode(reason) === 'cannot_undo') setLast(null);
    }
  };

  const checkAgain = async () => {
    setError(null);
    const { data, error: reason } = await deck.refetch();
    // Without any cards the error takes the place of the deck. Otherwise it is shown on top.
    if (data) setError(reason);
  };

  return {
    cards,
    /** There is nothing to show yet, but there may be in a moment. */
    isLoading: enabled && (deck.isPending || (cards?.length === 0 && isLoadingMore)),
    isChecking: deck.isFetching,
    loadError: cards ? null : deck.error,
    checkAgain,
    swipeCard,
    /** Something went wrong with a swipe or an undo. */
    error,
    dismissError: () => setError(null),
    canUndo: last !== null && !isLoadingMore,
    isUndoing: undo.isPending,
    undoLast,
    returning,
    match: matches[0] ?? null,
    nextMatch: () => setMatches((waiting) => waiting.slice(1)),
    dropMatches: () => setMatches([]),
  };
}
