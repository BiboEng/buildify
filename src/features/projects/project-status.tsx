import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { useNotice } from '@/components/sheet';
import { InlineError } from '@/components/states';
import { ProjectStatusLight } from '@/components/workshop/led';
import type { ProjectDetail } from '@/domain/types';
import { useSetProjectStatus } from '@/queries/projects';
import { space } from '@/theme';

import { openSpots } from './role-slots';

/** Whether it is looking for people. The owner also reads what that means and can undo it. */
export function ProjectStatus({ project, isOwner }: { project: ProjectDetail; isOwner: boolean }) {
  const notify = useNotice();
  const setStatus = useSetProjectStatus(project.id);
  const isFull = openSpots(project) === 0;

  const open = () =>
    setStatus.mutate('open', {
      onSuccess: () => notify(isFull ? 'Your project is open again.' : 'Back in the deck.'),
    });

  return (
    <View style={styles.status}>
      <ProjectStatusLight status={project.status} isFull={isFull} />
      {isOwner && project.status !== 'open' ? (
        <>
          <AppText variant="small" tone="quiet">
            {project.status === 'paused'
              ? "New people can't find it. Your team and its chat stay as they are."
              : "New people can't find it and nobody can be invited. Your team and its chat stay."}
          </AppText>
          <Button
            label={project.status === 'paused' ? 'Resume' : 'Reopen'}
            variant="secondary"
            loading={setStatus.isPending}
            onPress={open}
            style={styles.button}
          />
          <InlineError error={setStatus.error} />
        </>
      ) : null}
      {isOwner && project.status === 'open' && isFull ? (
        <AppText variant="small" tone="quiet">
          It is out of the deck until a role has room again.
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  status: { gap: space.sm },
  button: { alignSelf: 'flex-start' },
});
