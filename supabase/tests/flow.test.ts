import { randomUUID } from 'node:crypto';

import { cleanUp, deckOf, join, like, Listener, names, roleFor } from './support/people';

afterAll(cleanUp);

/** The whole app, the way three people would use it on three phones. */
it('takes three strangers from signing up to a team of three with a group chat', async () => {
  const [ines, theo, maya] = await Promise.all([
    join('Ines', { intent: 'has_project', skills: ['robotics'], city: 'Montreal' }),
    join('Theo', { skills: ['cad', 'mechanical-design'], city: 'Montreal' }),
    join('Maya', { skills: ['pcb-design', 'firmware'], city: 'Toronto' }),
  ]);
  const everyone = [ines, theo, maya];

  const project = await ines.api.projects.create({
    title: 'Rover arm',
    pitch: 'An arm that can hold an egg.',
    description: 'Five joints.\n\nWe meet on Tuesdays.',
    stage: 'prototype',
    isRemote: false,
    city: 'Montreal',
    school: null,
    links: ['github.com/example/arm'],
    roles: [
      { skill: 'cad', spots: 1 },
      { skill: 'firmware', spots: 1 },
    ],
  });
  expect(project).toMatchObject({
    links: ['https://github.com/example/arm'],
    owner: { id: ines.id, name: 'Ines', photoUrl: null },
    members: [{ isOwner: true, skill: null }],
  });
  const hiring = { mode: 'hiring', projectId: project.id } as const;

  // Theo and Maya find the project and like it. Nobody is told.
  for (const person of [theo, maya]) {
    const [card] = await deckOf(person, everyone);
    expect(card).toMatchObject({ kind: 'project', project: { title: 'Rover arm' } });
    expect(await like(person, ines.id, project.id)).toEqual({ match: null });
  }

  // Ines goes through people for her project and likes them back.
  expect(names(await deckOf(ines, everyone, hiring))).toEqual(['Theo', 'Maya']);
  const live = await Listener.on(theo);
  const withTheo = (await like(ines, theo.id, project.id)).match!;
  const withMaya = (await like(ines, maya.id, project.id)).match!;
  await live.until((events) => events.some(({ type }) => type === 'chats'));

  // They talk, live.
  live.clear();
  const hello = { id: randomUUID(), chatId: withTheo.chatId, body: 'Hi Theo! Free on Tuesday?' };
  await ines.api.chats.send(hello);
  await live.until((events) => events.some(({ type }) => type === 'message'));
  expect(live.events).toEqual([{ type: 'message', chatId: withTheo.chatId }]);
  expect(await theo.api.chats.list()).toMatchObject([
    { kind: 'direct', unreadCount: 1, person: { name: 'Ines' }, project: { title: 'Rover arm' } },
  ]);
  const { messages } = await theo.api.chats.messages(withTheo.chatId);
  expect(messages).toMatchObject([{ body: hello.body, sender: { name: 'Ines' } }]);

  // Both get an invite and join.
  await ines.api.teams.invite({ matchId: withTheo.id, roleId: roleFor(project, 'cad') });
  await ines.api.teams.invite({ matchId: withMaya.id, roleId: roleFor(project, 'firmware') });
  for (const person of [theo, maya]) {
    const [invite] = await person.api.teams.invites();
    expect(invite).toMatchObject({ from: { name: 'Ines' }, project: { title: 'Rover arm' } });
    await person.api.teams.answer(invite!.id, true);
  }

  const team = await maya.api.projects.get(project.id);
  expect(team.members.map(({ person, skill }) => [person.name, skill])).toEqual([
    ['Ines', null],
    ['Theo', 'cad'],
    ['Maya', 'firmware'],
  ]);

  // The group chat reaches everyone.
  live.clear();
  await maya.api.chats.send({ id: randomUUID(), chatId: team.teamChatId!, body: 'Hello team' });
  await live.until((events) => events.some(({ type }) => type === 'message'));
  live.close();
  for (const person of [ines, theo]) {
    const chats = await person.api.chats.list();
    expect(chats.find((chat) => chat.kind === 'team')).toMatchObject({
      id: team.teamChatId,
      memberCount: 3,
      unreadCount: 1,
      lastMessage: { body: 'Hello team', senderName: 'Maya' },
    });
  }

  // With every role filled, nobody new sees the project.
  const late = await join('Late', { skills: ['cad'] });
  expect(names(await deckOf(late, [...everyone, late]))).not.toContain('Rover arm');
});
