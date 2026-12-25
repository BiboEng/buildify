import { randomUUID } from 'node:crypto';

import type { PoolClient } from 'pg';

import { database, sql } from './support/local-supabase';
import {
  arm,
  cleanUp,
  deckOf,
  expectError,
  join,
  like,
  match,
  matchedOnProject,
  names,
  pass,
  signUp,
  type Person,
} from './support/people';

afterAll(cleanUp);

const matchesBetween = (a: Person, b: Person) =>
  sql<{ id: string; project_id: string | null }>(
    `select matches.id, matches.project_id, chats.id as chat_id
     from matches left join chats on chats.match_id = matches.id
     where person_a = least($1::uuid, $2::uuid) and person_b = greatest($1::uuid, $2::uuid)`,
    [a.id, b.id],
  );

describe('a match', () => {
  it('happens when two people without a project like each other, and opens one chat', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    expect(await like(ana, ben.id)).toEqual({ match: null });
    expect(await matchesBetween(ana, ben)).toEqual([]);

    const { match: made } = await like(ben, ana.id);
    expect(await matchesBetween(ana, ben)).toEqual([
      { id: made!.id, project_id: null, chat_id: made!.chatId },
    ]);
    for (const [person, other] of [
      [ana, ben],
      [ben, ana],
    ] as const) {
      expect(await person.api.chats.list()).toMatchObject([
        { id: made!.chatId, matchId: made!.id, person: { id: other.id }, project: null },
      ]);
    }
  });

  it('happens on a project when its owner and someone else like each other for it', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    expect(await matchesBetween(ana, ben)).toEqual([
      { id: made.id, project_id: project.id, chat_id: made.chatId },
    ]);
    expect(await ben.api.chats.list()).toMatchObject([{ project: { id: project.id } }]);
  });

  it('happens whoever of the two is first', async () => {
    const ana = await join('ana', { intent: 'has_project' });
    const ben = await join('ben');
    const project = await ana.api.projects.create(arm);
    expect(await like(ana, ben.id, project.id)).toEqual({ match: null });
    expect((await like(ben, ana.id, project.id)).match).not.toBeNull();
  });

  it('needs both to mean the same project', async () => {
    const [ana, ben] = await Promise.all([join('ana', { intent: 'both' }), join('ben')]);
    const [first, second] = await Promise.all([
      ana.api.projects.create(arm),
      ana.api.projects.create({ ...arm, title: 'Leg' }),
    ]);
    expect(await like(ben, ana.id, first.id)).toEqual({ match: null });
    expect(await like(ana, ben.id, second.id)).toEqual({ match: null });
    expect(await like(ana, ben.id)).toEqual({ match: null });
    expect(await matchesBetween(ana, ben)).toEqual([]);
    // The same two people can match once for each project.
    expect((await like(ana, ben.id, first.id)).match).not.toBeNull();
    expect((await like(ben, ana.id, second.id)).match).not.toBeNull();
    expect((await like(ben, ana.id)).match).not.toBeNull();
    expect(await matchesBetween(ana, ben)).toHaveLength(3);
  });

  it('does not come from a pass', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    await pass(ana, ben.id);
    expect(await like(ben, ana.id)).toEqual({ match: null });
    expect(await matchesBetween(ana, ben)).toEqual([]);
  });

  it('is made once, however often they like each other', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    await match(ana, ben);
    expect(await like(ana, ben.id)).toEqual({ match: null });
    expect(await like(ben, ana.id)).toEqual({ match: null });
    expect(await matchesBetween(ana, ben)).toHaveLength(1);
  });
});

