import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Tool } from '@/components/tools/tool';
import type { ToolId } from '@/domain/skills';
import { motion } from '@/theme';

/** Not every device can, and the tool in its place says the same thing. */
const feelLanding = () => {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
};

interface HungToolProps {
  id: ToolId;
  size: number;
  /** How long the empty outline is shown first, so it is clear what fills it. */
  delay?: number;
}

/** Someone just joined: their tool drops onto its peg and swings until it hangs still. */
export function HungTool({ id, size, delay = motion.sheet }: HungToolProps) {
  const isStill = useReducedMotion();
  const drop = useSharedValue(isStill ? 1 : 0);
  const swing = useSharedValue(0);

  useEffect(() => {
    if (isStill) return;
    const fall = { duration: motion.fast, easing: Easing.in(Easing.quad) };
    drop.set(
      withDelay(
        delay,
        withTiming(1, fall, (hasLanded) => {
          if (!hasLanded) return;
          swing.set(
            withSequence(
              withTiming(9, { duration: motion.press, easing: Easing.out(Easing.quad) }),
              withSpring(0, { stiffness: 140, damping: 5, mass: 0.7 }),
            ),
          );
          scheduleOnRN(feelLanding);
        }),
      ),
    );
  }, [delay, drop, isStill, swing]);

  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, drop.get() * 4),
    transform: [{ translateY: (drop.get() - 1) * size * 0.65 }, { rotate: `${swing.get()}deg` }],
  }));

  return (
    <View>
      <Tool id={id} state="missing" size={size} />
      <Animated.View style={[styles.tool, style]}>
        <Tool id={id} state="hung" size={size} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  /** Turns around the peg, which is at the top. */
  tool: { ...StyleSheet.absoluteFill, transformOrigin: 'top' },
});
