import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { colors, MAX_WIDTH, motion, space } from '@/theme';

const HEIGHT = 32;
const BLADE = 16;
const CASE_WIDTH = 38;
const TICKS_PER_STEP = 8;

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

/** Short marks along the blade, a longer one half way, and a full line at every step. */
function marks(unit: number, steps: number): string {
  return Array.from({ length: steps * TICKS_PER_STEP }, (_, index) => {
    const position = index + 1;
    const x = (position * unit) / TICKS_PER_STEP;
    const isStep = position % TICKS_PER_STEP === 0;
    const isHalf = position % (TICKS_PER_STEP / 2) === 0;
    return `M${x} ${HEIGHT - BLADE}v${isStep ? BLADE : isHalf ? 8 : 5}`;
  }).join('');
}

interface TapeMeasureProps {
  /** Counted from 1. */
  step: number;
  steps: number;
}

/**
 * How far you are, measured along the line under the header. The blade is always there in full.
 * The case slides over it with a piece of plain background behind it, so nothing is laid out again.
 */
export function TapeMeasure({ step, steps }: TapeMeasureProps) {
  const [width, setWidth] = useState(Math.min(useWindowDimensions().width, MAX_WIDTH));
  const reducedMotion = useReducedMotion();
  const unit = (width - CASE_WIDTH - space.lg) / steps;
  const target = step * unit;
  const x = useSharedValue(target);

  useEffect(() => {
    x.set(
      reducedMotion ? target : withTiming(target, { duration: motion.sheet, easing: EASE_OUT }),
    );
  }, [target, reducedMotion, x]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <View
      style={styles.tape}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      aria-hidden
    >
      <Svg width={width} height={HEIGHT}>
        <Rect y={HEIGHT - BLADE} width={width} height={BLADE} fill={colors.enamel} />
        <Path d={marks(unit, steps)} stroke={colors.ink} strokeWidth={1.2} />
      </Svg>
      {Array.from({ length: steps }, (_, index) => (
        <AppText
          key={index}
          variant="tab"
          tone="ink"
          allowFontScaling={false}
          style={[styles.number, { left: (index + 1) * unit - 13 }]}
        >
          {index + 1}
        </AppText>
      ))}
      <Animated.View style={[styles.ahead, slide]}>
        <Svg width={CASE_WIDTH} height={HEIGHT} viewBox={`0 0 ${CASE_WIDTH} ${HEIGHT}`}>
          <Rect x={9} width={14} height={7} rx={2} fill={colors.rubber} />
          <Rect y={3} width={CASE_WIDTH} height={HEIGHT - 3} rx={7} fill={colors.board} />
          <Rect y={HEIGHT - BLADE - 2} width={6} height={BLADE + 2} fill={colors.rubber} />
          <Circle cx={21} cy={17} r={9} fill={colors.boardPressed} />
          <Circle cx={21} cy={17} r={3} fill={colors.enamel} />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  tape: {
    height: HEIGHT + 1,
    overflow: 'hidden',
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  /** Printed on the tape, so it does not grow with the text. The words above say the same. */
  number: {
    position: 'absolute',
    bottom: 0,
    width: 10,
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
  },
  ahead: { ...StyleSheet.absoluteFill, backgroundColor: colors.bench },
});
