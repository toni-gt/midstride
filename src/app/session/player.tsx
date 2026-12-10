import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArtBanner, DemoPair, ExerciseArt } from '@/components/art';
import { demoFor } from '@/content/demos';
import { AppText, Button, shadow } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { syncIsland } from '@/lib/island';
import { supabase } from '@/lib/supabase';
import { VERSION_LABEL } from '@/lib/plan';
import {
  applySwap,
  deleteSet,
  discardWorkout,
  isMachine,
  isWorkSet,
  loadMachineNotes,
  LoggedSet,
  logSet,
  SessionItem,
  swapOptions,
  SwapOption,
  saveMachineNote,
  updateSet,
} from '@/workout/api';
import { ActiveSession, toDisplay, toDisplayFor, toKg, unitLabel, useSession } from '@/workout/session';
import { colors, radius, space } from '@/theme';

// The whole workout on one scrolling page. Each exercise: its demo, a big row per set with the
// suggested numbers (tap a number to change it) and a "Did it" button, then one effort question
// once its sets are done, then a peek at the next exercise. A round rest timer floats on top.

/** "How many more reps could you do?" → reps in reserve, which drives progression. */
const EFFORT = [
  { rir: 0, label: '0' },
  { rir: 1, label: '1' },
  { rir: 2, label: '2' },
  { rir: 4, label: '3+' },
];

const LEVEL_WORD: Record<string, string> = { seated: 'Seated', standing: 'Standing', low_impact: 'Gentler', harder: 'Harder' };
const REST_STEP = 15;
const REST_MAX = 600;

