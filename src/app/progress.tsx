import Ionicons from '@expo/vector-icons/Ionicons';
import { FeelingsCard } from '@/components/FeelingsCard';
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { ExerciseArt } from '@/components/art';
import { LineChart } from '@/components/LineChart';
import { StreakCard } from '@/components/StreakCard';
import { TabScreen } from '@/components/TabScreen';
import { AppText, Button, Card, Chip, Segmented, shadow, Stat } from '@/components/ui';
import { WorkoutRow } from '@/components/WorkoutRow';
import { useAuth } from '@/lib/auth';
import type { StreakInfo } from '@/lib/engagement';
import { loadPhotos, loadStrength, loadWorkoutList, Photo, StrengthRow, WorkoutSummary } from '@/lib/history';
import { VERSION_LABEL } from '@/lib/plan';
import { supabase } from '@/lib/supabase';
import { loadProfile } from '@/lib/profile';
import { Badge, BodyLog, isoDate, loadBadges, loadBodyLogs, loadWorkouts, logBody, Range, RANGE_DAYS, WorkoutLog } from '@/lib/progress';
import { toDisplay, unitLabel } from '@/workout/session';
import { colors, radius, space } from '@/theme';

const RANGES: { value: Range; label: string }[] = [
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
  { value: '6m', label: '6M' },
  { value: '12m', label: '12M' },
  { value: 'all', label: 'All' },
];

type Mode = 'activity' | 'strength' | 'body';
type Units = 'metric' | 'imperial';

