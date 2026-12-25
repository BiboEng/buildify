import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';

import { api } from '@/api';
import type { Chat, DirectChat, Message, MessagePage } from '@/domain/types';

import { keys } from './keys';

type MessagePages = InfiniteData<MessagePage, string | null>;

export function useChats() {
  return useQuery({ queryKey: keys.chatList, queryFn: () => api.chats.list() });
}

const isNewMatch = (chat: Chat): chat is DirectChat => chat.kind === 'direct' && chat.isNew;

/** Unread messages and matches you have not seen, for the number on the Matches tab. */
export function useUnreadTotal(): number {
  const { data = [] } = useChats();
  return data.reduce((total, chat) => total + chat.unreadCount + Number(isNewMatch(chat)), 0);
}

/** Matches that happened while you were away, newest first. */
export function newMatchesIn(chats: Chat[]): DirectChat[] {
  return chats.filter(isNewMatch).sort((a, b) => b.matchedAt.localeCompare(a.matchedAt));
}

export function useChat(chatId: string) {
  const client = useQueryClient();
  return useQuery({
    queryKey: keys.chat(chatId),
    queryFn: () => api.chats.get(chatId),
    placeholderData: () =>
      client.getQueryData<Chat[]>(keys.chatList)?.find((chat) => chat.id === chatId),
  });
}

/** Newest first. `fetchNextPage` loads older messages. */
export function useMessages(chatId: string) {
  return useInfiniteQuery({
    queryKey: keys.messages(chatId),
    queryFn: ({ pageParam }) => api.chats.messages(chatId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
  });
}

/** Adds messages to the start of a loaded chat, skipping any that are already there. */
export function addMessages(client: QueryClient, chatId: string, incoming: Message[]): void {
  client.setQueryData<MessagePages>(keys.messages(chatId), (data) => {
    const [first, ...rest] = data?.pages ?? [];
    if (!data || !first) return data;
    const known = new Set(data.pages.flatMap((page) => page.messages.map(({ id }) => id)));
    const added = incoming.filter(({ id }) => !known.has(id));
    if (added.length === 0) return data;
    const messages = [...added, ...first.messages].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
    return { ...data, pages: [{ ...first, messages }, ...rest] };
  });
}

/**
 * Waits for the messages of a chat to finish loading. Resolves to false when they were not loading,
 * or were thrown away.
 *
 * Loading a page, older ones included, ends by replacing everything with what was there when it
 * started plus that page. Anything added in between is lost, so it has to be added again.
 */
function finishedLoading(client: QueryClient, chatId: string): Promise<boolean> {
  const cache = client.getQueryCache();
  const query = cache.find({ queryKey: keys.messages(chatId) });
  if (query?.state.fetchStatus !== 'fetching') return Promise.resolve(false);
  return new Promise((resolve) => {
    const stop = cache.subscribe((event) => {
      if (event.query !== query) return;
      if (event.type !== 'removed' && query.state.fetchStatus === 'fetching') return;
      stop();
      resolve(event.type !== 'removed');
    });
  });
}

/** Shows a message of your own that was just sent, also while the chat is still loading. */
export async function addSent(client: QueryClient, message: Message): Promise<void> {
  addMessages(client, message.chatId, [message]);
  if (await finishedLoading(client, message.chatId)) {
    addMessages(client, message.chatId, [message]);
  }
}

/** Fetches only the newest page after a live update, however far back you have scrolled. */
export async function refreshNewest(client: QueryClient, chatId: string): Promise<void> {
  await fetchNewest(client, chatId);
  // Asked for again and not remembered, because access may have changed in the meantime.
  if (await finishedLoading(client, chatId)) await fetchNewest(client, chatId);
}

async function fetchNewest(client: QueryClient, chatId: string): Promise<void> {
  const loaded = client.getQueryData<MessagePages>(keys.messages(chatId));
  if (!loaded) return;
  const page = await api.chats.messages(chatId);
  const known = new Set(loaded.pages.flatMap(({ messages }) => messages.map(({ id }) => id)));
  const joinsUp = page.nextCursor === null || page.messages.some(({ id }) => known.has(id));
  if (joinsUp) addMessages(client, chatId, page.messages);
  else await client.resetQueries({ queryKey: keys.messages(chatId) });
}

export function useMarkRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (chatId: string) => api.chats.markRead(chatId),
    onSuccess: (_result, chatId) => {
      const read = (chat: Chat) =>
        chat.id === chatId ? { ...asSeen(chat), unreadCount: 0 } : chat;
      client.setQueryData<Chat[]>(keys.chatList, (chats) => chats?.map(read));
      client.setQueryData<Chat>(keys.chat(chatId), (chat) => chat && read(chat));
    },
  });
}

const asSeen = (chat: Chat): Chat => (isNewMatch(chat) ? { ...chat, isNew: false } : chat);

/** Without a connection they stay new, and are shown again the next time the app opens. */
export function useMarkMatchesSeen() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (matches: DirectChat[]) =>
      api.chats.markMatchesSeen(matches.map(({ matchId }) => matchId)),
    onMutate: (matches) => {
      const ids = new Set(matches.map(({ id }) => id));
      client.setQueryData<Chat[]>(keys.chatList, (chats) =>
        chats?.map((chat) => (ids.has(chat.id) ? asSeen(chat) : chat)),
      );
    },
  });
}
