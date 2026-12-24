import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { PegHoles } from '@/components/tools/shadow-board';
import { Tool } from '@/components/tools/tool';
import { skillArea, skillLabel, type SkillId } from '@/domain/skills';
import { colors, space } from '@/theme';

interface RoleChoiceProps {
  skill: SkillId;
  /** Lights up the tool of someone who can do this. */
  isMatch: boolean;
  /** Why this one, or how much room it has. */
  detail?: string;
  selected: boolean;
  onSelect: () => void;
}

/** One open place on a board, for choosing which one a person should fill. */
export function RoleChoice({ skill, isMatch, detail, selected, onSelect }: RoleChoiceProps) {
  const label = skillLabel(skill);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={[label, detail].filter(Boolean).join(', ')}
      onPress={onSelect}
      style={({ pressed }) => [
        styles.row,
        (pressed || selected) && { backgroundColor: colors.panelPressed },
      ]}
    >
      <View style={styles.board}>
        <PegHoles />
        <Tool id={skillArea(skill).tool} state={isMatch ? 'lit' : 'missing'} size={44} />
      </View>
      <View style={styles.words}>
        <AppText variant="strong">{label}</AppText>
        {detail ? (
          <AppText variant="small" tone={isMatch ? 'lit' : 'quiet'}>
            {detail}
          </AppText>
        ) : null}
      </View>
      <View style={[styles.radio, selected && styles.radioOn]}>
        {selected ? <Icon name="check" size={18} color={colors.onBoard} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: space.md,
    paddingRight: space.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  board: {
    width: 76,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.panel,
  },
  words: { flex: 1, justifyContent: 'center', gap: 2, paddingVertical: space.md },
  radio: {
    width: 26,
    height: 26,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: colors.lineStrong,
    backgroundColor: colors.well,
  },
  radioOn: { backgroundColor: colors.board, borderColor: colors.lit },
});
