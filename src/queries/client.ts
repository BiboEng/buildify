import { QueryClient } from '@tanstack/react-query';

import { errorCode } from '@/domain/errors';

const RETRIES = 2;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Live updates say when something changed, so there is no need to keep asking.
      staleTime: 60_000,
      // The API reports being offline itself, which lets screens say so instead of waiting forever.
      networkMode: 'always',
      refetchOnReconnect: false,
      retry: (failures, error) => errorCode(error) === 'unknown' && failures < RETRIES,
    },
    mutations: { networkMode: 'always', retry: false },
  },
});
