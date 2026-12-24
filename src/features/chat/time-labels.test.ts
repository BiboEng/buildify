import { dayLabel, shortTimeLabel, timeLabel } from './time-labels';

// A Wednesday. Local time, so these pass in every time zone.
const NOW = new Date(2026, 5, 17, 9, 30);
const at = (...parts: [year: number, month: number, day: number, hour: number, minute: number]) =>
  new Date(...parts).toISOString();

it.each([
  [at(2026, 5, 17, 9, 29), 'Today'],
  // The server's clock can be a little ahead of the phone's.
  [at(2026, 5, 17, 9, 31), 'Today'],
  [at(2026, 5, 16, 23, 59), 'Yesterday'],
  [at(2026, 5, 15, 12, 0), 'Monday'],
  [at(2026, 5, 11, 0, 0), 'Thursday'],
  [at(2026, 5, 10, 23, 59), 'June 10'],
  [at(2025, 11, 31, 12, 0), 'December 31, 2025'],
])('names the day of %s', (timestamp, label) => {
  expect(dayLabel(timestamp, NOW)).toBe(label);
});

it.each([
  [at(2026, 5, 17, 8, 5), timeLabel(at(2026, 5, 17, 8, 5))],
  [at(2026, 5, 16, 23, 59), 'Yesterday'],
  [at(2026, 5, 15, 12, 0), 'Mon'],
  [at(2026, 5, 10, 12, 0), 'Jun 10'],
  [at(2025, 11, 31, 12, 0), 'Dec 31, 2025'],
])('shortens %s for a list', (timestamp, label) => {
  expect(shortTimeLabel(timestamp, NOW)).toBe(label);
});
