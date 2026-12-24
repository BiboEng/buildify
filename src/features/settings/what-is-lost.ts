import type { IconName } from '@/components/icon';
import type { Chat, MyProject } from '@/domain/types';

interface Loss {
  icon: IconName;
  title: string;
  detail?: string;
}

/** For when the names could not be loaded. Leaving a line out would be a lie. */
const IN_GENERAL: Loss[] = [
  { icon: 'person', title: 'Your profile and your photo' },
  {
    icon: 'plan',
    title: 'Your projects and their team chats',
    detail: 'Everyone on those teams loses them too.',
  },
  { icon: 'people', title: 'Your place on every team you joined' },
  { icon: 'chat', title: 'Your matches and every message you wrote' },
];

/** Everything that goes with an account, by name where it matters, so nobody is surprised. */
export function whatIsLost(projects?: MyProject[], chats?: Chat[]): Loss[] {
  if (!projects || !chats) return IN_GENERAL;
  const mine = projects.filter((project) => project.isOwner);
  const joined = projects.filter((project) => !project.isOwner);
  const teammates = mine.reduce((total, project) => total + project.memberCount - 1, 0);
  const matches = chats.filter((chat) => chat.kind === 'direct').length;
  const titles = (list: MyProject[]) => list.map(({ title }) => title).join(', ');

  const losses: Loss[] = [{ icon: 'person', title: 'Your profile and your photo' }];
  if (mine.length > 0) {
    losses.push({
      icon: 'plan',
      title:
        mine.length === 1 ? 'Your project and its team chat' : 'Your projects and their team chats',
      detail: `${titles(mine)}. ${
        teammates === 0
          ? 'Nobody else is on it yet.'
          : `${teammates === 1 ? 'One other person loses' : `${teammates} other people lose`} it too.`
      }`,
    });
  }
  if (joined.length > 0) {
    losses.push({ icon: 'people', title: 'Your place on the team', detail: titles(joined) });
  }
  losses.push({
    icon: 'chat',
    title:
      matches === 0
        ? 'Every message you wrote'
        : `Your ${matches === 1 ? 'match' : `${matches} matches`} and every message you wrote`,
  });
  return losses;
}
