import { supabase } from './supabase';
import type { VariationKind } from './types';

export interface ExerciseItem {
  id: string;
  name: string;
  category: string;
  measure: 'reps' | 'seconds';
  muscle_groups: string[];
  equipment: string[];
  instructions: string[];
  is_floor: boolean;
  loads_joints: string[];
  exercise_variations: { id: string; kind: VariationKind; level: number; cue: string | null; uses_load: boolean }[];
}

export type Pref = 'favorite' | 'excluded';

const EXERCISE_COLUMNS =
  'id, name, category, measure, muscle_groups, equipment, instructions, is_floor, loads_joints, exercise_variations(id, kind, level, cue, uses_load)';

export async function loadExercises(): Promise<ExerciseItem[]> {
  const { data, error } = await supabase.from('exercises').select(EXERCISE_COLUMNS).order('name');
  if (error) throw error;
  return (data ?? []) as unknown as ExerciseItem[];
}

export async function loadExercise(id: string): Promise<ExerciseItem | null> {
  const { data, error } = await supabase.from('exercises').select(EXERCISE_COLUMNS).eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const item = data as unknown as ExerciseItem;
  item.exercise_variations.sort((a, b) => a.level - b.level);
  return item;
}

export async function loadPrefs(): Promise<Record<string, Pref>> {
  const { data, error } = await supabase.from('exercise_prefs').select('exercise_id, pref');
  if (error) throw error;
  const out: Record<string, Pref> = {};
  for (const r of data ?? []) out[r.exercise_id as string] = r.pref as Pref;
  return out;
}

/** Sets or clears a favourite/excluded mark. `userId` is required by the insert policy. */
export async function setPref(userId: string, exerciseId: string, pref: Pref | null) {
  if (pref === null) {
    const { error } = await supabase.from('exercise_prefs').delete().eq('exercise_id', exerciseId);
    if (error) throw error;
    return;
  }
  const { error } = await supabase
    .from('exercise_prefs')
    .upsert({ user_id: userId, exercise_id: exerciseId, pref }, { onConflict: 'user_id,exercise_id' });
  if (error) throw error;
}

export const MUSCLE_LABEL: Record<string, string> = {
  arms: 'Arms',
  back: 'Back',
  calves: 'Calves',
  chest: 'Chest',
  core: 'Core',
  glutes: 'Glutes',
  hips: 'Hips',
  legs: 'Legs',
  shoulders: 'Shoulders',
};

export const CATEGORY_LABEL: Record<string, string> = {
  strength: 'Strength',
  warmup: 'Warm-up',
  mobility: 'Mobility',
  stretch: 'Stretch',
  balance: 'Balance',
  pelvic_floor: 'Pelvic floor',
  cardio: 'Cardio',
};

export const EQUIPMENT_LABEL: Record<string, string> = {
  bands: 'Bands',
  bench: 'Bench',
  cable: 'Cable',
  dumbbells: 'Dumbbells',
  kettlebell: 'Kettlebell',
  machine: 'Machine',
};
