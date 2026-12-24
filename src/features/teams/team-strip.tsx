import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Cover } from '@/components/photo';
import { useNotice } from '@/components/sheet';
import { InlineError } from '@/components/states';
import { skillLabel } from '@/domain/skills';
import type { DirectChat, Invite, ProjectSummary } from '@/domain/types';
import { useSession } from '@/providers/session';
import { useMyProjects, useProjectDetails } from '@/queries/projects';
import { useCancelInvite, useInvites } from '@/queries/teams';
import { colors, space } from '@/theme';

import { InviteAnswer } from './invite-answer';
import { InviteSheet } from './invite-sheet';
import { useJoinedSheet } from './joined-sheet';
import { firstNameOf } from './names';
import { openRoles, projectsToOffer, teamProjectIds, teamSteps, type TeamStep } from './team-step';

/** Above a one-to-one chat: what you matched on, and the next step towards a team. */
export function TeamStrip({ chat }: { chat: DirectChat }) {
  const { userId: myId } = useSession();
  const { data: invites = [] } = useInvites();
  const { data: myProjects = [] } = useMyProjects();
  const projects = useProjectDetails(teamProjectIds(chat, myProjects));
  const [isInviting, setIsInviting] = useState(false);
  const { showJoined, joinedSheet } = useJoinedSheet();
  const between = { chat, myId, invites, projects };
  const steps = teamSteps(between);
  useWelcome(steps, chat);

  return (
    <View>
      {steps.map((step) => (
        <Step
          key={'invite' in step ? step.invite.id : step.kind}
          step={step}
          chat={chat}
          onInvite={() => setIsInviting(true)}
          onJoined={showJoined}
        />
      ))}
      <InviteSheet
        chat={chat}
        projects={projectsToOffer(between)}
        isOpen={isInviting}
        onClose={() => setIsInviting(false)}
      />
      {joinedSheet}
    </View>
  );
}

/** Tells the owner that the person they invited said yes, if they are here to see it happen. */
function useWelcome([step]: TeamStep[], chat: DirectChat) {
  const notify = useNotice();
  const wasWaiting = useRef(false);
  const joined = step?.kind === 'together' ? step.project.title : null;

  useEffect(() => {
    if (step?.kind === 'waiting') wasWaiting.current = true;
    if (!joined || !wasWaiting.current) return;
    wasWaiting.current = false;
    notify(`${firstNameOf(chat.person)} joined ${joined}.`);
    // Only when the step changes. A new `notify` on every render must not repeat it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step?.kind, joined]);
}

/** What you matched on, and whose turn it is. */
const nextTurn = (firstName: string) => ({
  theirs: `You matched on this. ${firstName} can invite you to join.`,
  full: `You matched on this. Add a role with room to invite ${firstName}.`,
  closed: 'You matched on this. It is closed now.',
  unknown: 'You matched on this.',
});

interface StepProps {
  step: TeamStep;
  chat: DirectChat;
  onInvite: () => void;
  onJoined: (invite: Invite) => void;
}

function Step({ step, chat, onInvite, onJoined }: StepProps) {
  const router = useRouter();
  const firstName = firstNameOf(chat.person);

  switch (step.kind) {
    case 'answer':
      return (
        <Strip
          project={step.invite.project}
          detail={`${firstName} invited you to the ${skillLabel(step.invite.skill)} role`}
        >
          <InviteAnswer invite={step.invite} onJoined={onJoined} />
        </Strip>
      );
    case 'waiting':
      return <WaitingStrip invite={step.invite} />;
    case 'together':
      return (
        <Strip
          project={step.project}
          detail={`You and ${firstName} are on this team`}
          action={
            <Button
              label="Team chat"
              variant="secondary"
              disabled={!step.project.teamChatId}
              onPress={() => router.push(`/chat/${step.project.teamChatId}`)}
            />
          }
        />
      );
    case 'invite': {
      const open = openRoles(step.project).length;
      return (
        <Strip
          project={step.project}
          detail={`You matched on this. ${open === 1 ? '1 role is' : `${open} roles are`} open.`}
          action={<Button label={`Invite ${firstName}`} onPress={onInvite} />}
        />
      );
    }
    case 'start':
      return (
        <View style={styles.strip}>
          <AppText>
            {step.canInvite
              ? `You matched without a project. Start one together, or invite ${firstName} to yours.`
              : 'You matched without a project. Start one together?'}
          </AppText>
          <View style={styles.buttons}>
            <Button
              label="Start a project"
              onPress={() =>
                router.push({ pathname: '/project/new', params: { matchId: chat.matchId } })
              }
              style={styles.button}
            />
            {step.canInvite ? (
              <Button
                label={`Invite ${firstName}`}
                accessibilityLabel={`Invite ${firstName} to one of your projects`}
                variant="secondary"
                onPress={onInvite}
                style={styles.button}
              />
            ) : null}
          </View>
        </View>
      );
    case 'project':
      return <Strip project={step.project} detail={nextTurn(firstName)[step.why]} />;
  }
}

function WaitingStrip({ invite }: { invite: Invite }) {
  const cancel = useCancelInvite();
  return (
    <Strip
      project={invite.project}
      detail={`Invited to the ${skillLabel(invite.skill)} role. No answer yet.`}
      action={
        <Button
          label="Cancel invite"
          variant="plain"
          loading={cancel.isPending}
          onPress={() => cancel.mutate(invite.id)}
        />
      }
    >
      <InlineError error={cancel.error} />
    </Strip>
  );
}

interface StripProps {
  project: ProjectSummary;
  detail: string;
  action?: ReactNode;
  children?: ReactNode;
}

/** The project opens from its name. Anything else to do sits beside it, or under it. */
function Strip({ project, detail, action, children }: StripProps) {
  const router = useRouter();
  return (
    <View style={styles.strip}>
      <View style={styles.line}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${project.title}, ${detail}`}
          accessibilityHint="Opens the project"
          onPress={() => router.push(`/project/${project.id}`)}
          style={({ pressed }) => [styles.project, pressed && styles.pressed]}
        >
          <Cover coverUrl={project.coverUrl} size={44} />
          <View style={styles.words}>
            <AppText variant="strong" numberOfLines={2}>
              {project.title}
            </AppText>
            <AppText variant="small" tone="quiet">
              {detail}
            </AppText>
          </View>
        </Pressable>
        {action}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    backgroundColor: colors.panel,
  },
  /** Larger text pushes the button onto a line of its own. */
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md },
  project: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 180,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  pressed: { opacity: 0.7 },
  words: { flex: 1, gap: 2 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  button: { flexGrow: 1 },
});
