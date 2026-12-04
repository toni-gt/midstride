import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArtBanner, ExerciseArt } from '@/components/art';
import { BackHeader } from '@/components/BackHeader';
import { LineChart } from '@/components/LineChart';
import { AppText, Card, Segmented, shadow, Stat } from '@/components/ui';
import { loadExerciseHistory } from '@/lib/history';
import { VERSION_LABEL } from '@/lib/plan';
import { loadProfile } from '@/lib/profile';
import { toDisplay, unitLabel } from '@/workout/session';
import { colors, radius, space } from '@/theme';

type Data = Awaited<ReturnType<typeof loadExerciseHistory>>;

const PR_LABEL = { max_weight: 'Heaviest weight', est_1rm: 'Estimated strength', max_reps: 'Most reps', max_volume: 'Most moved in one set' } as const;

export default function ExerciseHistory() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [d, setD] = useState<Data | null>(null);
  const [units, setUnits] = useState<'metric' | 'imperial'>('imperial');
  const [metric, setMetric] = useState<'strength' | 'weight' | 'reps'>('strength');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([loadExerciseHistory(id), loadProfile()])
      .then(([h, p]) => {
        setD(h);
        if (p) setUnits(p.units);
      })
      .catch((e) => setError(e?.message ?? 'Could not load this exercise'));
  }, [id]);

  const u = unitLabel(units);
  const loaded = !!d && d.variation.uses_load && d.sessions.some((s) => s.best_weight != null);
  const sec = d?.variation.exercises.measure === 'seconds';
  const effMetric = loaded ? metric : 'reps';
  const pts = (d?.sessions ?? [])
    .map((s) => ({
      day: s.day,
      v: effMetric === 'strength' ? s.est_1rm : effMetric === 'weight' ? s.best_weight : s.best_reps,
    }))
    .filter((p) => p.v != null) as { day: string; v: number }[];
  const vals = pts.map((p) => (effMetric === 'reps' ? p.v : Math.round(toDisplay(p.v, units) * 10) / 10));
  const chartUnit = effMetric === 'reps' ? (sec ? 'sec' : 'reps') : u;
  const first = vals[0];
  const last = vals[vals.length - 1];
  const gainPct = vals.length > 1 && first > 0 ? Math.round(((last - first) / first) * 100) : null;
  const name = d ? `${d.variation.exercises.name}${VERSION_LABEL[d.variation.kind] ? ` · ${VERSION_LABEL[d.variation.kind]}` : ''}` : 'Exercise';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.blush }} edges={['top', 'bottom']}>
      <BackHeader title={name} fallback="/progress" />
      <ScrollView contentContainerStyle={styles.content}>
        {error ? <AppText color={colors.danger}>{error}</AppText> : null}
        {!d && !error ? <ActivityIndicator color={colors.salmonDeep} size="large" /> : null}
        {d ? (
          <>
            <ArtBanner seed={d.variation.exercises.name} height={110} style={styles.banner}>
              <ExerciseArt name={d.variation.exercises.name} kind={d.variation.kind} seed={d.variation.exercises.name + 'x'} category={d.variation.exercises.category} size={64} />
              {gainPct != null && gainPct > 0 ? (
                <View style={styles.gain}>
                  <Ionicons name="trending-up" size={16} color={colors.success} />
                  <AppText variant="small" style={{ fontWeight: '700' }}>
                    +{gainPct}% since you started
                  </AppText>
                </View>
              ) : null}
            </ArtBanner>

            <View style={[styles.stats, shadow]}>
              {loaded ? (
                <>
                  <Stat value={d.working_weight_kg != null ? `${toDisplay(d.working_weight_kg, units)}` : '–'} label={`next time (${u})`} />
                  <View style={styles.divider} />
                  <Stat
                    value={`${toDisplay(Math.max(0, ...d.sessions.map((s) => s.best_weight ?? 0)), units)}`}
                    label={`heaviest (${u})`}
                  />
                </>
              ) : (
                <Stat value={`${Math.max(0, ...d.sessions.map((s) => s.best_reps))}`} label={sec ? 'longest hold (sec)' : 'most reps'} />
              )}
              <View style={styles.divider} />
              <Stat value={String(d.sessions.length)} label="sessions" />
            </View>

            <Card>
              <AppText variant="heading" style={{ marginBottom: space.sm }}>
                Your trend
              </AppText>
              {loaded ? (
                <View style={{ marginBottom: space.md }}>
                  <Segmented
                    options={[
                      { value: 'strength', label: 'Strength' },
                      { value: 'weight', label: 'Weight' },
                      { value: 'reps', label: 'Reps' },
                    ]}
                    value={metric}
                    onChange={setMetric}
                  />
                </View>
              ) : null}
              {vals.length > 1 ? (
                <LineChart values={vals} dates={pts.map((p) => p.day)} unit={chartUnit} label={`Trend from ${first} to ${last} ${chartUnit}`} />
              ) : (
                <AppText color={colors.inkSoft}>Do this exercise in two workouts to see your trend.</AppText>
              )}
              {loaded && effMetric === 'strength' ? (
                <AppText variant="small" color={colors.inkSoft} style={{ marginTop: space.sm }}>
                  Strength is an estimate of the most you could lift once, worked out from your weights, reps and effort. You never need to test it.
                </AppText>
              ) : null}
            </Card>

            <Card>
              <AppText variant="heading" style={{ marginBottom: space.sm }}>
                Personal records
              </AppText>
              {d.prs.length === 0 ? (
                <AppText color={colors.inkSoft}>Your first session sets the baseline. Beat it to earn a record.</AppText>
              ) : (
                (['max_weight', 'est_1rm', 'max_reps', 'max_volume'] as const).map((kind) => {
                  const list = d.prs.filter((p) => p.kind === kind);
                  if (!list.length) return null;
                  const best = list[0]; // newest first, and records only ever go up
                  const val =
                    kind === 'max_reps'
                      ? `${best.value} ${sec ? 'sec' : 'reps'}`
                      : `${Math.round(toDisplay(best.value, units) * 10) / 10} ${u}${kind === 'max_volume' ? ' total' : ''}`;
                  return (
                    <View key={kind} style={styles.prRow} accessible accessibilityLabel={`${PR_LABEL[kind]}: ${val}, set ${new Date(best.achieved_at).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}${list.length > 1 ? `, beaten ${list.length - 1} times` : ''}`}>
                      <Ionicons name="trophy" size={18} color={colors.salmonDeep} />
                      <View style={{ flex: 1 }}>
                        <AppText>{PR_LABEL[kind]}</AppText>
                        <AppText variant="small" color={colors.inkSoft}>
                          {new Date(best.achieved_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                          {list.length > 1 ? ` · improved ${list.length - 1} time${list.length === 2 ? '' : 's'}` : ''}
                        </AppText>
                      </View>
                      <AppText variant="bodyStrong">{val}</AppText>
                    </View>
                  );
                })
              )}
            </Card>

            <AppText variant="heading" style={{ marginTop: space.sm, marginBottom: space.sm }}>
              Sessions
            </AppText>
            {[...d.sessions].reverse().slice(0, 20).map((s) => (
              <View key={s.workout_id} style={styles.session}>
                <AppText variant="bodyStrong" style={{ width: 70 }}>
                  {new Date(s.day + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </AppText>
                <AppText variant="small" style={{ flex: 1 }}>
                  {s.sets
                    .map((x) => `${x.weight_kg != null ? `${toDisplay(x.weight_kg, units)} ${u} × ` : ''}${x.reps ?? 0}${sec ? ' sec' : ''}`)
                    .join(',  ')}
                </AppText>
              </View>
            ))}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: space.sm, paddingBottom: space.xxl, maxWidth: 560, width: '100%', alignSelf: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, marginBottom: space.md },
  gain: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  stats: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.xl, paddingVertical: space.md, marginBottom: space.md },
  divider: { width: 1, backgroundColor: colors.border },
  prRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.blush },
  session: { flexDirection: 'row', gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, marginBottom: 6 },
});
