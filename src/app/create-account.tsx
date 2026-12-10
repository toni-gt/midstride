import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AgreeNote, TERMS_VERSION } from '@/components/AgreeBox';
import { SocialButtons } from '@/components/SocialButtons';
import { AppText, Button, Card, Screen, TextField } from '@/components/ui';
import { friendlyAuthError, PASSWORD_LABEL, passwordOk, useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { NAME_KEY, NEEDS_PASSWORD_KEY, PENDING_EMAIL_KEY, storeGet, storeSet } from '@/onboarding/store';
import { colors, space } from '@/theme';

// Guest (normal path): her plan is built and her trial has started. Saving the plan to her
// email is a required step: she types her email, we send a code, she types it here,
// and the plan becomes hers (then set-password). No Skip, so nobody loses a plan by accident.
// No guest account (only if guest accounts are switched off in Supabase): classic sign-up form.
export default function CreateAccount() {
  const { session } = useAuth();
  return session?.user.is_anonymous ? <SaveAccount userId={session.user.id} /> : <SignUp />;
}

function SaveAccount({ userId }: { userId: string }) {
  const router = useRouter();
  const [name, setName] = useState(() => storeGet(NAME_KEY) ?? '');
  const [email, setEmail] = useState(() => storeGet(PENDING_EMAIL_KEY) ?? '');
  const [step, setStep] = useState<'form' | 'code'>('form');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const cleanEmail = email.trim().toLowerCase();
  const emailOk = /\S+@\S+\.\S+/.test(cleanEmail);
  const canSubmit = name.trim().length > 0 && emailOk;

  const sendCode = async (again = false) => {
    setError(null);
    setNote(null);
    setBusy(true);
    storeSet(NAME_KEY, name.trim());
    try {
      const { error: pErr } = await supabase.from('profiles').update({ display_name: name.trim().slice(0, 60), terms_accepted_at: new Date().toISOString(), terms_version: TERMS_VERSION })
        .eq('id', userId);
      if (pErr) throw pErr;
      const { error: uErr } = await supabase.auth.updateUser({ email: cleanEmail, data: { display_name: name.trim() } });
      if (uErr) throw uErr;
      storeSet(PENDING_EMAIL_KEY, cleanEmail);
      setStep('code');
      if (again) setNote('We sent a new code. Use the newest email.');
    } catch (e) {
      setError(friendlyAuthError((e as { message?: string })?.message ?? String(e)));
    } finally {
      setBusy(false);
    }
  };

  // Saved with Apple or Google: the guest account is now hers, no code or password needed.
  const savedWithSocial = async (socialName: string | null) => {
    setError(null);
    const finalName = (name.trim() || socialName || '').slice(0, 60);
    if (finalName) storeSet(NAME_KEY, finalName);
    await supabase
      .from('profiles')
      .update({
        ...(finalName ? { display_name: finalName } : {}),
        terms_accepted_at: new Date().toISOString(),
        terms_version: TERMS_VERSION,
      })
      .eq('id', userId);
    storeSet(PENDING_EMAIL_KEY, null);
    router.replace('/');
  };

  const confirm = async () => {
    setError(null);
    setBusy(true);
    const { error: vErr } = await supabase.auth.verifyOtp({ email: cleanEmail, token: code.trim(), type: 'email_change' });
    setBusy(false);
    if (vErr) {
      setError(friendlyAuthError(vErr.message));
      return;
    }
    storeSet(PENDING_EMAIL_KEY, null);
    storeSet(NEEDS_PASSWORD_KEY, '1');
    router.replace('/set-password');
  };

  if (step === 'code') {
    return (
      <Screen
        footer={
          <>
            <Button label="Confirm my email" onPress={confirm} disabled={code.trim().length < 6} loading={busy} />
            <Button label="Use a different email" variant="quiet" onPress={() => setStep('form')} />
          </>
        }
      >
        <AppText variant="title" accessibilityRole="header">
          Check your email 📬
        </AppText>
        <AppText color={colors.inkSoft} style={{ marginTop: space.sm, marginBottom: space.lg }}>
          We sent a code to <AppText variant="bodyStrong">{cleanEmail}</AppText>. Type it below to save your plan.
        </AppText>
        <TextField
          label="Code from the email"
          value={code}
          onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 8))}
          placeholder="12345678"
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
        />
        <Button label="No email? Check spam, or send a new code" variant="quiet" onPress={() => sendCode(true)} disabled={busy} />
        {note ? (
          <Card tone="pink">
            <AppText>{note}</AppText>
          </Card>
        ) : null}
        {error ? (
          <Card tone="pink">
            <AppText color={colors.danger}>{error}</AppText>
          </Card>
        ) : null}
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <>
          <Button label="Save my plan" onPress={() => sendCode()} disabled={!canSubmit} loading={busy} />
          <AgreeNote />
        </>
      }
    >
      <AppText variant="title" accessibilityRole="header">
        Save your plan
      </AppText>
      <AppText color={colors.inkSoft} style={{ marginTop: space.sm, marginBottom: space.lg }}>
        Last step. Add your email so your plan, progress and membership are saved to you, and you can sign in on any phone.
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
      <View style={{ marginTop: space.md }}>
        <SocialButtons mode="link" divider="above" onDone={savedWithSocial} onError={setError} />
      </View>

      {error ? (
        <Card tone="pink">
          <AppText color={colors.danger}>{error}</AppText>
        </Card>
      ) : null}
      <View style={styles.links}>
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
      options: {
        data: { display_name: name.trim(), terms_accepted_at: new Date().toISOString(), terms_version: TERMS_VERSION },
        emailRedirectTo: Linking.createURL('/sign-in'),
      },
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
    <Screen
      footer={
        <>
          <Button label="Create my plan" onPress={submit} disabled={!canSubmit} loading={busy} />
          <AgreeNote />
        </>
      }
    >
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
