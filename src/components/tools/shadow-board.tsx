import { useId, useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { skillArea, skillLabel, type SkillId } from '@/domain/skills';
import { useTextScale } from '@/lib/text-scale';
import { colors, space } from '@/theme';

import { HungTool } from './hung-tool';
import { Tool, type ToolState } from './tool';

const HOLE_GAP = 16;

/** The rows of holes that say "things hang here". Only ever drawn behind tools. */
export function PegHoles() {
  const id = `holes-${useId().replaceAll(':', '')}`;
  return (
    <View style={[StyleSheet.absoluteFill, styles.holes]} aria-hidden>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={id} patternUnits="userSpaceOnUse" width={HOLE_GAP} height={HOLE_GAP}>
            <Circle cx={HOLE_GAP / 2} cy={HOLE_GAP / 2} r={1.5} fill={colors.well} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const SPOKEN: Record<ToolState, string> = {
  missing: 'still needed',
  hung: 'covered',
  lit: 'needed, and you have it',
};

export interface BoardSlot {
  /** Unique on this board. */
  key: string;
  skill: SkillId;
  state: ToolState;
  /** A second line under the label, such as the name of the person who fills the role. */
  caption?: string;
  /** Replaces the words a screen reader adds after the skill. */
  spoken?: string;
}

interface ToolSlotProps extends Omit<BoardSlot, 'key'> {
  toolSize?: number;
  /** Arrived while someone was looking, so the tool drops onto its peg. */
  isNew?: boolean;
  /** What the board is made of. Labels are painted in it, so no holes show through the words. */
  surface?: string;
  style?: StyleProp<ViewStyle>;
}

/** One place on the board: the tool, or its outline, with the skill's name underneath. */
export function ToolSlot({
  skill,
  state,
  caption,
  spoken = SPOKEN[state],
  toolSize = 52,
  isNew = false,
  surface = colors.panel,
  style,
}: ToolSlotProps) {
  const label = skillLabel(skill);
  const { tool } = skillArea(skill);
  return (
    <View
      accessible
      accessibilityLabel={[label, spoken, caption].filter(Boolean).join(', ')}
      style={[styles.slot, style]}
    >
      {isNew && state === 'hung' ? (
        <HungTool id={tool} size={toolSize} />
      ) : (
        <Tool id={tool} state={state} size={toolSize} />
      )}
      <AppText
        variant={state === 'lit' ? 'smallStrong' : 'small'}
        tone={state === 'lit' ? 'lit' : state === 'hung' ? 'text' : 'quiet'}
        style={[styles.label, { backgroundColor: surface }]}
      >
        {label}
      </AppText>
      {caption ? (
        <AppText variant="small" tone="quiet" style={[styles.label, { backgroundColor: surface }]}>
          {caption}
        </AppText>
      ) : null}
    </View>
  );
}

/** Larger text needs wider slots, so fewer tools fit side by side. */
export function useToolsPerRow(columns = 4): number {
  return Math.max(2, Math.floor(columns / Math.max(1, useTextScale())));
}

interface ShadowBoardProps {
  slots: BoardSlot[];
  /** How many tools hang side by side at normal text size. */
  columns?: number;
  toolSize?: number;
  surface?: string;
  /** Shown instead of tools when there are none. */
  empty?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * The signature of the app. Tools hang where there is one, and a painted outline shows where one
 * is missing.
 */
export function ShadowBoard({
  slots,
  columns = 4,
  toolSize,
  surface = colors.panel,
  empty,
  style,
}: ShadowBoardProps) {
  const perRow = useToolsPerRow(columns);
  // Tools that were already hanging when the board came into view stay still.
  const [atFirst] = useState(() => new Set(slots.map(({ key }) => key)));
  return (
    <View style={[styles.board, { backgroundColor: surface }, style]}>
      <PegHoles />
      {slots.length === 0 ? empty : null}
      <View style={styles.slots}>
        {slots.map(({ key, ...slot }) => (
          <ToolSlot
            key={key}
            {...slot}
            isNew={!atFirst.has(key)}
            toolSize={toolSize}
            surface={surface}
            style={{ width: `${100 / perRow}%` }}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  board: { overflow: 'hidden' },
  holes: { pointerEvents: 'none' },
  slots: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.lg },
  slot: { alignItems: 'center', gap: space.xs, paddingHorizontal: space.xs },
  label: { textAlign: 'center', paddingHorizontal: space.xs },
});
