import { Tabs, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button, IconButton } from '@/components/button';
import { Screen } from '@/components/screen';
import { useMe } from '@/queries/profiles';
import { space } from '@/theme';

import { ProfileView } from './profile-view';

export function MyProfileScreen() {
  const router = useRouter();
  const { data: me } = useMe();
  // Only missing for a moment, while logging out.
  if (!me) return null;

  return (
    <Screen safeBottom={false}>
      <Tabs.Screen
        options={{
          headerRight: () => (
            <IconButton
              icon="settings"
              label="Settings"
              onPress={() => router.push('/settings')}
              style={styles.settings}
            />
          ),
        }}
      />
      <ProfileView person={me}>
        <Button
          label="Edit profile"
          icon="edit"
          variant="secondary"
          onPress={() => router.push('/profile/edit')}
        />
      </ProfileView>
      <AppText variant="small" tone="quiet" style={styles.note}>
        This is what other people see. Your email address is not on it.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  settings: { marginRight: space.xs },
  note: { paddingHorizontal: space.lg },
});
