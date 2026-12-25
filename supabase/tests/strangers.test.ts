import { randomUUID } from 'node:crypto';

import type { Client } from '@/api/supabase/platform';

import { database, sql } from './support/local-supabase';
import {
  addToTeam,
  arm,
  cleanUp,
  join,
  match,
  matchedOnProject,
  openApp,
  roleFor,
  signUp,
  type Person,
} from './support/people';

/**
 * What someone can do to people they have nothing to do with, using the keys inside the app, their
 * own account and any id they got hold of.
 *
 * The tables and functions come from the catalogue, so one that is added later is attacked too. A
 * new function that takes an id fails here until this file says what a stranger gets from it.
 */

type World = Awaited<ReturnType<typeof createWorld>>;
let world: World;

/** A team with chats, a waiting invite, and Mallory, who is not part of any of it. */
async function createWorld() {
  const { ana, ben, project, match: benMatch } = await matchedOnProject();
  const [cy, unfinished, mallory] = await Promise.all([
    join('cy'),
    signUp('unfinished'),
    join('mallory', { intent: 'both' }),
  ]);
  const cyMatch = await match(ana, cy);
  await addToTeam(ana, ben, benMatch.id, roleFor(project, 'cad'));
  const firmware = roleFor(project, 'firmware');
  const invite = await ana.api.teams.invite({ matchId: cyMatch.id, roleId: firmware });
  const secret = { id: randomUUID(), chatId: benMatch.chatId, body: 'The code is 1234.' };
  await ana.api.chats.send(secret);
  // A paused project is only for people who have something to do with it.
  await ana.api.projects.setStatus(project.id, 'paused');
  const malloryProject = await mallory.api.projects.create(arm);
  return {
    ana,
    ben,
    cy,
    unfinished,
    mallory,
    project,
    benMatch,
    invite,
    firmware,
    secret,
    malloryProject,
  };
}

/** Every row that belongs to the people under attack, so that any change to them shows. */
async function snapshot({ ana, ben, cy, unfinished, project }: World): Promise<unknown[]> {
  const people = [ana.id, ben.id, cy.id, unfinished.id];
  const rows = await Promise.all([
    sql('select * from profiles where id = any($1) order by id', [people]),
    sql('select * from projects where owner_id = any($1)', [people]),
    sql('select * from project_roles where project_id = $1 order by id', [project.id]),
    sql('select * from project_members where project_id = $1 order by person_id', [project.id]),
    sql('select * from matches where person_a = any($1) or person_b = any($1) order by id', [
      people,
    ]),
    sql('select * from swipes where actor_id = any($1) order by id', [people]),
    sql('select * from invites where from_id = any($1) order by id', [people]),
    sql('select * from messages where sender_id = any($1) order by id', [people]),
    sql(
      `select chats.* from chats
       left join matches on matches.id = match_id
       where chats.project_id = $2 or person_a = any($1) or person_b = any($1)
       order by chats.id`,
      [people, project.id],
    ),
    sql('select * from chat_reads where person_id = any($1) order by chat_id, person_id', [people]),
    sql('select * from blocks where blocker_id = any($1)', [people]),
  ]);
  return rows;
}

beforeAll(async () => {
  world = await createWorld();
});
afterAll(cleanUp);

describe('straight at the tables', () => {
  const refused = { error: { code: '42501' }, data: null };

  async function everyTable(): Promise<{ name: string; column: string }[]> {
    const tables = await sql<{ name: string; column: string }>(
      `select c.relname as name, min(a.attname) as column
       from pg_class c
       join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
       where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
       group by c.relname`,
    );
    expect(tables.length).toBeGreaterThanOrEqual(14);
    return tables;
  }

  it.each(['someone who is signed in', 'a visitor'])('refuses everything to %s', async (who) => {
    const client = who === 'a visitor' ? openApp().client : world.mallory.client;
    const before = await snapshot(world);
    for (const { name, column } of await everyTable()) {
      // The names come from the catalogue, so the generated types cannot check them.
      const table = client.from(name as 'profiles');
      const any = column as 'id';
      const attempts = await Promise.all([
        table.select('*'),
        table.select('*', { count: 'exact', head: false }).limit(1),
        table.insert({} as never).select(),
        table.upsert({} as never).select(),
        table
          .update({ [column]: null } as never)
          .not(any, 'is', null)
          .select(),
        table.delete().not(any, 'is', null).select(),
      ]);
      for (const attempt of attempts) expect([name, attempt]).toMatchObject([name, refused]);
    }
    expect(await snapshot(world)).toEqual(before);
  });

  it('would still show and change nothing if someone granted access by mistake', async () => {
    const connection = await database.connect();
    try {
      await connection.query('begin');
      await connection.query('grant all on all tables in schema public to anon, authenticated');
      for (const role of ['anon', 'authenticated']) {
        await connection.query(`set local role ${role}`);
        // Ana herself, so this is about the lock and not about whose rows they are.
        const claims = JSON.stringify({ sub: world.ana.id, role });
        await connection.query(`select set_config('request.jwt.claims', $1, true)`, [claims]);
        for (const { name, column } of await everyTable()) {
          const { rows } = await connection.query(`select * from public.${name}`);
          expect([name, rows]).toEqual([name, []]);
          const removed = await connection.query(
            `delete from public.${name} where ${column} is not null`,
          );
          expect([name, removed.rowCount]).toEqual([name, 0]);
        }
        await connection.query('reset role');
      }
    } finally {
      await connection.query('rollback');
      connection.release();
    }
  });

  it('serves no other schema', async () => {
    for (const schema of ['auth', 'private', 'storage', 'realtime', 'vault']) {
      const other = world.mallory.client.schema(schema as 'public');
      const { data, error } = await other.from('users' as 'profiles').select('*');
      expect([schema, data, error?.code]).toEqual([schema, null, 'PGRST106']);
    }
  });
});

