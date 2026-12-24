import { randomUUID } from 'node:crypto';

import { sql } from './support/local-supabase';
import {
  addToTeam,
  arm,
  cleanUp,
  deckOf,
  expectError,
  join,
  like,
  match,
  matchedOnProject,
  names,
  roleFor,
  type Person,
} from './support/people';

afterAll(cleanUp);

const say = (person: Person, chatId: string, body: string) =>
  person.api.chats.send({ id: randomUUID(), chatId, body });

describe('blocking', () => {
  it('hides both people from each other everywhere, whoever did it', async () => {
    for (const blockedByOwner of [true, false]) {
      const { ana, ben, project, match: made } = await matchedOnProject();
      const [byThemselves, second] = await Promise.all([
        match(ana, ben),
        ana.api.projects.create({ ...arm, title: 'Leg' }),
      ]);
      await addToTeam(ana, ben, made.id, roleFor(project, 'cad'));
      await ana.api.teams.invite({ matchId: byThemselves.id, roleId: roleFor(second, 'cad') });
      const [blocker, blocked] = blockedByOwner ? [ana, ben] : [ben, ana];
      await blocker.api.safety.block(blocked.id);

      for (const [me, them] of [
        [ana, ben],
        [ben, ana],
      ] as const) {
        await expectError(me.api.profiles.get(them.id), 'not_found');
        expect(await deckOf(me, [them])).toEqual([]);
        await expectError(like(me, them.id), 'not_found');
        await expectError(like(me, them.id, second.id), 'not_found');
        for (const chatId of [made.chatId, byThemselves.chatId]) {
          await expectError(me.api.chats.messages(chatId), 'not_found');
          await expectError(say(me, chatId, 'Hello?'), 'not_found');
        }
        expect(await me.api.teams.invites()).toEqual([]);
        await expectError(me.api.safety.unmatch(made.id), 'not_found');
        expect(JSON.stringify(await me.api.projects.mine())).not.toContain(them.id);
        expect(JSON.stringify(await me.api.chats.list())).not.toContain(them.id);
      }

      // Ben is off the team, cannot see either project, and does not get back into the group chat.
      for (const { id } of [project, second]) {
        await expectError(ben.api.projects.get(id), 'not_found');
      }
      await expectError(ben.api.chats.messages(project.teamChatId!), 'not_found');
      expect((await ana.api.projects.get(project.id)).members).toHaveLength(1);
      const hiring = { mode: 'hiring', projectId: project.id } as const;
      expect(await deckOf(ana, [ben], hiring)).toEqual([]);

      // Only the person who did it can see that it happened.
      expect(await blocker.api.safety.blocked()).toEqual([
        { id: blocked.id, name: blocked.name, photoUrl: null },
      ]);
      expect(await blocked.api.safety.blocked()).toEqual([]);
    }
  });

  it("keeps two people on someone else's team, and hides what they write from each other", async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    const cy = await join('cy');
    const withCy = await match(ana, cy, project.id);
    await addToTeam(ana, ben, made.id, roleFor(project, 'cad'));
    await addToTeam(ana, cy, withCy.id, roleFor(project, 'firmware'));
    const chatId = project.teamChatId!;
    await say(ana, chatId, 'From Ana');
    await say(ben, chatId, 'From Ben');

    await cy.api.safety.block(ben.id);
    await say(cy, chatId, 'From Cy');
    const read = async (person: Person) =>
      (await person.api.chats.messages(chatId)).messages.map(({ body }) => body);
    expect(await read(ana)).toEqual(['From Cy', 'From Ben', 'From Ana']);
    expect(await read(ben)).toEqual(['From Ben', 'From Ana']);
    expect(await read(cy)).toEqual(['From Cy', 'From Ana']);
    // Not in the preview, the count or the list of members either.
    expect(await ben.api.chats.get(chatId)).toMatchObject({
      lastMessage: { body: 'From Ben' },
      unreadCount: 0,
    });
    const team = async (person: Person) =>
      (await person.api.projects.get(project.id)).members.map((member) => member.person.name);
    expect(await team(ana)).toEqual(['ana', 'ben', 'cy']);
    expect(await team(ben)).toEqual(['ana', 'ben']);
    expect(await team(cy)).toEqual(['ana', 'cy']);
  });

  it('can be taken back, but what it ended stays ended', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben', { intent: 'both' })]);
    const { chatId } = await match(ana, ben);
    const project = await ben.api.projects.create(arm);
    await ana.api.safety.block(ben.id);
    // Only the person who blocked can unblock.
    await ben.api.safety.unblock(ana.id);
    await expectError(ben.api.profiles.get(ana.id), 'not_found');
    await ana.api.safety.unblock(ben.id);
    expect(await ana.api.safety.blocked()).toEqual([]);
    expect((await ben.api.profiles.get(ana.id)).name).toBe('ana');
    await expectError(ana.api.chats.get(chatId), 'not_found');
    // They matched before, so not that again. The project is new to Ana.
    expect(names(await deckOf(ana, [ben]))).toEqual(['Arm']);
    expect((await match(ben, ana, project.id)).chatId).not.toBe(chatId);
  });

  it('can be done twice, by both, and to someone you never met, but not to yourself', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    await ana.api.safety.block(ben.id);
    await ana.api.safety.block(ben.id);
    await ben.api.safety.block(ana.id);
    expect(await ana.api.safety.blocked()).toHaveLength(1);
    // Ana taking hers back is not enough while Ben's is still there.
    await ana.api.safety.unblock(ben.id);
    await expectError(ana.api.profiles.get(ben.id), 'not_found');
    await expectError(ana.api.safety.block(ana.id), 'invalid');
    await expectError(ana.api.safety.block(randomUUID()), 'not_found');
  });

  it('wins when it happens at the same moment as a swipe or an answer', async () => {
    for (let round = 0; round < 6; round++) {
      const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
      await like(ben, ana.id);
      await Promise.allSettled([like(ana, ben.id), ben.api.safety.block(ana.id)]);
      expect(await ana.api.chats.list()).toEqual([]);
      expect(await ben.api.chats.list()).toEqual([]);
    }
    for (let round = 0; round < 6; round++) {
      const { ana, ben, project, match: made } = await matchedOnProject();
      const roleId = roleFor(project, 'cad');
      const invite = await ana.api.teams.invite({ matchId: made.id, roleId });
      await Promise.allSettled([
        ben.api.teams.answer(invite.id, true),
        ana.api.safety.block(ben.id),
      ]);
      expect((await ana.api.projects.get(project.id)).members).toHaveLength(1);
      await expectError(ben.api.chats.get(project.teamChatId!), 'not_found');
    }
  });
});

