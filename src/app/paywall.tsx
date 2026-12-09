import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { AppText, Button, Card, shadow, TextField } from '@/components/ui';
import { cleanCode, getPendingCode, setPendingCode } from '@/lib/engagement';
import { useAccess } from '@/lib/access';
import { useAuth } from '@/lib/auth';
import { loadPlanOverview, type PlanOverview } from '@/lib/plan';
import { loadProfile, type ProfileSummary } from '@/lib/profile';
import { BILLING_TEST_MODE, configureBilling, PLAN_NAMES, loadPlanOptions, PlanOption, purchase, restore, yearlySavingPct } from '@/lib/billing';
import { ensureNotificationPermission } from '@/lib/reminders';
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
  const [overview, setOverview] = useState<PlanOverview | null>(null);
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    Promise.all([loadPlanOverview(), loadProfile()])
      .then(([o, p]) => {
        setOverview(o);
        setProfile(p);
      })
      .catch(() => {});
  }, []);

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
        // Nothing was bought; a tester pass on our server is the only way in.
        if ((await access.refresh({ sync: true })) === 'active') next();
        else setNote('Test mode: nothing was bought, so the app stays locked. Testers need a tester pass, then tap Restore.');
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
      // Test builds can't restore store purchases, but a tester pass on our server still lets her in.
      if ((await access.refresh({ sync: true })) === 'active') next();
      else setNote(`No membership found. Test builds can’t restore ${STORE_NAME} purchases; testers need a tester pass.`);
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
  // The button names the plan she picked: yearly is The Strong Era, monthly is The Glow Club.
  const ctaLabel = period === 'yearly' ? 'Start your Strong Era' : 'Join the Glow Club';
  // Someone who already has an account (on another phone, or after reinstalling) needs a way in from here.
  const showLogIn = !session || guest;

  return (
    <View style={styles.screen}>
      <ScrollView bounces={false} contentContainerStyle={{ paddingBottom: space.lg }}>
        <View style={styles.hero}>
          <Image
            source={hero}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            contentPosition={{ top: '22%', left: '50%' }}
            accessibilityLabel="Four plus-size women laughing together at the gym"
          />
          <Pressable
            accessibilityRole="button"
            onPress={doRestore}
            hitSlop={8}
            style={[styles.restore, { top: insets.top + space.sm }]}
          >
            <AppText variant="small" style={{ fontWeight: '700' }}>
              Restore
            </AppText>
          </Pressable>
        </View>

        <View style={styles.body}>
          <AppText variant="title" accessibilityRole="header" style={{ marginBottom: space.xs }}>
            {feelHeadline(profile?.feeling_goals)}
          </AppText>
          <AppText color={colors.inkSoft} style={{ marginBottom: space.md }}>
            {yearlyTrial
              ? `Your plan is built around that. Start free and feel the difference in ${yearlyTrial === 14 ? 'two weeks' : `${yearlyTrial} days`}.`
              : 'Your plan is built around that.'}
          </AppText>

          <View style={styles.chips}>
            {feelingChips(profile?.feeling_goals).map((label) => (
              <View key={label} style={styles.chip}>
                <AppText variant="small" style={{ fontWeight: '700' }}>
                  {label}
                </AppText>
              </View>
            ))}
            {overview ? (
              <Pressable accessibilityRole="button" onPress={() => router.push('/plan-overview')} style={[styles.chip, styles.chipPlan]}>
                <MaterialCommunityIcons name="check-decagram" size={14} color={colors.salmonDeep} />
                <AppText variant="small" style={{ fontWeight: '600' }} color={colors.inkSoft}>
                  {overview.plan.weeks === 13 ? '90-day' : `${overview.plan.weeks}-week`} plan ready
                </AppText>
              </Pressable>
            ) : null}
          </View>
          {profile?.screening_flagged ? (
            <AppText variant="small" color={colors.warning} style={{ marginBottom: space.md, fontWeight: '600' }}>
              You mentioned a health concern: please check with your doctor before training hard.
            </AppText>
          ) : null}

          {!options && !error ? <ActivityIndicator color={colors.salmonDeep} style={{ marginVertical: space.lg }} /> : null}
          <View accessibilityRole="radiogroup" accessibilityLabel="Choose a plan" style={styles.plans}>
            {(options ?? []).map((o) => {
              const on = o.period === period;
              const yearly = o.period === 'yearly';
              return (
                <Pressable
                  key={o.period}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${PLAN_NAMES[o.period]}, ${o.price} per ${yearly ? 'year' : 'month'}${o.trialDays ? `, ${o.trialDays} days free` : ''}${yearly && saving ? `, save ${saving} percent` : ''}`}
                  onPress={() => setPeriod(o.period)}
                  style={[styles.plan, on && styles.planOn]}
                >
                  {yearly ? (
                    <View style={styles.badge}>
                      <AppText style={styles.badgeText} color={colors.white}>
                        {saving ? `SAVE ${saving}%` : 'BEST VALUE'}
                      </AppText>
                    </View>
                  ) : null}
                  <AppText variant="bodyStrong" numberOfLines={1}>
                    {PLAN_NAMES[o.period]}
                  </AppText>
                  <AppText style={styles.price} color={on ? colors.salmonDeep : colors.ink}>
                    {o.price}
                    <AppText variant="small" style={{ fontWeight: '600' }} color={on ? colors.salmonDeep : colors.ink}>
                      {yearly ? '/yr' : '/mo'}
                    </AppText>
                  </AppText>
                  <AppText variant="small" color={colors.inkSoft}>
                    {yearly
                      ? `${o.perMonth ? `${o.perMonth}/mo · ` : ''}${o.trialDays ? `${o.trialDays} days free` : 'Yearly'}`
                      : 'Monthly'}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <FriendCode yearly={period === 'yearly'} />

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
        {showLogIn ? (
          <Button
            label="I already have an account · Log in"
            variant="quiet"
            onPress={() => router.push('/sign-in')}
            accessibilityHint="Opens the log in screen"
          />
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
    </View>
  );
}

const hero = require('../../assets/hero.jpg');

const FEEL_WORDS: Record<string, string> = {
  confident: 'confident',
  strong: 'strong',
  calm: 'calm',
  energized: 'energized',
  proud: 'proud of yourself',
  clothes: 'at home in your clothes',
};
const CHIP_WORDS: Record<string, string> = {
  confident: 'Confident',
  strong: 'Strong',
  calm: 'Calm',
  energized: 'Energized',
  proud: 'Proud',
  clothes: 'At home in my clothes',
};

/** "You said you want to feel strong and confident", from the feelings she picked in onboarding. */
function feelHeadline(goals?: string[] | null): string {
  const words = (goals ?? []).map((g) => FEEL_WORDS[g]).filter(Boolean);
  if (!words.length) return 'Feel strong and confident in your body';
  return `You said you want to feel ${words.slice(0, 2).join(' and ')}`;
}

function feelingChips(goals?: string[] | null): string[] {
  return (goals ?? []).map((g) => CHIP_WORDS[g]).filter(Boolean).slice(0, 2);
}

const styles = StyleSheet.create({
  friendSaved: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.pinkSoft,
    borderRadius: 16,
    padding: space.md,
    marginBottom: space.md,
  },
  screen: { flex: 1, backgroundColor: colors.blush },
  hero: { height: 300, backgroundColor: colors.pinkSoft },
  restore: { position: 'absolute', right: space.lg, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 14, minHeight: 36, justifyContent: 'center' },
  body: {
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    marginTop: -28,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: colors.blush,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.lg },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.pinkSoft, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 7 },
  chipPlan: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  plans: { flexDirection: 'row', gap: space.md, marginTop: space.sm, marginBottom: space.lg },
  price: { fontSize: 22, lineHeight: 28, fontWeight: '800' },
  plan: {
    flex: 1,
    gap: 2,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.border,
    paddingHorizontal: space.md,
    paddingTop: space.lg,
    paddingBottom: space.md,
  },
  planOn: { borderColor: colors.salmonDeep },
  badge: {
    position: 'absolute',
    top: -12,
    left: space.md,
    paddingHorizontal: 10,
    alignItems: 'center',
    backgroundColor: colors.salmonDeep,
    borderRadius: radius.pill,
    paddingVertical: 3,
  },
  badgeText: { fontSize: 12, lineHeight: 16, fontWeight: '800', letterSpacing: 0.4 },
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

/** "Have a friend's code?" Saved now, joined once she's a member (PendingInvite). */
function FriendCode({ yearly }: { yearly: boolean }) {
  const [saved, setSaved] = useState<string | null>(getPendingCode);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  if (saved) {
    return (
      <View style={styles.friendSaved}>
        <MaterialCommunityIcons name="gift-outline" size={20} color={colors.salmonDeep} />
        <AppText variant="small" style={{ flex: 1 }}>
          Friend’s code <AppText variant="small" style={{ fontWeight: '800' }}>{saved}</AppText> saved.{' '}
          {yearly ? 'With the yearly plan, you both get 2 extra months.' : 'Pick yearly and you both get 2 extra months.'}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Remove friend’s code"
          hitSlop={8}
          onPress={() => {
            setPendingCode(null);
            setSaved(null);
          }}
        >
          <MaterialCommunityIcons name="close" size={18} color={colors.inkSoft} />
        </Pressable>
      </View>
    );
  }
  if (!open) {
    return (
      <Button label="Have a friend’s code?" variant="quiet" onPress={() => setOpen(true)} style={{ marginBottom: space.sm }} />
    );
  }
  return (
    <View style={{ marginBottom: space.md }}>
      <TextField
        label="Friend’s circle code"
        value={code}
        onChangeText={(t) => setCode(cleanCode(t))}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder="e.g. K7M2QD"
      />
      <Button
        label="Save code"
        variant="secondary"
        disabled={code.length !== 6}
        onPress={() => {
          setPendingCode(code);
          setSaved(code);
        }}
        style={{ marginTop: space.sm }}
      />
    </View>
  );
}
