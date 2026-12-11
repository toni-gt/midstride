import type { Mood } from '@/lib/feelings';
import { enqueue, flush, newId, pendingCount } from '@/lib/outbox';
import { supabase } from '@/lib/supabase';
import type { VariationKind } from '@/lib/types';

// One exercise in a session, whatever its source (plan, single, custom).
export interface SessionItem {
  key: string; // stable within the session
  planned_exercise_id?: string;
  variation_id: string;
  exercise_id: string;
  name: string;
  measure: 'reps' | 'seconds';
  category: string;
  muscle_groups: string[];
  /** Exercise equipment tags; machines and cables get machine weight steps and a settings note. */
  equipment?: string[];
  kind: VariationKind;
  cue: string | null;
  uses_load: boolean;
  instructions?: string[];
  sets: number;
  reps_min: number;
  reps_max: number;
  target_rir: number;
  target_weight_kg: number | null;
  rest_seconds: number;
}

export interface LoggedSet {
  id: string;
  set_no: number;
  reps: number;
  weight_kg: number | null;
  rir: number | null;
}

export type Source = 'plan' | 'single' | 'custom';

export interface FinishResult {
  volume_kg: number;
  changes: { exercise: string; action: 'increase' | 'decrease' | 'hold' | 'try_harder_version'; from_kg: number | null; to_kg: number | null }[];
  new_prs: { exercise: string; kind: string; value: number; previous: number }[];
  badges: string[];
  /** Set when two sessions in a row felt too hard (eased) or too easy (stepped_up). */
  adjustment?: 'eased' | 'stepped_up' | null;
}

/** Strength/balance work is what progression reads; warm-ups and stretches are logged as warm-ups. */
export const isWorkSet = (i: Pick<SessionItem, 'category'>) => i.category === 'strength' || i.category === 'balance';

// ---------- Loading a session's exercises ----------

export async function loadPlannedItems(plannedWorkoutId: string): Promise<SessionItem[]> {
  const { data, error } = await supabase
    .from('planned_exercises')
    .select(
      'id, position, sets, reps_min, reps_max, target_rir, target_weight_kg, rest_seconds, variation_id, exercise_variations(kind, cue, uses_load, exercises(id, name, measure, category, muscle_groups, instructions, equipment))',
    )
    .eq('planned_workout_id', plannedWorkoutId)
    .order('position');
  if (error) throw error;
  return plannedRowsToItems((data ?? []) as unknown as PlannedItemRow[]);
}

/** A planned exercise as stored (with its variation and exercise), ready to turn into workout items. */
export type PlannedItemRow = {
  id: string;
  sets: number;
  reps_min: number;
  reps_max: number;
  target_rir: number;
  target_weight_kg: number | null;
  rest_seconds: number;
  variation_id: string;
  exercise_variations: {
    kind: VariationKind;
    cue: string | null;
    uses_load: boolean;
    exercises: { id: string; name: string; measure: 'reps' | 'seconds'; category: string; muscle_groups: string[]; instructions: string[]; equipment: string[] };
  };
};

/** Turns stored planned exercises into the items the workout player uses. */
export function plannedRowsToItems(rows: PlannedItemRow[]): SessionItem[] {
  return rows.map((r) => ({
    key: r.id,
    planned_exercise_id: r.id,
    variation_id: r.variation_id,
    exercise_id: r.exercise_variations.exercises.id,
    name: r.exercise_variations.exercises.name,
    measure: r.exercise_variations.exercises.measure,
    category: r.exercise_variations.exercises.category,
    muscle_groups: r.exercise_variations.exercises.muscle_groups,
    instructions: r.exercise_variations.exercises.instructions,
    equipment: r.exercise_variations.exercises.equipment,
    kind: r.exercise_variations.kind,
    cue: r.exercise_variations.cue,
    uses_load: r.exercise_variations.uses_load,
    sets: r.sets,
    reps_min: r.reps_min,
    reps_max: r.reps_max,
    target_rir: r.target_rir,
    target_weight_kg: r.target_weight_kg == null ? null : Number(r.target_weight_kg),
    rest_seconds: r.rest_seconds,
  }));
}

