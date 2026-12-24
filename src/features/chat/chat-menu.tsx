import { useRouter } from 'expo-router';

import { usePersonMenu } from '@/components/person-menu';
import { MenuSheet, useConfirm, useNotice, type MenuItem } from '@/components/sheet';
import { errorCopy } from '@/domain/errors';
import type { Chat, DirectChat, PersonSummary, TeamChat } from '@/domain/types';
import { firstNameOf } from '@/features/teams/names';
import { useLeaveTeam } from '@/features/teams/use-leave-team';
import { useSession } from '@/providers/session';
import { useUnmatch } from '@/queries/safety';

interface MenuProps {
  isOpen: boolean;
  onClose: () => void;
  /** The chat is over for you, so there is nothing left to show. */
  onLeft: () => void;
}

export function ChatMenu({ chat, ...props }: MenuProps & { chat: Chat }) {
  return chat.kind === 'direct' ? (
    <DirectMenu chat={chat} {...props} />
  ) : (
    <TeamMenu chat={chat} {...props} />
  );
}

function DirectMenu({ chat, isOpen, onClose, onLeft }: MenuProps & { chat: DirectChat }) {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotice();
  const unmatch = useUnmatch();
  const personItems = usePersonMenu(chat.person, { onBlocked: onLeft });
  const firstName = firstNameOf(chat.person);

  const askToUnmatch = async () => {
    const confirmed = await confirm({
      title: `Unmatch ${chat.person.name}?`,
      message:
        "This chat closes for both of you and can't be opened again. Teams you share stay as they are.",
      confirmLabel: 'Unmatch',
      isDanger: true,
    });
    if (!confirmed) return;
    unmatch.mutate(chat.matchId, {
      onSuccess: () => {
        notify(`You unmatched ${firstName}.`);
        onLeft();
      },
      onError: (error) => {
        const { title, detail } = errorCopy(error);
        notify(`${title}. ${detail}`);
      },
    });
  };

  const items: MenuItem[] = [
    {
      label: `See ${firstName}'s profile`,
      icon: 'person',
      onPress: () => router.push(`/person/${chat.person.id}`),
    },
    { label: 'Unmatch', icon: 'close', onPress: () => void askToUnmatch() },
    ...personItems,
  ];
  return <MenuSheet isOpen={isOpen} onClose={onClose} title={chat.person.name} items={items} />;
}

function TeamMenu({ chat, isOpen, onClose, onLeft }: MenuProps & { chat: TeamChat }) {
  const router = useRouter();
  const { userId } = useSession();
  const leave = useLeaveTeam(onLeft);
  const { project } = chat;

  const items: MenuItem[] = [
    {
      label: 'See the project',
      icon: 'plan',
      onPress: () => router.push(`/project/${project.id}`),
    },
  ];
  if (project.ownerId !== userId) {
    items.push({
      label: 'Leave the team',
      icon: 'leave',
      isDanger: true,
      onPress: () => void leave(project),
    });
  }
  return <MenuSheet isOpen={isOpen} onClose={onClose} title={project.title} items={items} />;
}

interface MessageMenuProps {
  /** Stays set while the menu closes, or the menu would vanish instead of sliding away. */
  message: { id: string; sender: PersonSummary };
  isOpen: boolean;
  onClose: () => void;
}

/** For one message by someone else. */
export function MessageMenu({ message: { id, sender }, isOpen, onClose }: MessageMenuProps) {
  const router = useRouter();
  return (
    <MenuSheet
      isOpen={isOpen}
      onClose={onClose}
      title={`Message from ${sender.name}`}
      items={[
        {
          label: 'Report this message',
          icon: 'flag',
          onPress: () =>
            router.push({
              pathname: '/report',
              params: { personId: sender.id, messageId: id },
            }),
        },
      ]}
    />
  );
}
