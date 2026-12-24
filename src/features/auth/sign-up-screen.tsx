import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CheckRow, FieldError, PasswordField, TextField } from '@/components/fields';
import { Screen } from '@/components/screen';
import { InlineError } from '@/components/states';
import { checkSignUp, LIMITS } from '@/domain/validation';
import { useSignUp } from '@/queries/auth';
import { space } from '@/theme';

import { GoogleButton } from './google-button';

export function SignUpScreen() {
  const router = useRouter();
  const signUp = useSignUp();
  const emailInput = useRef<TextInputInstance>(null);
  const passwordInput = useRef<TextInputInstance>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [isAdult, setIsAdult] = useState(false);
  const [hasTried, setHasTried] = useState(false);

  const checked = checkSignUp({ email, password, isAdult });
  // Nobody is told off while they are still typing, and a fixed field is fine straight away.
  const errors = hasTried && !checked.ok ? checked.errors : {};

  const submit = () => {
    if (signUp.isPending) return;
    setHasTried(true);
    if (checked.ok) return signUp.mutate(checked.value);
    if (checked.errors.email) emailInput.current?.focus();
    else if (checked.errors.password) passwordInput.current?.focus();
  };

  if (signUp.data === 'confirm_email') {
    return (
      <Screen contentStyle={styles.content}>
        <View style={styles.group}>
          <AppText variant="title">Open the link in your email</AppText>
          <AppText>
            {`We sent it to ${signUp.variables?.email ?? email}, to check that the address is yours. After that you can log in.`}
          </AppText>
          <AppText tone="quiet">
            It can take a few minutes. If it isn&apos;t there, look in your spam folder.
          </AppText>
        </View>
        <View style={styles.group}>
          <Button label="Log in" onPress={() => router.replace('/log-in')} />
          <Button label="Use another email" variant="plain" onPress={() => signUp.reset()} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen contentStyle={styles.content}>
      <TextField
        ref={emailInput}
        label="Email"
        hint="Only you can see it."
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        inputMode="email"
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
        textContentType="username"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordInput.current?.focus()}
      />
      <PasswordField
        ref={passwordInput}
        label="Password"
        hint={`At least ${LIMITS.minPassword} characters.`}
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        isVisible={isPasswordVisible}
        onToggleVisible={() => setIsPasswordVisible(!isPasswordVisible)}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="done"
      />
      <View>
        <CheckRow
          label="I am 18 or older"
          checked={isAdult}
          onChange={setIsAdult}
          testID="is-adult"
        />
        <FieldError message={errors.isAdult} />
      </View>
      <View style={styles.group}>
        <InlineError error={signUp.error} />
        <Button label="Create account" loading={signUp.isPending} onPress={submit} />
        <GoogleButton />
        <Button
          label="I already have an account"
          variant="plain"
          onPress={() => router.replace('/log-in')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.xl, padding: space.lg },
  group: { gap: space.sm },
});
