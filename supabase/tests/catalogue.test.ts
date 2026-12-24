import { INTERESTS, SKILLS } from '@/domain/skills';

import { database, sql } from './support/local-supabase';

afterAll(() => database.end());

/** Checks over everything there is, so a table or function added later is covered too. */
describe('what the database lets people reach', () => {
  it('has row-level security on for every table', async () => {
    const tables = await sql<{ name: string; secured: boolean }>(
      `select relname as name, relrowsecurity as secured
       from pg_class
       where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')`,
    );
    expect(tables.length).toBeGreaterThanOrEqual(14);
    expect(tables.filter(({ secured }) => !secured)).toEqual([]);
  });

  it('has nothing in public that would get around row-level security', async () => {
    const views = await sql(
      `select relname as name from pg_class
       where relnamespace = 'public'::regnamespace and relkind in ('v', 'm', 'f')`,
    );
    expect(views).toEqual([]);
  });

  it('gives nobody direct access to a table, a column or a sequence', async () => {
    const grants = await sql(
      `select role.name as role, c.relname as object, privilege.name as privilege
       from pg_class c
       cross join unnest(array['anon', 'authenticated', 'service_role']) as role (name)
       cross join unnest(array[
         'select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger', 'maintain'
       ]) as privilege (name)
       where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace)
         and c.relkind in ('r', 'p', 'v')
         and (
           has_table_privilege(role.name, c.oid, privilege.name)
           or (
             privilege.name in ('select', 'insert', 'update', 'references')
             and has_any_column_privilege(role.name, c.oid, privilege.name)
           )
         )
       union all
       select role.name, c.relname, privilege.name
       from pg_class c
       cross join unnest(array['anon', 'authenticated', 'service_role']) as role (name)
       cross join unnest(array['usage', 'select', 'update']) as privilege (name)
       where c.relnamespace = 'public'::regnamespace
         and c.relkind = 'S'
         and has_sequence_privilege(role.name, c.oid, privilege.name)`,
    );
    expect(grants).toEqual([]);
  });

  it('lets signed-in people call the functions in public, and visitors nothing', async () => {
    const functions = await sql<{ name: string; visitor: boolean; member: boolean }>(
      `select
         proname as name,
         has_function_privilege('anon', oid, 'execute') as visitor,
         has_function_privilege('authenticated', oid, 'execute') as member
       from pg_proc
       where pronamespace = 'public'::regnamespace`,
    );
    expect(functions.length).toBeGreaterThanOrEqual(29);
    expect(functions.filter(({ visitor }) => visitor)).toEqual([]);
    expect(functions.filter(({ member }) => !member)).toEqual([]);
  });

  it('keeps the helpers in private to itself', async () => {
    const [schema] = await sql(
      `select
         has_schema_privilege('anon', 'private', 'usage') as visitor,
         has_schema_privilege('authenticated', 'private', 'usage') as member`,
    );
    expect(schema).toEqual({ visitor: false, member: false });
    const reachable = await sql(
      `select proname as name from pg_proc
       where pronamespace = 'private'::regnamespace
         and (
           has_function_privilege('anon', oid, 'execute')
           or has_function_privilege('authenticated', oid, 'execute')
         )`,
    );
    expect(reachable).toEqual([]);
  });

  it('gives every function that runs with extra rights an empty search path', async () => {
    const functions = await sql<{ name: string; settings: string[] | null }>(
      `select pronamespace::regnamespace || '.' || proname as name, proconfig as settings
       from pg_proc
       where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and prosecdef`,
    );
    expect(functions.length).toBeGreaterThanOrEqual(29);
    expect(functions.filter(({ settings }) => !settings?.includes('search_path=""'))).toEqual([]);
  });

  it('asks who is calling in every function people can call', async () => {
    const forgetful = await sql(
      `select proname as name from pg_proc
       where pronamespace = 'public'::regnamespace and prosrc !~ 'private\\.me(_if_ready)?\\(\\)'`,
    );
    expect(forgetful).toEqual([]);
  });

  it('stays closed when someone adds a table or function and forgets about access', async () => {
    const client = await database.connect();
    try {
      await client.query('begin');
      await client.query('create table public.added_later (id int)');
      await client.query(
        `create function public.added_later() returns int language sql as 'select 1'`,
      );
      const { rows } = await client.query(
        `select
           has_any_column_privilege('anon', 'public.added_later', 'select') as visitor_reads,
           has_any_column_privilege('authenticated', 'public.added_later', 'select') as member_reads,
           has_function_privilege('anon', 'public.added_later()', 'execute') as visitor_calls,
           has_function_privilege('authenticated', 'public.added_later()', 'execute') as member_calls`,
      );
      expect(rows).toEqual([
        { visitor_reads: false, member_reads: false, visitor_calls: false, member_calls: false },
      ]);
    } finally {
      await client.query('rollback');
      client.release();
    }
  });
});

describe('the lists people choose from', () => {
  const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);

  it('has the same skills as the app, in the same areas', async () => {
    const skills = await sql<{ id: string }>('select id, label, area from skills');
    expect(skills.sort(byId)).toEqual([...SKILLS].sort(byId));
  });

  it('has the same interests as the app', async () => {
    const interests = await sql<{ id: string }>('select id, label from interests');
    expect(interests.sort(byId)).toEqual([...INTERESTS].sort(byId));
  });
});
