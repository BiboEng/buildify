import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState, type RefObject } from 'react';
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
import { Screen } from '@/components/screen';
import { EmptyView, ErrorView, LoadingView } from '@/components/states';
import { errorCode } from '@/domain/errors';
import type { Chat, PersonSummary } from '@/domain/types';
import { TeamStrip } from '@/features/teams/team-strip';
import { useSession } from '@/providers/session';
import { useChat, useChats, useMessages } from '@/queries/chats';
import { outbox, useOutgoing } from '@/queries/outbox';
import { colors, radius, space } from '@/theme';

import { ChatHeader } from './chat-header';
import { ChatMenu, MessageMenu } from './chat-menu';
import { chatRows, type ChatRow } from './chat-rows';
import { ChatStart, NewChat } from './chat-start';
import { Composer } from './composer';
import { MessageBubble } from './message-bubble';
import { useReadWhileOpen } from './use-read-while-open';

/** How far up you have to be before there is a button back to the newest message. */
const FAR_UP = 400;

export function ChatScreen() {
  const { chatId } = useLocalSearchParams<{ chatId: string }>();
  const router = useRouter();
  const chat = useChat(chatId);
  const { data: chats } = useChats();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const list = useRef<FlatList<ChatRow>>(null);
  useReadWhileOpen(chat.data, chat.dataUpdatedAt);

  // An unmatch, a block or leaving the team. What was loaded before must not stay on screen.
  const isClosed = errorCode(chat.error) === 'not_found';
  // Offline, the list still knows enough to read who this is and to write something for later.
  const known = chat.data ?? chats?.find(({ id }) => id === chatId);
  const current = isClosed ? undefined : known;
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/matches'));
  const send = (body: string) => {
    outbox.send(chatId, body);
    // However far up you were reading, you want to see what you just sent.
    goToNewest(list);
  };

  return (
    <>
      <Stack.Screen
        options={{
          header: () => <ChatHeader chat={current} onOpenMenu={() => setIsMenuOpen(true)} />,
        }}
      />
      <Screen
        scrolls={false}
        footer={current ? <Composer chatId={chatId} onSend={send} /> : undefined}
      >
        {isClosed ? (
          <EmptyView
            title="This chat is closed"
            detail="You can't read or write messages here any more."
            action={{ label: 'Go to your matches', onPress: () => router.replace('/matches') }}
          />
        ) : current ? (
          <>
            {current.kind === 'direct' ? <TeamStrip chat={current} /> : null}
            <Messages chat={current} list={list} />
          </>
        ) : chat.isError ? (
          <ErrorView error={chat.error} onRetry={() => void chat.refetch()} />
        ) : (
          <LoadingView label="Loading the chat" />
        )}
      </Screen>
      {current ? (
        <ChatMenu
          chat={current}
          isOpen={isMenuOpen}
          onClose={() => setIsMenuOpen(false)}
          onLeft={leave}
        />
      ) : null}
    </>
  );
}

/** The list is upside down: the newest message is the first row, at the bottom of the screen. */
const goToNewest = (list: RefObject<FlatList<ChatRow> | null>) =>
  list.current?.scrollToOffset({ offset: 0, animated: true });

interface MessagesProps {
  chat: Chat;
  list: RefObject<FlatList<ChatRow> | null>;
}

function Messages({ chat, list }: MessagesProps) {
  const router = useRouter();
  const { userId } = useSession();
  const messages = useMessages(chat.id);
  const outgoing = useOutgoing(chat.id);
  /** The newest message at the moment you scrolled up, or null while you are at the bottom. */
  const [leftAt, setLeftAt] = useState<string | null>(null);
  const [reported, setReported] = useState<{ id: string; sender: PersonSummary } | null>(null);
  const [isMessageMenuOpen, setIsMessageMenuOpen] = useState(false);

  const loaded = messages.data?.pages.flatMap((page) => page.messages) ?? [];
  const rows = chatRows(loaded, outgoing, userId);
  const newest = rows[0]?.key ?? null;
  const missed = leftAt
    ? rows
        .slice(
          0,
          Math.max(
            0,
            rows.findIndex(({ key }) => key === leftAt),
          ),
        )
        .filter((row) => row.kind === 'message' && row.sender).length
    : 0;

  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const isFarUp = nativeEvent.contentOffset.y > FAR_UP;
    if (isFarUp !== (leftAt !== null)) setLeftAt(isFarUp ? newest : null);
  };

  // With messages of your own still waiting, the rest can fail to load underneath them.
  const hasFailed = messages.isFetchNextPageError || (messages.isError && !messages.data);

  if (rows.length === 0) {
    if (messages.isError) {
      return <ErrorView error={messages.error} onRetry={() => void messages.refetch()} />;
    }
    if (messages.isPending) return <LoadingView label="Loading messages" />;
    if (chat.kind === 'direct') return <NewChat chat={chat} />;
  }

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
                setReported({ id: item.key, sender: item.sender });
                setIsMessageMenuOpen(true);
              }}
            />
          )
        }
        ListFooterComponent={
          hasFailed ? (
            <View style={styles.older}>
              <AppText variant="small" tone="quiet">
                {"Older messages didn't load."}
              </AppText>
              <Button
                label="Try again"
                variant="plain"
                onPress={() => void (messages.data ? messages.fetchNextPage() : messages.refetch())}
              />
            </View>
          ) : messages.hasNextPage || messages.isPending ? (
            <View style={styles.older} accessibilityLabel="Loading older messages">
              <ActivityIndicator color={colors.lit} />
            </View>
          ) : (
            <ChatStart chat={chat} />
          )
        }
        onEndReached={() => {
          // Not held up by a refresh in the background: this is only called once for each page.
          if (messages.hasNextPage && !messages.isFetchingNextPage && !hasFailed) {
            void messages.fetchNextPage();
          }
        }}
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
      {reported ? (
        <MessageMenu
          message={reported}
          chatId={chat.id}
          isOpen={isMessageMenuOpen}
          onClose={() => setIsMessageMenuOpen(false)}
        />
      ) : null}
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
