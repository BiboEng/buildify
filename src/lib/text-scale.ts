import { Platform, useWindowDimensions } from 'react-native';

/**
 * Phones scale text themselves. Browsers do not, so tests set `__buildifyTextScale` to see the web
 * build the way someone with larger text sees the app.
 */
export function webTextScale(): number {
  if (Platform.OS !== 'web') return 1;
  const scale = (globalThis as { __buildifyTextScale?: unknown }).__buildifyTextScale;
  return typeof scale === 'number' && scale > 0 ? scale : 1;
}

/** How much larger than normal text is right now, for layouts that need to make room for it. */
export function useTextScale(): number {
  const { fontScale } = useWindowDimensions();
  return Platform.OS === 'web' ? webTextScale() : fontScale;
}
