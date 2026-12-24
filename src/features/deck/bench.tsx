import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { OfflineBar } from '@/components/screen';
import { PegHoles, ShadowBoard, type BoardSlot } from '@/components/tools/shadow-board';
import { LabelStrip } from '@/components/workshop/label-strip';
import { Tape } from '@/components/workshop/tape';
import { colors, radius, space } from '@/theme';

import { Workbench } from './workbench';

interface BenchProps {
  header: ReactNode;
  /** Pass and Like, while there are cards. */
  buttons?: ReactNode;
  children: ReactNode;
}

/** The frame of the deck: the header, the cutting mat with a card on it, and the buttons. */
export function Bench({ header, buttons, children }: BenchProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <OfflineBar />
      {header}
      <View style={styles.bench}>
        <Workbench />
        {children}
      </View>
      {buttons}
    </View>
  );
}

/** Stands in for the swipe card when there is none: same place, same size, same tape. */
export function BenchCard({ picture, children }: { picture?: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <ScrollView contentContainerStyle={styles.scroll} bounces={false}>
        {picture}
        <View style={styles.content}>{children}</View>
      </ScrollView>
      <Tape style={styles.tape} />
    </View>
  );
}

export interface BenchAction {
  label: string;
  onPress: () => void;
  loading?: boolean;
}

interface BenchMessageProps {
  title: string;
  detail: string;
  /** What this deck looks at, so it is clear what would change it. */
  board?: { title: string; slots: BoardSlot[] };
  /** Looks like the card of a project that still has to be filled in. */
  isBlankProject?: boolean;
  /** The most useful next step comes first. */
  actions: BenchAction[];
}

export function BenchMessage({
  title,
  detail,
  board,
  isBlankProject = false,
  actions,
}: BenchMessageProps) {
  return (
    <BenchCard picture={isBlankProject ? <BlankPicture /> : null}>
      <View style={styles.words}>
        <AppText variant="title">{title}</AppText>
        <AppText tone="quiet">{detail}</AppText>
      </View>
      {board && board.slots.length > 0 ? (
        <View style={styles.boardArea}>
          <AppText variant="strong">{board.title}</AppText>
          <ShadowBoard slots={board.slots} columns={3} toolSize={52} style={styles.board} />
        </View>
      ) : null}
      <View style={styles.actions}>
        {actions.map(({ label, onPress, loading }, index) => (
          <Button
            key={label}
            label={label}
            variant={index === 0 ? 'primary' : 'secondary'}
            loading={loading}
            onPress={onPress}
          />
        ))}
      </View>
    </BenchCard>
  );
}

function BlankPicture() {
  return (
    <View style={styles.picture} aria-hidden>
      <PegHoles />
      <LabelStrip kind="project" style={styles.label} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bench },
  bench: { flex: 1, paddingHorizontal: space.xl, paddingTop: 30, paddingBottom: space.xl },
  card: {
    flex: 1,
    borderRadius: radius.card,
    backgroundColor: colors.panel,
    boxShadow: '0 5px 10px rgba(0, 0, 0, 0.35)',
  },
  scroll: { flexGrow: 1 },
  picture: {
    flexGrow: 1,
    minHeight: 120,
    overflow: 'hidden',
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    backgroundColor: colors.line,
  },
  label: { position: 'absolute', left: 0, bottom: space.md },
  content: {
    flexGrow: 1,
    gap: space.xl,
    paddingHorizontal: space.lg,
    paddingTop: space.xxl,
    paddingBottom: space.lg,
  },
  words: { gap: space.sm },
  boardArea: { gap: space.md },
  board: { marginHorizontal: -space.xs },
  actions: { gap: space.sm, marginTop: 'auto' },
  tape: { position: 'absolute', top: -14, alignSelf: 'center', transform: [{ rotate: '-2deg' }] },
});
