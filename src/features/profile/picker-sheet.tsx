import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { FieldError } from '@/components/fields';
import { Section } from '@/components/list';
import { Sheet } from '@/components/sheet';
import { space, TOUCH_TARGET } from '@/theme';

/** Shows what is picked now, and opens a sheet to change it. */
export function PickedSection({
  title,
  error,
  padded,
  onChange,
  children,
}: {
  title: string;
  error: string | undefined;
  padded?: boolean;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <Section
      title={title}
      padded={padded}
      action={
        <Button
          label="Change"
          accessibilityLabel={`Change ${title.toLowerCase()}`}
          variant="plain"
          onPress={onChange}
          style={styles.change}
        />
      }
    >
      {children}
      <View style={padded === false && styles.error}>
        <FieldError message={error} />
      </View>
    </Section>
  );
}

/** The choices go straight into the form. They are saved with everything else. */
export function PickerSheet({
  isOpen,
  title,
  count,
  onClose,
  children,
}: {
  isOpen: boolean;
  title: string;
  count: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      footer={
        <>
          <AppText variant="small" tone="quiet" accessibilityLiveRegion="polite">
            {count}
          </AppText>
          <Button label="Done" onPress={onClose} />
        </>
      }
    >
      {children}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  error: { paddingHorizontal: space.lg },
  change: { minHeight: TOUCH_TARGET, paddingVertical: space.sm, marginRight: -space.md },
});
