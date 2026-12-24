import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, space } from '@/theme';

interface LabelStripProps {
  kind: 'project' | 'person';
  style?: StyleProp<ViewStyle>;
}

/** Embossed tape from a label maker. Only ever says whether a card is a project or a person. */
export function LabelStrip({ kind, style }: LabelStripProps) {
  const isProject = kind === 'project';
  return (
    <View
      style={[styles.strip, { backgroundColor: isProject ? colors.board : colors.rubber }, style]}
    >
      <AppText variant="smallStrong" tone="onBoard" style={styles.text}>
        {isProject ? 'Project' : 'Person'}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    alignSelf: 'flex-start',
    paddingHorizontal: space.md,
    paddingVertical: 3,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.28)',
    borderBottomColor: 'rgba(0, 0, 0, 0.35)',
  },
  text: {
    letterSpacing: 1.6,
    textShadowColor: 'rgba(255, 255, 255, 0.45)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 1.5,
  },
});
