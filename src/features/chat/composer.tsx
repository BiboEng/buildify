import { useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';

import { AppText, textStyle } from '@/components/app-text';
import { IconButton } from '@/components/button';
import { checkMessage, LIMITS } from '@/domain/validation';
import { useTextScale } from '@/lib/text-scale';
import { useSession } from '@/providers/session';
import { colors, radius, space, TOUCH_TARGET, type } from '@/theme';

import { keepDraft, readDraft } from './drafts';

const LINES = 5;

/** Phones grow the box by themselves. Browsers only say how tall the text is. */
const IS_WEB = Platform.OS === 'web';

interface ComposerProps {
  chatId: string;
  onSend: (body: string) => void;
}

/** The box you write in. Grows to five lines and then scrolls. */
export function Composer({ chatId, onSend }: ComposerProps) {
  const { userId } = useSession();
  const [text, setText] = useState(() => readDraft(userId, chatId));
  const [contentHeight, setContentHeight] = useState(0);
  const scale = useTextScale();
  const checked = checkMessage(text);
  const isTooLong = text.length > LIMITS.message;

  const write = (next: string) => {
    setText(next);
    keepDraft(userId, chatId, next);
  };
  const send = () => {
    if (!checked.ok) return;
    onSend(checked.value);
    write('');
    setContentHeight(0);
  };

  return (
    <View>
      {isTooLong ? (
        <AppText
          variant="small"
          tone="danger"
          style={styles.tooLong}
          accessibilityLiveRegion="polite"
        >
          {`${text.length - LIMITS.message} characters too long. Send it in two messages.`}
        </AppText>
      ) : null}
      <View style={styles.row}>
        <TextInput
          accessibilityLabel="Message"
          placeholder="Write a message"
          placeholderTextColor={colors.quiet}
          selectionColor={colors.lit}
          cursorColor={colors.lit}
          keyboardAppearance="dark"
          multiline
          value={text}
          onChangeText={write}
          {...(IS_WEB && {
            rows: 1,
            onContentSizeChange: ({ nativeEvent }) =>
              setContentHeight(nativeEvent.contentSize.height),
          })}
          style={[
            textStyle('body'),
            styles.input,
            { maxHeight: type.body.lineHeight * scale * LINES + space.md * 2 },
            contentHeight > 0 && { height: contentHeight + 2 },
          ]}
        />
        <IconButton
          icon="send"
          label="Send"
          color={checked.ok ? colors.onBoard : colors.quiet}
          disabled={!checked.ok}
          onPress={send}
          style={[styles.send, checked.ok && styles.canSend]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  tooLong: { paddingBottom: space.sm },
  input: {
    flex: 1,
    minHeight: TOUCH_TARGET + 2,
    paddingHorizontal: space.md,
    paddingVertical: space.md - 1,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.well,
    color: colors.text,
  },
  send: { marginBottom: 1 },
  canSend: { backgroundColor: colors.board },
});
