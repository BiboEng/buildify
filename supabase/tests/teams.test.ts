import { randomUUID } from 'node:crypto';

import { errorCode } from '@/domain/errors';

import { database, sql } from './support/local-supabase';
import {
  addToTeam,
  arm,
  cleanUp,
  deckOf,
  expectError,
  join,
  match,
  matchedOnProject,
  names,
  roleFor,
  type Person,
} from './support/people';

afterAll(cleanUp);

/** An owner and two people who both have an invite for the one spot in a role. */
async function twoInvitesForOneSpot() {
  const {
    ana,
    ben,
    project,
    match: withBen,
  } = await matchedOnProject({
    ...arm,
    roles: [{ skill: 'cad', spots: 1 }],
  });
  const cy = await join('cy');
  const withCy = await match(ana, cy, project.id);
  const roleId = roleFor(project, 'cad');
  const forBen = await ana.api.teams.invite({ matchId: withBen.id, roleId });
  const forCy = await ana.api.teams.invite({ matchId: withCy.id, roleId });
  return { ana, ben, cy, project, roleId, forBen, forCy, withCy };
}

const outcome = (answer: Promise<void>): Promise<string> =>
  answer.then(
    () => 'joined',
    (error: unknown) => errorCode(error),
  );

const memberNames = async (person: Person, projectId: string) =>
  (await person.api.projects.get(projectId)).members.map((member) => member.person.name);

describe('an invite', () => {
  it('shows up for both people, in the chat they have', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    const roleId = roleFor(project, 'cad');
    const invite = await ana.api.teams.invite({ matchId: made.id, roleId });
    expect(invite).toEqual({
      id: expect.any(String),
      chatId: made.chatId,
      project: { id: project.id, ownerId: ana.id, title: 'Arm', coverUrl: null },
      roleId,
      skill: 'cad',
      from: { id: ana.id, name: 'ana', photoUrl: null },
      to: { id: ben.id, name: 'ben', photoUrl: null },
      status: 'pending',
      createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/),
    });
    expect(await ana.api.teams.invites()).toEqual([invite]);
    expect(await ben.api.teams.invites()).toEqual([invite]);
  });

  it('fills the role when it is accepted, and disappears', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    const roleId = roleFor(project, 'cad');
    await addToTeam(ana, ben, made.id, roleId);
    const detail = await ben.api.projects.get(project.id);
    expect(detail.members[1]).toMatchObject({
      person: { id: ben.id },
      isOwner: false,
      roleId,
      skill: 'cad',
    });
    expect(detail.roles).toMatchObject([
      { skill: 'cad', filled: 1 },
      { skill: 'firmware', filled: 0 },
    ]);
    expect(detail.teamChatId).toBe(project.teamChatId);
    for (const person of [ana, ben]) expect(await person.api.teams.invites()).toEqual([]);
  });

  it('changes nothing when it is declined, and can be sent again', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    const input = { matchId: made.id, roleId: roleFor(project, 'cad') };
    const invite = await ana.api.teams.invite(input);
    await ben.api.teams.answer(invite.id, false);
    expect(await memberNames(ana, project.id)).toEqual(['ana']);
    await expectError(ben.api.teams.answer(invite.id, true), 'invite_not_open');
    expect(await ana.api.teams.invite(input)).toMatchObject({ status: 'pending' });
  });

  it('can be cancelled by the person who sent it, once', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    const invite = await ana.api.teams.invite({
      matchId: made.id,
      roleId: roleFor(project, 'cad'),
    });
    await expectError(ben.api.teams.cancel(invite.id), 'not_found');
    await ana.api.teams.cancel(invite.id);
    await expectError(ana.api.teams.cancel(invite.id), 'invite_not_open');
    await expectError(ben.api.teams.answer(invite.id, true), 'invite_not_open');
    await expectError(ana.api.teams.cancel(randomUUID()), 'not_found');
  });

  it('can only be answered by the person it is for', async () => {
    const { ana, project, match: made } = await matchedOnProject();
    const invite = await ana.api.teams.invite({
      matchId: made.id,
      roleId: roleFor(project, 'cad'),
    });
    const cy = await join('cy');
    for (const person of [ana, cy]) {
      await expectError(person.api.teams.answer(invite.id, true), 'not_found');
    }
    expect(await memberNames(ana, project.id)).toEqual(['ana']);
  });

  it('can only be sent by the owner, to someone they matched with', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    const roleId = roleFor(project, 'firmware');
    await expectError(ben.api.teams.invite({ matchId: made.id, roleId }), 'not_allowed');
    await expectError(ana.api.teams.invite({ matchId: randomUUID(), roleId }), 'not_found');
    await expectError(
      ana.api.teams.invite({ matchId: made.id, roleId: randomUUID() }),
      'not_found',
    );
    // They matched on this project, so the match is not good for another one.
    const other = await ana.api.projects.create(arm);
    const elsewhere = { matchId: made.id, roleId: roleFor(other, 'cad') };
    await expectError(ana.api.teams.invite(elsewhere), 'not_allowed');
  });

  it('is refused when one is waiting, when they are on the team, and when the role is full', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    const cy = await join('cy');
    const withCy = await match(ana, cy, project.id);
    const roleId = roleFor(project, 'cad');
    const invite = await ana.api.teams.invite({ matchId: made.id, roleId });
    const another = { matchId: made.id, roleId: roleFor(project, 'firmware') };
    await expectError(ana.api.teams.invite(another), 'already_invited');
    await ben.api.teams.answer(invite.id, true);
    await expectError(ana.api.teams.invite(another), 'already_on_team');
    await expectError(ana.api.teams.invite({ matchId: withCy.id, roleId }), 'role_full');
  });

  it('is sent once when the owner taps twice', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    const input = { matchId: made.id, roleId: roleFor(project, 'cad') };
    const taps = await Promise.allSettled([
      ana.api.teams.invite(input),
      ana.api.teams.invite(input),
    ]);
    expect(taps.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await ben.api.teams.invites()).toHaveLength(1);
  });

  it('starts a project together with someone you matched with, and they still have to accept', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    const { id: matchId, chatId } = await match(ana, ben);
    const project = await ana.api.projects.create(arm, { matchId, skill: 'cad' });
    expect(project.members).toHaveLength(1);
    const [invite] = await ben.api.teams.invites();
    expect(invite).toMatchObject({ skill: 'cad', chatId, project: { id: project.id } });
    await ben.api.teams.answer(invite!.id, true);
    expect(await memberNames(ana, project.id)).toEqual(['ana', 'ben']);
  });

  it('creates no project when the partner does not fit', async () => {
    const { ana, match: onProject } = await matchedOnProject();
    const [cy, dee] = await Promise.all([join('cy'), join('dee')]);
    const withCy = await match(ana, cy);
    const ofOthers = await match(cy, dee);
    const attempts = [
      [{ matchId: withCy.id, skill: 'music' as const }, 'invalid'],
      [{ matchId: onProject.id, skill: 'cad' as const }, 'invalid'],
      [{ matchId: ofOthers.id, skill: 'cad' as const }, 'not_found'],
    ] as const;
    for (const [partner, code] of attempts) {
      await expectError(ana.api.projects.create({ ...arm, title: 'Not made' }, partner), code);
    }
    expect((await ana.api.projects.mine()).map(({ title }) => title)).toEqual(['Arm']);
  });
});

