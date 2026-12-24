import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { colors } from '@/theme';

/** An open toolbox with nothing in it: the matches screen before your first match. */
export function EmptyToolbox({ width = 220 }: { width?: number }) {
  return (
    <View aria-hidden>
      <Svg width={width} height={(width * 168) / 240} viewBox="0 0 240 168">
        {/* Lid, standing open */}
        <Path
          d="M92 18V11A7 7 0 0 1 99 4H141A7 7 0 0 1 148 11V18"
          stroke={colors.steelShade}
          strokeWidth={6}
          fill="none"
        />
        <Path d="M38 16H202L214 72H26Z" fill={colors.boardPressed} />
        <Path d="M48 24H192L200 64H40Z" fill={colors.litDark} />
        {/* Dark inside */}
        <Path d="M26 72H214L224 94H16Z" fill={colors.well} />
        {/* Front, with both latches hanging open */}
        <Rect x={12} y={92} width={216} height={68} rx={5} fill={colors.board} />
        <Rect x={12} y={92} width={216} height={5} rx={2} fill={colors.litShade} />
        <Path d="M12 128H228" stroke={colors.boardPressed} strokeWidth={2} />
        {[50, 174].map((x) => (
          <Rect key={x} x={x} y={88} width={16} height={26} rx={2} fill={colors.steel} />
        ))}
        {[50, 174].map((x) => (
          <Rect key={x} x={x + 4} y={104} width={8} height={5} rx={1} fill={colors.steelShade} />
        ))}
        <Rect x={22} y={160} width={18} height={6} rx={2} fill={colors.rubber} />
        <Rect x={200} y={160} width={18} height={6} rx={2} fill={colors.rubber} />
      </Svg>
    </View>
  );
}
