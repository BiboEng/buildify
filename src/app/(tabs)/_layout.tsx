import { Tabs } from 'expo-router';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { useUnreadTotal } from '@/queries/chats';
import { useInvites } from '@/queries/teams';
import { useSession } from '@/providers/session';
import { colors, type } from '@/theme';

const TAB_BAR_HEIGHT = 58;

function tabIcon(name: IconName) {
  return function TabIcon({ focused }: { focused: boolean }) {
    return <Icon name={name} color={focused ? colors.lit : colors.quiet} />;
  };
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { userId } = useSession();
  const unread = useUnreadTotal();
  const { data: invites = [] } = useInvites();
  const waiting = unread + invites.filter((invite) => invite.to.id === userId).length;

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bench },
        headerTintColor: colors.text,
        headerTitleStyle: { ...type.title, color: colors.text },
        headerTitleAlign: 'left',
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: colors.bench },
        tabBarStyle: {
          height: TAB_BAR_HEIGHT + insets.bottom,
          paddingTop: 5,
          backgroundColor: colors.panel,
          borderTopColor: colors.line,
        },
        tabBarActiveTintColor: colors.lit,
        tabBarInactiveTintColor: colors.quiet,
        tabBarLabelStyle: type.tab,
        tabBarBadgeStyle: { backgroundColor: colors.lit, color: colors.ink },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Find', headerShown: false, tabBarIcon: tabIcon('cards') }}
      />
      <Tabs.Screen
        name="matches"
        options={{
          title: 'Matches',
          tabBarIcon: tabIcon('toolbox'),
          tabBarBadge: waiting > 0 ? waiting : undefined,
          tabBarAccessibilityLabel: waiting > 0 ? `Matches, ${waiting} new` : 'Matches',
        }}
      />
      <Tabs.Screen name="projects" options={{ title: 'Projects', tabBarIcon: tabIcon('plan') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: tabIcon('person') }} />
    </Tabs>
  );
}
