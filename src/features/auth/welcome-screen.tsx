import { useRouter } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { ShadowBoard, useToolsPerRow, type BoardSlot } from '@/components/tools/shadow-board';
import { Tool, type ToolState } from '@/components/tools/tool';
import type { SkillId } from '@/domain/skills';
import { useTextScale } from '@/lib/text-scale';
import { colors, space } from '@/theme';

/** A project that has some of what it needs. The outlines are what is still missing. */
const BOARD: [SkillId, ToolState][] = [
  ['web', 'hung'],
  ['soldering', 'missing'],
  ['ui-design', 'hung'],
  ['cad', 'hung'],
  ['firmware', 'hung'],
  ['photography', 'hung'],
  ['machining', 'hung'],
  ['marketing', 'missing'],
  ['copywriting', 'missing'],
  ['data-analysis', 'hung'],
  ['fundraising', 'hung'],
  ['music', 'missing'],
];

const slots = BOARD.map(([skill, state]): BoardSlot => ({ key: skill, skill, state }));

const ROW_HEIGHT = 104;
/** What the words and both buttons need at normal text size. */
const WORDS_HEIGHT = 460;

/** As many rows of tools as fit above the words, so nobody has to scroll to find the buttons. */
function useRows(): number {
  const { height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const left = height - top - bottom - WORDS_HEIGHT * useTextScale();
  return Math.min(3, Math.max(1, Math.floor(left / ROW_HEIGHT)));
}

/** The outline and the tool mean the same here as on every card in the app. */
function Reason({ state, title, detail }: { state: ToolState; title: string; detail: string }) {
  return (
    <View style={styles.reason}>
      <Tool id="wrench" state={state} size={48} />
      <View style={styles.reasonText}>
        <AppText variant="strong">{title}</AppText>
        <AppText tone="quiet">{detail}</AppText>
      </View>
    </View>
  );
}

export function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const shown = useRows() * useToolsPerRow();

  return (
    <Screen
      footer={
        <>
          <Button label="Create an account" onPress={() => router.push('/sign-up')} />
          <Button label="Log in" variant="secondary" onPress={() => router.push('/log-in')} />
        </>
      }
    >
      <View style={[styles.wall, { paddingTop: insets.top + space.xl }]} aria-hidden>
        {/* The key keeps the tools still if the number of rows changes. */}
        <ShadowBoard key={shown} slots={slots.slice(0, shown)} toolSize={64} style={styles.board} />
      </View>
      <View style={styles.words}>
        <View>
          <AppText variant="title">Buildify</AppText>
          <AppText>Find someone to build a project with.</AppText>
        </View>
        <Reason
          state="missing"
          title="You have a project"
          detail="Say which skills it still needs, and see the people who have them."
        />
        <Reason
          state="hung"
          title="You have skills but no idea"
          detail="Find a project that needs them, or another person to come up with one together."
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wall: {
    paddingHorizontal: space.sm,
    paddingBottom: space.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    backgroundColor: colors.panel,
  },
  board: { overflow: 'visible' },
  words: { gap: space.xl, padding: space.lg, paddingTop: space.xl },
  reason: { flexDirection: 'row', gap: space.md, marginLeft: -space.sm },
  reasonText: { flex: 1, gap: 2 },
});
