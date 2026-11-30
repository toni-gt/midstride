import { Redirect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText, Button, Card } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatDay, formatPrescription, formatWeight, loadPlanOverview, PlanOverview, VERSION_LABEL } from '@/lib/plan';
import { loadProfile, ProfileSummary } from '@/lib/profile';
import { supabase } from '@/lib/supabase';
import { useOnboarding } from '@/onboarding/store';
import { colors, radius, space } from '@/theme';

// Step 3 home: shows the next session. The workout player arrives in step 4.
export default function Home() {
  const router = useRouter();
  const { session, loading } = useAuth();
  const { reset } = useOnboarding();
  const [overview, setOverview] = useState<PlanOverview | null>(null);
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetches everything Home needs; missed sessions slide forward first.
  const fetchHome = useCallback(async () => {
    await supabase.rpc('resequence_missed');
    return Promise.all([loadPlanOverview(), loadProfile()]);
  }, []);

  const apply = useCallback((result: [PlanOverview | null, ProfileSummary | null]) => {
    setError(null);
    setOverview(result[0]);
    setProfile(result[1]);
  }, []);

  const fail = useCallback((e: unknown) => {
    setError((e as { message?: string })?.message ?? 'Could not load your plan');
  }, []);

  const load = useCallback(() => fetchHome().then(apply).catch(fail), [fetchHome, apply, fail]);

  useEffect(() => {
    if (!session) return;
    fetchHome().then(apply).catch(fail);
  }, [session, fetchHome, apply, fail]);

  if (loading) return null;
  if (!session) return <Redirect href="/welcome" />;

  const signOut = async () => {
    await supabase.auth.signOut();
    reset();
    router.replace('/welcome');
  };

  const next = overview?.next;
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const isToday = next?.scheduled_on === todayIso;
  const doneCount = overview?.workouts.filter((w) => w.status === 'done').length ?? 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.blush }} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={{ padding: space.lg, maxWidth: 560, width: '100%', alignSelf: 'center' }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.salmonDeep}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        <AppText variant="small" color={colors.inkSoft}>
          {today.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
        </AppText>
        <AppText variant="title" accessibilityRole="header" style={{ marginBottom: space.lg }}>
          Hi{profile?.display_name ? ` ${profile.display_name}` : ''}
        </AppText>

        {error ? (
          <Card tone="pink">
            <AppText>{error}</AppText>
            <Button label="Try again" variant="secondary" onPress={load} style={{ marginTop: space.md }} />
          </Card>
        ) : !overview ? (
          <ActivityIndicator color={colors.salmonDeep} size="large" />
        ) : next ? (
          <Card tone="pink">
            <AppText variant="small" color={colors.salmonDeep} style={{ fontWeight: '600' }}>
              {isToday ? "TODAY'S SESSION" : `NEXT SESSION · ${formatDay(next.scheduled_on).toUpperCase()}`}
            </AppText>
            <AppText variant="title" style={{ marginTop: space.xs }}>
              {next.title}
            </AppText>
            <AppText color={colors.inkSoft} style={{ marginBottom: space.md }}>
              About {overview.plan.minutes} minutes{next.is_deload ? ' · lighter recovery week' : ''}
            </AppText>
            {overview.nextExercises.map((e) => {
              const version = VERSION_LABEL[e.exercise_variations.kind];
              const weight = formatWeight(e.target_weight_kg, profile?.units ?? 'metric');
              return (
                <View key={e.id} style={{ backgroundColor: colors.surface, borderRadius: radius.md, padding: space.md, marginBottom: space.sm }}>
                  <AppText variant="bodyStrong">
                    {e.exercise_variations.exercises.name}
                    {version ? ` · ${version}` : ''}
                  </AppText>
                  <AppText variant="small" color={colors.inkSoft}>
                    {formatPrescription(e)}
                    {weight ? ` · ${weight}` : ''}
                  </AppText>
                </View>
              );
            })}
            <Button label="Start workout · coming soon" onPress={() => {}} disabled style={{ marginTop: space.sm }} />
          </Card>
        ) : (
          <Card>
            <AppText variant="heading">You’ve finished this plan</AppText>
            <AppText color={colors.inkSoft}>Great work. A new plan option is coming soon.</AppText>
          </Card>
        )}

        {overview ? (
          <Card>
            <AppText variant="heading">This plan</AppText>
            <AppText color={colors.inkSoft} style={{ marginTop: space.xs }}>
              {doneCount} of {overview.workouts.length} sessions done · {overview.plan.days_per_week} days a week ·{' '}
              {overview.plan.weeks} weeks
            </AppText>
            <Button label="See my plan" variant="secondary" onPress={() => router.push('/your-plan')} style={{ marginTop: space.md }} />
          </Card>
        ) : null}

        <Button label="Sign out" variant="quiet" onPress={signOut} />
      </ScrollView>
    </SafeAreaView>
  );
}
