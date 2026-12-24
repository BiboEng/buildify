import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { skillArea, type SkillId } from '@/domain/skills';
import type { PersonSummary } from '@/domain/types';
import { colors, radius } from '@/theme';

import { AppText } from './app-text';
import { Tool } from './tools/tool';

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = [words[0], words.length > 1 ? words.at(-1) : undefined];
  return letters.map((word) => (word ? [...word][0] : '')).join('');
}

interface AvatarProps {
  person: Pick<PersonSummary, 'name' | 'photoUrl'>;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/** People are round and projects are square, so you can tell them apart in a mixed list. */
export function Avatar({ person, size = 48, style }: AvatarProps) {
  const shape = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={[styles.frame, shape, style]} aria-hidden>
      {person.photoUrl ? (
        <Image source={person.photoUrl} style={styles.image} contentFit="cover" transition={120} />
      ) : (
        <AppText
          variant="strong"
          allowFontScaling={false}
          style={{ fontSize: size * 0.36, lineHeight: size * 0.46 }}
        >
          {initials(person.name)}
        </AppText>
      )}
    </View>
  );
}

interface CoverProps {
  coverUrl: string | null;
  /** Without a cover, the outline of the first tool it needs stands in for it. */
  skill?: SkillId;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

export function Cover({ coverUrl, skill, size = 48, style }: CoverProps) {
  return (
    <View style={[styles.frame, { width: size, height: size }, styles.square, style]} aria-hidden>
      {coverUrl ? (
        <Image source={coverUrl} style={styles.image} contentFit="cover" transition={120} />
      ) : (
        <Tool
          id={skill ? skillArea(skill).tool : 'wrench'}
          state="missing"
          size={Math.round(size * 0.72)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.line,
  },
  square: { borderRadius: radius.card },
  image: { width: '100%', height: '100%' },
});
