import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { api } from '@/api';
import type { NotificationPath } from '@/domain/types';

import { keys } from './keys';

/** Whether this phone gets notifications. Stays without data where there are none to get. */
export function useNotificationState() {
  const query = useQuery({
    queryKey: keys.notifications,
    queryFn: () => api.notifications.state(),
    enabled: api.notifications.isAvailable,
    staleTime: 0,
  });
  const { refetch } = query;
  // They are changed in the settings of the phone, which is another app.
  useEffect(() => {
    if (!api.notifications.isAvailable) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refetch();
    });
    return () => subscription.remove();
  }, [refetch]);
  return query;
}

export function useTurnOnNotifications() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.notifications.turnOn(),
    // Also after a failure: the phone may have said yes before the server could be told.
    onSettled: () => client.invalidateQueries({ queryKey: keys.notifications }),
  });
}

/** Whether to offer notifications now. True at most once on every phone. */
export async function shouldOfferNotifications(): Promise<boolean> {
  const { isAvailable, state, takeOffer } = api.notifications;
  if (!isAvailable) return false;
  return (await state().catch(() => 'off')) === 'not_asked' && takeOffer();
}

/** Calls back with where to go when someone taps a notification. */
export const onNotificationOpened = (listener: (path: NotificationPath) => void) =>
  api.notifications.onOpen(listener);
