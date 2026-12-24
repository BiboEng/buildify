import { Redirect } from 'expo-router';

/**
 * Where Google sends people back to. The log-in itself is finished in `api/supabase/session.ts`, but
 * Android also opens this address in the app.
 */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