function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function clock(totalSeconds: number, hours = false) {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return hours ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${Math.floor(s / 60)}:${ss}`;
}

function restLabel(sec: number) {
  if (sec <= 0) return 'No rest';
  return sec < 60 ? `${sec} sec` : `${clock(sec)} min`;
}

function range(item: SessionItem) {
  return item.reps_min === item.reps_max ? `${item.reps_min}` : `${item.reps_min}–${item.reps_max}`;
}

/** What she typed, as a number: commas count as decimal points, blank or junk is null. */
function num(text: string | undefined): number | null {
  if (text == null) return null;
  const v = parseFloat(text.replace(',', '.'));
  return Number.isFinite(v) ? v : null;
}

/** Clock time for timers (outside render, so the lint rule on impure calls is satisfied). */
const nowMs = () => Date.now();

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10));
const thousands = (v: number) => Math.round(v).toLocaleString('en-US');

type Draft = { w?: string; r?: string };

export default function Player() {
  useKeepAwake();
  const router = useRouter();
  const { session: auth } = useAuth();
  const { session, update, clear } = useSession();
  const now = useNow(250);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const sectionY = useRef<Record<string, number>>({});

  // Typed values, by row: `${itemKey}:${setNo}` for sets not yet done, `id:${setId}` for done ones.
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [rest, setRest] = useState<{ endsAt: number; total: number; itemKey: string } | null>(null);
  const [hold, setHold] = useState<{ endsAt: number; seconds: number; row: string } | null>(null);
  const [noteOpen, setNoteOpen] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'none' | 'edit' | 'swap' | 'end'>('none');
  const [editFor, setEditFor] = useState<string | null>(null);
  const [swaps, setSwaps] = useState<SwapOption[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [visible, setVisible] = useState(0);
  // The next exercise slides up from the bottom once one is finished, with the rest countdown.
  const [upNext, setUpNext] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const [upNextY] = useState(() => new Animated.Value(600));
  useEffect(() => {
    if (upNext) {
      upNextY.setValue(600);
      Animated.spring(upNextY, { toValue: 0, useNativeDriver: true, bounciness: 4, speed: 14 }).start();
    }
  }, [upNext, upNextY]);
  // Saved machine settings ("seat 4, pad 2"), by exercise id
  const [machineNotes, setMachineNotes] = useState<Record<string, string>>({});
  const machineIds = (session?.items ?? []).filter(isMachine).map((i) => i.exercise_id).join(',');
  useEffect(() => {
    if (!machineIds) return;
    let live = true;
    loadMachineNotes(machineIds.split(','))
      .then((n) => live && setMachineNotes((m) => ({ ...n, ...m })))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [machineIds]);

  // The island outside the app (Dynamic Island / pinned Android card): her current exercise, set and rest.
  const restEndsAt = rest?.endsAt ?? null;
  const restTotal = rest?.total ?? 0;
  useEffect(() => {
    if (!session) return;
    const live = session.items.filter((i) => !session.skipped.includes(i.key));
    const cur = live.find((i) => (session.logged[i.key]?.length ?? 0) < i.sets);
    if (!cur) return; // all done: the finish screen ends it
    const totalSets = live.reduce((n, i) => n + i.sets, 0);
    const doneSets = live.reduce((n, i) => n + Math.min(i.sets, session.logged[i.key]?.length ?? 0), 0);
    const setNo = Math.min(cur.sets, (session.logged[cur.key]?.length ?? 0) + 1);
    syncIsland({
      title: session.title,
      exercise: cur.name,
      detail: `Set ${setNo} of ${cur.sets} · Exercise ${live.indexOf(cur) + 1} of ${live.length}`,
      progress: totalSets ? doneSets / totalSets : 0,
      startedAt: session.startedAt,
      restStartAt: restEndsAt ? restEndsAt - restTotal * 1000 : null,
      restEndsAt,
    });
  }, [session, restEndsAt, restTotal]);

  // Rest and hold timers end on their own, with a buzz.
  useEffect(() => {
    if (rest && now >= rest.endsAt) {
      if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      const t = setTimeout(() => setRest(null), 0);
      return () => clearTimeout(t);
    }
  }, [now, rest]);
  useEffect(() => {
    if (hold && now >= hold.endsAt) {
      if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      const h = hold;
      const t = setTimeout(() => {
        setDrafts((d) => ({ ...d, [h.row]: { ...d[h.row], r: String(h.seconds) } }));
        setHold(null);
      }, 0);
      return () => clearTimeout(t);
    }
  }, [now, hold]);

  if (!session) {
    return (
      <SafeAreaView style={[styles.screen, { justifyContent: 'center', padding: space.lg }]}>
        <AppText variant="heading" style={{ textAlign: 'center', marginBottom: space.md }}>
          No workout in progress
        </AppText>
        <Button label="Back to my plan" onPress={() => router.replace('/workout')} />
      </SafeAreaView>
    );
  }

  const s: ActiveSession = session;
  const units = s.units;
  const allLogged = Object.values(s.logged).flat();
  const loggedSets = allLogged.length;
  const volumeKg = allLogged.reduce((n, l) => n + (l.weight_kg ?? 0) * l.reps, 0);
  const totalReps = s.items.reduce((n, i) => (i.measure === 'seconds' ? n : n + (s.logged[i.key] ?? []).reduce((m, l) => m + l.reps, 0)), 0);
  const allDone = s.items.every((i) => (s.logged[i.key]?.length ?? 0) >= i.sets || s.skipped.includes(i.key));
  const editItem = s.items.find((i) => i.key === editFor) ?? null;

  const setDraft = (row: string, patch: Draft) => setDrafts((d) => ({ ...d, [row]: { ...d[row], ...patch } }));

  /** What a not-yet-done row suggests: what she did last set, else the plan's target. */
  const suggested = (item: SessionItem) => {
    const last = (s.logged[item.key] ?? []).at(-1);
    const kg = last?.weight_kg ?? item.target_weight_kg;
    return {
      w: item.uses_load && kg != null ? fmt(toDisplayFor(kg, units, isMachine(item))) : '',
      r: last ? String(last.reps) : '',
    };
  };

  const scrollTo = (key: string) => {
    const y = sectionY.current[key];
    if (y != null) scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y + 160;
    let idx = 0;
    s.items.forEach((it, i) => {
      if ((sectionY.current[it.key] ?? Infinity) <= y) idx = i;
    });
    if (idx !== visible) setVisible(idx);
  };

  /** kg ↔ lb: converts every typed weight and saves it as her setting. */
  const switchUnits = (to: 'metric' | 'imperial') => {
    if (to === units) return;
    setDrafts((d) => {
      const out: Record<string, Draft> = {};
      for (const [k, v] of Object.entries(d)) {
        const w = num(v.w);
        out[k] = w == null ? v : { ...v, w: fmt(toDisplay(toKg(w, units), to)) };
      }
      return out;
    });
    update((x) => ({ ...x, units: to }));
    supabase
      .from('profiles')
      .update({ units: to })
      .eq('id', auth?.user.id ?? '')
      .then(({ error: e }) => {
        if (e) setError('Could not save your units. They will apply to this workout.');
      });
  };

  /** Save the next set of `item`: what she typed, else the suggestion, else the top of the rep range. */
  const doSet = async (item: SessionItem, idx: number): Promise<boolean> => {
    if (!auth) return false;
    const logged = s.logged[item.key] ?? [];
    const setNo = logged.length + 1;
    const row = `${item.key}:${setNo}`;
    const sug = suggested(item);
    const d = drafts[row] ?? {};
    const reps = num(d.r ?? sug.r) ?? item.reps_max;
    const weight = item.uses_load && isWorkSet(item) ? num(d.w ?? sug.w) : null;
    if (reps <= 0) {
      setError(`Type how many ${item.measure === 'seconds' ? 'seconds' : 'reps'} you did.`);
      return false;
    }
    setBusy(row);
    setError(null);
    try {
      const kg = weight != null && weight > 0 ? toKg(weight, units) : null;
      const r = Math.round(reps);
      const id = await logSet(auth.user.id, s.workoutId, item, setNo, r, kg, null);
      update((x) => ({
        ...x,
        index: idx,
        logged: { ...x.logged, [item.key]: [...(x.logged[item.key] ?? []), { id, set_no: setNo, reps: r, weight_kg: kg, rir: null }] },
        skipped: x.skipped.filter((k) => k !== item.key),
      }));
      if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      const lastOfWorkout = setNo >= item.sets && !s.items.slice(idx + 1).some((i) => !s.skipped.includes(i.key));
      if (item.rest_seconds > 0 && !lastOfWorkout) {
        setRest({ endsAt: nowMs() + item.rest_seconds * 1000, total: item.rest_seconds, itemKey: item.key });
      }
      // Warm-ups and stretches have no effort question: move on when they're done.
      if (setNo >= item.sets && !isWorkSet(item)) {
        const after = s.items.slice(idx + 1).find((i) => !s.skipped.includes(i.key));
        if (after) setTimeout(() => setUpNext(after.key), 300);
      }
      return true;
    } catch (e) {
      setError((e as { message?: string })?.message ?? 'Could not save that set');
      return false;
    } finally {
      setBusy(null);
    }
  };

  /** "Log all sets": save every remaining set of this exercise as shown on screen. */
  const logAll = async (item: SessionItem, idx: number) => {
    if (!auth) return;
    const done = s.logged[item.key] ?? [];
    const sug = suggested(item);
    let prev = { w: sug.w, r: sug.r || String(item.reps_max) };
    const saved: LoggedSet[] = [];
    setBusy(`all:${item.key}`);
    setError(null);
    try {
      for (let setNo = done.length + 1; setNo <= item.sets; setNo++) {
        const d = drafts[`${item.key}:${setNo}`] ?? {};
        const w = d.w ?? prev.w;
        const r = d.r ?? prev.r;
        prev = { w, r };
        const reps = Math.round(num(r) ?? item.reps_max);
        const weight = item.uses_load && isWorkSet(item) ? num(w) : null;
        const kg = weight != null && weight > 0 ? toKg(weight, units) : null;
        const id = await logSet(auth.user.id, s.workoutId, item, setNo, reps, kg, null);
        saved.push({ id, set_no: setNo, reps, weight_kg: kg, rir: null });
      }
    } catch (e) {
      setError((e as { message?: string })?.message ?? 'Could not save those sets');
    } finally {
      setBusy(null);
      if (saved.length) {
        update((x) => ({
          ...x,
          index: idx,
          logged: { ...x.logged, [item.key]: [...(x.logged[item.key] ?? []), ...saved] },
          skipped: x.skipped.filter((k) => k !== item.key),
        }));
        // Warm-ups and stretches have no effort question: show what's next right away.
        if (done.length + saved.length >= item.sets && !isWorkSet(item)) {
          const after = s.items.slice(idx + 1).find((i) => !s.skipped.includes(i.key));
          if (after) setTimeout(() => setUpNext(after.key), 300);
        }
      }
    }
  };

  /** One answer per exercise, saved on each of its sets (progression reads the average). */
  const answerEffort = async (item: SessionItem, idx: number, rir: number) => {
    const sets = s.logged[item.key] ?? [];
    setBusy(`effort:${item.key}`);
    try {
      await Promise.all(sets.map((l) => updateSet(l.id, { rir })));
      update((x) => ({ ...x, logged: { ...x.logged, [item.key]: (x.logged[item.key] ?? []).map((l) => ({ ...l, rir })) } }));
      const after = s.items.slice(idx + 1).find((i) => !s.skipped.includes(i.key));
      if (after) setTimeout(() => setUpNext(after.key), 250);
    } catch (e) {
      setError((e as { message?: string })?.message ?? 'Could not save that');
    } finally {
      setBusy(null);
    }
  };

  /** She changed a done set's numbers: save the fix. */
  const saveEdit = async (item: SessionItem, l: LoggedSet) => {
    const d = drafts[`id:${l.id}`];
    if (!d) return;
    const reps = d.r != null ? num(d.r) : l.reps;
    const w = d.w != null ? num(d.w) : null;
    const kg = d.w != null ? (w != null && w > 0 ? toKg(w, units) : null) : l.weight_kg;
    if (reps == null || reps <= 0) {
      setError('That set needs a number.');
      return;
    }
    if (Math.round(reps) === l.reps && kg === l.weight_kg) return;
    try {
      await updateSet(l.id, { reps: Math.round(reps), weight_kg: kg });
      update((x) => ({
        ...x,
        logged: {
          ...x.logged,
          [item.key]: (x.logged[item.key] ?? []).map((v) => (v.id === l.id ? { ...v, reps: Math.round(reps), weight_kg: kg } : v)),
        },
      }));
    } catch (e) {
      setError((e as { message?: string })?.message ?? 'Could not update that set');
    }
  };

  /** "Redo": takes the set back off (only the last done set of an exercise). */
  const redo = async (item: SessionItem, l: LoggedSet) => {
    try {
      await deleteSet(l.id);
      setDrafts((d) => ({ ...d, [`${item.key}:${l.set_no}`]: { w: l.weight_kg != null ? fmt(toDisplay(l.weight_kg, units)) : undefined, r: String(l.reps) } }));
      update((x) => ({
        ...x,
        logged: { ...x.logged, [item.key]: (x.logged[item.key] ?? []).filter((v) => v.id !== l.id).map((v, i) => ({ ...v, set_no: i + 1 })) },
      }));
    } catch (e) {
      setError((e as { message?: string })?.message ?? 'Could not undo that set');
    }
  };

  const changeSets = (item: SessionItem, by: number) =>
    update((x) => ({
      ...x,
      items: x.items.map((i) =>
        i.key === item.key ? { ...i, sets: Math.max(Math.max(1, x.logged[i.key]?.length ?? 0), Math.min(10, i.sets + by)) } : i,
      ),
    }));

  const changeRest = (key: string, by: number) =>
    update((x) => ({
      ...x,
      items: x.items.map((i) => (i.key === key ? { ...i, rest_seconds: Math.max(0, Math.min(REST_MAX, i.rest_seconds + by)) } : i)),
    }));

  /** Rest running now: add or take off time. */
  const nudgeRest = (by: number) =>
    setRest((r) => {
      if (!r) return r;
      const endsAt = r.endsAt + by * 1000;
      return endsAt <= Date.now() ? null : { ...r, endsAt, total: Math.max(1, r.total + by) };
    });

  const toggleSkip = (item: SessionItem) =>
    update((x) => ({ ...x, skipped: x.skipped.includes(item.key) ? x.skipped.filter((k) => k !== item.key) : [...x.skipped, item.key] }));

  const openSwap = async (item: SessionItem) => {
    setEditFor(item.key);
    setSheet('swap');
    setSwaps(null);
    try {
      // Don't offer an exercise that's already elsewhere in this workout.
      const inSession = new Set(s.items.filter((i) => i.key !== item.key).map((i) => i.exercise_id));
      setSwaps((await swapOptions(item)).filter((o) => !inSession.has(o.exercise_id)));
    } catch (e) {
      setSwaps([]);
      setError((e as { message?: string })?.message ?? 'Could not load alternatives');
    }
  };

  const chooseSwap = async (opt: SwapOption) => {
    if (!editItem) return;
    setBusy('swap');
    try {
      const nextItem = await applySwap(editItem, opt);
      update((x) => ({ ...x, items: x.items.map((i) => (i.key === editItem.key ? nextItem : i)) }));
      setEditFor(nextItem.key);
      setSheet('none');
    } catch (e) {
      setError((e as { message?: string })?.message ?? 'Could not swap');
    } finally {
      setBusy(null);
    }
  };

  const discard = async () => {
    setBusy('discard');
    try {
      await discardWorkout(s.workoutId);
    } catch {
      // Already gone or offline: clear it on the phone either way.
    }
    clear();
    router.replace('/workout');
  };

  const restLeft = rest ? (rest.endsAt - now) / 1000 : 0;
  const holdLeft = hold ? (hold.endsAt - now) / 1000 : 0;
  const restItem = rest ? s.items.find((i) => i.key === rest.itemKey) : null;
  const upNextItem = upNext ? s.items.find((i) => i.key === upNext) ?? null : null;

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      {/* Top bar */}
      <View style={styles.top}>
        <Pressable accessibilityRole="button" onPress={() => setSheet('end')} style={styles.pill} hitSlop={6}>
          <AppText variant="bodyStrong">Exit</AppText>
        </Pressable>
        <View style={styles.unitToggle} accessibilityRole="radiogroup" accessibilityLabel="Weight units">
          {(['metric', 'imperial'] as const).map((u) => {
            const on = units === u;
            return (
              <Pressable
                key={u}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={u === 'metric' ? 'Kilograms' : 'Pounds'}
                onPress={() => switchUnits(u)}
                hitSlop={6}
                style={[styles.unitOpt, on && styles.unitOptOn]}
              >
                <AppText style={styles.unitText} color={on ? colors.white : colors.inkSoft}>
                  {unitLabel(u)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.pill} accessibilityLabel={`Exercise ${visible + 1} of ${s.items.length}`}>
          <AppText variant="bodyStrong">
            Exercise {visible + 1}/{s.items.length}
          </AppText>
        </View>
      </View>

      {/* Stats */}
      <View style={styles.stats}>
        <Stat label="Time" value={clock((now - s.startedAt) / 1000, true)} />
        <View style={styles.dot} />
        <Stat label="Volume" value={`${thousands(toDisplay(volumeKg, units))} ${unitLabel(units)}`} />
        <View style={styles.dot} />
        <Stat label="Reps" value={String(totalReps)} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onScroll={onScroll}
          scrollEventThrottle={64}
        >
          {s.items.map((item, idx) => {
            const logged = s.logged[item.key] ?? [];
            const skipped = s.skipped.includes(item.key);
            const work = isWorkSet(item);
            const version = LEVEL_WORD[item.kind];
            const done = logged.length >= item.sets;
            const unitWord = item.measure === 'seconds' ? 'sec' : 'reps';
            const sug = suggested(item);
            const showWeight = item.uses_load && work;
            const needsEffort = work && done && logged.some((l) => l.rir == null);
            const effortDone = work && done && !needsEffort;
            const after = s.items.slice(idx + 1).find((i) => !s.skipped.includes(i.key));
            const tag = item.category === 'warmup' ? 'WARM-UP' : item.category === 'stretch' ? 'COOL-DOWN' : item.category === 'mobility' ? 'MOBILITY' : null;
            return (
              <View
                key={item.key}
                onLayout={(e) => {
                  sectionY.current[item.key] = e.nativeEvent.layout.y;
                }}
                style={{ gap: space.sm }}
              >
                {/* One title per exercise, above clean photos (no label on top of the pictures). */}
                <View style={styles.titleRow}>
                  <View style={{ flex: 1 }}>
                    {tag ? (
                      <AppText style={{ fontSize: 11, lineHeight: 14, fontWeight: '800', letterSpacing: 0.6 }} color={colors.salmonDeep}>
                        {tag}
                      </AppText>
                    ) : null}
                    <AppText variant="heading" accessibilityRole="header" numberOfLines={2}>
                      {item.name}
                      {version ? <AppText variant="heading" color={colors.inkSoft}>{` · ${version}`}</AppText> : null}
                    </AppText>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${item.name}`}
                    onPress={() => {
                      setEditFor(item.key);
                      setSheet('edit');
                    }}
                    style={styles.editPill}
                    hitSlop={6}
                  >
                    <AppText variant="bodyStrong" color={colors.white}>
                      Edit
                    </AppText>
                  </Pressable>
                </View>
                <View style={styles.media}>
                  {demoFor(item.name, item.kind) ? (
                    <DemoPair name={item.name} kind={item.kind} />
                  ) : (
                    <ArtBanner seed={item.name} height={170} style={{ alignItems: 'center', justifyContent: 'center' }}>
                      <ExerciseArt name={item.name} seed={item.name + 'x'} category={item.category} size={96} />
                    </ArtBanner>
                  )}
                </View>

                {skipped ? (
                  <View style={styles.skippedBox}>
                    <AppText color={colors.inkSoft} style={{ flex: 1 }}>
                      Skipped
                    </AppText>
                    <Pressable accessibilityRole="button" onPress={() => toggleSkip(item)} hitSlop={8}>
                      <AppText variant="bodyStrong" color={colors.salmonDeep}>
                        Undo
                      </AppText>
                    </Pressable>
                  </View>
                ) : (
                  <>
                    {isMachine(item) && item.category !== 'cardio' ? (
                      <View style={styles.machineRow}>
                        <Ionicons name="options-outline" size={18} color={colors.salmonDeep} />
                        <TextInput
                          value={machineNotes[item.exercise_id] ?? ''}
                          onChangeText={(t) => setMachineNotes((m) => ({ ...m, [item.exercise_id]: t.slice(0, 80) }))}
                          onBlur={() => saveMachineNote(item.exercise_id, machineNotes[item.exercise_id] ?? '').catch(() => setError('Could not save your machine setup.'))}
                          placeholder="Machine setup, e.g. seat 4, pad 2"
                          placeholderTextColor={colors.inkSoft}
                          accessibilityLabel={`Machine setup for ${item.name}`}
                          returnKeyType="done"
                          style={styles.machineInput}
                        />
                      </View>
                    ) : null}
                    {/* Set ladder: one card, a numbered step per set (✓ when done), the current set outlined. */}
                    <View style={styles.ladder}>
                    {Array.from({ length: item.sets }, (_, i) => {
                      const l = logged[i];
                      const setNo = i + 1;
                      const isNext = i === logged.length;
                      const row = l ? `id:${l.id}` : `${item.key}:${setNo}`;
                      const d = drafts[row] ?? {};
                      const wText = d.w ?? (l ? (l.weight_kg != null ? fmt(toDisplay(l.weight_kg, units)) : '') : sug.w);
                      const rText = d.r ?? (l ? String(l.reps) : sug.r);
                      const holding = hold?.row === row;
                      const tone = l ? 'done' : isNext ? 'next' : 'later';
                      const ink = tone === 'next' ? colors.ink : colors.inkSoft;
                      return (
                        <View key={row} style={[styles.rung, i > 0 && tone !== 'next' && styles.rungLine, tone === 'next' && styles.rungNext]}>
                          <View style={[styles.step, tone === 'done' && styles.stepDone, tone === 'next' && styles.stepNext]}>
                            {tone === 'done' ? (
                              <Ionicons name="checkmark" size={16} color={colors.white} />
                            ) : (
                              <AppText style={styles.stepText} color={tone === 'next' ? colors.white : colors.inkSoft}>
                                {setNo}
                              </AppText>
                            )}
                          </View>
                          <View style={{ flex: 1 }}>
                            <View style={styles.valueLine}>
                              {showWeight ? (
                                <>
                                  <TextInput
                                    value={wText}
                                    onChangeText={(t) => setDraft(row, { w: t })}
                                    onEndEditing={() => (l ? saveEdit(item, l) : undefined)}
                                    keyboardType="decimal-pad"
                                    inputMode="decimal"
                                    selectTextOnFocus
                                    maxLength={6}
                                    placeholder="--"
                                    placeholderTextColor={colors.inkSoft}
                                    accessibilityLabel={`Set ${setNo} weight in ${unitLabel(units)}`}
                                    style={[styles.bigInput, { color: ink }]}
                                  />
                                  <AppText style={styles.unit} color={colors.inkSoft}>
                                    {unitLabel(units)}
                                  </AppText>
                                  <AppText style={styles.times} color={colors.salmon}>
                                    ×
                                  </AppText>
                                </>
                              ) : null}
                              <TextInput
                                value={holding ? String(Math.ceil(holdLeft)) : rText}
                                onChangeText={(t) => setDraft(row, { r: t })}
                                onEndEditing={() => (l ? saveEdit(item, l) : undefined)}
                                editable={!holding}
                                keyboardType="number-pad"
                                inputMode="numeric"
                                selectTextOnFocus
                                maxLength={3}
                                placeholder={l ? '--' : range(item)}
                                placeholderTextColor={ink}
                                accessibilityLabel={`Set ${setNo} ${unitWord}`}
                                style={[styles.bigInput, { color: ink }]}
                              />
                              <AppText style={styles.unit} color={colors.inkSoft}>
                                {unitWord}
                              </AppText>
                              {item.measure === 'seconds' && !l && isNext ? (
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel={holding ? 'Stop hold timer' : 'Start hold timer'}
                                  onPress={() => {
                                    if (holding && hold) {
                                      setDraft(row, { r: String(Math.max(1, Math.round(hold.seconds - holdLeft))) });
                                      setHold(null);
                                    } else {
                                      const secs = Math.max(1, Math.round(num(rText) ?? item.reps_max));
                                      setHold({ endsAt: Date.now() + secs * 1000, seconds: secs, row });
                                    }
                                  }}
                                  hitSlop={6}
                                  style={styles.holdBtn}
                                >
                                  <Ionicons name={holding ? 'stop' : 'timer-outline'} size={18} color={colors.salmonDeep} />
                                </Pressable>
                              ) : null}
                            </View>
                            {isNext ? (
                              <AppText style={styles.aim} color={colors.inkSoft}>
                                TAP TO EDIT
                              </AppText>
                            ) : null}
                          </View>
                          {l ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Set ${setNo} done. Redo`}
                              onPress={() => (i === logged.length - 1 ? redo(item, l) : setError('Redo the last set first.'))}
                              hitSlop={8}
                              style={styles.redo}
                            >
                              <AppText variant="small" style={{ fontWeight: '700' }} color={colors.salmonDeep}>
                                Redo
                              </AppText>
                            </Pressable>
                          ) : isNext ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Did set ${setNo}`}
                              onPress={() => doSet(item, idx)}
                              disabled={busy != null}
                              style={({ pressed }) => [styles.doneBtn, pressed && { backgroundColor: colors.salmonPressed }]}
                            >
                              {busy === row ? <ActivityIndicator color={colors.white} /> : <Ionicons name="checkmark" size={26} color={colors.white} />}
                            </Pressable>
                          ) : null}
                        </View>
                      );
                    })}
                    </View>

                    {!done ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => logAll(item, idx)}
                        disabled={busy != null}
                        style={({ pressed }) => [styles.logAll, pressed && { backgroundColor: colors.pinkSoft }]}
                      >
                        <AppText variant="bodyStrong" color={colors.salmonDeep}>
                          Log all sets
                        </AppText>
                      </Pressable>
                    ) : null}

                    {needsEffort ? (
                      <View style={styles.effortBox}>
                        <AppText variant="bodyStrong" style={{ textAlign: 'center' }}>
                          How many more reps could you do?
                        </AppText>
                        <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center', marginBottom: space.md }}>
                          This sets your weights for next time.
                        </AppText>
                        <View style={styles.effortRow}>
                          {EFFORT.map((e) => (
                            <Pressable
                              key={e.rir}
                              accessibilityRole="button"
                              accessibilityLabel={`${e.label} more`}
                              onPress={() => answerEffort(item, idx, e.rir)}
                              disabled={busy != null}
                              style={({ pressed }) => [styles.effortBtn, pressed && { backgroundColor: colors.salmonDeep }]}
                            >
                              <AppText style={{ fontSize: 20, lineHeight: 26, fontWeight: '800' }}>{e.label}</AppText>
                            </Pressable>
                          ))}
                        </View>
                      </View>
                    ) : effortDone || (done && !work) ? (
                      <View style={styles.doneNote}>
                        <Ionicons name="checkmark-circle" size={20} color={colors.success} />
                        <AppText variant="bodyStrong">Exercise done</AppText>
                      </View>
                    ) : null}
                  </>
                )}

                {item.cue || item.instructions?.length ? (
                  <>
                    <Pressable accessibilityRole="button" accessibilityState={{ expanded: noteOpen === item.key }} onPress={() => setNoteOpen((n) => (n === item.key ? null : item.key))} style={styles.noteLink}>
                      <AppText variant="bodyStrong" color={colors.salmonDeep} style={{ textDecorationLine: 'underline' }}>
                        {noteOpen === item.key ? 'Hide how to do it' : 'How to do it'}
                      </AppText>
                    </Pressable>
                    {noteOpen === item.key ? (
                      <View style={styles.note}>
                        {item.cue ? (
                          <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.sm }}>
                            <Ionicons name="bulb-outline" size={18} color={colors.salmonDeep} />
                            <AppText style={{ flex: 1 }}>{item.cue}</AppText>
                          </View>
                        ) : null}
                        {item.instructions?.map((step, i) => (
                          <View key={i} style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.xs }}>
                            <AppText variant="bodyStrong" color={colors.salmonDeep}>
                              {i + 1}.
                            </AppText>
                            <AppText style={{ flex: 1 }}>{step}</AppText>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </>
                ) : null}

                {/* Next exercise */}
                {after ? (
                  <>
                    <AppText variant="bodyStrong" color={colors.salmonDeep}>
                      Next exercise
                    </AppText>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Go to ${after.name}`} onPress={() => scrollTo(after.key)} style={styles.nextCard}>
                      <ExerciseArt name={after.name} kind={after.kind} category={after.category} size={56} />
                      <View style={{ flex: 1 }}>
                        <AppText variant="bodyStrong">{after.name}</AppText>
                        <AppText variant="small" color={colors.inkSoft}>
                          {after.sets} sets × {range(after)} {after.measure === 'seconds' ? 'sec' : 'reps'}
                          {after.uses_load && after.target_weight_kg != null ? ` × ${fmt(toDisplayFor(after.target_weight_kg, units, isMachine(after)))} ${unitLabel(units)}` : ''}
                        </AppText>
                      </View>
                      <Ionicons name="chevron-down" size={20} color={colors.inkSoft} />
                    </Pressable>
                  </>
                ) : null}
                <View style={{ height: space.lg }} />
              </View>
            );
          })}

          <Button
            label={allDone ? 'Finish workout' : 'Finish'}
            onPress={() => (allDone ? router.replace('/session/finish') : setSheet('end'))}
            disabled={loggedSets === 0}
            style={{ ...shadow, minHeight: 52 }}
          />
        </ScrollView>
      </KeyboardAvoidingView>

      {error ? (
        <Pressable style={styles.errorWrap} onPress={() => setError(null)} accessibilityRole="button" accessibilityLabel={`${error}. Dismiss`}>
          <AppText color={colors.danger} style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </AppText>
        </Pressable>
      ) : null}

      {/* Round rest timer (between sets; between exercises the Up next card shows it) */}
      {rest && !upNext ? (
        <View style={styles.restLayer} pointerEvents="box-none">
          <Pressable accessibilityRole="button" accessibilityLabel={`Rest, ${Math.ceil(restLeft)} seconds left. Tap to skip`} onPress={() => setRest(null)} style={[styles.restCircle, shadow]}>
            <View style={[styles.restRing, { borderColor: colors.salmonDeep, opacity: 0.25 + 0.75 * Math.max(0, restLeft / rest.total) }]} />
            <AppText variant="small" color={colors.salmonDeep} style={{ fontWeight: '800' }}>
              Tap to skip
            </AppText>
            <AppText variant="bodyStrong" style={{ marginTop: 4 }}>
              Rest: {restLabel(rest.total)}
            </AppText>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginVertical: 2 }}>
              <Pressable accessibilityRole="button" accessibilityLabel="15 seconds less rest" onPress={() => nudgeRest(-REST_STEP)} hitSlop={6} style={styles.restNudge}>
                <AppText variant="bodyStrong" color={colors.salmonDeep}>
                  −15
                </AppText>
              </Pressable>
              <AppText style={styles.restTime} accessibilityElementsHidden>
                {clock(restLeft)}
              </AppText>
              <Pressable accessibilityRole="button" accessibilityLabel="15 seconds more rest" onPress={() => nudgeRest(REST_STEP)} hitSlop={6} style={styles.restNudge}>
                <AppText variant="bodyStrong" color={colors.salmonDeep}>
                  +15
                </AppText>
              </Pressable>
            </View>
            {restItem ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Change rest time for this exercise"
                onPress={() => {
                  setEditFor(restItem.key);
                  setSheet('edit');
                }}
                hitSlop={6}
                style={styles.restEdit}
              >
                <Ionicons name="pencil" size={18} color={colors.salmonDeep} />
              </Pressable>
            ) : null}
          </Pressable>
        </View>
      ) : null}

      {/* Up next: slides up once an exercise is finished, with the rest countdown */}
      {upNextItem ? (
        <Animated.View
          style={[styles.upNext, shadow, { paddingBottom: insets.bottom + space.lg, transform: [{ translateY: upNextY }] }]}
          accessibilityViewIsModal
        >
          <View style={styles.upNextHandle} />
          <View style={styles.upNextTop}>
            <AppText style={styles.upNextLabel} color={colors.salmonDeep}>
              UP NEXT
            </AppText>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setUpNext(null)} hitSlop={10} style={styles.upNextClose}>
              <Ionicons name="close" size={20} color={colors.inkSoft} />
            </Pressable>
          </View>
          <View style={styles.upNextRow}>
            <ExerciseArt name={upNextItem.name} kind={upNextItem.kind} category={upNextItem.category} size={64} />
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong">{upNextItem.name}</AppText>
              <AppText variant="small" color={colors.inkSoft}>
                {upNextItem.sets} sets × {range(upNextItem)} {upNextItem.measure === 'seconds' ? 'sec' : 'reps'}
                {upNextItem.uses_load && upNextItem.target_weight_kg != null
                  ? ` × ${fmt(toDisplayFor(upNextItem.target_weight_kg, units, isMachine(upNextItem)))} ${unitLabel(units)}`
                  : ''}
              </AppText>
            </View>
          </View>
          {rest ? (
            <View style={styles.upNextRest}>
              <AppText variant="small" color={colors.inkSoft} style={{ fontWeight: '700' }}>
                Rest
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
                <Pressable accessibilityRole="button" accessibilityLabel="15 seconds less rest" onPress={() => nudgeRest(-REST_STEP)} hitSlop={6} style={styles.restNudge}>
                  <AppText variant="bodyStrong" color={colors.salmonDeep}>
                    −15
                  </AppText>
                </Pressable>
                <AppText style={styles.restTime} accessibilityLabel={`${Math.ceil(restLeft)} seconds of rest left`}>
                  {clock(restLeft)}
                </AppText>
                <Pressable accessibilityRole="button" accessibilityLabel="15 seconds more rest" onPress={() => nudgeRest(REST_STEP)} hitSlop={6} style={styles.restNudge}>
                  <AppText variant="bodyStrong" color={colors.salmonDeep}>
                    +15
                  </AppText>
                </Pressable>
              </View>
              <View style={styles.upNextBar}>
                <View style={[styles.upNextFill, { width: `${Math.max(0, Math.min(100, (restLeft / rest.total) * 100))}%` }]} />
              </View>
            </View>
          ) : (
            <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center', marginBottom: space.md }}>
              Rest done. Ready when you are.
            </AppText>
          )}
          <Button
            label={rest ? 'Skip rest and start' : 'Start'}
            onPress={() => {
              const key = upNextItem.key;
              setRest(null);
              setUpNext(null);
              setTimeout(() => scrollTo(key), 50);
            }}
            style={{ minHeight: 52 }}
          />
        </Animated.View>
      ) : null}

      {/* Sheets */}
      <Modal visible={sheet !== 'none'} transparent animationType="slide" onRequestClose={() => setSheet('none')}>
        <Pressable style={styles.scrim} onPress={() => setSheet('none')} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          {sheet === 'edit' && editItem ? (
            <>
              <AppText variant="heading" style={{ marginBottom: space.md }}>
                {editItem.name}
              </AppText>
              <SheetRow label="Sets">
                <Stepper
                  value={`${editItem.sets}`}
                  a11y="sets"
                  onMinus={() => changeSets(editItem, -1)}
                  onPlus={() => changeSets(editItem, 1)}
                  minusDisabled={editItem.sets <= Math.max(1, s.logged[editItem.key]?.length ?? 0)}
                />
              </SheetRow>
              <SheetRow label="Rest between sets">
                <Stepper
                  value={restLabel(editItem.rest_seconds)}
                  a11y="rest"
                  onMinus={() => changeRest(editItem.key, -REST_STEP)}
                  onPlus={() => changeRest(editItem.key, REST_STEP)}
                  minusDisabled={editItem.rest_seconds <= 0}
                />
              </SheetRow>
              <Button
                label="Swap exercise"
                variant="secondary"
                onPress={() => openSwap(editItem)}
                disabled={(s.logged[editItem.key]?.length ?? 0) > 0}
                style={{ marginTop: space.md, marginBottom: space.sm }}
              />
              {(s.logged[editItem.key]?.length ?? 0) > 0 ? (
                <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center', marginBottom: space.sm }}>
                  You can swap before your first set.
                </AppText>
              ) : null}
              <Button
                label={s.skipped.includes(editItem.key) ? 'Undo skip' : 'Skip this exercise'}
                variant="quiet"
                onPress={() => {
                  toggleSkip(editItem);
                  setSheet('none');
                }}
                disabled={(s.logged[editItem.key]?.length ?? 0) >= editItem.sets}
              />
              <Button label="Done" onPress={() => setSheet('none')} style={{ marginTop: space.sm }} />
            </>
          ) : sheet === 'swap' && editItem ? (
            <>
              <AppText variant="heading">Swap {editItem.name}</AppText>
              <AppText variant="small" color={colors.inkSoft} style={{ marginBottom: space.sm }}>
                Easier or harder versions first, then other exercises for the same movement.
              </AppText>
              {!swaps ? (
                <ActivityIndicator color={colors.salmonDeep} />
              ) : swaps.length === 0 ? (
                <AppText color={colors.inkSoft}>No alternatives that fit your equipment.</AppText>
              ) : (
                <ScrollView style={{ maxHeight: 420 }}>
                  {swaps.map((o) => (
                    <Pressable
                      key={o.variation_id}
                      accessibilityRole="button"
                      accessibilityLabel={`${o.exercise}${VERSION_LABEL[o.kind] ? ` · ${VERSION_LABEL[o.kind]}` : ''}, ${o.level === 1 ? 'easier' : o.level === 3 ? 'harder' : o.same_exercise ? 'standard' : 'alternative'}`}
                      disabled={busy != null}
                      onPress={() => chooseSwap(o)}
                      style={styles.listRow}
                    >
                      <ExerciseArt name={o.exercise} kind={o.kind} category={o.category} size={44} />
                      <View style={{ flex: 1 }}>
                        <AppText variant="bodyStrong">
                          {o.exercise}
                          {VERSION_LABEL[o.kind] ? ` · ${VERSION_LABEL[o.kind]}` : ''}
                        </AppText>
                        {o.cue ? (
                          <AppText variant="small" color={colors.inkSoft}>
                            {o.cue}
                          </AppText>
                        ) : null}
                      </View>
                      <AppText variant="small" color={colors.salmonDeep} style={{ fontWeight: '700' }}>
                        {o.level === 1 ? 'Easier' : o.level === 3 ? 'Harder' : o.same_exercise ? 'Standard' : 'Alternative'}
                      </AppText>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </>
          ) : sheet === 'end' ? (
            <>
              <AppText variant="heading">{loggedSets > 0 ? 'Finish this workout?' : 'Leave this workout?'}</AppText>
              <AppText color={colors.inkSoft} style={{ marginBottom: space.md }}>
                {loggedSets > 0 ? `You’ve logged ${loggedSets} set${loggedSets === 1 ? '' : 's'}. Finishing now still counts.` : 'Nothing is logged yet.'}
              </AppText>
              {loggedSets > 0 ? (
                <Button
                  label="Finish now"
                  onPress={() => {
                    setSheet('none');
                    router.replace('/session/finish');
                  }}
                  style={{ marginBottom: space.sm }}
                />
              ) : null}
              <Button
                label="Pause and leave"
                variant="secondary"
                onPress={() => {
                  setSheet('none');
                  router.replace('/workout');
                }}
                style={{ marginBottom: space.sm }}
              />
              <Button label="Keep going" variant="quiet" onPress={() => setSheet('none')} />
              <Button label="Discard workout" variant="quiet" onPress={discard} loading={busy === 'discard'} />
              <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center' }}>
                Discarding deletes the sets you logged in this workout.
              </AppText>
            </>
          ) : null}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }} accessible accessibilityLabel={`${label} ${value}`}>
      <AppText variant="small" color={colors.inkSoft}>
        {label}
      </AppText>
      <AppText style={{ fontSize: 18, lineHeight: 24, fontWeight: '800' }}>{value}</AppText>
    </View>
  );
}

function SheetRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.sm }}>
      <AppText variant="bodyStrong">{label}</AppText>
      {children}
    </View>
  );
}

function Stepper({ value, a11y, onMinus, onPlus, minusDisabled }: { value: string; a11y: string; onMinus: () => void; onPlus: () => void; minusDisabled?: boolean }) {
  return (
    <View style={styles.stepper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Less ${a11y}`}
        accessibilityState={{ disabled: !!minusDisabled }}
        onPress={onMinus}
        disabled={minusDisabled}
        hitSlop={6}
        style={[styles.stepBtn, minusDisabled && { opacity: 0.35 }]}
      >
        <Ionicons name="remove" size={20} color={colors.salmonDeep} />
      </Pressable>
      <AppText variant="bodyStrong" style={{ minWidth: 72, textAlign: 'center' }} accessibilityLabel={`${a11y}: ${value}`}>
        {value}
      </AppText>
      <Pressable accessibilityRole="button" accessibilityLabel={`More ${a11y}`} onPress={onPlus} hitSlop={6} style={styles.stepBtn}>
        <Ionicons name="add" size={20} color={colors.salmonDeep} />
      </Pressable>
    </View>
  );
}

