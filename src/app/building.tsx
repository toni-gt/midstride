import { Redirect, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { OnboardingBackdrop } from '@/components/OnboardingPhoto';
import { PlanLoader } from '@/components/PlanLoader';
import { AppText, Button, Card, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { NAME_KEY, useOnboarding } from '@/onboarding/store';
import { answersToProfile } from '@/onboarding/toProfile';
import { colors, space } from '@/theme';

const STAGES = ['Saving your answers', 'Choosing exercises that suit your joints', 'Scheduling your week', 'Setting your starting weights'];
/** Each step stays on screen at least this long, so the animation reads even on a fast connection. */
const STEP_MS = 900;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Runs `work` and waits until at least STEP_MS has passed. */
async function step<T>(work: PromiseLike<T> | T): Promise<T> {
  const [out] = await Promise.all([work, wait(STEP_MS)]);
  return out;
}

/** The 90-day plan the welcome screen promises: 13 weeks = 91 days. */
const PLAN_WEEKS = 13;

export default function Building() {
  const router = useRouter();
  const { session, loading } = useAuth();
  const { answers, ready } = useOnboarding();
  const [stage, setStage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const hasAnswers = Object.keys(answers).length > 0;

  const build = async () => {
    setError(null);
    try {
      // New here: make a guest account so she sees her plan before any sign-up.
      // She saves it to a confirmed email right after (create-account → check-email).
      let user = session?.user ?? null;
      if (!user) {
        const { data, error: aErr } = await supabase.auth.signInAnonymously();
        if (aErr) {
          // Guest accounts switched off in Supabase: fall back to account-first.
          if (/anonymous/i.test(aErr.message)) {
            router.replace('/create-account');
            return;
          }
          throw aErr;
        }
        user = data.user;
      }
      if (!user) throw new Error('Could not start your account');

      const name = globalThis.localStorage?.getItem(NAME_KEY) ?? (user.user_metadata?.display_name as string) ?? '';
      const { profile, gym } = answersToProfile(answers, name);

      setStage(0);
      const { error: pErr } = await step(supabase.from('profiles').update(profile).eq('id', user.id));
      if (pErr) throw pErr;

      setStage(1);
      const { data: existing, error: gErr } = await step(supabase.from('gym_profiles').select('id').eq('is_default', true).maybeSingle());
      if (gErr) throw gErr;
      const { error: gwErr } = existing
        ? await supabase.from('gym_profiles').update({ name: gym.name, equipment: gym.equipment }).eq('id', existing.id)
        : await supabase.from('gym_profiles').insert({ user_id: user.id, name: gym.name, equipment: gym.equipment, is_default: true });
      if (gwErr) throw gwErr;

      setStage(2);
      const { error: planErr } = await step(supabase.rpc('generate_plan', { p_weeks: PLAN_WEEKS }));
      if (planErr) throw planErr;

      setStage(3);
      await wait(STEP_MS);
      setStage(STAGES.length); // 100%: let her see it finish
      await wait(700);
      router.replace('/paywall');
    } catch (e) {
      const message = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
      setError(message);
    }
  };

  useEffect(() => {
    if (!ready || loading || !hasAnswers || started.current) return;
    started.current = true;
    build();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, loading, hasAnswers]);

  if (loading || !ready) return null;
  // No answers yet (e.g. signed in on a new phone): ask the questions first.
  if (!hasAnswers) return <Redirect href="/onboarding/0" />;

  return (
    <Screen background={<OnboardingBackdrop scene="building" />} footer={error ? <Button label="Try again" onPress={build} /> : undefined}>
      <View style={{ flex: 1, justifyContent: 'flex-end', gap: space.lg }}>
        {error ? null : <PlanLoader progress={stage / STAGES.length} />}
        <AppText variant="title" accessibilityRole="header" accessibilityLiveRegion="polite" style={{ textAlign: error ? 'left' : 'center' }}>
          {error ? 'We hit a snag' : stage >= STAGES.length ? 'Your plan is ready!' : 'Building your plan'}
        </AppText>
        {error ? (
          <Card tone="pink">
            <AppText>Your answers are safe. Please check your connection and try again.</AppText>
            <AppText variant="small" color={colors.inkSoft} style={{ marginTop: space.sm }}>
              Details: {error}
            </AppText>
          </Card>
        ) : (
          <Card>
            {STAGES.map((label, i) => (
              <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm }}>
                {i < stage ? (
                  <AppText variant="bodyStrong" color={colors.success} accessibilityLabel="done">
                    ✓
                  </AppText>
                ) : i === stage ? (
                  <ActivityIndicator color={colors.salmonDeep} />
                ) : (
                  <View style={{ width: 20 }} />
                )}
                <AppText color={i <= stage ? colors.ink : colors.inkSoft}>{label}</AppText>
              </View>
            ))}
          </Card>
        )}
      </View>
    </Screen>
  );
}
