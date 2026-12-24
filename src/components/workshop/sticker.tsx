import * as WebBrowser from 'expo-web-browser';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { STAGE_LABELS } from '@/domain/labels';
import type { ProjectStage } from '@/domain/types';
import { linkLabel } from '@/domain/validation';
import { colors, space } from '@/theme';

/** The same text always sits at the same slight angle, as if someone stuck it there once. */
function angleFor(text: string): string {
  const sum = [...text].reduce((total, letter) => total + (letter.codePointAt(0) ?? 0), 0);
  return `${((sum % 5) - 2) * 0.9}deg`;
}

interface StickerProps {
  text: string;
  icon?: IconName;
  fill?: string;
  style?: StyleProp<ViewStyle>;
}

/** A die-cut sticker: a flat colour with a white edge. For project stages and links only. */
function Sticker({ text, icon, fill = colors.paper, style }: StickerProps) {
  return (
    <View style={[styles.sticker, { transform: [{ rotate: angleFor(text) }] }, style]}>
      <View style={[styles.face, { backgroundColor: fill }]}>
        {icon ? <Icon name={icon} size={16} color={colors.ink} /> : null}
        <AppText variant="smallStrong" tone="ink" numberOfLines={1} style={styles.text}>
          {text}
        </AppText>
      </View>
    </View>
  );
}

const STAGE_FILLS: Record<ProjectStage, string> = {
  idea: colors.paper,
  in_progress: colors.amber,
  prototype: colors.glass,
  launched: colors.lit,
};

export function StageSticker({
  stage,
  style,
}: {
  stage: ProjectStage;
  style?: StyleProp<ViewStyle>;
}) {
  return <Sticker text={STAGE_LABELS[stage]} fill={STAGE_FILLS[stage]} style={style} />;
}

/** Opens the link in a browser inside the app. Only https links ever get this far. */
export function LinkSticker({ url }: { url: string }) {
  const label = linkLabel(url);
  const isGithub = url.startsWith('https://github.com/');
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={isGithub ? `${label} on GitHub` : label}
      accessibilityHint="Opens in a browser"
      onPress={() => void WebBrowser.openBrowserAsync(url)}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      <Sticker text={label} icon={isGithub ? 'branch' : 'link'} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sticker: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    padding: 2,
    borderRadius: 7,
    backgroundColor: colors.onBoard,
    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.35)',
  },
  face: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: 5,
  },
  text: { flexShrink: 1 },
  link: { minHeight: 44, maxWidth: '100%', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
