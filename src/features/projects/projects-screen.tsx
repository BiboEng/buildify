import { useRouter } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { EmptyView, ErrorView, LoadingView } from '@/components/states';
import { PegHoles } from '@/components/tools/shadow-board';
import { Tool } from '@/components/tools/tool';
import type { MyProject } from '@/domain/types';
import { useSession } from '@/providers/session';
import { useMyProjects } from '@/queries/projects';
import { useInvites } from '@/queries/teams';
import { colors, space } from '@/theme';

import { ProjectRow } from './project-row';

/** Projects you own, and the ones you joined. */
export function ProjectsScreen() {
  const router = useRouter();
  const { userId } = useSession();
  const projects = useMyProjects();
  const { data: invites = [] } = useInvites();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const start = () => router.push('/project/new');

  const refresh = async () => {
    setIsRefreshing(true);
    await projects.refetch();
    setIsRefreshing(false);
  };

  if (!projects.data) {
    return (
      <Screen scrolls={false} safeBottom={false}>
        {projects.isError ? (
          <ErrorView error={projects.error} onRetry={() => void projects.refetch()} />
        ) : (
          <LoadingView label="Loading your projects" />
        )}
      </Screen>
    );
  }

  if (projects.data.length === 0) {
    return (
      <Screen safeBottom={false}>
        <EmptyView
          art={<EmptyBoard />}
          title="No projects yet"
          detail="Start one and say which skills it needs. Projects you join show up here too."
          action={{ label: 'Start a project', onPress: start }}
        />
      </Screen>
    );
  }

  const row = (project: MyProject) => (
    <ProjectRow
      key={project.id}
      project={project}
      waiting={
        invites.filter(({ project: { id }, from }) => id === project.id && from.id === userId)
          .length
      }
    />
  );
  const mine = projects.data.filter((project) => project.isOwner);
  const joined = projects.data.filter((project) => !project.isOwner);

  return (
    <Screen
      safeBottom={false}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => void refresh()}
          tintColor={colors.lit}
          colors={[colors.lit]}
          progressBackgroundColor={colors.panel}
        />
      }
    >
      {mine.length > 0 ? <SectionTitle>Yours</SectionTitle> : null}
      {mine.map(row)}
      {joined.length > 0 ? <SectionTitle>Joined</SectionTitle> : null}
      {joined.map(row)}
      <Button
        label="Start a new project"
        icon="plus"
        variant="secondary"
        onPress={start}
        style={styles.start}
      />
    </Screen>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <AppText variant="heading" style={styles.title}>
      {children}
    </AppText>
  );
}

/** A board with places on it and nothing in them. */
function EmptyBoard() {
  return (
    <View style={styles.emptyBoard} aria-hidden>
      <PegHoles />
      <Tool id="caliper" state="missing" size={72} />
      <Tool id="wrench" state="missing" size={72} />
      <Tool id="pencil" state="missing" size={72} />
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    paddingBottom: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  start: { margin: space.lg },
  emptyBoard: {
    flexDirection: 'row',
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingVertical: space.lg,
    overflow: 'hidden',
    backgroundColor: colors.panel,
  },
});
