import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { api } from '@/api';
import { Button } from '@/components/button';
import { ConfirmProvider, NoticeProvider } from '@/components/sheet';
import { ErrorView, LoadingView } from '@/components/states';
import { stackOptions } from '@/navigation-theme';
import { SessionProvider, useSessionState } from '@/providers/session';
import { queryClient } from '@/queries/client';
import { useMe } from '@/queries/profiles';
import { colors, MAX_WIDTH, space } from '@/theme';

void SplashScreen.preventAutoHideAsync();

/**
 * Opening a link to one screen puts the tabs underneath it, so there is always a way back. While
 * nobody is logged in, Expo Router says in development that it skips this. That is fine.
 */
export const unstable_settings = { anchor: '(tabs)' };

const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.lit,
    background: colors.bench,
    card: colors.bench,
    text: colors.text,
    border: colors.line,
  },
};

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <ThemeProvider value={navigationTheme}>
            <StatusBar style="light" />
            <View style={styles.app}>
              <ConfirmProvider>
                <NoticeProvider>
                  <Screens />
                </NoticeProvider>
              </ConfirmProvider>
            </View>
          </ThemeProvider>
        </SessionProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

/** Shows only the screens that make sense right now: logged out, setting up, or in the app. */
function Screens() {
  const session = useSessionState();
  const me = useMe({ enabled: session.status === 'signed_in' });
  const isSignedIn = session.status === 'signed_in';
  const isLoading = session.status === 'loading' || (isSignedIn && me.isPending);

  useEffect(() => {
    if (!isLoading) SplashScreen.hide();
  }, [isLoading]);

  if (isLoading) return <LoadingView label="Opening Buildify" />;
  if (isSignedIn && !me.data) {
    return (
      <View style={styles.failed}>
        <ErrorView error={me.error} onRetry={() => void me.refetch()} />
        <Button label="Log out" variant="plain" onPress={() => void api.auth.logOut()} />
      </View>
    );
  }

  const isReady = isSignedIn && me.data?.onboardingStep === null;
  return (
    <Stack screenOptions={stackOptions}>
      <Stack.Screen name="auth-callback" options={{ headerShown: false }} />
      <Stack.Protected guard={!isSignedIn}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={isSignedIn && !isReady}>
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={isReady}>
        {/* The title is what the back button of every screen on top of the tabs is called. */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Buildify' }} />
        <Stack.Screen name="chat/[chatId]" options={{ title: 'Chat' }} />
        <Stack.Screen name="person/[personId]" options={{ title: 'Profile' }} />
        <Stack.Screen name="profile/edit" options={{ title: 'Edit profile' }} />
        <Stack.Screen name="project/new" options={{ title: 'New project' }} />
        <Stack.Screen name="project/[projectId]/index" options={{ title: 'Project' }} />
        <Stack.Screen name="project/[projectId]/edit" options={{ title: 'Edit project' }} />
        <Stack.Screen name="report" options={{ title: 'Report', presentation: 'modal' }} />
        <Stack.Screen name="settings/index" options={{ title: 'Settings' }} />
        <Stack.Screen name="settings/blocked" options={{ title: 'Blocked people' }} />
        <Stack.Screen name="settings/delete-account" options={{ title: 'Delete account' }} />
      </Stack.Protected>
    </Stack>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Platform.OS === 'web' ? colors.well : colors.bench },
  app: {
    flex: 1,
    width: '100%',
    maxWidth: Platform.OS === 'web' ? MAX_WIDTH : undefined,
    alignSelf: 'center',
    backgroundColor: colors.bench,
  },
  failed: { flex: 1, padding: space.lg, backgroundColor: colors.bench },
});
