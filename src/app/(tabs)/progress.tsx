import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { TabScreen } from '@/components/TabScreen';
import { AppText, Button, Card, Chip, Segmented, shadow, Stat } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { loadProfile } from '@/lib/profile';
import { Badge, BodyLog, isoDate, loadBadges, loadBodyLogs, loadWorkouts, logWeight, Range, RANGE_DAYS, WorkoutLog } from '@/lib/progress';
import { colors, radius, space } from '@/theme';

const RANGES: { value: Range; label: string }[] = [
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
  { value: '6m', label: '6M' },
  { value: '12m', label: '12M' },
  { value: 'all', label: 'All' },
];

export default function ProgressTab() {
  const { session } = useAuth();
  const [mode, setMode] = useState<'activity' | 'body'>('activity');
  const [range, setRange] = useState<Range>('30d');
  const [all, setAll] = useState<WorkoutLog[] | null>(null);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [body, setBody] = useState<BodyLog[]>([]);
  const [units, setUnits] = useState<'metric' | 'imperial'>('metric');
  const [error, setError] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState(0);

  const load = useCallback(() => {
    Promise.all([loadWorkouts('all'), loadBadges(), loadBodyLogs('all'), loadProfile()])
      .then(([w, b, bl, p]) => {
        setError(null);
        setLoadedAt(Date.now());
        setAll(w);
        setBadges(b);
        setBody(bl);
        if (p) setUnits(p.units);
      })
      .catch((e) => setError(e?.message ?? 'Could not load your progress'));
  }, []);

  useFocusEffect(load);

  const since = RANGE_DAYS[range] ? loadedAt - RANGE_DAYS[range]! * 86400000 : 0;
  const inRange = useMemo(() => (all ?? []).filter((w) => new Date(w.started_at).getTime() >= since), [all, since]);
  const minutes = inRange.reduce((n, w) => n + (w.minutes ?? 0), 0);
  const volume = inRange.reduce((n, w) => n + Number(w.total_volume_kg ?? 0), 0);
  const bodyInRange = body.filter((b) => new Date(b.day + 'T12:00').getTime() >= since);

  return (
    <TabScreen title="Progress">
      <Segmented
        options={[
          { value: 'activity', label: 'Activity' },
          { value: 'body', label: 'Body' },
        ]}
        value={mode}
        onChange={setMode}
      />
      <View style={styles.chips}>
        {RANGES.map((r) => (
          <Chip key={r.value} label={r.label} selected={range === r.value} onPress={() => setRange(r.value)} />
        ))}
      </View>

      {error ? (
        <Card tone="pink">
          <AppText>{error}</AppText>
          <Button label="Try again" variant="secondary" onPress={load} style={{ marginTop: space.md }} />
        </Card>
      ) : !all ? (
        <ActivityIndicator color={colors.salmonDeep} size="large" />
      ) : mode === 'activity' ? (
        <>
          <View style={[styles.stats, shadow]}>
            <Stat value={String(inRange.length)} label="workouts" />
            <View style={styles.divider} />
            <Stat value={String(minutes)} label="minutes" />
            <View style={styles.divider} />
            <Stat value={formatVolume(volume, units)} label="lifted" />
          </View>
          <MonthCalendar workouts={all} />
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
      ) : (
        <BodyPanel logs={bodyInRange} units={units} userId={session?.user.id} onSaved={load} />
      )}
    </TabScreen>
  );
}

function formatVolume(kg: number, units: 'metric' | 'imperial') {
  const n = Math.round(units === 'imperial' ? kg * 2.20462 : kg);
  return `${n.toLocaleString()} ${units === 'imperial' ? 'lb' : 'kg'}`;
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

function BodyPanel({
  logs,
  units,
  userId,
  onSaved,
}: {
  logs: BodyLog[];
  units: 'metric' | 'imperial';
  userId?: string;
  onSaved: () => void;
}) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const unit = units === 'imperial' ? 'lb' : 'kg';
  const toDisplay = (kg: number) => (units === 'imperial' ? kg * 2.20462 : kg);

  const save = async () => {
    const n = Number(value.replace(',', '.'));
    if (!userId || !n) return;
    const kg = units === 'imperial' ? n / 2.20462 : n;
    if (kg < 30 || kg > 300) {
      setMsg('That number looks off. Please check it.');
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await logWeight(userId, kg);
      setValue('');
      setMsg('Saved for today.');
      onSaved();
    } catch (e) {
      setMsg((e as { message?: string })?.message ?? 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  const pts = logs.filter((l) => l.weight_kg != null).map((l) => toDisplay(l.weight_kg!));
  const latest = pts.at(-1);
  const change = pts.length > 1 ? pts.at(-1)! - pts[0] : null;

  return (
    <>
      <View style={[styles.stats, shadow]}>
        <Stat value={latest ? `${latest.toFixed(1)} ${unit}` : '–'} label="latest" />
        <View style={styles.divider} />
        <Stat value={change == null ? '–' : `${change > 0 ? '+' : change < 0 ? '−' : ''}${Math.abs(change).toFixed(1)}`} label={`change (${unit})`} />
      </View>
      <Card>
        <AppText variant="heading">Body weight</AppText>
        <AppText variant="small" color={colors.inkSoft} style={{ marginBottom: space.md }}>
          Strength gains often show up before the scale moves. Trends matter more than any single day.
        </AppText>
        {pts.length > 1 ? <Sparkline values={pts} /> : (
          <AppText color={colors.inkSoft} style={{ marginBottom: space.md }}>
            Log your weight on two different days to see a trend.
          </AppText>
        )}
        <View style={styles.weightRow}>
          <TextInput
            value={value}
            onChangeText={setValue}
            keyboardType="decimal-pad"
            placeholder={`Today’s weight (${unit})`}
            placeholderTextColor={colors.inkSoft}
            accessibilityLabel={`Today’s weight in ${unit === 'kg' ? 'kilograms' : 'pounds'}`}
            style={[styles.weightInput, { outlineStyle: 'none' } as object]}
          />
          <Button label="Save" onPress={save} loading={busy} disabled={!value} style={{ paddingHorizontal: space.lg, flexShrink: 0 }} />
        </View>
        {msg ? (
          <AppText variant="small" color={colors.inkSoft} style={{ marginTop: space.sm }}>
            {msg}
          </AppText>
        ) : null}
      </Card>
    </>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const W = 300;
  const H = 100;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const xy = values.map((v, i) => [(i / (values.length - 1)) * (W - 16) + 8, H - 10 - ((v - min) / span) * (H - 20)] as const);
  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} style={{ marginBottom: space.md }}>
      <Polyline points={xy.map((p) => p.join(',')).join(' ')} fill="none" stroke={colors.salmonDeep} strokeWidth={3} strokeLinejoin="round" />
      {xy.map(([x, y], i) => (
        <Circle key={i} cx={x} cy={y} r={i === xy.length - 1 ? 5 : 3} fill={colors.salmonDeep} />
      ))}
    </Svg>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginVertical: space.md },
  stats: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.xl, paddingVertical: space.md, marginBottom: space.md },
  divider: { width: 1, backgroundColor: colors.border },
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
  weightRow: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  weightInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    fontSize: 17,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
});
