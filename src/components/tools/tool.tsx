import { View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import type { ToolId } from '@/domain/skills';
import { colors } from '@/theme';

import { TOOL_SHAPES, type Tone, type ToolPart } from './tool-shapes';

/**
 * - `missing`: only the painted shadow on the board. Someone with this skill is needed.
 * - `hung`: the tool in its place. Someone has this covered.
 * - `lit`: a tool you own that is needed here.
 */
export type ToolState = 'missing' | 'hung' | 'lit';

const NATURAL: Record<Tone, string> = {
  steel: colors.steel,
  shade: colors.steelShade,
  rubber: colors.rubber,
  grip: colors.grip,
  enamel: colors.enamel,
  paper: colors.paper,
  wood: colors.tape,
  glass: colors.glass,
};

const LIT: Record<Tone, string> = {
  steel: colors.lit,
  shade: colors.litShade,
  rubber: colors.litDark,
  grip: colors.litShade,
  enamel: colors.lit,
  paper: colors.lit,
  wood: colors.lit,
  glass: colors.litDark,
};

/**
 * Paints every part in one flat colour with a thick edge, which joins them into a single shape.
 * Two of these on top of each other make an outline.
 */
function Shadow({ parts, color, grow }: { parts: ToolPart[]; color: string; grow: number }) {
  return (
    <G stroke={color} strokeLinejoin="round" strokeLinecap="round" fillRule="evenodd">
      {parts.map(({ d, line }) => (
        <Path key={d} d={d} fill={line ? 'none' : color} strokeWidth={(line ?? 0) + grow} />
      ))}
    </G>
  );
}

interface ToolProps {
  id: ToolId;
  state: ToolState;
  size?: number;
}

/** A drawing only. `ToolSlot` adds the label and the words for screen readers. */
export function Tool({ id, state, size = 56 }: ToolProps) {
  const parts = TOOL_SHAPES[id];
  const outline = parts.filter((part) => !part.detail);
  const tones = state === 'lit' ? LIT : NATURAL;

  return (
    <View aria-hidden>
      <Svg width={size} height={size} viewBox="-3 -3 70 70">
        {state === 'missing' ? (
          <>
            <Shadow parts={outline} color={colors.lineStrong} grow={3.4} />
            <Shadow parts={outline} color={colors.well} grow={0.6} />
          </>
        ) : (
          <>
            <Shadow parts={outline} color={colors.well} grow={5} />
            {parts.map(({ d, tone, line }) => (
              <Path
                key={d}
                d={d}
                fill={line ? 'none' : tones[tone]}
                fillRule="evenodd"
                stroke={line ? tones[tone] : 'none'}
                strokeWidth={line ?? 0}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
          </>
        )}
      </Svg>
    </View>
  );
}
