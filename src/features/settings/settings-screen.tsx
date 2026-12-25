import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { ListRow, Section } from '@/components/list';
import { Screen } from '@/components/screen';
import { useConfirm, useNotice } from '@/components/sheet';
import { errorCopy } from '@/domain/errors';
import { useSession } from '@/providers/session';
import { demoAccount, useLogOut } from '@/queries/auth';
import { outbox } from '@/queries/outbox';
import { space } from '@/theme';

import { NotificationSection } from './notification-section';

export function SettingsScreen() {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotice();
  const { email } = useSession();
  const logOut = useLogOut();

  const askToLogOut = async () => {
    const unsent = outbox.getSnapshot().length;
    const confirmed = await confirm({
      title: 'Log out?',
      message:
        unsent > 0
          ? `${unsent === 1 ? 'One message has' : `${unsent} messages have`} not been sent yet and will be lost.`
          : `You can log back in with ${email}.`,
      confirmLabel: 'Log out',
      isDanger: unsent > 0,
    });
    if (!confirmed) return;
    logOut.mutate(undefined, {
      onError: (error) => {
        const { title, detail } = errorCopy(error);
        notify(`${title}. ${detail}`);
      },
    });
  };

  return (
    <Screen>
      <Section title="Account" padded={false} style={styles.rows}>
        <ListRow title="Email" detail={email} detailLines={3} />
        <ListRow
          title="Log out"
          icon="leave"
          opensScreen={false}
          onPress={() => void askToLogOut()}
        />
        <ListRow
          title="Delete account"
          icon="trash"
          titleTone="danger"
          onPress={() => router.push('/settings/delete-account')}
        />
      </Section>

      <NotificationSection />

      <Section title="Privacy" padded={false} style={styles.rows}>
        <ListRow
          title="Blocked people"
          icon="block"
          onPress={() => router.push('/settings/blocked')}
        />
      </Section>

      <Section title="About" style={styles.about}>
        <AppText tone="quiet">{`Buildify ${Constants.expoConfig?.version ?? ''}`.trim()}</AppText>
        {demoAccount ? (
          <AppText tone="quiet">
            This is a demo. The people, projects and messages in it are made up, and everything
            starts over when you close the app.
          </AppText>
        ) : null}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  /** The last row already ends with a line. */
  rows: { paddingBottom: 0, borderBottomWidth: 0 },
  about: { gap: space.xs, borderBottomWidth: 0 },
});
