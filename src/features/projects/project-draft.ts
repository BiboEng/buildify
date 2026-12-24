import type { SkillId } from '@/domain/skills';
import type { Profile, Project, ProjectInput, RoleInput } from '@/domain/types';
import type { ProjectField } from '@/domain/validation';

/** What the form holds while someone is typing. Empty text instead of null, so every box works. */
export interface ProjectDraft extends ProjectInput {
  city: string;
  school: string;
}

/** Most people build where they live, so their own city is filled in already. */
export function emptyDraft(me: Pick<Profile, 'city'> | undefined): ProjectDraft {
  return {
    title: '',
    pitch: '',
    description: '',
    stage: 'idea',
    isRemote: false,
    city: me?.city ?? '',
    school: '',
    links: [],
    roles: [],
  };
}

export function draftOf(project: Project): ProjectDraft {
  const { title, pitch, description, stage, isRemote, city, school, links, roles } = project;
  return {
    title,
    pitch,
    description,
    stage,
    isRemote,
    city: city ?? '',
    school: school ?? '',
    links,
    roles: roles.map(({ id, skill, spots }) => ({ id, skill, spots })),
  };
}

/** Whether leaving would lose something. An empty box for a link is not a change. */
export function hasChanges(draft: ProjectDraft, saved: ProjectDraft): boolean {
  const content = ({ cover, links, ...rest }: ProjectDraft) =>
    JSON.stringify([rest, links.filter((link) => link.trim())]);
  return draft.cover !== undefined || content(draft) !== content(saved);
}

/**
 * Adds a role or takes it off. A saved role that comes back is the same role as before, so invites
 * to it are not cancelled because someone changed their mind twice.
 */
export function toggleRole(roles: RoleInput[], skill: SkillId, saved: RoleInput[]): RoleInput[] {
  if (roles.some((role) => role.skill === skill)) {
    return roles.filter((role) => role.skill !== skill);
  }
  return [...roles, saved.find((role) => role.skill === skill) ?? { skill, spots: 1 }];
}

const FIELD_NAMES: Record<ProjectField, string> = {
  title: 'Title',
  pitch: 'Pitch',
  city: 'City',
  roles: 'Roles',
  description: 'Description',
  school: 'School',
  links: 'Links',
};

/** "Check these first: Title, Roles." Long forms need this where the button is. */
export function problemSummary(errors: Partial<Record<ProjectField, string>>): string | undefined {
  const names = (Object.keys(FIELD_NAMES) as ProjectField[])
    .filter((field) => errors[field])
    .map((field) => FIELD_NAMES[field]);
  return names.length > 0 ? `Check these first: ${names.join(', ')}.` : undefined;
}
