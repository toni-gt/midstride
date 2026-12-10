import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AuthField } from '@/components/AuthField';
import { AuthLayout } from '@/components/AuthLayout';
import { SocialButtons } from '@/components/SocialButtons';
import { AppText, Button, Card } from '@/components/ui';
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
    <AuthLayout
      footer={
        <>
          <Button label="Sign in" caps onPress={submit} disabled={!email || password.length < 6} loading={busy} />
          <View style={styles.newRow}>
            <AppText color={colors.inkSoft}>New here? </AppText>
            <Pressable accessibilityRole="link" onPress={() => router.replace('/welcome')} hitSlop={8}>
              <AppText variant="bodyStrong" color={colors.salmonDeep}>
                Start your plan
              </AppText>
            </Pressable>
          </View>
        </>
      }
    >
      <AppText variant="display" accessibilityRole="header">
        Welcome back,{'\n'}gorgeous.
      </AppText>
      <AppText color={colors.inkSoft} style={{ marginTop: space.xs, marginBottom: space.lg }}>
        Your plan, your streak and your circle are right where you left them.
      </AppText>

      <View style={{ marginBottom: space.md }}>
        <SocialButtons mode="signin" onDone={() => router.replace('/')} onError={setError} />
      </View>

      <AuthField
        label="Email"
        icon="mail-outline"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
      />
      <AuthField
        label="Password"
        icon="lock-closed-outline"
        password
        value={password}
        onChangeText={setPassword}
        placeholder="Your password"
        autoComplete="current-password"
        textContentType="password"
        onSubmitEditing={submit}
        returnKeyType="go"
      />
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push(`/forgot-password?email=${encodeURIComponent(email.trim())}` as Href)}
        hitSlop={8}
        style={styles.forgot}
      >
        <AppText variant="bodyStrong" color={colors.salmonDeep}>
          Forgot password?
        </AppText>
      </Pressable>

      {error ? (
        <Card tone="pink">
          <AppText color={colors.danger}>{error}</AppText>
        </Card>
      ) : null}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  forgot: { alignSelf: 'flex-end', marginTop: -space.xs, marginBottom: space.lg },
  newRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: space.sm },
});
