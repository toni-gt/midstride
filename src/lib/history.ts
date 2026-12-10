import { supabase } from './supabase';
import type { VariationKind } from './types';

// ---------- Strength: one row per exercise version she has trained ----------

export interface StrengthRow {
  variation_id: string;
  working_weight_kg: number | null;
  working_reps: number | null;
  est_1rm_kg: number | null;
  updated_at: string;
  exercise_variations: { kind: VariationKind; level: number; exercises: { id: string; name: string; category: string; measure: 'reps' | 'seconds'; muscle_groups: string[] } };
}

export async function loadStrength(): Promise<{ rows: StrengthRow[]; prCounts: Record<string, number> }> {
  const [p, pr] = await Promise.all([
    supabase
      .from('exercise_progress')
      .select('variation_id, working_weight_kg, working_reps, est_1rm_kg, updated_at, exercise_variations(kind, level, exercises(id, name, category, measure, muscle_groups))')
      .order('updated_at', { ascending: false }),
    supabase.from('personal_records').select('variation_id'),
  ]);
  if (p.error) throw p.error;
  if (pr.error) throw pr.error;
  const prCounts: Record<string, number> = {};
  for (const r of pr.data ?? []) prCounts[r.variation_id as string] = (prCounts[r.variation_id as string] ?? 0) + 1;
  const rows = ((p.data ?? []) as unknown as StrengthRow[]).map((r) => ({
    ...r,
    working_weight_kg: r.working_weight_kg == null ? null : Number(r.working_weight_kg),
    est_1rm_kg: r.est_1rm_kg == null ? null : Number(r.est_1rm_kg),
  }));
  return { rows, prCounts };
}

// ---------- One exercise version over time ----------

export interface SessionPoint {
  workout_id: string;
  day: string; // ISO date
  sets: { reps: number | null; weight_kg: number | null; rir: number | null }[];
  best_weight: number | null;
  best_reps: number;
  est_1rm: number | null;
}

export interface PR {
  kind: 'max_weight' | 'max_reps' | 'est_1rm' | 'max_volume';
  value: number;
  achieved_at: string;
}

export async function loadExerciseHistory(variationId: string) {
  const [v, sets, prs, prog] = await Promise.all([
    supabase
      .from('exercise_variations')
      .select('kind, level, uses_load, exercises(id, name, category, measure, muscle_groups)')
      .eq('id', variationId)
      .single(),
    supabase
      .from('set_logs')
      .select('workout_id, reps, weight_kg, rir, logged_at')
      .eq('variation_id', variationId)
      .eq('is_warmup', false)
      .order('logged_at', { ascending: true })
      .limit(1000),
    supabase.from('personal_records').select('kind, value, achieved_at').eq('variation_id', variationId).order('achieved_at', { ascending: false }),
    supabase.from('exercise_progress').select('working_weight_kg, est_1rm_kg').eq('variation_id', variationId).maybeSingle(),
  ]);
  if (v.error) throw v.error;
  if (sets.error) throw sets.error;
  if (prs.error) throw prs.error;

  // Group sets by workout; Epley-style estimate matching finish_workout (reps in reserve count toward capacity).
  const byWorkout = new Map<string, SessionPoint>();
  for (const s of sets.data ?? []) {
    const id = s.workout_id as string;
    const d = new Date(s.logged_at as string);
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const p = byWorkout.get(id) ?? { workout_id: id, day, sets: [], best_weight: null, best_reps: 0, est_1rm: null };
    const w = s.weight_kg == null ? null : Number(s.weight_kg);
    const reps = (s.reps as number | null) ?? 0;
    p.sets.push({ reps: s.reps as number | null, weight_kg: w, rir: s.rir as number | null });
    if (w != null && (p.best_weight == null || w > p.best_weight)) p.best_weight = w;
    p.best_reps = Math.max(p.best_reps, reps);
    if (w != null) {
      const e = w * (1 + (reps + ((s.rir as number | null) ?? 0)) / 30);
      p.est_1rm = Math.max(p.est_1rm ?? 0, Math.round(e * 10) / 10);
    }
    byWorkout.set(id, p);
  }

  type V = { kind: VariationKind; level: number; uses_load: boolean; exercises: { id: string; name: string; category: string; measure: 'reps' | 'seconds'; muscle_groups: string[] } };
  return {
    variation: v.data as unknown as V,
    sessions: [...byWorkout.values()],
    prs: (prs.data ?? []).map((r) => ({ ...r, value: Number(r.value) })) as PR[],
    working_weight_kg: prog.data?.working_weight_kg == null ? null : Number(prog.data.working_weight_kg),
    est_1rm_kg: prog.data?.est_1rm_kg == null ? null : Number(prog.data.est_1rm_kg),
  };
}

