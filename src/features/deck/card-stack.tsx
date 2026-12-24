import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  GestureDetector,
  useExclusiveGestures,
  usePanGesture,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { AppText } from '@/components/app-text';
import { cardKey } from '@/domain/cards';
import type { DeckCard, SwipeDirection } from '@/domain/types';
import { colors, MAX_WIDTH, motion, space } from '@/theme';

import { describeCard } from './card-content';
import { SwipeCard } from './swipe-card';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
/** How far a slow drag has to go, as a share of the screen. */
const FAR_ENOUGH = 0.25;
/** A flick counts even when it is short. */
const FLICK_SPEED = 650;

export interface CardStackHandle {
  /** Sends the top card off as if it had been swiped. */
  swipe: (direction: SwipeDirection) => void;
}

interface CardStackProps {
  cards: DeckCard[];
  onSwipe: (card: DeckCard, direction: SwipeDirection) => void;
  onOpen: (card: DeckCard) => void;
  /** The card that was just undone and the side it left from, so it comes back the same way. */
  returning?: { key: string; from: SwipeDirection } | null;
  ref?: Ref<CardStackHandle>;
}

/** Shows the top card and the edge of the next one. */
export function CardStack({ cards, onSwipe, onOpen, returning, ref }: CardStackProps) {
  const top = useRef<CardStackHandle>(null);
  useImperativeHandle(ref, () => ({ swipe: (direction) => top.current?.swipe(direction) }));

  return (
    <View style={styles.stack}>
      {cards
        .slice(0, 2)
        .map((card, index) => {
          const key = cardKey(card);
          return (
            <StackedCard
              key={key}
              ref={index === 0 ? top : undefined}
              card={card}
              isTop={index === 0}
              returnsFrom={returning?.key === key ? returning.from : null}
              onSwipe={(direction) => onSwipe(card, direction)}
              onOpen={() => onOpen(card)}
            />
          );
        })
        .reverse()}
    </View>
  );
}

interface StackedCardProps {
  card: DeckCard;
  isTop: boolean;
  returnsFrom: SwipeDirection | null;
  onSwipe: (direction: SwipeDirection) => void;
  onOpen: () => void;
  ref?: Ref<CardStackHandle>;
}

function StackedCard({ card, isTop, returnsFrom, onSwipe, onOpen, ref }: StackedCardProps) {
  const width = Math.min(useWindowDimensions().width, MAX_WIDTH);
  const reducedMotion = useReducedMotion();
  const offScreen = width * 1.4;
  const startX = returnsFrom && !reducedMotion ? (returnsFrom === 'like' ? 1 : -1) * offScreen : 0;

  const x = useSharedValue(startX);
  const y = useSharedValue(0);
  const opacity = useSharedValue(1);
  /** 0 while it waits underneath, 1 on top. */
  const lift = useSharedValue(isTop ? 1 : 0);
  const isLeaving = useSharedValue(false);

  useEffect(() => {
    lift.set(withTiming(isTop ? 1 : 0, { duration: motion.fast, easing: EASE_OUT }));
  }, [isTop, lift]);
  useEffect(() => {
    if (startX !== 0) x.set(withSpring(0, { duration: 420, dampingRatio: 0.9 }));
    // Only when the card first comes back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const leave = (direction: SwipeDirection, velocity: number) => {
    'worklet';
    if (isLeaving.get()) return;
    isLeaving.set(true);
    const done = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(onSwipe, direction);
    };
    if (reducedMotion) {
      opacity.set(withTiming(0, { duration: motion.press }, done));
      return;
    }
    const side = direction === 'like' ? 1 : -1;
    const duration = Math.abs(velocity) > FLICK_SPEED ? 180 : 260;
    x.set(withTiming(side * offScreen, { duration, easing: EASE_OUT }, done));
  };

  useImperativeHandle(ref, () => ({ swipe: (direction) => leave(direction, 0) }));

  const pan = usePanGesture({
    enabled: isTop,
    // Vertical drags stay with the text on the card, so long cards can still be scrolled.
    activeOffsetX: [-12, 12],
    failOffsetY: [-14, 14],
    onUpdate: (event) => {
      'worklet';
      if (isLeaving.get()) return;
      x.set(event.translationX);
      y.set(event.translationY * 0.25);
    },
    onDeactivate: (event) => {
      'worklet';
      const { translationX, velocityX } = event;
      const isFlick = Math.abs(velocityX) > FLICK_SPEED && translationX * velocityX > 0;
      if (Math.abs(translationX) > width * FAR_ENOUGH || isFlick) {
        leave(translationX > 0 ? 'like' : 'pass', velocityX);
        return;
      }
      const spring = { duration: 380, dampingRatio: 0.82 };
      x.set(withSpring(0, { ...spring, velocity: velocityX }));
      y.set(withSpring(0, spring));
    },
  });

  const tap = useTapGesture({
    enabled: isTop,
    maxDistance: 10,
    onDeactivate: (event) => {
      'worklet';
      if (!event.canceled && !isLeaving.get()) scheduleOnRN(onOpen);
    },
  });
  const gesture = useExclusiveGestures(pan, tap);

  const cardStyle = useAnimatedStyle(() => {
    const tilt = interpolate(x.get(), [-width, width], [-9, 9]) + (1 - lift.get()) * 1.4;
    return {
      opacity: opacity.get(),
      transform: [
        { translateX: x.get() },
        { translateY: y.get() + (1 - lift.get()) * 5 },
        { rotate: `${tilt}deg` },
        { scale: 0.975 + lift.get() * 0.025 },
      ],
    };
  });
  const likeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(x.get(), [20, width * FAR_ENOUGH], [0, 1], 'clamp'),
  }));
  const passStyle = useAnimatedStyle(() => ({
    opacity: interpolate(x.get(), [-width * FAR_ENOUGH, -20], [1, 0], 'clamp'),
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        style={[styles.card, cardStyle]}
        accessible={isTop}
        aria-hidden={!isTop}
        accessibilityRole="button"
        accessibilityLabel={describeCard(card)}
        accessibilityHint="Opens the details"
        accessibilityActions={[
          { name: 'activate', label: 'Open details' },
          { name: 'like', label: 'Like' },
          { name: 'pass', label: 'Pass' },
        ]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === 'like') leave('like', 0);
          else if (nativeEvent.actionName === 'pass') leave('pass', 0);
          else onOpen();
        }}
        testID={isTop ? 'top-card' : undefined}
      >
        <SwipeCard card={card} />
        <Animated.View style={[styles.verdict, styles.like, likeStyle]} aria-hidden>
          <AppText variant="heading" tone="onBoard" heading={false}>
            Like
          </AppText>
        </Animated.View>
        <Animated.View style={[styles.verdict, styles.pass, passStyle]} aria-hidden>
          <AppText variant="heading" heading={false}>
            Pass
          </AppText>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  stack: { flex: 1 },
  card: { ...StyleSheet.absoluteFill },
  verdict: {
    position: 'absolute',
    top: space.xxl,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: 4,
    pointerEvents: 'none',
  },
  like: { left: space.lg, backgroundColor: colors.board },
  pass: { right: space.lg, backgroundColor: colors.rubber },
});
