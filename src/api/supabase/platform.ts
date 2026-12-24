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
}
