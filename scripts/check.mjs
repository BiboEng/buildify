// Everything that has to pass before a commit, run side by side:
//   npm run check
//
// While several people work in this folder, check only your own files. Type errors anywhere else
// are counted but do not fail the check:
//   npm run check -- src/features/deck src/features/auth
import { spawn } from 'node:child_process';
import path from 'node:path';

const own = process.argv.slice(2).map((file) => file.replaceAll('\\', '/').replace(/\/$/, ''));
const bin = (name, file) => path.join('node_modules', name, file);

/** Keeps only the type errors in your own files. */
function ownTypeErrors(output) {
  const errors = output.split('\n').filter((line) => /^\S.*error TS\d+/.test(line));
  const mine = errors.filter((line) => own.some((file) => line.startsWith(file)));
  const others = errors.length - mine.length;
  if (others > 0) console.log(`     ${others} type errors in files that are not yours`);
  return mine;
}

const checks = [
  { name: 'Type check', args: [bin('typescript', 'bin/tsc'), '--noEmit', '--pretty', 'false'] },
  {
    name: 'Lint',
    args: [
      bin('eslint', 'bin/eslint.js'),
      ...(own.length > 0 ? own : ['.']),
      '--max-warnings',
      '0',
    ],
  },
  {
    name: 'Unit tests',
    args: [bin('jest', 'bin/jest.js'), '--silent', '--passWithNoTests', ...own],
  },
  { name: 'Secrets', args: ['scripts/check-secrets.mjs'] },
];

const run = ({ name, args }) =>
  new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, args);
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('close', (code) => {
      let passed = code === 0;
      if (!passed && name === 'Type check' && own.length > 0) {
        const errors = ownTypeErrors(output);
        passed = errors.length === 0;
        output = errors.join('\n');
      }
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      console.log(`${passed ? 'ok  ' : 'FAIL'} ${name} (${seconds}s)`);
      if (!passed) console.log(output.trim());
      resolve(passed);
    });
  });

const results = await Promise.all(checks.map(run));
process.exit(results.every(Boolean) ? 0 : 1);
