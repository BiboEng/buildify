import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { Avatar } from '@/components/photo';
import type { PersonSummary } from '@/domain/types';
import { colors, radius, space, TOUCH_TARGET } from '@/theme';

import type { MessageRow } from './chat-rows';
import { timeLabel } from './time-labels';

const AVATAR = 28;

interface MessageBubbleProps {
  message: MessageRow;
  /** With more than two people, each message has to say who wrote it. */
  isTeam: boolean;
  onRetry: () => void;
  onDelete: () => void;
  /** Only for what other people wrote. */
  onOpenMenu: () => void;
  onOpenPerson: (person: PersonSummary) => void;
}

export function MessageBubble({
  message,
  isTeam,
  onRetry,
  onDelete,
  onOpenMenu,
  onOpenPerson,
}: MessageBubbleProps) {
  const { sender, body, createdAt, status, startsGroup, endsGroup } = message;
  const spoken = `${sender?.name ?? 'You'}, ${timeLabel(createdAt)}: ${body}`;

  return (
    <View
      style={[styles.row, startsGroup && styles.rowStart, sender ? styles.theirs : styles.mine]}
    >
      {sender && isTeam ? (
        <View style={styles.photo}>
          {endsGroup ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${sender.name}'s profile`}
              hitSlop={(TOUCH_TARGET - AVATAR) / 2}
              onPress={() => onOpenPerson(sender)}
            >
              <Avatar person={sender} size={AVATAR} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={[styles.column, sender ? styles.theirs : styles.mine]}>
        {sender && isTeam && startsGroup ? (
          <AppText variant="smallStrong" tone="quiet" style={styles.name}>
            {sender.name}
          </AppText>
        ) : null}

        {sender ? (
          <Pressable
            accessible
            accessibilityLabel={spoken}
            accessibilityActions={[{ name: 'longpress', label: 'Message options' }]}
            onAccessibilityAction={onOpenMenu}
            onLongPress={onOpenMenu}
            style={({ pressed }) => [
              styles.bubble,
              styles.theirBubble,
              endsGroup && styles.theirTail,
              pressed && { backgroundColor: colors.panelPressed },
            ]}
          >
            <AppText>{body}</AppText>
          </Pressable>
        ) : (
          <View
            accessible
            accessibilityLabel={spoken}
            style={[
              styles.bubble,
              status === 'failed' ? styles.unsentBubble : styles.myBubble,
              endsGroup && styles.myTail,
            ]}
          >
            <AppText tone={status === 'failed' ? 'text' : 'onBoard'}>{body}</AppText>
          </View>
        )}

        {status === 'failed' ? (
          <NotSent
            isOffline={message.failure === 'offline'}
            onRetry={onRetry}
            onDelete={onDelete}
          />
        ) : status === 'sending' ? (
          <AppText variant="small" tone="quiet" style={styles.time}>
            Sending
          </AppText>
        ) : endsGroup ? (
          <AppText variant="small" tone="quiet" style={styles.time} aria-hidden>
            {timeLabel(createdAt)}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

interface NotSentProps {
  /** Goes out by itself later, so there is nothing to try again. */
  isOffline: boolean;
  onRetry: () => void;
  onDelete: () => void;
}

function NotSent({ isOffline, onRetry, onDelete }: NotSentProps) {
  return (
    <View style={styles.notSent} accessibilityLiveRegion="polite">
      <View style={styles.reason}>
        <Icon name="warning" size={18} color={colors.danger} />
        <AppText variant="small" tone="danger" style={styles.shrink}>
          {isOffline ? "Not sent. It goes out when you're back online." : 'Not sent'}
        </AppText>
      </View>
      <View style={styles.choices}>
        {isOffline ? null : <Choice label="Try again" onPress={onRetry} />}
        <Choice label="Delete" onPress={onDelete} />
      </View>
    </View>
  );
}

function Choice({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.choice, pressed && { backgroundColor: colors.panelPressed }]}
    >
      <AppText variant="smallStrong" tone="lit">
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  row: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.md, paddingTop: 2 },
  rowStart: { paddingTop: space.md },
  mine: { justifyContent: 'flex-end', alignItems: 'flex-end' },
  theirs: { justifyContent: 'flex-start', alignItems: 'flex-start' },
  photo: { width: AVATAR, alignSelf: 'flex-end', paddingBottom: 23 },
  column: { maxWidth: '82%', flexShrink: 1 },
  name: { paddingHorizontal: space.xs, paddingBottom: 2 },
  bubble: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.sheet,
  },
  myBubble: { backgroundColor: colors.board },
  myTail: { borderBottomRightRadius: radius.paper },
  theirBubble: { backgroundColor: colors.panel },
  theirTail: { borderBottomLeftRadius: radius.paper },
  unsentBubble: {
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: colors.bench,
  },
  time: { paddingHorizontal: space.xs, paddingTop: space.xs },
  notSent: { alignItems: 'flex-end' },
  reason: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingTop: space.xs,
    paddingHorizontal: space.xs,
  },
  choices: { flexDirection: 'row', gap: space.xs },
  choice: {
    minHeight: TOUCH_TARGET,
    justifyContent: 'center',
    paddingHorizontal: space.md,
    borderRadius: radius.control,
  },
});
