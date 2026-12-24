import { useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button, IconButton } from '@/components/button';
import { CheckRow, Field, FieldError } from '@/components/fields';
import { FormScroll } from '@/components/form-scroll';
import { Screen } from '@/components/screen';
import { useConfirm, useNotice } from '@/components/sheet';
import { InterestPicker, SkillPicker, toggled } from '@/components/skill-picker';
import { InlineError } from '@/components/states';
import { errorCopy } from '@/domain/errors';
import { ONBOARDING_STEPS, type MyProfile, type OnboardingStep } from '@/domain/types';
import { LIMITS, type ProfileField } from '@/domain/validation';
import {
  checkDraft,
  chosenLabel,
  draftFrom,
  invalidFields,
  STEP_FIELDS,
  type ProfileDraft,
} from '@/features/profile/profile-draft';
import {
  AboutFields,
  HoursField,
  IntentField,
  LinkFields,
  type FocusHandle,
} from '@/features/profile/profile-fields';
import { useLogOut } from '@/queries/auth';
import { useCompleteStep, useMe } from '@/queries/profiles';
import { space } from '@/theme';

import { TapeMeasure } from './tape-measure';

const INTRO: Record<OnboardingStep, { title: string; detail: string }> = {
  about: { title: 'About you', detail: 'This is what other people see.' },
  skills: {
    title: 'What can you do?',
    detail: 'Projects that need these skills show up first.',
  },
  interests: {
    title: 'Time and interests',
    detail: 'Shared interests help you find someone to come up with an idea together.',
  },
  intent: {
    title: 'What are you here for?',
    detail: 'You can choose both, and change your mind later.',
  },
};

export function OnboardingScreen() {
  const me = useMe();
  // Only missing for a moment, while logging out.
  return me.data ? <Steps me={me.data} /> : null;
}

/** Each step is saved on its own, so someone can stop half way and carry on where they were. */
function Steps({ me }: { me: MyProfile }) {
  const [step, setStep] = useState<OnboardingStep>(me.onboardingStep ?? 'about');
  // Holds the answers of every step, so going back never loses what was typed further on.
  const [draft, setDraft] = useState(() => draftFrom(me));
  const [tried, setTried] = useState<OnboardingStep | null>(null);
  const complete = useCompleteStep();
  const form = useRef<FocusHandle>(null);
  const scroll = useRef<ScrollViewInstance>(null);

  const index = ONBOARDING_STEPS.indexOf(step);
  const checked = checkDraft(draft, STEP_FIELDS[step]);
  const errors = tried === step && !checked.ok ? checked.errors : {};
  const change = (changes: Partial<ProfileDraft>) => setDraft((now) => ({ ...now, ...changes }));

  const goTo = (next: OnboardingStep) => {
    complete.reset();
    setStep(next);
  };
  const goBack = () => {
    const previous = ONBOARDING_STEPS[index - 1];
    if (previous && !complete.isPending) goTo(previous);
  };

  const showProblem = (field: ProfileField | undefined) => {
    form.current?.focus(field);
    // What cannot be focused is either at the top or at the end.
    if (field === 'intent') scroll.current?.scrollTo({ y: 0 });
    if (field === 'portfolioUrls' || field === 'isAdult') scroll.current?.scrollToEnd();
  };

  const save = () => {
    if (complete.isPending) return;
    setTried(step);
    if (!checked.ok) return showProblem(invalidFields(checked.errors)[0]);
    complete.mutate(
      { step, changes: checked.value },
      {
        onSuccess: () => {
          // The photo is uploaded now, so it does not have to be sent again.
          change({ photo: undefined });
          const next = ONBOARDING_STEPS[index + 1];
          if (next) goTo(next);
        },
      },
    );
  };

  useEffect(() => {
    if (index === 0) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack();
      return true;
    });
    return () => subscription.remove();
  });

  const count =
    step === 'skills'
      ? chosenLabel(draft.skills.length, LIMITS.skills)
      : step === 'interests'
        ? chosenLabel(draft.interests.length, LIMITS.interests)
        : null;
  const fields = { draft, errors, onChange: change };

  return (
    <Screen
      scrolls={false}
      safeTop
      footer={
        <>
          <InlineError error={complete.error} />
          <FieldError message={errors.skills ?? errors.interests} />
          {count ? (
            <AppText variant="small" tone="quiet" accessibilityLiveRegion="polite">
              {count}
            </AppText>
          ) : null}
          <Button
            label={step === 'intent' ? 'Finish' : 'Save and continue'}
            loading={complete.isPending}
            onPress={save}
          />
        </>
      }
    >
      <Header index={index} onBack={goBack} />
      <FormScroll key={step} ref={scroll} contentContainerStyle={styles.content}>
        <View style={styles.intro}>
          <AppText variant="title">{INTRO[step].title}</AppText>
          <AppText tone="quiet">{INTRO[step].detail}</AppText>
        </View>

        {step === 'about' ? (
          <View style={styles.padded}>
            <AboutFields ref={form} {...fields} savedPhotoUrl={me.photoUrl} />
            {me.hasConfirmedAge ? null : (
              <View>
                <CheckRow
                  label="I am 18 or older"
                  checked={draft.isAdult ?? false}
                  onChange={(isAdult) => change({ isAdult })}
                  testID="is-adult"
                />
                <FieldError message={errors.isAdult} />
              </View>
            )}
          </View>
        ) : null}
        {step === 'skills' ? (
          <SkillPicker
            selected={draft.skills}
            onToggle={(skill) => change({ skills: toggled(draft.skills, skill) })}
            max={LIMITS.skills}
          />
        ) : null}
        {step === 'interests' ? (
          <View style={styles.padded}>
            <HoursField {...fields} />
            <Field label="Interests">
              <View style={styles.picker}>
                <InterestPicker
                  selected={draft.interests}
                  onToggle={(interest) => change({ interests: toggled(draft.interests, interest) })}
                  max={LIMITS.interests}
                />
              </View>
            </Field>
          </View>
        ) : null}
        {step === 'intent' ? (
          <View style={styles.padded}>
            <IntentField {...fields} />
            <LinkFields ref={form} {...fields} />
          </View>
        ) : null}
      </FormScroll>
    </Screen>
  );
}

function Header({ index, onBack }: { index: number; onBack: () => void }) {
  const confirm = useConfirm();
  const notify = useNotice();
  const logOut = useLogOut();

  const askToLogOut = async () => {
    const confirmed = await confirm({
      title: 'Log out?',
      message:
        'The steps you finished are saved. Log in again whenever you like, and you carry on from here.',
      confirmLabel: 'Log out',
    });
    if (!confirmed) return;
    logOut.mutate(undefined, { onError: (error) => notify(errorCopy(error).title) });
  };

  return (
    <View>
      <View style={styles.bar}>
        {index > 0 ? <IconButton icon="back" label="Previous step" onPress={onBack} /> : null}
        <AppText
          variant="strong"
          accessibilityLiveRegion="polite"
          style={[styles.step, index === 0 && styles.firstStep]}
        >
          {`Step ${index + 1} of ${ONBOARDING_STEPS.length}`}
        </AppText>
        <Button label="Log out" variant="plain" onPress={() => void askToLogOut()} />
      </View>
      <TapeMeasure step={index + 1} steps={ONBOARDING_STEPS.length} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.xs },
  step: { flex: 1 },
  firstStep: { paddingLeft: space.md },
  content: { paddingBottom: space.xl },
  intro: { gap: space.xs, padding: space.lg },
  padded: { gap: space.xl, paddingHorizontal: space.lg, paddingTop: space.sm },
  picker: { paddingTop: space.xs },
});
