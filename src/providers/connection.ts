import { useSyncExternalStore } from 'react';

import { api } from '@/api';

export function useIsOnline(): boolean {
  return useSyncExternalStore(api.connection.subscribe, api.connection.isOnline);
}
