import 'expo-sqlite/localStorage/install';

import NetInfo from '@react-native-community/netinfo';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { AppState, Platform as Device } from 'react-native';

import type { Api, ConnectionApi } from '@/api/contract';

import { createApi } from './create-api';
import type { Database } from './database.types';
import { createFetch } from './fetch';
import { createPhoneNotifications } from './phone-notifications';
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

const RETURN_PATH = 'auth-callback';

/** Phones show the page in a browser on top of the app. A browser goes there and comes back. */
function createLogInPages(): Pick<Platform, 'returnUrl' | 'openLogInPage' | 'takeReturn'> {
  if (Device.OS !== 'web') {
    const returnUrl = Linking.createURL(RETURN_PATH);
    return {
      returnUrl,
      openLogInPage: async (url) => {
        const result = await WebBrowser.openAuthSessionAsync(url, returnUrl);
        return result.type === 'success' ? result.url : null;
      },
      takeReturn: () => null,
    };
  }
  let returned = window.location.pathname === `/${RETURN_PATH}` ? window.location.href : null;
  // A code only works once, so it must not be there any more when the page is loaded again.
  if (returned) window.history.replaceState(null, '', '/');
  return {
    returnUrl: `${window.location.origin}/${RETURN_PATH}`,
    openLogInPage: (url) => {
      window.location.assign(url);
      return new Promise(() => {});
    },
    takeReturn: () => {
      const url = returned;
      returned = null;
      return url;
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
    notifications: createPhoneNotifications(),
    hasGoogle: process.env.EXPO_PUBLIC_GOOGLE_LOG_IN === 'true',
    ...createLogInPages(),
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
      // What comes back from Google is a code that only this phone can turn into a session.
      flowType: 'pkce',
    },
    global: { fetch: createFetch(platform.connection) },
  });
  return createApi(client, platform);
}
