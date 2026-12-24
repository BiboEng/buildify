import type { Intent, ProjectStage, ProjectStatus, ReportReason } from './types';

export const STAGE_LABELS: Record<ProjectStage, string> = {
  idea: 'Idea',
  in_progress: 'In progress',
  prototype: 'Prototype',
  launched: 'Launched',
};

export const STATUS_LABELS: Record<ProjectStatus, string> = {
  open: 'Looking for people',
  paused: 'Paused',
  closed: 'Closed',
};

export const INTENT_LABELS: Record<Intent, string> = {
  has_project: 'Has a project',
  looking: 'Looking for a project',
  both: 'Has a project and is looking for more',
};

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  harassment: 'Harassment or threats',
  spam: 'Spam or a scam',
  fake_profile: 'Pretending to be someone else',
  inappropriate_content: 'Sexual or violent content',
  under_18: 'Seems to be under 18',
  other: 'Something else',
};

export function placeLabel(place: { isRemote: boolean; city: string | null }): string {
  return place.isRemote ? 'Remote' : (place.city ?? '');
}

export function hoursLabel(hours: number): string {
  return hours === 1 ? '1 hour a week' : `${hours} hours a week`;
}

export function spotsLabel(open: number): string {
  return open === 1 ? '1 open spot' : `${open} open spots`;
}
