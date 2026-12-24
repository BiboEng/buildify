// Runs the Supabase CLI the right way for this machine:
//   npm run supabase -- start | stop | status | db reset | ...
//
// - Docker is running, or this is macOS/Linux: the CLI from node_modules.
// - Windows without Docker: the Linux CLI inside WSL, where Supabase can run as plain processes.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const env = { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1', DO_NOT_TRACK: '1' };

function dockerIsRunning() {
  const result = spawnSync('docker', ['version', '--format', '{{.Server.Version}}'], {
    stdio: 'ignore',
    timeout: 10_000,
  });
  return result.status === 0;
}

function toWslPath(windowsPath) {
  const drive = windowsPath[0].toLowerCase();
  return `/mnt/${drive}${windowsPath.slice(2).replaceAll('\\', '/')}`;
}

let result;
if (process.platform === 'win32' && !dockerIsRunning()) {
  const script = `${toWslPath(root)}/scripts/supabase-wsl.sh`;
  result = spawnSync('wsl.exe', ['--', 'bash', script, ...args], {
    stdio: 'inherit',
    cwd: root,
    env,
  });
  if (result.error) {
    console.error(
      'Docker is not running and WSL was not found. Start Docker Desktop, or install WSL with "wsl --install".',
    );
  }
} else {
  const cli = path.join(root, 'node_modules', 'supabase', 'dist', 'supabase.js');
  result = spawnSync(process.execPath, [cli, ...args], { stdio: 'inherit', cwd: root, env });
}

process.exit(result.status ?? 1);
