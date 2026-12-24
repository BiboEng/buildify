import type { Api } from '@/api/contract';

/** Built in the next phase, together with the database. */
export function createSupabaseApi(): Api {
  throw new Error('The Supabase backend is not built yet. Set EXPO_PUBLIC_API_MODE=demo.');
}
