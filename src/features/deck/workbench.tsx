import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';

import { colors, space } from '@/theme';

const GRID = 32;

/** Old knife marks. Only a few, and always in the same places. */
const CUTS = 'M34 96L118 74M52 118L96 108M268 58L334 88M296 470L352 442M22 560L74 584';

/** A cutting mat on the bench. Only ever behind the deck. */
export function Workbench() {
  const id = `mat-${useId().replaceAll(':', '')}`;
  return (
    <View style={styles.mat} aria-hidden pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={id} patternUnits="userSpaceOnUse" width={GRID} height={GRID}>
            <Path d={`M${GRID} 0H0V${GRID}`} stroke={colors.line} strokeWidth={1} fill="none" />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} opacity={0.55} />
        <Path d={CUTS} stroke={colors.lineStrong} strokeWidth={1} opacity={0.35} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  mat: {
    ...StyleSheet.absoluteFill,
    margin: space.sm,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 4,
    backgroundColor: colors.well,
  },
});
