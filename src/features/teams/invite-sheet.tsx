import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Sheet } from '@/components/sheet';
import { InlineError } from '@/components/states';
import { spotsLabel } from '@/domain/labels';
import type { DirectChat, ProjectDetail } from '@/domain/types';
import { usePerson } from '@/queries/profiles';
import { useInvite } from '@/queries/teams';
import { colors, space } from '@/theme';

import { firstNameOf } from './names';
import { RoleChoice } from './role-choice';
import { openRoles } from './team-step';

interface InviteSheetProps {
  chat: DirectChat;
  /** Yours, with room for this person. */
  projects: ProjectDetail[];
  isOpen: boolean;
  onClose: () => void;
}

/** Choosing the role to invite someone into. The ones they can do light up. */
export function InviteSheet({ chat, projects, isOpen, onClose }: InviteSheetProps) {
  const { data: person } = usePerson(chat.person.id);
  const invite = useInvite();
  const [chosen, setChosen] = useState<string | null>(null);
  // Sending an invite changes what is left to offer. The sheet keeps showing what it did until it
  // is gone, or it would empty itself on the way out.
  const [offered, setOffered] = useState(projects);
  if (isOpen && offered !== projects) setOffered(projects);
  const firstName = firstNameOf(chat.person);
  const has = (skill: string) => person?.skills.some((item) => item === skill) ?? false;

  const roles = offered.flatMap(openRoles);
  const suggested = roles.find(({ skill }) => has(skill)) ?? (roles.length === 1 ? roles[0] : null);
  const roleId = roles.some(({ id }) => id === chosen) ? chosen : (suggested?.id ?? null);

  const close = () => {
    invite.reset();
    onClose();
  };
  const send = () => {
    if (roleId) invite.mutate({ matchId: chat.matchId, roleId }, { onSuccess: close });
  };

  return (
    <Sheet
      isOpen={isOpen}
      onClose={close}
      title={
        offered.length === 1
          ? `Invite ${firstName} to ${offered[0]?.title}`
          : `Invite ${firstName} to a project`
      }
      footer={
        <>
          <InlineError error={invite.error} />
          <Button
            label="Send invite"
            disabled={!roleId}
            loading={invite.isPending}
            onPress={send}
          />
          <Button label="Cancel" variant="secondary" onPress={close} />
        </>
      }
    >
      {roles.length === 0 ? (
        <AppText tone="quiet" style={styles.none}>
          None of your projects has room right now.
        </AppText>
      ) : null}
      {offered.map((project) => (
        <View key={project.id} accessibilityRole="radiogroup" style={styles.roles}>
          {offered.length > 1 ? (
            <AppText variant="strong" heading style={styles.project}>
              {project.title}
            </AppText>
          ) : null}
          {openRoles(project).map(({ id, skill, spots, filled }) => (
            <RoleChoice
              key={id}
              skill={skill}
              isMatch={has(skill)}
              detail={has(skill) ? `${firstName} has this skill` : spotsLabel(spots - filled)}
              selected={id === roleId}
              onSelect={() => setChosen(id)}
            />
          ))}
        </View>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  /** The line under the last role is also the line above the footer. */
  roles: { marginBottom: -1, borderTopWidth: 1, borderTopColor: colors.line },
  none: { paddingHorizontal: space.lg, paddingBottom: space.lg },
  project: { paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.sm },
});
