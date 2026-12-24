import type { TextStyle } from 'react-native';

/**
 * Every colour, size and duration in the app. Nothing outside this file names a hex value.
 * `theme.test.ts` checks that each text colour is readable on the surfaces it is used on.
 */
export const colors = {
  // Surfaces
  bench: '#2B2E2D',
  panel: '#363A38',
  /** A pressed or selected row. */
  panelPressed: '#424744',
  /** Set into the surface: text fields, peg holes and the painted shadow of a tool. */
  well: '#222524',
  line: '#4A504D',
  /** Edges you have to be able to see, such as text fields and missing tools. */
  lineStrong: '#858D88',
  /** Over the screen, behind sheets and the match moment. */
  scrim: 'rgba(18, 20, 19, 0.72)',

  // Text
  text: '#ECEEEA',
  quiet: '#A9AFAB',

  // Circuit-board green
  board: '#1B7D52',
  boardPressed: '#156541',
  onBoard: '#FFFFFF',
  lit: '#4CC38A',

  // Paper and tape, always with ink on top
  sticky: '#E9D66B',
  stickyFold: '#C9B64F',
  tape: '#D8C9A0',
  paper: '#E4E6E0',
  ink: '#23261F',

  // Warnings
  danger: '#F6A392',
  dangerFill: '#A93B2B',
  dangerFillPressed: '#8C2F22',
  amber: '#E3A53B',

  // Tools
  steel: '#C3C9C5',
  steelShade: '#8B938E',
  rubber: '#1B1E1D',
  grip: '#C5623A',
  enamel: '#D4A93F',
  glass: '#A9C4B4',
  litShade: '#2E8F61',
  litDark: '#123A27',
} as const;

export type ColorName = keyof typeof colors;

/** Everything sits on a 4-point grid. */
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

/** Corners follow the object: paper is cut square, machined parts are eased, controls are round. */
export const radius = {
  paper: 2,
  card: 6,
  control: 8,
  sheet: 14,
  round: 999,
} as const;

/** The phone's own font in four sizes, plus a smaller one for the tab bar only. */
export const type = {
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 23, fontWeight: '400' },
  strong: { fontSize: 16, lineHeight: 23, fontWeight: '600' },
  small: { fontSize: 14, lineHeight: 19, fontWeight: '400' },
  smallStrong: { fontSize: 14, lineHeight: 19, fontWeight: '600' },
  tab: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
} as const satisfies Record<string, TextStyle>;

export type TypeName = keyof typeof type;

/** The smallest a control may be, in points. */
export const TOUCH_TARGET = 44;

/** On a tablet or a desktop browser the app stays the width of a large phone. */
export const MAX_WIDTH = 480;

export const motion = {
  press: 120,
  fast: 180,
  sheet: 260,
  /** The whole match moment, from the screen going dark to the LED coming on. */
  match: 1500,
} as const;

/** The colours of Google's own logo, which has to look the way Google draws it. */
export const googleColors = {
  red: '#EA4335',
  blue: '#4285F4',
  yellow: '#FBBC05',
  green: '#34A853',
} as const;
