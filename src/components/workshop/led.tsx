import { View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/app-text';
import { STATUS_LABELS } from '@/domain/labels';
import type { ProjectStatus } from '@/domain/types';
import { colors, space } from '@/theme';

export type LedState = 'on' | 'standby' | 'off';

const LAMP: Record<LedState, string> = {
  on: colors.lit,
  standby: colors.amber,
  off: colors.line,
};

/** A status light, always next to words that say the same thing. */
export function Led({
  state,
  size = 12,
  style,
}: {
  state: LedState;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      aria-hidden
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 2,
          borderColor: colors.well,
          backgroundColor: LAMP[state],
        },
        style,
      ]}
    />
  );
}

const STATUS_LAMP: Record<ProjectStatus, LedState> = {
  open: 'on',
  paused: 'standby',
  closed: 'off',
};

/** Whether a project is looking for people. A full team counts as a light that is off. */
export function ProjectStatusLight({
  status,
  isFull = false,
}: {
  status: ProjectStatus;
  isFull?: boolean;
}) {
  const teamIsFull = status === 'open' && isFull;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <Led state={teamIsFull ? 'off' : STATUS_LAMP[status]} />
      <AppText variant="small" tone={status === 'open' && !isFull ? 'lit' : 'quiet'}>
        {teamIsFull ? 'Team is full' : STATUS_LABELS[status]}
      </AppText>
    </View>
  );
}
