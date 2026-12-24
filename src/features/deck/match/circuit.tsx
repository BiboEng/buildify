import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { Avatar } from '@/components/photo';
import type { PersonSummary } from '@/domain/types';
import { colors } from '@/theme';

import { MOMENT, progressAt } from './timeline';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Drawn on a grid this wide and scaled to the screen. The height depends on the screen. */
const WIDTH = 390;
const CENTER = WIDTH / 2;
const PHOTO = { x: 88, y: 124, size: 108, ring: 61 };
const LED = { legs: [CENTER - 10, CENTER + 10], pads: 142 };
const TRACE = 8;
/** How dark the board is until the LED lights it. */
const DIM = 0.5;

type Points = readonly (readonly [x: number, y: number])[];

const mirrored = (points: Points): Points => points.map(([x, y]) => [WIDTH - x, y] as const);
const pathOf = (points: Points) => `M${points.map((point) => point.join(' ')).join('L')}`;

/** Every segment is horizontal or vertical, so the length is only a sum. */
function lengthOf(points: Points): number {
  return points.slice(1).reduce((total, [x, y], index) => {
    const [fromX, fromY] = points[index] ?? [x, y];
    return total + Math.abs(x - fromX) + Math.abs(y - fromY);
  }, 0);
}

/** From the side of a photo to one leg of the LED. */
const TO_LED: Points = [
  [PHOTO.x + PHOTO.ring, PHOTO.y],
  [166, PHOTO.y],
  [166, LED.pads],
  [CENTER - 10, LED.pads],
];
const LED_PATHS = [pathOf(TO_LED), pathOf(mirrored(TO_LED))];

/** From the bottom of a photo, around, and to one half of the joint. A taller board gets more. */
function routeToJoint(height: number) {
  const start = PHOTO.y + PHOTO.ring;
  const joint = height - 48;
  const bend = start + 24;
  const turn = bend + (joint - bend) * 0.55;
  const points: Points = [
    [PHOTO.x, start],
    [PHOTO.x, bend],
    [44, bend],
    [44, turn],
    [130, turn],
    [130, joint],
    [CENTER - 24, joint],
  ];
  return { joint, length: lengthOf(points), paths: [pathOf(points), pathOf(mirrored(points))] };
}

/** Other traces on the board that have nothing to do with these two, so they stay dark. */
function otherTraces(top: number, height: number) {
  const routes: Points[] = [
    [
      [22, top],
      [22, 34],
      [46, 34],
    ],
    [
      [128, top],
      [128, 26],
    ],
    [
      [0, 170],
      [16, 170],
      [16, 196],
    ],
    [
      [86, height],
      [86, height - 26],
      [58, height - 26],
    ],
  ];
  const both = [...routes, ...routes.map(mirrored)];
  return { paths: both.map(pathOf), vias: both.map((points) => points.at(-1) ?? [0, 0]) };
}

const LENS = 'M173 94V64A22 22 0 0 1 217 64V94Z';
/** Brighter towards the middle, in one flat step. */
const CORE = 'M179 94V65A16 16 0 0 1 211 65V94Z';
/** The two metal parts you can see inside a clear LED. */
const INSIDE = 'M184 94V69H190V94ZM196 94V74L191 63H207V94Z';
const RAYS = 'M165 56L154 53M176 40L169 31M195 33V21M214 40L221 31M225 56L236 53';

function Led({ isOn }: { isOn: boolean }) {
  return (
    <>
      {LED.legs.map((x) => (
        <G key={x}>
          <Circle cx={x} cy={LED.pads} r={8.5} fill={colors.enamel} />
          <Circle cx={x} cy={LED.pads} r={5.5} fill={colors.steel} />
          <Path d={`M${x} 100V${LED.pads}`} stroke={colors.steel} strokeWidth={3.5} />
        </G>
      ))}
      <Path d={LENS} fill={isOn ? colors.lit : colors.steelShade} />
      {isOn ? <Path d={CORE} fill={colors.onBoard} opacity={0.4} /> : null}
      <Path d={INSIDE} fill={isOn ? colors.onBoard : colors.steel} />
      <Path
        d="M180 62A15 15 0 0 1 189 50"
        stroke={colors.onBoard}
        strokeWidth={3}
        strokeLinecap="round"
        fill="none"
      />
      <Rect
        x={166}
        y={92}
        width={58}
        height={10}
        rx={2.5}
        fill={isOn ? colors.lit : colors.steelShade}
      />
    </>
  );
}

const rings = [PHOTO.x, WIDTH - PHOTO.x];

function Rings({ color }: { color: string }) {
  return rings.map((x) => (
    <Circle
      key={x}
      cx={x}
      cy={PHOTO.y}
      r={PHOTO.ring - 3}
      stroke={color}
      strokeWidth={6}
      fill="none"
    />
  ));
}

function RunningTrace({
  d,
  length,
  time,
}: {
  d: string;
  length: number;
  time: SharedValue<number>;
}) {
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: length * (1 - progressAt(time.get(), MOMENT.traces, 'in-out')),
  }));
  return (
    <AnimatedPath
      d={d}
      animatedProps={animatedProps}
      stroke={colors.lit}
      strokeWidth={TRACE}
      strokeLinejoin="round"
      strokeDasharray={[length, length]}
      fill="none"
    />
  );
}

