import { supabase } from './supabase';
import type { PlannedExerciseRow, PlannedWorkout, UserPlan } from './types';

export interface PlanOverview {
  plan: UserPlan;
  workouts: PlannedWorkout[];
  next: PlannedWorkout | null;
  nextExercises: PlannedExerciseRow[];
}

/** Loads the active plan, its sessions and the next session's exercises. */
export async function loadPlanOverview(): Promise<PlanOverview | null> {
  const { data: plan, error } = await supabase
    .from('user_plans')
    .select('id, split, days_per_week, minutes, weeks, deload_week, starts_on')
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw error;
  if (!plan) return null;

  const { data: workouts, error: wErr } = await supabase
    .from('planned_workouts')
    .select('id, week, sequence, scheduled_on, title, is_deload, status')
    .eq('plan_id', plan.id)
    .order('sequence');
  if (wErr) throw wErr;

  const next = (workouts ?? []).find((w) => w.status === 'scheduled') ?? null;
  let nextExercises: PlannedExerciseRow[] = [];
  if (next) {
    const { data, error: eErr } = await supabase
      .from('planned_exercises')
      .select('id, position, sets, reps_min, reps_max, target_weight_kg, exercise_variations(kind, cue, exercises(name, measure, category))')
      .eq('planned_workout_id', next.id)
      .order('position');
    if (eErr) throw eErr;
    nextExercises = (data ?? []) as unknown as PlannedExerciseRow[];
  }

  return { plan: plan as UserPlan, workouts: (workouts ?? []) as PlannedWorkout[], next, nextExercises };
}

// ---------- Formatting helpers ----------

export function formatWeight(kg: number | null, units: 'metric' | 'imperial'): string | null {
  if (kg == null) return null;
  if (units === 'imperial') return `${Math.round(kg * 2.20462)} lb`;
  return `${Number.isInteger(kg) ? kg : kg.toFixed(1)} kg`;
}

export function formatPrescription(e: PlannedExerciseRow): string {
  const seconds = e.exercise_variations.exercises.measure === 'seconds';
  const range = e.reps_min === e.reps_max ? `${e.reps_min}` : `${e.reps_min}–${e.reps_max}`;
  const unit = seconds ? ' sec' : ' reps';
  return e.sets === 1 ? `${range}${unit}` : `${e.sets} × ${range}${unit}`;
}

export function formatDay(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export const VERSION_LABEL: Record<string, string | null> = {
  standard: null,
  seated: 'Seated',
  standing: 'Standing',
  low_impact: 'Gentler',
  harder: 'Harder',
};

export const SPLIT_LABEL: Record<string, string> = {
  full_body: 'Full body',
  upper_lower: 'Upper / lower',
  push_pull_legs: 'Push / pull / legs',
};
