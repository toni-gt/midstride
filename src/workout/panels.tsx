import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { ExerciseArt } from '@/components/art';
import { AppText, Button, Card, Chip, shadow } from '@/components/ui';
import { VERSION_LABEL } from '@/lib/plan';
import { buildSingle, CustomWorkout, Focus, listCustom, loadCustom, customToItems, SessionItem } from './api';
import { toDisplay, unitLabel } from './session';
import { useStartWorkout } from './useStart';
import { colors, radius, space } from '@/theme';

const FOCUSES: { v: Focus; label: string; blurb: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { v: 'full_body', label: 'Full body', blurb: 'A bit of everything', icon: 'body-outline' },
  { v: 'upper', label: 'Upper body', blurb: 'Arms, back, chest, shoulders', icon: 'barbell-outline' },
  { v: 'lower', label: 'Lower body', blurb: 'Legs, glutes, hips', icon: 'walk-outline' },
  { v: 'glutes', label: 'Glutes & legs', blurb: 'Hip thrusts, hinges and hip work', icon: 'flame-outline' },
  { v: 'gym', label: 'Gym machines', blurb: 'Machines and cables, head to toe', icon: 'fitness-outline' },
  { v: 'core_balance', label: 'Core & balance', blurb: 'Steadiness and a strong middle', icon: 'footsteps-outline' },
  { v: 'gentle', label: 'Gentle mobility', blurb: 'Loosen up on a low day', icon: 'leaf-outline' },
];

function prescription(i: SessionItem) {
  const range = i.reps_min === i.reps_max ? `${i.reps_min}` : `${i.reps_min}–${i.reps_max}`;
  return `${i.sets > 1 ? `${i.sets} × ` : ''}${range} ${i.measure === 'seconds' ? 'sec' : 'reps'}`;
}

export function ItemRow({ item, units }: { item: SessionItem; units: 'metric' | 'imperial' }) {
  const v = VERSION_LABEL[item.kind];
  const w = item.uses_load && item.target_weight_kg != null ? ` · ${toDisplay(item.target_weight_kg, units)} ${unitLabel(units)}` : '';
  return (
    <View style={styles.row}>
      <ExerciseArt name={item.name} kind={item.kind} category={item.category} size={52} />
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong">
          {item.name}
          {v ? ` · ${v}` : ''}
        </AppText>
        <AppText variant="small" color={colors.inkSoft}>
          {prescription(item)}
          {w}
        </AppText>
      </View>
    </View>
  );
}

// ---------- Single workout: pick a focus and length, get a one-off session ----------

