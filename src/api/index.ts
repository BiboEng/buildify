import type { Api } from './contract';

/**
 * Only the chosen backend is loaded. With `EXPO_PUBLIC_API_MODE` unset the app runs the demo,
 * so it always opens, even with nothing set up.
 */
function chooseApi(): Api {
  if (process.env.EXPO_PUBLIC_API_MODE === 'supabase') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- keeps the other backend out
    return (require('./supabase') as typeof import('./supabase')).createSupabaseApi();
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- keeps the other backend out
  return (require('./demo') as typeof import('./demo')).createAppDemo();
}

export const api: Api = chooseApi();

export type { Api, LiveEvent } from './contract';
