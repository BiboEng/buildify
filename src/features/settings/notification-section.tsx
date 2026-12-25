import { Linking, StyleSheet } from 'react-native';

import { ListRow, Section } from '@/components/list';
import { useNotice } from '@/components/sheet';
import { errorCopy } from '@/domain/errors';
import type { NotificationState } from '@/domain/types';
import { useNotificationState, useTurnOnNotifications } from '@/queries/notifications';

const DETAIL: Record<NotificationState, string> = {
  on: 'On for matches, invites and messages. Change this in the settings of your phone.',
  off: 'Off. You can turn them on in the settings of your phone.',
  not_asked: 'Off. Turn them on for matches, invites and messages.',
};

/** Shows nothing where the app cannot get notifications. */
export function NotificationSection() {
  const { data: state } = useNotificationState();
  const turnOn = useTurnOnNotifications();
  const notify = useNotice();
  if (!state) return null;

  const change = () => {
    if (state !== 'not_asked') return void Linking.openSettings();
    turnOn.mutate(undefined, {
      onError: (error) => {
        const { title, detail } = errorCopy(error);
        notify(`${title}. ${detail}`);
      },
    });
  };

  return (
    <Section title="Notifications" padded={false} style={styles.rows}>
      <ListRow
        title={state === 'on' ? 'Notifications are on' : 'Turn on notifications'}
        detail={DETAIL[state]}
        detailLines={4}
        icon="bell"
        opensScreen={false}
        onPress={change}
      />
    </Section>
  );
}

const styles = StyleSheet.create({
  /** The last row already ends with a line. */
  rows: { paddingBottom: 0, borderBottomWidth: 0 },
});
