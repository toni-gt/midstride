import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArtBanner, DemoPair, ExerciseArt } from '@/components/art';
import { demoFor } from '@/content/demos';
import { WheelPicker } from '@/components/WheelPicker';
import { AppText, Button, Chip, ProgressBar, shadow } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { MUSCLE_LABEL } from '@/lib/library';
import { supabase } from '@/lib/supabase';
import { VERSION_LABEL } from '@/lib/plan';
import { applySwap, deleteSet, discardWorkout, isWorkSet, logSet, SessionItem, swapOptions, SwapOption } from '@/workout/api';
import { ActiveSession, repValues, toDisplay, toKg, unitLabel, useSession, weightValues } from '@/workout/session';
import { colors, radius, space } from '@/theme';

// "How many more could you have done?" → reps in reserve (RIR), which drives progression.
const EFFORT = [
  { rir: 0, label: 'That was my max' },
  { rir: 1, label: '1–2 more' },
  { rir: 3, label: '3–4 more' },
  { rir: 5, label: '5 or more' },
];

const LEVEL_WORD: Record<string, string> = { seated: 'Seated', standing: 'Standing', low_impact: 'Gentler', harder: 'Harder' };

function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function clock(totalSeconds: number) {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

function target(item: SessionItem, units: 'metric' | 'imperial') {
  const range = item.reps_min === item.reps_max ? `${item.reps_min}` : `${item.reps_min}–${item.reps_max}`;
  const unit = item.measure === 'seconds' ? 'sec' : 'reps';
  const w = item.uses_load && item.target_weight_kg != null ? ` · ${toDisplay(item.target_weight_kg, units)} ${unitLabel(units)}` : '';
  return `${range} ${unit}${w}`;
}

export default function Player() {
  useKeepAwake();
  const router = useRouter();
  const { session: auth } = useAuth();
  const { session, update, clear } = useSession();
  const now = useNow(250);

  const [draft, setDraft] = useState<{ forKey: string; weight?: number; reps?: number; rir?: number }>({ forKey: '' });
  const [rest, setRest] = useState<{ endsAt: number; total: number } | null>(null);
  const [hold, setHold] = useState<{ endsAt: number; seconds: number; forKey: string } | null>(null);
  const [showHow, setShowHow] = useState(false);
  const [sheet, setSheet] = useState<'none' | 'list' | 'swap' | 'end'>('none');
  const [swaps, setSwaps] = useState<SwapOption[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        setDraft((d) => (d.forKey === h.forKey ? { ...d, reps: h.seconds } : { forKey: h.forKey, reps: h.seconds }));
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
  const item = s.items[s.index];
  const logged = s.logged[item.key] ?? [];
  const setNo = logged.length + 1;
  const done = logged.length >= item.sets;
  const work = isWorkSet(item);
  const draftKey = `${item.key}:${setNo}`;
  const last = logged[logged.length - 1];

  const defWeight =
    item.uses_load && (last?.weight_kg ?? item.target_weight_kg) != null ? toDisplay((last?.weight_kg ?? item.target_weight_kg)!, units) : 0;
  const defReps = last?.reps ?? item.reps_max;
  const weight = draft.forKey === draftKey && draft.weight != null ? draft.weight : defWeight;
  const reps = draft.forKey === draftKey && draft.reps != null ? draft.reps : defReps;
  const rir = draft.forKey === draftKey ? draft.rir : undefined;
  const setDraftField = (patch: Partial<{ weight: number; reps: number; rir: number }>) =>
    setDraft((d) => (d.forKey === draftKey ? { ...d, ...patch } : { forKey: draftKey, ...patch }));

  /** kg ↔ lb from the weight wheel: converts what's on the wheel and saves it as her setting. */
  const switchUnits = (to: 'metric' | 'imperial') => {
    if (to === units) return;
    const converted = toDisplay(toKg(weight, units), to);
    update((x) => ({ ...x, units: to }));
    setDraft((d) => ({ ...(d.forKey === draftKey ? d : { forKey: draftKey }), weight: converted }));
    supabase
      .from('profiles')
      .update({ units: to })
      .eq('id', auth?.user.id ?? '')
      .then(({ error: e }) => {
        if (e) setError('Could not save your units. They will apply to this workout.');
      });
  };

  const totalSets = s.items.reduce((n, i) => n + i.sets, 0);
  const loggedSets = Object.values(s.logged).reduce((n, l) => n + l.length, 0);
  const allDone = s.items.every((i) => (s.logged[i.key]?.length ?? 0) >= i.sets || s.skipped.includes(i.key));
  const isLast = s.index === s.items.length - 1;

  const goTo = (i: number) => {
    setShowHow(false);
    setHold(null);
    setError(null);
    update((x) => ({ ...x, index: Math.max(0, Math.min(x.items.length - 1, i)) }));
  };

  const next = () => {
    if (isLast) {
      // Jump to the first unfinished exercise, if any, before finishing.
      const firstOpen = s.items.findIndex((i) => (s.logged[i.key]?.length ?? 0) < i.sets && !s.skipped.includes(i.key));
      if (firstOpen >= 0 && firstOpen !== s.index) return goTo(firstOpen);
      return router.replace('/session/finish');
    }
    goTo(s.index + 1);
  };

  const log = async () => {
    if (!auth) return;
    if (work && rir == null) {
      setError('Tap how many more you could have done.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const kg = item.uses_load && weight > 0 ? toKg(weight, units) : null;
      const id = await logSet(auth.user.id, s.workoutId, item, setNo, reps, kg, work ? (rir ?? null) : null);
      update((x) => ({
        ...x,
        logged: { ...x.logged, [item.key]: [...(x.logged[item.key] ?? []), { id, set_no: setNo, reps, weight_kg: kg, rir: work ? (rir ?? null) : null }] },
        skipped: x.skipped.filter((k) => k !== item.key),
      }));
      const finishedExercise = setNo >= item.sets;
      if (item.rest_seconds > 0 && !(finishedExercise && isLast)) {
        setRest({ endsAt: Date.now() + item.rest_seconds * 1000, total: item.rest_seconds });
      }
      if (finishedExercise && item.rest_seconds === 0 && !isLast) goTo(s.index + 1);
    } catch (e) {
      setError((e as { message?: string })?.message ?? 'Could not save that set');
    } finally {
      setBusy(false);
    }
  };

  const undo = async (setId: string) => {
    try {
      await deleteSet(setId);
      update((x) => ({
        ...x,
        logged: { ...x.logged, [item.key]: (x.logged[item.key] ?? []).filter((l) => l.id !== setId).map((l, i) => ({ ...l, set_no: i + 1 })) },
      }));
    } catch (e) {
      setError((e as { message?: string })?.message ?? 'Could not remove that set');
    }
  };

  const openSwap = async () => {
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
    setBusy(true);
    try {
      const nextItem = await applySwap(item, opt);
      update((x) => ({ ...x, items: x.items.map((i) => (i.key === item.key ? nextItem : i)) }));
      setSheet('none');
    } catch (e) {
      setError((e as { message?: string })?.message ?? 'Could not swap');
    } finally {
      setBusy(false);
    }
  };

  const discard = async () => {
    setBusy(true);
    try {
      await discardWorkout(s.workoutId);
    } catch {
      // Already gone or offline: clear it on the phone either way.
    }
    clear();
    router.replace('/workout');
  };

  const version = LEVEL_WORD[item.kind];
  const restLeft = rest ? (rest.endsAt - now) / 1000 : 0;
  const holdLeft = hold ? (hold.endsAt - now) / 1000 : 0;

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="End or pause workout" onPress={() => setSheet('end')} style={styles.iconBtn} hitSlop={8}>
          <Ionicons name="close" size={24} color={colors.ink} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {s.title}
          </AppText>
          <AppText variant="small" color={colors.inkSoft} accessibilityLabel={`Time ${clock((now - s.startedAt) / 1000)}`}>
            {clock((now - s.startedAt) / 1000)} · {loggedSets} of {totalSets} sets
          </AppText>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="All exercises" onPress={() => setSheet('list')} style={styles.iconBtn} hitSlop={8}>
          <Ionicons name="list" size={22} color={colors.ink} />
        </Pressable>
      </View>
      <View style={{ paddingHorizontal: space.lg, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        <ProgressBar value={loggedSets / Math.max(1, totalSets)} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {demoFor(item.name, item.kind) ? (
          <View style={[styles.banner, { alignItems: 'stretch' }]}>
            <DemoPair name={item.name} kind={item.kind} />
            <View style={styles.counter}>
              <AppText style={{ fontSize: 13, lineHeight: 18, fontWeight: '700' }}>
                {s.index + 1} / {s.items.length}
              </AppText>
            </View>
          </View>
        ) : (
          <ArtBanner seed={item.name} height={150} style={styles.banner}>
            <ExerciseArt name={item.name} seed={item.name + 'x'} category={item.category} size={84} />
            <View style={styles.counter}>
              <AppText style={{ fontSize: 13, lineHeight: 18, fontWeight: '700' }}>
                {s.index + 1} / {s.items.length}
              </AppText>
            </View>
          </ArtBanner>
        )}

        <AppText variant="small" color={colors.salmonDeep} style={{ fontWeight: '700', letterSpacing: 0.6 }}>
          {item.category === 'warmup' ? 'WARM-UP' : item.category === 'stretch' ? 'COOL-DOWN' : item.category === 'mobility' ? 'MOBILITY' : `${item.sets} SETS`}
        </AppText>
        <AppText variant="title" accessibilityRole="header">
          {item.name}
          {version ? <AppText variant="title" color={colors.inkSoft}>{` · ${version}`}</AppText> : null}
        </AppText>
        <AppText color={colors.inkSoft}>Target: {target(item, units)}</AppText>
        {item.muscle_groups.length ? (
          <View style={styles.tags}>
            {item.muscle_groups.map((m) => (
              <View key={m} style={styles.tag}>
                <AppText style={{ fontSize: 13, lineHeight: 18 }} color={colors.salmonPressed}>
                  {MUSCLE_LABEL[m] ?? m}
                </AppText>
              </View>
            ))}
          </View>
        ) : null}

        {item.cue ? (
          <View style={styles.cue}>
            <Ionicons name="bulb-outline" size={20} color={colors.salmonDeep} />
            <AppText style={{ flex: 1 }}>{item.cue}</AppText>
          </View>
        ) : null}

        {item.instructions?.length ? (
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showHow }} onPress={() => setShowHow((v) => !v)} style={styles.how}>
            <AppText variant="bodyStrong" color={colors.salmonDeep}>
              {showHow ? 'Hide how to do it' : 'How to do it'}
            </AppText>
            <Ionicons name={showHow ? 'chevron-up' : 'chevron-down'} size={18} color={colors.salmonDeep} />
          </Pressable>
        ) : null}
        {showHow
          ? item.instructions?.map((step, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.xs }}>
                <AppText variant="bodyStrong" color={colors.salmonDeep}>
                  {i + 1}.
                </AppText>
                <AppText style={{ flex: 1 }}>{step}</AppText>
              </View>
            ))
          : null}

        {/* Sets */}
        <View style={styles.sets}>
          {Array.from({ length: item.sets }, (_, i) => {
            const l = logged[i];
            const current = i === logged.length;
            return (
              <View key={i} style={[styles.setRow, current && styles.setRowCurrent]}>
                <View style={[styles.setNum, l && { backgroundColor: colors.success, borderColor: colors.success }, current && { borderColor: colors.salmonDeep }]}>
                  {l ? <Ionicons name="checkmark" size={16} color={colors.white} /> : <AppText variant="small" style={{ fontWeight: '700' }}>{i + 1}</AppText>}
                </View>
                <AppText style={{ flex: 1 }} color={l ? colors.ink : colors.inkSoft}>
                  {l
                    ? `${l.reps} ${item.measure === 'seconds' ? 'sec' : 'reps'}${l.weight_kg != null ? ` · ${toDisplay(l.weight_kg, units)} ${unitLabel(units)}` : ''}${
                        l.rir != null ? ` · ${EFFORT.find((e) => e.rir === l.rir)?.label.toLowerCase()}` : ''
                      }`
                    : current
                      ? 'Up next'
                      : `Set ${i + 1}`}
                </AppText>
                {l && i === logged.length - 1 ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Undo set ${i + 1}`} onPress={() => undo(l.id)} hitSlop={10} style={{ padding: 4 }}>
                    <Ionicons name="arrow-undo-outline" size={20} color={colors.inkSoft} />
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>

        {/* Input for the next set */}
        {!done ? (
          <View style={{ gap: space.md }}>
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              {item.uses_load && work ? (
                <View style={styles.wheelBox}>
                  <View style={styles.weightHead}>
                    <AppText variant="small" color={colors.inkSoft}>
                      Weight
                    </AppText>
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
                  </View>
                  <WheelPicker
                    label="Weight"
                    rows={3}
                    values={weightValues(units, weight)}
                    value={weight}
                    unit={unitLabel(units)}
                    onChange={(v) => setDraftField({ weight: v })}
                  />
                </View>
              ) : null}
              <View style={styles.wheelBox}>
                <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center' }}>
                  {item.measure === 'seconds' ? 'Seconds' : 'Reps'}
                </AppText>
                <WheelPicker
                  label={item.measure === 'seconds' ? 'Seconds' : 'Reps'}
                  rows={3}
                  values={repValues(item.measure === 'seconds' ? 'seconds' : 'reps', reps)}
                  value={reps}
                  unit={item.measure === 'seconds' ? 'sec' : 'reps'}
                  onChange={(v) => setDraftField({ reps: v })}
                />
              </View>
            </View>
            {item.measure === 'seconds' ? (
              hold && hold.forKey === draftKey ? (
                <Button label={`Holding… ${Math.ceil(holdLeft)}s · tap to stop`} variant="secondary" onPress={() => {
                  const held = Math.max(1, Math.round(hold.seconds - holdLeft));
                  setDraftField({ reps: held });
                  setHold(null);
                }} />
              ) : (
                <Button label={`Start ${reps}-second timer`} variant="secondary" onPress={() => setHold({ endsAt: Date.now() + reps * 1000, seconds: reps, forKey: draftKey })} />
              )
            ) : null}
            {work ? (
              <View>
                <AppText variant="bodyStrong" style={{ marginBottom: space.sm }}>
                  How many more could you have done?
                </AppText>
                <View style={styles.effort}>
                  {EFFORT.map((e) => (
                    <Chip key={e.rir} label={e.label} selected={rir === e.rir} onPress={() => { setError(null); setDraftField({ rir: e.rir }); }} />
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        ) : (
          <View style={styles.doneBox}>
            <Ionicons name="checkmark-circle" size={28} color={colors.success} />
            <AppText variant="bodyStrong" style={{ flex: 1 }}>
              {isLast && allDone ? 'All exercises done. Lovely work.' : 'Exercise done.'}
            </AppText>
          </View>
        )}
        <View style={styles.tools}>
          <ToolButton icon="chevron-back" label="Back" onPress={() => goTo(s.index - 1)} disabled={s.index === 0} />
          <ToolButton icon="swap-horizontal" label="Swap" onPress={openSwap} disabled={logged.length > 0} />
          <ToolButton
            icon="play-skip-forward"
            label="Skip"
            onPress={() => {
              update((x) => ({ ...x, skipped: x.skipped.includes(item.key) ? x.skipped : [...x.skipped, item.key] }));
              next();
            }}
            disabled={done}
          />
        </View>
      </ScrollView>

      <View style={styles.footer}>
        {error ? (
          <AppText color={colors.danger} style={styles.footerError} accessibilityLiveRegion="polite">
            {error}
          </AppText>
        ) : null}
        {done ? (
          <Button label={isLast ? 'Finish workout' : 'Next exercise'} onPress={next} style={{ ...shadow, minHeight: 50, width: '100%', maxWidth: 512 }} />
        ) : (
          <Button
            label={work ? `Log set ${setNo}` : item.sets > 1 ? `Done · round ${setNo}` : 'Done'}
            onPress={log}
            loading={busy}
            style={{ ...shadow, minHeight: 50, width: '100%', maxWidth: 512 }}
          />
        )}
      </View>

      {/* Rest timer */}
      {rest ? (
        <View style={styles.restWrap} accessibilityViewIsModal>
          <View style={[styles.restCard, shadow]}>
            <AppText variant="small" color={colors.salmonDeep} style={{ fontWeight: '700', letterSpacing: 0.6 }}>
              REST
            </AppText>
            <AppText style={{ fontSize: 64, lineHeight: 72, fontWeight: '800' }} accessibilityLiveRegion="polite" accessibilityLabel={`${Math.ceil(restLeft)} seconds of rest left`}>
              {clock(restLeft)}
            </AppText>
            <View style={{ width: '100%', marginVertical: space.md }}>
              <ProgressBar value={1 - restLeft / rest.total} />
            </View>
            <AppText color={colors.inkSoft} style={{ textAlign: 'center', marginBottom: space.md }}>
              {done ? (isLast ? 'Last one done. Catch your breath.' : `Next: ${s.items[s.index + 1]?.name}`) : `Next: set ${setNo} of ${item.name}`}
            </AppText>
            <View style={{ flexDirection: 'row', gap: space.sm, width: '100%' }}>
              <Button label="+15 sec" variant="secondary" onPress={() => setRest((r) => (r ? { endsAt: r.endsAt + 15000, total: r.total + 15 } : r))} style={{ flex: 1 }} />
              <Button label="Skip rest" onPress={() => setRest(null)} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      ) : null}

      {/* Sheets */}
      <Modal visible={sheet !== 'none'} transparent animationType="slide" onRequestClose={() => setSheet('none')}>
        <Pressable style={styles.scrim} onPress={() => setSheet('none')} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          {sheet === 'list' ? (
            <>
              <AppText variant="heading" style={{ marginBottom: space.sm }}>
                Exercises
              </AppText>
              <ScrollView style={{ maxHeight: 420 }}>
                {s.items.map((it, i) => {
                  const n = s.logged[it.key]?.length ?? 0;
                  const skipped = s.skipped.includes(it.key);
                  return (
                    <Pressable
                      key={it.key}
                      accessibilityRole="button"
                      accessibilityLabel={`${it.name}, ${skipped ? 'skipped' : `${n} of ${it.sets} sets`}`}
                      onPress={() => {
                        goTo(i);
                        setSheet('none');
                      }}
                      style={[styles.listRow, i === s.index && { backgroundColor: colors.pinkSoft }]}
                    >
                      <ExerciseArt name={it.name} kind={it.kind} category={it.category} size={44} />
                      <View style={{ flex: 1 }}>
                        <AppText variant="bodyStrong">{it.name}</AppText>
                        <AppText variant="small" color={colors.inkSoft}>
                          {skipped ? 'Skipped' : `${n} of ${it.sets} sets`}
                        </AppText>
                      </View>
                      {n >= it.sets ? <Ionicons name="checkmark-circle" size={22} color={colors.success} /> : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </>
          ) : sheet === 'swap' ? (
            <>
              <AppText variant="heading">Swap {item.name}</AppText>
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
                      disabled={busy}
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
              <AppText variant="heading">Leave this workout?</AppText>
              <AppText color={colors.inkSoft} style={{ marginBottom: space.md }}>
                {loggedSets > 0 ? `You’ve logged ${loggedSets} set${loggedSets === 1 ? '' : 's'}. Finishing now still counts.` : 'Nothing is logged yet.'}
              </AppText>
              {loggedSets > 0 ? (
                <Button label="Finish now" onPress={() => { setSheet('none'); router.replace('/session/finish'); }} style={{ marginBottom: space.sm }} />
              ) : null}
              <Button label="Pause and leave" variant="secondary" onPress={() => { setSheet('none'); router.replace('/workout'); }} style={{ marginBottom: space.sm }} />
              <Button label="Discard workout" variant="quiet" onPress={discard} loading={busy} />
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

function ToolButton({ icon, label, onPress, disabled }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.tool, pressed && { backgroundColor: colors.pinkSoft }, disabled && { opacity: 0.4 }]}
    >
      <Ionicons name={icon} size={22} color={colors.salmonDeep} />
      <AppText variant="small" style={{ fontWeight: '600' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  weightHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  unitToggle: { flexDirection: 'row', backgroundColor: colors.pinkSoft, borderRadius: radius.pill, padding: 2 },
  unitOpt: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, minWidth: 34, alignItems: 'center' },
  unitOptOn: { backgroundColor: colors.salmonDeep },
  unitText: { fontSize: 13, lineHeight: 18, fontWeight: '700' },
  wheelBox: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, paddingTop: space.sm, paddingHorizontal: space.sm },
  screen: { flex: 1, backgroundColor: colors.blush },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: space.lg, paddingBottom: 120, maxWidth: 560, width: '100%', alignSelf: 'center' },
  banner: { alignItems: 'center', justifyContent: 'center', marginBottom: space.md },
  counter: { position: 'absolute', top: 12, right: 12, backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 2 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.sm },
  tag: { backgroundColor: colors.pinkSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 2 },
  cue: { flexDirection: 'row', gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, marginTop: space.md },
  how: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: space.sm, minHeight: 44 },
  sets: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.sm, marginVertical: space.md },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.sm, borderRadius: radius.md },
  setRowCurrent: { backgroundColor: colors.pinkSoft },
  setNum: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  effort: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  doneBox: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md },
  tools: { flexDirection: 'row', gap: space.sm, marginTop: space.lg },
  tool: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: space.sm, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, minHeight: 60 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: space.lg, paddingBottom: space.xl, alignItems: 'center' },
  footerError: { backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: space.sm, marginBottom: space.sm, textAlign: 'center', overflow: 'hidden', maxWidth: 512, width: '100%' },
  restWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(59,37,34,0.35)', justifyContent: 'center', padding: space.lg },
  restCard: { backgroundColor: colors.blush, borderRadius: radius.xl, padding: space.lg, alignItems: 'center', maxWidth: 480, width: '100%', alignSelf: 'center' },
  scrim: { flex: 1, backgroundColor: 'rgba(59,37,34,0.35)' },
  sheet: { backgroundColor: colors.blush, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.lg, paddingBottom: space.xl },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.sm, borderRadius: radius.lg, marginBottom: 4, minHeight: 56 },
});
