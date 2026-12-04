import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { AppText, Button, Card, Screen, TextField } from '@/components/ui';
import { friendlyAuthError } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors, space } from '@/theme';

export default function SignIn() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(null);
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    setBusy(false);
    if (err) setError(friendlyAuthError(err.message));
    else router.replace('/'); // the gate decides: build a plan or go home
  };

  return (
    <Screen
      footer={
        <>
          <Button label="Sign in" onPress={submit} disabled={!email || password.length < 6} loading={busy} />
          <Button label="Back" variant="quiet" onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))} />
        </>
      }
    >
      <AppText variant="title" accessibilityRole="header" style={{ marginBottom: space.lg }}>
        Welcome back
      </AppText>
      <TextField label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      <TextField label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" />
      {error ? (
        <Card tone="pink">
          <AppText color={colors.danger}>{error}</AppText>
        </Card>
      ) : null}
    </Screen>
  );
}
