import {
  isAuthError,
  isAuthSessionMissingError,
  type AuthError,
  type PostgrestError,
} from '@supabase/supabase-js';

import { ApiError, isErrorCode, type ErrorCode } from '@/domain/errors';

/** What Auth calls it, and what the app calls it. */
const AUTH_CODES: Record<string, ErrorCode> = {
  invalid_credentials: 'wrong_password',
  email_not_confirmed: 'email_not_confirmed',
  // Also what a mistyped code gets.
  otp_expired: 'wrong_code',
  user_already_exists: 'email_taken',
  email_exists: 'email_taken',
  weak_password: 'weak_password',
  over_request_rate_limit: 'too_many',
  over_email_send_rate_limit: 'too_many',
  user_banned: 'not_allowed',
  email_address_invalid: 'invalid',
  validation_failed: 'invalid',
  session_not_found: 'signed_out',
  session_expired: 'signed_out',
  refresh_token_not_found: 'signed_out',
  refresh_token_already_used: 'signed_out',
  user_not_found: 'signed_out',
};

/** Null for a code the app has no words for. */
export function knownAuthCode(code: string | null | undefined): ErrorCode | null {
  return AUTH_CODES[code ?? ''] ?? null;
}

function authCode(error: AuthError): ErrorCode {
  const known = knownAuthCode(error.code);
  if (known) return known;
  if (isAuthSessionMissingError(error)) return 'signed_out';
  if (error.status === 0) return 'offline';
  if (error.status === 429) return 'too_many';
  return 'unknown';
}

/** `status` is 0 when no answer came back at all. */
function databaseCode({ code, message }: PostgrestError, status: number): ErrorCode {
  // Our own functions say what is wrong with one of the app's codes.
  if (code === 'P0001' && isErrorCode(message)) return message;
  if (status === 0) return 'offline';
  if (status === 401) return 'signed_out';
  if (status === 429) return 'too_many';
  // An id that is not an id comes from a mistyped link, so there is nothing at that address.
  if (code === '22P02' && message.includes('type uuid')) return 'not_found';
  // It pointed at something that was deleted at the same moment.
  if (code === '23503') return 'not_found';
  // Everything else in these two classes is a value that a column refuses.
  if (/^2[23]/.test(code ?? '')) return 'invalid';
  return 'unknown';
}

function storageCode(error: { status?: number; statusCode?: string }): ErrorCode {
  // Only failures that never reached the server have no status.
  if (error.status === undefined) return 'offline';
  // Older versions of Storage answer 400 and put the real status in the text next to it.
  const status = Number(error.statusCode) || error.status;
  if (status === 413 || status === 415) return 'image_rejected';
  if (status === 403) return 'not_allowed';
  if (status === 429) return 'too_many';
  return 'unknown';
}

export function authError(cause: AuthError): ApiError {
  return new ApiError(authCode(cause), { cause });
}

export function databaseError(cause: PostgrestError, status: number): ApiError {
  return new ApiError(databaseCode(cause, status), { cause });
}

export function storageError(cause: { status?: number; statusCode?: string }): ApiError {
  return new ApiError(storageCode(cause), { cause });
}

/** For anything thrown instead of returned, so that callers only ever see an `ApiError`. */
export function toApiError(cause: unknown): ApiError {
  if (cause instanceof ApiError) return cause;
  if (isAuthError(cause)) return authError(cause);
  return new ApiError('unknown', { cause });
}