export default function ProgressScreen() {
  const { session } = useAuth();
  const nav = useRouter();
  const [mode, setMode] = useState<Mode>('activity');
  const [range, setRange] = useState<Range>('30d');
  const [all, setAll] = useState<WorkoutLog[] | null>(null);
  const [recent, setRecent] = useState<WorkoutSummary[]>([]);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [body, setBody] = useState<BodyLog[]>([]);
  const [strength, setStrength] = useState<{ rows: StrengthRow[]; prCounts: Record<string, number> } | null>(null);
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [units, setUnits] = useState<Units>('imperial');
  const [error, setError] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState(0);
  const [streak, setStreak] = useState<StreakInfo | null>(null);
  const { promise } = useLocalSearchParams<{ promise?: string }>();

  const load = useCallback(() => {
    Promise.all([loadWorkouts('all'), loadBadges(), loadBodyLogs('all'), loadProfile(), loadWorkoutList(5), loadStrength()])
      .then(([w, b, bl, p, r, st]) => {
        setError(null);
        setLoadedAt(Date.now());
        setAll(w);
        setBadges(b);
        setBody(bl);
        setRecent(r);
        setStrength(st);
        if (p) setUnits(p.units);
      })
      .catch((e) => setError(e?.message ?? 'Could not load your progress'));
    // The streak loads on its own too, so it never holds up the charts.
    Promise.resolve(supabase.rpc('my_streak'))
      .then(({ data }) => {
        const sd = data as StreakInfo | null;
        setStreak(sd && typeof sd.weeks === 'number' ? sd : null);
      })
      .catch(() => {});
    // Photos load separately so a storage hiccup never blocks the rest of the tab.
    loadPhotos()
      .then(setPhotos)
      .catch(() => setPhotos([]));
  }, []);

  useFocusEffect(load);

  const since = RANGE_DAYS[range] ? loadedAt - RANGE_DAYS[range]! * 86400000 : 0;
  const inRange = useMemo(() => (all ?? []).filter((w) => new Date(w.started_at).getTime() >= since), [all, since]);
  const minutes = inRange.reduce((n, w) => n + (w.minutes ?? 0), 0);
  const volume = inRange.reduce((n, w) => n + Number(w.total_volume_kg ?? 0), 0);
  const kcal = inRange.reduce((n, w) => n + (w.calories_kcal ?? 0), 0);
  const bodyInRange = body.filter((b) => new Date(b.day + 'T12:00').getTime() >= since);

  return (
    <TabScreen title="Progress" onBack={() => (nav.canGoBack() ? nav.back() : nav.replace('/settings'))}>
      {streak ? (
        <View style={{ marginBottom: space.md }}>
          <StreakCard
            streak={streak}
            onChange={setStreak}
            openPromise={promise}
          />
        </View>
      ) : null}
      <Segmented
        options={[
          { value: 'activity', label: 'Activity' },
          { value: 'strength', label: 'Strength' },
          { value: 'body', label: 'Body' },
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode !== 'strength' ? (
        <View style={styles.chips}>
          {RANGES.map((r) => (
            <Chip key={r.value} label={r.label} selected={range === r.value} onPress={() => setRange(r.value)} />
          ))}
        </View>
      ) : (
        <View style={{ height: space.md }} />
      )}

      {error ? (
        <Card tone="pink">
          <AppText>{error}</AppText>
          <Button label="Try again" variant="secondary" onPress={load} style={{ marginTop: space.md }} />
        </Card>
      ) : !all ? (
        <ActivityIndicator color={colors.salmonDeep} size="large" />
      ) : mode === 'activity' ? (
        <ActivityPanel inRange={inRange} all={all} minutes={minutes} kcal={kcal} volume={volume} units={units} recent={recent} badges={badges} />
      ) : mode === 'strength' ? (
        <StrengthPanel data={strength} units={units} />
      ) : (
        <BodyPanel logs={bodyInRange} units={units} userId={session?.user.id} onSaved={load} photos={photos} />
      )}
    </TabScreen>
  );
}

// ---------- Activity ----------

function ActivityPanel({
  inRange,
  all,
  minutes,
  kcal,
  volume,
  units,
  recent,
  badges,
}: {
  inRange: WorkoutLog[];
  all: WorkoutLog[];
  minutes: number;
  kcal: number;
  volume: number;
  units: Units;
  recent: WorkoutSummary[];
  badges: Badge[];
}) {
  const router = useRouter();
  return (
    <>
      <View style={[styles.stats, shadow]}>
        <Stat value={String(inRange.length)} label="workouts" />
        <View style={styles.divider} />
        <Stat value={String(minutes)} label="minutes" />
        <View style={styles.divider} />
        <Stat value={kcal.toLocaleString()} label="kcal" />
        <View style={styles.divider} />
        <Stat value={`${Math.round(toDisplay(volume, units)).toLocaleString()}`} label={`${unitLabel(units)} lifted`} />
      </View>
      <MonthCalendar workouts={all} />
      <FeelingsCard logs={inRange} />

      <View style={styles.sectionHead}>
        <AppText variant="heading">Recent workouts</AppText>
        {recent.length ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/history/workouts')} hitSlop={10} style={{ minHeight: 44, justifyContent: 'center' }}>
            <AppText variant="bodyStrong" color={colors.salmonDeep}>
              See all
            </AppText>
          </Pressable>
        ) : null}
      </View>
      {recent.length === 0 ? (
        <AppText color={colors.inkSoft} style={{ marginBottom: space.md }}>
          Finished workouts will show up here.
        </AppText>
      ) : (
        recent.map((w) => <WorkoutRow key={w.id} w={w} units={units} />)
      )}

      <AppText variant="heading" style={{ marginTop: space.lg, marginBottom: space.sm }}>
        Achievements
      </AppText>
      <View style={styles.badgeGrid}>
        {badges.map((b) => (
          <View
            key={b.code}
            style={[styles.badge, !b.earned_at && { backgroundColor: colors.blush, borderStyle: 'dashed' }]}
            accessibilityLabel={`${b.name}. ${b.description}. ${b.earned_at ? 'Earned' : 'Not earned yet'}`}
          >
            <View style={[styles.medal, b.earned_at ? { backgroundColor: colors.salmon } : null]}>
              <Ionicons name={b.earned_at ? 'ribbon' : 'lock-closed-outline'} size={22} color={b.earned_at ? colors.ink : colors.inkSoft} />
            </View>
            <AppText variant="small" style={{ fontWeight: '600', textAlign: 'center' }}>
              {b.name}
            </AppText>
            <AppText style={{ fontSize: 12, lineHeight: 16, textAlign: 'center' }} color={colors.inkSoft}>
              {b.description}
            </AppText>
          </View>
        ))}
      </View>
    </>
  );
}

