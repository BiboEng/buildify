import type { Stack } from 'expo-router';
import type { ComponentProps } from 'react';

import { colors, type } from './theme';

type StackOptions = Exclude<
  NonNullable<ComponentProps<typeof Stack>['screenOptions']>,
  (...args: never[]) => unknown
>;

/** One header for every pushed screen: plain, dark, with the back arrow and nothing else. */
export const stackOptions: StackOptions = {
  headerStyle: { backgroundColor: colors.bench },
  headerTintColor: colors.text,
  headerTitleStyle: { ...type.heading, color: colors.text },
  headerShadowVisible: false,
  headerBackButtonDisplayMode: 'minimal',
  contentStyle: { backgroundColor: colors.bench },
};
