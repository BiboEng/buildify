import { useRouter } from 'expo-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, IconButton } from '@/components/button';
import { InlineError, LoadingView } from '@/components/states';
import type { DeckCard, MyProfile } from '@/domain/types';
import { useIsOnline } from '@/providers/connection';
import { colors, space } from '@/theme';

import { Bench, BenchCard } from './bench';
import { CardStack, type CardStackHandle } from './card-stack';
import { deckContext, hiringState, type DeckOption } from './deck-choice';
import { DeckHeader } from './deck-header';
import { HiringStopped, LoadFailed, NoMorePeople, NoMoreProjects } from './deck-messages';
import { useShowMatch } from './match/match-moments';
import { matchedPerson, matchWords } from './match/match-words';
import { useOfferNotifications } from './use-offer-notifications';
import { useSwiping } from './use-swiping';

interface DeckProps {
  me: MyProfile;
  option: DeckOption;
  /** Set when there is another deck to switch to. */
  onSwitch: (() => void) | undefined;
  /** Set for someone who also has a project of their own to find people for. */
  onFindPeople: (() => void) | undefined;
}

/** One deck. Mounted again for every other one, so nothing of the last deck leaks into it. */
export function Deck({ me, option, onSwitch, onFindPeople }: DeckProps) {
  const router = useRouter();
  const isOnline = useIsOnline();
  const stack = useRef<CardStackHandle>(null);

  const project = option.kind === 'hiring' ? option.project : null;
  const state = project ? hiringState(project) : 'hiring';
  const showMatch = useShowMatch();
  const offerNotifications = useOfferNotifications();
  const swiping = useSwiping(deckContext(option), {
    enabled: state === 'hiring',
    onLiked: () => void offerNotifications(),
    onMatch: (card, chatId) =>
      showMatch({
        key: chatId,
        me,
        them: matchedPerson(card),
        ...matchWords(me, card, project?.title ?? null),
        openLabel: 'Send a message',
        closeLabel: 'Keep swiping',
        path: `/chat/${chatId}`,
      }),
  });
  const { cards, loadError, isLoading, isChecking, checkAgain } = swiping;

  // Nothing could be loaded without a connection, so try again as soon as there is one.
  const hasFailed = loadError !== null;
  useEffect(() => {
    if (isOnline && hasFailed) void checkAgain();
    // Only when the connection changes. A failed retry must not start another one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  const open = (card: DeckCard) => {
    if (card.kind === 'project') return router.push(`/project/${card.project.id}`);
    router.push({
      pathname: '/person/[personId]',
      params: { personId: card.person.id, projectId: card.projectId ?? undefined },
    });
  };

  const end = { isChecking, onCheckAgain: () => void checkAgain() };
  const isSwiping = state === 'hiring' && !loadError && (isLoading || cards?.length !== 0);
  let content: ReactNode;
  if (project && state !== 'hiring') {
    content = <HiringStopped project={project} state={state} />;
  } else if (loadError) {
    content = <LoadFailed error={loadError} isTrying={isChecking} onRetry={end.onCheckAgain} />;
  } else if (!isSwiping) {
    content = project ? (
      <NoMorePeople project={project} {...end} />
    ) : (
      <NoMoreProjects me={me} onFindPeople={onFindPeople} {...end} />
    );
  } else if (isLoading || !cards) {
    content = (
      <BenchCard>
        <LoadingView label="Loading the deck" />
      </BenchCard>
    );
  } else {
    content = (
      <CardStack
        ref={stack}
        cards={cards}
        returning={swiping.returning}
        onSwipe={(card, direction) => void swiping.swipeCard(card, direction)}
        onOpen={open}
      />
    );
  }

  return (
    <Bench
      header={
        <DeckHeader
          option={option}
          onSwitch={onSwitch}
          onUndo={swiping.canUndo && state === 'hiring' ? () => void swiping.undoLast() : undefined}
          isUndoing={swiping.isUndoing}
        />
      }
      buttons={
        isSwiping ? (
          <View style={styles.buttons}>
            <Button
              label="Pass"
              icon="close"
              variant="secondary"
              style={styles.button}
              disabled={isLoading}
              onPress={() => stack.current?.swipe('pass')}
            />
            <Button
              label="Like"
              icon="check"
              style={styles.button}
              disabled={isLoading}
              onPress={() => stack.current?.swipe('like')}
            />
          </View>
        ) : null
      }
    >
      {content}
      {swiping.error ? (
        <View style={styles.error}>
          <View style={styles.errorText}>
            <InlineError error={swiping.error} />
          </View>
          <IconButton icon="close" label="Close this message" onPress={swiping.dismissError} />
        </View>
      ) : null}
    </Bench>
  );
}

const styles = StyleSheet.create({
  buttons: {
    flexDirection: 'row',
    gap: space.md,
    paddingHorizontal: space.sm,
    paddingVertical: space.md,
  },
  button: { flex: 1 },
  /** On top of the picture, so the card does not change size. */
  error: {
    position: 'absolute',
    top: space.lg,
    left: space.lg,
    right: space.lg,
    flexDirection: 'row',
    backgroundColor: colors.panel,
    boxShadow: '0 3px 8px rgba(0, 0, 0, 0.4)',
  },
  errorText: { flex: 1 },
});
