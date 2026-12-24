import type {
  DirectChat,
  Invite,
  ProjectDetail,
  ProjectRole,
  ProjectSummary,
} from '@/domain/types';

/**
 * What can happen next between two people who matched:
 *
 * - `answer`: they asked you to join a project.
 * - `waiting`: you asked them, and they have not answered yet.
 * - `together`: you are on the same team.
 * - `invite`: you matched on your project and it has room for them.
 * - `start`: you matched without a project, so you can start one, or use one of yours.
 * - `project`: you matched on a project, and there is nothing for you to do.
 */
export type TeamStep =
  | { kind: 'answer'; invite: Invite }
  | { kind: 'waiting'; invite: Invite }
  | { kind: 'together'; project: ProjectDetail }
  | { kind: 'invite'; project: ProjectDetail }
  | { kind: 'start'; canInvite: boolean }
  | { kind: 'project'; project: ProjectSummary; why: 'theirs' | 'full' | 'closed' | 'unknown' };

export function openRoles(project: { roles: ProjectRole[] }): ProjectRole[] {
  return project.roles.filter((role) => role.filled < role.spots);
}

const isOnTeam = (project: ProjectDetail, personId: string) =>
  project.members.some(({ person }) => person.id === personId);

interface Between {
  chat: DirectChat;
  myId: string;
  /** Every invite of yours that is waiting for an answer. */
  invites: Invite[];
  /** The projects that matter here, as far as they have loaded. See `teamProjectIds`. */
  projects: ProjectDetail[];
}

/** You can only talk about the project you matched on. Without one, any of yours will do. */
export function teamProjectIds(chat: DirectChat, myProjects: { id: string }[]): string[] {
  return chat.project ? [chat.project.id] : myProjects.map(({ id }) => id);
}

/** The projects you own that this person could still be invited to. */
export function projectsToOffer({ chat, myId, invites, projects }: Between): ProjectDetail[] {
  return projects.filter(
    (project) =>
      project.ownerId === myId &&
      project.status !== 'closed' &&
      openRoles(project).length > 0 &&
      !isOnTeam(project, chat.person.id) &&
      !invites.some(({ project: { id }, to }) => id === project.id && to.id === chat.person.id),
  );
}

/** Invites that need an answer come first, and more than one can be waiting. */
export function teamSteps(between: Between): TeamStep[] {
  const { chat, myId, invites, projects } = between;
  const waiting = invites
    .filter((invite) => invite.chatId === chat.id)
    .map((invite): TeamStep => ({ kind: invite.to.id === myId ? 'answer' : 'waiting', invite }))
    .sort((a, b) => a.kind.localeCompare(b.kind));
  if (waiting.length > 0) return waiting;

  const shared = projects.find(
    (project) => isOnTeam(project, myId) && isOnTeam(project, chat.person.id),
  );
  if (shared) return [{ kind: 'together', project: shared }];

  const offers = projectsToOffer(between);
  if (!chat.project) return [{ kind: 'start', canInvite: offers.length > 0 }];
  if (offers[0]) return [{ kind: 'invite', project: offers[0] }];

  const matchedOn = projects.find(({ id }) => id === chat.project?.id);
  if (!matchedOn) return [{ kind: 'project', project: chat.project, why: 'unknown' }];
  const why =
    matchedOn.status === 'closed' ? 'closed' : matchedOn.ownerId === myId ? 'full' : 'theirs';
  return [{ kind: 'project', project: matchedOn, why }];
}
