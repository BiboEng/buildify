import { useRouter } from 'expo-router';
import { useState, type RefObject } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { AppText } from '@/components/app-text';
import { Button, IconButton } from '@/components/button';
import { ErrorView, LoadingView } from '@/components/states';
import type { Chat, PersonSummary } from '@/domain/types';
import { useSession } from '@/providers/session';
import { useMessages } from '@/queries/chats';
import { outbox, useOutgoing } from '@/queries/outbox';
import { colors, radius, space } from '@/theme';

import { MessageMenu } from './chat-menu';
import { chatRows, missedSince, type ChatRow } from './chat-rows';
import { ChatStart, NewChat } from './chat-start';
import { MessageBubble } from './message-bubble';

/** How far up you have to be before there is a button back to the newest message. */
const FAR_UP = 400;

export type MessageListRef = RefObject<FlatList<ChatRow> | null>;

/** The list is upside down: the newest message is its first row, at the bottom of the screen. */
export const goToNewest = (list: MessageListRef) =>
  list.current?.scrollToOffset({ offset: 0, animated: true });

export function MessageList({ chat, list }: { chat: Chat; list: MessageListRef }) {
  const router = useRouter();
  const { userId } = useSession();
  const messages = useMessages(chat.id);
  const outgoing = useOutgoing(chat.id);
  /** The newest message at the moment you scrolled up, or null while you are at the bottom. */
  const [leftAt, setLeftAt] = useState<string | null>(null);
  /** Stays set while its menu closes. */
  const [chosen, setChosen] = useState<{ id: string; sender: PersonSummary } | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const loaded = messages.data?.pages.flatMap((page) => page.messages) ?? [];
  const rows = chatRows(loaded, outgoing, userId);
  const missed = leftAt ? missedSince(rows, leftAt) : 0;
  // With messages of your own still waiting, the rest can fail to load underneath them.
  const hasFailed = messages.isFetchNextPageError || (messages.isError && !messages.data);

  if (rows.length === 0) {
    if (messages.isError) {
      return <ErrorView error={messages.error} onRetry={() => void messages.refetch()} />;
    }
    if (messages.isPending) return <LoadingView label="Loading messages" />;
    if (chat.kind === 'direct') return <NewChat chat={chat} />;
  }

  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const isFarUp = nativeEvent.contentOffset.y > FAR_UP;
    if (isFarUp !== (leftAt !== null)) setLeftAt(isFarUp ? (rows[0]?.key ?? null) : null);
  };
  const loadOlder = () => {
    // Not held up by a refresh in the background: the list only asks once for each page.
    if (messages.hasNextPage && !messages.isFetchingNextPage && !hasFailed) {
      void messages.fetchNextPage();
    }
  };

  return (
    <View style={styles.fill}>
      <FlatList
        ref={list}
        inverted
        data={rows}
        keyExtractor={(row) => row.key}
        renderItem={({ item }) =>
          item.kind === 'day' ? (
            <AppText variant="small" tone="quiet" style={styles.day}>
              {item.label}
            </AppText>
          ) : (
            <MessageBubble
              message={item}
              isTeam={chat.kind === 'team'}
              onRetry={() => outbox.retry(item.key)}
              onDelete={() => outbox.discard(item.key)}
              onOpenPerson={(person) => router.push(`/person/${person.id}`)}
              onOpenMenu={() => {
                if (!item.sender) return;
                setChosen({ id: item.key, sender: item.sender });
                setIsMenuOpen(true);
              }}
            />
          )
        }
        ListFooterComponent={
          hasFailed ? (
            <OlderFailed
              onRetry={() => void (messages.data ? messages.fetchNextPage() : messages.refetch())}
            />
          ) : messages.hasNextPage || messages.isPending ? (
            <View style={styles.older} accessibilityLabel="Loading older messages">
              <ActivityIndicator color={colors.lit} />
            </View>
          ) : (
            <ChatStart chat={chat} />
          )
        }
        onEndReached={loadOlder}
        onEndReachedThreshold={0.6}
        onScroll={onScroll}
        scrollEventThrottle={100}
        maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 80 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={styles.list}
      />
      {leftAt ? (
        <IconButton
          icon="chevron-down"
          label={missed > 0 ? 'Go to the newest message, new messages' : 'Go to the newest message'}
          badge={missed}
          onPress={() => goToNewest(list)}
          style={styles.toNewest}
        />
      ) : null}
      {chosen ? (
        <MessageMenu
          message={chosen}
          chatId={chat.id}
          isOpen={isMenuOpen}
          onClose={() => setIsMenuOpen(false)}
        />
      ) : null}
    </View>
  );
}

function OlderFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.older}>
      <AppText variant="small" tone="quiet">
        {"Older messages didn't load."}
      </AppText>
      <Button label="Try again" variant="plain" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingVertical: space.md },
  day: { textAlign: 'center', paddingTop: space.lg, paddingBottom: space.xs },
  older: { alignItems: 'center', justifyContent: 'center', paddingVertical: space.lg },
  toNewest: {
    position: 'absolute',
    right: space.md,
    bottom: space.md,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: radius.control,
    backgroundColor: colors.panel,
  },
});
