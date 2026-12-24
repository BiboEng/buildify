import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/api';
import type { MyProfile, OnboardingStep, ProfileChanges } from '@/domain/types';

import { keys } from './keys';

export function useMe({ enabled = true } = {}) {
  return useQuery({ queryKey: keys.me, queryFn: () => api.profiles.me(), enabled });
}

export function usePerson(personId: string) {
  return useQuery({
    queryKey: keys.person(personId),
    queryFn: () => api.profiles.get(personId),
  });
}

/** Skills, school and city decide who is in the deck and in what order. */
function useSaveMe() {
  const client = useQueryClient();
  return (me: MyProfile) => {
    client.setQueryData(keys.me, me);
    client.removeQueries({ queryKey: keys.person(me.id) });
    return Promise.all([
      client.invalidateQueries({ queryKey: keys.decks }),
      client.invalidateQueries({ queryKey: keys.projects }),
    ]);
  };
}

export function useUpdateProfile() {
  const saveMe = useSaveMe();
  return useMutation({
    mutationFn: (changes: ProfileChanges) => api.profiles.update(changes),
    onSuccess: (me) => void saveMe(me),
  });
}

export function useCompleteStep() {
  const saveMe = useSaveMe();
  return useMutation({
    mutationFn: ({ step, changes }: { step: OnboardingStep; changes: ProfileChanges }) =>
      api.profiles.completeStep(step, changes),
    onSuccess: (me) => void saveMe(me),
  });
}
