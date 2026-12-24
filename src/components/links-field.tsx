import { StyleSheet, View } from 'react-native';

import { colors, space } from '@/theme';

import { Button, IconButton } from './button';
import { Field, TextField } from './fields';

interface LinksFieldProps {
  label: string;
  hint?: string;
  /** One entry per box, including empty ones. Checking them is up to the form. */
  value: string[];
  onChange: (links: string[]) => void;
  max: number;
  error?: string;
}

/** A short list of links, with one box each. */
export function LinksField({ label, hint, value, onChange, max, error }: LinksFieldProps) {
  const links = value.length > 0 ? value : [''];
  const set = (index: number, link: string) =>
    onChange(links.map((item, at) => (at === index ? link : item)));

  return (
    <Field label={label} hint={hint} error={error} optional>
      {links.map((link, index) => (
        // The position is the identity here: two boxes can hold the same text while typing.
        <View key={index} style={styles.row}>
          <View style={styles.fill}>
            <TextField
              label={`Link ${index + 1}`}
              hideLabel
              value={link}
              onChangeText={(text) => set(index, text)}
              placeholder="https://"
              autoCapitalize="none"
              autoCorrect={false}
              inputMode="url"
              textContentType="URL"
            />
          </View>
          {links.length > 1 || link ? (
            <IconButton
              icon="close"
              label={`Remove link ${index + 1}`}
              color={colors.quiet}
              onPress={() => onChange(links.filter((_, at) => at !== index))}
            />
          ) : null}
        </View>
      ))}
      {links.length < max ? (
        <Button
          label="Add another link"
          icon="plus"
          variant="plain"
          style={styles.add}
          onPress={() => onChange([...links, ''])}
        />
      ) : null}
    </Field>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  fill: { flex: 1 },
  add: { alignSelf: 'flex-start' },
});
