import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AuthField } from '@/components/AuthField';
import { AuthLayout } from '@/components/AuthLayout';
import { AppText, Button, Card } from '@/components/ui';
import { friendlyAuthError, passwordOk } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors, radius, space } from '@/theme';

// Reset in the app, no browser: she asks for a code, we email it, she types it with a new password.
export default function ForgotPassword() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState(params.email ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const clean = email.trim().toLowerCase();
  const emailOk = /^\S+@\S+\.\S+$/.test(clean);

  const sendCode = async (again = false) => {
    setError(null);
    setNote(null);
    setBusy(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(clean);
    setBusy(false);
    if (err) {
      setError(friendlyAuthError(err.message));
      return;
    }
    setStep('code');
    if (again) setNote('We sent a new code. Use the newest email.');
  };

  const reset = async () => {
    setError(null);
    setBusy(true);
    const { error: vErr } = await supabase.auth.verifyOtp({ email: clean, token: code.trim(), type: 'recovery' });
    if (vErr) {
      setBusy(false);
      setError(friendlyAuthError(vErr.message));
      return;
    }
    const { error: uErr } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (uErr) {
      setError(friendlyAuthError(uErr.message));
      return;
    }
    router.replace('/'); // signed in with the new password
  };

  const back = () => (step === 'code' ? setStep('email') : router.canGoBack() ? router.back() : router.replace('/sign-in'));

  return (
    <AuthLayout
      photo={false}
      footer={
        <>
          {step === 'email' ? (
            <Button label="Send my code" caps onPress={() => sendCode()} disabled={!emailOk} loading={busy} />
          ) : (
            <Button
              label="Save new password"
              caps
              onPress={reset}
              disabled={code.trim().length < 6 || !passwordOk(password)}
              loading={busy}
            />
          )}
          <Button label={step === 'code' ? 'Use a different email' : 'Back to sign in'} variant="quiet" onPress={back} />
        </>
      }
    >
      <View style={styles.badge}>
        <AppText style={styles.badgeEmoji}>{step === 'email' ? '🔑' : '📬'}</AppText>
      </View>

      {step === 'email' ? (
        <>
          <AppText variant="display" accessibilityRole="header">
            Forgot your{'\n'}password?
          </AppText>
          <AppText color={colors.inkSoft} style={styles.lead}>
            It happens to the best of us. Enter your email and we’ll send you a code to set a new one.
          </AppText>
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
            onSubmitEditing={() => emailOk && sendCode()}
            returnKeyType="send"
          />
        </>
      ) : (
        <>
          <AppText variant="display" accessibilityRole="header">
            Check your{'\n'}email
          </AppText>
          <AppText color={colors.inkSoft} style={styles.lead}>
            If <AppText variant="bodyStrong">{clean}</AppText> has an Allbody+ account, we sent a code to it. Type it below with
            your new password.
          </AppText>
          <AuthField
            label="Code from the email"
            icon="keypad-outline"
            value={code}
            onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 8))}
            placeholder="12345678"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
          />
          <AuthField
            label="New password"
            icon="lock-closed-outline"
            password
            value={password}
            onChangeText={setPassword}
            placeholder="New password"
            autoComplete="new-password"
            textContentType="newPassword"
          />
          <AppText variant="small" color={colors.inkSoft} style={{ marginTop: -space.sm, marginBottom: space.md }}>
            8+ characters, with a letter and a number.
          </AppText>
          <View style={styles.noAccount}>
            <AppText variant="bodyStrong" style={{ marginBottom: 2 }}>
              No email after a few minutes?
            </AppText>
            <AppText variant="small" color={colors.inkSoft}>
              Check your spam folder. If you skipped “Save your plan” when you started, this email has no account yet, so no code
              can be sent. Open Allbody+ on the phone you started on and go to Settings, Account, Save my plan to an email.
            </AppText>
          </View>
          <Pressable accessibilityRole="button" onPress={() => sendCode(true)} hitSlop={8} style={styles.resend}>
            <AppText color={colors.inkSoft}>
              Wrong email or need another code? <AppText variant="bodyStrong" color={colors.salmonDeep}>Send a new code</AppText>
            </AppText>
          </Pressable>
        </>
      )}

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
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  badge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.pinkSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: space.lg,
    marginBottom: space.lg,
  },
  badgeEmoji: { fontSize: 30, lineHeight: 38 },
  lead: { marginTop: space.xs, marginBottom: space.lg },
  resend: { marginBottom: space.lg },
  noAccount: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, marginBottom: space.md },
});
