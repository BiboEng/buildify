import { useConfirm, useNotice } from '@/components/sheet';
import { errorCopy } from '@/domain/errors';
import type { ProjectSummary } from '@/domain/types';
import { useLeaveProject } from '@/queries/teams';

/** Asks first, then leaves. The same words whether you leave from the project or its chat. */
export function useLeaveTeam(onLeft: () => void) {
  const confirm = useConfirm();
  const notify = useNotice();
  const leave = useLeaveProject();

  return async (project: ProjectSummary) => {
    const confirmed = await confirm({
      title: `Leave ${project.title}?`,
      message:
        'Your role opens again and you lose the team chat. The owner has to invite you if you want to come back.',
      confirmLabel: 'Leave the team',
      isDanger: true,
    });
    if (!confirmed) return;
    leave.mutate(project.id, {
      onSuccess: () => {
        notify(`You left ${project.title}.`);
        onLeft();
      },
      onError: (error) => {
        const { title, detail } = errorCopy(error);
        notify(`${title}. ${detail}`);
      },
    });
  };
}
