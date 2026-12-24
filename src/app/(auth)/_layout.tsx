import { Stack } from 'expo-router';

import { stackOptions } from '@/navigation-theme';

/** Without this the first screen would be the first file in the folder, which is the log in. */
export const unstable_settings = { anchor: 'welcome' };

export default function AuthLayout() {
  return (
    <Stack screenOptions={stackOptions}>
      {/* The title is what the back button of the others is called. */}
      <Stack.Screen name="welcome" options={{ headerShown: false, title: 'Buildify' }} />
      <Stack.Screen name="sign-up" options={{ title: 'Create an account' }} />
      <Stack.Screen name="forgot-password" options={{ title: 'New password' }} />
      <Stack.Screen name="log-in" options={{ title: 'Log in' }} />
    </Stack>
  );
}
