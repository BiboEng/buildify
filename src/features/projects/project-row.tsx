import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { Cover } from '@/components/photo';
import { ShadowBoard, type BoardSlot } from '@/components/tools/shadow-board';
import { ProjectStatusLight } from '@/components/workshop/led';
import { spotsLabel, STATUS_LABELS } from '@/domain/labels';
import type { MyProject } from '@/domain/types';
import { colors, space } from '@/theme';

import { openSpots } from './role-slots';

interface ProjectRowProps {
  project: MyProject;
  /** Invites to it that nobody has answered yet. Only the owner knows. */
  waiting: number;
}

/** A project of yours as a board on the wall: which places are filled, and which are still empty. */
export function ProjectRow({ project, waiting }: ProjectRowProps) {
  const router = useRouter();
  const open = openSpots(project);
  const facts = [
    open > 0 ? spotsLabel(open) : null,
    project.memberCount === 1 ? 'only you so far' : `${project.memberCount} people`,
    waiting > 0 ? (waiting === 1 ? '1 invite waiting' : `${waiting} invites waiting`) : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${project.title}, ${open > 0 ? STATUS_LABELS[project.status] : 'Team is full'}, ${facts}`}
      accessibilityHint="Opens the project"
      onPress={() => router.push(`/project/${project.id}`)}
      style={({ pressed }) => [styles.project, pressed && styles.pressed]}
    >
      <View style={styles.top}>
        <Cover coverUrl={project.coverUrl} skill={project.roles[0]?.skill} size={64} />
        <View style={styles.words}>
          <AppText variant="strong" numberOfLines={2}>
            {project.title}
          </AppText>
          <ProjectStatusLight status={project.status} isFull={open === 0} />
          <AppText variant="small" tone="quiet">
            {facts.charAt(0).toUpperCase() + facts.slice(1)}
          </AppText>
        </View>
        <Icon name="chevron-right" size={18} color={colors.lineStrong} />
      </View>
      {/* Three side by side leave room for the longest names, such as "Photography". */}
      <ShadowBoard slots={boardSlots(project)} columns={3} toolSize={44} style={styles.board} />
    </Pressable>
  );
}

/** One tool for each person who joined, and one outline for the rest of the role. */
function boardSlots({ roles }: MyProject): BoardSlot[] {
  return roles.flatMap(({ id, skill, spots, filled }) => [
    ...Array.from({ length: filled }, (_, index): BoardSlot => ({
      key: `${id}:${index}`,
      skill,
      state: 'hung',
    })),
    ...(filled < spots ? [{ key: `${id}:open`, skill, state: 'missing' } as const] : []),
  ]);
}

const styles = StyleSheet.create({
  project: { borderBottomWidth: 1, borderBottomColor: colors.line },
  pressed: { opacity: 0.75 },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg },
  words: { flex: 1, gap: 2 },
  board: { paddingVertical: space.md, borderTopWidth: 1, borderTopColor: colors.line },
});
