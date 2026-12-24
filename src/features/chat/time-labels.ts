import type { Timestamp } from '@/domain/types';

const DAY = 24 * 60 * 60 * 1000;

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Days on the phone's own calendar, so a message from late last night was yesterday. */
function daysAgo(date: Date, now: Date): number {
  // Rounded, because a day has 23 or 25 hours when the clocks change.
  return Math.round((startOfDay(now) - startOfDay(date)) / DAY);
}

const yearIfOld = (date: Date, now: Date) =>
  date.getFullYear() === now.getFullYear() ? undefined : 'numeric';

/** "10:42" or "10:42 AM", the way this phone writes it. */
export function timeLabel(timestamp: Timestamp): string {
  return new Date(timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** Between the messages of two days. */
export function dayLabel(timestamp: Timestamp, now = new Date()): string {
  const date = new Date(timestamp);
  const days = daysAgo(date, now);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  // From a week ago on, the weekday alone could mean two different days.
  if (days < 7) return date.toLocaleDateString('en', { weekday: 'long' });
  return date.toLocaleDateString('en', {
    day: 'numeric',
    month: 'long',
    year: yearIfOld(date, now),
  });
}

/** Beside a chat in a list, where there is only room for a word. */
export function shortTimeLabel(timestamp: Timestamp, now = new Date()): string {
  const date = new Date(timestamp);
  const days = daysAgo(date, now);
  if (days <= 0) return timeLabel(timestamp);
  if (days === 1) return 'Yesterday';
  if (days < 7) return date.toLocaleDateString('en', { weekday: 'short' });
  return date.toLocaleDateString('en', {
    day: 'numeric',
    month: 'short',
    year: yearIfOld(date, now),
  });
}
