import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/photo';
import { peopleFacts } from '@/domain/ranking';
import { interestLabel, skillLabel } from '@/domain/skills';
import type { Chat, DirectChat } from '@/domain/types';
import { useMe, usePerson } from '@/queries/profiles';
import { space } from '@/theme';

import { dayLabel } from './time-labels';

/** "Repair, cycling and food" */
function joinWords(words: string[]): string {
  const last = words.at(-1) ?? '';
  return words.length < 2 ? last : `${words.slice(0, -1).join(', ')} and ${last}`;
}

const lowerFirst = (label: string) =>
  // Leaves "CAD", "UI design" and "3D printing" as they are.
  /^[A-Z][a-z]/.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label;

/** Above the very first message: how this chat came about. */
export function ChatStart({ chat }: { chat: Chat }) {
  return (
    <AppText variant="small" tone="quiet" style={styles.start}>
      {chat.kind === 'direct'
        ? `You matched with ${chat.person.name} ${matchedOn(chat)}.`
        : 'This is the start of the team chat. Everyone on the team can read it.'}
    </AppText>
  );
}

function matchedOn(chat: DirectChat): string {
  const day = dayLabel(chat.matchedAt);
  return day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : `on ${day}`;
}

/** A chat nobody has written in yet. Says a few true things about them to start from. */
export function NewChat({ chat }: { chat: DirectChat }) {
  const { data: me } = useMe();
  const { data: person } = usePerson(chat.person.id);
  const firstName = chat.person.name.split(' ')[0] || chat.person.name;
  const shared = me && person ? peopleFacts(me, person).sharedInterests : [];

  return (
    <ScrollView contentContainerStyle={styles.newChat} keyboardShouldPersistTaps="handled">
      <Avatar person={chat.person} size={88} />
      <AppText variant="heading" style={styles.centered}>
        {`You matched with ${firstName}`}
      </AppText>
      <View style={styles.facts}>
        {shared.length > 0 ? (
          <AppText tone="quiet" style={styles.centered}>
            {`You're both into ${joinWords(shared.map((id) => lowerFirst(interestLabel(id))))}.`}
          </AppText>
        ) : null}
        {person ? (
          <AppText tone="quiet" style={styles.centered}>
            {`${firstName} knows ${joinWords(person.skills.slice(0, 3).map((id) => lowerFirst(skillLabel(id))))}.`}
          </AppText>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  start: { textAlign: 'center', paddingHorizontal: space.xl, paddingVertical: space.lg },
  newChat: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
    padding: space.xl,
  },
  facts: { gap: space.xs, maxWidth: 320 },
  centered: { textAlign: 'center' },
});
