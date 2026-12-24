import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors } from '@/theme';

const WIDTH = 116;
const HEIGHT = 30;

/** Both short ends are torn, so they are uneven rather than a regular zigzag. */
const TORN_STRIP =
  'M3 0L0 4.5L3.4 8L0.8 12.6L4 17L1 21.4L3.6 25L1.4 30H113.6L116 26.2L112.8 22.4L115.4 17.8' +
  'L112.2 13.8L115.6 9.4L112.6 5.4L114.8 0Z';

/** Holds the swipe card to the bench. Used nowhere else. */
export function Tape({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style} aria-hidden pointerEvents="none">
      <Svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
        <Path d={TORN_STRIP} fill={colors.tape} opacity={0.94} />
        <Path d="M5 9.5H111M4 20.5H112" stroke={colors.paper} strokeWidth={1} opacity={0.35} />
      </Svg>
    </View>
  );
}
