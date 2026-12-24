import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { FieldError } from '@/components/fields';
import { Section } from '@/components/list';
import { Avatar } from '@/components/photo';
import { Screen } from '@/components/screen';
import { useNotice } from '@/components/sheet';
import { InlineError, LoadingView } from '@/components/states';
import { errorCode } from '@/domain/errors';
import type { SkillId } from '@/domain/skills';
import type { DirectChat, MyProfile } from '@/domain/types';
import { checkProject } from '@/domain/validation';
import { firstNameOf } from '@/features/teams/names';
import { useChats } from '@/queries/chats';
import { useMe, usePerson } from '@/queries/profiles';
import { useCreateProject } from '@/queries/projects';
import { colors, space } from '@/theme';

import { PartnerField } from './partner-field';
import { emptyDraft, hasChanges, problemSummary } from './project-draft';
import { ProjectForm } from './project-form';
import { useUnsavedChanges } from './use-unsaved-changes';

export function NewProjectScreen() {
  const { matchId } = useLocalSearchParams<{ matchId?: string }>();
  const { data: me } = useMe();
  const chats = useChats();

  // The form starts with your city and the person you matched with, so it waits for both.
  if (!me || (matchId && chats.isPending)) {
    return (
      <Screen scrolls={false}>
        <LoadingView />
      </Screen>
    );
  }
  const chat = chats.data?.find(
    (item): item is DirectChat =>
      item.kind === 'direct' && item.matchId === matchId && item.project === null,
  );
  return <NewProject me={me} partner={chat ?? null} />;
}

interface NewProjectProps {
  me: MyProfile;
  /** The chat with the person you are starting it with. They still have to accept. */
  partner: DirectChat | null;
}

function NewProject({ me, partner }: NewProjectProps) {
  const router = useRouter();
  const notify = useNotice();
  const create = useCreateProject();
  const [blank] = useState(() => emptyDraft(me));
  const [draft, setDraft] = useState(blank);
  const [hasTried, setHasTried] = useState(false);
  const [chosen, setChosen] = useState<SkillId | null>(null);
  const partnerSkills = usePerson(partner?.person.id ?? me.id).data?.skills ?? [];
  const leave = useUnsavedChanges(hasChanges(draft, blank), 'This project is not created yet.');

  const checked = checkProject(draft);
  const errors = hasTried && !checked.ok ? checked.errors : {};
  const firstName = partner ? firstNameOf(partner.person) : '';

  const skills = draft.roles.map(({ skill }) => skill);
  const suggested =
    skills.find((skill) => partnerSkills.includes(skill)) ??
    (skills.length === 1 ? skills[0] : null);
  const partnerSkill = chosen && skills.includes(chosen) ? chosen : (suggested ?? null);
  const needsPartnerRole = partner !== null && skills.length > 0 && partnerSkill === null;

  const save = () => {
    setHasTried(true);
    if (!checked.ok || needsPartnerRole) return;
    create.mutate(
      {
        input: checked.value,
        ...(partner && partnerSkill
          ? { partner: { matchId: partner.matchId, skill: partnerSkill } }
          : {}),
      },
      {
        onSuccess: (project) => {
          notify(partner ? `Project created. ${firstName} has an invite.` : 'Project created.');
          leave(() => router.replace(`/project/${project.id}`));
        },
      },
    );
  };

  const summary = problemSummary(errors);
  return (
    <Screen
      footer={
        <>
          {errorCode(create.error) === 'not_found' && partner ? (
            <FieldError message={`${firstName} is not in your matches any more.`} />
          ) : (
            <InlineError error={create.error} />
          )}
          <FieldError
            message={
              summary ??
              (hasTried && needsPartnerRole ? `Choose which role is for ${firstName}.` : undefined)
            }
          />
          <Button
            label={partner ? `Create and invite ${firstName}` : 'Create project'}
            loading={create.isPending}
            onPress={save}
          />
        </>
      }
    >
      {partner ? (
        <View style={styles.together}>
          <Avatar person={partner.person} />
          <AppText style={styles.fill}>
            {`You own the project. ${firstName} gets an invite to join and still has to accept.`}
          </AppText>
        </View>
      ) : null}
      <ProjectForm
        draft={draft}
        onChange={setDraft}
        errors={errors}
        partner={
          partner ? (
            <Section title={`${firstName}'s role`} padded={false} style={styles.partner}>
              <PartnerField
                person={partner.person}
                roles={draft.roles}
                chosen={partnerSkill}
                onChoose={setChosen}
              />
            </Section>
          ) : undefined
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  /** Its last row already ends with a line. */
  partner: { paddingBottom: 0, borderBottomWidth: 0 },
  together: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    backgroundColor: colors.panel,
  },
});
