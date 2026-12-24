import { Stack } from 'expo-router';

import { stackOptions } from '@/navigation-theme';

export default function AuthLayout() {
  return (
    <Stack screenOptions={stackOptions}>
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      <Stack.Screen name="sign-up" options={{ title: 'Create an account' }} />
      <Stack.Screen name="log-in" options={{ title: 'Log in' }} />
    </Stack>
  );
}
