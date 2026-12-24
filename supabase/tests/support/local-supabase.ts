import { execFileSync } from 'node:child_process';

import { Pool } from 'pg';

/** The addresses and keys of the local stack, asked for at run time so that no key is ever saved. */
function readSettings(): {
  url: string;
  publishableKey: string;
  databaseUrl: string;
  mailUrl: string;
} {
  const output = execFileSync(
    process.execPath,
    ['scripts/supabase.mjs', 'status', '--env', '--output-format', 'text'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  );
  const read = (name: string) => {
    const value = new RegExp(`^${name}='(.*)'$`, 'm').exec(output)?.[1];
    if (!value) throw new Error('Local Supabase is not running. Start it with: npm run db:start');
    return value;
  };
  return {
    url: read('API_URL'),
    publishableKey: read('PUBLISHABLE_KEY'),
    databaseUrl: read('DB_URL'),
    mailUrl: read('MAILPIT_URL'),
  };
}

export const settings = readSettings();

/** Straight into the database, for what no app can do: moving the clock, or looking behind the API. */
export const database = new Pool({ connectionString: settings.databaseUrl, max: 4 });

/** Runs a query and returns its rows. */
export async function sql<Row extends object = Record<string, unknown>>(
  text: string,
  values: unknown[] = [],
): Promise<Row[]> {
  return (await database.query<Row>(text, values)).rows;
}
