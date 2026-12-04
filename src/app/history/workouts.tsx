import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackHeader } from '@/components/BackHeader';
import { AppText } from '@/components/ui';
import { WorkoutRow } from '@/components/WorkoutRow';
import { loadWorkoutList, WorkoutSummary } from '@/lib/history';
import { loadProfile } from '@/lib/profile';
import { colors, space } from '@/theme';

export default function WorkoutHistory() {
  const [list, setList] = useState<WorkoutSummary[] | null>(null);
  const [units, setUnits] = useState<'metric' | 'imperial'>('imperial');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([loadWorkoutList(200), loadProfile()])
      .then(([l, p]) => {
        setList(l);
        if (p) setUnits(p.units);
      })
      .catch((e) => setError(e?.message ?? 'Could not load your workouts'));
  }, []);

  // Group by month for easier scanning.
  const groups: { month: string; items: WorkoutSummary[] }[] = [];
  for (const w of list ?? []) {
    const month = new Date(w.started_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const g = groups[groups.length - 1];
    if (g && g.month === month) g.items.push(w);
    else groups.push({ month, items: [w] });
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.blush }} edges={['top', 'bottom']}>
      <BackHeader title="All workouts" fallback="/progress" />
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingTop: space.sm, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        {error ? <AppText color={colors.danger}>{error}</AppText> : null}
        {!list && !error ? <ActivityIndicator color={colors.salmonDeep} size="large" /> : null}
        {list && !list.length ? <AppText color={colors.inkSoft}>No finished workouts yet.</AppText> : null}
        {groups.map((g) => (
          <View key={g.month}>
            <AppText variant="heading" style={{ marginTop: space.md, marginBottom: space.sm }}>
              {g.month} · {g.items.length}
            </AppText>
            {g.items.map((w) => (
              <WorkoutRow key={w.id} w={w} units={units} />
            ))}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
