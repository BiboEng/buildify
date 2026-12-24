import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/photo';
import type { DirectChat } from '@/domain/types';
import { firstNameOf } from '@/features/teams/names';
import { useTextScale } from '@/lib/text-scale';
import { colors, MAX_WIDTH, radius, space } from '@/theme';

/** Half a compartment stays in view, which says that there is more to the side. */
const VISIBLE = 3.5;
const PHOTO = 60;
const WALL = 6;

/**
 * The top tray of the toolbox, with one compartment for each match nobody has written to yet. A
 * tray always spans the whole box, so a few compartments can be empty.
 */
export function MatchTray({ matches }: { matches: DirectChat[] }) {
  const router = useRouter();
  const screen = Math.min(useWindowDimensions().width, MAX_WIDTH);
  const visible = Math.max(1.6, VISIBLE / useTextScale());
  const width = Math.floor(screen / visible);
  const blanks = Math.max(0, Math.ceil(visible) - matches.length);

  return (
    <View style={styles.tray}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.compartments}
      >
        {matches.map((chat) => (
          <Pressable
            key={chat.id}
            accessibilityRole="button"
            accessibilityLabel={`${chat.person.name}, ${chat.project?.title ?? 'no project yet'}, new match`}
            accessibilityHint="Opens the chat"
            onPress={() => router.push(`/chat/${chat.id}`)}
            style={({ pressed }) => [styles.compartment, { width }, pressed && styles.pressed]}
          >
            <Avatar person={chat.person} size={PHOTO} />
            <AppText variant="smallStrong" numberOfLines={1} style={styles.centered}>
              {firstNameOf(chat.person)}
            </AppText>
            <AppText variant="small" tone="quiet" numberOfLines={2} style={styles.centered}>
              {chat.project?.title ?? 'No project yet'}
            </AppText>
          </Pressable>
        ))}
        {Array.from({ length: blanks }, (_, index) => (
          <View key={index} style={[styles.compartment, { width }]} aria-hidden />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  /** The same green enamel as the empty toolbox, lighter along the edge that catches the lamp. */
  tray: {
    borderTopWidth: 2,
    borderTopColor: colors.litShade,
    backgroundColor: colors.board,
  },
  compartments: { flexGrow: 1, gap: WALL, padding: WALL },
  compartment: {
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: space.sm,
    paddingVertical: space.md,
    borderRadius: radius.card,
    backgroundColor: colors.well,
  },
  pressed: { backgroundColor: colors.panelPressed },
  centered: { textAlign: 'center' },
});
