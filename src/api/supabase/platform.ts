import type { SupabaseClient } from '@supabase/supabase-js';

import type { ConnectionApi, Unsubscribe } from '@/api/contract';
import type { NotificationState } from '@/domain/types';

import type { Database } from './database.types';

export type Client = SupabaseClient<Database>;

/** The name the client keeps its session under in `storage`. */
export const SESSION_KEY = 'buildify-session';

/** The notifications of the phone itself. */
export interface PhoneNotifications {
  state(): Promise<NotificationState>;
  ask(): Promise<NotificationState>;
  /** The address Expo sends to. Needs a connection. */
  address(): Promise<string>;
  /** The phone sometimes gets a new address while the app is running. */
  onNewAddress(listener: () => void): Unsubscribe;
  /** Stops receiving, and takes away what is still on the screen. */
  stop(): Promise<void>;
  /** What the notification says it is about, for every tap, starting with the one that opened the app. */
  onTap(listener: (url: unknown) => void): Unsubscribe;
}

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
  /** Null where they cannot work. */
  readonly notifications: PhoneNotifications | null;
  /** Whether this backend is set up for logging in with Google. */
  readonly hasGoogle: boolean;
  /** Where Google sends people back to. Supabase has to know this address too. */
  readonly returnUrl: string;
  /** Shows a page to log in on. Resolves to the address it ended at, or null when it was closed. */
  openLogInPage(url: string): Promise<string | null>;
  /** The address the app was opened with, if that finishes a log-in. Only browsers have one. */
  takeReturn(): string | null;
}
