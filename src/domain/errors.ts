/** Everything that can go wrong in a way the app can explain. */
const COPY = {
  offline: {
    title: "You're offline",
    detail: 'Check your connection, then try again.',
  },
  signed_out: {
    title: "You're logged out",
    detail: 'Log in again to carry on.',
  },
  wrong_password: {
    title: "That email and password don't match",
    detail: 'Check both and try again.',
  },
  wrong_code: {
    title: "That code doesn't work",
    detail: 'Check it for typos, or ask for a new one. A code works once, for a limited time.',
  },
  email_taken: {
    title: 'This email already has an account',
    detail: 'Log in instead, or sign up with another email.',
  },
  email_not_confirmed: {
    title: "This email isn't confirmed yet",
    detail: 'Open the link we emailed you, then log in.',
  },
  weak_password: {
    title: 'That password is too easy to guess',
    detail: 'Use a longer one, or mix in numbers and symbols.',
  },
  not_found: {
    title: "This isn't available any more",
    detail: 'It may have been closed or removed. Go back and choose something else.',
  },
  not_allowed: {
    title: "You can't do that",
    detail: 'Your access may have changed. Go back and open it again.',
  },
  project_not_open: {
    title: "This project isn't looking for people right now",
    detail: 'Its roles may be filled, or the owner paused it.',
  },
  role_full: {
    title: 'That role is already filled',
    detail: 'Choose another open role.',
  },
  role_in_use: {
    title: 'Someone on the team has that role',
    detail: 'Remove them from the team first, then change the role.',
  },
  already_invited: {
    title: 'They already have an invite to this project',
    detail: 'Cancel that one before you send another.',
  },
  already_on_team: {
    title: "They're already on this team",
    detail: 'Invite someone else to the role.',
  },
  invite_not_open: {
    title: 'This invite is no longer open',
    detail: 'It was already answered or cancelled.',
  },
  cannot_undo: {
    title: "That can't be undone",
    detail: 'You can only undo your last swipe, and not once it has matched.',
  },
  invalid: {
    title: "Some of this can't be saved",
    detail: 'Check what you entered and try again.',
  },
  image_rejected: {
    title: "That image can't be used",
    detail: 'Choose a JPEG, PNG or WebP under 5 MB.',
  },
  too_many: {
    title: 'Too many tries',
    detail: 'Wait a minute, then try again.',
  },
  unknown: {
    title: 'Something went wrong on our side',
    detail: 'Try again. If it keeps happening, close the app and open it again.',
  },
} as const satisfies Record<string, { title: string; detail: string }>;

export type ErrorCode = keyof typeof COPY;

export class ApiError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, options?: { cause?: unknown }) {
    super(COPY[code].title, options);
    this.name = 'ApiError';
    this.code = code;
  }
}

export function isErrorCode(value: string): value is ErrorCode {
  return Object.hasOwn(COPY, value);
}

export function errorCode(error: unknown): ErrorCode {
  return error instanceof ApiError ? error.code : 'unknown';
}

/** What happened, and what to do next. */
export function errorCopy(error: unknown): { title: string; detail: string } {
  return COPY[errorCode(error)];
}
