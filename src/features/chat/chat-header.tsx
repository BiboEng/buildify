import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/button';
import { Avatar, Cover } from '@/components/photo';
import type { Chat } from '@/domain/types';
import { colors, radius, space, TOUCH_TARGET } from '@/theme';

interface ChatHeaderProps {
  /** Undefined until it has loaded, and once it is closed. */
  chat: Chat | undefined;
  onOpenMenu: () => void;
}

/**
 * Who you are writing with, and the way to their profile or the project. Drawn here and not by the
 * navigator, because its header cannot grow with larger text.
 */
export function ChatHeader({ chat, onOpenMenu }: ChatHeaderProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/matches'));

  return (
    <View style={[styles.header, { paddingTop: insets.top + space.xs }]}>
      <IconButton icon="back" label="Back" onPress={goBack} />
      {chat ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              chat.kind === 'direct'
                ? chat.person.name
                : `${chat.project.title}, ${peopleLabel(chat.memberCount)}`
            }
            accessibilityHint={chat.kind === 'direct' ? 'Opens their profile' : 'Opens the project'}
            onPress={() =>
              chat.kind === 'direct'
                ? router.push(`/person/${chat.person.id}`)
                : router.push(`/project/${chat.project.id}`)
            }
            style={({ pressed }) => [styles.who, pressed && styles.pressed]}
          >
            {chat.kind === 'direct' ? (
              <Avatar person={chat.person} size={36} />
            ) : (
              <Cover coverUrl={chat.project.coverUrl} size={36} />
            )}
            <View style={styles.names}>
              <AppText variant="strong" numberOfLines={2} heading>
                {chat.kind === 'direct' ? chat.person.name : chat.project.title}
              </AppText>
              {chat.kind === 'team' ? (
                <AppText variant="small" tone="quiet">
                  {peopleLabel(chat.memberCount)}
                </AppText>
              ) : null}
            </View>
          </Pressable>
          <IconButton icon="more" label="More options" onPress={onOpenMenu} />
        </>
      ) : null}
    </View>
  );
}

function peopleLabel(count: number): string {
  return count === 1 ? 'Only you so far' : `${count} people`;
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.xs,
    paddingBottom: space.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    backgroundColor: colors.bench,
  },
  who: {
    flex: 1,
    minHeight: TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.xs,
    paddingHorizontal: space.xs,
    borderRadius: radius.control,
  },
  pressed: { backgroundColor: colors.panelPressed },
  names: { flex: 1 },
});
