import type { MyProfile } from '@/domain/types';

import {
  changedFields,
  checkDraft,
  chosenLabel,
  draftFrom,
  errorSummary,
  STEP_FIELDS,
} from './profile-draft';

const me: MyProfile = {
  id: 'ana',
  name: 'Ana Costa',
  photoUrl: 'https://example.com/ana.jpg',
  bio: 'I fix radios.',
  school: null,
  city: 'Porto',
  skills: ['soldering'],
  interests: ['repair'],
  hoursPerWeek: 5,
  githubUrl: null,
  portfolioUrls: ['https://example.com'],
  intent: 'both',
  onboardingStep: null,
};

describe('draftFrom', () => {
  it('fills in what is saved', () => {
    expect(draftFrom(me)).toMatchObject({
      name: 'Ana Costa',
      photo: undefined,
      school: '',
      hasProject: true,
      isLooking: true,
      githubUrl: '',
    });
  });

  it('leaves the reason for being here open until someone has answered', () => {
    expect(draftFrom({ ...me, intent: 'looking', onboardingStep: 'intent' })).toMatchObject({
      hasProject: false,
      isLooking: false,
    });
  });
});

describe('checkDraft', () => {
  it('only looks at the fields it was asked about', () => {
    const draft = { ...draftFrom(me), name: '', skills: [] };
    expect(checkDraft(draft, STEP_FIELDS.skills)).toEqual({
      ok: false,
      errors: { skills: 'Pick at least one skill.' },
    });
  });

  it('asks for at least one reason to be here', () => {
    const draft = { ...draftFrom(me), hasProject: false, isLooking: false };
    expect(checkDraft(draft, STEP_FIELDS.intent)).toEqual({
      ok: false,
      errors: { intent: 'Choose at least one.' },
    });
  });

  it.each([
    [true, false, 'has_project'],
    [false, true, 'looking'],
    [true, true, 'both'],
  ])('saves project %s and looking %s as %s', (hasProject, isLooking, intent) => {
    const checked = checkDraft({ ...draftFrom(me), hasProject, isLooking }, ['intent']);
    expect(checked).toEqual({ ok: true, value: { intent } });
  });

  it('tidies up what is saved and leaves out empty link boxes', () => {
    const draft = {
      ...draftFrom(me),
      name: '  Ana   Costa ',
      githubUrl: '@ana',
      portfolioUrls: ['', 'example.com/work', ' '],
    };
    expect(checkDraft(draft, ['name', 'githubUrl', 'portfolioUrls'])).toEqual({
      ok: true,
      value: {
        name: 'Ana Costa',
        githubUrl: 'https://github.com/ana',
        portfolioUrls: ['https://example.com/work'],
      },
    });
  });

  it('does not mention the photo unless it changed, and can take it off', () => {
    const draft = draftFrom(me);
    expect(checkDraft(draft, ['photo'])).toEqual({ ok: true, value: {} });
    expect(checkDraft({ ...draft, photo: null }, ['photo'])).toEqual({
      ok: true,
      value: { photo: null },
    });
  });
});

describe('changedFields', () => {
  it('finds nothing in a draft that was only opened', () => {
    expect(changedFields(me, draftFrom(me))).toEqual([]);
  });

  it('does not count an empty link box as a change', () => {
    const draft = draftFrom(me);
    expect(changedFields(me, { ...draft, portfolioUrls: [...draft.portfolioUrls, ''] })).toEqual(
      [],
    );
  });

  it('lists each field that is different', () => {
    const draft = { ...draftFrom(me), photo: null, bio: 'I fix old radios.', isLooking: false };
    expect(changedFields(me, draft)).toEqual(['photo', 'bio', 'intent']);
  });
});

describe('words next to the button', () => {
  it('names the fields in the order they appear', () => {
    expect(errorSummary({})).toBeUndefined();
    expect(errorSummary({ city: 'x' })).toBe('Check your city.');
    expect(errorSummary({ city: 'x', bio: 'x', name: 'x' })).toBe(
      'Check your name, your bio and your city.',
    );
  });

  it('explains why no more can be picked', () => {
    expect(chosenLabel(3, 10)).toBe('3 of 10 chosen');
    expect(chosenLabel(10, 10)).toBe('10 of 10 chosen. Take one off to add another.');
  });
});
