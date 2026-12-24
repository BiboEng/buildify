import type { BoardSlot } from '@/components/tools/shadow-board';
import { spotsLabel } from '@/domain/labels';
import type { SkillId } from '@/domain/skills';
import type { Invite, ProjectDetail } from '@/domain/types';
import { firstNameOf } from '@/features/teams/names';

interface Viewer {
  /** Empty for people on the team, who have nothing to offer an open role. */
  skills: SkillId[];
  /** Waiting invites to this project that you sent. */
  invites: Invite[];
}

/**
 * The board of one project, role by role in the order the owner chose. Everyone who fills a spot
 * has a tool there. What is left of the role is one outline, so nine open spots stay readable, and
 * a tool appears in the place where its outline was.
 */
export function roleSlots(project: ProjectDetail, { skills, invites }: Viewer): BoardSlot[] {
  return project.roles.flatMap(({ id, skill, spots, filled }) => {
    const people = project.members.filter((member) => member.roleId === id);
    const hung = Array.from({ length: filled }, (_, index): BoardSlot => {
      const name = people[index]?.person.name;
      return {
        key: `${id}:${index}`,
        skill,
        state: 'hung',
        // Someone you blocked is on the team, but you are not told who.
        caption: name ?? 'Filled',
        spoken: name ? 'filled by' : 'on the team',
      };
    });

    const open = spots - filled;
    if (open < 1) return hung;
    const invited = invites.filter((invite) => invite.roleId === id);
    const isYours = skills.includes(skill);
    return [
      ...hung,
      {
        key: `${id}:open`,
        skill,
        state: isYours ? 'lit' : 'missing',
        caption: openCaption(open, invited),
        spoken: isYours ? 'still needed, and you have it' : 'still needed',
      },
    ];
  });
}

/** Nothing for a single spot, because the outline already says that. */
function openCaption(open: number, invited: Invite[]): string | undefined {
  const [first, ...others] = invited;
  if (first) {
    return others.length > 0 ? `${invited.length} invited` : `${firstNameOf(first.to)} is invited`;
  }
  return open > 1 ? spotsLabel(open) : undefined;
}

export function openSpots(project: Pick<ProjectDetail, 'roles'>): number {
  return project.roles.reduce((total, { spots, filled }) => total + spots - filled, 0);
}

/** Roles that ask for something this person can do and still have room. */
export function rolesFor(project: Pick<ProjectDetail, 'roles'>, skills: SkillId[]): number {
  return project.roles.filter(
    ({ skill, spots, filled }) => filled < spots && skills.includes(skill),
  ).length;
}
