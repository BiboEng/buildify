import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/photo';
import { PegHoles, ToolSlot } from '@/components/tools/shadow-board';
import type { Invite } from '@/domain/types';
import { InviteAnswer } from '@/features/teams/invite-answer';
import { colors, space } from '@/theme';

interface InviteCardProps {
  invite: Invite;
  /** Whether the role asks for something you can do. */
  isMatch: boolean;
  onJoined: (invite: Invite) => void;
}

/** The place on someone's board that they are keeping for you. */
export function InviteCard({ invite, isMatch, onJoined }: InviteCardProps) {
  const router = useRouter();
  const { project, skill, from } = invite;

  return (
    <View style={styles.invite}>
      <View style={styles.board}>
        <PegHoles />
        <ToolSlot
          skill={skill}
          state={isMatch ? 'lit' : 'missing'}
          spoken="the role you are invited to"
          toolSize={56}
        />
      </View>
      <View style={styles.words}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${project.title}. ${from.name} invited you`}
          accessibilityHint="Opens the project"
          onPress={() => router.push(`/project/${project.id}`)}
          style={({ pressed }) => [styles.project, pressed && styles.pressed]}
        >
          <AppText variant="strong" numberOfLines={2}>
            {project.title}
          </AppText>
          <View style={styles.from}>
            <Avatar person={from} size={22} />
            <AppText variant="small" tone="quiet" numberOfLines={2} style={styles.shrink}>
              {`${from.name} invited you`}
            </AppText>
          </View>
        </Pressable>
        <InviteAnswer invite={invite} onJoined={onJoined} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1, minWidth: 0 },
  invite: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  board: {
    width: 96,
    justifyContent: 'center',
    overflow: 'hidden',
    paddingVertical: space.md,
    backgroundColor: colors.panel,
  },
  words: { flex: 1, gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  project: { gap: space.xs },
  pressed: { opacity: 0.7 },
  from: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
