import { useMutation } from '@tanstack/react-query';

import { api } from '@/api';
import type { Credentials, PasswordReset } from '@/domain/validation';

/** The ready-made account, or null when the app talks to a real backend. */
export const demoAccount = api.demoAccount;

/** Works for every address in the demo, which cannot send an email. */
export const demoResetCode = api.demoResetCode;

export const hasGoogle = api.auth.hasGoogle;

export function useLogInWithGoogle() {
  return useMutation({ mutationFn: () => api.auth.logInWithGoogle() });
}

export function useRequestPasswordReset() {
  return useMutation({ mutationFn: (email: string) => api.auth.requestPasswordReset(email) });
}

export function useResetPassword() {
  return useMutation({ mutationFn: (input: PasswordReset) => api.auth.resetPassword(input) });
}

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
