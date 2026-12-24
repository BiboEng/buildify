import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';
import { Text } from 'react-native';

import type { SkillId } from '@/domain/skills';

import { Button } from './button';
import { Stepper, TextField } from './fields';
import { ConfirmProvider, MenuSheet, useConfirm } from './sheet';
import { SkillPicker, toggled } from './skill-picker';
import { ShadowBoard } from './tools/shadow-board';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

describe('Button', () => {
  it('ignores taps while it is working', async () => {
    const onPress = jest.fn();
    await render(<Button label="Save changes" loading onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeBusy();
  });
});

describe('TextField', () => {
  it('shows its error and how much room is left', async () => {
    await render(<TextField label="Bio" value={'x'.repeat(15)} limit={20} error="Too short." />);
    expect(screen.getByLabelText('Bio')).toBeOnTheScreen();
    expect(screen.getByText('Too short.')).toBeOnTheScreen();
    expect(screen.getByText('5 left')).toBeOnTheScreen();
  });
});

describe('Stepper', () => {
  it('stops at both ends', async () => {
    const onChange = jest.fn();
    await render(<Stepper label="Spots" value={1} min={1} max={2} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Fewer: Spots' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'More: Spots' }));
    expect(onChange).toHaveBeenCalledWith(2);
  });
});

describe('SkillPicker', () => {
  function Picker() {
    const [skills, setSkills] = useState<SkillId[]>(['cad']);
    return (
      <SkillPicker
        selected={skills}
        max={2}
        onToggle={(skill) => setSkills((current) => toggled(current, skill))}
      />
    );
  }

  it('lets you swap skills but not go over the limit', async () => {
    await render(<Picker />);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Web' }));
    expect(screen.getByRole('checkbox', { name: 'Web' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Music' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'CAD' }));
    expect(screen.getByRole('checkbox', { name: 'Music' })).toBeEnabled();
  });
});

describe('MenuSheet', () => {
  it('waits on iOS until the menu is gone before it runs the action', async () => {
    const onPress = jest.fn();
    const onClose = jest.fn();
    await render(
      <MenuSheet
        isOpen
        onClose={onClose}
        title="Omar"
        items={[{ label: 'Block Omar', icon: 'block', onPress }]}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Block Omar' }));
    expect(onClose).toHaveBeenCalled();
    expect(onPress).not.toHaveBeenCalled();
    // Finds its way up to the modal, which says so when it has gone.
    await fireEvent(screen.getByRole('header', { name: 'Omar' }), 'dismiss');
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('ShadowBoard, when someone joins', () => {
  const open = { key: 'role:open', skill: 'cad', state: 'missing' } as const;
  const filled = { key: 'role:0', skill: 'cad', state: 'hung', caption: 'Walt' } as const;

  it('hangs the tool in place of the outline', async () => {
    const { rerender } = await render(<ShadowBoard slots={[open]} />);
    expect(screen.getByLabelText('CAD, still needed')).toBeOnTheScreen();
    await rerender(<ShadowBoard slots={[filled]} />);
    expect(screen.queryByLabelText('CAD, still needed')).toBeNull();
    expect(screen.getByLabelText('CAD, covered, Walt')).toBeOnTheScreen();
  });
});

describe('ShadowBoard', () => {
  it('says out loud what the drawing shows', async () => {
    await render(
      <ShadowBoard
        slots={[
          { key: 'a', skill: 'cad', state: 'missing' },
          { key: 'b', skill: 'web', state: 'lit' },
          { key: 'c', skill: 'music', state: 'hung', spoken: 'filled', caption: 'Tess' },
        ]}
      />,
    );
    expect(screen.getByLabelText('CAD, still needed')).toBeOnTheScreen();
    expect(screen.getByLabelText('Web, needed, and you have it')).toBeOnTheScreen();
    expect(screen.getByLabelText('Music, filled, Tess')).toBeOnTheScreen();
  });
});

describe('useConfirm', () => {
  function Asker() {
    const confirm = useConfirm();
    const [answer, setAnswer] = useState('none');
    const ask = async () => {
      const options = { title: 'Block Omar?', message: 'You will both disappear.' };
      setAnswer(
        (await confirm({ ...options, confirmLabel: 'Block', isDanger: true })) ? 'yes' : 'no',
      );
    };
    return (
      <>
        <Button label="Ask" onPress={() => void ask()} />
        <Text>{`answer: ${answer}`}</Text>
      </>
    );
  }

  it.each([
    ['Block', 'yes'],
    ['Cancel', 'no'],
  ])('%s answers %s', async (label, answer) => {
    await render(
      <ConfirmProvider>
        <Asker />
      </ConfirmProvider>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText('You will both disappear.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: label }));
    await waitFor(() => expect(screen.getByText(`answer: ${answer}`)).toBeOnTheScreen());
  });
});