export type Focus = 'full_body' | 'upper' | 'lower' | 'glutes' | 'gym' | 'core_balance' | 'gentle';

export async function buildSingle(focus: Focus, minutes: number): Promise<{ title: string; items: SessionItem[] }> {
  const { data, error } = await supabase.rpc('build_single_workout', { p_focus: focus, p_minutes: minutes });
  if (error) throw error;
  const d = data as { title: string; items: Omit<SessionItem, 'key'>[] };
  const items = d.items.map((it, i) => ({
    ...it,
    key: `${i}-${it.variation_id}`,
    target_weight_kg: it.target_weight_kg == null ? null : Number(it.target_weight_kg),
  }));
  return { title: d.title, items: await withInstructions(items) };
}

/** Adds how-to steps to items that don't have them yet. */
export async function withInstructions(items: SessionItem[]): Promise<SessionItem[]> {
  const ids = [...new Set(items.filter((i) => !i.instructions).map((i) => i.exercise_id))];
  if (!ids.length) return items;
  const { data } = await supabase.from('exercises').select('id, instructions').in('id', ids);
  const map = new Map((data ?? []).map((r) => [r.id as string, r.instructions as string[]]));
  return items.map((i) => (i.instructions ? i : { ...i, instructions: map.get(i.exercise_id) ?? [] }));
}

// ---------- Machine settings ("seat 4, pad 2") ----------

export const isMachine = (i: Pick<SessionItem, 'equipment'>) => !!i.equipment?.some((q) => q === 'machine' || q === 'cable');

export async function loadMachineNotes(exerciseIds: string[]): Promise<Record<string, string>> {
  if (!exerciseIds.length) return {};
  const { data } = await supabase.from('machine_settings').select('exercise_id, note').in('exercise_id', exerciseIds);
  return Object.fromEntries((data ?? []).map((r) => [r.exercise_id as string, r.note as string]));
}

export async function saveMachineNote(exerciseId: string, note: string) {
  const text = note.trim().slice(0, 80);
  const q = text
    ? supabase.from('machine_settings').upsert({ exercise_id: exerciseId, note: text, updated_at: new Date().toISOString() })
    : supabase.from('machine_settings').delete().eq('exercise_id', exerciseId);
  const { error } = await q;
  if (error) throw error;
}

// ---------- Swapping an exercise ----------

export interface SwapOption {
  variation_id: string;
  exercise_id: string;
  exercise: string;
  kind: VariationKind;
  level: number;
  cue: string | null;
  same_exercise: boolean;
  uses_load: boolean;
  measure: 'reps' | 'seconds';
  category: string;
  muscle_groups: string[];
  instructions: string[];
  equipment: string[];
}

const VAR_COLS = 'id, kind, level, cue, uses_load, exercises(id, name, measure, category, muscle_groups, instructions, pattern, equipment)';
type VarRow = {
  id: string;
  kind: VariationKind;
  level: number;
  cue: string | null;
  uses_load: boolean;
  exercises: { id: string; name: string; measure: 'reps' | 'seconds'; category: string; muscle_groups: string[]; instructions: string[]; pattern: string | null; equipment: string[] };
};
const toOption = (r: VarRow, sameExercise: string): SwapOption => ({
  variation_id: r.id,
  exercise_id: r.exercises.id,
  exercise: r.exercises.name,
  kind: r.kind,
  level: r.level,
  cue: r.cue,
  same_exercise: r.exercises.id === sameExercise,
  uses_load: r.uses_load,
  measure: r.exercises.measure,
  category: r.exercises.category,
  muscle_groups: r.exercises.muscle_groups,
  instructions: r.exercises.instructions,
  equipment: r.exercises.equipment,
});

