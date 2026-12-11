import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { invalidate } from './appData';
import { enqueue, flush } from './outbox';
import { supabase } from './supabase';

/** Everything the Settings screens read and edit. */
export interface Prefs {
  display_name: string;
  units: 'metric' | 'imperial';
  days_per_week: number;
  minutes_pref: number;
  equipment: string[];
  life_stage: string;
  on_glp1: boolean;
  schedule_type: string;
  feeling_goals: string[];
  cardio_finisher: boolean;
}

export const LIFE_STAGES = [
  { v: 'pre', label: 'None of these' },
  { v: 'postpartum', label: 'Postpartum' },
  { v: 'peri', label: 'Perimenopause' },
  { v: 'post', label: 'After menopause' },
  { v: 'unsure', label: 'Not sure' },
];
export const SCHEDULES = [
  { v: 'standard', label: 'Regular daytime' },
  { v: 'rotating', label: 'Rotating shifts' },
  { v: 'nights', label: 'Mostly nights' },
  { v: 'on_call', label: 'On call' },
];
export { SESSION_MINUTES as MINUTES } from './time';
export const EQUIPMENT = ['dumbbells', 'bands', 'kettlebell', 'bench', 'cable', 'machine'];

const PLAN_KEYS: (keyof Prefs)[] = ['days_per_week', 'minutes_pref', 'equipment', 'cardio_finisher'];

/** True when the saved plan no longer matches: days, minutes, equipment, or moving in or out of postpartum. */
function needsRebuild(a: Prefs, b: Prefs): boolean {
  return PLAN_KEYS.some((k) => !same(a[k], b[k])) || (a.life_stage === 'postpartum') !== (b.life_stage === 'postpartum');
}

function same(a: Prefs[keyof Prefs], b: Prefs[keyof Prefs]) {
  return Array.isArray(a) && Array.isArray(b) ? a.slice().sort().join() === b.slice().sort().join() : a === b;
}

/** Loads the signed-in member's settings each time the screen gains focus, and saves changes. */
export function usePrefs() {
  const [saved, setSaved] = useState<Prefs | null>(null);
  const [draft, setDraft] = useState<Prefs | null>(null);
  const [gymId, setGymId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    let live = true;
    Promise.all([
      supabase.from('profiles').select('id, display_name, units, days_per_week, minutes_pref, life_stage, on_glp1, schedule_type, feeling_goals, cardio_finisher').maybeSingle(),
      supabase.from('gym_profiles').select('id, equipment').eq('is_default', true).maybeSingle(),
    ]).then(([p, g]) => {
      if (!live) return;
      if (p.error || !p.data) {
        setError(p.error?.message ?? 'Could not load your settings');
        return;
      }
      const prefs: Prefs = {
        display_name: (p.data.display_name as string) ?? '',
        units: p.data.units as Prefs['units'],
        days_per_week: p.data.days_per_week as number,
        minutes_pref: p.data.minutes_pref as number,
        equipment: (g.data?.equipment as string[]) ?? [],
        life_stage: (p.data.life_stage as string) ?? 'unsure',
        on_glp1: !!p.data.on_glp1,
        schedule_type: (p.data.schedule_type as string) ?? 'standard',
        feeling_goals: (p.data.feeling_goals as string[] | null) ?? [],
        cardio_finisher: !!p.data.cardio_finisher,
      };
      setGymId((g.data?.id as string) ?? null);
      setSaved(prefs);
      setDraft(prefs);
      setError(null);
    });
    return () => {
      live = false;
    };
  }, []);

  useFocusEffect(load);

  const dirtyKeys = saved && draft ? (Object.keys(draft) as (keyof Prefs)[]).filter((k) => !same(saved[k], draft[k])) : [];
  const planChanged = !!saved && !!draft && needsRebuild(saved, draft);

  const set = (patch: Partial<Prefs>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  /** Saves the draft (or `override`); rebuilds the plan from today when needsRebuild says so. */
  const save = async (override?: Prefs): Promise<{ rebuilt: boolean }> => {
    const next = override ?? draft;
    if (!next || !saved) return { rebuilt: false };
    const rebuild = needsRebuild(saved, next);
    const { data: sess } = await supabase.auth.getSession();
    const uid = sess.session?.user.id;
    if (!uid) throw new Error('Not signed in');
    const profilePatch = {
      display_name: next.display_name.trim() || null,
      units: next.units,
      days_per_week: next.days_per_week,
      weekly_target: next.days_per_week,
      minutes_pref: next.minutes_pref,
      equipment: next.equipment,
      life_stage: next.life_stage,
      on_glp1: next.on_glp1,
      schedule_type: next.schedule_type,
      feeling_goals: next.feeling_goals.slice(0, 2),
      cardio_finisher: next.cardio_finisher,
    };
    const gymChanged = !!gymId && !same(saved.equipment, next.equipment);
    if (!rebuild) {
      // Nothing about her plan changes: save in the background, no waiting.
      enqueue(uid, { kind: 'update', table: 'profiles', patch: profilePatch, match: { id: uid } });
      if (gymChanged) enqueue(uid, { kind: 'update', table: 'gym_profiles', patch: { equipment: next.equipment }, match: { id: gymId! } });
    } else {
      // Her plan is rebuilt on the server from these answers, so they have to be there first.
      await flush();
      const { error: pErr } = await supabase.from('profiles').update(profilePatch).eq('id', uid);
      if (pErr) throw pErr;
      if (gymChanged) {
        const { error: gErr } = await supabase.from('gym_profiles').update({ equipment: next.equipment }).eq('id', gymId!);
        if (gErr) throw gErr;
      }
      const { error: rErr } = await supabase.rpc('generate_plan');
      if (rErr) throw rErr;
    }
    invalidate('profile');
    invalidate('planHome');
    setSaved(next);
    setDraft(next);
    return { rebuilt: rebuild };
  };

  return { saved, draft, set, save, dirty: dirtyKeys.length > 0, planChanged, error };
}
