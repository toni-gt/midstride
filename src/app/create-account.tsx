import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';
import { AppText, Button, Card, Screen, shadow, TextField } from '@/components/ui';
import { friendlyAuthError, useAuth } from '@/lib/auth';
import { BILLING_TEST_MODE, configureBilling, loadPlanOptions, PlanOption, PRIVACY_URL, purchase, restore, TERMS_URL } from '@/lib/billing';
import { supabase } from '@/lib/supabase';
import { NAME_KEY, PENDING_EMAIL_KEY, PLAN_CHOICE_KEY, storeGet, storeSet } from '@/onboarding/store';
import { colors, radius, space } from '@/theme';

// Guest (normal path): she has seen her plan. One screen collects her plan choice, name and email.
// Tapping the button checks the email is free, opens Apple's payment sheet for the free trial,
// then sends the confirmation link (check-email → set-password → app).
// No guest account (only if guest accounts are switched off in Supabase): classic sign-up form.
export default function CreateAccount() {
  const { session } = useAuth();
  return session?.user.is_anonymous ? <StartTrial userId={session.user.id} /> : <SignUp />;
}

function StartTrial({ userId }: { userId: string }) {
  const router = useRouter();
  const [options, setOptions] = useState<PlanOption[] | null>(null);
  const [period, setPeriod] = useState<'yearly' | 'monthly'>('yearly');
  const [name, setName] = useState(() => storeGet(NAME_KEY) ?? '');
  const [email, setEmail] = useState(() => storeGet(PENDING_EMAIL_KEY) ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [testSheet, setTestSheet] = useState<null | ((ok: boolean) => void)>(null);

  useEffect(() => {
    configureBilling(userId)
      .then(loadPlanOptions)
      .then(setOptions)
      .catch((e) => setError(e?.message ?? 'Could not load prices'));
  }, [userId]);

  const cleanEmail = email.trim().toLowerCase();
  const emailOk = /\S+@\S+\.\S+/.test(cleanEmail);
  const option = options?.find((o) => o.period === period) ?? options?.[0];
  const canSubmit = !!option && name.trim().length > 0 && emailOk;

  /** Test mode stands in for Apple's sheet so the flow can be tried in Expo Go. */
  const confirmTest = () => new Promise<boolean>((resolve) => setTestSheet(() => resolve));

  const submit = async () => {
    if (!option) return;
    setError(null);
    setNote(null);
    setBusy(true);
    storeSet(NAME_KEY, name.trim());
    try {
      // 1. Save her name and claim the email first, so an email already in use is caught before any charge.
      if (storeGet(PENDING_EMAIL_KEY) !== cleanEmail) {
        const { error: pErr } = await supabase.from('profiles').update({ display_name: name.trim().slice(0, 60) }).eq('id', userId);
        if (pErr) throw pErr;
        const { error: uErr } = await supabase.auth.updateUser(
          { email: cleanEmail, data: { display_name: name.trim() } },
          { emailRedirectTo: Linking.createURL('/check-email') },
        );
        if (uErr) throw uErr;
        storeSet(PENDING_EMAIL_KEY, cleanEmail);
      }

      // 2. Payment: Apple's sheet (or the test confirmation).
      if (BILLING_TEST_MODE && !(await confirmTest())) {
        setNote('No charge was made. Start your trial whenever you’re ready.');
        return;
      }
      const res = await purchase(option);
      if (!res.ok) {
        if (res.cancelled) setNote('No charge was made. Start your trial whenever you’re ready.');
        else setError(res.message ?? 'The purchase did not go through.');
        return;
      }
      storeSet(PLAN_CHOICE_KEY, JSON.stringify({ choice: 'trial', period, test: res.test, at: new Date().toISOString() }));

      // 3. Confirm the email (required before using the app).
      router.replace({ pathname: '/check-email', params: { email: cleanEmail, mode: 'link' } });
    } catch (e) {
      setError(friendlyAuthError((e as { message?: string })?.message ?? String(e)));
    } finally {
      setBusy(false);
    }
  };

  const doRestore = async () => {
    setError(null);
    setNote(null);
    if (BILLING_TEST_MODE) {
      setNote('Restoring purchases works in the App Store version of the app.');
      return;
    }
    try {
      const ok = await restore();
      setNote(ok ? 'Your subscription is restored. Add your email below to finish.' : 'We couldn’t find a subscription on this Apple ID.');
      if (ok) storeSet(PLAN_CHOICE_KEY, JSON.stringify({ choice: 'restored', at: new Date().toISOString() }));
    } catch (e) {
      setError((e as { message?: string })?.message ?? 'Could not restore');
    }
  };

  const trialDays = option?.trialDays ?? 0;
  const thenText = option ? `${option.price} ${option.period === 'yearly' ? 'per year' : 'per month'}` : '';

  return (
    <Screen
      footer={
        <>
          <Button
            label={trialDays ? `Start my ${trialDays}-day free trial` : 'Subscribe'}
            onPress={submit}
            disabled={!canSubmit}
            loading={busy}
          />
          {option ? (
            <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center', marginTop: space.xs }}>
              {trialDays ? `Free for ${trialDays} days, then ${thenText}. ` : `${thenText}. `}
              Cancel anytime in your Apple ID settings.
            </AppText>
          ) : null}
        </>
      }
    >
      <AppText variant="title" accessibilityRole="header">
        Start your free trial
      </AppText>
      <AppText color={colors.inkSoft} style={{ marginTop: space.sm, marginBottom: space.lg }}>
        Choose your plan and add your email so your plan and progress are saved. We’ll send a link to confirm it’s you.
      </AppText>

      {!options && !error ? <ActivityIndicator color={colors.salmonDeep} style={{ marginBottom: space.lg }} /> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel="Choose a plan" style={{ gap: space.sm, marginBottom: space.lg }}>
        {(options ?? []).map((o) => {
          const on = o.period === period;
          return (
            <Pressable
              key={o.period}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => setPeriod(o.period)}
              style={[styles.plan, on && styles.planOn]}
            >
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <AppText variant="bodyStrong">{o.period === 'yearly' ? 'Yearly' : 'Monthly'}</AppText>
                  {o.period === 'yearly' ? (
                    <View style={styles.badge}>
                      <AppText style={{ fontSize: 12, lineHeight: 16, fontWeight: '700' }} color={colors.white}>
                        BEST VALUE
                      </AppText>
                    </View>
                  ) : null}
                </View>
                <AppText variant="small" color={colors.inkSoft}>
                  {o.trialDays ? `${o.trialDays} days free, then ` : ''}
                  {o.price} / {o.period === 'yearly' ? 'year' : 'month'}
                  {o.perMonth ? ` (${o.perMonth} / month)` : ''}
                </AppText>
              </View>
              <View style={[styles.radio, on && { borderColor: colors.salmonDeep }]}>{on ? <View style={styles.radioDot} /> : null}</View>
            </Pressable>
          );
        })}
      </View>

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
      {note ? (
        <AppText color={colors.inkSoft} style={{ marginBottom: space.md }} accessibilityLiveRegion="polite">
          {note}
        </AppText>
      ) : null}

      <AppText variant="small" color={colors.inkSoft}>
        Payment is taken by Apple when the trial ends. Midstride is fitness coaching, not medical advice. Your health answers stay private and are
        never sold.
      </AppText>
      <View style={styles.links}>
        <Button label="Restore purchases" variant="quiet" onPress={doRestore} />
        <Button label="Terms of Use" variant="quiet" onPress={() => Linking.openURL(TERMS_URL)} />
        {PRIVACY_URL ? <Button label="Privacy Policy" variant="quiet" onPress={() => Linking.openURL(PRIVACY_URL!)} /> : null}
        <Button label="I already have an account" variant="quiet" onPress={() => router.push('/sign-in')} />
      </View>

      <Modal visible={!!testSheet} transparent animationType="slide" onRequestClose={() => { testSheet?.(false); setTestSheet(null); }}>
        <Pressable style={styles.scrim} onPress={() => { testSheet?.(false); setTestSheet(null); }} accessibilityLabel="Cancel" />
        <View style={[styles.sheet, shadow]}>
          <View style={styles.testTag}>
            <AppText style={{ fontSize: 12, lineHeight: 16, fontWeight: '800' }} color={colors.white}>
              TEST MODE · NO CHARGE
            </AppText>
          </View>
          <AppText variant="heading">Confirm subscription</AppText>
          <AppText color={colors.inkSoft} style={{ marginVertical: space.sm }}>
            Midstride {period === 'yearly' ? 'Yearly' : 'Monthly'}: {trialDays ? `${trialDays} days free, then ` : ''}
            {thenText}.
          </AppText>
          <AppText variant="small" color={colors.inkSoft} style={{ marginBottom: space.md }}>
            In the App Store version, Apple’s payment sheet appears here and asks for Face ID. Expo Go can’t make real purchases.
          </AppText>
          <Button label="Confirm test purchase" onPress={() => { testSheet?.(true); setTestSheet(null); }} />
          <Button label="Cancel" variant="quiet" onPress={() => { testSheet?.(false); setTestSheet(null); }} />
        </View>
      </Modal>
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
  const canSubmit = name.trim().length > 0 && emailOk && password.length >= 8;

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
      <TextField label="Password (at least 8 characters)" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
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
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.border,
    padding: space.md,
    minHeight: 72,
  },
  planOn: { borderColor: colors.salmonDeep, backgroundColor: colors.pinkSoft },
  badge: { backgroundColor: colors.salmonDeep, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  radio: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.salmonDeep },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: space.md },
  scrim: { flex: 1, backgroundColor: 'rgba(59,37,34,0.35)' },
  sheet: { backgroundColor: colors.blush, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.lg, paddingBottom: space.xl },
  testTag: { alignSelf: 'flex-start', backgroundColor: colors.ink, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3, marginBottom: space.sm },
});
