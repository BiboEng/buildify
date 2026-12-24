import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CheckRow } from '@/components/fields';
import { Icon } from '@/components/icon';
import { Screen } from '@/components/screen';
import { useConfirm, useNotice } from '@/components/sheet';
import { InlineError, LoadingView } from '@/components/states';
import { useSession } from '@/providers/session';
import { useDeleteAccount } from '@/queries/auth';
import { useChats } from '@/queries/chats';
import { useMyProjects } from '@/queries/projects';
import { colors, space } from '@/theme';

import { whatIsLost } from './what-is-lost';

/** Says exactly what goes, and takes two deliberate steps. */
export function DeleteAccountScreen() {
  const confirm = useConfirm();
  const notify = useNotice();
  const { email } = useSession();
  const projects = useMyProjects();
  const chats = useChats();
  const deleteAccount = useDeleteAccount();
  const [isSure, setIsSure] = useState(false);

  const askOnceMore = async () => {
    const confirmed = await confirm({
      title: 'Delete your account for good?',
      message: `This deletes the account of ${email} and everything in it. We can't bring any of it back.`,
      confirmLabel: 'Delete my account',
      isDanger: true,
    });
    if (!confirmed) return;
    try {
      // Once nobody is logged in, the root layout goes back to the start by itself. That can be
      // before this is done, and callbacks given to `mutate` would leave with the screen.
      await deleteAccount.mutateAsync();
    } catch {
      return; // Shown above the button.
    }
    notify('Your account is deleted.');
  };

  if (projects.isPending || chats.isPending) {
    return (
      <Screen scrolls={false}>
        <LoadingView />
      </Screen>
    );
  }
  return (
    <Screen
      footer={
        <>
          <InlineError error={deleteAccount.error} />
          {/* Down here, so nobody faces a button that is off without seeing why. */}
          <CheckRow
            label="I understand that this can't be undone"
            checked={isSure}
            onChange={setIsSure}
          />
          <Button
            label="Delete my account"
            variant="danger"
            disabled={!isSure}
            loading={deleteAccount.isPending}
            onPress={() => void askOnceMore()}
          />
        </>
      }
    >
      <View style={styles.content}>
        <AppText variant="heading">This is deleted right away</AppText>
        {whatIsLost(projects.data, chats.data).map(({ icon, title, detail }) => (
          <View key={title} style={styles.loss}>
            <Icon name={icon} color={colors.quiet} />
            <View style={styles.words}>
              <AppText variant="strong">{title}</AppText>
              {detail ? (
                <AppText variant="small" tone="quiet">
                  {detail}
                </AppText>
              ) : null}
            </View>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg, padding: space.lg },
  loss: { flexDirection: 'row', gap: space.md },
  words: { flex: 1, gap: 2 },
});
