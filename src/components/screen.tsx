import { HeaderHeightContext } from 'expo-router/react-navigation';
import { use, type ReactElement, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
  type RefreshControlProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useIsOnline } from '@/providers/connection';
import { colors, space } from '@/theme';

import { AppText } from './app-text';
import { Icon } from './icon';

/** Sits above the content, so what has already loaded can still be read. */
export function OfflineBar() {
  const isOnline = useIsOnline();
  if (isOnline) return null;
  return (
    <View style={styles.offline} accessibilityLiveRegion="polite" role="status">
      <Icon name="warning" size={18} color={colors.ink} />
      <AppText variant="smallStrong" tone="ink" style={styles.fill}>
        You&apos;re offline. Changes won&apos;t save until you&apos;re back.
      </AppText>
    </View>
  );
}

interface ScreenProps {
  children: ReactNode;
  /** Off when the content scrolls itself, such as a chat or a long list. */
  scrolls?: boolean;
  /** Stays above the keyboard and the home indicator, for the screen's main button. */
  footer?: ReactNode;
  /** On when there is no header above, so content does not run under the clock. */
  safeTop?: boolean;
  /** Off inside tabs, where the tab bar already keeps clear of the home indicator. */
  safeBottom?: boolean;
  refreshControl?: ReactElement<RefreshControlProps>;
  contentStyle?: StyleProp<ViewStyle>;
}

/** The frame every screen shares: background, scrolling, keyboard, safe areas and offline bar. */
export function Screen({
  children,
  scrolls = true,
  footer,
  safeTop = false,
  safeBottom = true,
  refreshControl,
  contentStyle,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  const headerHeight = use(HeaderHeightContext) ?? 0;
  const bottom = safeBottom ? insets.bottom : 0;

  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
      style={[styles.screen, safeTop && { paddingTop: insets.top }]}
    >
      <OfflineBar />
      {scrolls ? (
        <ScrollView
          style={styles.fill}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: (footer ? 0 : bottom) + space.xl },
            contentStyle,
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          refreshControl={refreshControl}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.fill, { paddingBottom: footer ? 0 : bottom }, contentStyle]}>
          {children}
        </View>
      )}
      {footer ? (
        <View style={[styles.footer, { paddingBottom: bottom + space.md }]}>{footer}</View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bench },
  fill: { flex: 1 },
  content: { flexGrow: 1 },
  footer: {
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.bench,
  },
  offline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    backgroundColor: colors.amber,
  },
});