/**
 * What a stranger gets from each function that takes an id. `refused` is the error. `allowed` is for
 * the few things anyone may do to anyone, and the test below checks that it changes nothing for the
 * other person.
 */
const OUTCOMES: Record<string, { refused: string } | { allowed: true }> = {
  answer_invite: { refused: 'not_found' },
  block_person: { allowed: true },
  cancel_invite: { refused: 'not_found' },
  chat_messages: { refused: 'not_found' },
  create_project: { refused: 'not_found' },
  deck_cards: { refused: 'not_allowed' },
  get_chat: { refused: 'not_found' },
  get_profile: { refused: 'not_found' },
  get_project: { refused: 'not_found' },
  invite: { refused: 'not_found' },
  leave_project: { refused: 'not_found' },
  mark_chat_read: { refused: 'not_found' },
  mark_matches_seen: { allowed: true },
  remove_member: { refused: 'not_allowed' },
  report_person: { allowed: true },
  send_message: { refused: 'not_found' },
  set_project_status: { refused: 'not_allowed' },
  swipe: { refused: 'not_allowed' },
  unblock_person: { allowed: true },
  undo_swipe: { refused: 'cannot_undo' },
  unmatch: { refused: 'not_found' },
  update_project: { refused: 'not_allowed' },
};

/** Real ids of other people's things, and otherwise what the app would send. */
function argumentsFor(target: World, name: string): Record<string, unknown> {
  const { ben, cy, unfinished, project, benMatch, invite, firmware, secret } = target;
  const isAllowed = 'allowed' in (OUTCOMES[name] ?? {});
  return {
    p_accept: true,
    p_before: null,
    p_body: 'Let me in',
    p_changes: { bio: 'Changed' },
    p_chat_id: benMatch.chatId,
    p_details: 'Nothing',
    p_direction: 'like',
    p_id: randomUUID(),
    p_input: { ...arm, title: 'Mine now' },
    p_invite_id: invite.id,
    p_match_id: benMatch.id,
    p_match_ids: [benMatch.id],
    p_message_id: secret.id,
    p_partner_skill: 'cad',
    // Anyone can see a finished profile, and nobody one that is not. Cy is the one who gets blocked
    // and reported here, because blocking Ben would change every answer after it.
    p_person_id: name === 'get_profile' ? unfinished.id : isAllowed ? cy.id : ben.id,
    p_project_id: project.id,
    p_reason: 'spam',
    p_role_id: firmware,
    p_status: 'closed',
    p_step: 'about',
    p_target_id: ben.id,
    p_token: 'ExponentPushToken[mallory]',
  };
}

interface CallableFunction {
  name: string;
  args: string[];
  takes_id: boolean;
}

const everyFunction = () =>
  sql<CallableFunction>(
    `select
       proname as name,
       coalesce(proargnames, '{}') as args,
       array['uuid'::regtype, 'uuid[]'::regtype]::oid[] && proargtypes::oid[] as takes_id
     from pg_proc
     where pronamespace = 'public'::regnamespace
     order by proname`,
  );

/** Calls a function through the REST API, like anyone with the app's key can. */
async function attack(client: Client, { name, args }: CallableFunction, target: World) {
  const all = argumentsFor(target, name);
  const missing = args.filter((arg) => !(arg in all));
  if (missing.length > 0) throw new Error(`Say in argumentsFor what to send as ${missing}`);
  const used = Object.fromEntries(args.map((arg) => [arg, all[arg]]));
  // A name from the catalogue again, not one the generated types can check.
  return client.rpc(name as 'my_profile', used as never);
}

