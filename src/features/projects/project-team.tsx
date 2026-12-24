import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/button';
import { Icon } from '@/components/icon';
import { Avatar } from '@/components/photo';
import { MenuSheet } from '@/components/sheet';
import { skillLabel } from '@/domain/skills';
import type { ProjectDetail, TeamMember } from '@/domain/types';
import { firstNameOf } from '@/features/teams/names';
import { useAskFirst } from '@/features/teams/use-ask-first';
import { useRemoveMember } from '@/queries/teams';
import { colors, space } from '@/theme';

interface ProjectTeamProps {
  project: ProjectDetail;
  myId: string;
}

/** Everyone on the team, the owner first. */
export function ProjectTeam({ project, myId }: ProjectTeamProps) {
  const router = useRouter();
  const askFirst = useAskFirst();
  const { mutateAsync: remove } = useRemoveMember(project.id);
  /** Stays set while the menu closes, so its words do not change on the way out. */
  const [chosen, setChosen] = useState<TeamMember | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const isOwner = project.ownerId === myId;

  const askToRemove = ({ person, skill }: TeamMember) => {
    const firstName = firstNameOf(person);
    void askFirst({
      title: `Remove ${person.name} from the team?`,
      message: `${skill ? `The ${skillLabel(skill)} role opens again and ` : ''}${firstName} loses the team chat. To bring them back, you have to invite them again.`,
      confirmLabel: `Remove ${firstName}`,
      run: () => remove(person.id),
      done: `${firstName} is off the team.`,
    });
  };

  return (
    <View>
      {project.members.map((member) => {
        const { person, skill } = member;
        const isMe = person.id === myId;
        const role = member.isOwner ? 'Owner' : skill ? skillLabel(skill) : 'On the team';
        const words = (
          <>
            <Avatar person={person} />
            <View style={styles.words}>
              <AppText variant="strong">{isMe ? `${person.name} (you)` : person.name}</AppText>
              <AppText variant="small" tone="quiet">
                {role}
              </AppText>
            </View>
          </>
        );
        if (isMe) {
          return (
            <View key={person.id} style={styles.row}>
              <View style={styles.person}>{words}</View>
            </View>
          );
        }
        return (
          <View key={person.id} style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${person.name}, ${role}`}
              accessibilityHint="Opens their profile"
              onPress={() => router.push(`/person/${person.id}`)}
              style={({ pressed }) => [styles.person, pressed && styles.pressed]}
            >
              {words}
              {isOwner ? null : <Icon name="chevron-right" size={18} color={colors.lineStrong} />}
            </Pressable>
            {isOwner ? (
              <IconButton
                icon="more"
                label={`Options for ${person.name}`}
                color={colors.quiet}
                onPress={() => {
                  setChosen(member);
                  setIsMenuOpen(true);
                }}
                style={styles.more}
              />
            ) : null}
          </View>
        );
      })}
      {chosen ? (
        <MenuSheet
          isOpen={isMenuOpen}
          onClose={() => setIsMenuOpen(false)}
          title={chosen.person.name}
          items={[
            {
              label: `See ${firstNameOf(chosen.person)}'s profile`,
              icon: 'person',
              onPress: () => router.push(`/person/${chosen.person.id}`),
            },
            {
              label: 'Remove from the team',
              icon: 'leave',
              isDanger: true,
              onPress: () => askToRemove(chosen),
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  person: {
    flex: 1,
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  pressed: { backgroundColor: colors.panelPressed },
  words: { flex: 1, gap: 2 },
  more: { marginRight: space.sm },
});
