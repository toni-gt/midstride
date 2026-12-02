import type { Mood } from '@/lib/feelings';
import { supabase } from './supabase';

export type Range = '7d' | '30d' | '6m' | '12m' | 'all';

export const RANGE_DAYS: Record<Range, number | null> = { '7d': 7, '30d': 30, '6m': 183, '12m': 365, all: null };

export interface WorkoutLog {
  id: string;
  started_at: string;
  finished_at: string | null;
  minutes: number | null;
  total_volume_kg: number | null;
  calories_kcal: number | null;
  mood_before: Mood | null;
  mood_after: Mood | null;
}

export interface Badge {
  code: string;
  name: string;
  description: string;
  earned_at: string | null;
}

export interface BodyLog {
  day: string;
  weight_kg: number | null;
  waist_cm: number | null;
}

export async function loadWorkouts(range: Range): Promise<WorkoutLog[]> {
  let q = supabase
    .from('workout_logs')
    .select('id, started_at, finished_at, minutes, total_volume_kg, calories_kcal, mood_before, mood_after')
    .not('finished_at', 'is', null)
    .order('started_at', { ascending: false });
  const days = RANGE_DAYS[range];
  if (days) q = q.gte('started_at', new Date(Date.now() - days * 86400000).toISOString());
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as WorkoutLog[];
}

/** Every badge, earned or not, earned ones first. */
export async function loadBadges(): Promise<Badge[]> {
  const [all, mine] = await Promise.all([
    supabase.from('achievements').select('code, name, description'),
    supabase.from('user_achievements').select('code, earned_at'),
  ]);
  if (all.error) throw all.error;
  if (mine.error) throw mine.error;
  const earned = new Map((mine.data ?? []).map((r) => [r.code as string, r.earned_at as string]));
  return (all.data ?? [])
    .map((a) => ({ ...(a as Omit<Badge, 'earned_at'>), earned_at: earned.get(a.code as string) ?? null }))
    .sort((a, b) => Number(!!b.earned_at) - Number(!!a.earned_at));
}

export async function loadBodyLogs(range: Range): Promise<BodyLog[]> {
  let q = supabase.from('body_logs').select('day, weight_kg, waist_cm').order('day');
  const days = RANGE_DAYS[range];
  if (days) q = q.gte('day', isoDate(new Date(Date.now() - days * 86400000)));
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).map((r) => ({
    day: r.day as string,
    weight_kg: r.weight_kg == null ? null : Number(r.weight_kg),
    waist_cm: r.waist_cm == null ? null : Number(r.waist_cm),
  }));
}

/** Saves today's weight and/or waist. Only the values given are changed. */
export async function logBody(userId: string, values: { weight_kg?: number; waist_cm?: number }) {
  const row: Record<string, unknown> = { user_id: userId, day: isoDate(new Date()) };
  if (values.weight_kg != null) row.weight_kg = Math.round(values.weight_kg * 10) / 10;
  if (values.waist_cm != null) row.waist_cm = Math.round(values.waist_cm * 10) / 10;
  const { error } = await supabase.from('body_logs').upsert(row, { onConflict: 'user_id,day' });
  if (error) throw error;
}

export function isoDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