/** Other versions of the same exercise first, then other exercises for the same movement. */
export async function swapOptions(item: SessionItem): Promise<SwapOption[]> {
  if (item.planned_exercise_id) {
    // The server version also respects her equipment, exclusions and floor limits.
    const { data, error } = await supabase.rpc('swap_options', { p_planned_exercise: item.planned_exercise_id });
    if (error) throw error;
    const ids = (data ?? []).map((d: { variation_id: string }) => d.variation_id);
    if (!ids.length) return [];
    const { data: rows, error: e2 } = await supabase.from('exercise_variations').select(VAR_COLS).in('id', ids);
    if (e2) throw e2;
    const byId = new Map(((rows ?? []) as unknown as VarRow[]).map((r) => [r.id, r]));
    return ids.map((id: string) => byId.get(id)).filter(Boolean).map((r: VarRow) => toOption(r, item.exercise_id));
  }
  const { data, error } = await supabase.from('exercise_variations').select(VAR_COLS).eq('exercise_id', item.exercise_id).order('level');
  if (error) throw error;
  return ((data ?? []) as unknown as VarRow[]).filter((r) => r.id !== item.variation_id).map((r) => toOption(r, item.exercise_id));
}

export async function suggestedWeights(variationIds: string[]): Promise<Record<string, number | null>> {
  if (!variationIds.length) return {};
  const { data, error } = await supabase.rpc('suggested_weights', { p_variations: variationIds });
  if (error) throw error;
  const out: Record<string, number | null> = {};
  for (const r of (data ?? []) as { variation_id: string; weight_kg: number | null }[]) out[r.variation_id] = r.weight_kg == null ? null : Number(r.weight_kg);
  return out;
}

/** Applies a chosen swap to a session item (and to the plan row, so progression follows the new exercise). */
export async function applySwap(item: SessionItem, opt: SwapOption): Promise<SessionItem> {
  if (item.planned_exercise_id) {
    const { error } = await supabase.from('planned_exercises').update({ variation_id: opt.variation_id }).eq('id', item.planned_exercise_id);
    if (error) throw error;
  }
  const weights = opt.uses_load ? await suggestedWeights([opt.variation_id]) : {};
  return {
    ...item,
    variation_id: opt.variation_id,
    exercise_id: opt.exercise_id,
    name: opt.exercise,
    kind: opt.kind,
    cue: opt.cue,
    uses_load: opt.uses_load,
    measure: opt.measure,
    category: opt.category,
    muscle_groups: opt.muscle_groups,
    instructions: opt.instructions,
    equipment: opt.equipment,
    target_weight_kg: opt.uses_load ? (weights[opt.variation_id] ?? null) : null,
    // Keep the prescription, but switch units when moving between reps and holds.
    ...(opt.measure !== item.measure ? (opt.measure === 'seconds' ? { reps_min: 20, reps_max: 40 } : { reps_min: 8, reps_max: 12 }) : {}),
  };
}

// ---------- Logging ----------

export async function startWorkoutLog(
  userId: string,
  source: Source,
  title: string,
  plannedWorkoutId?: string,
  moodBefore: Mood | null = null,
): Promise<string> {
  // The id is made on the phone so the workout opens at once; the row is saved in the background.
  const id = newId();
  enqueue(userId, {
    kind: 'insert',
    table: 'workout_logs',
    row: { id, user_id: userId, source, title, planned_workout_id: plannedWorkoutId ?? null, mood_before: moodBefore, started_at: new Date().toISOString() },
  });
  return id;
}

export async function logSet(
  userId: string,
  workoutId: string,
  item: SessionItem,
  setNo: number,
  reps: number,
  weightKg: number | null,
  rir: number | null,
): Promise<string> {
  // Ticks at once; saved in the background, after the workout itself.
  const id = newId();
  enqueue(userId, {
    kind: 'insert',
    table: 'set_logs',
    row: {
      id,
      user_id: userId,
      workout_id: workoutId,
      variation_id: item.variation_id,
      set_no: setNo,
      reps,
      weight_kg: weightKg,
      rir,
      is_warmup: !isWorkSet(item),
      target_reps_min: item.reps_min,
      target_reps_max: item.reps_max,
      target_rir: Math.min(5, item.target_rir),
      // When she did it, not when it reached the server (it may have waited for signal).
      logged_at: new Date().toISOString(),
    },
  });
  return id;
}

