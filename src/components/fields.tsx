import { useId, type ReactNode, type Ref } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';

import { colors, radius, space, TOUCH_TARGET } from '@/theme';

import { AppText, textStyle } from './app-text';
import { IconButton } from './button';
import { Icon } from './icon';

/** A problem with one field, said where the field is. */
export function FieldError({ message }: { message: string | undefined }) {
  if (!message) return null;
  return (
    <View style={styles.error} accessibilityLiveRegion="polite">
      <Icon name="warning" size={18} color={colors.danger} />
      <AppText variant="small" tone="danger" style={styles.fill}>
        {message}
      </AppText>
    </View>
  );
}

interface FieldProps {
  label: string;
  /** Leaves the label to screen readers, when the words above already say it. */
  hideLabel?: boolean;
  hint?: string;
  error?: string;
  /** Says so beside the label. Everything without it has to be filled in. */
  optional?: boolean;
  children: ReactNode;
}

/** The label, hint and error around any input. */
export function Field({ label, hideLabel, hint, error, optional, children }: FieldProps) {
  return (
    <View style={styles.field}>
      {hideLabel ? null : (
        <AppText variant="strong">
          {label}
          {optional ? <AppText tone="quiet"> (optional)</AppText> : null}
        </AppText>
      )}
      {hint ? (
        <AppText variant="small" tone="quiet">
          {hint}
        </AppText>
      ) : null}
      {children}
      <FieldError message={error} />
    </View>
  );
}

interface TextFieldProps extends Omit<TextInputProps, 'style' | 'placeholderTextColor'> {
  label: string;
  hideLabel?: boolean;
  hint?: string;
  error?: string;
  optional?: boolean;
  /** Shows how many characters are left once you get close. */
  limit?: number;
  ref?: Ref<TextInputInstance>;
}

export function TextField({
  label,
  hideLabel,
  hint,
  error,
  optional,
  limit,
  multiline,
  value = '',
  ref,
  ...props
}: TextFieldProps) {
  const left = limit === undefined ? null : limit - value.length;
  const isClose = left !== null && limit !== undefined && left <= Math.max(20, limit * 0.2);
  return (
    <Field label={label} hideLabel={hideLabel} hint={hint} error={error} optional={optional}>
      <TextInput
        ref={ref}
        accessibilityLabel={optional ? `${label}, optional` : label}
        accessibilityHint={hint}
        aria-invalid={Boolean(error)}
        value={value}
        multiline={multiline}
        placeholderTextColor={colors.quiet}
        selectionColor={colors.lit}
        cursorColor={colors.lit}
        keyboardAppearance="dark"
        {...props}
        style={[
          textStyle('body'),
          styles.input,
          multiline && styles.multiline,
          error ? styles.inputError : null,
        ]}
      />
      {isClose ? (
        <AppText variant="small" tone={left < 0 ? 'danger' : 'quiet'} style={styles.count}>
          {left < 0 ? `${-left} too many` : `${left} left`}
        </AppText>
      ) : null}
    </Field>
  );
}

interface PasswordFieldProps extends TextFieldProps {
  isVisible: boolean;
  onToggleVisible: () => void;
}

export function PasswordField({ isVisible, onToggleVisible, ...props }: PasswordFieldProps) {
  return (
    <View>
      <TextField
        {...props}
        secureTextEntry={!isVisible}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
      />
      <IconButton
        icon={isVisible ? 'eye-off' : 'eye'}
        label={isVisible ? 'Hide password' : 'Show password'}
        color={colors.quiet}
        onPress={onToggleVisible}
        style={styles.reveal}
      />
    </View>
  );
}

interface CheckRowProps {
  label: ReactNode;
  /** Needed when the label is not plain text. */
  accessibilityLabel?: string;
  detail?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** `radio` when only one in a group can be chosen. */
  kind?: 'checkbox' | 'radio';
  testID?: string;
}

/** The whole row is the target, not only the box. */
export function CheckRow({
  label,
  accessibilityLabel,
  detail,
  checked,
  onChange,
  kind = 'checkbox',
  testID,
}: CheckRowProps) {
  return (
    <Pressable
      accessibilityRole={kind}
      accessibilityState={{ checked }}
      accessibilityLabel={accessibilityLabel ?? (typeof label === 'string' ? label : undefined)}
      onPress={() => onChange(kind === 'radio' ? true : !checked)}
      testID={testID}
      style={({ pressed }) => [styles.checkRow, pressed && styles.pressed]}
    >
      <View
        style={[
          styles.box,
          kind === 'radio' && styles.radio,
          checked && { backgroundColor: colors.board, borderColor: colors.lit },
        ]}
      >
        {checked ? <Icon name="check" size={18} color={colors.onBoard} /> : null}
      </View>
      <View style={styles.fill}>
        {typeof label === 'string' ? <AppText>{label}</AppText> : label}
        {detail ? (
          <AppText variant="small" tone="quiet">
            {detail}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

interface OptionProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
}

/** One of several things you can switch on, such as a skill or an interest. */
export function Option({ label, selected, onPress, disabled = false, testID }: OptionProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.option,
        pressed && styles.pressed,
        selected && styles.optionSelected,
        disabled && styles.disabled,
      ]}
    >
      {selected ? <Icon name="check" size={18} color={colors.onBoard} /> : null}
      <AppText variant={selected ? 'strong' : 'body'} tone={selected ? 'onBoard' : 'text'}>
        {label}
      </AppText>
    </Pressable>
  );
}

interface StepperProps {
  /** What is being counted, such as "Hours a week". */
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** The value in words, such as "3 open spots". */
  valueLabel?: string;
}

export function Stepper({
  label,
  value,
  min,
  max,
  onChange,
  valueLabel = String(value),
}: StepperProps) {
  const id = useId();
  const change = (by: number) => onChange(Math.min(max, Math.max(min, value + by)));
  return (
    <View
      style={styles.stepper}
      accessible={false}
      nativeID={id}
      role="group"
      aria-label={`${label}, ${valueLabel}`}
    >
      <IconButton
        icon="minus"
        label={`Fewer: ${label}`}
        onPress={() => change(-1)}
        disabled={value <= min}
      />
      <AppText variant="strong" style={styles.stepperValue} accessibilityLiveRegion="polite">
        {valueLabel}
      </AppText>
      <IconButton
        icon="plus"
        label={`More: ${label}`}
        onPress={() => change(1)}
        disabled={value >= max}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  field: { gap: space.xs },
  error: { flexDirection: 'row', gap: space.xs, alignItems: 'flex-start', paddingTop: 2 },
  input: {
    minHeight: 48,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    marginTop: space.xs,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.well,
    color: colors.text,
  },
  multiline: { minHeight: 112, textAlignVertical: 'top' },
  inputError: { borderColor: colors.danger },
  count: { textAlign: 'right' },
  reveal: { position: 'absolute', top: 0, right: 0, transform: [{ translateY: -10 }] },
  checkRow: {
    minHeight: TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.control,
  },
  pressed: { backgroundColor: colors.panelPressed },
  box: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: colors.lineStrong,
    backgroundColor: colors.well,
  },
  radio: { borderRadius: 13 },
  option: {
    minHeight: TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  optionSelected: { backgroundColor: colors.board, borderColor: colors.lit },
  disabled: { opacity: 0.45 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  stepperValue: { minWidth: 72, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
