import { Button } from '@/components/button';
import { ListRow } from '@/components/list';
import { Avatar } from '@/components/photo';
import { Screen } from '@/components/screen';
import { useNotice } from '@/components/sheet';
import { EmptyView, ErrorView, InlineError, LoadingView } from '@/components/states';
import type { PersonSummary } from '@/domain/types';
import { firstNameOf } from '@/features/teams/names';
import { useBlocked, useUnblock } from '@/queries/safety';

/** Everyone you blocked, latest first. */
export function BlockedScreen() {
  const notify = useNotice();
  const blocked = useBlocked();
  const unblock = useUnblock();

  if (!blocked.data) {
    return (
      <Screen scrolls={false}>
        {blocked.isError ? (
          <ErrorView error={blocked.error} onRetry={() => void blocked.refetch()} />
        ) : (
          <LoadingView label="Loading blocked people" />
        )}
      </Screen>
    );
  }
  if (blocked.data.length === 0) {
    return (
      <Screen scrolls={false}>
        <EmptyView
          title="You haven't blocked anyone"
          detail="You can block someone from their profile or from a chat."
        />
      </Screen>
    );
  }

  const letBack = (person: PersonSummary) =>
    unblock.mutate(person.id, {
      onSuccess: () =>
        notify(
          `${firstNameOf(person)} is unblocked. You can find each other again, but your old chats stay closed.`,
        ),
    });

  return (
    <Screen>
      <InlineError error={unblock.error} />
      {blocked.data.map((person) => (
        <ListRow
          key={person.id}
          title={person.name}
          left={<Avatar person={person} />}
          right={
            <Button
              label="Unblock"
              accessibilityLabel={`Unblock ${person.name}`}
              variant="secondary"
              loading={unblock.isPending && unblock.variables === person.id}
              onPress={() => letBack(person)}
            />
          }
        />
      ))}
    </Screen>
  );
}
