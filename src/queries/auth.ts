import { useMutation } from '@tanstack/react-query';

import { api } from '@/api';
import type { Credentials } from '@/domain/validation';

/** The ready-made account, or null when the app talks to a real backend. */
export const demoAccount = api.demoAccount;

/** Once someone is logged in, the root layout moves them on by itself. */
export function useLogIn() {
  return useMutation({ mutationFn: (input: Credentials) => api.auth.logIn(input) });
}

/** Resolves to `confirm_email` when they first have to open a link in their email. */
export function useSignUp() {
  return useMutation({
    mutationFn: (input: Credentials & { isAdult: true }) => api.auth.signUp(input),
  });
}

export function useLogOut() {
  return useMutation({ mutationFn: () => api.auth.logOut() });
}

export function useDeleteAccount() {
  return useMutation({ mutationFn: () => api.auth.deleteAccount() });
}
