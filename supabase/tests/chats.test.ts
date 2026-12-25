import { randomUUID } from 'node:crypto';

import type { Message } from '@/domain/types';
import { LIMITS } from '@/domain/validation';

import { sql } from './support/local-supabase';
import {
  addToTeam,
  cleanUp,
  expectError,
  join,
  match,
  matchedOnProject,
  roleFor,
  type Person,
} from './support/people';

afterAll(cleanUp);

const say = (person: Person, chatId: string, body: string): Promise<Message> =>
  person.api.chats.send({ id: randomUUID(), chatId, body });

/** Two people with an empty chat. */
async function newChat() {
  const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
  return { ana, ben, chatId: (await match(ana, ben)).chatId };
}

const bodies = ({ messages }: { messages: Message[] }) => messages.map(({ body }) => body);

/** Everything in a chat, page by page, newest first. */
async function readAll(person: Person, chatId: string) {
  const pages: string[][] = [];
  let cursor: string | null = null;
  do {
    const page: Awaited<ReturnType<Person['api']['chats']['messages']>> =
      await person.api.chats.messages(chatId, cursor);
    pages.push(bodies(page));
    cursor = page.nextCursor;
  } while (cursor);
  return pages;
}

describe('a chat', () => {
  it('starts empty, dated from the match', async () => {
    const { ana, ben, chatId } = await newChat();
    const chat = await ana.api.chats.get(chatId);
    expect(chat).toEqual({
      kind: 'direct',
      id: chatId,
      matchId: expect.any(String),
      // Ana's like completed the match, so she saw it happen.
      isNew: false,
      matchedAt: chat.lastActivityAt,
      person: { id: ben.id, name: 'ben', photoUrl: null },
      project: null,
      lastMessage: null,
      unreadCount: 0,
      lastActivityAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/),
    });
    expect(await ana.api.chats.messages(chatId)).toEqual({ messages: [], nextCursor: null });
  });

  it('shows both people the same messages, newest first', async () => {
    const { ana, ben, chatId } = await newChat();
    const sent = await say(ana, chatId, '  Hi Ben \r\n\r\n\r\n\r\nFree on Tuesday?  ');
    expect(sent).toEqual({
      id: expect.any(String),
      chatId,
      sender: { id: ana.id, name: 'ana', photoUrl: null },
      body: 'Hi Ben\n\nFree on Tuesday?',
      createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/),
    });
    const answer = await say(ben, chatId, 'After six 🛠️');
    for (const person of [ana, ben]) {
      expect(await person.api.chats.messages(chatId)).toEqual({
        messages: [answer, sent],
        nextCursor: null,
      });
    }
  });

  it('comes first in the list when something was said in it last', async () => {
    const [ana, ben, cy] = await Promise.all([join('ana'), join('ben'), join('cy')]);
    const withBen = await match(ana, ben);
    const withCy = await match(ana, cy);
    const order = async () => (await ana.api.chats.list()).map(({ id }) => id);
    expect(await order()).toEqual([withCy.chatId, withBen.chatId]);
    await say(ben, withBen.chatId, 'Hello');
    expect(await order()).toEqual([withBen.chatId, withCy.chatId]);
  });
});

