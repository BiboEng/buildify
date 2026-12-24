import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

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
/** How far above its peg the tool starts. */
const DROP = 72;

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

const feelLanding = () => {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
};

/** The outline first. Then the tool drops onto its peg and swings until it hangs still. */
function HungTool({ skill }: { skill: SkillId }) {
  const tool = skillArea(skill).tool;
  const isStill = useReducedMotion();
  const drop = useSharedValue(isStill ? 1 : 0);
  const swing = useSharedValue(0);

  useEffect(() => {
    if (isStill) return;
    const fall = { duration: motion.fast, easing: Easing.in(Easing.quad) };
    drop.set(
      withDelay(
        motion.sheet,
        withTiming(1, fall, (hasLanded) => {
          if (!hasLanded) return;
          swing.set(
            withSequence(
              withTiming(9, { duration: motion.press, easing: Easing.out(Easing.quad) }),
              withSpring(0, { stiffness: 140, damping: 5, mass: 0.7 }),
            ),
          );
          scheduleOnRN(feelLanding);
        }),
      ),
    );
  }, [drop, isStill, swing]);

  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, drop.get() * 4),
    transform: [{ translateY: (1 - drop.get()) * -DROP }, { rotate: `${swing.get()}deg` }],
  }));

  return (
    <View>
      <Tool id={tool} state="missing" size={TOOL} />
      <Animated.View style={[styles.hung, style]}>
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
  /** Turns around the peg, which is at the top. */
  hung: { ...StyleSheet.absoluteFill, transformOrigin: 'top' },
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
