// Builds the web app in demo mode, whatever .env says. The browser tests sign up people and swipe,
// which must never happen in a real database.
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const cli = path.join('node_modules', 'expo', 'bin', 'cli');
const result = spawnSync(process.execPath, [cli, 'export', '--platform', 'web'], {
  stdio: 'inherit',
  // Variables that are already set win over the ones in .env.
  env: {
    ...process.env,
    EXPO_PUBLIC_API_MODE: 'demo',
    EXPO_PUBLIC_SUPABASE_URL: '',
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '',
    EXPO_PUBLIC_GOOGLE_LOG_IN: 'false',
  },
});
process.exit(result.status ?? 1);
