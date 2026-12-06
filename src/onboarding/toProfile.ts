import { Answers } from './steps';
import type { Experience, FitnessGoal } from '@/lib/types';

const list = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

/** Turns onboarding answers into the `profiles` update and the default gym profile. */
export function answersToProfile(a: Answers, displayName: string) {
  const picked = list(a.joints).filter((j) => j !== 'none');
  const joints = picked.filter((j) => j !== 'floor');
  const limits = picked.includes('floor') ? [...joints, 'no_floor'] : joints;
  const equipment = equipmentFor(a.equipment);
  const safety = list(a.safety).filter((s) => s !== 'none');
  const days = Number(a.days ?? 3);
  const country = deviceCountry();

  const profile = {
    display_name: displayName.trim().slice(0, 60) || null,
    goal: (a.goal as FitnessGoal) ?? 'get_stronger',
    experience: (a.experience as Experience) ?? 'new',
    mobility_limits: limits,
    days_per_week: days,
    weekly_target: days,
    minutes_pref: Number(a.minutes ?? 30),
    equipment,
    country,
    units: 'imperial', // pounds for everyone until she switches (Settings → Units, or kg | lb in a workout)
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Toronto',
    screening_flagged: safety.length > 0,
    feeling_goals: list(a.feel).slice(0, 2),
  };

  const gymName = a.equipment === 'home' ? 'Home' : 'My gym';
  return { profile, gym: { name: gymName, equipment } };
}

export const GYM_EQUIPMENT = ['dumbbells', 'bands', 'kettlebell', 'bench', 'cable', 'machine'];
const GYM = GYM_EQUIPMENT;
const HOME = ['dumbbells', 'bands'];

/** Where she trains → the equipment her plan can use (a chair and a wall are always assumed). */
export function equipmentFor(where: string | string[] | undefined): string[] {
  const w = Array.isArray(where) ? where[0] : where;
  if (w === 'home') return HOME;
  if (w === 'gym' || w === 'both') return GYM;
  // Answers saved by an older version of onboarding were a list of equipment.
  return list(where).filter((e) => e !== 'none');
}

const CANADIAN_TZ = /^America\/(Toronto|Montreal|Vancouver|Edmonton|Winnipeg|Regina|Swift_Current|Halifax|Moncton|Glace_Bay|Goose_Bay|St_Johns|Whitehorse|Dawson|Dawson_Creek|Yellowknife|Iqaluit|Rankin_Inlet|Resolute|Cambridge_Bay|Inuvik|Atikokan|Creston|Fort_Nelson|Blanc-Sablon)$/;

/**
 * Picks Canada or the US for pricing. Many Canadian iPhones use "English (US)",
 * so a Canadian time zone wins over the language region. She can change units in Settings.
 */
export function deviceCountry(): 'CA' | 'US' {
  try {
    const { locale, timeZone } = Intl.DateTimeFormat().resolvedOptions();
    if (CANADIAN_TZ.test(timeZone ?? '')) return 'CA';
    if ((locale ?? '').toUpperCase().endsWith('-US')) return 'US';
  } catch {
    // Fall through to the default.
  }
  return 'CA';
}

export function isScreeningFlagged(a: Answers) {
  return list(a.safety).some((s) => s !== 'none');
}
