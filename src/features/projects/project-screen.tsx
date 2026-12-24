import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/button';
import { Fact, Section } from '@/components/list';
import { Avatar } from '@/components/photo';
import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/states';
import { ShadowBoard } from '@/components/tools/shadow-board';
import { LinkSticker, StageSticker } from '@/components/workshop/sticker';
import { StickyNote } from '@/components/workshop/sticky-note';
import { errorCode } from '@/domain/errors';
import { placeLabel, spotsLabel } from '@/domain/labels';
import type { ProjectDetail } from '@/domain/types';
import { useJoinedSheet } from '@/features/teams/joined-sheet';
import { useSession } from '@/providers/session';
import { useChats } from '@/queries/chats';
import { useMe } from '@/queries/profiles';
import { useProject } from '@/queries/projects';
import { useInvites } from '@/queries/teams';
import { colors, space } from '@/theme';

import { hasFooter, ProjectFooter } from './project-footer';
import { ProjectMenu } from './project-menu';
import { ProjectStatus } from './project-status';
import { ProjectTeam } from './project-team';
import { openSpots, rolesFor, roleSlots } from './role-slots';

export function ProjectScreen() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  const project = useProject(projectId);
  const isGone = errorCode(project.error) === 'not_found';

  if (project.data && !isGone) return <ProjectPage project={project.data} />;
  return (
    <Screen scrolls={false}>
      {project.isError ? (
        <ErrorView
          error={project.error}
          // Asking again cannot bring back a project that is closed to you.
          onRetry={isGone ? undefined : () => void project.refetch()}
        />
      ) : (
        <LoadingView label="Loading the project" />
      )}
    </Screen>
  );
}

function ProjectPage({ project }: { project: ProjectDetail }) {
  const router = useRouter();
  const { userId } = useSession();
  const { data: me } = useMe();
  const { data: chats = [] } = useChats();
  const { data: invites = [] } = useInvites();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { showJoined, joinedSheet } = useJoinedSheet();

  const isOwner = project.ownerId === userId;
  const isMember = project.teamChatId !== null;
  // Someone on the team does not need to know which other roles they could fill.
  const mySkills = isMember ? [] : (me?.skills ?? []);
  const fits = rolesFor(project, mySkills);
  const open = openSpots(project);
  const here = invites.filter((invite) => invite.project.id === project.id);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/projects'));

  const footer = {
    project,
    invite: here.find((invite) => invite.to.id === userId),
    chat: chats.find((chat) => chat.kind === 'direct' && chat.project?.id === project.id),
    unread: chats.find(({ id }) => id === project.teamChatId)?.unreadCount ?? 0,
    onJoined: showJoined,
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <View style={styles.actions}>
              {isOwner ? (
                <IconButton
                  icon="edit"
                  label="Edit project"
                  onPress={() => router.push(`/project/${project.id}/edit`)}
                />
              ) : null}
              {isOwner && project.status === 'closed' ? null : (
                <IconButton icon="more" label="More options" onPress={() => setIsMenuOpen(true)} />
              )}
            </View>
          ),
        }}
      />
      <Screen footer={hasFooter(footer) ? <ProjectFooter {...footer} /> : undefined}>
        {project.coverUrl ? (
          <View style={styles.cover}>
            <Image
              source={project.coverUrl}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={150}
              aria-hidden
            />
            <StageSticker stage={project.stage} style={styles.stageOnCover} />
          </View>
        ) : null}

        <View style={styles.top}>
          {project.coverUrl ? null : <StageSticker stage={project.stage} />}
          <AppText variant="title">{project.title}</AppText>
          <View style={styles.facts}>
            <View style={styles.owner}>
              <Avatar person={project.owner} size={22} />
              <AppText variant="small" tone="quiet" style={styles.shrink}>
                {project.owner.name}
              </AppText>
            </View>
            <Fact icon="pin">{placeLabel(project)}</Fact>
            {project.school ? <Fact icon="school">{project.school}</Fact> : null}
          </View>
          <StickyNote style={styles.note}>{project.pitch}</StickyNote>
          <ProjectStatus project={project} isOwner={isOwner} />
        </View>

        <View>
          <View style={styles.boardTitle}>
            <AppText variant="heading" style={styles.fill}>
              Roles
            </AppText>
            {open > 0 ? (
              <AppText variant="small" tone="quiet">
                {spotsLabel(open)}
              </AppText>
            ) : null}
          </View>
          {fits > 0 ? (
            <AppText variant="strong" tone="lit" style={styles.fits}>
              {`Needs ${fits} of your skills`}
            </AppText>
          ) : null}
          <ShadowBoard
            slots={roleSlots(project, {
              skills: mySkills,
              invites: here.filter((invite) => invite.from.id === userId),
            })}
            columns={3}
            toolSize={72}
            style={styles.board}
          />
        </View>

        {project.description || project.links.length > 0 ? (
          <Section title="About">
            <View style={styles.about}>
              {project.description ? <AppText>{project.description}</AppText> : null}
              {project.links.length > 0 ? (
                <View style={styles.links}>
                  {project.links.map((url) => (
                    <LinkSticker key={url} url={url} />
                  ))}
                </View>
              ) : null}
            </View>
          </Section>
        ) : null}

        <Section title="Team" padded={false} style={styles.team}>
          <ProjectTeam project={project} myId={userId} />
        </Section>
      </Screen>

      <ProjectMenu
        project={project}
        myId={userId}
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        onLeft={leave}
      />
      {joinedSheet}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  actions: { flexDirection: 'row' },
  cover: { width: '100%', aspectRatio: 16 / 9, backgroundColor: colors.line },
  stageOnCover: { position: 'absolute', right: space.lg, bottom: -space.md },
  top: { gap: space.md, padding: space.lg, paddingBottom: space.xl },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, rowGap: space.sm },
  owner: { flexDirection: 'row', alignItems: 'center', gap: space.sm, maxWidth: '100%' },
  note: { marginVertical: space.xs },
  boardTitle: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
  },
  fits: { paddingHorizontal: space.lg, paddingBottom: space.sm },
  board: {
    paddingVertical: space.xl,
    paddingHorizontal: space.sm,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  about: { gap: space.md },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md },
  team: { borderBottomWidth: 0, paddingBottom: 0 },
});
