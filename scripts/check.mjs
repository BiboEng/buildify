// Everything that has to pass before a commit, run side by side:
//   npm run check
import { spawn } from 'node:child_process';
import path from 'node:path';

const bin = (name, file) => path.join('node_modules', name, file);
const checks = {
  'Type check': [bin('typescript', 'bin/tsc'), '--noEmit'],
  Lint: [bin('eslint', 'bin/eslint.js'), '.', '--max-warnings', '0'],
  'Unit tests': [bin('jest', 'bin/jest.js'), '--silent'],
  Secrets: ['scripts/check-secrets.mjs'],
};

const run = ([name, args]) =>
  new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, args);
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('close', (code) => {
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${name} (${seconds}s)`);
      if (code !== 0) console.log(output.trim());
      resolve(code === 0);
    });
  });

const results = await Promise.all(Object.entries(checks).map(run));
process.exit(results.every(Boolean) ? 0 : 1);