describe('a swipe', () => {
  it('is refused on yourself, on nobody, and on someone who is still signing up', async () => {
    const [ana, half] = await Promise.all([join('ana'), signUp('half')]);
    await expectError(like(ana, ana.id), 'invalid');
    await expectError(like(ana, randomUUID()), 'not_found');
    await expectError(like(ana, half.id), 'not_found');
    await expectError(like(half, ana.id), 'not_allowed');
  });

  it('is refused on a project that does not exist or that neither of the two owns', async () => {
    const { ana, project } = await matchedOnProject();
    const [cy, dee] = await Promise.all([join('cy'), join('dee')]);
    await expectError(like(cy, ana.id, randomUUID()), 'not_found');
    await expectError(like(cy, dee.id, project.id), 'not_allowed');
  });

  it('cannot like a project that is paused, closed or full, but can pass on it', async () => {
    const {
      ana,
      ben,
      project,
      match: made,
    } = await matchedOnProject({
      ...arm,
      roles: [{ skill: 'cad', spots: 1 }],
    });
    const cy = await join('cy');
    for (const status of ['paused', 'closed'] as const) {
      await ana.api.projects.setStatus(project.id, status);
      await expectError(like(cy, ana.id, project.id), 'project_not_open');
      await expectError(like(ana, cy.id, project.id), 'project_not_open');
    }
    await ana.api.projects.setStatus(project.id, 'open');
    const roleId = project.roles[0]!.id;
    const invite = await ana.api.teams.invite({ matchId: made.id, roleId });
    await ben.api.teams.answer(invite.id, true);
    await expectError(like(cy, ana.id, project.id), 'project_not_open');
    expect(await pass(cy, ana.id, project.id)).toEqual({ match: null });
  });

  it('replaces the answer from before when a card comes back', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    await pass(ana, ben.id);
    expect(await deckOf(ana, [ben])).toEqual([]);
    await sql(`update swipes set created_at = now() - interval '31 days' where actor_id = $1`, [
      ana.id,
    ]);
    expect(names(await deckOf(ana, [ben]))).toEqual(['ben']);
    await like(ana, ben.id);
    const swipes = await sql(
      'select direction from swipes where actor_id = $1 and target_id = $2',
      [ana.id, ben.id],
    );
    expect(swipes).toEqual([{ direction: 'like' }]);
    // A like never comes back.
    await sql(`update swipes set created_at = now() - interval '1 year' where actor_id = $1`, [
      ana.id,
    ]);
    expect(await deckOf(ana, [ben])).toEqual([]);
  });

  it('moves you up in the deck of someone you like, without saying so', async () => {
    const ana = await join('ana', { intent: 'has_project' });
    const project = await ana.api.projects.create(arm);
    const better = await join('better', { skills: ['cad', 'firmware'] });
    const fan = await join('fan', { skills: ['cad'] });
    const hiring = { mode: 'hiring', projectId: project.id } as const;
    expect(names(await deckOf(ana, [better, fan], hiring))).toEqual(['better', 'fan']);

    await like(fan, ana.id, project.id);
    const cards = await deckOf(ana, [better, fan], hiring);
    expect(names(cards)).toEqual(['fan', 'better']);
    expect(Object.keys(cards[0]!).sort()).toEqual(['facts', 'kind', 'person', 'projectId']);
    expect(Object.keys(cards[0]!.facts).sort()).toEqual([
      'matchedSkills',
      'newSkills',
      'sameCity',
      'sameSchool',
      'sharedInterests',
    ]);
  });
});

describe('undo', () => {
  it('takes back the last swipe and puts the card back', async () => {
    const [ana, ben, cy] = await Promise.all([join('ana'), join('ben'), join('cy')]);
    await pass(ana, ben.id);
    await like(ana, cy.id);
    const last = { targetId: cy.id, projectId: null };
    await expectError(ana.api.deck.undo({ targetId: ben.id, projectId: null }), 'cannot_undo');
    await ana.api.deck.undo(last);
    expect(names(await deckOf(ana, [ben, cy]))).toEqual(['cy']);
    // The like is really gone: Cy liking back does not match.
    expect(await like(cy, ana.id)).toEqual({ match: null });
    await expectError(ana.api.deck.undo(last), 'cannot_undo');
    // Now the swipe before it is the last one.
    await ana.api.deck.undo({ targetId: ben.id, projectId: null });
    await expectError(ana.api.deck.undo({ targetId: ben.id, projectId: null }), 'cannot_undo');
  });

  it('is refused once the swipe made a match, for both', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    await match(ana, ben);
    await expectError(ana.api.deck.undo({ targetId: ben.id, projectId: null }), 'cannot_undo');
    await expectError(ben.api.deck.undo({ targetId: ana.id, projectId: null }), 'cannot_undo');
    expect(await matchesBetween(ana, ben)).toHaveLength(1);
  });

  it('has to name the right project', async () => {
    const ana = await join('ana', { intent: 'both' });
    const ben = await join('ben');
    const project = await ana.api.projects.create(arm);
    await like(ana, ben.id, project.id);
    await expectError(ana.api.deck.undo({ targetId: ben.id, projectId: null }), 'cannot_undo');
    await ana.api.deck.undo({ targetId: ben.id, projectId: project.id });
  });
});

