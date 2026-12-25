import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { colors } from '@/theme';

/** Line icons on a 24 by 24 grid. Dots are the parts that are filled instead of drawn. */
const ICONS = {
  back: { d: 'M15 5L8 12L15 19' },
  bell: { d: 'M6 16.5V11A6 6 0 0 1 18 11V16.5L19.5 18H4.5ZM10 20.5H14M12 5V3.5' },
  block: { d: 'M12 3.5A8.5 8.5 0 1 0 12 20.5A8.5 8.5 0 0 0 12 3.5ZM6 6L18 18' },
  branch: {
    d: 'M7 8.5V15.5M9 18H12.5C15 18 17 16 17 13.5V11.5M7 8.5A2.2 2.2 0 1 0 7 4.1A2.2 2.2 0 0 0 7 8.5ZM7 19.9A2.2 2.2 0 1 0 7 15.5A2.2 2.2 0 0 0 7 19.9ZM17 11.5A2.2 2.2 0 1 0 17 7.1A2.2 2.2 0 0 0 17 11.5Z',
  },
  cards: { d: 'M8.5 7V4.5H20V16.5H17M4 7.5H15.5V20H4Z' },
  chat: { d: 'M4 5H20V16H11.5L7 20V16H4Z' },
  check: { d: 'M5 12.5L10 17.5L19 7' },
  'chevron-down': { d: 'M5 9L12 16L19 9' },
  'chevron-right': { d: 'M9 5L16 12L9 19' },
  clock: { d: 'M12 3.5A8.5 8.5 0 1 0 12 20.5A8.5 8.5 0 0 0 12 3.5ZM12 7.5V12L15.5 14' },
  close: { d: 'M6 6L18 18M18 6L6 18' },
  edit: { d: 'M4 20L5 15.5L16 4.5L19.5 8L8.5 19ZM13.5 7L17 10.5' },
  eye: {
    d: 'M2.5 12C5 7.5 8.3 5.5 12 5.5C15.7 5.5 19 7.5 21.5 12C19 16.5 15.7 18.5 12 18.5C8.3 18.5 5 16.5 2.5 12ZM12 15A3 3 0 1 0 12 9A3 3 0 0 0 12 15Z',
  },
  'eye-off': {
    d: 'M4 4L20 20M9.5 5.9C10.3 5.6 11.1 5.5 12 5.5C15.7 5.5 19 7.5 21.5 12C20.7 13.4 19.8 14.6 18.8 15.5M15.8 17.7C14.6 18.2 13.3 18.5 12 18.5C8.3 18.5 5 16.5 2.5 12C3.6 10 4.9 8.5 6.4 7.4',
  },
  flag: { d: 'M6 21V4H18L15.5 8.5L18 13H6' },
  leave: { d: 'M14 4H5V20H14M10 12H21M17 8L21 12L17 16' },
  link: {
    d: 'M10 14A4 4 0 0 0 15.6 14.4L18.6 11.4A4 4 0 0 0 13 5.8L11.6 7.2M14 10A4 4 0 0 0 8.4 9.6L5.4 12.6A4 4 0 0 0 11 18.2L12.4 16.8',
  },
  minus: { d: 'M5 12H19' },
  more: { d: '', dots: [5.5, 12, 18.5].map((x) => ({ x, y: 12, r: 1.8 })) },
  people: {
    d: 'M9 11.5A3.5 3.5 0 1 0 9 4.5A3.5 3.5 0 0 0 9 11.5ZM2.5 19.5C3 16 5.6 14.5 9 14.5C12.4 14.5 15 16 15.5 19.5M15.5 4.9A3.3 3.3 0 0 1 15.5 11.1M18 14.9C20 15.6 21.2 17.2 21.5 19.5',
  },
  person: {
    d: 'M12 12A4 4 0 1 0 12 4A4 4 0 0 0 12 12ZM4.5 20C5.2 16.6 8.1 15 12 15C15.9 15 18.8 16.6 19.5 20',
  },
  photo: { d: 'M4 5H20V19H4ZM4 16L9 11L13.5 15.5L16 13L20 17', dots: [{ x: 15.5, y: 9, r: 1.5 }] },
  pin: {
    d: 'M12 21C12 21 19 14.6 19 9.8A7 7 0 0 0 5 9.8C5 14.6 12 21 12 21ZM12 12.2A2.4 2.4 0 1 0 12 7.4A2.4 2.4 0 0 0 12 12.2Z',
  },
  plan: { d: 'M4 4.5H20V19.5H4ZM4 9.5H20M10 9.5V19.5M10 14.5H20' },
  plus: { d: 'M12 5V19M5 12H19' },
  refresh: { d: 'M19 12.5A7 7 0 1 1 16.6 6.7M17 3V7.2H12.8' },
  school: {
    d: 'M2.5 9.5L12 5L21.5 9.5L12 14ZM6.5 11.5V16.5C8 17.9 9.8 18.5 12 18.5C14.2 18.5 16 17.9 17.5 16.5V11.5M21.5 9.5V15',
  },
  send: { d: 'M4 11.5L20 4L14 20L11 13ZM11 13L20 4' },
  settings: {
    d: 'M4 7H13.5M18.5 7H20M4 17H5.5M10.5 17H20M16 9.5A2.5 2.5 0 1 0 16 4.5A2.5 2.5 0 0 0 16 9.5ZM8 19.5A2.5 2.5 0 1 0 8 14.5A2.5 2.5 0 0 0 8 19.5Z',
  },
  toolbox: {
    d: 'M3 10H21V19H3ZM8 10V7.5A2 2 0 0 1 10 5.5H14A2 2 0 0 1 16 7.5V10M3 14H10.5M13.5 14H21M10.5 12.5H13.5V16H10.5Z',
  },
  trash: { d: 'M5 7H19M10 4H14M7 7L8 20H16L17 7M10.5 11V16M13.5 11V16' },
  undo: { d: 'M9 5L4 10L9 15M4 10H14.5A5 5 0 0 1 14.5 20H9' },
  warning: { d: 'M12 4L21 20H3ZM12 10V14.5', dots: [{ x: 12, y: 17.2, r: 1.1 }] },
} as const satisfies Record<string, { d: string; dots?: { x: number; y: number; r: number }[] }>;

export type IconName = keyof typeof ICONS;

interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
}

/** Always sits beside a label, or inside a button that has one, so screen readers skip it. */
export function Icon({ name, size = 24, color = colors.text }: IconProps) {
  const icon: { d: string; dots?: readonly { x: number; y: number; r: number }[] } = ICONS[name];
  return (
    <View aria-hidden>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        {icon.d ? (
          <Path
            d={icon.d}
            stroke={color}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
        {icon.dots?.map(({ x, y, r }) => (
          <Circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={color} />
        ))}
      </Svg>
    </View>
  );
}
