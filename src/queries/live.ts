import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { api } from '@/api';

import { addMessages, refreshNewest } from './chats';
import { keys } from './keys';
import { outbox } from './outbox';

/**
 * Turns live events into fresh data. Runs once, for the logged-in person.
 *
 * The deck is left alone on purpose: cards must not move while someone is swiping them.
 */
export function useLiveUpdates(userId: string | null): void {
  const client = useQueryClient();

  useEffect(() => {
    if (!userId) return;
    outbox.onSent = (message) => {
      addMessages(client, message.chatId, [message]);
      void client.invalidateQueries({ queryKey: keys.chatList });
    };
    const refresh = (queryKey: readonly unknown[]) => void client.invalidateQueries({ queryKey });

    return api.live.subscribe((event) => {
      switch (event.type) {
        case 'message':
          // A chat you just lost access to fails here. The chat list then drops it.
          refreshNewest(client, event.chatId).catch(() => refresh(keys.messages(event.chatId)));
          refresh(keys.chatList);
          refresh(keys.chat(event.chatId));
          return;
        case 'chats':
          return refresh(keys.chats);
        case 'invites':
          return refresh(keys.invites);
        case 'project':
          refresh(keys.projects);
          return refresh(keys.chats);
        case 'reconnected':
          void client.invalidateQueries({
            predicate: ({ queryKey }) => queryKey[0] !== keys.decks[0],
          });
      }
    });
  }, [client, userId]);
}