describe('the last spot in a role', () => {
  it('goes to one of two people who accept at the same moment, and the other hears why', async () => {
    for (let round = 0; round < 6; round++) {
      const { ana, ben, cy, project, forBen, forCy } = await twoInvitesForOneSpot();
      const outcomes = await Promise.all([
        outcome(ben.api.teams.answer(forBen.id, true)),
        outcome(cy.api.teams.answer(forCy.id, true)),
      ]);
      expect(outcomes.sort()).toEqual(['joined', 'role_full']);
      const { members, roles } = await ana.api.projects.get(project.id);
      expect(members).toHaveLength(2);
      expect(roles).toMatchObject([{ spots: 1, filled: 1 }]);
      const statuses = await sql(
        'select status from invites where project_id = $1 order by status',
        [project.id],
      );
      expect(statuses).toEqual([{ status: 'accepted' }, { status: 'cancelled' }]);
    }
  });

  it('is said to be taken when you come later, too', async () => {
    const { ben, cy, forBen, forCy } = await twoInvitesForOneSpot();
    await ben.api.teams.answer(forBen.id, true);
    expect(await cy.api.teams.invites()).toEqual([]);
    await expectError(cy.api.teams.answer(forCy.id, true), 'role_full');
    await expectError(cy.api.teams.answer(forCy.id, false), 'invite_not_open');
  });

  it('cannot be taken twice by one person tapping twice', async () => {
    const { ana, ben, project, forBen } = await twoInvitesForOneSpot();
    const outcomes = await Promise.all([
      outcome(ben.api.teams.answer(forBen.id, true)),
      outcome(ben.api.teams.answer(forBen.id, true)),
    ]);
    expect(outcomes.sort()).toEqual(['invite_not_open', 'joined']);
    expect(await memberNames(ana, project.id)).toEqual(['ana', 'ben']);
  });

  it('cannot go to someone while the owner takes the role away', async () => {
    for (let round = 0; round < 4; round++) {
      const { ana, ben, project, forBen } = await twoInvitesForOneSpot();
      const [joined, changed] = await Promise.all([
        outcome(ben.api.teams.answer(forBen.id, true)),
        outcome(
          ana.api.projects
            .update(project.id, { ...arm, roles: [{ skill: 'music', spots: 1 }] })
            .then(() => {}),
        ),
      ]);
      // Whoever was first wins, and the other hears about it.
      expect([
        ['joined', 'role_in_use'],
        ['invite_not_open', 'joined'],
      ]).toContainEqual([joined, changed]);
    }
  });
});

