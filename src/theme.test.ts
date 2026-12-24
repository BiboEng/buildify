import { colors, type ColorName } from './theme';

function luminance(hex: string): number {
  const channel = (start: number) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: ColorName, b: ColorName): number {
  const [light, dark] = [luminance(colors[a]), luminance(colors[b])].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

const TEXT_ON: [ColorName, ColorName[]][] = [
  ['text', ['bench', 'panel', 'panelPressed', 'well']],
  ['quiet', ['bench', 'panel', 'well']],
  ['lit', ['bench', 'panel', 'well']],
  ['danger', ['bench', 'panel', 'panelPressed']],
  ['onBoard', ['board', 'boardPressed', 'dangerFill', 'dangerFillPressed']],
  ['ink', ['sticky', 'tape', 'paper', 'amber', 'lit']],
];

const EDGES_ON: [ColorName, ColorName[]][] = [['lineStrong', ['bench', 'panel', 'well']]];

describe('contrast', () => {
  it.each(
    TEXT_ON.flatMap(([text, surfaces]) => surfaces.map((surface) => [text, surface] as const)),
  )('%s is readable on %s', (text, surface) => {
    expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(
    EDGES_ON.flatMap(([edge, surfaces]) => surfaces.map((surface) => [edge, surface] as const)),
  )('%s can be made out on %s', (edge, surface) => {
    expect(contrast(edge, surface)).toBeGreaterThanOrEqual(3);
  });
});
