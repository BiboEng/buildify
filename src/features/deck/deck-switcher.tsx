import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ListRow } from '@/components/list';
import { Cover } from '@/components/photo';
import { Sheet } from '@/components/sheet';
import { ProjectStatusLight } from '@/components/workshop/led';
import { colors } from '@/theme';

import { hiringState, optionKey, type DeckOption } from './deck-choice';

interface DeckSwitcherProps {
  isOpen: boolean;
  onClose: () => void;
  options: DeckOption[];
  current: DeckOption | null;
  onChoose: (option: DeckOption) => void;
  /** On for someone who came with a project and has not added it yet. */
  needsProject: boolean;
}

export function DeckSwitcher({
  isOpen,
  onClose,
  options,
  current,
  onChoose,
  needsProject,
}: DeckSwitcherProps) {
  const router = useRouter();
  return (
    <Sheet isOpen={isOpen} onClose={onClose} title="What are you looking for?">
      {options.map((option) => {
        const key = optionKey(option);
        const isCurrent = current !== null && optionKey(current) === key;
        const isLooking = option.kind === 'looking';
        const title = isLooking ? 'A project to join' : `People for ${option.project.title}`;
        return (
          <ListRow
            key={key}
            title={title}
            detail={isLooking ? 'Or someone to start one with' : undefined}
            left={
              isLooking ? (
                <View style={styles.icon}>
                  <Icon name="cards" color={colors.quiet} />
                </View>
              ) : (
                <Cover
                  coverUrl={option.project.coverUrl}
                  skill={option.project.roles[0]?.skill}
                  size={44}
                />
              )
            }
            right={isCurrent ? <Icon name="check" color={colors.lit} /> : null}
            opensScreen={false}
            accessibilityLabel={isCurrent ? `${title}, chosen` : title}
            onPress={() => {
              onChoose(option);
              onClose();
            }}
          >
            {isLooking ? null : (
              <ProjectStatusLight
                status={option.project.status}
                isFull={hiringState(option.project) === 'full'}
              />
            )}
          </ListRow>
        );
      })}
      {needsProject ? (
        <ListRow
          title="People for your own project"
          detail="Add the project first"
          left={
            <View style={styles.icon}>
              <Icon name="plus" color={colors.quiet} />
            </View>
          }
          onPress={() => {
            onClose();
            router.push('/project/new');
          }}
        />
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
