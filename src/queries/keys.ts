import type { DeckContext } from '@/domain/types';

/** Every key in one place, so what a change refreshes is easy to follow. */
export const keys = {
  me: ['me'] as const,
  person: (personId: string) => ['person', personId] as const,
  projects: ['projects'] as const,
  myProjects: ['projects', 'mine'] as const,
  project: (projectId: string) => ['projects', 'one', projectId] as const,
  decks: ['deck'] as const,
  deck: (context: DeckContext) =>
    ['deck', context.mode === 'hiring' ? context.projectId : 'looking'] as const,
  chats: ['chats'] as const,
  chatList: ['chats', 'list'] as const,
  chat: (chatId: string) => ['chats', 'one', chatId] as const,
  messages: (chatId: string) => ['chats', 'messages', chatId] as const,
  invites: ['invites'] as const,
  blocked: ['blocked'] as const,
  notifications: ['notifications'] as const,
};
