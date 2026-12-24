import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Fact, Section } from '@/components/list';
import { Avatar } from '@/components/photo';
import {
  PegHoles,
  ToolSlot,
  useToolsPerRow,
  type BoardSlot,
} from '@/components/tools/shadow-board';
import { LinkSticker } from '@/components/workshop/sticker';
import { StickyNote } from '@/components/workshop/sticky-note';
import { hoursLabel, INTENT_LABELS } from '@/domain/labels';
import { cardReasons } from '@/domain/ranking';
import { interestLabel } from '@/domain/skills';
import type { PersonCard, Profile } from '@/domain/types';
import { cardSlots } from '@/features/deck/card-content';
import { colors, space } from '@/theme';

interface ProfileViewProps {
  person: Profile;
  /** What the two of you have to do with each other, if anything. */
  card?: PersonCard | null;
  /** Sits under the facts, for the button on your own profile. */
  children?: ReactNode;
}

/** A profile, the same for everyone who sees it. */
export function ProfileView({ person, card = null, children }: ProfileViewProps) {
  const [reason] = card ? cardReasons(card) : [];
  const slots = card
    ? cardSlots(card)
    : person.skills.map((skill): BoardSlot => ({
        key: skill,
        skill,
        state: 'hung',
        spoken: '',
      }));
  const links = [person.githubUrl, ...person.portfolioUrls].filter((url) => url !== null);
  const shared = card?.facts.sharedInterests ?? [];

  return (
    <>
      <View style={styles.top}>
        <View style={styles.who}>
          <Avatar person={person} size={84} />
          <View style={styles.fill}>
            <AppText variant="title">{person.name}</AppText>
            <AppText variant="small" tone="quiet">
              {INTENT_LABELS[person.intent]}
            </AppText>
          </View>
        </View>
        <View style={styles.facts}>
          <Fact icon="pin">{person.city}</Fact>
          <Fact icon="clock">{hoursLabel(person.hoursPerWeek)}</Fact>
          {person.school ? <Fact icon="school">{person.school}</Fact> : null}
        </View>
        {children}
      </View>

      <View style={styles.board}>
        <PegHoles />
        {person.bio ? <StickyNote>{person.bio}</StickyNote> : null}
        {reason ? (
          <AppText variant="strong" tone="lit" style={styles.reason}>
            {reason}
          </AppText>
        ) : null}
        <Tools slots={slots} />
        {links.length > 0 ? (
          <View style={styles.links}>
            {links.map((url) => (
              <LinkSticker key={url} url={url} />
            ))}
          </View>
        ) : null}
      </View>

      <Section title="Interests" style={styles.interests}>
        <AppText>{person.interests.map(interestLabel).join(', ')}</AppText>
        {shared.length > 0 ? (
          <AppText variant="small" tone="lit" style={styles.shared}>
            {`You both like ${listOf(shared.map(interestLabel))}.`}
          </AppText>
        ) : null}
      </Section>
    </>
  );
}

function Tools({ slots }: { slots: BoardSlot[] }) {
  const perRow = useToolsPerRow(3);
  return (
    <View style={styles.tools}>
      {slots.map(({ key, ...slot }) => (
        <ToolSlot key={key} {...slot} toolSize={72} style={{ width: `${100 / perRow}%` }} />
      ))}
    </View>
  );
}

function listOf(words: string[]): string {
  const lower = words.map((word) => word.toLowerCase());
  const last = lower.pop() ?? '';
  return lower.length > 0 ? `${lower.join(', ')} and ${last}` : last;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { gap: space.lg, padding: space.lg },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, rowGap: space.sm },
  /** Everything someone puts up about themselves is on one board: their note, tools and stickers. */
  board: {
    gap: space.xl,
    overflow: 'hidden',
    paddingVertical: space.xl,
    paddingHorizontal: space.lg,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.panel,
  },
  reason: {
    alignSelf: 'flex-start',
    marginBottom: -space.sm,
    paddingRight: space.sm,
    backgroundColor: colors.panel,
  },
  tools: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.xl, marginHorizontal: -space.sm },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md },
  interests: { borderBottomWidth: 0 },
  shared: { paddingTop: space.xs },
});
