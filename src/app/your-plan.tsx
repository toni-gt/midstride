import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { OnboardingPhoto } from '@/components/OnboardingPhoto';
import { AppText, Button, Card, Screen } from '@/components/ui';
import { formatDay, formatPrescription, formatWeight, loadPlanOverview, PlanOverview, VERSION_LABEL } from '@/lib/plan';
import { loadProfile, planHighlights, ProfileSummary } from '@/lib/profile';
import { useAuth } from '@/lib/auth';
import { useAccess } from '@/lib/access';
import { colors, radius, space } from '@/theme';

export default function YourPlan() {
  const router = useRouter();
  const access = useAccess();
  const { session } = useAuth();
  const guest = !!session?.user.is_anonymous;
  const [overview, setOverview] = useState<PlanOverview | null>(null);
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([loadPlanOverview(), loadProfile()])
      .then(([o, p]) => {
        setOverview(o);
        setProfile(p);
      })
      .catch((e) => setError(e?.message ?? 'Could not load your plan'));
  }, []);

  if (error) {
    return (
      <Screen footer={<Button label="Try again" onPress={() => router.replace('/your-plan')} />}>
        <AppText variant="title">We couldn’t load your plan</AppText>
        <AppText color={colors.inkSoft} style={{ marginTop: space.sm }}>
          {error}
        </AppText>
      </Screen>
    );
  }
  if (!overview || !profile) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blush }}>
        <ActivityIndicator color={colors.salmonDeep} size="large" />
      </View>
    );
  }

  const { plan, workouts, next, nextExercises } = overview;
  const weekOne = workouts.filter((w) => w.week === 1);
  const name = profile.display_name ? `${profile.display_name}, your` : 'Your';
  const main = nextExercises.filter((e) => e.exercise_variations.exercises.category !== 'warmup' && e.exercise_variations.exercises.category !== 'stretch');

  return (
    <Screen
      footer={
        guest ? (
          <Button label="Continue" onPress={() => router.push('/paywall')} />
        ) : (
          <Button
            label="Continue"
            onPress={() => (access.status === 'active' ? router.replace('/workout') : router.push('/paywall'))}
          />
        )
      }
    >
      <OnboardingPhoto scene="ready" />
      <AppText variant="small" color={colors.salmonDeep} style={{ fontWeight: '600' }}>
        YOUR PLAN IS READY
      </AppText>
      <AppText variant="title" accessibilityRole="header" style={{ marginTop: space.xs }}>
        {name} {plan.weeks === 13 ? '90-day' : `${plan.weeks}-week`} strength plan
      </AppText>

      <View style={{ flexDirection: 'row', gap: space.sm, marginVertical: space.lg }}>
        <Stat value={`${plan.days_per_week}`} label="days a week" />
        <Stat value={`${plan.minutes}`} label="minutes each" />
        <Stat value={`${workouts.length}`} label="sessions" />
      </View>

      <Card tone="pink">
        <AppText variant="heading" style={{ marginBottom: space.sm }}>
          Made for you
        </AppText>
        {planHighlights(profile, plan.weeks).map((h) => (
          <View key={h} style={{ flexDirection: 'row', gap: space.sm, marginTop: space.xs }}>
            <AppText color={colors.salmonDeep} style={{ fontWeight: '700' }}>
              ✓
            </AppText>
            <AppText style={{ flex: 1 }}>{h}</AppText>
          </View>
        ))}
      </Card>

      {profile.screening_flagged ? (
        <Card>
          <AppText variant="bodyStrong" color={colors.warning}>
            Please check with your doctor first
          </AppText>
          <AppText variant="small" color={colors.inkSoft} style={{ marginTop: space.xs }}>
            You mentioned a health concern in the safety check. Your plan starts gently, but talk to your doctor before
            training hard.
          </AppText>
        </Card>
      ) : null}

      <AppText variant="heading" style={{ marginTop: space.md, marginBottom: space.sm }}>
        Week 1
      </AppText>
      <Card>
        {weekOne.length === 0 ? (
          <AppText color={colors.inkSoft}>Your first sessions start next week.</AppText>
        ) : (
          weekOne.map((w, i) => (
            <View
              key={w.id}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingVertical: space.sm,
                borderTopWidth: i === 0 ? 0 : 1,
                borderTopColor: colors.border,
              }}
            >
              <AppText variant="bodyStrong">{w.title}</AppText>
              <AppText color={colors.inkSoft}>{formatDay(w.scheduled_on)}</AppText>
            </View>
          ))
        )}
      </Card>

      {next ? (
        <>
          <AppText variant="heading" style={{ marginTop: space.md, marginBottom: space.sm }}>
            Your first session: {next.title}
          </AppText>
          <Card>
            {main.map((e, i) => {
              const version = VERSION_LABEL[e.exercise_variations.kind];
              const weight = formatWeight(e.target_weight_kg, profile.units);
              return (
                <View key={e.id} style={{ paddingVertical: space.sm, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
                    <AppText variant="bodyStrong">{e.exercise_variations.exercises.name}</AppText>
                    {version ? (
                      <View style={{ backgroundColor: colors.pinkSoft, borderRadius: radius.pill, paddingHorizontal: space.sm }}>
                        <AppText variant="small">{version}</AppText>
                      </View>
                    ) : null}
                  </View>
                  <AppText variant="small" color={colors.inkSoft}>
                    {formatPrescription(e)}
                    {weight ? ` · start at ${weight}` : ''}
                  </AppText>
                </View>
              );
            })}
            <AppText variant="small" color={colors.inkSoft} style={{ marginTop: space.sm }}>
              Plus a warm-up{plan.minutes >= 30 ? ' and a cool-down stretch' : ''}.
            </AppText>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View
      style={{ flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.md }}
      accessible
      accessibilityLabel={`${value} ${label}`}
    >
      <AppText variant="title" color={colors.salmonDeep}>
        {value}
      </AppText>
      <AppText variant="small" color={colors.inkSoft}>
        {label}
      </AppText>
    </View>
  );
}

