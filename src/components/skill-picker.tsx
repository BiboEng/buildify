import { StyleSheet, View } from 'react-native';

import {
  INTERESTS,
  SKILL_AREAS,
  skillLabel,
  skillsInArea,
  type InterestId,
  type SkillId,
} from '@/domain/skills';
import { colors, space } from '@/theme';

import { AppText } from './app-text';
import { Option } from './fields';
import { PegHoles } from './tools/shadow-board';
import { Tool } from './tools/tool';

interface SkillPickerProps {
  selected: SkillId[];
  onToggle: (skill: SkillId) => void;
  /** Stops new choices once there are this many. Chosen ones can still be taken off. */
  max: number;
  /** Cannot be switched on or off, such as a role someone on the team already fills. */
  locked?: SkillId[];
}

/**
 * The shadow board as a form: every area starts as an outline, and the tool appears on the board
 * as soon as you pick a skill from it.
 */
export function SkillPicker({ selected, onToggle, max, locked = [] }: SkillPickerProps) {
  const isFull = selected.length >= max;
  return (
    <View>
      {SKILL_AREAS.map((area) => {
        const skills = skillsInArea(area.id);
        const isHung = skills.some((skill) => selected.includes(skill));
        return (
          <View key={area.id} style={styles.area}>
            <View style={styles.board}>
              <PegHoles />
              <Tool id={area.tool} state={isHung ? 'hung' : 'missing'} size={60} />
            </View>
            <View style={styles.skills}>
              <AppText variant="smallStrong" heading>
                {area.label}
              </AppText>
              <View style={styles.options}>
                {skills.map((skill) => {
                  const isSelected = selected.includes(skill);
                  return (
                    <Option
                      key={skill}
                      label={skillLabel(skill)}
                      selected={isSelected}
                      disabled={locked.includes(skill) || (isFull && !isSelected)}
                      onPress={() => onToggle(skill)}
                      testID={`skill-${skill}`}
                    />
                  );
                })}
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

interface InterestPickerProps {
  selected: InterestId[];
  onToggle: (interest: InterestId) => void;
  max: number;
}

export function InterestPicker({ selected, onToggle, max }: InterestPickerProps) {
  const isFull = selected.length >= max;
  return (
    <View style={styles.options}>
      {INTERESTS.map(({ id, label }) => {
        const isSelected = selected.includes(id);
        return (
          <Option
            key={id}
            label={label}
            selected={isSelected}
            disabled={isFull && !isSelected}
            onPress={() => onToggle(id)}
            testID={`interest-${id}`}
          />
        );
      })}
    </View>
  );
}

/** Adds a value to a list, or takes it out if it is already there. */
export function toggled<Value>(list: Value[], value: Value): Value[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

const styles = StyleSheet.create({
  area: {
    flexDirection: 'row',
    gap: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  board: {
    width: 84,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.panel,
  },
  skills: { flex: 1, gap: space.sm, paddingVertical: space.md, paddingRight: space.lg },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
