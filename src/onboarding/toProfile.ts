import { Answers } from './steps';
import type { Experience, FitnessGoal, LifeStage, ScheduleType } from '@/lib/types';

const list = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

/** Turns onboarding answers into the `profiles` update and the default gym profile. */
export function answersToProfile(a: Answers, displayName: string) {
  const joints = list(a.joints).filter((j) => j !== 'none');
  const limits = a.floor === 'no_floor' ? [...joints, 'no_floor'] : joints;
  const equipment = list(a.equipment).filter((e) => e !== 'none');
  const safety = list(a.safety).filter((s) => s !== 'none');
  const days = Number(a.days ?? 3);
  const country = (a.country as string) ?? 'CA';

  const profile = {
    display_name: displayName.trim().slice(0, 60) || null,
    goal: (a.goal as FitnessGoal) ?? 'get_stronger',
    experience: (a.experience as Experience) ?? 'new',
    life_stage: (a.lifeStage as LifeStage) ?? 'unsure',
    on_glp1: a.glp1 === 'yes',
    glp1_dose_weekday: a.glp1 === 'yes' && a.glp1Day !== undefined ? Number(a.glp1Day) : null,
    mobility_limits: limits,
    days_per_week: days,
    weekly_target: days,
    minutes_pref: Number(a.minutes ?? 30),
    schedule_type: (a.schedule as ScheduleType) ?? 'standard',
    focus_muscles: list(a.focus).slice(0, 3),
    equipment,
    country,
    units: country === 'US' ? 'imperial' : 'metric',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Toronto',
    screening_flagged: safety.length > 0,
  };

  const gymName = equipment.includes('machine') || equipment.includes('cable') ? 'My gym' : 'Home';
  return { profile, gym: { name: gymName, equipment } };
}

export function isScreeningFlagged(a: Answers) {
  return list(a.safety).some((s) => s !== 'none');
}
