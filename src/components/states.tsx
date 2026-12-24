import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { errorCopy } from '@/domain/errors';
import { colors, space } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { Icon } from './icon';

/** Shown only while there is nothing to show yet. Refreshing keeps what is on screen. */
export function LoadingView({ label = 'Loading' }: { label?: string }) {
  return (
    <View
      style={styles.center}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
    >
      <ActivityIndicator size="large" color={colors.lit} />
    </View>
  );
}

interface EmptyViewProps {
  /** What is not here yet. */
  title: string;
  /** What to do about it. */
  detail: string;
  art?: ReactNode;
  action?: { label: string; onPress: () => void };
}

export function EmptyView({ title, detail, art, action }: EmptyViewProps) {
  return (
    <View style={styles.center}>
      {art}
      <View style={styles.words}>
        <AppText variant="heading" style={styles.centered}>
          {title}
        </AppText>
        <AppText tone="quiet" style={styles.centered}>
          {detail}
        </AppText>
      </View>
      {action ? <Button label={action.label} onPress={action.onPress} /> : null}
    </View>
  );
}

/** Replaces a screen that could not load at all. */
export function ErrorView({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { title, detail } = errorCopy(error);
  return (
    <EmptyView
      title={title}
      detail={detail}
      art={<Icon name="warning" size={40} color={colors.amber} />}
      action={onRetry ? { label: 'Try again', onPress: onRetry } : undefined}
    />
  );
}

/** For an action that failed while the rest of the screen still works. */
export function InlineError({ error }: { error: unknown }) {
  if (!error) return null;
  const { title, detail } = errorCopy(error);
  return (
    <View style={styles.inline} accessibilityLiveRegion="assertive" accessibilityRole="alert">
      <Icon name="warning" size={20} color={colors.danger} />
      <View style={styles.fill}>
        <AppText variant="strong">{title}</AppText>
        <AppText variant="small" tone="quiet">
          {detail}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xl,
    padding: space.xxl,
  },
  words: { gap: space.xs, maxWidth: 320 },
  centered: { textAlign: 'center' },
  inline: {
    flexDirection: 'row',
    gap: space.md,
    padding: space.md,
    borderLeftWidth: 3,
    borderLeftColor: colors.danger,
    backgroundColor: colors.panel,
  },
});
