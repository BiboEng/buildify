import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { IconButton } from '@/components/button';
import { usePersonMenu } from '@/components/person-menu';
import { Screen } from '@/components/screen';
import { MenuSheet } from '@/components/sheet';
import { ErrorView, LoadingView } from '@/components/states';
import { errorCode } from '@/domain/errors';
import type { Profile } from '@/domain/types';
import { useSession } from '@/providers/session';
import { useMe, usePerson } from '@/queries/profiles';
import { useMyProjects } from '@/queries/projects';

import { asCard } from './person-facts';
import { ProfileView } from './profile-view';

/** `projectId` is set when they were in the deck of one of your projects. */
export function PersonScreen() {
  const { personId, projectId } = useLocalSearchParams<{ personId: string; projectId?: string }>();
  const { userId } = useSession();
  const person = usePerson(personId);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // Someone who left or who is blocked disappears, even if they were on the screen a moment ago.
  const isGone = errorCode(person.error) === 'not_found';
  const shown = isGone ? undefined : person.data;
  const hasMenu = shown !== undefined && shown.id !== userId;

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: hasMenu
            ? () => (
                <IconButton icon="more" label="More options" onPress={() => setIsMenuOpen(true)} />
              )
            : undefined,
        }}
      />
      {shown ? (
        <>
          <PersonPage person={shown} projectId={projectId} />
          <PersonMenu person={shown} isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />
        </>
      ) : (
        <Screen scrolls={false}>
          {person.isError ? (
            <ErrorView
              error={person.error}
              // Asking again cannot bring them back.
              onRetry={isGone ? undefined : () => void person.refetch()}
            />
          ) : (
            <LoadingView label="Loading the profile" />
          )}
        </Screen>
      )}
    </>
  );
}

function PersonPage({ person, projectId }: { person: Profile; projectId: string | undefined }) {
  const { data: me } = useMe();
  const { data: projects = [] } = useMyProjects();
  const project = projects.find(({ id }) => id === projectId);
  return (
    <Screen>
      <ProfileView person={person} card={me ? asCard(me, person, project) : null} />
    </Screen>
  );
}

function PersonMenu({
  person,
  isOpen,
  onClose,
}: {
  person: Profile;
  isOpen: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const items = usePersonMenu(person, {
    onBlocked: () => (router.canGoBack() ? router.back() : router.replace('/')),
  });
  return <MenuSheet isOpen={isOpen} onClose={onClose} title={person.name} items={items} />;
}
