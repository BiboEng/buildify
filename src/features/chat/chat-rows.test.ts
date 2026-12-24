import type { Message } from '@/domain/types';
import type { OutgoingMessage } from '@/queries/outbox';

import { chatRows, missedSince, type ChatRow } from './chat-rows';

const NOW = new Date(2026, 5, 17, 9, 30);
const ME = 'robin';

/** The body is also the id. `minutesAgo` counts back from half past nine in the morning. */
function message(body: string, senderId: string, minutesAgo: number): Message {
  return {
    id: body,
    chatId: 'chat',
    body,
    sender: { id: senderId, name: senderId, photoUrl: null },
    createdAt: new Date(NOW.getTime() - minutesAgo * 60_000).toISOString(),
  };
}

const waiting = (body: string, failure: OutgoingMessage['failure'] = null): OutgoingMessage => ({
  id: body,
  chatId: 'chat',
  body,
  createdAt: NOW.toISOString(),
  failure,
});

const summary = (rows: ChatRow[]) =>
  rows.map((row) =>
    row.kind === 'day'
      ? `-- ${row.label}`
      : [row.body, row.startsGroup && 'starts', row.endsGroup && 'ends'].filter(Boolean).join(' '),
  );

it('groups messages by the same person that are close together', () => {
  const rows = chatRows(
    [message('c', 'tess', 1), message('b', 'tess', 3), message('a', 'tess', 20)],
    [],
    ME,
    NOW,
  );
  expect(summary(rows)).toEqual(['c ends', 'b starts', 'a starts ends', '-- Today']);
});

it('starts a new group when someone else writes', () => {
  const rows = chatRows([message('b', 'kit', 1), message('a', 'tess', 2)], [], ME, NOW);
  expect(summary(rows)).toEqual(['b starts ends', 'a starts ends', '-- Today']);
});

it('puts the day above its first message and never groups across midnight', () => {
  const minutesSinceMidnight = 9 * 60 + 30;
  const rows = chatRows(
    [
      message('after', 'tess', minutesSinceMidnight - 1),
      message('before', 'tess', minutesSinceMidnight + 1),
    ],
    [],
    ME,
    NOW,
  );
  expect(summary(rows)).toEqual([
    'after starts ends',
    '-- Today',
    'before starts ends',
    '-- Yesterday',
  ]);
});

it('says which messages are yours without repeating who you are', () => {
  const [mine, theirs] = chatRows([message('b', ME, 1), message('a', 'tess', 2)], [], ME, NOW);
  expect(mine).toMatchObject({ body: 'b', sender: null });
  expect(theirs).toMatchObject({ body: 'a', sender: { id: 'tess' } });
});

it('shows unsent messages last, and only once when they have just arrived', () => {
  const rows = chatRows(
    [message('sent', ME, 1)],
    [waiting('failed', 'offline'), waiting('on its way'), waiting('sent')],
    ME,
    NOW,
  );
  expect(rows).toMatchObject([
    { body: 'failed', status: 'failed', failure: 'offline' },
    { body: 'on its way', status: 'sending' },
    { body: 'sent', status: 'sent' },
    { kind: 'day', label: 'Today' },
  ]);
});

it('counts what other people wrote since you scrolled up', () => {
  const messages = [message('d', 'tess', 1), message('c', ME, 2), message('b', 'kit', 3)];
  const rows = chatRows([...messages, message('a', 'tess', 4)], [], ME, NOW);
  expect(missedSince(rows, 'a')).toBe(2);
  expect(missedSince(rows, 'd')).toBe(0);
  expect(missedSince(rows, 'deleted')).toBe(0);
});
