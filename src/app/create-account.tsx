import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Button, Card, Screen, TextField } from '@/components/ui';
import { friendlyAuthError, PASSWORD_LABEL, passwordOk, useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { NAME_KEY, PENDING_EMAIL_KEY, storeGet, storeSet } from '@/onboarding/store';
import { colors, space } from '@/theme';

// Guest (normal path): her trial has started. Saving to an email is encouraged but optional
// (Apple guideline 5.1.1): she can skip and keep training as a guest. Confirming the email
// makes the account hers (check-email → set-password).
// No guest account (only if guest accounts are switched off in Supabase): classic sign-up form.
export default function CreateAccount() {
  const { session } = useAuth();
  return session?.user.is_anonymous ? <SaveAccount userId={session.user.id} /> : <SignUp />;
}

function SaveAccount({ userId }: { userId: string }) {
  const router = useRouter();
  const [name, setName] = useState(() => storeGet(NAME_KEY) ?? '');
  const [email, setEmail] = useState(() => storeGet(PENDING_EMAIL_KEY) ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanEmail = email.trim().toLowerCase();
  const emailOk = /\S+@\S+\.\S+/.test(cleanEmail);
  const canSubmit = name.trim().length > 0 && emailOk;

  const submit = async () => {
    setError(null);
    setBusy(true);
    storeSet(NAME_KEY, name.trim());
    try {
      const { error: pErr } = await supabase.from('profiles').update({ display_name: name.trim().slice(0, 60) }).eq('id', userId);
      if (pErr) throw pErr;
      if (storeGet(PENDING_EMAIL_KEY) !== cleanEmail) {
        const { error: uErr } = await supabase.auth.updateUser(
          { email: cleanEmail, data: { display_name: name.trim() } },
          { emailRedirectTo: Linking.createURL('/check-email') },
        );
        if (uErr) throw uErr;
        storeSet(PENDING_EMAIL_KEY, cleanEmail);
      }
      router.replace({ pathname: '/check-email', params: { email: cleanEmail, mode: 'link' } });
    } catch (e) {
      setError(friendlyAuthError((e as { message?: string })?.message ?? String(e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      footer={
        <>
          <Button label="Save my plan" onPress={submit} disabled={!canSubmit} loading={busy} />
          <Button label="Skip for now" variant="quiet" onPress={() => router.replace('/workout')} />
        </>
      }
    >
      <AppText variant="title" accessibilityRole="header">
        Save your plan
      </AppText>
      <AppText color={colors.inkSoft} style={{ marginTop: space.sm, marginBottom: space.lg }}>
        Add your email to keep your plan and progress safe if you change phones. We’ll send a link to confirm it’s you. You can also do this later in
        Settings.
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

      {error ? (
        <Card tone="pink">
          <AppText color={colors.danger}>{error}</AppText>
        </Card>
      ) : null}
      <Card tone="pink">
        <AppText variant="small">
          Without an email, your plan stays on this phone only. If you delete the app or change phones, it can’t be recovered.
        </AppText>
      </Card>
      <View style={styles.links}>
        <Button label="Privacy Policy" variant="quiet" onPress={() => router.push('/privacy')} />
        <Button label="I already have an account" variant="quiet" onPress={() => router.push('/sign-in')} />
      </View>
    </Screen>
  );
}

// ---------- Fallback when guest accounts are off ----------

function SignUp() {
  const router = useRouter();
  const [name, setName] = useState(() => storeGet(NAME_KEY) ?? '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const cleanEmail = email.trim().toLowerCase();
  const emailOk = /\S+@\S+\.\S+/.test(cleanEmail);
  const canSubmit = name.trim().length > 0 && emailOk && passwordOk(password);

  const submit = async () => {
    setError(null);
    setBusy(true);
    storeSet(NAME_KEY, name.trim());
    const { data, error: err } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: { data: { display_name: name.trim() }, emailRedirectTo: Linking.createURL('/sign-in') },
    });
    setBusy(false);
    if (err) {
      setError(friendlyAuthError(err.message));
      return;
    }
    if (data.session) router.replace('/building');
    else router.replace({ pathname: '/check-email', params: { email: cleanEmail, mode: 'signup' } });
  };

  return (
    <Screen footer={<Button label="Create my plan" onPress={submit} disabled={!canSubmit} loading={busy} />}>
      <AppText variant="title" accessibilityRole="header">
        Save your answers and build your plan
      </AppText>
      <AppText color={colors.inkSoft} style={{ marginTop: space.sm, marginBottom: space.lg }}>
        Create a free account so your plan is saved to you.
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
      <TextField label={PASSWORD_LABEL} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
      {error ? (
        <Card tone="pink">
          <AppText color={colors.danger}>{error}</AppText>
        </Card>
      ) : null}
      <Button label="I already have an account" variant="quiet" onPress={() => router.push('/sign-in')} style={{ marginTop: space.md }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: space.md },
});
