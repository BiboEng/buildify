// Stops a push that would publish a key, token or .env file. Run before every push:
//   npm run check:secrets
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);
const problems = [];

const badName = /(^|\/)\.env(?!\.example$)|\.(pem|p8|p12|jks|key|mobileprovision)$/;
const badContent = [
  [/sb_secret_[A-Za-z0-9_-]{10,}/, 'a Supabase secret key'],
  [/gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}/, 'a GitHub token'],
  [/sbp_[a-f0-9]{40}/, 'a Supabase access token'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
  [/sk_(live|test)_[A-Za-z0-9]{16,}/, 'a payment key'],
];

/** Older Supabase keys are JWTs, and the role is only visible once decoded. */
function hasServiceRoleJwt(text) {
  return (text.match(/eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/g) ?? []).some((jwt) =>
    Buffer.from(jwt.split('.')[1], 'base64url').toString().includes('service_role'),
  );
}

for (const file of files) {
  if (badName.test(file)) problems.push(`${file} should not be in git`);
  if (/\.(png|jpe?g|webp|ico)$/.test(file) || file === 'package-lock.json') continue;
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    continue; // Deleted but not committed yet.
  }
  for (const [pattern, what] of badContent) {
    if (pattern.test(text)) problems.push(`${file} contains ${what}`);
  }
  if (hasServiceRoleJwt(text)) problems.push(`${file} contains a service role key`);
}

if (problems.length > 0) {
  console.error(`Do not push yet:\n${problems.map((problem) => `  - ${problem}`).join('\n')}`);
  process.exit(1);
}
console.log(`No secrets found in ${files.length} files.`);
