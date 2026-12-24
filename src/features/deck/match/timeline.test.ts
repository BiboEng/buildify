import { motion } from '@/theme';

import { MOMENT, progressAt } from './timeline';

it('plays its parts in order and is over in time', () => {
  const { board, start, traces, solder, light, words, buttons } = MOMENT;
  expect(start[0]).toBeLessThan(traces[0] + 1);
  expect(traces[0]).toBeGreaterThanOrEqual(board[1]);
  // The current arrives, solder closes the gap, and only then does the LED come on.
  expect(solder[0]).toBeGreaterThanOrEqual(traces[1]);
  expect(light).toBeGreaterThanOrEqual(solder[1]);
  expect(words[0]).toBeGreaterThan(light);
  expect(buttons[1]).toBeLessThanOrEqual(motion.match);
});

it('stays at the start before a part begins and at the end after it', () => {
  expect(progressAt(0, [200, 400])).toBe(0);
  expect(progressAt(200, [200, 400], 'in-out')).toBe(0);
  expect(progressAt(300, [200, 400], 'in-out')).toBeCloseTo(0.5, 1);
  expect(progressAt(400, [200, 400])).toBe(1);
  expect(progressAt(motion.match, [200, 400])).toBe(1);
});
