import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText, Button, Card, Screen, shadow } from '@/components/ui';
import { useAccess } from '@/lib/access';
import { useAuth } from '@/lib/auth';
import { BILLING_TEST_MODE, configureBilling, loadPlanOptions, PlanOption, purchase, restore, TERMS_URL } from '@/lib/billing';
import { colors, radius, space } from '@/theme';

// Apple-compliant paywall: she can start the trial without registering (guideline 5.1.1).
// Saving her plan to an email is offered right after, and stays optional.
const STORE_ACCOUNT = Platform.OS === 'ios' ? 'Apple ID' : Platform.OS === 'android' ? 'Google Play' : 'app store';
const STORE_NAME = Platform.OS === 'ios' ? 'App Store' : Platform.OS === 'android' ? 'Google Play' : 'app store';

export default function Paywall() {
  const router = useRouter();
  const { session } = useAuth();
  const guest = !!session?.user.is_anonymous;
  const access = useAccess();
  const [options, setOptions] = useState<PlanOption[] | null>(null);
  const [period, setPeriod] = useState<'yearly' | 'monthly'>('yearly');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [testSheet, setTestSheet] = useState<null | ((ok: boolean) => void)>(null);

  useEffect(() => {
    if (!session) return;
    configureBilling(session.user.id)
      .then(loadPlanOptions)
      .then(setOptions)
      .catch((e) => setError(e?.message ?? 'Could not load prices'));
  }, [session]);

  const option = options?.find((o) => o.period === period) ?? options?.[0];
  const trialDays = option?.trialDays ?? 0;
  const thenText = option ? `${option.price} ${option.period === 'yearly' ? 'per year' : 'per month'}` : '';
  const next = () => router.replace(guest ? '/create-account' : '/workout');

  // Already a member (e.g. restored on another screen): straight in.
  useEffect(() => {
    if (access.status === 'active') router.replace(guest ? '/create-account' : '/workout');
  }, [access.status, guest, router]);

  /** The store said yes; wait until our server confirms it too (a few seconds at most). */
  const confirmWithServer = async (): Promise<boolean> => {
    for (let i = 0; i < 6; i++) {
      if ((await access.refresh({ sync: true })) === 'active') return true;
      await new Promise((r) => setTimeout(r, 2000));
    }
    return false;
  };
  const stillConfirming = `Your purchase went through, but we couldn’t confirm it with ${STORE_NAME} yet. Check your connection, then tap Restore purchases.`;

  /** Test mode stands in for Apple's sheet so the flow can be tried in Expo Go. */
  const confirmTest = () => new Promise<boolean>((resolve) => setTestSheet(() => resolve));
  const closeTest = (ok: boolean) => {
    testSheet?.(ok);
    setTestSheet(null);
  };

  const start = async () => {
    if (!option) return;
    setError(null);
    setNote(null);
    setBusy(true);
    try {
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
      if (res.test) {
        setNote('Test mode: nothing was bought, so the app stays locked. Testers can be given a pass instead.');
        return;
      }
      if (await confirmWithServer()) next();
      else setNote(stillConfirming);
    } finally {
      setBusy(false);
    }
  };

  const doRestore = async () => {
    setError(null);
    setNote(null);
    if (BILLING_TEST_MODE) {
      setNote(`Restoring purchases works in the ${STORE_NAME} version of the app.`);
      return;
    }
    try {
      if (await restore()) {
        if (await confirmWithServer()) next();
        else setNote(stillConfirming);
      } else setNote(`We couldn’t find a subscription on this ${Platform.OS === 'android' ? 'Google account' : 'Apple ID'}.`);
    } catch (e) {
      setError((e as { message?: string })?.message ?? 'Could not restore');
    }
  };

  return (
    <Screen
      footer={
        <>
          <Button label={trialDays ? `Start my ${trialDays}-day free trial` : 'Subscribe'} onPress={start} disabled={!option} loading={busy} />
          {option ? (
            <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center', marginTop: space.xs }}>
              {trialDays ? `Free for ${trialDays} days, then ${thenText}. ` : `${thenText}. `}
              Renews automatically until cancelled. Cancel anytime in your {STORE_ACCOUNT} settings at least 24 hours before the trial ends.
            </AppText>
          ) : null}
        </>
      }
    >
      <AppText variant="small" color={colors.salmonDeep} style={{ fontWeight: '700', letterSpacing: 0.6 }}>
        ALLBODY MEMBERSHIP
      </AppText>
      <AppText variant="title" accessibilityRole="header" style={{ marginBottom: space.md }}>
        Train with a plan that adapts to you
      </AppText>
      <Card tone="pink">
        {[
          'Your full plan, adjusted after every workout',
          'Gentler versions for sore joints, no floor work if you prefer',
          'Single and custom workouts, history, records and photos',
          'Lighter sessions on low-energy days',
        ].map((t) => (
          <View key={t} style={{ flexDirection: 'row', gap: space.sm, marginBottom: 6 }}>
            <AppText color={colors.salmonDeep} style={{ fontWeight: '800' }}>
              ✓
            </AppText>
            <AppText style={{ flex: 1 }}>{t}</AppText>
          </View>
        ))}
      </Card>

      {!options && !error ? <ActivityIndicator color={colors.salmonDeep} style={{ marginVertical: space.lg }} /> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel="Choose a plan" style={{ gap: space.sm, marginBottom: space.md }}>
        {(options ?? []).map((o) => {
          const on = o.period === period;
          return (
            <Pressable key={o.period} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setPeriod(o.period)} style={[styles.plan, on && styles.planOn]}>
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

      {access.status === 'error' ? (
        <Card tone="pink">
          <AppText color={colors.danger}>We couldn’t check your membership. Connect to the internet and try again.</AppText>
          <Button label="Try again" variant="quiet" onPress={() => access.refresh()} />
        </Card>
      ) : null}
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

      <View style={styles.links}>
        <Button label="Restore purchases" variant="quiet" onPress={doRestore} />
        <Button label="Terms of Use" variant="quiet" onPress={() => Linking.openURL(TERMS_URL)} />
        <Button label="Privacy Policy" variant="quiet" onPress={() => router.push('/privacy')} />
        {session && !guest ? <Button label="My account" variant="quiet" onPress={() => router.push('/prefs/account')} /> : null}
      </View>

      <Modal visible={!!testSheet} transparent animationType="slide" onRequestClose={() => closeTest(false)}>
        <Pressable style={styles.scrim} onPress={() => closeTest(false)} accessibilityLabel="Cancel" />
        <View style={[styles.sheet, shadow]}>
          <View style={styles.testTag}>
            <AppText style={{ fontSize: 12, lineHeight: 16, fontWeight: '800' }} color={colors.white}>
              TEST MODE · NO CHARGE
            </AppText>
          </View>
          <AppText variant="heading">Confirm subscription</AppText>
          <AppText color={colors.inkSoft} style={{ marginVertical: space.sm }}>
            Allbody Membership, {period === 'yearly' ? 'yearly' : 'monthly'}: {trialDays ? `${trialDays} days free, then ` : ''}
            {thenText}.
          </AppText>
          <AppText variant="small" color={colors.inkSoft} style={{ marginBottom: space.md }}>
            In the {STORE_NAME} version, the store’s own payment sheet appears here. Test builds can’t make real purchases.
          </AppText>
          <Button label="Confirm test purchase" onPress={() => closeTest(true)} />
          <Button label="Cancel" variant="quiet" onPress={() => closeTest(false)} />
        </View>
      </Modal>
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
    minHeight: 60,
  },
  planOn: { borderColor: colors.salmonDeep, backgroundColor: colors.pinkSoft },
  badge: { backgroundColor: colors.salmonDeep, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  radio: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.salmonDeep },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  scrim: { flex: 1, backgroundColor: 'rgba(59,37,34,0.35)' },
  sheet: { backgroundColor: colors.blush, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.lg, paddingBottom: space.xl },
  testTag: { alignSelf: 'flex-start', backgroundColor: colors.ink, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3, marginBottom: space.sm },
});