// ---------- Workout log ----------

export interface WorkoutSummary {
  id: string;
  title: string | null;
  source: 'plan' | 'single' | 'custom';
  started_at: string;
  minutes: number | null;
  total_volume_kg: number | null;
  calories_kcal: number | null;
  calories_weight_known: boolean | null;
  rating: 'too_easy' | 'just_right' | 'too_hard' | null;
  set_logs: { count: number }[];
}

export async function loadWorkoutList(limit = 30): Promise<WorkoutSummary[]> {
  const { data, error } = await supabase
    .from('workout_logs')
    .select('id, title, source, started_at, minutes, total_volume_kg, calories_kcal, calories_weight_known, rating, set_logs(count)')
    .not('finished_at', 'is', null)
    .order('started_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as unknown as WorkoutSummary[];
}

export interface WorkoutDetail extends Omit<WorkoutSummary, 'set_logs'> {
  set_logs: {
    set_no: number;
    reps: number | null;
    weight_kg: number | null;
    rir: number | null;
    is_warmup: boolean;
    logged_at: string;
    variation_id: string;
    exercise_variations: { kind: VariationKind; exercises: { name: string; measure: 'reps' | 'seconds'; category: string } };
  }[];
}

export async function loadWorkout(id: string): Promise<WorkoutDetail> {
  const { data, error } = await supabase
    .from('workout_logs')
    .select(
      'id, title, source, started_at, minutes, total_volume_kg, calories_kcal, calories_weight_known, rating, set_logs(set_no, reps, weight_kg, rir, is_warmup, logged_at, variation_id, exercise_variations(kind, exercises(name, measure, category)))',
    )
    .eq('id', id)
    .single();
  if (error) throw error;
  return data as unknown as WorkoutDetail;
}

// ---------- Progress photos (private bucket, one folder per member) ----------

export type Pose = 'front' | 'side' | 'back';
export interface Photo {
  id: string;
  taken_on: string;
  pose: Pose;
  storage_path: string;
  url?: string;
}

const BUCKET = 'progress-photos';

export async function loadPhotos(): Promise<Photo[]> {
  const { data, error } = await supabase.from('progress_photos').select('id, taken_on, pose, storage_path').order('taken_on', { ascending: false });
  if (error) throw error;
  const photos = (data ?? []) as Photo[];
  if (!photos.length) return photos;
  // Short-lived signed links: the bucket is private, so photos never have a public address.
  const { data: signed, error: sErr } = await supabase.storage.from(BUCKET).createSignedUrls(photos.map((p) => p.storage_path), 60 * 60);
  if (sErr) throw sErr;
  const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  return photos.map((p) => ({ ...p, url: urls.get(p.storage_path) ?? undefined }));
}

export async function uploadPhoto(userId: string, pose: Pose, uri: string, mimeType: string | undefined, day: string) {
  const type = mimeType && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';
  const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : type === 'image/heic' ? 'heic' : 'jpg';
  const path = `${userId}/${day}-${pose}-${Date.now()}.${ext}`;
  const body = await (await fetch(uri)).arrayBuffer();
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: type, upsert: false });
  if (error) throw error;
  const { error: rErr } = await supabase.from('progress_photos').insert({ user_id: userId, taken_on: day, pose, storage_path: path });
  if (rErr) {
    await supabase.storage.from(BUCKET).remove([path]);
    throw rErr;
  }
}

export async function deletePhoto(p: Photo) {
  const { error } = await supabase.storage.from(BUCKET).remove([p.storage_path]);
  if (error) throw error;
  const { error: rErr } = await supabase.from('progress_photos').delete().eq('id', p.id);
  if (rErr) throw rErr;
}

/**
 * True right after her very first finished workout, when she has no progress photos yet:
 * the moment to ask for a Before photo. Never throws (false on any error).
 */
export async function shouldAskBeforePhoto(): Promise<boolean> {
  try {
    const [{ count: workouts }, { count: photos }] = await Promise.all([
      supabase.from('workout_logs').select('id', { count: 'exact', head: true }).not('finished_at', 'is', null),
      supabase.from('progress_photos').select('id', { count: 'exact', head: true }),
    ]);
    return (workouts ?? 0) === 1 && (photos ?? 0) === 0;
  } catch {
    return false;
  }
}