describe('unread messages', () => {
  it('are counted until you read them, and never include your own', async () => {
    const { ana, ben, chatId } = await newChat();
    await say(ana, chatId, 'One');
    await say(ana, chatId, 'Two');
    expect((await ana.api.chats.get(chatId)).unreadCount).toBe(0);
    expect(await ben.api.chats.get(chatId)).toMatchObject({
      unreadCount: 2,
      lastMessage: { senderId: ana.id, senderName: 'ana', body: 'Two' },
    });

    await ben.api.chats.markRead(chatId);
    expect((await ben.api.chats.get(chatId)).unreadCount).toBe(0);
    await say(ana, chatId, 'Three');
    expect((await ben.api.chats.list())[0]!.unreadCount).toBe(1);
    // Answering means you have seen what came before.
    await say(ben, chatId, 'Four');
    expect((await ben.api.chats.get(chatId)).unreadCount).toBe(0);
    expect((await ana.api.chats.get(chatId)).unreadCount).toBe(1);
  });

  it('can be marked as read twice, and in an empty chat', async () => {
    const { ana, chatId } = await newChat();
    await ana.api.chats.markRead(chatId);
    await ana.api.chats.markRead(chatId);
    expect((await ana.api.chats.get(chatId)).unreadCount).toBe(0);
  });

  it('does not lose one that arrives at the very moment you read', async () => {
    const { ana, ben, chatId } = await newChat();
    await say(ana, chatId, 'First');
    for (let i = 0; i < 10; i++) {
      await Promise.all([say(ana, chatId, `Message ${i}`), ben.api.chats.markRead(chatId)]);
      const { unreadCount } = await ben.api.chats.get(chatId);
      const [seen] = await sql<{ unseen: number }>(
        `select count(*)::int as unseen from messages
         where chat_id = $1
           and created_at > (select read_at from chat_reads where chat_id = $1 and person_id = $2)`,
        [chatId, ben.id],
      );
      expect(unreadCount).toBe(seen!.unseen);
      await ben.api.chats.markRead(chatId);
      expect((await ben.api.chats.get(chatId)).unreadCount).toBe(0);
    }
  });
});

describe('sending', () => {
  it('posts a retried message once, also when the retry overtakes the first try', async () => {
    const { ana, chatId } = await newChat();
    const message = { id: randomUUID(), chatId, body: 'Only once' };
    const answers = await Promise.all(Array.from({ length: 5 }, () => ana.api.chats.send(message)));
    answers.push(await ana.api.chats.send(message));
    for (const answer of answers) expect(answer).toEqual(answers[0]);
    expect(await readAll(ana, chatId)).toEqual([['Only once']]);
  });

  it('keeps the first text when the same id comes with another one', async () => {
    const { ana, chatId } = await newChat();
    const id = randomUUID();
    await ana.api.chats.send({ id, chatId, body: 'First' });
    expect((await ana.api.chats.send({ id, chatId, body: 'Second' })).body).toBe('First');
  });

  it("refuses an id that belongs to someone else's message or another chat", async () => {
    const { ana, ben, chatId } = await newChat();
    const { id } = await say(ana, chatId, 'Mine');
    await expectError(ben.api.chats.send({ id, chatId, body: 'Not yours' }), 'invalid');
    const cy = await join('cy');
    const other = await match(ana, cy);
    await expectError(ana.api.chats.send({ id, chatId: other.chatId, body: 'Here' }), 'invalid');
  });

  it('refuses a message that is empty or too long, in the app and in the database', async () => {
    const { ana, chatId } = await newChat();
    const long = 'x'.repeat(LIMITS.message + 1);
    for (const body of ['', ' \n ', long]) {
      await expectError(say(ana, chatId, body), 'invalid');
      const args = { p_id: randomUUID(), p_chat_id: chatId, p_body: body };
      expect((await ana.client.rpc('send_message', args)).error?.code).toBe('23514');
    }
    expect((await say(ana, chatId, 'x'.repeat(LIMITS.message))).body).toHaveLength(LIMITS.message);
  });

  it('puts messages that are sent at the same moment one after the other', async () => {
    const { ana, ben, chatId } = await newChat();
    await Promise.all(
      Array.from({ length: 30 }, (_, i) => say(i % 2 ? ana : ben, chatId, `Message ${i}`)),
    );
    const { messages } = await ana.api.chats.messages(chatId);
    const times = messages.map(({ createdAt }) => createdAt);
    expect(new Set(times).size).toBe(30);
    expect([...times].sort().reverse()).toEqual(times);
  });

  it('never goes back in time, even if the clock of the server does', async () => {
    const { ana, chatId } = await newChat();
    const first = await say(ana, chatId, 'From the future');
    await sql(`update messages set created_at = now() + interval '1 hour' where id = $1`, [
      first.id,
    ]);
    await say(ana, chatId, 'After that');
    expect(await readAll(ana, chatId)).toEqual([['After that', 'From the future']]);
  });
});

