import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Card, Screen, TextField } from '@/components/ui';
import { friendlyAuthError, useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { NAME_KEY, PENDING_EMAIL_KEY, storeGet, storeSet } from '@/onboarding/store';
import { colors, space } from '@/theme';

// Two ways in:
// - Guest (normal path): she has already seen her plan. We ask her name and email and send a
//   confirmation link. The account only becomes hers once she confirms (check-email → set-password).
// - No account yet (only if guest accounts are switched off in Supabase): classic sign-up.
export default function CreateAccount() {
  const router = useRouter();
  const { session } = useAuth();
  const guest = !!session?.user.is_anonymous;
  const [name, setName] = useState(() => storeGet(NAME_KEY) ?? '');
  const [email, setEmail] = useState(() => storeGet(PENDING_EMAIL_KEY) ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const cleanEmail = email.trim().toLowerCase();
  const emailOk = /\S+@\S+\.\S+/.test(cleanEmail);
  const canSubmit = name.trim().length > 0 && emailOk && (guest || password.length >= 8);

  const submit = async () => {
    setError(null);
    setBusy(true);
    storeSet(NAME_KEY, name.trim());
    try {
      if (guest && session) {
        const { error: pErr } = await supabase.from('profiles').update({ display_name: name.trim().slice(0, 60) }).eq('id', session.user.id);
        if (pErr) throw pErr;
        // Sends a confirmation link. Opening it confirms the address; the app checks when she returns.
        const { error: uErr } = await supabase.auth.updateUser(
          { email: cleanEmail, data: { display_name: name.trim() } },
          { emailRedirectTo: Linking.createURL('/check-email') },
        );
        if (uErr) throw uErr;
        storeSet(PENDING_EMAIL_KEY, cleanEmail);
        router.replace({ pathname: '/check-email', params: { email: cleanEmail, mode: 'link' } });
        return;
      }
      const { data, error: err } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: { data: { display_name: name.trim() }, emailRedirectTo: Linking.createURL('/sign-in') },
      });
      if (err) throw err;
      if (data.session) router.replace('/building');
      else router.replace({ pathname: '/check-email', params: { email: cleanEmail, mode: 'signup' } });
    } catch (e) {
      setError(friendlyAuthError((e as { message?: string })?.message ?? String(e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen footer={<Button label={guest ? 'Save my plan' : 'Create my plan'} onPress={submit} disabled={!canSubmit} loading={busy} />}>
      <AppText variant="title" accessibilityRole="header">
        {guest ? 'Save your plan' : 'Save your answers and build your plan'}
      </AppText>
      <AppText color={colors.inkSoft} style={{ marginTop: space.sm, marginBottom: space.lg }}>
        {guest
          ? 'Add your email so your plan and progress are kept safe. We’ll send a link to confirm it’s you.'
          : 'Create a free account so your plan is saved to you.'}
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
      {!guest ? (
        <TextField
          label="Password (at least 8 characters)"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
        />
      ) : null}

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
      <Button
        label="I already have an account"
        variant="quiet"
        onPress={() => router.push('/sign-in')}
        style={{ marginTop: space.md }}
      />
    </Screen>
  );
}
