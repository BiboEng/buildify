import { useConfirm, useNotice } from '@/components/sheet';
import { errorCopy } from '@/domain/errors';

interface Action {
  title: string;
  message: string;
  confirmLabel: string;
  run: () => Promise<unknown>;
  /** Said once it has worked, such as "You left the team." */
  done: string;
}

/**
 * For actions that are hard to take back: asks, does it, and says how it went. Resolves to whether
 * it happened. Not for `presentation: 'modal'` screens, see `useConfirm`.
 */
export function useAskFirst() {
  const confirm = useConfirm();
  const notify = useNotice();

  return async ({ title, message, confirmLabel, run, done }: Action): Promise<boolean> => {
    if (!(await confirm({ title, message, confirmLabel, isDanger: true }))) return false;
    try {
      await run();
    } catch (error) {
      const problem = errorCopy(error);
      notify(`${problem.title}. ${problem.detail}`);
      return false;
    }
    notify(done);
    return true;
  };
}
