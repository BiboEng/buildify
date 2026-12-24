import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { PasswordField, TextField } from '@/components/fields';
import { Screen } from '@/components/screen';
import { useNotice } from '@/components/sheet';
import { InlineError } from '@/components/states';
import { checkEmail, checkPasswordReset, LIMITS } from '@/domain/validation';
import { demoResetCode, useRequestPasswordReset, useResetPassword } from '@/queries/auth';
import { space } from '@/theme';

/** First the email, then the code from it together with a new password. */
export function ForgotPasswordScreen() {
  const { email: typed = '' } = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typed);
  const [sentTo, setSentTo] = useState<string | null>(null);

  return sentTo ? (
    <NewPassword email={sentTo} onOtherEmail={() => setSentTo(null)} />
  ) : (
    <AskForCode email={email} onChangeEmail={setEmail} onSent={setSentTo} />
  );
}

interface AskForCodeProps {
  email: string;
  onChangeEmail: (email: string) => void;
  onSent: (email: string) => void;
}

function AskForCode({ email, onChangeEmail, onSent }: AskForCodeProps) {
  const request = useRequestPasswordReset();
  const [hasTried, setHasTried] = useState(false);
  const error = checkEmail(email);

  const submit = () => {
    if (request.isPending) return;
    setHasTried(true);
    const address = email.trim().toLowerCase();
    if (!error) request.mutate(address, { onSuccess: () => onSent(address) });
  };

  return (
    <Screen contentStyle={styles.content}>
      <AppText>Enter your email and we send you a code to choose a new password with.</AppText>
      <TextField
        label="Email"
        value={email}
        onChangeText={onChangeEmail}
        error={hasTried ? error : undefined}
        inputMode="email"
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
        textContentType="username"
        returnKeyType="send"
        onSubmitEditing={submit}
      />
      <View style={styles.group}>
        <InlineError error={request.error} />
        <Button label="Send the code" loading={request.isPending} onPress={submit} />
      </View>
    </Screen>
  );
}

function NewPassword({ email, onOtherEmail }: { email: string; onOtherEmail: () => void }) {
  const notify = useNotice();
  const request = useRequestPasswordReset();
  const reset = useResetPassword();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [hasTried, setHasTried] = useState(false);

  const checked = checkPasswordReset({ email, code, password });
  const errors = hasTried && !checked.ok ? checked.errors : {};

  const submit = async () => {
    if (reset.isPending) return;
    setHasTried(true);
    if (!checked.ok) return;
    try {
      // This also logs them in, which takes this screen away before callbacks of `mutate` run.
      await reset.mutateAsync(checked.value);
    } catch {
      return; // Shown above the button.
    }
    notify('Your password is changed.');
  };
  const sendAgain = () => {
    reset.reset();
    request.mutate(email, { onSuccess: () => notify('A new code is on its way.') });
  };

  return (
    <Screen contentStyle={styles.content}>
      <View style={styles.group}>
        <AppText>{`If ${email} has an account, there is a code in its inbox now.`}</AppText>
        <AppText tone="quiet">
          {demoResetCode
            ? `This is the demo, which can't send email. Use ${demoResetCode}.`
            : "It can take a few minutes. If it isn't there, look in your spam folder."}
        </AppText>
      </View>
      <TextField
        label="Code"
        value={code}
        onChangeText={setCode}
        error={errors.code}
        inputMode="numeric"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
      />
      <PasswordField
        label="New password"
        hint={`At least ${LIMITS.minPassword} characters.`}
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        isVisible={isPasswordVisible}
        onToggleVisible={() => setIsPasswordVisible(!isPasswordVisible)}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
      />
      <View style={styles.group}>
        <InlineError error={reset.error ?? request.error} />
        <Button
          label="Change password"
          loading={reset.isPending}
          disabled={request.isPending}
          onPress={() => void submit()}
        />
        <Button
          label="Send a new code"
          variant="plain"
          loading={request.isPending}
          onPress={sendAgain}
        />
        <Button label="Use another email" variant="plain" onPress={onOtherEmail} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.xl, padding: space.lg },
  group: { gap: space.sm },
});
