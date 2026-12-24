import { useRouter } from 'expo-router';

import { errorCopy } from '@/domain/errors';
import type { PersonSummary } from '@/domain/types';
import { useBlock } from '@/queries/safety';

import type { MenuItem } from './sheet';
import { useConfirm, useNotice } from './sheet';

interface Options {
  /** What the report is about, when it is not only about the person. */
  projectId?: string;
  /** Runs once they are blocked. The screen about them has nothing left to show by then. */
  onBlocked: () => void;
}

/** Report and block, for every place that shows a person. Put them last in a `MenuSheet`. */
export function usePersonMenu(person: PersonSummary, { projectId, onBlocked }: Options) {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotice();
  const block = useBlock();
  const firstName = person.name.split(' ')[0] || person.name;

  const askToBlock = async () => {
    const confirmed = await confirm({
      title: `Block ${person.name}?`,
      message:
        "You won't see each other anywhere in Buildify. Your chats end, and if one of you owns a project the other is on, they leave its team. We won't tell them.",
      confirmLabel: `Block ${firstName}`,
      isDanger: true,
    });
    if (!confirmed) return;
    try {
      // Their chat can close before this is done, and callbacks given to `mutate` would go with it.
      await block.mutateAsync(person.id);
    } catch (error) {
      const { title, detail } = errorCopy(error);
      notify(`${title}. ${detail}`);
      return;
    }
    notify(`${firstName} is blocked. You can undo this in Settings.`);
    onBlocked();
  };

  const items: MenuItem[] = [
    {
      label: `Report ${firstName}`,
      icon: 'flag',
      onPress: () =>
        router.push({ pathname: '/report', params: { personId: person.id, projectId } }),
    },
    {
      label: `Block ${firstName}`,
      icon: 'block',
      isDanger: true,
      onPress: () => void askToBlock(),
    },
  ];
  return items;
}