describe('two people swiping at the same moment', () => {
  it('always gives exactly one match, for many pairs at once', async () => {
    const people = await Promise.all(Array.from({ length: 24 }, (_, i) => join(`p${i}`)));
    const pairs = Array.from(
      { length: 12 },
      (_, i) => [people[i * 2]!, people[i * 2 + 1]!] as const,
    );
    const answers = await Promise.all(
      pairs.map(([a, b]) => Promise.all([like(a, b.id), like(b, a.id)])),
    );
    for (const [index, pair] of answers.entries()) {
      // One of them was second, and that one hears about it.
      expect(pair.filter(({ match: made }) => made !== null)).toHaveLength(1);
      expect(await matchesBetween(...pairs[index]!)).toHaveLength(1);
    }
  });

  it('gives one match when everyone taps twice and in every direction', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    const answers = await Promise.all([
      like(ana, ben.id),
      like(ben, ana.id),
      like(ana, ben.id),
      like(ben, ana.id),
      like(ana, ben.id),
      like(ben, ana.id),
    ]);
    expect(answers.filter(({ match: made }) => made !== null)).toHaveLength(1);
    expect(await matchesBetween(ana, ben)).toHaveLength(1);
  });

  /** Opens a transaction as someone, the way the REST API does it. */
  async function openAs(person: Person): Promise<PoolClient> {
    const connection = await database.connect();
    await connection.query('begin');
    await connection.query('set local role authenticated');
    await connection.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({ sub: person.id, role: 'authenticated' }),
    ]);
    return connection;
  }

  const swipeOpen = async (connection: PoolClient, target: Person) => {
    const { rows } = await connection.query<{ answer: { match: { id: string } | null } }>(
      `select public.swipe($1, 'like') as answer`,
      [target.id],
    );
    return rows[0]!.answer;
  };

  /** Resolves once this connection is really standing in line for the lock. */
  async function isWaiting(connection: PoolClient): Promise<void> {
    const { processID } = connection as unknown as { processID: number };
    for (;;) {
      const [row] = await sql<{ event: string | null }>(
        `select wait_event_type || '/' || wait_event as event from pg_stat_activity where pid = $1`,
        [processID],
      );
      if (row?.event === 'Lock/advisory') return;
    }
  }

  it('makes the second wait for the first, and then match', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    const [first, second] = [await openAs(ana), await openAs(ben)];
    try {
      expect(await swipeOpen(first, ben)).toEqual({ match: null });
      const answer = swipeOpen(second, ana);
      await isWaiting(second);
      await first.query('commit');
      expect((await answer).match).not.toBeNull();
      await second.query('commit');
    } finally {
      first.release(true);
      second.release(true);
    }
    expect(await matchesBetween(ana, ben)).toHaveLength(1);
  });

  it('is new for the one who liked first, until they have seen it', async () => {
    const [ana, ben, cy] = await Promise.all([join('ana'), join('ben'), join('cy')]);
    const withBen = await match(ben, ana);
    const withCy = await match(cy, ana);
    const newFor = async (person: Person) =>
      (await person.api.chats.list())
        .filter((chat) => chat.kind === 'direct' && chat.isNew)
        .map(({ id }) => id)
        .sort();
    // Ben and Cy completed the matches, so they saw them happen.
    expect(await newFor(ben)).toEqual([]);
    expect(await newFor(cy)).toEqual([]);
    expect(await newFor(ana)).toEqual([withBen.chatId, withCy.chatId].sort());

    // Nobody can do this for someone else.
    await ben.api.chats.markMatchesSeen([withBen.id, withCy.id]);
    await ben.api.chats.markRead(withBen.chatId);
    expect(await newFor(ana)).toHaveLength(2);

    await ana.api.chats.markMatchesSeen([withBen.id]);
    expect(await newFor(ana)).toEqual([withCy.chatId]);
    // Opening the chat counts too, also when nobody has written in it yet.
    await ana.api.chats.markRead(withCy.chatId);
    expect(await newFor(ana)).toEqual([]);
  });

  it('does not match with a like that was never saved', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    const [first, second] = [await openAs(ana), await openAs(ben)];
    try {
      await swipeOpen(first, ben);
      const answer = swipeOpen(second, ana);
      await isWaiting(second);
      await first.query('rollback');
      expect(await answer).toEqual({ match: null });
      await second.query('commit');
    } finally {
      first.release(true);
      second.release(true);
    }
    expect(await matchesBetween(ana, ben)).toEqual([]);
  });
});
