import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import type { FlatList } from 'react-native';

import { Screen } from '@/components/screen';
import { EmptyView, ErrorView, LoadingView } from '@/components/states';
import { errorCode } from '@/domain/errors';
import { TeamStrip } from '@/features/teams/team-strip';
import { useChat, useChats } from '@/queries/chats';
import { outbox } from '@/queries/outbox';

import { ChatHeader } from './chat-header';
import { ChatMenu } from './chat-menu';
import type { ChatRow } from './chat-rows';
import { Composer } from './composer';
import { goToNewest, MessageList } from './message-list';
import { useReadWhileOpen } from './use-read-while-open';

/** One-to-one chats and team chats. They only differ in what is above the messages. */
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
            <MessageList chat={current} list={list} />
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
