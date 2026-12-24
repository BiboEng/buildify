import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CheckRow, Field, TextField } from '@/components/fields';
import { Section } from '@/components/list';
import { Avatar } from '@/components/photo';
import { Screen } from '@/components/screen';
import { useNotice } from '@/components/sheet';
import { ErrorView, InlineError, LoadingView } from '@/components/states';
import { ApiError, errorCode } from '@/domain/errors';
import { REPORT_REASON_LABELS } from '@/domain/labels';
import { REPORT_REASONS, type PersonSummary, type ReportReason } from '@/domain/types';
import { LIMITS } from '@/domain/validation';
import { firstNameOf } from '@/features/teams/names';
import { useMessages } from '@/queries/chats';
import { usePerson } from '@/queries/profiles';
import { useProject } from '@/queries/projects';
import { useBlock, useReport } from '@/queries/safety';
import { colors, space } from '@/theme';

type Params = {
  personId?: string;
  projectId?: string;
  messageId?: string;
  /** Where the message is, so it can be shown. */
  chatId?: string;
};

export function ReportScreen() {
  const { personId, ...about } = useLocalSearchParams<Params>();
  return personId ? (
    <ReportPerson personId={personId} {...about} />
  ) : (
    <Screen scrolls={false}>
      <ErrorView error={new ApiError('not_found')} />
    </Screen>
  );
}

function ReportPerson({ personId, ...about }: Params & { personId: string }) {
  const person = usePerson(personId);
  const [isSent, setIsSent] = useState(false);

  if (!person.data) {
    return (
      <Screen scrolls={false}>
        {person.isError ? (
          <ErrorView
            error={person.error}
            onRetry={
              errorCode(person.error) === 'not_found' ? undefined : () => void person.refetch()
            }
          />
        ) : (
          <LoadingView />
        )}
      </Screen>
    );
  }
  return isSent ? (
    <ReportSent person={person.data} />
  ) : (
    <ReportForm person={person.data} {...about} onSent={() => setIsSent(true)} />
  );
}

interface ReportFormProps extends Omit<Params, 'personId'> {
  person: PersonSummary;
  onSent: () => void;
}

function ReportForm({ person, projectId, messageId, chatId, onSent }: ReportFormProps) {
  const router = useRouter();
  const report = useReport();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [hasTried, setHasTried] = useState(false);

  const needsReason = reason === null;
  const needsDetails = reason === 'other' && !details.trim();
  const isTooLong = details.length > LIMITS.reportDetails;

  const send = () => {
    setHasTried(true);
    if (reason === null || needsDetails || isTooLong) return;
    report.mutate(
      {
        personId: person.id,
        ...(projectId ? { projectId } : {}),
        ...(messageId ? { messageId } : {}),
        reason,
        details: details.trim(),
      },
      { onSuccess: onSent },
    );
  };

  return (
    <Screen
      footer={
        <>
          <InlineError error={report.error} />
          <Button label="Send report" loading={report.isPending} onPress={send} />
          <Button label="Cancel" variant="secondary" onPress={() => router.back()} />
        </>
      }
    >
      <View style={styles.person}>
        <Avatar person={person} />
        <View style={styles.words}>
          <AppText variant="strong">{person.name}</AppText>
          {messageId ? (
            <AppText variant="small" tone="quiet">
              About a message they sent
            </AppText>
          ) : projectId ? (
            <ReportedProject projectId={projectId} />
          ) : (
            <AppText variant="small" tone="quiet">
              About this person
            </AppText>
          )}
        </View>
      </View>
      {messageId && chatId ? <ReportedMessage chatId={chatId} messageId={messageId} /> : null}

      <Section style={styles.last}>
        <View style={styles.fields}>
          <Field
            label="What's wrong?"
            error={hasTried && needsReason ? 'Choose what fits best.' : undefined}
          >
            <View accessibilityRole="radiogroup">
              {REPORT_REASONS.map((item) => (
                <CheckRow
                  key={item}
                  kind="radio"
                  label={REPORT_REASON_LABELS[item]}
                  checked={reason === item}
                  onChange={() => setReason(item)}
                />
              ))}
            </View>
          </Field>
          <TextField
            label="What happened?"
            hint={`${firstNameOf(person)} won't be told about this report.`}
            optional={reason !== 'other'}
            value={details}
            onChangeText={setDetails}
            limit={LIMITS.reportDetails}
            error={
              hasTried && needsDetails
                ? 'Say what is wrong in a few words.'
                : isTooLong
                  ? 'This is too long to send.'
                  : undefined
            }
            multiline
          />
        </View>
      </Section>
    </Screen>
  );
}

function ReportedProject({ projectId }: { projectId: string }) {
  const { data: project } = useProject(projectId);
  return (
    <AppText variant="small" tone="quiet">
      {project ? `About the project ${project.title}` : 'About a project of theirs'}
    </AppText>
  );
}

/** The words that are being reported, so nobody sends the wrong message. */
function ReportedMessage({ chatId, messageId }: { chatId: string; messageId: string }) {
  const { data } = useMessages(chatId);
  const message = data?.pages.flatMap((page) => page.messages).find(({ id }) => id === messageId);
  if (!message) return null;
  return (
    <View style={styles.message}>
      <AppText numberOfLines={6}>{message.body}</AppText>
    </View>
  );
}

/** Asks about blocking right here, because a sheet cannot open on top of this screen on iOS. */
function ReportSent({ person }: { person: PersonSummary }) {
  const router = useRouter();
  const notify = useNotice();
  const block = useBlock();
  const firstName = firstNameOf(person);

  const blockToo = () =>
    block.mutate(person.id, {
      onSuccess: () => {
        notify(`${firstName} is blocked. You can undo this in Settings.`);
        // The screens underneath are about someone you can no longer see.
        if (router.canDismiss()) router.dismissAll();
        else router.replace('/matches');
      },
    });

  return (
    <Screen
      footer={
        <>
          <InlineError error={block.error} />
          <Button
            label={`Block ${firstName}`}
            variant="danger"
            loading={block.isPending}
            onPress={blockToo}
          />
          <Button label="Done" variant="secondary" onPress={() => router.back()} />
        </>
      }
    >
      <View style={styles.sent}>
        <View style={styles.words}>
          <AppText variant="title">Report sent</AppText>
          <AppText tone="quiet">{`${firstName} won't be told about it.`}</AppText>
        </View>
        <View style={styles.words}>
          <AppText variant="heading">{`Block ${firstName} too?`}</AppText>
          <AppText tone="quiet">
            {`You won't see each other anywhere in Buildify, and your chats end. If one of you owns a project the other is on, they leave its team. ${firstName} won't be told.`}
          </AppText>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  words: { flexShrink: 1, gap: space.xs },
  message: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    backgroundColor: colors.panel,
  },
  fields: { gap: space.xl },
  last: { borderBottomWidth: 0 },
  sent: { gap: space.xl, padding: space.lg },
});
