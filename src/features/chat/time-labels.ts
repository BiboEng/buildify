import type { Timestamp } from '@/domain/types';

const DAY = 24 * 60 * 60 * 1000;

/** Made once, because making a formatter is slow on Android and a chat needs hundreds of labels. */
const clock = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' });
const english = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en', options);
const LONG = {
  weekday: english({ weekday: 'long' }),
  date: english({ day: 'numeric', month: 'long' }),
  dateAndYear: english({ day: 'numeric', month: 'long', year: 'numeric' }),
};
const SHORT = {
  weekday: english({ weekday: 'short' }),
  date: english({ day: 'numeric', month: 'short' }),
  dateAndYear: english({ day: 'numeric', month: 'short', year: 'numeric' }),
};

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Days on the phone's own calendar, so a message from late last night was yesterday. */
function daysAgo(date: Date, now: Date): number {
  // Rounded, because a day has 23 or 25 hours when the clocks change.
  return Math.round((startOfDay(now) - startOfDay(date)) / DAY);
}

export function isSameDay(a: Timestamp, b: Timestamp): boolean {
  return startOfDay(new Date(a)) === startOfDay(new Date(b));
}

function olderDay(date: Date, now: Date, formats: typeof LONG): string {
  const days = daysAgo(date, now);
  if (days === 1) return 'Yesterday';
  // From a week ago on, the weekday alone could mean two different days.
  if (days < 7) return formats.weekday.format(date);
  const isThisYear = date.getFullYear() === now.getFullYear();
  return (isThisYear ? formats.date : formats.dateAndYear).format(date);
}

/** "10:42" or "10:42 AM", the way this phone writes it. */
export function timeLabel(timestamp: Timestamp): string {
  return clock.format(new Date(timestamp));
}

/** Between the messages of two days. */
export function dayLabel(timestamp: Timestamp, now = new Date()): string {
  const date = new Date(timestamp);
  return daysAgo(date, now) <= 0 ? 'Today' : olderDay(date, now, LONG);
}

/** Beside a chat in a list, where there is only room for a word. */
export function shortTimeLabel(timestamp: Timestamp, now = new Date()): string {
  const date = new Date(timestamp);
  return daysAgo(date, now) <= 0 ? timeLabel(timestamp) : olderDay(date, now, SHORT);
}
