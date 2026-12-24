import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Sheet } from '@/components/sheet';
import { PegHoles } from '@/components/tools/shadow-board';
import { Tool } from '@/components/tools/tool';
import { skillArea, skillLabel, type SkillId } from '@/domain/skills';
import type { Invite } from '@/domain/types';
import { useProject } from '@/queries/projects';
import { colors, motion, space } from '@/theme';

const TOOL = 112;

interface JoinedSheetProps {
  /** The invite you just accepted. */
  invite: Invite;
  isOpen: boolean;
  onClose: () => void;
}

/** What changed when you accepted an invite: your tool is on their board, and you can talk. */
export function JoinedSheet({ invite, isOpen, onClose }: JoinedSheetProps) {
  const router = useRouter();
  const { data: project } = useProject(invite.project.id);
  const teamChatId = project?.teamChatId;
  const role = skillLabel(invite.skill);

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title="You're on the team"
      footer={
        <>
          <Button
            label="Open the team chat"
            loading={!teamChatId}
            onPress={() => {
              onClose();
              router.push(`/chat/${teamChatId}`);
            }}
          />
          <Button
            label="See the project"
            variant="secondary"
            onPress={() => {
              onClose();
              router.push(`/project/${invite.project.id}`);
            }}
          />
        </>
      }
    >
      <View
        style={styles.board}
        accessible
        accessibilityLabel={`${role}, filled by ${invite.to.name}`}
      >
        <PegHoles />
        <HungTool skill={invite.skill} />
        <AppText variant="strong" style={styles.label}>
          {role}
        </AppText>
        <AppText variant="small" tone="quiet" style={styles.label}>
          {invite.to.name}
        </AppText>
      </View>
      <AppText tone="quiet" style={styles.words}>
        {`The ${role} role on ${invite.project.title} is yours.`}
      </AppText>
    </Sheet>
  );
}

/** The outline first, and then the tool drops onto its peg. */
function HungTool({ skill }: { skill: SkillId }) {
  const tool = skillArea(skill).tool;
  const isStill = useReducedMotion();
  const progress = useSharedValue(isStill ? 1 : 0);

  useEffect(() => {
    if (!isStill) {
      progress.set(withDelay(motion.sheet, withSpring(1, { damping: 13, stiffness: 160 })));
    }
  }, [isStill, progress]);

  const style = useAnimatedStyle(() => {
    const at = progress.get();
    return {
      opacity: Math.min(1, at * 3),
      transform: [{ translateY: (1 - at) * -64 }, { rotate: `${(1 - at) * -14}deg` }],
    };
  });

  return (
    <View>
      <Tool id={tool} state="missing" size={TOOL} />
      <Animated.View style={[StyleSheet.absoluteFill, style]}>
        <Tool id={tool} state="hung" size={TOOL} />
      </Animated.View>
    </View>
  );
}

/** Keeps the sheet on screen while it slides away, and long after the invite itself is gone. */
export function useJoinedSheet() {
  const [invite, setInvite] = useState<Invite | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  return {
    showJoined: (accepted: Invite) => {
      setInvite(accepted);
      setIsOpen(true);
    },
    joinedSheet: invite ? (
      <JoinedSheet
        key={invite.id}
        invite={invite}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
      />
    ) : null,
  };
}

const styles = StyleSheet.create({
  board: {
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.xl,
    overflow: 'hidden',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.panel,
  },
  label: { textAlign: 'center', paddingHorizontal: space.sm, backgroundColor: colors.panel },
  words: { padding: space.lg },
});
