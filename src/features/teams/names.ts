import type { PersonSummary } from '@/domain/types';

/** Short enough for a button. Some people only gave one name. */
export function firstNameOf(person: Pick<PersonSummary, 'name'>): string {
  return person.name.split(' ')[0] || person.name;
}
