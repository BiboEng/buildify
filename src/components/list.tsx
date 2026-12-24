import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, space } from '@/theme';

import { AppText, type TextTone } from './app-text';
import { Icon, type IconName } from './icon';

interface SectionProps {
  title?: string;
  /** Sits on the title line, for one small action such as "Edit". */
  action?: ReactNode;
  children: ReactNode;
  /** Off when the rows inside go edge to edge. */
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** A titled part of a screen, separated from the next one by a line and not by a box. */
export function Section({ title, action, children, padded = true, style }: SectionProps) {
  return (
    <View style={[styles.section, style]}>
      {title ? (
        <View style={styles.sectionTitle}>
          <AppText variant="heading" style={styles.fill}>
            {title}
          </AppText>
          {action}
        </View>
      ) : null}
      <View style={padded ? styles.sectionBody : undefined}>{children}</View>
    </View>
  );
}

interface ListRowProps {
  title: string;
  titleTone?: TextTone;
  detail?: string;
  detailLines?: number;
  /** A photo, cover or icon. */
  left?: ReactNode;
  icon?: IconName;
  /** A time, count or status. */
  right?: ReactNode;
  onPress?: () => void;
  /** Off for rows that act on the spot instead of opening another screen. */
  opensScreen?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  children?: ReactNode;
  testID?: string;
}

/** A full-width row with a line under it, like the lists in GitHub's app. */
export function ListRow({
  title,
  titleTone = 'text',
  detail,
  detailLines = 1,
  left,
  icon,
  right,
  onPress,
  opensScreen = true,
  accessibilityLabel,
  accessibilityHint,
  children,
  testID,
}: ListRowProps) {
  const iconColor = titleTone === 'danger' ? colors.danger : colors.quiet;
  const content = (
    <>
      {left ?? (icon ? <Icon name={icon} color={iconColor} /> : null)}
      <View style={styles.rowText}>
        <AppText variant="strong" tone={titleTone} numberOfLines={2}>
          {title}
        </AppText>
        {detail ? (
          <AppText variant="small" tone="quiet" numberOfLines={detailLines}>
            {detail}
          </AppText>
        ) : null}
        {children}
      </View>
      {right}
      {onPress && opensScreen ? (
        <Icon name="chevron-right" size={18} color={colors.lineStrong} />
      ) : null}
    </>
  );

  if (!onPress) {
    return (
      <View style={styles.row} testID={testID}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [title, detail].filter(Boolean).join(', ')}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      {content}
    </Pressable>
  );
}

/** One fact with its icon, such as a city or hours a week. */
export function Fact({ icon, children }: { icon: IconName; children: string }) {
  return (
    <View style={styles.fact}>
      <Icon name={icon} size={18} color={colors.quiet} />
      <AppText variant="small" tone="quiet" style={styles.shrink}>
        {children}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  section: {
    paddingVertical: space.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  sectionTitle: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
  },
  sectionBody: { paddingHorizontal: space.lg },
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  rowPressed: { backgroundColor: colors.panelPressed },
  rowText: { flex: 1, gap: 2 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: space.sm, maxWidth: '100%' },
});
