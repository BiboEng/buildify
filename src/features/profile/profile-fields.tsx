import { useImperativeHandle, useRef, type Ref } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';

import { CheckRow, Field, Stepper, TextField } from '@/components/fields';
import { Icon } from '@/components/icon';
import { ImageField } from '@/components/image-field';
import { LinksField } from '@/components/links-field';
import { Avatar } from '@/components/photo';
import { hoursLabel } from '@/domain/labels';
import { LIMITS, type FieldErrors, type ProfileField } from '@/domain/validation';
import { colors, space } from '@/theme';

import type { ProfileDraft } from './profile-draft';

interface FieldsProps {
  draft: ProfileDraft;
  errors: FieldErrors<ProfileField>;
  onChange: (changes: Partial<ProfileDraft>) => void;
}

export interface FocusHandle {
  /** Puts the cursor in a field, which also scrolls to it. Ignores fields without one. */
  focus: (field: ProfileField | undefined) => void;
}

function PhotoPreview({ name, url }: { name: string; url: string | null }) {
  if (url || name.trim()) return <Avatar person={{ name, photoUrl: url }} size={84} />;
  return (
    <View style={styles.noPhoto}>
      <Icon name="person" size={36} color={colors.quiet} />
    </View>
  );
}

interface AboutFieldsProps extends FieldsProps {
  savedPhotoUrl: string | null;
  ref?: Ref<FocusHandle>;
}

export function AboutFields({ draft, errors, onChange, savedPhotoUrl, ref }: AboutFieldsProps) {
  const name = useRef<TextInputInstance>(null);
  const bio = useRef<TextInputInstance>(null);
  const city = useRef<TextInputInstance>(null);
  const school = useRef<TextInputInstance>(null);

  useImperativeHandle(ref, () => ({
    focus: (field) => {
      const input = { name, bio, city, school }[field as 'name'];
      input?.current?.focus();
    },
  }));

  return (
    <View style={styles.fields}>
      <ImageField
        label="Photo"
        optional
        preview={(url) => <PhotoPreview name={draft.name} url={url} />}
        savedUrl={savedPhotoUrl}
        value={draft.photo}
        onChange={(photo) => onChange({ photo })}
      />
      <TextField
        ref={name}
        label="Name"
        value={draft.name}
        onChangeText={(text) => onChange({ name: text })}
        error={errors.name}
        limit={LIMITS.name}
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => bio.current?.focus()}
      />
      <TextField
        ref={bio}
        label="Bio"
        hint="One or two lines about what you like to build."
        value={draft.bio}
        onChangeText={(text) => onChange({ bio: text })}
        error={errors.bio}
        limit={LIMITS.bio}
        multiline
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => city.current?.focus()}
      />
      <TextField
        ref={city}
        label="City"
        hint="People and projects in the same city show up sooner."
        value={draft.city}
        onChangeText={(text) => onChange({ city: text })}
        error={errors.city}
        limit={LIMITS.city}
        autoCapitalize="words"
        autoComplete="postal-address-locality"
        textContentType="addressCity"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => school.current?.focus()}
      />
      <TextField
        ref={school}
        label="School"
        optional
        hint="The one you go to, or went to."
        value={draft.school}
        onChangeText={(text) => onChange({ school: text })}
        error={errors.school}
        limit={LIMITS.school}
        autoCapitalize="words"
        returnKeyType="done"
      />
    </View>
  );
}

export function HoursField({ draft, errors, onChange }: FieldsProps) {
  return (
    <Field
      label="Time for a project"
      hint="Roughly what you can spare in a normal week."
      error={errors.hoursPerWeek}
    >
      <View style={styles.stepper}>
        <Stepper
          label="Hours a week"
          value={draft.hoursPerWeek}
          valueLabel={hoursLabel(draft.hoursPerWeek)}
          min={LIMITS.minHours}
          max={LIMITS.maxHours}
          onChange={(hoursPerWeek) => onChange({ hoursPerWeek })}
        />
      </View>
    </Field>
  );
}

/** The title above these fields has to ask the question, because they do not repeat it. */
export function IntentField({ draft, errors, onChange }: FieldsProps) {
  return (
    <Field label="What you are here for" hideLabel error={errors.intent}>
      <CheckRow
        label="I have a project"
        detail="See people who have the skills it needs."
        checked={draft.hasProject}
        onChange={(hasProject) => onChange({ hasProject })}
        testID="has-project"
      />
      <CheckRow
        label="I'm looking for one"
        detail="See projects that need your skills, and people to start one with."
        checked={draft.isLooking}
        onChange={(isLooking) => onChange({ isLooking })}
        testID="is-looking"
      />
    </Field>
  );
}

export function LinkFields({
  draft,
  errors,
  onChange,
  ref,
}: FieldsProps & { ref?: Ref<FocusHandle> }) {
  const github = useRef<TextInputInstance>(null);
  useImperativeHandle(ref, () => ({
    focus: (field) => {
      if (field === 'githubUrl') github.current?.focus();
    },
  }));

  return (
    <View style={styles.fields}>
      <TextField
        ref={github}
        label="GitHub"
        optional
        hint="Your username, or a link to your profile."
        value={draft.githubUrl}
        onChangeText={(githubUrl) => onChange({ githubUrl })}
        error={errors.githubUrl}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
      />
      <LinksField
        label="Other links"
        hint="Your site, a portfolio, or something you made."
        value={draft.portfolioUrls}
        onChange={(portfolioUrls) => onChange({ portfolioUrls })}
        max={LIMITS.portfolioUrls}
        error={errors.portfolioUrls}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fields: { gap: space.xl },
  stepper: { paddingTop: space.xs },
  noPhoto: {
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 42,
    backgroundColor: colors.line,
  },
});
