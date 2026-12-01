import { useRouter } from 'expo-router';
import { useState } from 'react';
import { AppText, Button, Card, Screen, TextField } from '@/components/ui';
import { friendlyAuthError, useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { NEEDS_PASSWORD_KEY, PLAN_CHOICE_KEY, storeGet, storeSet } from '@/onboarding/store';
import { colors, space } from '@/theme';

// Last step of saving a guest plan: her email is confirmed, now she picks a password
// so she can sign in on another phone.
export default function SetPassword() {
  const router = useRouter();
  const { session } = useAuth();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) {
      setError(friendlyAuthError(err.message));
      return;
    }
    storeSet(NEEDS_PASSWORD_KEY, null);
    router.replace(storeGet(PLAN_CHOICE_KEY) ? '/workout' : '/paywall');
    // (A guest who saved her account has already started her trial, so this is the app.)
  };

  return (
    <Screen footer={<Button label="Save password" onPress={submit} disabled={password.length < 8} loading={busy} />}>
      <AppText variant="title" accessibilityRole="header">
        Email confirmed
      </AppText>
      <AppText color={colors.inkSoft} style={{ marginTop: space.sm, marginBottom: space.lg }}>
        Choose a password for {session?.user.email ?? 'your account'}. You’ll use it to sign in on another phone.
      </AppText>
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
    </Screen>
  );
}
