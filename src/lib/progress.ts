import { supabase } from './supabase';

export type Range = '7d' | '30d' | '6m' | '12m' | 'all';

export const RANGE_DAYS: Record<Range, number | null> = { '7d': 7, '30d': 30, '6m': 183, '12m': 365, all: null };

export interface WorkoutLog {
  id: string;
  started_at: string;
  finished_at: string | null;
  minutes: number | null;
  total_volume_kg: number | null;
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
}

export async function loadWorkouts(range: Range): Promise<WorkoutLog[]> {
  let q = supabase
    .from('workout_logs')
    .select('id, started_at, finished_at, minutes, total_volume_kg')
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
  let q = supabase.from('body_logs').select('day, weight_kg').not('weight_kg', 'is', null).order('day');
  const days = RANGE_DAYS[range];
  if (days) q = q.gte('day', isoDate(new Date(Date.now() - days * 86400000)));
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).map((r) => ({ day: r.day as string, weight_kg: r.weight_kg == null ? null : Number(r.weight_kg) }));
}

export async function logWeight(userId: string, kg: number) {
  const { error } = await supabase
    .from('body_logs')
    .upsert({ user_id: userId, day: isoDate(new Date()), weight_kg: Math.round(kg * 10) / 10 }, { onConflict: 'user_id,day' });
  if (error) throw error;
}

export function isoDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