export function SinglePanel({ units }: { units: 'metric' | 'imperial' }) {
  const [focus, setFocus] = useState<Focus | null>(null);
  const [minutes, setMinutes] = useState(20);
  const [built, setBuilt] = useState<{ title: string; items: SessionItem[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { start, starting, error: startError } = useStartWorkout();

  const build = async (f: Focus, m: number) => {
    setBusy(true);
    setError(null);
    try {
      setBuilt(await buildSingle(f, m));
    } catch (e) {
      setError((e as { message?: string })?.message ?? 'Could not build a workout');
    } finally {
      setBusy(false);
    }
  };

  if (built) {
    return (
      <View>
        <AppText variant="small" color={colors.salmonDeep} style={styles.kicker}>
          SINGLE WORKOUT · {minutes} MIN
        </AppText>
        <AppText variant="title" style={{ marginBottom: space.md }}>
          {built.title}
        </AppText>
        {built.items.map((i) => (
          <ItemRow key={i.key} item={i} units={units} />
        ))}
        <AppText variant="small" color={colors.inkSoft} style={{ marginVertical: space.sm }}>
          Doesn’t change your plan. Weights you lift here still count toward your progress.
        </AppText>
        {error || startError ? <AppText color={colors.danger}>{error ?? startError}</AppText> : null}
        <Button label="Start this workout" onPress={() => start({ source: 'single', title: built.title, items: built.items })} loading={starting} style={{ ...shadow, marginTop: space.sm }} />
        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>
          <Button label="Shuffle" variant="secondary" onPress={() => focus && build(focus, minutes)} loading={busy} style={{ flex: 1 }} />
          <Button label="Change" variant="quiet" onPress={() => setBuilt(null)} style={{ flex: 1 }} />
        </View>
      </View>
    );
  }

  return (
    <View>
      <AppText variant="heading" style={{ marginBottom: space.sm }}>
        What would you like to work on?
      </AppText>
      {FOCUSES.map((f) => {
        const on = focus === f.v;
        return (
          <Pressable
            key={f.v}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${f.label}. ${f.blurb}`}
            onPress={() => setFocus(f.v)}
            style={[styles.focus, on && { borderColor: colors.salmonDeep, backgroundColor: colors.pinkSoft }]}
          >
            <View style={[styles.focusIcon, on && { backgroundColor: colors.salmonDeep }]}>
              <Ionicons name={f.icon} size={22} color={on ? colors.white : colors.salmonDeep} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong">{f.label}</AppText>
              <AppText variant="small" color={colors.inkSoft}>
                {f.blurb}
              </AppText>
            </View>
          </Pressable>
        );
      })}
      <AppText variant="heading" style={{ marginTop: space.md, marginBottom: space.sm }}>
        How long?
      </AppText>
      <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap', marginBottom: space.lg }}>
        {[10, 20, 30, 45].map((m) => (
          <Chip key={m} label={`${m} min`} selected={minutes === m} onPress={() => setMinutes(m)} />
        ))}
      </View>
      {error ? <AppText color={colors.danger}>{error}</AppText> : null}
      <Button label="Build my workout" onPress={() => focus && build(focus, minutes)} disabled={!focus} loading={busy} />
    </View>
  );
}

// ---------- Custom workouts: saved routines she builds herself ----------

export function CustomPanel() {
  const router = useRouter();
  const [list, setList] = useState<CustomWorkout[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);
  const { start, error: startError } = useStartWorkout();

  useFocusEffect(
    useCallback(() => {
      listCustom()
        .then((l) => {
          setError(null);
          setList(l);
        })
        .catch((e) => setError(e?.message ?? 'Could not load your workouts'));
    }, []),
  );

  const startCustom = async (w: CustomWorkout) => {
    setStartingId(w.id);
    try {
      const { name, rows } = await loadCustom(w.id);
      await start({ source: 'custom', title: name, items: await customToItems(rows) });
    } catch (e) {
      setError((e as { message?: string })?.message ?? 'Could not start');
    } finally {
      setStartingId(null);
    }
  };

  return (
    <View>
      <Button label="＋ Create a workout" onPress={() => router.push({ pathname: '/custom/[id]', params: { id: 'new' } })} style={{ marginBottom: space.lg }} />
      {error || startError ? <AppText color={colors.danger}>{error ?? startError}</AppText> : null}
      {!list ? (
        <ActivityIndicator color={colors.salmonDeep} />
      ) : list.length === 0 ? (
        <Card style={{ alignItems: 'center' }}>
          <Ionicons name="create-outline" size={36} color={colors.salmon} />
          <AppText variant="heading" style={{ marginTop: space.sm }}>
            Your own routines
          </AppText>
          <AppText color={colors.inkSoft} style={{ textAlign: 'center' }}>
            Pick the exercises you love, set your sets and reps, and save it to use any time.
          </AppText>
        </Card>
      ) : (
        list.map((w) => {
          const n = w.custom_workout_exercises?.[0]?.count ?? 0;
          return (
            <View key={w.id} style={[styles.custom, shadow]}>
              <View style={{ flex: 1 }}>
                <AppText variant="bodyStrong">{w.name}</AppText>
                <AppText variant="small" color={colors.inkSoft}>
                  {n} exercise{n === 1 ? '' : 's'}
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Edit ${w.name}`}
                onPress={() => router.push({ pathname: '/custom/[id]', params: { id: w.id } })}
                style={styles.edit}
                hitSlop={6}
              >
                <Ionicons name="create-outline" size={22} color={colors.salmonDeep} />
              </Pressable>
              <Button label="Start" onPress={() => startCustom(w)} loading={startingId === w.id} disabled={n === 0} style={{ minHeight: 48, paddingHorizontal: space.md }} />
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  kicker: { fontWeight: '700', letterSpacing: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.sm, marginBottom: space.sm },
  focus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.border,
    padding: space.md,
    marginBottom: space.sm,
  },
  focusIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.pinkSoft, alignItems: 'center', justifyContent: 'center' },
  custom: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.md, marginBottom: space.sm },
  edit: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
});
