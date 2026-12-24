import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { useNotice } from '@/components/sheet';
import { InlineError } from '@/components/states';
import { ProjectStatusLight } from '@/components/workshop/led';
import { spotsLabel } from '@/domain/labels';
import type { ProjectDetail } from '@/domain/types';
import { useSetProjectStatus } from '@/queries/projects';
import { space } from '@/theme';

import { openSpots } from './role-slots';

interface BoardHeaderProps {
  project: ProjectDetail;
  isOwner: boolean;
  /** How many open roles the person looking at this could fill. */
  fits: number;
}

/** Above the board: whether the project is looking for people, and whether you are one of them. */
export function BoardHeader({ project, isOwner, fits }: BoardHeaderProps) {
  const open = openSpots(project);
  return (
    <View style={styles.header}>
      <View style={styles.line}>
        <AppText variant="heading" style={styles.fill}>
          Roles
        </AppText>
        <ProjectStatusLight status={project.status} isFull={open === 0} />
      </View>
      {open > 0 ? (
        <View style={styles.line}>
          {fits > 0 ? (
            <AppText variant="strong" tone="lit" style={styles.fill}>
              {`Needs ${fits} of your skills`}
            </AppText>
          ) : null}
          <AppText variant="small" tone="quiet">
            {spotsLabel(open)}
          </AppText>
        </View>
      ) : null}
      {isOwner ? <WhatThatMeans project={project} isFull={open === 0} /> : null}
    </View>
  );
}

const CLOSED_TO_NEW = {
  paused: {
    words: "New people can't find it. Your team and its chat stay as they are.",
    action: 'Resume',
  },
  closed: {
    words: "New people can't find it and nobody can be invited. Your team and its chat stay.",
    action: 'Reopen',
  },
} as const;

/** For the owner: what the light does to the project, and the way back when it is not green. */
function WhatThatMeans({ project, isFull }: { project: ProjectDetail; isFull: boolean }) {
  const notify = useNotice();
  const setStatus = useSetProjectStatus(project.id);

  if (project.status === 'open') {
    return isFull ? (
      <AppText variant="small" tone="quiet">
        It is out of the deck until a role has room again.
      </AppText>
    ) : null;
  }
  const { words, action } = CLOSED_TO_NEW[project.status];
  const open = () =>
    setStatus.mutate('open', {
      onSuccess: () => notify(isFull ? 'Your project is open again.' : 'Back in the deck.'),
    });
  return (
    <>
      <AppText variant="small" tone="quiet">
        {words}
      </AppText>
      <Button
        label={action}
        variant="secondary"
        loading={setStatus.isPending}
        onPress={open}
        style={styles.button}
      />
      <InlineError error={setStatus.error} />
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flexGrow: 1 },
  header: { gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.md },
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: space.md,
    rowGap: space.xs,
  },
  button: { alignSelf: 'flex-start' },
});
