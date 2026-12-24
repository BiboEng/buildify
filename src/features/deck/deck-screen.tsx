import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { ErrorView, LoadingView } from '@/components/states';
import type { DeckContext } from '@/domain/types';
import { useDeck, useSwipe } from '@/queries/deck';
import { colors, space } from '@/theme';

import { CardStack, type CardStackHandle } from './card-stack';
import { Workbench } from './workbench';

const LOOKING: DeckContext = { mode: 'looking' };

export function DeckScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const deck = useDeck(LOOKING);
  const swipe = useSwipe(LOOKING);
  const stack = useRef<CardStackHandle>(null);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <AppText variant="title">Find a project</AppText>
      </View>
      <View style={styles.bench}>
        <Workbench />
        {deck.data ? (
          <CardStack
            ref={stack}
            cards={deck.data}
            onSwipe={(card, direction) => swipe.mutate({ card, direction })}
            onOpen={(card) =>
              card.kind === 'project'
                ? router.push(`/project/${card.project.id}`)
                : router.push(`/person/${card.person.id}`)
            }
          />
        ) : deck.isError ? (
          <ErrorView error={deck.error} onRetry={() => void deck.refetch()} />
        ) : (
          <LoadingView label="Loading the deck" />
        )}
      </View>
      <View style={styles.buttons}>
        <Button
          label="Pass"
          icon="close"
          variant="secondary"
          style={styles.button}
          onPress={() => stack.current?.swipe('pass')}
        />
        <Button
          label="Like"
          icon="check"
          style={styles.button}
          onPress={() => stack.current?.swipe('like')}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bench },
  header: { paddingHorizontal: space.lg, paddingVertical: space.sm },
  bench: { flex: 1, paddingHorizontal: space.xl, paddingTop: 30, paddingBottom: space.xl },
  buttons: {
    flexDirection: 'row',
    gap: space.md,
    paddingHorizontal: space.sm,
    paddingVertical: space.md,
  },
  button: { flex: 1 },
});