describe('unmatching', () => {
  it('closes the chat for both, cancels the invite, and is for good', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    const roleId = roleFor(project, 'cad');
    const invite = await ana.api.teams.invite({ matchId: made.id, roleId });
    await ben.api.safety.unmatch(made.id);
    for (const person of [ana, ben]) {
      await expectError(person.api.chats.get(made.chatId), 'not_found');
      expect(await person.api.teams.invites()).toEqual([]);
      await expectError(person.api.safety.unmatch(made.id), 'not_found');
    }
    await expectError(ben.api.teams.answer(invite.id, true), 'invite_not_open');
    await expectError(ana.api.teams.invite({ matchId: made.id, roleId }), 'not_found');
    expect(await like(ben, ana.id, project.id)).toEqual({ match: null });
    expect(await deckOf(ben, [ana])).toEqual([]);
    // They did not block each other, so they can still see each other's profile.
    expect((await ana.api.profiles.get(ben.id)).name).toBe('ben');
  });

  it('leaves someone who already joined on the team', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    await addToTeam(ana, ben, made.id, roleFor(project, 'cad'));
    await ana.api.safety.unmatch(made.id);
    expect((await ben.api.chats.list()).map(({ kind }) => kind)).toEqual(['team']);
    expect((await ana.api.projects.get(project.id)).members).toHaveLength(2);
  });
});

describe('reporting', () => {
  const reportsAbout = (person: Person) =>
    sql(
      `select reporter_id, project_id, message_id, reason, details from reports
       where person_id = $1 order by created_at`,
      [person.id],
    );

  it('saves who, what and why, for the people who run Buildify', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    const message = await say(ana, made.chatId, 'Buy my course');
    await ben.api.safety.report({
      personId: ana.id,
      projectId: project.id,
      messageId: message.id,
      reason: 'spam',
      details: 'Second time this week.',
    });
    await ben.api.safety.report({ personId: ana.id, reason: 'under_18', details: '' });
    const none = { project_id: null, message_id: null };
    expect(await reportsAbout(ana)).toEqual([
      {
        reporter_id: ben.id,
        project_id: project.id,
        message_id: message.id,
        reason: 'spam',
        details: 'Second time this week.',
      },
      { reporter_id: ben.id, ...none, reason: 'under_18', details: '' },
    ]);
  });

  it('works for someone you blocked, or who blocked you', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    await ana.api.safety.block(ben.id);
    await ana.api.safety.report({ personId: ben.id, reason: 'harassment', details: '' });
    await ben.api.safety.report({ personId: ana.id, reason: 'other', details: '' });
    expect(await reportsAbout(ben)).toHaveLength(1);
    expect(await reportsAbout(ana)).toHaveLength(1);
  });

  it('goes through without a project or message that is gone', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    await ben.api.safety.report({
      personId: ana.id,
      projectId: randomUUID(),
      messageId: randomUUID(),
      reason: 'fake_profile',
      details: '',
    });
    expect(await reportsAbout(ana)).toMatchObject([{ project_id: null, message_id: null }]);
  });

  it('is refused about yourself, about nobody, and with too many words', async () => {
    const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
    const report = (personId: string, details = '') =>
      ana.api.safety.report({ personId, reason: 'other', details });
    await expectError(report(ana.id), 'invalid');
    await expectError(report(randomUUID()), 'not_found');
    await expectError(report(ben.id, 'x'.repeat(1001)), 'invalid');
    expect(await reportsAbout(ben)).toEqual([]);
  });
});
