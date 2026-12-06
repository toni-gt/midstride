import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText, Button, Card, shadow, withBrand } from '@/components/ui';
import { useAccess } from '@/lib/access';
import { useAuth } from '@/lib/auth';
import { loadPlanOverview, type PlanOverview } from '@/lib/plan';
import { loadProfile, type ProfileSummary } from '@/lib/profile';
import { minutesLabel } from '@/lib/time';
import { BILLING_TEST_MODE, configureBilling, PLAN_NAMES, loadPlanOptions, PlanOption, purchase, restore, yearlySavingPct } from '@/lib/billing';
import { ensureNotificationPermission, TRIAL_REMINDER_DAYS } from '@/lib/reminders';
import { colors, radius, space, type } from '@/theme';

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
  // The headline talks about the trial whichever plan is selected; the button and fine print follow the selection.
  const yearlyTrial = options?.find((o) => o.period === 'yearly')?.trialDays ?? 0;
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
      if (await confirmWithServer()) {
        // The trial timeline promises a reminder before it ends: ask now, right when it makes sense.
        if (trialDays) await ensureNotificationPermission().catch(() => false);
        next();
      } else setNote(stillConfirming);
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

  const saving = options ? yearlySavingPct(options) : null;
  const ctaLabel = trialDays ? 'Start for free today' : 'Join Allbody+ today';

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView bounces={false} contentContainerStyle={{ paddingBottom: space.lg }}>
        <View style={styles.body}>
          <View style={styles.hearts} accessible accessibilityLabel="Made for plus-size women">
            <View style={{ flexDirection: 'row', gap: 3 }}>
              {[0, 1, 2, 3, 4].map((i) => (
                <MaterialCommunityIcons key={i} name="heart" size={18} color={colors.salmonDeep} />
              ))}
            </View>
            <AppText variant="small" color={colors.inkSoft} style={{ fontWeight: '600' }}>
              Made for plus-size women
            </AppText>
          </View>
          <AppText
            variant="display"
            accessibilityRole="header"
            accessibilityLabel={yearlyTrial ? 'Try Allbody+ free' : 'Join Allbody+'}
            style={{ textAlign: 'center', marginBottom: space.md }}
          >
            {withBrand(yearlyTrial ? 'Try Allbody+ free' : 'Join Allbody+', type.display.fontSize)}
          </AppText>

          <PlanReady />

          {/* What she gets free (her plan, to look at) against everything Allbody+ unlocks */}
          <View style={styles.table}>
            <View pointerEvents="none" style={styles.plusColumn} />
            <View style={[styles.tRow, { borderTopWidth: 0, paddingVertical: space.sm }]}>
              <View style={{ flex: 1 }} />
              <View style={styles.tCell}>
                <AppText variant="small" color={colors.inkSoft} style={{ fontWeight: '700' }}>
                  Free
                </AppText>
              </View>
              <View style={styles.tCell}>
                <View style={styles.plusPill}>
                  <AppText style={styles.plusPillText} color={colors.white} accessibilityLabel="Allbody+">
                    ALLBODY+
                  </AppText>
                </View>
              </View>
            </View>
            {COMPARE.map((row) => (
              <View
                key={row.label}
                style={styles.tRow}
                accessible
                accessibilityLabel={`${row.label}: ${row.free ? 'free' : 'not included free'}, included with Allbody+`}
              >
                <AppText style={{ flex: 1, paddingRight: space.sm }} color={colors.ink}>
                  {row.label}
                </AppText>
                <View style={styles.tCell}>
                  {row.free ? (
                    <MaterialCommunityIcons name="check-circle" size={22} color={colors.inkSoft} />
                  ) : (
                    <MaterialCommunityIcons name="lock-outline" size={20} color={colors.inkSoft} style={{ opacity: 0.45 }} />
                  )}
                </View>
                <View style={styles.tCell}>
                  <MaterialCommunityIcons name="check-circle" size={22} color={colors.salmonDeep} />
                </View>
              </View>
            ))}
          </View>

          {!options && !error ? <ActivityIndicator color={colors.salmonDeep} style={{ marginVertical: space.lg }} /> : null}
          <View accessibilityRole="radiogroup" accessibilityLabel="Choose a plan" style={{ gap: space.md, marginBottom: space.xl }}>
            {(options ?? []).map((o) => {
              const on = o.period === period;
              const yearly = o.period === 'yearly';
              return (
                <Pressable
                  key={o.period}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${PLAN_NAMES[o.period]}, ${yearly ? 'yearly' : 'monthly'}${yearly && saving ? `, save ${saving} percent` : ''}`}
                  onPress={() => setPeriod(o.period)}
                  style={[styles.plan, on && styles.planOn]}
                >
                  {yearly && saving ? (
                    <View style={styles.badge}>
                      <AppText style={styles.badgeText} color={colors.white}>
                        SAVE {saving}%
                      </AppText>
                    </View>
                  ) : null}
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong">{PLAN_NAMES[o.period]}</AppText>
                    <AppText variant="small" color={colors.inkSoft}>
                      {yearly ? 'Yearly' : 'Monthly'} · {o.trialDays ? `${o.trialDays} days free, then ` : ''}
                      {o.price}/{yearly ? 'yr' : 'mo'}
                    </AppText>
                  </View>
                  {yearly && o.perMonth ? (
                    <AppText variant="small" style={{ fontWeight: '700' }} color={on ? colors.salmonDeep : colors.inkSoft}>
                      {o.perMonth}/mo
                    </AppText>
                  ) : null}
                  <View style={[styles.radio, on && { borderColor: colors.salmonDeep }]}>{on ? <View style={styles.radioDot} /> : null}</View>
                </Pressable>
              );
            })}
          </View>

          {trialDays ? (
            <View style={{ marginBottom: space.lg }}>
              <AppText variant="heading" style={{ marginBottom: space.md }}>
                How your free trial works
              </AppText>
              {[
                { icon: 'lock-open-variant-outline' as const, when: 'Today', what: 'Full access to your plan and every workout.' },
                {
                  icon: 'bell-ring-outline' as const,
                  when: `Day ${trialDays - TRIAL_REMINDER_DAYS}`,
                  what: 'We send you a reminder that your trial ends soon.',
                },
                { icon: 'star-outline' as const, when: `Day ${trialDays}`, what: `Your membership starts at ${thenText}. Cancel anytime before.` },
              ].map((step, i, all) => (
                <View key={step.when} style={styles.step}>
                  <View style={{ alignItems: 'center' }}>
                    <View style={[styles.stepDot, i === 0 && { backgroundColor: colors.salmonDeep }]}>
                      <MaterialCommunityIcons name={step.icon} size={18} color={i === 0 ? colors.white : colors.salmonDeep} />
                    </View>
                    {i < all.length - 1 ? <View style={styles.stepLine} /> : null}
                  </View>
                  <View style={{ flex: 1, paddingBottom: space.md }}>
                    <AppText variant="bodyStrong">{step.when}</AppText>
                    <AppText variant="small" color={colors.inkSoft}>
                      {step.what}
                    </AppText>
                  </View>
                </View>
              ))}
            </View>
          ) : null}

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

          {option ? (
            <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center', marginBottom: space.sm }}>
              {trialDays ? `Free for ${trialDays} days, then ${thenText}. ` : `${thenText}. `}
              Renews automatically until cancelled. Cancel anytime in your {STORE_ACCOUNT} settings at least 24 hours before the
              {trialDays ? ' trial ends' : ' renewal date'}. Payments are non-refundable; after cancelling you keep access until the end of
              the period you paid for.
            </AppText>
          ) : null}
          <View style={styles.links}>
            <Button label="Restore purchases" variant="quiet" onPress={doRestore} />
            <Button label="Terms of Use" variant="quiet" onPress={() => router.push('/terms')} />
            <Button label="Privacy Policy" variant="quiet" onPress={() => router.push('/privacy')} />
            {session && !guest ? <Button label="My account" variant="quiet" onPress={() => router.push('/prefs/account')} /> : null}
          </View>
        </View>
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={[styles.footer, shadow]}>
        <View style={styles.commit}>
          <MaterialCommunityIcons name="shield-check-outline" size={18} color={colors.success} />
          <AppText variant="small" color={colors.ink} style={{ fontWeight: '700' }}>
            {trialDays ? 'No commitment during your free trial. Cancel anytime.' : 'No commitment. Cancel anytime.'}
          </AppText>
        </View>
        <Button label={ctaLabel} onPress={start} disabled={!option} loading={busy} chevron caps />
        {option ? (
          <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center' }}>
            {trialDays ? `No charge today, then ${thenText}` : `Billed ${thenText}`}
          </AppText>
        ) : null}
      </SafeAreaView>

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
            {PLAN_NAMES[period]} ({period === 'yearly' ? 'yearly' : 'monthly'}): {trialDays ? `${trialDays} days free, then ` : ''}
            {thenText}.
          </AppText>
          <AppText variant="small" color={colors.inkSoft} style={{ marginBottom: space.md }}>
            In the {STORE_NAME} version, the store’s own payment sheet appears here. Test builds can’t make real purchases.
          </AppText>
          <Button label="Confirm test purchase" onPress={() => closeTest(true)} />
          <Button label="Cancel" variant="quiet" onPress={() => closeTest(false)} />
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// Free = what she has without subscribing: her plan to look at. Everything else needs Allbody+
// (the server enforces the same split).
const COMPARE: { label: string; free: boolean }[] = [
  { label: 'Your 90-day plan', free: true },
  { label: 'Start and log workouts', free: false },
  { label: 'Weights that adjust after every workout', free: false },
  { label: 'Joint-friendly swaps, no floor work', free: false },
  { label: 'Progress, records and photos', free: false },
];

/** "Your plan is ready": the plan she just built, in one card, with a link to see all of it. */
function PlanReady() {
  const router = useRouter();
  const [overview, setOverview] = useState<PlanOverview | null>(null);
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  useEffect(() => {
    Promise.all([loadPlanOverview(), loadProfile()])
      .then(([o, p]) => {
        setOverview(o);
        setProfile(p);
      })
      .catch(() => {});
  }, []);
  if (!overview) return null;
  const { plan, workouts } = overview;
  const name = profile?.display_name ? `${profile.display_name}, your` : 'Your';
  const length = plan.weeks === 13 ? '90-day' : `${plan.weeks}-week`;
  return (
    <View style={styles.ready}>
      <View style={styles.readyHead}>
        <MaterialCommunityIcons name="check-decagram" size={20} color={colors.salmonDeep} />
        <AppText variant="bodyStrong" style={{ flex: 1 }}>
          {name} {length} plan is ready
        </AppText>
        <Pressable accessibilityRole="button" onPress={() => router.push('/plan-overview')} hitSlop={10}>
          <AppText variant="small" color={colors.salmonDeep} style={{ fontWeight: '700' }}>
            See plan
          </AppText>
        </Pressable>
      </View>
      <AppText variant="small" color={colors.inkSoft}>
        {plan.days_per_week} days a week · {minutesLabel(plan.minutes)} each · {workouts.length} sessions
      </AppText>
      {profile?.screening_flagged ? (
        <AppText variant="small" color={colors.warning} style={{ marginTop: 4, fontWeight: '600' }}>
          You mentioned a health concern: please check with your doctor before training hard.
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.blush },
  body: { paddingHorizontal: space.lg, paddingTop: space.md, maxWidth: 560, width: '100%', alignSelf: 'center' },
  table: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, paddingHorizontal: space.md, marginBottom: space.md, overflow: 'hidden' },
  // The Allbody+ column's tint runs the full height of the table, behind the rows.
  plusColumn: { position: 'absolute', top: 0, bottom: 0, right: space.md, width: 76, backgroundColor: colors.pinkSoft },
  ready: { backgroundColor: colors.pinkSoft, borderRadius: radius.xl, padding: space.md, marginBottom: space.md },
  readyHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: 2 },
  tRow: { flexDirection: 'row', alignItems: 'center', minHeight: 42, paddingVertical: space.xs, borderTopWidth: 1, borderTopColor: colors.blush },
  tCell: { width: 76, alignItems: 'center', justifyContent: 'center' },
  plusPill: { backgroundColor: colors.salmonDeep, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  plusPillText: { fontSize: 10, lineHeight: 16, fontWeight: '800', letterSpacing: 0.6 },
  hearts: { alignItems: 'center', gap: 4, marginBottom: space.sm },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.border,
    paddingHorizontal: space.lg,
    paddingVertical: space.md + 2,
    minHeight: 64,
  },
  planOn: { borderColor: colors.salmonDeep, backgroundColor: colors.pinkSoft },
  badge: {
    position: 'absolute',
    top: -12,
    left: '50%',
    marginLeft: -52,
    width: 104,
    alignItems: 'center',
    backgroundColor: colors.salmonDeep,
    borderRadius: radius.pill,
    paddingVertical: 3,
  },
  badgeText: { fontSize: 12, lineHeight: 16, fontWeight: '800', letterSpacing: 0.4 },
  radio: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.salmonDeep },
  step: { flexDirection: 'row', gap: space.md },
  stepDot: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.pinkSoft, alignItems: 'center', justifyContent: 'center' },
  stepLine: { width: 2, flex: 1, minHeight: 14, backgroundColor: colors.border, marginVertical: 2 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  commit: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  footer: {
    backgroundColor: colors.blush,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.xs,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  scrim: { flex: 1, backgroundColor: 'rgba(59,37,34,0.35)' },
  sheet: { backgroundColor: colors.blush, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.lg, paddingBottom: space.xl },
  testTag: { alignSelf: 'flex-start', backgroundColor: colors.ink, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3, marginBottom: space.sm },
});
