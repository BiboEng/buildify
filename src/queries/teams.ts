import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/api';

import { keys } from './keys';

/** Waiting for an answer, sent to you or by you. */
export function useInvites() {
  return useQuery({ queryKey: keys.invites, queryFn: () => api.teams.invites() });
}

/** A change to a team can touch its project, its chat, the deck and any waiting invites. */
function useRefreshTeams() {
  const client = useQueryClient();
  return () => {
    for (const queryKey of [keys.invites, keys.projects, keys.chats, keys.decks]) {
      void client.invalidateQueries({ queryKey });
    }
  };
}

export function useInvite() {
  const refresh = useRefreshTeams();
  return useMutation({
    mutationFn: (input: { matchId: string; roleId: string }) => api.teams.invite(input),
    onSuccess: refresh,
  });
}

export function useAnswerInvite() {
  const refresh = useRefreshTeams();
  return useMutation({
    mutationFn: ({ inviteId, accept }: { inviteId: string; accept: boolean }) =>
      api.teams.answer(inviteId, accept),
    // Also after a failure, because it usually means the role was filled or the invite cancelled.
    onSettled: refresh,
  });
}

export function useCancelInvite() {
  const refresh = useRefreshTeams();
  return useMutation({
    mutationFn: (inviteId: string) => api.teams.cancel(inviteId),
    onSettled: refresh,
  });
}

export function useLeaveProject() {
  const refresh = useRefreshTeams();
  return useMutation({
    mutationFn: (projectId: string) => api.teams.leave(projectId),
    onSuccess: refresh,
  });
}

export function useRemoveMember(projectId: string) {
  const refresh = useRefreshTeams();
  return useMutation({
    mutationFn: (personId: string) => api.teams.remove(projectId, personId),
    onSuccess: refresh,
  });
}