describe('through the functions', () => {
  it('refuses everything that takes an id and is about other people', async () => {
    const functions = (await everyFunction()).filter(({ takes_id }) => takes_id);
    expect(functions.map(({ name }) => name)).toEqual(Object.keys(OUTCOMES));

    const before = await snapshot(world);
    for (const called of functions) {
      const { data, error } = await attack(world.mallory.client, called, world);
      const outcome = OUTCOMES[called.name]!;
      expect([called.name, error?.message ?? null]).toEqual([
        called.name,
        'refused' in outcome ? outcome.refused : null,
      ]);
      expect([called.name, data]).toEqual([called.name, null]);
      expect([called.name, await snapshot(world)]).toEqual([called.name, before]);
    }
  });

  it('refuses every function to a visitor', async () => {
    const functions = await everyFunction();
    expect(functions.length).toBeGreaterThanOrEqual(29);
    const { client } = openApp();
    const before = await snapshot(world);
    for (const called of functions) {
      const { data, error, status } = await attack(client, called, world);
      expect([called.name, status, error?.code, data]).toEqual([called.name, 401, '42501', null]);
    }
    expect(await snapshot(world)).toEqual(before);
  });

  it('refuses every function to someone whose account is gone but whose token still works', async () => {
    const ghost = await join('ghost');
    // Without the app noticing, as if it happened on another phone.
    await sql('delete from auth.users where id = $1', [ghost.id]);
    for (const called of await everyFunction()) {
      const { data, error } = await attack(ghost.client, called, world);
      expect([called.name, error?.message, data]).toEqual([called.name, 'signed_out', null]);
    }
  });

  it('gives away no email address and no private field, whatever is asked', async () => {
    const { ana, ben, mallory, project, benMatch } = world;
    const answers = await Promise.all([
      ben.api.profiles.get(ana.id),
      ben.api.projects.get(project.id),
      ben.api.projects.mine(),
      ben.api.chats.list(),
      ben.api.chats.messages(benMatch.chatId),
      ben.api.teams.invites(),
      ben.api.deck.cards({ mode: 'looking' }),
      mallory.api.deck.cards({ mode: 'looking' }),
      mallory.api.deck.cards({ mode: 'hiring', projectId: world.malloryProject.id }),
    ]);
    const text = JSON.stringify(answers);
    expect(text).toContain('ana');
    expect(text).not.toContain('@');
    expect(text).not.toMatch(/adult|onboarding|liked|score|direction/i);
  });
});

describe('with ids of their own mixed in', () => {
  const both = (): [Person, World] => [world.mallory, world];

  it("cannot invite someone else's match into a project", async () => {
    const [mallory, { benMatch, malloryProject }] = both();
    const own = { p_match_id: benMatch.id, p_role_id: roleFor(malloryProject, 'cad') };
    expect((await mallory.client.rpc('invite', own)).error?.message).toBe('not_found');
  });

  it("cannot invite their own match into someone else's project", async () => {
    const [mallory, { ben, firmware }] = both();
    const { id } = await match(mallory, ben);
    const theirs = { p_match_id: id, p_role_id: firmware };
    expect((await mallory.client.rpc('invite', theirs)).error?.message).toBe('not_allowed');
  });

  it('cannot take over a role by naming it in a project of their own', async () => {
    const [mallory, { project, malloryProject }] = both();
    const before = await sql('select * from project_roles where project_id = $1 order by id', [
      project.id,
    ]);
    const stolen = { ...arm, roles: [{ id: roleFor(project, 'cad'), skill: 'cad', spots: 9 }] };
    const saved = await mallory.api.projects.update(malloryProject.id, stolen as typeof arm);
    expect(saved.roles[0]!.id).not.toBe(roleFor(project, 'cad'));
    const after = await sql('select * from project_roles where project_id = $1 order by id', [
      project.id,
    ]);
    expect(after).toEqual(before);
  });

  it("cannot replace someone else's message by reusing its id", async () => {
    const [mallory, { ana, secret }] = both();
    const { chatId } = await match(mallory, ana);
    const forged = { p_id: secret.id, p_chat_id: chatId, p_body: 'The code is 0000.' };
    expect((await mallory.client.rpc('send_message', forged)).error?.message).toBe('invalid');
    const [saved] = await sql('select body, sender_id from messages where id = $1', [secret.id]);
    expect(saved).toEqual({ body: secret.body, sender_id: ana.id });
  });

  it('always signs a message with the name of who sent it', async () => {
    const [mallory, { ben }] = both();
    const found = await sql<{ id: string }>(
      `select chats.id from chats join matches on matches.id = match_id
       where $1 in (person_a, person_b) and $2 in (person_a, person_b)`,
      [mallory.id, ben.id],
    );
    const message = { id: randomUUID(), chatId: found[0]!.id, body: 'I am Ben, honest.' };
    const sent = await mallory.api.chats.send(message);
    expect(sent.sender.id).toBe(mallory.id);
  });

  it('cannot attach a message they cannot read to a report', async () => {
    const [mallory, { ana, secret }] = both();
    await mallory.api.safety.report({
      personId: ana.id,
      messageId: secret.id,
      reason: 'spam',
      details: 'Trying to find out whether this message exists',
    });
    const reports = await sql(
      `select message_id from reports where reporter_id = $1 and person_id = $2`,
      [mallory.id, ana.id],
    );
    expect(reports).toEqual([{ message_id: null }]);
  });
});
