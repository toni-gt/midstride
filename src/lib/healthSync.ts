import { storeGet, storeSet } from '@/onboarding/store';
import { health } from './health';
import { supabase } from './supabase';

const KEY = 'allbody.health.v1';

export function healthConnected(): boolean {
  return storeGet(KEY) === 'on';
}

export function setHealthConnected(on: boolean) {
  storeSet(KEY, on ? 'on' : null);
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Copies her latest body weight from Apple Health / Health Connect into today's body log,
 * so calorie estimates use her real weight. Never overwrites a weight she typed herself today.
 */
export async function importWeightFromHealth(): Promise<number | null> {
  if (!healthConnected()) return null;
  try {
    const kg = await health.latestWeightKg();
    if (!kg || kg < 30 || kg > 400) return null;
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return null;
    const { data: last } = await supabase
      .from('body_logs')
      .select('day, weight_kg')
      .not('weight_kg', 'is', null)
      .order('day', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (last && Number(last.weight_kg) === kg) return kg;
    if (last?.day === today()) return Number(last.weight_kg);
    const { data: row } = await supabase.from('body_logs').select('id').eq('day', today()).maybeSingle();
    if (row) await supabase.from('body_logs').update({ weight_kg: kg }).eq('id', row.id);
    else await supabase.from('body_logs').insert({ user_id: auth.user.id, day: today(), weight_kg: kg });
    return kg;
  } catch {
    return null;
  }
}

/** Saves a finished workout (with its calories) to Apple Health / Health Connect, if she connected it. */
export async function saveWorkoutToHealth(workoutId: string): Promise<boolean> {
  if (!healthConnected()) return false;
  try {
    const { data } = await supabase
      .from('workout_logs')
      .select('id, title, started_at, minutes, calories_kcal')
      .eq('id', workoutId)
      .maybeSingle();
    if (!data?.minutes) return false;
    const start = new Date(data.started_at as string);
    const end = new Date(start.getTime() + Number(data.minutes) * 60000);
    await health.saveWorkout({
      id: data.id as string,
      title: (data.title as string) || 'Strength workout',
      start,
      end,
      kcal: (data.calories_kcal as number | null) ?? null,
    });
    return true;
  } catch {
    return false;
  }
}
