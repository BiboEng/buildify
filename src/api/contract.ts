import type {
  Chat,
  DeckCard,
  DeckContext,
  Invite,
  Message,
  MessagePage,
  MyProfile,
  MyProject,
  NotificationPath,
  NotificationState,
  OnboardingStep,
  PersonSummary,
  Profile,
  ProfileChanges,
  ProjectDetail,
  ProjectInput,
  ProjectPartner,
  ProjectStatus,
  ReportInput,
  Session,
  SwipeInput,
  SwipeResult,
  SwipeTarget,
} from '@/domain/types';
import type { Credentials, PasswordReset } from '@/domain/validation';

/**
 * Everything the app can ask of a backend. `demo` and `supabase` both implement it, and screens
 * use nothing else.
 *
 * Every method rejects with an `ApiError`. Any of them can fail with `offline`, `signed_out`,
 * `too_many` or `unknown`; the comments list the other codes worth handling.
 */
export interface Api {
  readonly mode: 'demo' | 'supabase';
  readonly auth: AuthApi;
  readonly profiles: ProfilesApi;
  readonly projects: ProjectsApi;
  readonly deck: DeckApi;
  readonly chats: ChatsApi;
  readonly teams: TeamsApi;
  readonly safety: SafetyApi;
  readonly live: LiveApi;
  readonly notifications: NotificationsApi;
  readonly connection: ConnectionApi;
  /** A ready-made account with a team, matches and chats. Only the demo has one. */
  readonly demoAccount: Credentials | null;
  /** Stands in for the code in the email. Only the demo has one, because it sends no email. */
  readonly demoResetCode: string | null;
}

export type Unsubscribe = () => void;

export interface AuthApi {
  /** Resolves to null when nobody is logged in. */
  getSession(): Promise<Session | null>;
  /** Called after every log in, log out and expiry. Not called with the current session. */
  onChange(listener: (session: Session | null) => void): Unsubscribe;
  /**
   * Resolves to `confirm_email` when the person has to open a link in their email first.
   * Fails with `email_taken` or `weak_password`.
   */
  signUp(input: Credentials & { isAdult: true }): Promise<'signed_in' | 'confirm_email'>;
  /** Fails with `wrong_password` or `email_not_confirmed`. */
  logIn(input: Credentials): Promise<void>;
  /** Off until Google is set up for the backend, because its button would lead nowhere. */
  readonly hasGoogle: boolean;
  /**
   * Opens Google, and creates an account the first time. In a browser this leaves the page, and
   * `getSession` finishes it on the way back.
   */
  logInWithGoogle(): Promise<'signed_in' | 'cancelled'>;
  /** Emails a code. Also resolves for an unknown address, so nobody learns who has an account. */
  requestPasswordReset(email: string): Promise<void>;
  /** Sets the new password and logs in. Fails with `wrong_code` or `weak_password`. */
  resetPassword(input: PasswordReset): Promise<void>;
  logOut(): Promise<void>;
  /** Deletes the account, profile, photos, projects, matches and messages for good. */
  deleteAccount(): Promise<void>;
}

export interface ProfilesApi {
  me(): Promise<MyProfile>;
  /** Fails with `not_found` when they are gone or either of you blocked the other. */
  get(personId: string): Promise<Profile>;
  /** Fails with `invalid` or `image_rejected`. */
  update(changes: ProfileChanges): Promise<MyProfile>;
  /** Saves one onboarding step and moves on to the next, so it can be resumed on any device. */
  completeStep(step: OnboardingStep, changes: ProfileChanges): Promise<MyProfile>;
}

export interface ProjectsApi {
  /** Projects you own, then ones you joined. Newest first within each. */
  mine(): Promise<MyProject[]>;
  /** Fails with `not_found`. */
  get(projectId: string): Promise<ProjectDetail>;
  /**
   * With a partner, the project starts with an invite waiting for them in your chat.
   * Fails with `invalid` or `image_rejected`.
   */
  create(input: ProjectInput, partner?: ProjectPartner): Promise<ProjectDetail>;
  /** Fails with `role_in_use` when a filled role would be removed or shrunk below its team. */
  update(projectId: string, input: ProjectInput): Promise<ProjectDetail>;
  /** Closing a project also cancels its waiting invites. */
  setStatus(projectId: string, status: ProjectStatus): Promise<void>;
}

