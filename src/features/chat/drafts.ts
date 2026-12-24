/**
 * What someone was still writing, so looking something up in another chat does not lose it. Kept
 * for each person, because two of them can use the same phone. Gone when the app closes.
 */
const drafts = new Map<string, string>();

const keyFor = (personId: string, chatId: string) => `${personId}:${chatId}`;

export const readDraft = (personId: string, chatId: string): string =>
  drafts.get(keyFor(personId, chatId)) ?? '';

export function keepDraft(personId: string, chatId: string, text: string): void {
  if (text) drafts.set(keyFor(personId, chatId), text);
  else drafts.delete(keyFor(personId, chatId));
}
