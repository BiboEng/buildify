import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { FieldError } from '@/components/fields';
import { Screen } from '@/components/screen';
import { useNotice } from '@/components/sheet';
import { ErrorView, InlineError, LoadingView } from '@/components/states';
import { ApiError, errorCode } from '@/domain/errors';
import type { ProjectDetail } from '@/domain/types';
import { checkProject } from '@/domain/validation';
import { useSession } from '@/providers/session';
import { useProject, useUpdateProject } from '@/queries/projects';

import { draftOf, hasChanges, problemSummary } from './project-draft';
import { ProjectForm } from './project-form';
import { useUnsavedChanges } from './use-unsaved-changes';

export function EditProjectScreen() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  const { userId } = useSession();
  const project = useProject(projectId);

  if (project.data?.ownerId === userId) return <EditProject project={project.data} />;
  const error = project.data ? new ApiError('not_allowed') : project.error;
  return (
    <Screen scrolls={false}>
      {error ? (
        <ErrorView
          error={error}
          onRetry={
            ['not_allowed', 'not_found'].includes(errorCode(error))
              ? undefined
              : () => void project.refetch()
          }
        />
      ) : (
        <LoadingView label="Loading the project" />
      )}
    </Screen>
  );
}

/** `project` stays up to date while you type, so a role someone just took is locked right away. */
function EditProject({ project }: { project: ProjectDetail }) {
  const router = useRouter();
  const notify = useNotice();
  const update = useUpdateProject(project.id);
  const [saved] = useState(() => draftOf(project));
  const [draft, setDraft] = useState(saved);
  const [hasTried, setHasTried] = useState(false);
  const isChanged = hasChanges(draft, saved);
  const leave = useUnsavedChanges(isChanged, 'Your changes are not saved yet.');

  const checked = checkProject(draft);
  const errors = hasTried && !checked.ok ? checked.errors : {};
  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace(`/project/${project.id}`);

  const save = () => {
    setHasTried(true);
    if (!checked.ok) return;
    if (!isChanged) return goBack();
    update.mutate(checked.value, {
      onSuccess: () => {
        notify('Changes saved.');
        leave(goBack);
      },
    });
  };

  return (
    <Screen
      footer={
        <>
          <InlineError error={update.error} />
          <FieldError message={problemSummary(errors)} />
          <Button label="Save changes" loading={update.isPending} onPress={save} />
        </>
      }
    >
      <ProjectForm draft={draft} onChange={setDraft} errors={errors} project={project} />
    </Screen>
  );
}
