import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import type { SkillId } from '@/domain/skills';
import type { PersonSummary, RoleInput } from '@/domain/types';
import { firstNameOf } from '@/features/teams/names';
import { RoleChoice } from '@/features/teams/role-choice';
import { usePerson } from '@/queries/profiles';
import { colors, space } from '@/theme';

interface PartnerFieldProps {
  person: PersonSummary;
  roles: RoleInput[];
  /** What was tapped, or null while the suggestion stands. */
  chosen: SkillId | null;
  onChoose: (skill: SkillId) => void;
}

/** The role for the person you are starting a project with. */
export function PartnerField({ person, roles, chosen, onChoose }: PartnerFieldProps) {
  const { data: profile } = usePerson(person.id);
  const firstName = firstNameOf(person);

  if (roles.length === 0) {
    return (
      <AppText tone="quiet" style={styles.hint}>
        {`Choose the roles first. Then say which one is for ${firstName}.`}
      </AppText>
    );
  }
  return (
    <View accessibilityRole="radiogroup" style={styles.roles}>
      {roles.map(({ skill }) => {
        const has = profile?.skills.includes(skill) ?? false;
        return (
          <RoleChoice
            key={skill}
            skill={skill}
            isMatch={has}
            detail={has ? `${firstName} has this skill` : undefined}
            selected={skill === chosen}
            onSelect={() => onChoose(skill)}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { paddingHorizontal: space.lg },
  roles: { borderTopWidth: 1, borderTopColor: colors.line },
});
