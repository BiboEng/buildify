import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { PasswordField, TextField } from '@/components/fields';
import { Screen } from '@/components/screen';
import { InlineError } from '@/components/states';
import { checkLogIn, type Credentials } from '@/domain/validation';
import { demoAccount, useLogIn } from '@/queries/auth';
import { colors, space } from '@/theme';

import { GoogleButton } from './google-button';

export function LogInScreen() {
  const router = useRouter();
  const logIn = useLogIn();
  const emailInput = useRef<TextInputInstance>(null);
  const passwordInput = useRef<TextInputInstance>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [hasTried, setHasTried] = useState(false);

  const checked = checkLogIn({ email, password });
  const errors = hasTried && !checked.ok ? checked.errors : {};
  const isDemoLogIn = logIn.isPending && logIn.variables === demoAccount;

  const submit = () => {
    if (logIn.isPending) return;
    setHasTried(true);
    if (checked.ok) return logIn.mutate(checked.value);
    if (checked.errors.email) emailInput.current?.focus();
    else passwordInput.current?.focus();
  };

  return (
    <Screen>
      <View style={styles.form}>
        <TextField
          ref={emailInput}
          label="Email"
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
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          isVisible={isPasswordVisible}
          onToggleVisible={() => setIsPasswordVisible(!isPasswordVisible)}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        <Button
          label="Forgot your password?"
          variant="plain"
          onPress={() => router.push({ pathname: '/forgot-password', params: { email } })}
          style={styles.forgot}
        />
        <View style={styles.actions}>
          <InlineError error={logIn.error} />
          <Button
            label="Log in"
            loading={logIn.isPending && !isDemoLogIn}
            disabled={isDemoLogIn}
            onPress={submit}
          />
          <GoogleButton />
          <Button
            label="Create an account"
            variant="plain"
            onPress={() => router.replace('/sign-up')}
          />
        </View>
      </View>
      {demoAccount ? (
        <DemoAccount
          account={demoAccount}
          isLoading={isDemoLogIn}
          isDisabled={logIn.isPending && !isDemoLogIn}
          onUse={(account) => logIn.mutate(account)}
        />
      ) : null}
    </Screen>
  );
}

interface DemoAccountProps {
  account: Credentials;
  isLoading: boolean;
  isDisabled: boolean;
  onUse: (account: Credentials) => void;
}

/** Only in demo mode, where everything stays in memory. */
function DemoAccount({ account, isLoading, isDisabled, onUse }: DemoAccountProps) {
  return (
    <View style={styles.demo}>
      <AppText variant="heading">This is the demo</AppText>
      <AppText tone="quiet">
        Look around as Robin, who already has a project, a teammate and a few chats. Everyone in
        here is made up, and nothing is kept once you close the app.
      </AppText>
      <Button
        label="Log in as Robin"
        variant="secondary"
        loading={isLoading}
        disabled={isDisabled}
        onPress={() => onUse(account)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.xl, padding: space.lg },
  forgot: { alignSelf: 'flex-start', marginLeft: -space.lg, marginVertical: -space.md },
  actions: { gap: space.sm },
  demo: {
    gap: space.md,
    padding: space.lg,
    paddingTop: space.xl,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
});