export interface DeckApi {
  /** Best card first. Never says who has already liked you. */
  cards(context: DeckContext): Promise<DeckCard[]>;
  /** Fails with `project_not_open` or `not_found`. */
  swipe(input: SwipeInput): Promise<SwipeResult>;
  /** Takes back your most recent swipe. Fails with `cannot_undo`. */
  undo(target: SwipeTarget): Promise<void>;
}

export interface ChatsApi {
  /** Your matches and team chats, most recently active first. */
  list(): Promise<Chat[]>;
  /** Fails with `not_found` once you no longer have access. */
  get(chatId: string): Promise<Chat>;
  messages(chatId: string, cursor?: string | null): Promise<MessagePage>;
  /** Sending the same id twice posts one message, so it is always safe to retry. */
  send(input: { id: string; chatId: string; body: string }): Promise<Message>;
  /** Also counts as having seen the match the chat belongs to. */
  markRead(chatId: string): Promise<void>;
  /** For matches that happened while this person was away. Skips any that are not theirs. */
  markMatchesSeen(matchIds: string[]): Promise<void>;
}

export interface TeamsApi {
  /** Invites still waiting for an answer, sent to you or by you. */
  invites(): Promise<Invite[]>;
  /**
   * The owner of a project invites someone they matched with into one of its open roles.
   * Fails with `role_full`, `already_invited`, `already_on_team` or `project_not_open`.
   */
  invite(input: { matchId: string; roleId: string }): Promise<Invite>;
  /** Fails with `invite_not_open`, `role_full` or `project_not_open`. */
  answer(inviteId: string, accept: boolean): Promise<void>;
  cancel(inviteId: string): Promise<void>;
  leave(projectId: string): Promise<void>;
  /** Only the owner can do this. The role opens again. */
  remove(projectId: string, personId: string): Promise<void>;
}

export interface SafetyApi {
  /** Closes the chat for both of you. */
  unmatch(matchId: string): Promise<void>;
  /**
   * Hides you from each other everywhere: matches end, invites are cancelled, and if one of you
   * owns a project the other is on, they leave that team.
   */
  block(personId: string): Promise<void>;
  unblock(personId: string): Promise<void>;
  blocked(): Promise<PersonSummary[]>;
  report(input: ReportInput): Promise<void>;
}

/**
 * Says what changed, never the content. The app then asks for it again, so nobody is ever sent
 * something they no longer have access to.
 */
export type LiveEvent =
  | { type: 'message'; chatId: string }
  | { type: 'chats' }
  | { type: 'invites' }
  | { type: 'project'; projectId: string }
  /** The connection dropped and came back, so anything may have changed. */
  | { type: 'reconnected' };

export interface LiveApi {
  /** Listens for the logged-in person until unsubscribed. */
  subscribe(listener: (event: LiveEvent) => void): Unsubscribe;
}

/**
 * Notifications for what happens while the app is closed. A phone gets them for whoever is logged in
 * on it, and stops when they log out.
 */
export interface NotificationsApi {
  /** Off in browsers, in Expo Go and in the demo, which cannot receive any. */
  readonly isAvailable: boolean;
  state(): Promise<NotificationState>;
  /** Shows the phone's own question. Phones only allow asking once or twice, ever. */
  turnOn(): Promise<NotificationState>;
  /** True the first time on this phone, and never again, so people are offered them once. */
  takeOffer(): boolean;
  /** Called when someone taps a notification, also for the tap that opened the app. */
  onOpen(listener: (path: NotificationPath) => void): Unsubscribe;
}

export interface ConnectionApi {
  isOnline(): boolean;
  subscribe(listener: () => void): Unsubscribe;
}
