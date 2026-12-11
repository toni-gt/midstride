import { supabase } from './supabase';
import type { PlannedExerciseRow, PlannedWorkout, UserPlan } from './types';
import { plannedRowsToItems, type PlannedItemRow, type SessionItem } from '@/workout/api';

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
    .select('id, split, days_per_week, minutes, weeks, deload_week, starts_on, program_key')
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
  const nextExercises = next ? await loadSessionExercises(next.id) : [];

  return { plan: plan as UserPlan, workouts: (workouts ?? []) as PlannedWorkout[], next, nextExercises };
}

/**
 * The Workout tab's data in one request (`plan_home`): moves missed sessions forward, then returns the
 * active plan, its sessions, and the next session's exercises, also as ready-to-start workout items.
 */
export async function loadPlanHome(): Promise<{ overview: PlanOverview | null; nextItems: SessionItem[] }> {
  const { data, error } = await supabase.rpc('plan_home');
  if (error) throw error;
  if (!data) return { overview: null, nextItems: [] };
  const d = data as { plan: UserPlan; workouts: PlannedWorkout[] | null; next_id: string | null; next_exercises: PlannedItemRow[] | null };
  const workouts = d.workouts ?? [];
  const rows = d.next_exercises ?? [];
  const next = workouts.find((w) => w.id === d.next_id) ?? null;
  return {
    overview: { plan: d.plan, workouts, next, nextExercises: rows as unknown as PlannedExerciseRow[] },
    nextItems: plannedRowsToItems(rows),
  };
}

/** Exercises for one planned session, in order. */
export async function loadSessionExercises(workoutId: string): Promise<PlannedExerciseRow[]> {
  const { data, error } = await supabase
    .from('planned_exercises')
    .select(
      'id, position, sets, reps_min, reps_max, target_weight_kg, exercise_variations(kind, cue, uses_load, exercises(id, name, measure, category, muscle_groups))',
    )
    .eq('planned_workout_id', workoutId)
    .order('position');
  if (error) throw error;
  return (data ?? []) as unknown as PlannedExerciseRow[];
}

// ---------- Phases ----------

export type Phase = { name: string; blurb: string };

/** Lighter weeks, matching generate_plan: every 4th week in plans of 9+ weeks, else the last week (4+ weeks). */
export function deloadWeeks(weeks: number): number[] {
  if (weeks >= 9) return Array.from({ length: Math.floor(weeks / 4) }, (_, i) => (i + 1) * 4);
  return weeks >= 4 ? [weeks] : [];
}

/** Plans are told as phases: Foundations → Build → Peak, with the lighter weeks as Recovery. */
export function phaseFor(week: number, weeks: number): Phase {
  const easy = deloadWeeks(weeks);
  if (easy.includes(week)) return { name: 'Recovery', blurb: 'Lighter loads so your body can absorb the work.' };
  const training = weeks - easy.length;
  const nth = week - easy.filter((w) => w < week).length; // training weeks so far, this one included
  const third = nth / Math.max(training, 1);
  if (training <= 2 || third <= 1 / 3) return { name: 'Foundations', blurb: 'Learn the moves and find your starting weights.' };
  if (third <= 2 / 3) return { name: 'Build', blurb: 'Weights creep up when sessions feel comfortable.' };
  return { name: 'Peak', blurb: 'Your strongest weeks: you push a little closer to your limit.' };
}

/** True in the first week of a new exercise block, matching generate_plan: weeks 5 and 9 in 9+ week plans, halfway in 6-8 week plans. */
export function newExercisesWeek(week: number, weeks: number): boolean {
  if (weeks >= 9) return week === 5 || week === 9;
  if (weeks >= 6) return week === Math.floor(weeks / 2) + 1;
  return false;
}

export function phaseList(weeks: number) {
  const out: { name: string; blurb: string; from: number; to: number }[] = [];
  for (let w = 1; w <= weeks; w++) {
    const p = phaseFor(w, weeks);
    const last = out[out.length - 1];
    if (last && last.name === p.name) last.to = w;
    else out.push({ ...p, from: w, to: w });
  }
  return out;
}

/** Monday-to-Sunday dates of the week containing `d`. */
export function weekOf(d: Date): Date[] {
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}

export function toIso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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
