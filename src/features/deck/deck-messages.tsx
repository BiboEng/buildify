import { useRouter } from 'expo-router';

import type { BoardSlot } from '@/components/tools/shadow-board';
import { errorCopy } from '@/domain/errors';
import { PASS_RETURNS_AFTER_DAYS } from '@/domain/ranking';
import type { MyProfile, MyProject } from '@/domain/types';

import { BenchMessage } from './bench';
import type { HiringState } from './deck-choice';

/** Filled roles have their tool in place, the others only its outline. */
function roleSlots(project: MyProject): BoardSlot[] {
  return project.roles.map(({ id, skill, spots, filled }) => ({
    key: id,
    skill,
    state: filled < spots ? 'missing' : 'hung',
  }));
}

export function LoadFailed({
  error,
  isTrying,
  onRetry,
}: {
  error: unknown;
  isTrying: boolean;
  onRetry: () => void;
}) {
  return (
    <BenchMessage
      {...errorCopy(error)}
      actions={[{ label: 'Try again', loading: isTrying, onPress: onRetry }]}
    />
  );
}

export function NeedsProject() {
  const router = useRouter();
  return (
    <BenchMessage
      isBlankProject
      title="Add your project first"
      detail="Say what you are building and which skills it still needs. Then you see people who have them."
      actions={[{ label: 'Add a project', onPress: () => router.push('/project/new') }]}
    />
  );
}

const STOPPED: Record<
  Exclude<HiringState, 'hiring'>,
  (title: string) => { title: string; detail: string }
> = {
  full: (title) => ({
    title: 'The team is full',
    detail: `Every role in ${title} is filled. Add a role or another spot to look for more people.`,
  }),
  paused: (title) => ({
    title: `${title} is paused`,
    detail:
      'Nobody can find it right now, so there is nobody to show you. Open it again when you want more people.',
  }),
  closed: (title) => ({
    title: `${title} is closed`,
    detail: 'A closed project does not look for people, so there is nobody to show you.',
  }),
};

export function HiringStopped({
  project,
  state,
}: {
  project: MyProject;
  state: Exclude<HiringState, 'hiring'>;
}) {
  const router = useRouter();
  return (
    <BenchMessage
      {...STOPPED[state](project.title)}
      board={{ title: 'Roles', slots: roleSlots(project) }}
      actions={[
        { label: 'Go to the project', onPress: () => router.push(`/project/${project.id}`) },
      ]}
    />
  );
}

const COMES_BACK = `The ones you passed on can come back after ${PASS_RETURNS_AFTER_DAYS} days.`;

interface EndProps {
  isChecking: boolean;
  onCheckAgain: () => void;
}

export function NoMorePeople({
  project,
  isChecking,
  onCheckAgain,
}: EndProps & { project: MyProject }) {
  const router = useRouter();
  return (
    <BenchMessage
      title="Nobody new right now"
      detail={`New people show up here as they join. ${COMES_BACK}`}
      board={{
        title: 'Still needed',
        slots: roleSlots(project).filter((slot) => slot.state === 'missing'),
      }}
      actions={[
        { label: 'Check again', loading: isChecking, onPress: onCheckAgain },
        {
          label: 'Change the roles',
          onPress: () => router.push(`/project/${project.id}/edit`),
        },
      ]}
    />
  );
}

export function NoMoreProjects({
  me,
  onFindPeople,
  isChecking,
  onCheckAgain,
}: EndProps & {
  me: MyProfile;
  /** Set for someone who has a project of their own to find people for. */
  onFindPeople: (() => void) | undefined;
}) {
  const router = useRouter();
  return (
    <BenchMessage
      title="Nothing new right now"
      detail={`New projects and people show up here as they join. ${COMES_BACK}`}
      board={{
        title: 'What you bring',
        slots: me.skills.map((skill) => ({
          key: skill,
          skill,
          state: 'hung',
          spoken: 'one of your skills',
        })),
      }}
      actions={[
        { label: 'Check again', loading: isChecking, onPress: onCheckAgain },
        {
          label: 'Change your skills',
          onPress: () => router.push({ pathname: '/profile/edit', params: { section: 'skills' } }),
        },
        onFindPeople
          ? { label: 'Find people for your project', onPress: onFindPeople }
          : { label: 'Start your own project', onPress: () => router.push('/project/new') },
      ]}
    />
  );
}
