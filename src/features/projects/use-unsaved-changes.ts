import { usePreventRemove } from 'expo-router';
import { useState } from 'react';

import { useConfirm } from '@/components/sheet';

/**
 * Asks before going back would throw away what someone typed, whichever way they go back. Returns
 * a function that leaves without asking, for after a save.
 */
export function useUnsavedChanges(hasChanges: boolean, message: string) {
  const confirm = useConfirm();
  const [canLeave, setCanLeave] = useState(false);

  const stopAsking = usePreventRemove(hasChanges && !canLeave, ({ repeat }) => {
    const ask = async () => {
      const confirmed = await confirm({
        title: 'Leave without saving?',
        message,
        confirmLabel: 'Leave without saving',
        isDanger: true,
      });
      if (!confirmed) return;
      setCanLeave(true);
      repeat();
    };
    void ask();
  });

  return (navigate: () => void) => {
    setCanLeave(true);
    stopAsking();
    navigate();
  };
}