describe('older messages', () => {
  it('come in pages of 30, without gaps or repeats', async () => {
    const { ana, ben, chatId } = await newChat();
    for (let i = 0; i < 65; i++) await say(ana, chatId, `${i}`);
    const pages = await readAll(ben, chatId);
    expect(pages.map((page) => page.length)).toEqual([30, 30, 5]);
    expect(pages.flat()).toEqual(Array.from({ length: 65 }, (_, i) => `${64 - i}`));
  });

  it('end without an empty page when the last one is exactly full', async () => {
    const { ana, chatId } = await newChat();
    for (let i = 0; i < 30; i++) await say(ana, chatId, `${i}`);
    expect((await readAll(ana, chatId)).map((page) => page.length)).toEqual([30]);
  });

  it('stay in place when new ones arrive while you scroll back', async () => {
    const { ana, ben, chatId } = await newChat();
    for (let i = 0; i < 40; i++) await say(ana, chatId, `${i}`);
    const first = await ben.api.chats.messages(chatId);
    await say(ana, chatId, 'New');
    const second = await ben.api.chats.messages(chatId, first.nextCursor);
    expect(bodies(second)).toEqual(Array.from({ length: 10 }, (_, i) => `${9 - i}`));
  });
});

describe('who can read a chat', () => {
  const tryEverything = async (person: Person, chatId: string) => {
    await expectError(person.api.chats.get(chatId), 'not_found');
    await expectError(person.api.chats.messages(chatId), 'not_found');
    await expectError(say(person, chatId, 'Let me in'), 'not_found');
    await expectError(person.api.chats.markRead(chatId), 'not_found');
    expect((await person.api.chats.list()).map(({ id }) => id)).not.toContain(chatId);
  };

  it('is only the two people who matched', async () => {
    const { ana, chatId } = await newChat();
    await say(ana, chatId, 'Just for you');
    await tryEverything(await join('stranger'), chatId);
    await tryEverything(ana, randomUUID());
  });

  it('is nobody any more after either of them unmatches or blocks', async () => {
    for (const end of ['unmatch', 'block'] as const) {
      const [ana, ben] = await Promise.all([join('ana'), join('ben')]);
      const { id, chatId } = await match(ana, ben);
      await say(ana, chatId, 'Bye');
      if (end === 'unmatch') await ana.api.safety.unmatch(id);
      else await ana.api.safety.block(ben.id);
      await tryEverything(ana, chatId);
      await tryEverything(ben, chatId);
      // Unblocking does not bring it back.
      if (end === 'block') await ana.api.safety.unblock(ben.id);
      await tryEverything(ben, chatId);
    }
  });

  it('is the team, from the moment someone joins until they leave or are removed', async () => {
    const { ana, ben, project, match: made } = await matchedOnProject();
    const cad = roleFor(project, 'cad');
    const teamChatId = project.teamChatId!;
    await say(ana, teamChatId, 'Before Ben');
    await tryEverything(ben, teamChatId);

    await addToTeam(ana, ben, made.id, cad);
    // They can read what was said before, but it does not count as unread.
    expect(await ben.api.chats.get(teamChatId)).toMatchObject({
      kind: 'team',
      memberCount: 2,
      unreadCount: 0,
      lastMessage: { body: 'Before Ben' },
    });
    await say(ana, teamChatId, 'Welcome');
    expect((await ben.api.chats.get(teamChatId)).unreadCount).toBe(1);

    await ben.api.teams.leave(project.id);
    await tryEverything(ben, teamChatId);
    await addToTeam(ana, ben, made.id, cad);
    expect((await ben.api.chats.get(teamChatId)).unreadCount).toBe(0);
    await ana.api.teams.remove(project.id, ben.id);
    await tryEverything(ben, teamChatId);
    // The two can still talk to each other.
    expect((await ben.api.chats.list()).map(({ id }) => id)).toEqual([made.chatId]);
  });
});
