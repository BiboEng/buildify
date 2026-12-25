import { useConfirm } from '@/components/sheet';
import { shouldOfferNotifications, useTurnOnNotifications } from '@/queries/notifications';

/**
 * Offers notifications after the first like, which is when it is clear what they are good for. The
 * phone's own question can only be asked once, so this one comes before it.
 */
export function useOfferNotifications(): () => Promise<void> {
  const confirm = useConfirm();
  const { mutate: turnOn } = useTurnOnNotifications();
  return async () => {
    if (!(await shouldOfferNotifications())) return;
    const wantsThem = await confirm({
      title: 'Hear about it when they like you back?',
      message:
        'Buildify can send you a notification for new matches, invites and messages. You can change this in Settings.',
      confirmLabel: 'Turn on notifications',
    });
    if (wantsThem) turnOn();
  };
}
