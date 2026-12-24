import type { ProjectSummary } from '@/domain/types';
import { useLeaveProject } from '@/queries/teams';

import { useAskFirst } from './use-ask-first';

/** The same question whether you leave from the project or from its chat. */
export function useLeaveTeam(onLeft: () => void) {
  const askFirst = useAskFirst();
  const { mutateAsync: leave } = useLeaveProject();

  return async (project: ProjectSummary) => {
    const hasLeft = await askFirst({
      title: `Leave ${project.title}?`,
      message:
        'Your role opens again and you lose the team chat. To come back, you need a new invite.',
      confirmLabel: 'Leave the team',
      run: () => leave(project.id),
      done: `You left ${project.title}.`,
    });
    if (hasLeft) onLeft();
  };
}
