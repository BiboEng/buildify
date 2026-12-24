import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { PickedImage } from '@/domain/types';
import { pickImage } from '@/lib/pick-image';
import { space } from '@/theme';

import { Button } from './button';
import { Field } from './fields';
import { InlineError } from './states';

interface ImageFieldProps {
  label: string;
  hint?: string;
  optional?: boolean;
  /** Draws the picture. Gets the one just picked, or the saved one, or null. */
  preview: (url: string | null) => ReactNode;
  savedUrl: string | null;
  /** Undefined until something changes, and null when the picture was taken off. */
  value: PickedImage | null | undefined;
  onChange: (value: PickedImage | null) => void;
}

/** Chooses a profile photo or a project cover. Nothing is uploaded until the form is saved. */
export function ImageField({
  label,
  hint,
  optional,
  preview,
  savedUrl,
  value,
  onChange,
}: ImageFieldProps) {
  const [error, setError] = useState<unknown>(null);
  const [isPicking, setIsPicking] = useState(false);
  const url = value === undefined ? savedUrl : (value?.uri ?? null);

  const pick = async () => {
    setError(null);
    setIsPicking(true);
    try {
      const image = await pickImage();
      if (image) onChange(image);
    } catch (reason) {
      setError(reason);
    } finally {
      setIsPicking(false);
    }
  };

  return (
    <Field label={label} hint={hint} optional={optional}>
      <View style={styles.row}>
        {preview(url)}
        <View style={styles.buttons}>
          <Button
            label={url ? 'Change photo' : 'Choose a photo'}
            icon="photo"
            variant="secondary"
            loading={isPicking}
            onPress={() => void pick()}
          />
          {url ? (
            <Button label="Remove photo" variant="plain" onPress={() => onChange(null)} />
          ) : null}
        </View>
      </View>
      <InlineError error={error} />
    </Field>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingTop: space.xs },
  buttons: { flex: 1, gap: space.xs },
});