function MonthCalendar({ workouts }: { workouts: WorkoutLog[] }) {
  const [offset, setOffset] = useState(0);
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const daysIn = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // Monday first
  const done = new Set(workouts.map((w) => isoDate(new Date(w.started_at))));
  const today = isoDate(now);
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => i + 1)];
  const count = cells.filter((d) => d && done.has(isoDate(new Date(first.getFullYear(), first.getMonth(), d)))).length;

  return (
    <Card>
      <View style={styles.calHead}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => setOffset((o) => o - 1)} hitSlop={10}>
          <Ionicons name="chevron-back" size={22} color={colors.inkSoft} />
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <AppText variant="bodyStrong">{first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</AppText>
          <AppText variant="small" color={colors.inkSoft}>
            {count} workout{count === 1 ? '' : 's'}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          onPress={() => setOffset((o) => Math.min(0, o + 1))}
          hitSlop={10}
          disabled={offset === 0}
          style={{ opacity: offset === 0 ? 0.3 : 1 }}
        >
          <Ionicons name="chevron-forward" size={22} color={colors.inkSoft} />
        </Pressable>
      </View>
      <View style={styles.calGrid}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => (
          <AppText key={'h' + i} variant="small" color={colors.inkSoft} style={styles.calCell}>
            {l}
          </AppText>
        ))}
        {cells.map((d, i) => {
          if (!d) return <View key={'e' + i} style={styles.calCell} />;
          const iso = isoDate(new Date(first.getFullYear(), first.getMonth(), d));
          const did = done.has(iso);
          return (
            <View key={iso} style={styles.calCell} accessibilityLabel={`${d}${did ? ', workout done' : ''}`}>
              <View style={[styles.calDay, did && { backgroundColor: colors.salmon }, iso === today && { borderColor: colors.salmonDeep }]}>
                <AppText style={{ fontSize: 14, lineHeight: 18, fontWeight: did ? '700' : '400' }}>{d}</AppText>
              </View>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

// ---------- Strength ----------

function StrengthPanel({ data, units }: { data: { rows: StrengthRow[]; prCounts: Record<string, number> } | null; units: Units }) {
  const router = useRouter();
  if (!data) return <ActivityIndicator color={colors.salmonDeep} />;
  const rows = data.rows.filter((r) => ['strength', 'balance'].includes(r.exercise_variations.exercises.category));
  if (!rows.length) {
    return (
      <Card style={{ alignItems: 'center' }}>
        <Ionicons name="trending-up" size={36} color={colors.salmon} />
        <AppText variant="heading" style={{ marginTop: space.sm }}>
          Your strength story starts here
        </AppText>
        <AppText color={colors.inkSoft} style={{ textAlign: 'center' }}>
          After your first workout you’ll see each exercise’s weights, personal bests and trend.
        </AppText>
      </Card>
    );
  }
  const totalPrs = Object.values(data.prCounts).reduce((a, b) => a + b, 0);
  return (
    <>
      <View style={[styles.stats, shadow]}>
        <Stat value={String(rows.length)} label="exercises" />
        <View style={styles.divider} />
        <Stat value={String(totalPrs)} label="records" />
      </View>
      {rows.map((r) => {
        const v = r.exercise_variations;
        const version = VERSION_LABEL[v.kind];
        const prs = data.prCounts[r.variation_id] ?? 0;
        const w = r.working_weight_kg;
        return (
          <Pressable
            key={r.variation_id}
            accessibilityRole="button"
            accessibilityLabel={`${v.exercises.name}${version ? `, ${version}` : ''}${w != null ? `, working weight ${toDisplay(w, units)} ${unitLabel(units)}` : ''}, ${prs} records`}
            onPress={() => router.push({ pathname: '/history/exercise/[id]', params: { id: r.variation_id } })}
            style={({ pressed }) => [styles.wRow, pressed && { backgroundColor: colors.pinkSoft }]}
          >
            <ExerciseArt name={v.exercises.name} kind={v.kind} category={v.exercises.category} size={48} />
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong">
                {v.exercises.name}
                {version ? ` · ${version}` : ''}
              </AppText>
              <AppText variant="small" color={colors.inkSoft}>
                {w != null ? `${toDisplay(w, units)} ${unitLabel(units)} now` : `${r.working_reps ?? 0} ${v.exercises.measure === 'seconds' ? 'sec' : 'reps'} last time`}
                {prs ? ` · ${prs} record${prs === 1 ? '' : 's'}` : ''}
              </AppText>
            </View>
            {prs ? <Ionicons name="trophy" size={18} color={colors.salmon} /> : null}
            <Ionicons name="chevron-forward" size={18} color={colors.inkSoft} />
          </Pressable>
        );
      })}
    </>
  );
}

// ---------- Body ----------

function BodyPanel({
  logs,
  units,
  userId,
  onSaved,
  photos,
}: {
  logs: BodyLog[];
  units: Units;
  userId?: string;
  onSaved: () => void;
  photos: Photo[] | null;
}) {
  const router = useRouter();
  const [weight, setWeight] = useState('');
  const [waist, setWaist] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const wUnit = units === 'imperial' ? 'lb' : 'kg';
  const lUnit = units === 'imperial' ? 'in' : 'cm';
  const wDisp = (kg: number) => (units === 'imperial' ? kg / 0.45359237 : kg);
  const lDisp = (cm: number) => (units === 'imperial' ? cm / 2.54 : cm);

  const save = async () => {
    if (!userId) return;
    const wn = weight ? Number(weight.replace(',', '.')) : undefined;
    const ln = waist ? Number(waist.replace(',', '.')) : undefined;
    const kg = wn != null ? (units === 'imperial' ? wn * 0.45359237 : wn) : undefined;
    const cm = ln != null ? (units === 'imperial' ? ln * 2.54 : ln) : undefined;
    if ((kg != null && (isNaN(kg) || kg < 30 || kg > 300)) || (cm != null && (isNaN(cm) || cm < 40 || cm > 200))) {
      setMsg('One of those numbers looks off. Please check it.');
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await logBody(userId, { weight_kg: kg, waist_cm: cm });
      setWeight('');
      setWaist('');
      setMsg('Saved for today.');
      onSaved();
    } catch (e) {
      setMsg((e as { message?: string })?.message ?? 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  const wLogs = logs.filter((l) => l.weight_kg != null);
  const lLogs = logs.filter((l) => l.waist_cm != null);
  const wPts = wLogs.map((l) => Math.round(wDisp(l.weight_kg!) * 10) / 10);
  const lPts = lLogs.map((l) => Math.round(lDisp(l.waist_cm!) * 10) / 10);
  const change = (p: number[]) => (p.length > 1 ? p[p.length - 1] - p[0] : null);
  const sign = (c: number | null) => (c == null ? '–' : `${c > 0 ? '+' : c < 0 ? '−' : ''}${Math.abs(c).toFixed(1)}`);
  const latestDay = photos?.[0]?.taken_on;
  const latest = (photos ?? []).filter((p) => p.taken_on === latestDay);

  return (
    <>
      <View style={[styles.stats, shadow]}>
        <Stat value={wPts.length ? `${wPts[wPts.length - 1].toFixed(1)}` : '–'} label={`weight (${wUnit})`} />
        <View style={styles.divider} />
        <Stat value={sign(change(wPts))} label={`change (${wUnit})`} />
        <View style={styles.divider} />
        <Stat value={sign(change(lPts))} label={`waist (${lUnit})`} />
      </View>

      <Card>
        <AppText variant="heading">Log today</AppText>
        <AppText variant="small" color={colors.inkSoft} style={{ marginBottom: space.md }}>
          Strength gains often show before the scale moves, and your waist can shrink while weight stays put.
        </AppText>
        <View style={styles.inputRow}>
          <TextInput
            value={weight}
            onChangeText={setWeight}
            keyboardType="decimal-pad"
            placeholder={`Weight (${wUnit})`}
            placeholderTextColor={colors.inkSoft}
            accessibilityLabel={`Today’s weight in ${units === 'imperial' ? 'pounds' : 'kilograms'}`}
            style={[styles.input, { outlineStyle: 'none' } as object]}
          />
          <TextInput
            value={waist}
            onChangeText={setWaist}
            keyboardType="decimal-pad"
            placeholder={`Waist (${lUnit})`}
            placeholderTextColor={colors.inkSoft}
            accessibilityLabel={`Today’s waist in ${units === 'imperial' ? 'inches' : 'centimetres'}`}
            style={[styles.input, { outlineStyle: 'none' } as object]}
          />
        </View>
        <Button label="Save" onPress={save} loading={busy} disabled={!weight && !waist} style={{ marginTop: space.sm }} />
        {msg ? (
          <AppText variant="small" color={colors.inkSoft} style={{ marginTop: space.sm }} accessibilityLiveRegion="polite">
            {msg}
          </AppText>
        ) : null}
      </Card>

      <Card>
        <AppText variant="heading">Weight</AppText>
        {wPts.length > 1 ? (
          <LineChart
            values={wPts}
            dates={wLogs.map((l) => l.day)}
            unit={wUnit}
            label={`Weight from ${wPts[0]} to ${wPts[wPts.length - 1]} ${wUnit}`}
          />
        ) : (
          <AppText color={colors.inkSoft}>Log your weight on two different days to see a trend.</AppText>
        )}
      </Card>
      <Card>
        <AppText variant="heading">Waist</AppText>
        {lPts.length > 1 ? (
          <LineChart values={lPts} dates={lLogs.map((l) => l.day)} unit={lUnit} label={`Waist from ${lPts[0]} to ${lPts[lPts.length - 1]} ${lUnit}`} />
        ) : (
          <AppText color={colors.inkSoft}>Measure around your belly button, relaxed. Two entries show a trend.</AppText>
        )}
      </Card>

      <Card>
        <View style={styles.sectionHead}>
          <AppText variant="heading">Progress photos</AppText>
          <Ionicons name="lock-closed" size={16} color={colors.inkSoft} accessibilityLabel="Private" />
        </View>
        {photos === null ? (
          <ActivityIndicator color={colors.salmonDeep} />
        ) : latest.length ? (
          <>
            <AppText variant="small" color={colors.inkSoft} style={{ marginBottom: space.sm }}>
              Latest: {new Date(latestDay + 'T12:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}
            </AppText>
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              {latest.slice(0, 3).map((p) => (
                <Image key={p.id} source={{ uri: p.url }} style={styles.thumb} contentFit="cover" accessibilityLabel={`${p.pose} photo`} />
              ))}
            </View>
          </>
        ) : (
          <AppText color={colors.inkSoft} style={{ marginBottom: space.sm }}>
            Photos only you can see. Many women find them more encouraging than the scale.
          </AppText>
        )}
        <Button label={photos?.length ? 'Open photos' : 'Add your first photos'} variant="secondary" onPress={() => router.push('/photos')} style={{ marginTop: space.md }} />
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginVertical: space.md },
  stats: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.xl, paddingVertical: space.md, marginBottom: space.md },
  divider: { width: 1, backgroundColor: colors.border },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.sm, marginBottom: space.sm },
  wRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.sm,
    paddingRight: space.md,
    marginBottom: space.sm,
    minHeight: 64,
  },
  dateBox: { width: 52, height: 52, borderRadius: radius.md, backgroundColor: colors.pinkSoft, alignItems: 'center', justifyContent: 'center' },
  calHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calCell: { width: `${100 / 7}%`, alignItems: 'center', justifyContent: 'center', height: 40, textAlign: 'center' },
  calDay: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  badge: {
    width: '31.5%',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.sm,
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  medal: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.pinkSoft, alignItems: 'center', justifyContent: 'center' },
  inputRow: { flexDirection: 'row', gap: space.sm },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  thumb: { flex: 1, aspectRatio: 3 / 4, borderRadius: radius.md, backgroundColor: colors.pinkSoft },
});
