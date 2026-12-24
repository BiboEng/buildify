import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { CheckRow, Field, TextField } from '@/components/fields';
import { ImageField } from '@/components/image-field';
import { LinksField } from '@/components/links-field';
import { Section } from '@/components/list';
import { Cover } from '@/components/photo';
import { STAGE_LABELS } from '@/domain/labels';
import { PROJECT_STAGES, type ProjectDetail } from '@/domain/types';
import { LIMITS, type FieldErrors, type ProjectField } from '@/domain/validation';
import { space } from '@/theme';

import type { ProjectDraft } from './project-draft';
import { RolesField } from './roles-field';

interface ProjectFormProps {
  draft: ProjectDraft;
  onChange: (draft: ProjectDraft) => void;
  errors: FieldErrors<ProjectField>;
  /** The project as it is saved, when editing one. */
  project?: ProjectDetail;
  /** Comes right after the roles, because it is about them. */
  partner?: ReactNode;
}

/** Creating and editing are the same form. What has to be filled in comes first. */
export function ProjectForm({ draft, onChange, errors, project, partner }: ProjectFormProps) {
  const set = (changes: Partial<ProjectDraft>) => onChange({ ...draft, ...changes });

  return (
    <>
      <Section>
        <View style={styles.fields}>
          <TextField
            label="Title"
            value={draft.title}
            onChangeText={(title) => set({ title })}
            limit={LIMITS.title}
            error={errors.title}
            placeholder="Street tool library"
          />
          <TextField
            label="Pitch"
            hint="One line on what you are building. It goes on the sticky note."
            value={draft.pitch}
            onChangeText={(pitch) => set({ pitch })}
            limit={LIMITS.pitch}
            error={errors.pitch}
            multiline
          />
          <Field label="Stage">
            <View accessibilityRole="radiogroup">
              {PROJECT_STAGES.map((stage) => (
                <CheckRow
                  key={stage}
                  kind="radio"
                  label={STAGE_LABELS[stage]}
                  checked={draft.stage === stage}
                  onChange={() => set({ stage })}
                />
              ))}
            </View>
          </Field>
          <Field label="Where you work">
            <View accessibilityRole="radiogroup">
              <CheckRow
                kind="radio"
                label="In one city"
                checked={!draft.isRemote}
                onChange={() => set({ isRemote: false })}
              />
              <CheckRow
                kind="radio"
                label="Remote"
                checked={draft.isRemote}
                onChange={() => set({ isRemote: true })}
              />
            </View>
          </Field>
          {draft.isRemote ? null : (
            <TextField
              label="City"
              value={draft.city}
              onChangeText={(city) => set({ city })}
              limit={LIMITS.city}
              error={errors.city}
              textContentType="addressCity"
            />
          )}
        </View>
      </Section>

      <Section title="Roles you need" padded={false}>
        <RolesField
          value={draft.roles}
          onChange={(roles) => set({ roles })}
          project={project}
          error={errors.roles}
        />
      </Section>

      {partner}

      <Section title="More about it" style={styles.last}>
        <View style={styles.fields}>
          <ImageField
            label="Cover photo"
            optional
            savedUrl={project?.coverUrl ?? null}
            value={draft.cover}
            onChange={(cover) => set({ cover })}
            preview={(url) => <Cover coverUrl={url} skill={draft.roles[0]?.skill} size={96} />}
          />
          <TextField
            label="Description"
            hint="What exists already, what comes next, and how you work."
            optional
            value={draft.description}
            onChangeText={(description) => set({ description })}
            limit={LIMITS.description}
            error={errors.description}
            multiline
          />
          <TextField
            label="School"
            hint="People from the same school see it sooner."
            optional
            value={draft.school}
            onChangeText={(school) => set({ school })}
            limit={LIMITS.school}
            error={errors.school}
          />
          <LinksField
            label="Links"
            hint="A repository, a site or a video."
            value={draft.links}
            onChange={(links) => set({ links })}
            max={LIMITS.projectLinks}
            error={errors.links}
          />
        </View>
      </Section>
    </>
  );
}

const styles = StyleSheet.create({
  fields: { gap: space.xl },
  last: { borderBottomWidth: 0 },
});