const RING = 250;

const styles = StyleSheet.create({
  machineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space.md,
  },
  machineInput: { flex: 1, minHeight: 44, fontSize: 16, color: colors.ink },
  screen: { flex: 1, backgroundColor: colors.blush },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  pill: {
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  unitToggle: { flexDirection: 'row', backgroundColor: colors.pinkSoft, borderRadius: radius.pill, padding: 2 },
  unitOpt: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, minWidth: 36, alignItems: 'center' },
  unitOptOn: { backgroundColor: colors.salmonDeep },
  unitText: { fontSize: 13, lineHeight: 18, fontWeight: '700' },
  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
    paddingVertical: space.sm,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.border },
  content: { padding: space.lg, paddingBottom: 120, maxWidth: 560, width: '100%', alignSelf: 'center' },
  media: { borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.surface },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  editPill: { minHeight: 40, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: colors.ink, justifyContent: 'center' },
  skippedBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md },
  ladder: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, paddingVertical: 4, overflow: 'hidden' },
  rung: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: 10, minHeight: 56 },
  rungLine: { borderTopWidth: 1, borderTopColor: colors.pinkSoft },
  rungNext: { backgroundColor: colors.blush, borderWidth: 2, borderColor: colors.salmonDeep, borderRadius: radius.lg, marginHorizontal: 6, marginVertical: 4, paddingHorizontal: 10, paddingVertical: 12 },
  step: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  stepDone: { backgroundColor: colors.success, borderColor: colors.success },
  stepNext: { backgroundColor: colors.salmonDeep, borderColor: colors.salmonDeep },
  stepText: { fontSize: 14, lineHeight: 18, fontWeight: '800' },
  times: { fontSize: 18, lineHeight: 24, fontWeight: '800', marginHorizontal: 8 },
  doneBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.salmonDeep, alignItems: 'center', justifyContent: 'center' },
  redo: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  valueLine: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 4 },
  // Set numbers are 10pt smaller than before (32 → 22) so the set cards are slimmer.
  bigInput: { fontSize: 22, lineHeight: 28, fontWeight: '800', minWidth: 32, maxWidth: 72, flexShrink: 1, textAlign: 'center', padding: 0 },
  unit: { fontSize: 13, lineHeight: 18, fontWeight: '700', marginLeft: 2 },
  aim: { fontSize: 11, lineHeight: 15, fontWeight: '800', letterSpacing: 1.2, marginTop: 4, textAlign: 'center', alignSelf: 'stretch' },
  holdBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white, marginLeft: 4 },
  logAll: {
    alignSelf: 'center',
    minHeight: 48,
    paddingHorizontal: space.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    marginTop: space.xs,
  },
  effortBox: { borderWidth: 2, borderColor: colors.salmonDeep, borderRadius: radius.xl, padding: space.md, backgroundColor: colors.surface },
  effortRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  effortBtn: { flex: 1, minHeight: 52, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  doneNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: space.xs },
  noteLink: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
  note: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md },
  nextCard: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.md, borderWidth: 1, borderColor: colors.border },
  errorWrap: { position: 'absolute', left: space.lg, right: space.lg, bottom: space.xl },
  error: { backgroundColor: colors.surface, borderRadius: radius.md, padding: space.md, textAlign: 'center', overflow: 'hidden', ...shadow },
  upNext: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    gap: space.md,
  },
  upNextHandle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: 2 },
  upNextTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  upNextLabel: { fontSize: 12, lineHeight: 16, fontWeight: '800', letterSpacing: 1.4 },
  upNextClose: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.pinkSoft, alignItems: 'center', justifyContent: 'center' },
  upNextRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  upNextRest: { alignItems: 'center', gap: space.xs, backgroundColor: colors.pinkSoft, borderRadius: radius.xl, paddingVertical: space.md, paddingHorizontal: space.lg },
  upNextBar: { alignSelf: 'stretch', height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden', marginTop: space.xs },
  upNextFill: { height: '100%', borderRadius: 3, backgroundColor: colors.salmonDeep },
  restLayer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  restCircle: {
    width: RING,
    height: RING,
    borderRadius: RING / 2,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restRing: { position: 'absolute', top: 6, left: 6, right: 6, bottom: 6, borderRadius: RING / 2, borderWidth: 5 },
  restNudge: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  restTime: { fontSize: 52, lineHeight: 62, fontWeight: '800', color: colors.ink, minWidth: 104, textAlign: 'center' },
  restEdit: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.pinkSoft, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.pill, padding: 3, borderWidth: 1, borderColor: colors.border },
  stepBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.pinkSoft },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: { backgroundColor: colors.blush, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.lg, paddingBottom: space.xl },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.sm, borderRadius: radius.lg, marginBottom: 4, minHeight: 56 },
});
