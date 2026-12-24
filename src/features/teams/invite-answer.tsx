import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { useNotice } from '@/components/sheet';
import { InlineError } from '@/components/states';
import { errorCode, errorCopy, type ErrorCode } from '@/domain/errors';
import { skillLabel } from '@/domain/skills';
import type { Invite } from '@/domain/types';
import { useAnswerInvite } from '@/queries/teams';
import { space } from '@/theme';

import { firstNameOf } from './names';

/** After these the invite is over and leaves the screen, so its buttons cannot show the reason. */
const OVER: ErrorCode[] = ['role_full', 'invite_not_open', 'project_not_open', 'not_found'];

interface InviteAnswerProps {
  invite: Invite;
  onJoined: (invite: Invite) => void;
}

/** Yes or no to an invite, wherever it is shown. */
export function InviteAnswer({ invite, onJoined }: InviteAnswerProps) {
  const notify = useNotice();
  const answer = useAnswerInvite();
  const isAccepting = answer.isPending && answer.variables.accept;
  const isOver = OVER.includes(errorCode(answer.error));
  const owner = firstNameOf(invite.from);

  const give = async (accept: boolean) => {
    try {
      // The invite can leave the screen before this is done, and callbacks given to `mutate` would
      // leave with it.
      await answer.mutateAsync({ inviteId: invite.id, accept });
    } catch (error) {
      const { title, detail } = errorCopy(error);
      if (errorCode(error) === 'role_full') {
        const role = skillLabel(invite.skill);
        notify(`The ${role} role was just filled. ${owner} can invite you to another one.`);
      } else if (OVER.includes(errorCode(error))) {
        notify(`${title}. ${detail}`);
      }
      return;
    }
    if (accept) onJoined(invite);
    else notify(`Invite declined. You can still chat with ${owner}.`);
  };

  return (
    <View style={styles.answer}>
      {isOver ? null : <InlineError error={answer.error} />}
      <View style={styles.buttons}>
        <Button
          label="Join the team"
          accessibilityLabel={`Join ${invite.project.title}`}
          loading={isAccepting}
          disabled={answer.isPending && !isAccepting}
          onPress={() => void give(true)}
          style={styles.button}
        />
        <Button
          label="Decline"
          accessibilityLabel={`Decline the invite to ${invite.project.title}`}
          variant="secondary"
          loading={answer.isPending && !isAccepting}
          disabled={isAccepting}
          onPress={() => void give(false)}
          style={styles.button}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  answer: { gap: space.sm },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  button: { flexGrow: 1 },
});
