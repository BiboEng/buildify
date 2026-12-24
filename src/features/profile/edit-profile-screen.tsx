import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { FieldError } from '@/components/fields';
import { Section } from '@/components/list';
import { Screen } from '@/components/screen';
import { Sheet, useNotice } from '@/components/sheet';
import { InterestPicker, SkillPicker, toggled } from '@/components/skill-picker';
import { InlineError } from '@/components/states';
import { ShadowBoard, type BoardSlot } from '@/components/tools/shadow-board';
import { interestLabel } from '@/domain/skills';
import type { MyProfile } from '@/domain/types';
import { LIMITS } from '@/domain/validation';
import { useUnsavedChanges } from '@/features/projects/use-unsaved-changes';
import { useMe, useUpdateProfile } from '@/queries/profiles';
import { colors, space } from '@/theme';

import {
  changedFields,
  checkDraft,
  chosenLabel,
  draftFrom,
  invalidFields,
  problemSummary,
  type ProfileDraft,
} from './profile-draft';
import {
  AboutFields,
  HoursField,
  IntentField,
  LinkFields,
  type FocusHandle,
} from './profile-fields';

type Picker = 'skills' | 'interests';

export function EditProfileScreen() {
  const me = useMe();
  // Only missing for a moment, while logging out.
  return me.data ? <EditProfile me={me.data} /> : null;
}

function EditProfile({ me }: { me: MyProfile }) {
  const router = useRouter();
  const notify = useNotice();
  /** Other screens can link to one part, such as `?section=skills` from the deck. */
  const { section } = useLocalSearchParams<{ section?: string }>();
  const update = useUpdateProfile();

  // What was saved when the form opened. A refresh in the background must not undo any typing.
  const [saved] = useState(me);
  const [draft, setDraft] = useState(() => draftFrom(me));
  const [hasTried, setHasTried] = useState(false);
  const [picker, setPicker] = useState<Picker | null>(null);

  const scroll = useRef<ScrollViewInstance>(null);
  const places = useRef<Record<string, number>>({});
  const about = useRef<FocusHandle>(null);
  const links = useRef<FocusHandle>(null);

  const changed = changedFields(saved, draft);
  const checked = checkDraft(draft, changed);
  const errors = hasTried && !checked.ok ? checked.errors : {};
  const leave = useUnsavedChanges(changed.length > 0, 'Your changes are not saved yet.');

  const change = (changes: Partial<ProfileDraft>) => setDraft((now) => ({ ...now, ...changes }));
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  const fields = { draft, errors, onChange: change };

  const save = () => {
    if (update.isPending) return;
    setHasTried(true);
    if (!checked.ok) {
      const [field] = invalidFields(checked.errors);
      about.current?.focus(field);
      links.current?.focus(field);
      const y = field && places.current[field];
      if (y !== undefined) scroll.current?.scrollTo({ y });
      return;
    }
    if (changed.length === 0) return goBack();
    update.mutate(checked.value, {
      onSuccess: () => {
        notify('Profile saved.');
        leave(goBack);
      },
    });
  };

  /** Remembers where a part starts, and scrolls to the one the link asked for. */
  const place = (names: string[], { nativeEvent }: LayoutChangeEvent) => {
    const { y } = nativeEvent.layout;
    const isNew = names.every((name) => places.current[name] === undefined);
    for (const name of names) places.current[name] = y;
    if (isNew && section && names.includes(section)) {
      scroll.current?.scrollTo({ y, animated: false });
    }
  };

  return (
    <>
      <Screen
        scrolls={false}
        footer={
          <>
            <InlineError error={update.error} />
            <FieldError message={problemSummary(errors)} />
            <Button label="Save changes" loading={update.isPending} onPress={save} />
          </>
        }
      >
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          <View style={styles.about}>
            <AboutFields ref={about} {...fields} savedPhotoUrl={me.photoUrl} />
          </View>

          <View onLayout={(event) => place(['intent', 'hoursPerWeek'], event)}>
            <Section title="What you are here for">
              <View style={styles.group}>
                <IntentField {...fields} />
                <HoursField {...fields} />
              </View>
            </Section>
          </View>

          <View onLayout={(event) => place(['skills'], event)}>
            <PickedSection
              title="Skills"
              error={errors.skills}
              padded={false}
              onChange={() => setPicker('skills')}
            >
              <ShadowBoard
                slots={draft.skills.map((skill): BoardSlot => ({
                  key: skill,
                  skill,
                  state: 'hung',
                  spoken: 'one of your skills',
                }))}
                toolSize={52}
                style={styles.board}
                empty={
                  <AppText variant="small" tone="quiet" style={styles.empty}>
                    No skills picked.
                  </AppText>
                }
              />
            </PickedSection>
          </View>

          <View onLayout={(event) => place(['interests'], event)}>
            <PickedSection
              title="Interests"
              error={errors.interests}
              onChange={() => setPicker('interests')}
            >
              <AppText tone={draft.interests.length > 0 ? 'text' : 'quiet'}>
                {draft.interests.map(interestLabel).join(', ') || 'No interests picked.'}
              </AppText>
            </PickedSection>
          </View>

          <View onLayout={(event) => place(['portfolioUrls'], event)}>
            <Section style={styles.last}>
              <LinkFields ref={links} {...fields} />
            </Section>
          </View>
        </ScrollView>
      </Screen>

      <PickerSheet
        isOpen={picker === 'skills'}
        title="What can you do?"
        count={chosenLabel(draft.skills.length, LIMITS.skills)}
        onClose={() => setPicker(null)}
      >
        <SkillPicker
          selected={draft.skills}
          onToggle={(skill) => change({ skills: toggled(draft.skills, skill) })}
          max={LIMITS.skills}
        />
      </PickerSheet>
      <PickerSheet
        isOpen={picker === 'interests'}
        title="What are you into?"
        count={chosenLabel(draft.interests.length, LIMITS.interests)}
        onClose={() => setPicker(null)}
      >
        <View style={styles.interests}>
          <InterestPicker
            selected={draft.interests}
            onToggle={(interest) => change({ interests: toggled(draft.interests, interest) })}
            max={LIMITS.interests}
          />
        </View>
      </PickerSheet>
    </>
  );
}

/** Shows what is picked now, and opens a sheet to change it. */
function PickedSection({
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
function PickerSheet({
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
  about: {
    padding: space.lg,
    paddingBottom: space.xl,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  group: { gap: space.xl },
  board: { paddingVertical: space.lg, paddingHorizontal: space.sm },
  empty: { paddingHorizontal: space.sm },
  error: { paddingHorizontal: space.lg },
  change: { minHeight: 44, paddingVertical: space.sm, marginRight: -space.md },
  interests: { paddingHorizontal: space.lg, paddingBottom: space.lg },
  last: { borderBottomWidth: 0, paddingBottom: space.xl },
});
