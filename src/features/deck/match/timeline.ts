import { Easing, interpolate } from 'react-native-reanimated';

/**
 * When each part of the match moment happens, in milliseconds. It all runs off one clock, from 0 to
 * `motion.match`, so skipping is only a matter of moving the clock to the end.
 */
export const MOMENT = {
  board: [0, 200],
  /** Each photo's own ring lights up, and the trace runs on from there. */
  start: [180, 280],
  traces: [240, 880],
  solder: [880, 1060],
  /** The LED comes on, lights the board, and the phone taps. An LED does not fade in. */
  light: 1080,
  words: [1120, 1360],
  buttons: [1260, 1500],
} as const;

const EASE_OUT = Easing.bezierFn(0.23, 1, 0.32, 1);
const EASE_IN_OUT = Easing.bezierFn(0.65, 0, 0.35, 1);

/** How far one part of the moment is at this time, from 0 to 1. */
export function progressAt(
  time: number,
  [from, to]: readonly [number, number],
  easing: 'out' | 'in-out' = 'out',
): number {
  'worklet';
  const linear = interpolate(time, [from, to], [0, 1], 'clamp');
  return easing === 'out' ? EASE_OUT(linear) : EASE_IN_OUT(linear);
}
