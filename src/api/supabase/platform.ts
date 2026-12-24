import type { SupabaseClient } from '@supabase/supabase-js';

import type { ConnectionApi, Unsubscribe } from '@/api/contract';

import type { Database } from './database.types';

export type Client = SupabaseClient<Database>;

/** The name the client keeps its session under in `storage`. */
export const SESSION_KEY = 'buildify-session';

/**
 * Everything that depends on the device. `index.ts` has the one for phones and browsers, and the
 * database tests have their own, so they can run the real API in Node.
 */
export interface Platform {
  /** The same storage the client keeps its session in. */
  readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  readonly connection: ConnectionApi;
  /** Tells when the app leaves the screen and when it comes back. */
  onActiveChange(listener: (isActive: boolean) => void): Unsubscribe;
  /** Reads a picture that was just picked. */
  readFile(uri: string): Promise<ArrayBuffer>;
  newId(): string;
  /** Whether this backend is set up for logging in with Google. */
  readonly hasGoogle: boolean;
  /** Where Google sends people back to. Supabase has to know this address too. */
  readonly returnUrl: string;
  /** Shows a page to log in on. Resolves to the address it ended at, or null when it was closed. */
  openLogInPage(url: string): Promise<string | null>;
  /** The address the app was opened with, if that finishes a log-in. Only browsers have one. */
  takeReturn(): string | null;
}