async function me(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('Please sign in again');
  return id;
}

/** Fix a logged set (she tapped it and changed the numbers). */
export async function updateSet(id: string, patch: { reps?: number; weight_kg?: number | null; rir?: number | null }) {
  enqueue(await me(), { kind: 'update', table: 'set_logs', patch, match: { id } });
}

export async function deleteSet(id: string) {
  enqueue(await me(), { kind: 'delete', table: 'set_logs', match: { id } });
}

/**
 * Finishes the workout on the server and returns its results (weight changes, personal bests, badges).
 * Returns null when there's no signal: the finish is then queued behind her sets and runs by itself
 * as soon as she's back online. Her workout is complete on the phone either way.
 */
export async function finishWorkout(
  workoutId: string,
  rating: 'too_easy' | 'just_right' | 'too_hard' | null,
  moodAfter: Mood | null = null,
): Promise<FinishResult | null> {
  const uid = await me();
  if (moodAfter) enqueue(uid, { kind: 'update', table: 'workout_logs', patch: { mood_after: moodAfter }, match: { id: workoutId } });
  const queueFinish = () => enqueue(uid, { kind: 'rpc', fn: 'finish_workout', args: { p_workout: workoutId, p_rating: rating } });
  // Her results are worked out from every set, so they all go first.
  await flush();
  if (pendingCount() > 0) {
    queueFinish();
    return null;
  }
  const { data, error } = await supabase.rpc('finish_workout', { p_workout: workoutId, p_rating: rating });
  if (error) {
    if ((error.message ?? '').includes('already finished')) throw error;
    if (!error.code || /fetch|network|timeout/i.test(error.message ?? '')) {
      queueFinish();
      return null;
    }
    throw error;
  }
  return data as FinishResult;
}

export async function discardWorkout(workoutId: string) {
  enqueue(await me(), { kind: 'delete', table: 'workout_logs', match: { id: workoutId } });
}

// ---------- Check-in ----------

export async function saveCheckin(userId: string, energy: number, sleep: number, symptoms: string[]) {
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const { error } = await supabase.from('checkins').upsert({ user_id: userId, day, energy, sleep, symptoms }, { onConflict: 'user_id,day' });
  if (error) throw error;
  const { data, error: aErr } = await supabase.rpc('adapt_today');
  if (aErr) throw aErr;
  return data as { adapted: boolean; lighter?: boolean; exercises_removed?: number; easier_swaps?: number; reason?: string };
}

// ---------- Custom workouts ----------

export interface CustomWorkout {
  id: string;
  name: string;
  updated_at: string;
  custom_workout_exercises: { count: number }[];
}

export interface CustomRow {
  variation_id: string;
  exercise_id: string;
  name: string;
  kind: VariationKind;
  measure: 'reps' | 'seconds';
  category: string;
  sets: number;
  reps_min: number;
  reps_max: number;
  rest_seconds: number;
}

export async function listCustom(): Promise<CustomWorkout[]> {
  const { data, error } = await supabase
    .from('custom_workouts')
    .select('id, name, updated_at, custom_workout_exercises(count)')
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as CustomWorkout[];
}

export async function loadCustom(id: string): Promise<{ name: string; rows: CustomRow[] }> {
  const { data, error } = await supabase
    .from('custom_workouts')
    .select('name, custom_workout_exercises(position, sets, reps_min, reps_max, rest_seconds, variation_id, exercise_variations(kind, exercises(id, name, measure, category)))')
    .eq('id', id)
    .single();
  if (error) throw error;
  type R = {
    position: number;
    sets: number;
    reps_min: number;
    reps_max: number;
    rest_seconds: number;
    variation_id: string;
    exercise_variations: { kind: VariationKind; exercises: { id: string; name: string; measure: 'reps' | 'seconds'; category: string } };
  };
  const rows = ((data.custom_workout_exercises ?? []) as unknown as R[])
    .sort((a, b) => a.position - b.position)
    .map((r) => ({
      variation_id: r.variation_id,
      exercise_id: r.exercise_variations.exercises.id,
      name: r.exercise_variations.exercises.name,
      kind: r.exercise_variations.kind,
      measure: r.exercise_variations.exercises.measure,
      category: r.exercise_variations.exercises.category,
      sets: r.sets,
      reps_min: r.reps_min,
      reps_max: r.reps_max,
      rest_seconds: r.rest_seconds,
    }));
  return { name: data.name as string, rows };
}

