import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/api';
import type { ReportInput } from '@/domain/types';

import { keys } from './keys';

export function useBlocked() {
  return useQuery({ queryKey: keys.blocked, queryFn: () => api.safety.blocked() });
}

/** Someone who is blocked has to disappear from every screen, so everything is asked for again. */
function useRefreshEverything() {
  const client = useQueryClient();
  return () => {
    client.removeQueries({ queryKey: ['person'] });
    void client.invalidateQueries();
  };
}

export function useUnmatch() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (matchId: string) => api.safety.unmatch(matchId),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: keys.chats });
      void client.invalidateQueries({ queryKey: keys.invites });
    },
  });
}

export function useBlock() {
  const refresh = useRefreshEverything();
  return useMutation({
    mutationFn: (personId: string) => api.safety.block(personId),
    onSuccess: refresh,
  });
}

export function useUnblock() {
  const refresh = useRefreshEverything();
  return useMutation({
    mutationFn: (personId: string) => api.safety.unblock(personId),
    onSuccess: refresh,
  });
}

export function useReport() {
  return useMutation({ mutationFn: (input: ReportInput) => api.safety.report(input) });
}
