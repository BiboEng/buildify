import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';

import { webTextScale } from '@/lib/text-scale';
import { colors, type, type TypeName } from '@/theme';

const TONES = {
  text: colors.text,
  quiet: colors.quiet,
  lit: colors.lit,
  danger: colors.danger,
  ink: colors.ink,
  onBoard: colors.onBoard,
} as const;

export type TextTone = keyof typeof TONES;

export interface AppTextProps extends TextProps {
  variant?: TypeName;
  tone?: TextTone;
  /** Lets screen readers jump here. On by default for titles and headings. */
  heading?: boolean;
}

/** The only way text gets on screen, so sizes and colours always come from the theme. */
export function AppText({
  variant = 'body',
  tone = 'text',
  heading = variant === 'title' || variant === 'heading',
  maxFontSizeMultiplier,
  style,
  ...props
}: AppTextProps) {
  return (
    <Text
      accessibilityRole={heading ? 'header' : undefined}
      {...props}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[
        styles.text,
        textStyle(variant, maxFontSizeMultiplier),
        { color: TONES[tone] },
        style,
      ]}
    />
  );
}

/** For the few places that need the raw style, such as a text input. */
export function textStyle(variant: TypeName, maxScale?: number | null): TextStyle {
  const scale = Math.min(webTextScale(), maxScale || Infinity);
  if (scale === 1) return type[variant];
  const { fontSize, lineHeight, fontWeight } = type[variant];
  return { fontSize: fontSize * scale, lineHeight: lineHeight * scale, fontWeight };
}

const styles = StyleSheet.create({
  // Browsers never make text in a row narrower than its longest word, so long names would push past
  // the edge. Phones already do this.
  text: { minWidth: 0 },
});
