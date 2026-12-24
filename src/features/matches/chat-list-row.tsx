import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { CountBadge } from '@/components/button';
import { Avatar, Cover } from '@/components/photo';
import { Led } from '@/components/workshop/led';
import type { Chat, Invite } from '@/domain/types';
import { shortTimeLabel } from '@/features/chat/time-labels';
import { firstNameOf } from '@/features/teams/names';
import { colors, space } from '@/theme';

const PICTURE = 52;

interface ChatListRowProps {
  chat: Chat;
  myId: string;
  /** One you sent in this chat that has no answer yet. */
  waiting?: Invite;
}

/** One chat: who, about what, and the last thing that was said. */
export function ChatListRow({ chat, myId, waiting }: ChatListRowProps) {
  const router = useRouter();
  const isUnread = chat.unreadCount > 0;
  const title = chat.kind === 'direct' ? chat.person.name : chat.project.title;
  const about = aboutChat(chat, waiting);
  const last = lastWords(chat, myId);
  const time = shortTimeLabel(chat.lastActivityAt);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, isUnread && `${chat.unreadCount} unread`, about, last, time]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint="Opens the chat"
      onPress={() => router.push(`/chat/${chat.id}`)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {chat.kind === 'direct' ? (
        <Avatar person={chat.person} size={PICTURE} />
      ) : (
        <Cover coverUrl={chat.project.coverUrl} size={PICTURE} />
      )}
      <View style={styles.words}>
        <View style={styles.line}>
          <AppText variant="strong" numberOfLines={2} style={styles.fill}>
            {title}
          </AppText>
          <AppText variant="small" tone={isUnread ? 'lit' : 'quiet'} style={styles.time}>
            {time}
          </AppText>
        </View>
        <View style={styles.about}>
          {waiting ? <Led state="standby" /> : null}
          <AppText variant="small" tone="quiet" numberOfLines={2} style={styles.shrink}>
            {about}
          </AppText>
        </View>
        <View style={styles.line}>
          <AppText
            variant={isUnread ? 'smallStrong' : 'small'}
            tone={chat.lastMessage ? 'text' : 'quiet'}
            numberOfLines={1}
            style={styles.fill}
          >
            {last}
          </AppText>
          <CountBadge count={chat.unreadCount} />
        </View>
      </View>
    </Pressable>
  );
}

function aboutChat(chat: Chat, waiting: Invite | undefined): string {
  if (chat.kind === 'team') {
    return chat.memberCount === 1
      ? 'Team chat, only you so far'
      : `Team chat, ${chat.memberCount} people`;
  }
  if (waiting) return `Invited to ${waiting.project.title}, no answer yet`;
  return chat.project ? `Matched on ${chat.project.title}` : 'Matched without a project';
}

function lastWords(chat: Chat, myId: string): string {
  const { lastMessage } = chat;
  if (!lastMessage) return 'No messages yet';
  const body = lastMessage.body.replace(/\s+/g, ' ');
  if (lastMessage.senderId === myId) return `You: ${body}`;
  return chat.kind === 'team' ? `${firstNameOf({ name: lastMessage.senderName })}: ${body}` : body;
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  time: { flexShrink: 0 },
  row: {
    flexDirection: 'row',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  pressed: { backgroundColor: colors.panelPressed },
  words: { flex: 1, gap: 2 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  about: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
