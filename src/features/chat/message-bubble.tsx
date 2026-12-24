import * as WebBrowser from 'expo-web-browser';
import {
  Pressable,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
} from 'react-native';

import { AppText, type TextTone } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { Avatar } from '@/components/photo';
import type { PersonSummary } from '@/domain/types';
import { useTextScale } from '@/lib/text-scale';
import { useIsOnline } from '@/providers/connection';
import { colors, radius, space, TOUCH_TARGET, type } from '@/theme';

import type { MessageRow } from './chat-rows';
import { textParts, type TextPart } from './text-parts';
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
  const timeHeight = space.xs + type.small.lineHeight * useTextScale();
  const parts = textParts(body);
  const firstLink = parts.find(({ url }) => url)?.url;

  // A screen reader takes the bubble as one thing, so what is inside it is offered as actions.
  const actions: AccessibilityActionInfo[] = [
    ...(firstLink ? [{ name: 'activate', label: 'Open the link' }] : []),
    ...(sender ? [{ name: 'longpress', label: 'Message options' }] : []),
  ];
  const onAction = ({ nativeEvent }: AccessibilityActionEvent) => {
    if (nativeEvent.actionName === 'longpress') onOpenMenu();
    else if (firstLink) openLink(firstLink);
  };

  return (
    <View
      style={[styles.row, startsGroup && styles.rowStart, sender ? styles.theirs : styles.mine]}
    >
      {sender && isTeam ? (
        <View style={[styles.photo, { paddingBottom: timeHeight }]}>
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
            accessibilityActions={actions}
            onAccessibilityAction={onAction}
            onLongPress={onOpenMenu}
            style={({ pressed }) => [
              styles.bubble,
              styles.theirBubble,
              endsGroup && styles.theirTail,
              pressed && { backgroundColor: colors.panelPressed },
            ]}
          >
            <Body parts={parts} tone="text" onLongPress={onOpenMenu} />
          </Pressable>
        ) : (
          <View
            accessible
            accessibilityLabel={spoken}
            accessibilityActions={actions}
            onAccessibilityAction={onAction}
            style={[
              styles.bubble,
              status === 'failed' ? styles.unsentBubble : styles.myBubble,
              endsGroup && styles.myTail,
            ]}
          >
            <Body parts={parts} tone={status === 'failed' ? 'text' : 'onBoard'} />
          </View>
        )}

        {status === 'failed' ? (
          <NotSent
            couldNotConnect={message.failure === 'offline'}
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

const openLink = (url: string) => void WebBrowser.openBrowserAsync(url);

interface BodyProps {
  parts: TextPart[];
  tone: TextTone;
  onLongPress?: () => void;
}

function Body({ parts, tone, onLongPress }: BodyProps) {
  return (
    <AppText tone={tone}>
      {parts.map(({ text, url }, index) =>
        url ? (
          <AppText
            // The same link can be in a message twice.
            key={index}
            tone={tone}
            accessibilityRole="link"
            onPress={() => openLink(url)}
            onLongPress={onLongPress}
            style={styles.link}
          >
            {text}
          </AppText>
        ) : (
          text
        ),
      )}
    </AppText>
  );
}

interface NotSentProps {
  /** It never reached the server. */
  couldNotConnect: boolean;
  onRetry: () => void;
  onDelete: () => void;
}

function NotSent({ couldNotConnect, onRetry, onDelete }: NotSentProps) {
  // Goes out by itself later, so there is nothing to try again. With a connection there is.
  const isOffline = !useIsOnline() && couldNotConnect;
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
  /**
   * As wide as a finger needs, without taking more room than the photo. The touch area of a button
   * ends at the edge of what it is in. The photo itself ends where the bubble ends, above the time.
   */
  photo: {
    width: TOUCH_TARGET,
    marginHorizontal: (AVATAR - TOUCH_TARGET) / 2,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  column: { maxWidth: '82%', flexShrink: 1 },
  name: { paddingHorizontal: space.xs, paddingBottom: 2 },
  bubble: {
    maxWidth: '100%',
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
  link: { textDecorationLine: 'underline' },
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
