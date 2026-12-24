import { isAuthRetryableFetchError, type Session as AuthSession } from '@supabase/supabase-js';

import type { AuthApi, Unsubscribe } from '@/api/contract';
import { ApiError } from '@/domain/errors';
import type { Session } from '@/domain/types';
import type { PasswordReset } from '@/domain/validation';

import { authError, knownAuthCode } from './errors';
import { SESSION_KEY, type Client, type Platform } from './platform';

type Listener = (session: Session | null) => void;

/** How long to wait for Auth, which may be renewing the session first. */
const PATIENCE_MS = 10_000;
const PATIENCE_OFFLINE_MS = 100;

const toSession = ({ user }: Pick<AuthSession, 'user'>): Session => ({
  userId: user.id,
  email: user.email ?? '',
});

/** Who is logged in, and logging in and out. */
export class Sessions {
  private readonly listeners = new Set<Listener>();
  /** Who the listeners last heard about. Undefined until Auth has looked for a saved session. */
  private reported: string | null | undefined;
  /**
   * Whose code was accepted while their new password is not saved yet. Auth already counts them as
   * logged in, but the app must not move on before the password is changed.
   */
  private resetting: string | null = null;

  constructor(
    private readonly client: Client,
    private readonly platform: Platform,
  ) {
    client.auth.onAuthStateChange((event, session) => {
      if (this.resetting !== null) return;
      const userId = session?.user.id ?? null;
      const isStart = event === 'INITIAL_SESSION' || this.reported === undefined;
      // Auth also has an event for every renewed token, and for every time a tab gets the focus.
      const isNews = event === 'SIGNED_OUT' || (!isStart && userId !== this.reported);
      this.reported = userId;
      if (isNews) this.tell(session && toSession(session));
    });
  }

  private tell(session: Session | null): void {
    this.reported = session?.userId ?? null;
    this.listeners.forEach((listener) => listener(session));
  }

  /**
   * Auth waits for a connection when it has to renew the session, and keeps everyone waiting who
   * asks for it. They hear that they are offline instead.
   */
  private async patiently<Result>(work: Promise<Result>): Promise<Result> {
    const patience = this.platform.connection.isOnline() ? PATIENCE_MS : PATIENCE_OFFLINE_MS;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tooLate = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new ApiError('offline')), patience);
    });
    return Promise.race([work, tooLate]).finally(() => clearTimeout(timer));
  }

  /**
   * Read straight from the phone, so the app opens at once, even when the session has to be renewed
   * first and there is no connection. If it turns out to be over, `onChange` says so.
   */
  async current(): Promise<Session | null> {
    const returned = this.platform.takeReturn();
    // Without a session at the end of this, they simply see the log-in screen again.
    if (returned) await this.finishLogIn(returned).catch(() => {});
    const saved = this.platform.storage.getItem(SESSION_KEY);
    return saved ? toSession(JSON.parse(saved) as AuthSession) : null;
  }

  /** The person every call is made as. */
  async userId(): Promise<string> {
    const { data, error } = await this.patiently(this.client.auth.getSession());
    if (data.session) return data.session.user.id;
    throw error ? authError(error) : new ApiError('signed_out');
  }

  onChange(listener: Listener): Unsubscribe {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async signUp({
    email,
    password,
    isAdult,
  }: Parameters<AuthApi['signUp']>[0]): ReturnType<AuthApi['signUp']> {
    this.resetting = null;
    const { data, error } = await this.client.auth.signUp({
      email,
      password,
      // The database refuses to create an account without this.
      options: { data: { is_adult: isAdult } },
    });
    if (error) throw authError(error);
    // When emails have to be confirmed, a taken address gets the same answer as a new one, except
    // that there is no way to log in attached to it.
    if (data.user?.identities?.length === 0) throw new ApiError('email_taken');
    return data.session ? 'signed_in' : 'confirm_email';
  }

  async logIn({ email, password }: Parameters<AuthApi['logIn']>[0]): Promise<void> {
    this.resetting = null;
    const { error } = await this.client.auth.signInWithPassword({ email, password });
    if (error) throw authError(error);
  }

  async logInWithGoogle(): ReturnType<AuthApi['logInWithGoogle']> {
    if (!this.platform.connection.isOnline()) throw new ApiError('offline');
    this.resetting = null;
    const { data, error } = await this.client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: this.platform.returnUrl,
        skipBrowserRedirect: true,
        // Otherwise Google silently takes the last account, also right after logging out.
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) throw authError(error);
    const returned = await this.platform.openLogInPage(data.url);
    return returned ? this.finishLogIn(returned) : 'cancelled';
  }

  private async finishLogIn(returned: string): Promise<'signed_in' | 'cancelled'> {
    const answer = new URL(returned).searchParams;
    const code = answer.get('code');
    if (!code) {
      const reason = answer.get('error_code');
      const known = knownAuthCode(reason);
      if (known) throw new ApiError(known);
      // They pressed "Cancel" on the page itself.
      if (answer.get('error') === 'access_denied' && reason !== 'signup_disabled') {
        return 'cancelled';
      }
      throw new ApiError('unknown', { cause: answer.get('error_description') });
    }
    const { error } = await this.client.auth.exchangeCodeForSession(code);
    if (error) throw authError(error);
    return 'signed_in';
  }

  async requestPasswordReset(email: string): Promise<void> {
    this.resetting = null;
    const { error } = await this.client.auth.resetPasswordForEmail(email);
    if (error) throw authError(error);
  }

  async resetPassword({ email, code, password }: PasswordReset): Promise<void> {
    // A code works once. If only the password was refused, the next try goes on from there.
    if (this.resetting !== email) {
      this.resetting = email;
      const { error } = await this.client.auth.verifyOtp({ email, token: code, type: 'recovery' });
      if (error) {
        this.resetting = null;
        throw authError(error);
      }
    }
    const { data, error } = await this.client.auth.updateUser({ password });
    // Choosing the password they already had is fine: they know it now.
    if (error && error.code !== 'same_password') throw authError(error);

    // Whoever else knew the old password is logged out. Not worth failing for: it is changed.
    await this.client.auth.signOut({ scope: 'others' }).catch(() => {});
    const user = data.user ?? (await this.client.auth.getSession()).data.session?.user;
    this.resetting = null;
    if (!user) throw new ApiError('signed_out');
    this.tell(toSession({ user }));
  }

  /**
   * Always works on this phone, also without a connection. Telling the server is a courtesy: the
   * session is gone from here before it is asked.
   */
  async logOut(): Promise<void> {
    try {
      await this.patiently(this.client.auth.signOut({ scope: 'local' }));
    } catch {
      // Auth is waiting to renew the session. Once there is nothing left to renew, it lets go.
      this.platform.storage.removeItem(SESSION_KEY);
      this.tell(null);
    }
  }

  /**
   * For when the server refused our token. It may only be out of date, for example because the clock
   * on this phone is wrong, and a new one fixes that. If there is no new one to be had, the account
   * is gone or its sessions were ended somewhere else, so this phone logs out too.
   */
  async renew(): Promise<void> {
    const { error } = await this.patiently(this.client.auth.refreshSession());
    if (!error) return;
    if (isAuthRetryableFetchError(error)) throw authError(error);
    await this.logOut();
    throw new ApiError('signed_out', { cause: error });
  }
}