interface CircuitProps {
  me: PersonSummary;
  them: PersonSummary;
  /** Milliseconds since the moment started. */
  time: SharedValue<number>;
  width: number;
  height: number;
  /** The board runs on under the clock, and everything on it stays clear of it. */
  topInset: number;
}

/**
 * The circuit runs from both photos through the LED. It is open in one place, the two half pads in
 * the middle, so the LED can only come on once solder joins the two sides.
 */
export function Circuit({ me, them, time, width, height, topInset }: CircuitProps) {
  const scale = width / WIDTH;
  const top = -topInset / scale;
  const bottom = height / scale;
  const size = { width, height: height + topInset };
  const viewBox = `0 ${top} ${WIDTH} ${bottom - top}`;
  const { joint, length, paths } = routeToJoint(bottom);
  const others = otherTraces(top, bottom);

  const board = useAnimatedStyle(() => ({ opacity: progressAt(time.get(), MOMENT.board) }));
  const dim = useAnimatedStyle(() => ({ opacity: time.get() >= MOMENT.light ? 0 : DIM }));
  const started = useAnimatedStyle(() => ({ opacity: progressAt(time.get(), MOMENT.start) }));
  const solder = useAnimatedStyle(() => {
    const melted = progressAt(time.get(), MOMENT.solder);
    return { opacity: Math.min(1, melted * 4), transform: [{ scale: 0.4 + melted * 0.6 }] };
  });
  const light = useAnimatedStyle(() => ({ opacity: time.get() >= MOMENT.light ? 1 : 0 }));

  const place = (x: number, y: number, across: number) => ({
    position: 'absolute' as const,
    left: (x - across / 2) * scale,
    top: (y - across / 2) * scale + topInset,
    width: across * scale,
    height: across * scale,
  });

  return (
    <Animated.View style={[size, board]} aria-hidden>
      <Svg {...size} viewBox={viewBox}>
        <Rect y={top} width={WIDTH} height={bottom - top} fill={colors.litDark} />
        <Path d={`M0 ${bottom - 1}H${WIDTH}`} stroke={colors.boardPressed} strokeWidth={2} />
        <G stroke={colors.boardPressed} strokeWidth={3} strokeLinejoin="round" fill="none">
          {others.paths.map((d) => (
            <Path key={d} d={d} />
          ))}
          {others.vias.map(([x, y]) => (
            <Circle key={`${x} ${y}`} cx={x} cy={y} r={5} fill={colors.rubber} />
          ))}
        </G>
        <G stroke={colors.boardPressed} strokeWidth={TRACE} strokeLinejoin="round" fill="none">
          {[...paths, ...LED_PATHS].map((d) => (
            <Path key={d} d={d} />
          ))}
        </G>
        <Rings color={colors.boardPressed} />
        <G fill={colors.enamel}>
          <Path d={`M${CENTER - 3.5} ${joint - 22}a22 22 0 0 0 0 44Z`} />
          <Path d={`M${CENTER + 3.5} ${joint - 22}a22 22 0 0 1 0 44Z`} />
        </G>
        <Led isOn={false} />
      </Svg>

      {[me, them].map((person, index) => (
        <View key={person.id} style={place(rings[index] ?? 0, PHOTO.y, PHOTO.size)}>
          <Avatar person={person} size={PHOTO.size * scale} />
        </View>
      ))}
      <Animated.View style={[StyleSheet.absoluteFill, styles.dark, dim]} />

      <Animated.View style={[StyleSheet.absoluteFill, started]}>
        <Svg {...size} viewBox={viewBox}>
          <Rings color={colors.lit} />
          {paths.map((d) => (
            <RunningTrace key={d} d={d} length={length} time={time} />
          ))}
        </Svg>
      </Animated.View>

      <Animated.View style={[place(CENTER, joint, 60), solder]}>
        <Svg width="100%" height="100%" viewBox="-30 -30 60 60">
          <Path
            d="M-20 1C-20.6 -7 -13 -14.6 -3 -15.4C8 -16.2 19 -9.6 20 -1C20.8 7 12 14.6 2 15.4C-8.6 16 -19.4 10 -20 1Z"
            fill={colors.steelShade}
          />
          <Path
            d="M-18 -0.6C-18.4 -7.2 -11.6 -13 -3.2 -13.6C6 -14.2 15.4 -9 16.2 -2.4C16.8 3.8 9.6 9.8 1 10.4C-8 11 -17.6 6.4 -18 -0.6Z"
            fill={colors.steel}
          />
          <Path
            d="M-12.4 -3.4C-11.4 -6.8 -7.4 -9.4 -2.8 -9.8"
            stroke={colors.onBoard}
            strokeWidth={4}
            strokeLinecap="round"
            fill="none"
          />
          <Circle cx={3.6} cy={-9} r={1.8} fill={colors.onBoard} />
        </Svg>
      </Animated.View>

      <Animated.View style={[StyleSheet.absoluteFill, light]}>
        <Svg {...size} viewBox={viewBox}>
          {LED_PATHS.map((d) => (
            <Path
              key={d}
              d={d}
              stroke={colors.lit}
              strokeWidth={TRACE}
              strokeLinejoin="round"
              fill="none"
            />
          ))}
          <Led isOn />
          <Path d={RAYS} stroke={colors.lit} strokeWidth={4} strokeLinecap="round" />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dark: { backgroundColor: colors.rubber },
});
