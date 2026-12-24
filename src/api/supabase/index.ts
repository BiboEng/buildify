import 'expo-sqlite/localStorage/install';

import NetInfo from '@react-native-community/netinfo';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'expo-crypto';
import { AppState, Platform as Device } from 'react-native';

import type { Api, ConnectionApi } from '@/api/contract';

import { createApi } from './create-api';
import type { Database } from './database.types';
import { createFetch } from './fetch';
import { SESSION_KEY, type Platform } from './platform';

function required(name: string, value: string | undefined): string {
  if (value) return value;
  throw new Error(
    `${name} is missing. Copy .env.example to .env, fill in ${name}, and restart Expo. ` +
      'For local Supabase, "npm run db:start" prints the value to use.',
  );
}

function createConnection(): ConnectionApi {
  const listeners = new Set<() => void>();
  let isOnline = true;
  // Only asks the phone itself. Without this, NetInfo also keeps calling a server at Google.
  NetInfo.configure({ reachabilityShouldRun: () => false });
  NetInfo.addEventListener(({ isConnected }) => {
    // Null means that the phone does not know yet.
    const next = isConnected !== false;
    if (next === isOnline) return;
    isOnline = next;
    listeners.forEach((listener) => listener());
  });
  return {
    isOnline: () => isOnline,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

function createPlatform(): Platform {
  return {
    storage: localStorage,
    connection: createConnection(),
    onActiveChange: (listener) => {
      // Browsers keep a hidden tab connected, and the Supabase client watches for that by itself.
      if (Device.OS === 'web') return () => {};
      const subscription = AppState.addEventListener('change', (state) => {
        // `inactive` is only a moment, such as a call coming in or the app switcher.
        if (state !== 'inactive') listener(state === 'active');
      });
      return () => subscription.remove();
    },
    readFile: async (uri) => (await fetch(uri)).arrayBuffer(),
    newId: randomUUID,
  };
}

/** The real backend: Postgres, Auth, Storage and Realtime, through one Supabase project. */
export function createSupabaseApi(): Api {
  const url = required('EXPO_PUBLIC_SUPABASE_URL', process.env.EXPO_PUBLIC_SUPABASE_URL);
  const key = required(
    'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
  const platform = createPlatform();
  const client = createClient<Database>(url, key, {
    auth: {
      storage: platform.storage,
      storageKey: SESSION_KEY,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
    global: { fetch: createFetch(platform.connection) },
  });
  return createApi(client, platform);
}
