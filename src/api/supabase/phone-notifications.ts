import Constants from 'expo-constants';
import { isRunningInExpoGo } from 'expo';
import { Platform as Device } from 'react-native';

import type { NotificationState } from '@/domain/types';

import type { PhoneNotifications } from './platform';

type Library = typeof import('expo-notifications');

/** On Android each kind can be turned off by itself. The database names the one it means. */
const CHANNELS = { matches: 'Matches', invites: 'Invites', messages: 'Messages' };

/**
 * Null in browsers and in Expo Go, and until the app has a project at Expo to send through. The
 * library is only loaded after that, because in Expo Go it complains as soon as it is.
 */
export function createPhoneNotifications(): PhoneNotifications | null {
  const projectId: unknown =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (Device.OS === 'web' || isRunningInExpoGo() || typeof projectId !== 'string') return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- see above
  const library = require('expo-notifications') as Library;

  // While the app is open, the screens and the number on the Matches tab already say it.
  library.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });

  const toState = ({
    granted,
    canAskAgain,
    ios,
  }: Awaited<ReturnType<Library['getPermissionsAsync']>>): NotificationState => {
    const isQuiet = ios?.status === library.IosAuthorizationStatus.PROVISIONAL;
    if (granted || isQuiet) return 'on';
    return canAskAgain ? 'not_asked' : 'off';
  };

  /** Android shows nothing without a channel, not even the question. Does nothing on iPhones. */
  const createChannels = () =>
    Promise.all(
      Object.entries(CHANNELS).map(([id, name]) =>
        library.setNotificationChannelAsync(id, {
          name,
          importance: library.AndroidImportance.HIGH,
        }),
      ),
    );

  return {
    state: async () => toState(await library.getPermissionsAsync()),
    ask: async () => {
      await createChannels();
      return toState(
        await library.requestPermissionsAsync({
          ios: { allowAlert: true, allowSound: true, allowBadge: false },
        }),
      );
    },
    address: async () => {
      await createChannels();
      return (await library.getExpoPushTokenAsync({ projectId })).data;
    },
    onNewAddress: (listener) => {
      const subscription = library.addPushTokenListener(listener);
      return () => subscription.remove();
    },
    stop: async () => {
      await library.dismissAllNotificationsAsync();
      await library.unregisterForNotificationsAsync();
    },
    onTap: (listener) => {
      const open = (response: { notification: { request: { content: { data?: unknown } } } }) => {
        // Otherwise the same tap counts again the next time the tabs open.
        library.clearLastNotificationResponse();
        listener((response.notification.request.content.data as { url?: unknown } | null)?.url);
      };
      const first = library.getLastNotificationResponse();
      if (first) open(first);
      const subscription = library.addNotificationResponseReceivedListener(open);
      return () => subscription.remove();
    },
  };
}
