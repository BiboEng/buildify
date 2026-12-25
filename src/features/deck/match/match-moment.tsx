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
import type { PersonSummary } from '@/domain/types';
import { colors, MAX_WIDTH, motion, space } from '@/theme';

import { Circuit } from './circuit';
import { MOMENT, progressAt } from './timeline';

function tap() {
  // Not every device can, and the light says the same thing.
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

export interface MatchNews {
  /** The same match is never shown twice in a row under one key. */
  key: string;
  me: PersonSummary;
  them: PersonSummary;
  title: string;
  matchedOn: string;
  /** The strongest real reason, or null when there is none. */
  reason: string | null;
  openLabel: string;
  closeLabel: string;
}

interface MatchMomentProps {
  /** Null when there is no match to show. */
  news: MatchNews | null;
  onOpen: () => void;
  onClose: () => void;
}

/** The board takes about half of the screen, within what its parts need. */
const MIN_BOARD = 290;
const MAX_BOARD = 460;

/** The one big moment in the app. */
export function MatchMoment({ news, onOpen, onClose }: MatchMomentProps) {
  return (
    <Modal
      visible={news !== null}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      {news ? <Moment key={news.key} news={news} onOpen={onOpen} onClose={onClose} /> : null}
    </Modal>
  );
}

function Moment({ news, onOpen, onClose }: MatchMomentProps & { news: MatchNews }) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const screen = useWindowDimensions();
  const width = Math.min(screen.width, MAX_WIDTH);
  const boardHeight = Math.min(MAX_BOARD, Math.max(MIN_BOARD, screen.height * 0.5));
  const [isDone, setIsDone] = useState(reducedMotion);
  const time = useSharedValue(reducedMotion ? motion.match : 0);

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
            me={news.me}
            them={news.them}
            time={time}
            width={width}
            height={boardHeight}
            topInset={insets.top}
          />
          <Animated.View style={[styles.words, words]}>
            <AppText variant="title" style={styles.centered}>
              {news.title}
            </AppText>
            <AppText style={styles.centered}>{news.matchedOn}</AppText>
            {news.reason ? (
              <AppText variant="strong" tone="lit" style={styles.centered}>
                {news.reason}
              </AppText>
            ) : null}
          </Animated.View>
        </ScrollView>
        <Animated.View style={[styles.buttons, buttons]}>
          <Button label={news.openLabel} icon="chat" onPress={onOpen} />
          <Button label={news.closeLabel} variant="secondary" onPress={onClose} />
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
