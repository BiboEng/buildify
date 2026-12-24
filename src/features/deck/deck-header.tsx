import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button, IconButton } from '@/components/button';
import { Icon } from '@/components/icon';
import { useTextScale } from '@/lib/text-scale';
import { colors, radius, space, TOUCH_TARGET } from '@/theme';

import type { DeckOption } from './deck-choice';

function deckTitle(option: DeckOption | null): { title: string; detail: string } {
  return option?.kind === 'looking'
    ? { title: 'Find a project', detail: 'Or someone to start one with' }
    : { title: 'Find people', detail: option ? `For ${option.project.title}` : 'For your project' };
}

const UNDO = 'Undo the last swipe';

interface DeckHeaderProps {
  option: DeckOption | null;
  /** Set when there is something to switch to. */
  onSwitch?: (() => void) | undefined;
  /** Set while the last swipe can be taken back. */
  onUndo?: (() => void) | undefined;
  isUndoing?: boolean;
}

/** From here on the header gives up what it can, so the card keeps its tools. */
const LARGE_TEXT = 1.25;

export function DeckHeader({ option, onSwitch, onUndo, isUndoing = false }: DeckHeaderProps) {
  const isLarge = useTextScale() > LARGE_TEXT;
  const { title, detail } = deckTitle(option);
  const words = (
    <>
      <View style={styles.titleLine}>
        <AppText variant="title">{title}</AppText>
        {onSwitch ? <Icon name="chevron-down" size={22} color={colors.quiet} /> : null}
      </View>
      {isLarge && option?.kind === 'looking' ? null : (
        <AppText variant="small" tone="quiet" numberOfLines={1}>
          {detail}
        </AppText>
      )}
    </>
  );
  return (
    <View style={styles.header}>
      {onSwitch ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title}. ${detail}`}
          accessibilityHint="Changes what you are looking for"
          onPress={onSwitch}
          testID="switch-deck"
          style={({ pressed }) => [styles.title, pressed && styles.pressed]}
        >
          {words}
        </Pressable>
      ) : (
        <View style={styles.title}>{words}</View>
      )}
      {onUndo ? (
        isLarge ? (
          <IconButton icon="undo" label={UNDO} color={colors.lit} onPress={onUndo} />
        ) : (
          <Button
            label="Undo"
            icon="undo"
            variant="plain"
            accessibilityLabel={UNDO}
            loading={isUndoing}
            onPress={onUndo}
            style={styles.undo}
          />
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.sm,
    paddingTop: space.xs,
  },
  title: {
    flex: 1,
    minHeight: TOUCH_TARGET,
    paddingHorizontal: space.sm,
    borderRadius: radius.control,
  },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  pressed: { backgroundColor: colors.panelPressed },
  undo: { paddingHorizontal: space.md },
});
