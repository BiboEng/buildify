import { usePersonMenu } from '@/components/person-menu';
import { MenuSheet, useNotice, type MenuItem } from '@/components/sheet';
import { errorCopy } from '@/domain/errors';
import type { ProjectDetail } from '@/domain/types';
import { useAskFirst } from '@/features/teams/use-ask-first';
import { useLeaveTeam } from '@/features/teams/use-leave-team';
import { useSetProjectStatus } from '@/queries/projects';

interface ProjectMenuProps {
  project: ProjectDetail;
  myId: string;
  isOpen: boolean;
  onClose: () => void;
  /** You left, or blocked the owner. */
  onLeft: () => void;
}

export function ProjectMenu(props: ProjectMenuProps) {
  return props.project.ownerId === props.myId ? (
    <OwnerMenu {...props} />
  ) : (
    <VisitorMenu {...props} />
  );
}

/** Opening it again is a button on the page itself, next to the words that say it is not open. */
function OwnerMenu({ project, isOpen, onClose }: ProjectMenuProps) {
  const notify = useNotice();
  const askFirst = useAskFirst();
  const { mutate, mutateAsync } = useSetProjectStatus(project.id);

  const pause = () =>
    mutate('paused', {
      onSuccess: () => notify("Paused. New people can't find it until you resume it."),
      onError: (error) => {
        const { title, detail } = errorCopy(error);
        notify(`${title}. ${detail}`);
      },
    });
  const close = () =>
    void askFirst({
      title: `Close ${project.title}?`,
      message:
        'It leaves the deck and any waiting invites are cancelled. Your team and its chat stay, and you can reopen it.',
      confirmLabel: 'Close the project',
      run: () => mutateAsync('closed'),
      done: `${project.title} is closed.`,
    });

  const items: MenuItem[] = [];
  if (project.status === 'open') items.push({ label: 'Pause', icon: 'clock', onPress: pause });
  if (project.status !== 'closed') {
    items.push({ label: 'Close the project', icon: 'close', isDanger: true, onPress: close });
  }
  return <MenuSheet isOpen={isOpen} onClose={onClose} title={project.title} items={items} />;
}

function VisitorMenu({ project, myId, isOpen, onClose, onLeft }: ProjectMenuProps) {
  const leave = useLeaveTeam(onLeft);
  const isMember = project.members.some(({ person }) => person.id === myId);
  const items = usePersonMenu(project.owner, { projectId: project.id, onBlocked: onLeft }).map(
    // The report is about the project here, and it goes along with its owner.
    (item) => (item.icon === 'flag' ? { ...item, label: 'Report this project' } : item),
  );
  if (isMember) {
    items.unshift({
      label: 'Leave the team',
      icon: 'leave',
      onPress: () => void leave(project),
    });
  }
  return <MenuSheet isOpen={isOpen} onClose={onClose} title={project.title} items={items} />;
}
