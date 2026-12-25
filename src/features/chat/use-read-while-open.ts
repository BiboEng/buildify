import { useIsFocused } from 'expo-router';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import type { Chat } from '@/domain/types';
import { useMarkRead } from '@/queries/chats';

const isActive = () => AppState.currentState !== 'background';

function subscribe(listener: () => void) {
  const subscription = AppState.addEventListener('change', listener);
  return () => subscription.remove();
}

/**
 * Marks a chat as read while someone is really looking at it: not from behind another screen, and
 * not while the app is in the background.
 */
export function useReadWhileOpen(chat: Chat | undefined, updatedAt: number): void {
  const isVisible = useSyncExternalStore(subscribe, isActive);
  const isFocused = useIsFocused();
  const { mutate: markRead } = useMarkRead();
  const chatId = chat?.id;
  const isNewMatch = chat?.kind === 'direct' && chat.isNew;
  const hasUnread = isNewMatch || (chat?.unreadCount ?? 0) > 0;

  useEffect(() => {
    if (chatId && hasUnread && isFocused && isVisible) markRead(chatId);
    // `updatedAt` is here so a new message, or a second look after a failure, tries again.
  }, [chatId, hasUnread, isFocused, isVisible, markRead, updatedAt]);
}
