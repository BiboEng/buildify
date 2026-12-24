import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button, IconButton } from '@/components/button';
import { FieldError, Stepper } from '@/components/fields';
import { Sheet } from '@/components/sheet';
import { SkillPicker } from '@/components/skill-picker';
import { PegHoles } from '@/components/tools/shadow-board';
import { Tool } from '@/components/tools/tool';
import { skillArea, skillLabel } from '@/domain/skills';
import type { ProjectDetail, RoleInput } from '@/domain/types';
import { LIMITS } from '@/domain/validation';
import { colors, space } from '@/theme';

import { toggleRole } from './project-draft';

interface RolesFieldProps {
  value: RoleInput[];
  onChange: (roles: RoleInput[]) => void;
  /** The project as it is saved, with the people who already have a role. */
  project?: ProjectDetail;
  error?: string;
}

const MOST = LIMITS.spotsPerRole;

/** The skills a project needs, and how many people for each. */
export function RolesField({ value, onChange, project, error }: RolesFieldProps) {
  const [isPicking, setIsPicking] = useState(false);
  const filledIn = (role: RoleInput) =>
    project?.roles.find(({ id }) => id === role.id)?.filled ?? 0;
  const saved = project?.roles.map(({ id, skill, spots }) => ({ id, skill, spots })) ?? [];
  const locked = value.filter((role) => filledIn(role) > 0).map(({ skill }) => skill);

  return (
    <View>
      {value.map((role) => (
        <RoleRow
          key={role.skill}
          role={role}
          filled={filledIn(role)}
          names={
            project?.members
              .filter(({ roleId }) => role.id !== undefined && roleId === role.id)
              .map(({ person }) => person.name) ?? []
          }
          onSpots={(spots) =>
            onChange(value.map((item) => (item.skill === role.skill ? { ...item, spots } : item)))
          }
          onRemove={() => onChange(value.filter(({ skill }) => skill !== role.skill))}
        />
      ))}

      <View style={styles.add}>
        <FieldError message={error} />
        <Button
          label={value.length === 0 ? 'Choose roles' : 'Add or remove roles'}
          icon="plus"
          variant="secondary"
          onPress={() => setIsPicking(true)}
        />
      </View>

      <Sheet
        isOpen={isPicking}
        onClose={() => setIsPicking(false)}
        title="Which skills do you need?"
        footer={
          <>
            <AppText variant="small" tone="quiet">
              {`${value.length} of ${LIMITS.roles} roles.${
                locked.length > 0 ? " Skills someone on the team covers can't be switched off." : ''
              }`}
            </AppText>
            <Button label="Done" onPress={() => setIsPicking(false)} />
          </>
        }
      >
        <SkillPicker
          selected={value.map(({ skill }) => skill)}
          onToggle={(skill) => onChange(toggleRole(value, skill, saved))}
          max={LIMITS.roles}
          locked={locked}
        />
      </Sheet>
    </View>
  );
}

interface RoleRowProps {
  role: RoleInput;
  filled: number;
  names: string[];
  onSpots: (spots: number) => void;
  onRemove: () => void;
}

function RoleRow({ role: { skill, spots }, filled, names, onSpots, onRemove }: RoleRowProps) {
  const label = skillLabel(skill);
  return (
    <View style={styles.role}>
      <View style={styles.board}>
        <PegHoles />
        <Tool id={skillArea(skill).tool} state={filled > 0 ? 'hung' : 'missing'} size={52} />
      </View>
      <View style={styles.words}>
        <View style={styles.title}>
          <AppText variant="strong" style={styles.fill}>
            {label}
          </AppText>
          {filled === 0 ? (
            <IconButton
              icon="close"
              label={`Remove ${label}`}
              color={colors.quiet}
              onPress={onRemove}
            />
          ) : null}
        </View>
        {filled > 0 ? (
          <AppText variant="small" tone="quiet">
            {`${names.length > 0 ? names.join(', ') : 'Someone'} ${names.length > 1 ? 'have' : 'has'} this role. To take it off, remove them from the team first.`}
          </AppText>
        ) : null}
        <Stepper
          label={`People for ${label}`}
          value={spots}
          min={Math.max(1, filled)}
          max={MOST}
          valueLabel={spots === 1 ? '1 person' : `${spots} people`}
          onChange={onSpots}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  role: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  board: {
    width: 84,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.panel,
  },
  words: {
    flex: 1,
    gap: space.sm,
    paddingLeft: space.md,
    paddingRight: space.sm,
    paddingVertical: space.md,
  },
  title: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  add: {
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
});
