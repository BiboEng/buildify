import type { InterestId, SkillId } from '@/domain/skills';
import type {
  Intent,
  MyProfile,
  OnboardingStep,
  PickedImage,
  ProfileChanges,
} from '@/domain/types';
import {
  checkProfile,
  type Checked,
  type FieldErrors,
  type ProfileField,
} from '@/domain/validation';

/** Your profile exactly as typed, before anything is checked or tidied up. */
export interface ProfileDraft {
  name: string;
  /** Undefined until it changes, and null when the photo was taken off. */
  photo: PickedImage | null | undefined;
  bio: string;
  city: string;
  school: string;
  skills: SkillId[];
  interests: InterestId[];
  hoursPerWeek: number;
  hasProject: boolean;
  isLooking: boolean;
  githubUrl: string;
  /** One entry per box, so there can be empty ones. */
  portfolioUrls: string[];
  /** Undefined for everyone who confirmed their age already, and then nobody asks. */
  isAdult: boolean | undefined;
}

export type DraftField = keyof ProfileChanges;

export const STEP_FIELDS: Record<OnboardingStep, readonly DraftField[]> = {
  about: ['name', 'photo', 'bio', 'city', 'school', 'isAdult'],
  skills: ['skills'],
  interests: ['hoursPerWeek', 'interests'],
  intent: ['intent', 'githubUrl', 'portfolioUrls'],
};

const ALL_FIELDS = Object.values(STEP_FIELDS).flat();

export function draftFrom(me: MyProfile): ProfileDraft {
  // The last step asks what someone is here for. Until then the saved answer is only a default.
  const hasChosen = me.onboardingStep === null;
  return {
    name: me.name,
    photo: undefined,
    bio: me.bio,
    city: me.city,
    school: me.school ?? '',
    skills: me.skills,
    interests: me.interests,
    hoursPerWeek: me.hoursPerWeek,
    hasProject: hasChosen && me.intent !== 'looking',
    isLooking: hasChosen && me.intent !== 'has_project',
    githubUrl: me.githubUrl ?? '',
    portfolioUrls: me.portfolioUrls,
    isAdult: me.hasConfirmedAge ? undefined : false,
  };
}

function intentOf({ hasProject, isLooking }: ProfileDraft): Intent | null {
  if (hasProject && isLooking) return 'both';
  if (hasProject) return 'has_project';
  return isLooking ? 'looking' : null;
}

function toChanges(draft: ProfileDraft): Record<DraftField, unknown> {
  const { hasProject: _hasProject, isLooking: _isLooking, ...fields } = draft;
  return {
    ...fields,
    portfolioUrls: draft.portfolioUrls.filter((link) => link.trim()),
    // Choosing neither gives null, and `checkProfile` then asks for at least one.
    intent: intentOf(draft),
  };
}

/** Checks some of the fields. The result is ready to be saved. */
export function checkDraft(
  draft: ProfileDraft,
  fields: readonly DraftField[],
): Checked<ProfileChanges, ProfileField> {
  const all = toChanges(draft);
  const chosen = fields.filter((field) => all[field] !== undefined);
  return checkProfile(Object.fromEntries(chosen.map((field) => [field, all[field]])));
}

/** The fields that are different from what is saved. */
export function changedFields(me: MyProfile, draft: ProfileDraft): DraftField[] {
  const before = toChanges(draftFrom(me));
  const after = toChanges(draft);
  return ALL_FIELDS.filter(
    (field) => JSON.stringify(before[field]) !== JSON.stringify(after[field]),
  );
}

const FIELD_NAMES: Record<ProfileField, string> = {
  name: 'name',
  bio: 'bio',
  city: 'city',
  school: 'school',
  isAdult: 'your age',
  intent: 'what you are here for',
  hoursPerWeek: 'time for a project',
  skills: 'skills',
  interests: 'interests',
  githubUrl: 'GitHub',
  portfolioUrls: 'other links',
};

/** In the order they are on the form. */
export function invalidFields(errors: FieldErrors<ProfileField>): ProfileField[] {
  return (Object.keys(FIELD_NAMES) as ProfileField[]).filter((field) => errors[field]);
}

/** Said next to the save button of a long form, where the fields can be out of view. */
export function problemSummary(errors: FieldErrors<ProfileField>): string | undefined {
  const names = invalidFields(errors).map((field) => FIELD_NAMES[field]);
  return names.length > 0 ? `Check these first: ${names.join(', ')}.` : undefined;
}

/** Explains why the rest of a list cannot be picked any more. */
export function chosenLabel(count: number, max: number): string {
  return count < max
    ? `${count} of ${max} chosen`
    : `${count} of ${max} chosen. Take one off to add another.`;
}
