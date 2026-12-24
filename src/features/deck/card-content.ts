import type { BoardSlot } from '@/components/tools/shadow-board';
import { placeLabel, hoursLabel, STAGE_LABELS } from '@/domain/labels';
import { cardReasons } from '@/domain/ranking';
import { skillLabel, type SkillId } from '@/domain/skills';
import type { DeckCard } from '@/domain/types';

/** Tools that explain why this card is here come first, because only a few fit on it. */
function litFirst(a: BoardSlot, b: BoardSlot): number {
  return Number(b.state === 'lit') - Number(a.state === 'lit');
}

/**
 * The tools on a card. A project shows the outline of every role it still needs, and the ones you
 * have light up. A person shows their own tools, and the ones that matter to you light up.
 */
export function cardSlots(card: DeckCard): BoardSlot[] {
  const { matchedSkills, newSkills } = card.facts;
  const isLit = (skill: SkillId) => matchedSkills.includes(skill) || newSkills.includes(skill);

  if (card.kind === 'project') {
    return card.project.roles
      .filter((role) => role.filled < role.spots)
      .map(({ id, skill }): BoardSlot => ({
        key: id,
        skill,
        state: isLit(skill) ? 'lit' : 'missing',
      }))
      .sort(litFirst);
  }
  return card.person.skills
    .map((skill): BoardSlot => ({ key: skill, skill, state: isLit(skill) ? 'lit' : 'hung' }))
    .sort(litFirst);
}

/** Close to the widest a letter gets in small bold text, on both phones. */
const LETTER_WIDTH = 7.8;

/**
 * How many tools fit side by side without cutting a word in their names in half: four when the
 * names are short, otherwise three. Two at the least, however large the text is.
 */
export function toolsThatFit(slots: BoardSlot[], width: number, textScale: number): number {
  const fits = (count: number) =>
    slots.slice(0, count).every(({ skill }) => {
      const longestWord = Math.max(
        ...skillLabel(skill)
          .split(' ')
          .map((word) => word.length),
      );
      return longestWord * LETTER_WIDTH * textScale <= width / count;
    });
  return fits(4) ? 4 : fits(3) ? 3 : 2;
}

/** The whole card in one go, for screen readers. */
export function describeCard(card: DeckCard): string {
  const reasons = cardReasons(card);
  const parts =
    card.kind === 'project'
      ? [
          `Project: ${card.project.title}`,
          `By ${card.project.owner.name}`,
          placeLabel(card.project),
          STAGE_LABELS[card.project.stage],
          ...reasons,
          card.project.pitch,
          `Needs ${cardSlots(card)
            .map(({ skill }) => skillLabel(skill))
            .join(', ')}`,
        ]
      : [
          `Person: ${card.person.name}`,
          card.person.city,
          card.person.school,
          hoursLabel(card.person.hoursPerWeek),
          ...reasons,
          card.person.bio,
          `Has ${card.person.skills.map(skillLabel).join(', ')}`,
        ];
  return parts
    .filter(Boolean)
    .map((part) => String(part).replace(/[.!?]$/, ''))
    .join('. ');
}
