import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors, radius, space, TOUCH_TARGET } from '@/theme';

import { AppText, type TextTone } from './app-text';
import { Icon, type IconName } from './icon';

/**
 * - `primary`: the one thing this screen is for.
 * - `secondary`: a real alternative beside it.
 * - `plain`: a quiet way out, or an action inside a list.
 * - `danger`: cannot be undone.
 */
type ButtonVariant = 'primary' | 'secondary' | 'plain' | 'danger';

const LOOKS: Record<
  ButtonVariant,
  { fill: string; pressed: string; border: string; tone: TextTone }
> = {
  primary: {
    fill: colors.board,
    pressed: colors.boardPressed,
    border: 'transparent',
    tone: 'onBoard',
  },
  secondary: {
    fill: 'transparent',
    pressed: colors.panelPressed,
    border: colors.lineStrong,
    tone: 'text',
  },
  plain: {
    fill: 'transparent',
    pressed: colors.panelPressed,
    border: 'transparent',
    tone: 'lit',
  },
  danger: {
    fill: colors.dangerFill,
    pressed: colors.dangerFillPressed,
    border: 'transparent',
    tone: 'onBoard',
  },
};

const ICON_COLORS: Partial<Record<TextTone, string>> = {
  onBoard: colors.onBoard,
  text: colors.text,
  lit: colors.lit,
};

interface ButtonProps {
  /** Says what happens, such as "Save changes". */
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  /** In place of an icon, for the logo of another company. */
  logo?: ReactNode;
  /** Keeps the label, shows that it is working and ignores more taps. */
  loading?: boolean;
  disabled?: boolean;
  /** For when the label alone is not enough out of context. */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  logo,
  loading = false,
  disabled = false,
  accessibilityLabel = label,
  style,
  testID,
}: ButtonProps) {
  const look = LOOKS[variant];
  const iconColor = ICON_COLORS[look.tone];
  const isOff = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      // The aria props work on phones too. Browsers ignore accessibilityState.
      aria-disabled={isOff}
      aria-busy={loading}
      disabled={isOff}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: pressed ? look.pressed : look.fill, borderColor: look.border },
        disabled && styles.disabled,
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={iconColor} /> : null}
      {loading ? null : logo}
      {icon && !loading ? <Icon name={icon} size={20} color={iconColor} /> : null}
      <AppText variant="strong" tone={look.tone} style={styles.label}>
        {label}
      </AppText>
    </Pressable>
  );
}

interface IconButtonProps {
  icon: IconName;
  /** Read out by screen readers. The button has no visible text. */
  label: string;
  onPress: () => void;
  color?: string;
  disabled?: boolean;
  /** A small number on the corner, such as waiting invites. */
  badge?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function IconButton({
  icon,
  label,
  onPress,
  color = colors.text,
  disabled = false,
  badge = 0,
  style,
  testID,
}: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge > 0 ? `${label}, ${badge}` : label}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.iconButton,
        pressed && { backgroundColor: colors.panelPressed },
        disabled && styles.disabled,
        style,
      ]}
    >
      <Icon name={icon} color={color} />
      {badge > 0 ? <CountBadge count={badge} style={styles.badge} /> : null}
    </Pressable>
  );
}

/** Unread messages and waiting invites. */
export function CountBadge({ count, style }: { count: number; style?: StyleProp<ViewStyle> }) {
  if (count < 1) return null;
  return (
    <View style={[styles.count, style]} aria-hidden>
      <AppText variant="smallStrong" tone="ink" style={styles.countText}>
        {count > 99 ? '99+' : count}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.control,
    borderWidth: 1,
  },
  label: { textAlign: 'center', flexShrink: 1 },
  disabled: { opacity: 0.45 },
  iconButton: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
  },
  badge: { position: 'absolute', top: 2, right: 0 },
  count: {
    minWidth: 20,
    minHeight: 20,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.round,
    backgroundColor: colors.lit,
  },
  countText: { fontVariant: ['tabular-nums'] },
});
