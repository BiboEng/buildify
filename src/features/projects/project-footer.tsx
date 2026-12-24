import { useRouter } from 'expo-router';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { skillLabel } from '@/domain/skills';
import type { Chat, Invite, ProjectDetail } from '@/domain/types';
import { InviteAnswer } from '@/features/teams/invite-answer';
import { firstNameOf } from '@/features/teams/names';

interface ProjectFooterProps {
  project: ProjectDetail;
  /** Waiting for your answer. */
  invite: Invite | undefined;
  /** The one-to-one chat with the owner about this project, if you matched on it. */
  chat: Chat | undefined;
  /** Not read yet, in the team chat. */
  unread: number;
  onJoined: (invite: Invite) => void;
}

/** Whether there is anything for this person to do at the bottom of the page. */
export const hasFooter = ({ project, invite, chat }: ProjectFooterProps) =>
  Boolean(project.teamChatId || invite || chat);

/** The one thing you came for: the team, the invite or the owner. */
export function ProjectFooter({ project, invite, chat, unread, onJoined }: ProjectFooterProps) {
  const router = useRouter();

  if (project.teamChatId) {
    return (
      <Button
        label={unread > 0 ? `Open the team chat (${unread} new)` : 'Open the team chat'}
        icon="chat"
        onPress={() => router.push(`/chat/${project.teamChatId}`)}
      />
    );
  }
  if (invite) {
    return (
      <>
        <AppText variant="strong">
          {`${firstNameOf(invite.from)} invited you to the ${skillLabel(invite.skill)} role`}
        </AppText>
        <InviteAnswer invite={invite} onJoined={onJoined} />
      </>
    );
  }
  if (chat) {
    return (
      <Button
        label={`Write to ${firstNameOf(project.owner)}`}
        icon="chat"
        onPress={() => router.push(`/chat/${chat.id}`)}
      />
    );
  }
  return null;
}
