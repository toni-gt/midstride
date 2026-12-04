import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ExerciseArt } from '@/components/art';
import { BackHeader } from '@/components/BackHeader';
import { AppText, shadow, Stat } from '@/components/ui';
import { SOURCE_LABEL } from '@/components/WorkoutRow';
import { loadWorkout, WorkoutDetail } from '@/lib/history';
import { VERSION_LABEL } from '@/lib/plan';
import { loadProfile } from '@/lib/profile';
import { toDisplay, unitLabel } from '@/workout/session';
import { colors, radius, space } from '@/theme';

const RATING = { too_easy: 'Felt too easy', just_right: 'Felt just right', too_hard: 'Felt too hard' } as const;
const EFFORT: Record<number, string> = { 0: 'max effort', 1: '1–2 left', 2: '2 left', 3: '3–4 left', 4: '4 left', 5: '5+ left' };

export default function WorkoutDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [w, setW] = useState<WorkoutDetail | null>(null);
  const [units, setUnits] = useState<'metric' | 'imperial'>('imperial');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([loadWorkout(id), loadProfile()])
      .then(([d, p]) => {
        setW(d);
        if (p) setUnits(p.units);
      })
      .catch((e) => setError(e?.message ?? 'Could not load this workout'));
  }, [id]);

  // Exercises in the order she did them.
  const groups: { variation_id: string; name: string; kind: string; measure: string; category: string; sets: WorkoutDetail['set_logs'] }[] = [];
  for (const s of [...(w?.set_logs ?? [])].sort((a, b) => a.logged_at.localeCompare(b.logged_at))) {
    let g = groups.find((x) => x.variation_id === s.variation_id);
    if (!g) {
      g = {
        variation_id: s.variation_id,
        name: s.exercise_variations.exercises.name,
        kind: s.exercise_variations.kind,
        measure: s.exercise_variations.exercises.measure,
        category: s.exercise_variations.exercises.category,
        sets: [],
      };
      groups.push(g);
    }
    g.sets.push(s);
  }
  const d = w ? new Date(w.started_at) : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.blush }} edges={['top', 'bottom']}>
      <BackHeader title={w?.title ?? 'Workout'} fallback="/progress" />
      <ScrollView contentContainerStyle={styles.content}>
        {error ? <AppText color={colors.danger}>{error}</AppText> : null}
        {!w && !error ? <ActivityIndicator color={colors.salmonDeep} size="large" /> : null}
        {w && d ? (
          <>
            <AppText color={colors.inkSoft} style={{ marginBottom: space.md }}>
              {d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })} · {SOURCE_LABEL[w.source]}
              {w.rating ? ` · ${RATING[w.rating]}` : ''}
            </AppText>
            <View style={[styles.stats, shadow]}>
              <Stat value={String(w.minutes ?? 0)} label="minutes" />
              <View style={styles.divider} />
              <Stat value={String(w.set_logs.filter((s) => !s.is_warmup).length)} label="work sets" />
              <View style={styles.divider} />
              <Stat value={w.calories_kcal ? `${w.calories_kcal}` : '–'} label="kcal" />
              <View style={styles.divider} />
              <Stat value={`${Math.round(toDisplay(Number(w.total_volume_kg ?? 0), units)).toLocaleString()}`} label={`${unitLabel(units)} lifted`} />
            </View>
            {groups.map((g) => {
              const work = g.category === 'strength' || g.category === 'balance';
              return (
                <Pressable
                  key={g.variation_id}
                  accessibilityRole={work ? 'button' : undefined}
                  accessibilityLabel={work ? `${g.name}, ${g.sets.length} sets. Open history` : undefined}
                  disabled={!work}
                  onPress={() => router.push({ pathname: '/history/exercise/[id]', params: { id: g.variation_id } })}
                  style={({ pressed }) => [styles.card, pressed && { backgroundColor: colors.pinkSoft }]}
                >
                  <View style={styles.head}>
                    <ExerciseArt name={g.name} kind={g.kind} category={g.category} size={44} />
                    <AppText variant="bodyStrong" style={{ flex: 1 }}>
                      {g.name}
                      {VERSION_LABEL[g.kind] ? ` · ${VERSION_LABEL[g.kind]}` : ''}
                    </AppText>
                    {work ? <Ionicons name="trending-up" size={18} color={colors.salmonDeep} /> : null}
                  </View>
                  {g.sets.map((s, i) => (
                    <View key={i} style={styles.setRow}>
                      <AppText variant="small" color={colors.inkSoft} style={{ width: 52 }}>
                        Set {s.set_no}
                      </AppText>
                      <AppText variant="small" style={{ flex: 1 }}>
                        {s.reps ?? 0} {g.measure === 'seconds' ? 'sec' : 'reps'}
                        {s.weight_kg != null ? ` · ${toDisplay(Number(s.weight_kg), units)} ${unitLabel(units)}` : ''}
                      </AppText>
                      {s.rir != null ? (
                        <AppText variant="small" color={colors.inkSoft}>
                          {EFFORT[s.rir] ?? `${s.rir} left`}
                        </AppText>
                      ) : null}
                    </View>
                  ))}
                </Pressable>
              );
            })}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: space.sm, paddingBottom: space.xxl, maxWidth: 560, width: '100%', alignSelf: 'center' },
  stats: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.xl, paddingVertical: space.md, marginBottom: space.md },
  divider: { width: 1, backgroundColor: colors.border },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.md, marginBottom: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.sm },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 4, borderTopWidth: 1, borderTopColor: colors.blush },
});
