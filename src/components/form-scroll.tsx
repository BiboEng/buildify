import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import {
  Keyboard,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type HostInstance,
  type ScrollViewInstance,
  type ScrollViewProps,
} from 'react-native';

import { space } from '@/theme';

/** The box someone is typing in. The web version of React Native only has the older name for it. */
function focusedInput(): HostInstance | null {
  const state = TextInput.State as {
    currentlyFocusedInput?: () => HostInstance | null | undefined;
    currentlyFocusedField: () => unknown;
  };
  if (state.currentlyFocusedInput) return state.currentlyFocusedInput() ?? null;
  return (state.currentlyFocusedField() as HostInstance | null) ?? null;
}

interface FormScrollProps extends Omit<ScrollViewProps, 'ref' | 'style' | 'onScroll'> {
  ref?: Ref<ScrollViewInstance>;
}

/**
 * A `ScrollView` that keeps the box you are typing in on screen. The keyboard only makes the form
 * shorter, and phones do not scroll by themselves then, so the box could end up underneath it.
 */
export function FormScroll({ ref, children, ...props }: FormScrollProps) {
  const frame = useRef<HostInstance>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const contentHeight = useRef(0);
  useImperativeHandle(ref, () => scroll.current!, []);

  /** `grownBy` is how much longer the form just got, such as by a new line in the box. */
  const showInput = (grownBy = 0) => {
    const input = focusedInput();
    if (!input) return;
    frame.current?.measureInWindow((_x, frameTop, _width, frameHeight) => {
      input.measureInWindow((_inputX, inputTop, _inputWidth, inputHeight) => {
        const top = inputTop - frameTop - space.lg;
        const bottom = inputTop + inputHeight + space.lg - (frameTop + frameHeight);
        const isTall = inputHeight + space.lg * 2 > frameHeight;

        let by = 0;
        if (isTall) {
          // It never fits. Follow its end while typing there, and otherwise only bring it in view.
          if (grownBy > 0 && bottom > 0 && bottom <= grownBy + space.lg) by = bottom;
          else if (inputTop > frameTop + frameHeight / 2) by = top;
        } else if (bottom > 0) by = bottom;
        else if (top < 0) by = top;
        if (by !== 0) scroll.current?.scrollTo({ y: Math.max(0, offset.current + by) });
      });
    });
  };

  useEffect(() => {
    const subscription = Keyboard.addListener('keyboardDidShow', () => showInput());
    return () => subscription.remove();
  });

  return (
    <View
      ref={frame}
      style={styles.fill}
      onLayout={() => showInput()}
      onFocus={() => requestAnimationFrame(() => showInput())}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        {...props}
        ref={scroll}
        style={styles.fill}
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => {
          offset.current = nativeEvent.contentOffset.y;
        }}
        onContentSizeChange={(_width, height) => {
          const grownBy = height - contentHeight.current;
          contentHeight.current = height;
          if (grownBy > 0) showInput(grownBy);
        }}
      >
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
