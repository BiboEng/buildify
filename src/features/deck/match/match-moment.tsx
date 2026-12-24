import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import type { DeckCard, PersonSummary } from '@/domain/types';
import { colors, MAX_WIDTH, motion, space } from '@/theme';

import { Circuit } from './circuit';
import { matchedPerson, matchWords } from './match-words';
import { MOMENT, progressAt } from './timeline';

function tap() {
  // Not every device can, and the light says the same thing.
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

interface MatchMomentProps {
  me: PersonSummary;
  /** The card that matched, or null when there is no match to show. */
  match: { card: DeckCard; chatId: string } | null;
  /** The title of the project they were finding people for, if any. */
  hiringFor: string | null;
  onMessage: (chatId: string) => void;
  onKeepSwiping: () => void;
}

/** The board takes about half of the screen, within what its parts need. */
const MIN_BOARD = 290;
const MAX_BOARD = 460;

/** The one big moment in the app. */
export function MatchMoment({ me, match, hiringFor, onMessage, onKeepSwiping }: MatchMomentProps) {
  return (
    <Modal
      visible={match !== null}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onKeepSwiping}
    >
      {match ? (
        <Moment
          key={match.chatId}
          me={me}
          card={match.card}
          hiringFor={hiringFor}
          onMessage={() => onMessage(match.chatId)}
          onKeepSwiping={onKeepSwiping}
        />
      ) : null}
    </Modal>
  );
}

interface MomentProps {
  me: PersonSummary;
  card: DeckCard;
  hiringFor: string | null;
  onMessage: () => void;
  onKeepSwiping: () => void;
}

function Moment({ me, card, hiringFor, onMessage, onKeepSwiping }: MomentProps) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const screen = useWindowDimensions();
  const width = Math.min(screen.width, MAX_WIDTH);
  const boardHeight = Math.min(MAX_BOARD, Math.max(MIN_BOARD, screen.height * 0.5));
  const [isDone, setIsDone] = useState(reducedMotion);
  const time = useSharedValue(reducedMotion ? motion.match : 0);

  const them = matchedPerson(card);
  const { matchedOn, reason } = matchWords(card, hiringFor);

  useEffect(() => {
    if (reducedMotion) return;
    time.set(
      withTiming(motion.match, { duration: motion.match, easing: Easing.linear }, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(setIsDone, true);
      }),
    );
  }, [reducedMotion, time]);

  useAnimatedReaction(
    () => time.get() >= MOMENT.light,
    (isOn, wasOn) => {
      if (isOn && !wasOn) scheduleOnRN(tap);
    },
  );

  const skip = () => {
    time.set(motion.match);
    setIsDone(true);
  };

  const words = useAnimatedStyle(() => {
    const shown = progressAt(time.get(), MOMENT.words);
    return { opacity: shown, transform: [{ translateY: (1 - shown) * 10 }] };
  });
  const buttons = useAnimatedStyle(() => ({ opacity: progressAt(time.get(), MOMENT.buttons) }));

  return (
    <View style={styles.dark} accessibilityViewIsModal testID="match-moment">
      <View style={[styles.content, { paddingBottom: insets.bottom + space.lg }]}>
        <ScrollView contentContainerStyle={styles.scene} bounces={false}>
          <Circuit
            me={me}
            them={them}
            time={time}
            width={width}
            height={boardHeight}
            topInset={insets.top}
          />
          <Animated.View style={[styles.words, words]}>
            <AppText variant="title" style={styles.centered}>
              {`${me.name} and ${them.name}`}
            </AppText>
            <AppText style={styles.centered}>{matchedOn}</AppText>
            {reason ? (
              <AppText variant="strong" tone="lit" style={styles.centered}>
                {reason}
              </AppText>
            ) : null}
          </Animated.View>
        </ScrollView>
        <Animated.View style={[styles.buttons, buttons]}>
          <Button label="Send a message" icon="chat" onPress={onMessage} />
          <Button label="Keep swiping" variant="secondary" onPress={onKeepSwiping} />
        </Animated.View>
      </View>
      {isDone ? null : (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={skip}
          aria-hidden
          testID="skip-moment"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  dark: { flex: 1, backgroundColor: colors.rubber },
  content: { flex: 1, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  scene: { flexGrow: 1 },
  words: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingVertical: space.lg,
  },
  centered: { textAlign: 'center' },
  buttons: { gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.sm },
});
