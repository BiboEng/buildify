import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, radius, space, type TypeName } from '@/theme';

interface StickyNoteProps {
  /** Something a person wrote, such as a pitch or a bio. Never text from the app itself. */
  children: string;
  variant?: TypeName;
  numberOfLines?: number;
  /** Degrees. Notes are never stuck on perfectly straight. */
  tilt?: number;
  style?: StyleProp<ViewStyle>;
}

export function StickyNote({
  children,
  variant = 'body',
  numberOfLines,
  tilt = -0.8,
  style,
}: StickyNoteProps) {
  return (
    <View style={[styles.note, { transform: [{ rotate: `${tilt}deg` }] }, style]}>
      <AppText variant={variant} tone="ink" numberOfLines={numberOfLines}>
        {children}
      </AppText>
      <View style={styles.fold} aria-hidden />
    </View>
  );
}

const FOLD = 14;

const styles = StyleSheet.create({
  note: {
    paddingTop: space.md,
    paddingBottom: space.md,
    paddingHorizontal: space.md,
    borderRadius: radius.paper,
    borderBottomRightRadius: FOLD,
    backgroundColor: colors.sticky,
    boxShadow: '0 2px 3px rgba(0, 0, 0, 0.3)',
  },
  /** The corner that has started to lift. */
  fold: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: FOLD,
    height: FOLD,
    borderTopLeftRadius: 4,
    borderBottomRightRadius: FOLD,
    backgroundColor: colors.stickyFold,
  },
});
