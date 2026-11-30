import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Card, Screen, TextField } from '@/components/ui';
import { friendlyAuthError } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { NAME_KEY } from '@/onboarding/store';
import { colors, space } from '@/theme';

export default function CreateAccount() {
  const router = useRouter();
  const [name, setName] = useState(() => globalThis.localStorage?.getItem(NAME_KEY) ?? '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const emailOk = /\S+@\S+\.\S+/.test(email.trim());
  const canSubmit = name.trim().length > 0 && emailOk && password.length >= 8;

  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      globalThis.localStorage?.setItem(NAME_KEY, name.trim());
    } catch {}
    const { data, error: err } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: { data: { display_name: name.trim() } },
    });
    setBusy(false);
    if (err) {
      setError(friendlyAuthError(err.message));
      return;
    }
    // If email confirmation is on, there is no session yet.
    if (data.session) router.replace('/building');
    else router.replace({ pathname: '/check-email', params: { email: email.trim().toLowerCase() } });
  };

  return (
    <Screen footer={<Button label="Create my plan" onPress={submit} disabled={!canSubmit} loading={busy} />}>
      <AppText variant="title" accessibilityRole="header">
        Save your answers and build your plan
      </AppText>
      <AppText color={colors.inkSoft} style={{ marginTop: space.sm, marginBottom: space.lg }}>
        Your plan is ready to build. Create a free account so it is saved to you.
      </AppText>

      <TextField label="Your first name" value={name} onChangeText={setName} autoComplete="given-name" textContentType="givenName" maxLength={60} />
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        error={email.length > 3 && !emailOk ? 'Please check the email address' : undefined}
      />
      <TextField
        label="Password (at least 8 characters)"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
      />

      {error ? (
        <Card tone="pink">
          <AppText color={colors.danger}>{error}</AppText>
        </Card>
      ) : null}

      <View style={{ marginTop: space.sm }}>
        <AppText variant="small" color={colors.inkSoft}>
          Midstride is fitness coaching, not medical advice. Your health answers stay private and are never sold.
        </AppText>
      </View>
      <Button label="I already have an account" variant="quiet" onPress={() => router.push('/sign-in')} style={{ marginTop: space.md }} />
    </Screen>
  );
}
