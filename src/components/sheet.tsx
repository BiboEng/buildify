import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, MAX_WIDTH, radius, space } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import type { IconName } from './icon';
import { ListRow } from './list';

interface SheetProps {
  isOpen: boolean;
  onClose: () => void;
  /** iOS only: the sheet is completely gone, so another one can open. */
  onClosed?: () => void;
  title: string;
  children: ReactNode;
  /** Stays in view below the part that scrolls, for a button under a long list. */
  footer?: ReactNode;
}

/** Slides up from the bottom. Closes on the back button, Escape and a tap outside it. */
export function Sheet({ isOpen, onClose, onClosed, title, children, footer }: SheetProps) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onDismiss={onClosed}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <View
          style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]}
          accessibilityViewIsModal
        >
          <AppText variant="heading" style={styles.title}>
            {title}
          </AppText>
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

export interface MenuItem {
  label: string;
  icon: IconName;
  onPress: () => void;
  isDanger?: boolean;
}

interface MenuSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  items: MenuItem[];
}

/** The things you can do with a person, chat or project. */
export function MenuSheet({ isOpen, onClose, title, items }: MenuSheetProps) {
  const chosen = useRef<(() => void) | null>(null);
  const runChosen = () => {
    const action = chosen.current;
    chosen.current = null;
    action?.();
  };

  return (
    <Sheet isOpen={isOpen} onClose={onClose} onClosed={runChosen} title={title}>
      {items.map(({ label, icon, onPress, isDanger }) => (
        <ListRow
          key={label}
          title={label}
          icon={icon}
          titleTone={isDanger ? 'danger' : 'text'}
          opensScreen={false}
          onPress={() => {
            chosen.current = onPress;
            onClose();
            // Many actions ask to confirm first, and iOS drops a sheet that opens while this one is
            // still closing. There, the action waits until it is gone.
            if (Platform.OS !== 'ios') runChosen();
          }}
        />
      ))}
      <View style={styles.actions}>
        <Button label="Cancel" variant="secondary" onPress={onClose} />
      </View>
    </Sheet>
  );
}

interface ConfirmOptions {
  /** The question, such as "Block Omar?" */
  title: string;
  /** What will happen. */
  message: string;
  /** Repeats the action, such as "Block", never "OK". */
  confirmLabel: string;
  isDanger?: boolean;
}

type Confirm = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Confirm | null>(null);

/**
 * Resolves to true when the person confirms, and false when they close the sheet.
 *
 * Not for screens shown with `presentation: 'modal'`: iOS cannot open this sheet on top of them.
 */
export function useConfirm(): Confirm {
  const confirm = use(ConfirmContext);
  if (!confirm) throw new Error('useConfirm needs a ConfirmProvider above it');
  return confirm;
}

type Pending = ConfirmOptions & { resolve: (confirmed: boolean) => void };

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const confirm: Confirm = (options) =>
    new Promise((resolve) => {
      setPending({ ...options, resolve });
      setIsOpen(true);
    });
  const answer = (confirmed: boolean) => {
    // The words stay in place while the sheet slides away.
    setIsOpen(false);
    pending?.resolve(confirmed);
  };

  return (
    <ConfirmContext value={confirm}>
      {children}
      <Sheet isOpen={isOpen} onClose={() => answer(false)} title={pending?.title ?? ''}>
        <View style={styles.actions}>
          <AppText tone="quiet">{pending?.message}</AppText>
          <View style={styles.buttons}>
            <Button
              label={pending?.confirmLabel ?? ''}
              variant={pending?.isDanger ? 'danger' : 'primary'}
              onPress={() => answer(true)}
              testID="confirm"
            />
            <Button label="Cancel" variant="secondary" onPress={() => answer(false)} />
          </View>
        </View>
      </Sheet>
    </ConfirmContext>
  );
}

type Notify = (message: string) => void;

const NoticeContext = createContext<Notify | null>(null);

const NOTICE_MS = 4000;

/** Says that something worked, such as "Report sent". Problems are shown where they happen. */
export function useNotice(): Notify {
  const notify = use(NoticeContext);
  if (!notify) throw new Error('useNotice needs a NoticeProvider above it');
  return notify;
}

export function NoticeProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<{ id: number; message: string } | null>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <NoticeContext value={(message) => setNotice({ id: Date.now(), message })}>
      {children}
      {notice ? (
        <View
          key={notice.id}
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          role="status"
          style={[styles.notice, { bottom: insets.bottom + 72 }]}
        >
          <AppText variant="smallStrong" tone="ink">
            {notice.message}
          </AppText>
        </View>
      ) : null}
    </NoticeContext>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: {
    width: '100%',
    maxWidth: MAX_WIDTH,
    maxHeight: '88%',
    alignSelf: 'center',
    paddingTop: space.lg,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.panel,
  },
  title: { paddingHorizontal: space.lg, paddingBottom: space.sm },
  actions: { paddingHorizontal: space.lg, paddingTop: space.md, gap: space.lg },
  footer: {
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  buttons: { gap: space.sm },
  notice: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    maxWidth: MAX_WIDTH - space.lg * 2,
    alignSelf: 'center',
    padding: space.md,
    borderRadius: radius.control,
    backgroundColor: colors.paper,
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.35)',
  },
});