/** Creates or replaces a custom workout. Returns its id. */
export async function saveCustom(userId: string, id: string | null, name: string, rows: CustomRow[]): Promise<string> {
  let wid = id;
  if (wid) {
    const { error } = await supabase.from('custom_workouts').update({ name, updated_at: new Date().toISOString() }).eq('id', wid);
    if (error) throw error;
    const { error: dErr } = await supabase.from('custom_workout_exercises').delete().eq('custom_workout_id', wid);
    if (dErr) throw dErr;
  } else {
    const { data, error } = await supabase.from('custom_workouts').insert({ user_id: userId, name }).select('id').single();
    if (error) throw error;
    wid = data.id as string;
  }
  if (rows.length) {
    const { error } = await supabase.from('custom_workout_exercises').insert(
      rows.map((r, i) => ({
        user_id: userId,
        custom_workout_id: wid,
        position: i,
        variation_id: r.variation_id,
        sets: r.sets,
        reps_min: r.reps_min,
        reps_max: r.reps_max,
        rest_seconds: r.rest_seconds,
      })),
    );
    if (error) throw error;
  }
  return wid!;
}

export async function deleteCustom(id: string) {
  const { error } = await supabase.from('custom_workouts').delete().eq('id', id);
  if (error) throw error;
}

/** Turns a saved custom workout into session items with suggested weights. */
export async function customToItems(rows: CustomRow[]): Promise<SessionItem[]> {
  const { data, error } = await supabase.from('exercise_variations').select(VAR_COLS).in('id', rows.map((r) => r.variation_id));
  if (error) throw error;
  const byId = new Map(((data ?? []) as unknown as VarRow[]).map((r) => [r.id, r]));
  const weights = await suggestedWeights(rows.filter((r) => byId.get(r.variation_id)?.uses_load).map((r) => r.variation_id));
  return rows.map((r, i) => {
    const v = byId.get(r.variation_id)!;
    return {
      key: `${i}-${r.variation_id}`,
      variation_id: r.variation_id,
      exercise_id: v.exercises.id,
      name: v.exercises.name,
      measure: v.exercises.measure,
      category: v.exercises.category,
      muscle_groups: v.exercises.muscle_groups,
      instructions: v.exercises.instructions,
      equipment: v.exercises.equipment,
      kind: v.kind,
      cue: v.cue,
      uses_load: v.uses_load,
      sets: r.sets,
      reps_min: r.reps_min,
      reps_max: r.reps_max,
      target_rir: 2,
      target_weight_kg: v.uses_load ? (weights[r.variation_id] ?? null) : null,
      rest_seconds: r.rest_seconds,
    };
  });
}

/**
 * An exercise she adds herself in the middle of a workout. It lives only in this session
 * (her plan stays as it was); its sets are logged like any other.
 */
export async function addedItem(variationId: string, sets?: number): Promise<SessionItem> {
  const [item] = await customToItems([
    { variation_id: variationId, sets: 0, reps_min: 0, reps_max: 0, rest_seconds: 0 } as CustomRow,
  ]);
  const hold = item.measure === 'seconds';
  const work = isWorkSet(item);
  return {
    ...item,
    key: `added-${Date.now()}-${variationId}`,
    sets: sets ?? (work ? 3 : 1),
    reps_min: hold ? 30 : work ? 8 : 10,
    reps_max: hold ? 45 : 12,
    rest_seconds: work ? 90 : 0,
  };
}