describe('an invite that cannot be accepted any more', () => {
  it('stays cancelled when it is accepted at the same moment', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    const invite = await ana.api.teams.invite({
      matchId: made.id,
      roleId: roleFor(project, 'cad'),
    });
    // What cancelling does, held open until the answer is waiting for it.
    const connection = await database.connect();
    let answer: Promise<string>;
    try {
      await connection.query('begin');
      await connection.query(`update invites set status = 'cancelled' where id = $1`, [invite.id]);
      answer = outcome(ben.api.teams.answer(invite.id, true));
      const { rows } = await connection.query<{ pid: number }>('select pg_backend_pid() as pid');
      const isWaiting = async () =>
        (
          await sql('select from pg_stat_activity where $1 = any (pg_blocking_pids(pid))', [
            rows[0]!.pid,
          ])
        ).length > 0;
      while (!(await isWaiting())) await new Promise((resolve) => setTimeout(resolve, 20));
      await connection.query('commit');
    } finally {
      connection.release();
    }
    expect(await answer).toBe('invite_not_open');
    expect(await memberNames(ana, project.id)).toEqual(['ana']);
  });

  it('is cancelled when fewer spots leave no room for it', async () => {
    const {
      ana,
      ben,
      project,
      match: withBen,
    } = await matchedOnProject({
      ...arm,
      roles: [{ skill: 'cad', spots: 2 }],
    });
    const cy = await join('cy');
    const withCy = await match(ana, cy, project.id);
    const roleId = roleFor(project, 'cad');
    await addToTeam(ana, ben, withBen.id, roleId);
    const waiting = await ana.api.teams.invite({ matchId: withCy.id, roleId });

    const update = (spots: number) =>
      ana.api.projects.update(project.id, { ...arm, roles: [{ id: roleId, skill: 'cad', spots }] });
    await update(3);
    expect(await cy.api.teams.invites()).toHaveLength(1);
    await update(1);
    expect(await cy.api.teams.invites()).toEqual([]);
    expect(await outcome(cy.api.teams.answer(waiting.id, true))).toBe('role_full');
  });
});

describe('leaving and removing', () => {
  it('opens the role again and puts the project back in the deck', async () => {
    const { ana, ben, cy, project, roleId, forBen, withCy } = await twoInvitesForOneSpot();
    const looking = await join('looking');
    const inDeck = async () => names(await deckOf(looking, [ana]));
    expect(await inDeck()).toEqual(['Arm']);
    await ben.api.teams.answer(forBen.id, true);
    expect(await inDeck()).toEqual([]);
    expect(await ana.api.deck.cards({ mode: 'hiring', projectId: project.id })).toEqual([]);

    await ben.api.teams.leave(project.id);
    expect(await inDeck()).toEqual(['Arm']);
    expect(await memberNames(ana, project.id)).toEqual(['ana']);

    // Cy's invite was cancelled when the role filled up, so there is room for a new one.
    await addToTeam(ana, cy, withCy.id, roleId);
    await ana.api.teams.remove(project.id, cy.id);
    expect((await ana.api.projects.get(project.id)).roles).toMatchObject([{ filled: 0 }]);
  });

  it('is not possible for the owner, for strangers, or twice', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    const cy = await join('cy');
    await addToTeam(ana, ben, made.id, roleFor(project, 'cad'));
    await expectError(ana.api.teams.leave(project.id), 'not_allowed');
    await expectError(ana.api.teams.remove(project.id, ana.id), 'not_allowed');
    await expectError(ben.api.teams.remove(project.id, ana.id), 'not_allowed');
    await expectError(cy.api.teams.leave(project.id), 'not_found');
    await expectError(ana.api.teams.remove(project.id, cy.id), 'not_found');
    await expectError(cy.api.teams.leave(randomUUID()), 'not_found');
    await ben.api.teams.leave(project.id);
    await expectError(ben.api.teams.leave(project.id), 'not_found');
  });
});
