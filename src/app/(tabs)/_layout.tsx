import { Tabs, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { MatchMoments } from '@/features/deck/match/match-moments';
import { useTextScale } from '@/lib/text-scale';
import { useUnreadTotal } from '@/queries/chats';
import { onNotificationOpened } from '@/queries/notifications';
import { useInvites } from '@/queries/teams';
import { useSession } from '@/providers/session';
import { colors, type } from '@/theme';

/** Room for the icon and the space around it. The label comes on top of this. */
const TAB_BAR_BASE = 44;
/** Tab labels grow with larger text, but only as far as four of them still fit side by side. */
const LARGEST_LABEL = 1.35;

function tabIcon(name: IconName) {
  return function TabIcon({ focused }: { focused: boolean }) {
    return <Icon name={name} color={focused ? colors.lit : colors.quiet} />;
  };
}

function TabLabel({ focused, children }: { focused: boolean; children: string }) {
  return (
    <AppText
      variant="tab"
      tone={focused ? 'lit' : 'quiet'}
      numberOfLines={1}
      maxFontSizeMultiplier={LARGEST_LABEL}
    >
      {children}
    </AppText>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const labelHeight = type.tab.lineHeight * Math.min(useTextScale(), LARGEST_LABEL);
  const { userId } = useSession();
  const unread = useUnreadTotal();
  const { data: invites = [] } = useInvites();
  const waiting = unread + invites.filter((invite) => invite.to.id === userId).length;

  // Here, because there is nowhere to go before someone is logged in and has a profile.
  const router = useRouter();
  useEffect(
    () =>
      onNotificationOpened((path) =>
        // The tabs are always underneath, so going back to them must not add a second set.
        path === '/matches' ? router.dismissTo(path) : router.navigate(path),
      ),
    [router],
  );

  return (
    <MatchMoments>
      <Tabs
        screenOptions={{
          headerStyle: { backgroundColor: colors.bench },
          headerTintColor: colors.text,
          headerTitleStyle: { ...type.title, color: colors.text },
          headerTitleAlign: 'left',
          headerShadowVisible: false,
          sceneStyle: { backgroundColor: colors.bench },
          tabBarStyle: {
            height: TAB_BAR_BASE + labelHeight + insets.bottom,
            paddingTop: 5,
            backgroundColor: colors.panel,
            borderTopColor: colors.line,
          },
          tabBarActiveTintColor: colors.lit,
          tabBarInactiveTintColor: colors.quiet,
          tabBarLabel: TabLabel,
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
    </MatchMoments>
  );
}
