import { openSkills } from '@/domain/ranking';
import type { DeckContext, Intent, MyProject, ProjectStatus } from '@/domain/types';

/** One of the decks someone can switch between. */
export type DeckOption = { kind: 'looking' } | { kind: 'hiring'; project: MyProject };

/** Why a project has nobody to show, or `hiring` when it does. */
export type HiringState = 'hiring' | 'full' | 'paused' | 'closed';

export function hiringState(project: MyProject): HiringState {
  if (project.status !== 'open') return project.status;
  return openSkills(project).length > 0 ? 'hiring' : 'full';
}

export function deckContext(option: DeckOption): DeckContext {
  return option.kind === 'looking'
    ? { mode: 'looking' }
    : { mode: 'hiring', projectId: option.project.id };
}

export function optionKey(option: DeckOption): string {
  return option.kind === 'looking' ? 'looking' : option.project.id;
}

const STATUS_ORDER: Record<ProjectStatus, number> = { open: 0, paused: 1, closed: 2 };

function ownProjects(projects: MyProject[]): MyProject[] {
  return projects
    .filter((project) => project.isOwner)
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
}

/**
 * Everyone who is not only here for their own project can look for one. Everyone who is not only
 * looking can find people, and so can anyone with an open project, even if they said they were
 * looking when they joined.
 */
export function canFindPeople(intent: Intent, projects: MyProject[]): boolean {
  const hasOpenProject = projects.some((project) => project.isOwner && project.status === 'open');
  return intent !== 'looking' || hasOpenProject;
}

/** The first one is where someone starts. Empty when they first have to add a project. */
export function deckOptions(intent: Intent, projects: MyProject[]): DeckOption[] {
  const options: DeckOption[] = [];
  if (intent !== 'has_project') options.push({ kind: 'looking' });
  if (canFindPeople(intent, projects)) {
    options.push(
      ...ownProjects(projects).map((project): DeckOption => ({ kind: 'hiring', project })),
    );
  }
  return options;
}
