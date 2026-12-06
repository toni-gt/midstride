// Types for the parts of the Supabase schema the app uses.
// Full generated types: npm run gen:types (needs `npx supabase login` once).

export type FitnessGoal = 'get_stronger' | 'tone_up' | 'lose_fat_keep_muscle' | 'maintain' | 'move_without_pain';
export type Experience = 'new' | 'some' | 'experienced';
export type LifeStage = 'pre' | 'postpartum' | 'peri' | 'post' | 'unsure';
export type ScheduleType = 'standard' | 'rotating' | 'nights' | 'on_call';
export type TrainingSplit = 'full_body' | 'upper_lower' | 'push_pull_legs';
export type VariationKind = 'standard' | 'seated' | 'standing' | 'low_impact' | 'harder';

export interface UserPlan {
  id: string;
  split: TrainingSplit;
  days_per_week: number;
  minutes: number;
  weeks: number;
  deload_week: number | null;
  starts_on: string;
  program_key?: string | null;
}

export interface PlannedWorkout {
  id: string;
  week: number;
  sequence: number;
  scheduled_on: string;
  title: string;
  is_deload: boolean;
  status: 'scheduled' | 'done' | 'skipped' | 'moved';
}

export interface PlannedExerciseRow {
  id: string;
  position: number;
  sets: number;
  reps_min: number;
  reps_max: number;
  target_weight_kg: number | null;
  exercise_variations: {
    kind: VariationKind;
    cue: string | null;
    uses_load?: boolean;
    exercises: { id?: string; name: string; measure: 'reps' | 'seconds'; category: string; muscle_groups?: string[] };
  };
}
