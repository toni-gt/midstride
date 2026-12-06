import { supabase } from './supabase';
import type { LifeStage, ScheduleType } from './types';
import { deloadWeeks } from './plan';

export interface ProfileSummary {
  display_name: string | null;
  units: 'metric' | 'imperial';
  mobility_limits: string[];
  on_glp1: boolean;
  schedule_type: ScheduleType;
  life_stage: LifeStage;
  screening_flagged: boolean;
  goal: string;
  country: string | null;
  feeling_goals: string[] | null;
}

export async function loadProfile(): Promise<ProfileSummary | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('display_name, units, mobility_limits, on_glp1, schedule_type, life_stage, screening_flagged, goal, country, feeling_goals')
    .maybeSingle();
  if (error) throw error;
  return data as ProfileSummary | null;
}

const JOINT_NAMES: Record<string, string> = {
  knee: 'knees',
  hip: 'hips',
  back: 'lower back',
  shoulder: 'shoulders',
  wrist: 'wrists',
};

/** Plain-language reasons this plan fits her, shown on the "Your plan" screen. */
export function planHighlights(p: ProfileSummary, weeks: number): string[] {
  const out: string[] = [];
  const joints = p.mobility_limits.filter((j) => j !== 'no_floor').map((j) => JOINT_NAMES[j] ?? j);
  if (joints.length) out.push(`Gentler versions of exercises that load your ${joinList(joints)}`);
  if (p.mobility_limits.includes('no_floor')) out.push('No floor work: standing, wall and chair versions only');
  if (p.on_glp1) out.push('Strength in every session to protect your muscle on your GLP-1');
  if (p.life_stage === 'postpartum')
    out.push('Gentle pelvic floor work in every session while you rebuild after having a baby');
  if (p.life_stage === 'peri' || p.life_stage === 'post')
    out.push('Progressive strength training to support bone and muscle through menopause');
  if (p.schedule_type !== 'standard') out.push('Built around your shifts: add them anytime and your week re-plans');
  out.push('Weights adjust after every workout, up when it feels easy and down if you struggle');
  const easy = deloadWeeks(weeks);
  if (easy.length > 1) out.push(`Weeks ${joinList(easy.map(String))} are lighter recovery weeks, so you keep going without burning out`);
  else if (easy.length) out.push(`Week ${easy[0]} is a lighter recovery week`);
  return out;
}

function joinList(items: string[]) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
