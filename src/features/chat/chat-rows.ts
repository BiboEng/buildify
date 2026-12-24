import type { ErrorCode } from '@/domain/errors';
import type { Message, PersonSummary, Timestamp } from '@/domain/types';
import type { OutgoingMessage } from '@/queries/outbox';

import { dayLabel } from './time-labels';

/** Messages further apart than this get their own name and time. */
const GROUP_GAP = 5 * 60 * 1000;

export interface MessageRow {
  kind: 'message';
  key: string;
  body: string;
  createdAt: Timestamp;
  /** Null when it is your own. */
  sender: PersonSummary | null;
  status: 'sent' | 'sending' | 'failed';
  failure: ErrorCode | null;
  /** The first of a few in a row by one person. Says who, in a team chat. */
  startsGroup: boolean;
  /** The last of a few in a row. Says when. */
  endsGroup: boolean;
}

export interface DayRow {
  kind: 'day';
  key: string;
  label: string;
}

export type ChatRow = MessageRow | DayRow;

type Ungrouped = Omit<MessageRow, 'startsGroup' | 'endsGroup'>;

function belongTogether(a: Ungrouped | undefined, b: Ungrouped | undefined, now: Date): boolean {
  if (!a || !b || a.sender?.id !== b.sender?.id) return false;
  const gap = Math.abs(Date.parse(a.createdAt) - Date.parse(b.createdAt));
  return gap < GROUP_GAP && dayLabel(a.createdAt, now) === dayLabel(b.createdAt, now);
}

/**
 * Everything the list shows, newest first because the list is upside down. Messages this phone is
 * still sending come before all others.
 */
export function chatRows(
  messages: Message[],
  outgoing: OutgoingMessage[],
  myId: string,
  now = new Date(),
): ChatRow[] {
  const arrived = new Set(messages.map(({ id }) => id));
  const items: Ungrouped[] = [
    // For a moment, a message that was just sent is in both lists.
    ...outgoing
      .filter(({ id }) => !arrived.has(id))
      .map(({ id, body, createdAt, failure }): Ungrouped => ({
        kind: 'message',
        key: id,
        body,
        createdAt,
        sender: null,
        status: failure ? 'failed' : 'sending',
        failure,
      })),
    ...messages.map(({ id, body, createdAt, sender }): Ungrouped => ({
      kind: 'message',
      key: id,
      body,
      createdAt,
      sender: sender.id === myId ? null : sender,
      status: 'sent',
      failure: null,
    })),
  ];

  return items.flatMap((item, index): ChatRow[] => {
    const newer = items[index - 1];
    const older = items[index + 1];
    const row: MessageRow = {
      ...item,
      startsGroup: !belongTogether(older, item, now),
      endsGroup: !belongTogether(item, newer, now),
    };
    const day = dayLabel(item.createdAt, now);
    const isFirstOfDay = !older || dayLabel(older.createdAt, now) !== day;
    return isFirstOfDay ? [row, { kind: 'day', key: `day:${item.key}`, label: day }] : [row];
  });
}

/** How many messages by other people came in after the one with this key. */
export function missedSince(rows: ChatRow[], key: string): number {
  const seen = rows.findIndex((row) => row.key === key);
  // One of your own that was still going out can be deleted, and then there is nothing to count from.
  if (seen < 0) return 0;
  return rows.slice(0, seen).filter((row) => row.kind === 'message' && row.sender !== null).length;
}
