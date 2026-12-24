import type { ToolId } from '@/domain/skills';

export type Tone = 'steel' | 'shade' | 'rubber' | 'grip' | 'enamel' | 'paper' | 'wood' | 'glass';

export interface ToolPart {
  d: string;
  tone: Tone;
  /** Set for parts drawn as a line, such as a cable. */
  line?: number;
  /** Surface detail that is left out of the tool's painted outline. */
  detail?: true;
}

const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

const box = (x: number, y: number, w: number, h: number, r = 0) =>
  `M${x + r} ${y}h${w - r * 2}a${r} ${r} 0 0 1 ${r} ${r}v${h - r * 2}a${r} ${r} 0 0 1 ${-r} ${r}` +
  `h${-(w - r * 2)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - r * 2)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;

/**
 * One tool per skill area, drawn on a 64 by 64 grid and hanging from the top.
 *
 * Rules for the set: flat shapes, no gradients, steel for the working end and one coloured part
 * for the hand. The outer shape alone has to be recognisable, because an open role shows nothing
 * else.
 */
export const TOOL_SHAPES: Record<ToolId, readonly ToolPart[]> = {
  keyboard: [
    { d: 'M32 20V14C32 8 40 10 41 3', tone: 'rubber', line: 3 },
    { d: box(3, 20, 58, 31, 4), tone: 'shade' },
    {
      d: [8, 16.4, 24.8, 33.2, 41.6, 50].map((x) => box(x, 25, 6, 5.5, 1)).join(''),
      tone: 'paper',
      detail: true,
    },
    {
      d: [8, 16.4, 24.8, 33.2, 41.6].map((x) => box(x, 33, 6, 5.5, 1)).join(''),
      tone: 'paper',
      detail: true,
    },
    { d: box(50, 33, 6, 5.5, 1), tone: 'grip', detail: true },
    {
      d: box(8, 41, 6, 5.5, 1) + box(16.4, 41, 31.2, 5.5, 1) + box(50, 41, 6, 5.5, 1),
      tone: 'paper',
      detail: true,
    },
  ],
  loupe: [
    { d: box(28, 38, 8, 23, 3.5), tone: 'grip' },
    { d: box(29, 32, 6, 8), tone: 'shade' },
    { d: circle(32, 19, 15), tone: 'steel' },
    { d: circle(32, 19, 11), tone: 'glass', detail: true },
    { d: 'M25 18.5C25.4 14.8 28 12.4 31.5 12', tone: 'paper', line: 2, detail: true },
  ],
  iron: [
    { d: 'M32 9C32 3 38 2 42 4C48 7 44 13 51 15', tone: 'rubber', line: 3 },
    { d: box(25, 8, 14, 24, 3), tone: 'grip' },
    {
      d: box(25, 14, 14, 2.4) + box(25, 18.8, 14, 2.4) + box(25, 23.6, 14, 2.4),
      tone: 'rubber',
      detail: true,
    },
    { d: 'M26.5 32H37.5L36 37H28Z', tone: 'shade' },
    { d: box(29.4, 37, 5.2, 13), tone: 'steel' },
    { d: 'M29.4 50H34.6L32.8 61H31.2Z', tone: 'shade' },
  ],
  multimeter: [
    { d: 'M26 46C26 58 13 50 12 61', tone: 'grip', line: 2.8 },
    { d: 'M38 46C38 58 51 50 52 61', tone: 'rubber', line: 2.8 },
    { d: box(15, 3, 34, 46, 5), tone: 'enamel' },
    { d: box(19, 7, 26, 38, 2), tone: 'rubber', detail: true },
    { d: box(22, 10, 20, 9, 1), tone: 'glass', detail: true },
    { d: circle(32, 29.5, 7), tone: 'steel', detail: true },
    { d: 'M32 29.5L36 24.5', tone: 'rubber', line: 2.4, detail: true },
    { d: circle(26, 41, 1.8) + circle(38, 41, 1.8), tone: 'steel', detail: true },
  ],
  caliper: [
    { d: box(33, 4, 9, 57, 1), tone: 'steel' },
    { d: 'M34 4L11 12.5V17H34Z', tone: 'steel' },
    { d: 'M41 6L50 13V17H41Z', tone: 'steel' },
    { d: 'M32 25H11V29.5L32 39Z', tone: 'shade' },
    { d: 'M44 25H51V28L44 34Z', tone: 'shade' },
    { d: box(30, 25, 16, 18, 1.5), tone: 'shade' },
    { d: box(34, 29, 8, 6, 1), tone: 'glass', detail: true },
    { d: circle(48, 39, 3), tone: 'grip' },
    { d: 'M34 47H38M34 50H36.6M34 53H38M34 56H36.6', tone: 'rubber', line: 1.2, detail: true },
  ],
  wrench: [
    {
      d:
        'M26 4V14L32 18L38 14V4C42.6 6.4 45.5 10.8 45.5 15.7C45.5 21 42.3 25.3 37.6 27.2V42.2' +
        'C41.2 44 43.4 47.4 43.4 51C43.4 56.6 38.4 61 32 61C25.6 61 20.6 56.6 20.6 51' +
        'C20.6 47.4 22.8 44 26.4 42.2V27.2C21.7 25.3 18.5 21 18.5 15.7C18.5 10.8 21.4 6.4 26 4Z' +
        'M32 46.2C29.3 46.2 27.2 48.3 27.2 51C27.2 53.7 29.3 55.8 32 55.8C34.7 55.8 36.8 53.7 36.8 51' +
        'C36.8 48.3 34.7 46.2 32 46.2Z',
      tone: 'steel',
    },
    { d: box(30, 29, 4, 11, 2), tone: 'shade', detail: true },
  ],
  pencil: [
    { d: box(25, 3, 14, 11, 3), tone: 'grip' },
    { d: box(25, 11, 14, 6), tone: 'steel' },
    { d: box(25, 17, 14, 28), tone: 'enamel' },
    { d: 'M29.7 17V45M34.3 17V45', tone: 'rubber', line: 1, detail: true },
    { d: 'M25 45H39L34.2 56H29.8Z', tone: 'wood' },
    { d: 'M29.8 56H34.2L32 61.5Z', tone: 'rubber' },
  ],
  marker: [
    { d: box(21, 3, 22, 35, 4), tone: 'paper' },
    { d: box(21, 11, 22, 8), tone: 'grip', detail: true },
    { d: 'M21 36H43L39 46H25Z', tone: 'rubber' },
    { d: box(27, 46, 10, 6), tone: 'shade' },
    { d: 'M28.6 52H35.4V56.4L28.6 61Z', tone: 'rubber' },
  ],
  megaphone: [
    {
      d: 'M15 35H24L26.6 54C26.9 56.1 25.4 58 23.3 58H20.4C18.7 58 17.3 56.7 17.1 55Z',
      tone: 'rubber',
    },
    { d: 'M24 21L50 6V50L24 36Z', tone: 'grip' },
    { d: box(5, 20, 21, 17, 4), tone: 'steel' },
    { d: box(49, 4, 8, 48, 3), tone: 'steel' },
  ],
  clamp: [
    {
      d:
        'M47 4H22C14.8 4 9 9.8 9 17V41C9 48.2 14.8 54 22 54H34V46H22C19.2 46 17 43.8 17 41V17' +
        'C17 14.2 19.2 12 22 12H38V18H47Z',
      tone: 'enamel',
    },
    { d: box(40.4, 24, 5, 34), tone: 'steel' },
    { d: box(33, 42, 19, 13, 2), tone: 'enamel' },
    { d: 'M40.4 31H45.4M40.4 34.5H45.4M40.4 38H45.4', tone: 'rubber', line: 1.2, detail: true },
    { d: box(36.5, 22, 13, 5, 1.5), tone: 'shade' },
    { d: box(33, 57, 20, 4.5, 2), tone: 'steel' },
  ],
  camera: [
    { d: 'M22 16L26 8H38L42 16Z', tone: 'shade' },
    { d: box(10, 11, 9, 6, 1.5), tone: 'grip' },
    { d: box(4, 15, 56, 37, 5), tone: 'rubber' },
    { d: 'M9 15H55A5 5 0 0 1 60 20V24H4V20A5 5 0 0 1 9 15Z', tone: 'steel' },
    { d: circle(32, 35, 13), tone: 'steel', detail: true },
    { d: circle(32, 35, 9.6), tone: 'rubber', detail: true },
    { d: circle(32, 35, 6), tone: 'glass', detail: true },
    { d: box(48, 28, 8, 5, 1), tone: 'paper', detail: true },
  ],
  fork: [
    {
      d:
        'M20.5 3H27V29C27 32.6 29 34.8 32 34.8C35 34.8 37 32.6 37 29V3H43.5V29' +
        'C43.5 34.8 40 39.4 35 40.8V54H29V40.8C24 39.4 20.5 34.8 20.5 29Z',
      tone: 'steel',
    },
    { d: circle(32, 56.5, 5), tone: 'shade' },
  ],
};
