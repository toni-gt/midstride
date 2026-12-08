import { supabase } from '@/lib/supabase';

// ---------- Weekly promise ----------

/** What public.my_streak() returns. */
export interface StreakInfo {
  weeks: number;
  best?: number;
  this_week_done: number;
  this_week_target: number;
  week_complete: boolean;
  target: number;
  /** She set this week's promise herself (otherwise it carries over from her last one or her plan). */
  promised?: boolean;
  /** This week is a "life happens" pause. */
  paused?: boolean;
  /** Last week was missed: this week asks for one more to win the streak back. */
  comeback?: boolean;
  /** The comeback is still open. */
  at_risk?: boolean;
  pass_available: boolean;
  passes_used: string[];
  pauses_left?: number;
  last_workout_at: string | null;
}

export const PAUSE_REASONS = [
  { v: 'unwell', label: 'Feeling unwell' },
  { v: 'injury', label: 'Injury or pain' },
  { v: 'travel', label: 'Travelling' },
  { v: 'family', label: 'Family needs me' },
  { v: 'busy', label: 'A heavy week' },
  { v: 'other', label: 'Something else' },
] as const;
export type PauseReason = (typeof PAUSE_REASONS)[number]['v'];

export async function makePromise(days: number): Promise<StreakInfo> {
  const { data, error } = await supabase.rpc('make_promise', { p_days: days });
  if (error) throw error;
  return data as StreakInfo;
}

export async function pauseWeek(reason: PauseReason): Promise<StreakInfo> {
  const { data, error } = await supabase.rpc('pause_week', { p_reason: reason });
  if (error) throw error;
  return data as StreakInfo;
}

export async function unpauseWeek(): Promise<StreakInfo> {
  const { data, error } = await supabase.rpc('unpause_week');
  if (error) throw error;
  return data as StreakInfo;
}

// ---------- Circles ----------

export interface CircleSummary {
  id: string;
  name: string;
  code: string;
  members: number;
  streak: number;
}

export interface CircleMember {
  user_id: string;
  name: string;
  me: boolean;
  weeks: number;
  done: number;
  target: number;
  kept: boolean;
  paused: boolean;
  cheered_today: boolean;
}

export interface Cheer {
  from: string;
  kind: 'cheer' | 'nudge';
  at: string;
  new?: boolean;
  circle_id?: string;
}

export interface CircleView {
  id: string;
  name: string;
  code: string;
  is_owner: boolean;
  streak: number;
  members: CircleMember[];
  cheers: Cheer[];
}

export const MAX_CIRCLE = 6;

export async function myCircles(): Promise<CircleSummary[]> {
  const { data, error } = await supabase.rpc('my_circles');
  if (error) throw error;
  return (data as CircleSummary[]) ?? [];
}

export async function circleView(id: string): Promise<CircleView> {
  const { data, error } = await supabase.rpc('circle_view', { p_circle: id });
  if (error) throw error;
  return data as CircleView;
}

export async function createCircle(name: string): Promise<{ id: string; code: string }> {
  const { data, error } = await supabase.rpc('create_circle', { p_name: name });
  if (error) throw error;
  return data as { id: string; code: string };
}

export async function joinCircle(code: string): Promise<{ id: string; already: boolean }> {
  const { data, error } = await supabase.rpc('join_circle', { p_code: code.trim().toUpperCase() });
  if (error) throw error;
  return data as { id: string; already: boolean };
}

export async function leaveCircle(id: string) {
  const { error } = await supabase.rpc('leave_circle', { p_circle: id });
  if (error) throw error;
}

export async function sendCheer(circle: string, to: string, kind: 'cheer' | 'nudge') {
  const { error } = await supabase.rpc('send_cheer', { p_circle: circle, p_to: to, p_kind: kind });
  if (error) throw error;
}

export async function unseenCheers(): Promise<Cheer[]> {
  const { data } = await supabase.rpc('unseen_cheers');
  return (data as Cheer[]) ?? [];
}

export async function markCheersSeen() {
  await supabase.rpc('mark_cheers_seen');
}

/** Link that opens the app on the join screen (and the store when it isn't installed yet). */
export const PLAY_LINK = 'https://play.google.com/store/apps/details?id=com.allbody.app';
export function inviteMessage(name: string, code: string) {
  return (
    `Join my Allbody+ circle "${name}"! We keep each other going: we each promise how many days we'll show up, ` +
    `and cheer each other on. Join on the yearly plan and we both get 2 extra months free.\n\n` +
    `Get the app: ${PLAY_LINK}\nEnter my code ${code} when you sign up (or later in Circles).\n` +
    `Already have it? allbody://join/${code}`
  );
}

// ---------- A friend's code typed before she is a member (paywall, invite link) ----------

const PENDING_KEY = 'allbody.pendingCircleCode';
export const cleanCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
export function getPendingCode(): string | null {
  try {
    const v = globalThis.localStorage?.getItem(PENDING_KEY);
    return v && v.length === 6 ? v : null;
  } catch {
    return null;
  }
}
export function setPendingCode(code: string | null) {
  try {
    if (code && cleanCode(code).length === 6) globalThis.localStorage?.setItem(PENDING_KEY, cleanCode(code));
    else globalThis.localStorage?.removeItem(PENDING_KEY);
  } catch {
    // storage unavailable: she can still enter the code in Circles later
  }
}

export const INVITE_REWARD = 'When a friend joins on the yearly plan, you both get 2 extra months: 14 months for the price of 12.';

/** Friendly words for the errors people can actually hit here. */
export function circleError(e: unknown): string {
  const hint = (e as { hint?: string })?.hint;
  if (hint === 'bad_code') return 'That code doesn’t match a circle. Check the letters and try again.';
  if (hint === 'circle_full') return 'That circle is full (6 people). Ask your friend to start another.';
  if (hint === 'too_many_circles') return 'You can be in up to 3 circles. Leave one to join this.';
  if (hint === 'already_sent') return 'You already sent that today. Tomorrow!';
  if (hint === 'no_pauses_left') return 'You have used your 6 pauses for this year.';
  if (hint === 'subscription_required') return 'Circles are part of your membership.';
  return 'Something went wrong. Please try again.';
}

// ---------- Rewards ----------

export type ShareTheme = 'peach' | 'sunset' | 'berry' | 'ocean' | 'gold';

export interface Rewards {
  points: number;
  level: number;
  level_name: string;
  level_start: number;
  next_level_at: number | null;
  next_level_name: string | null;
  breakdown: { workouts: number; kept_weeks: number; comebacks: number; challenges: number; friends: number };
  challenge: { id: string; title: string; blurb: string; goal: number; done: number; ends_on: string; complete: boolean } | null;
  share_theme: ShareTheme;
}

export const THEMES: { v: ShareTheme; label: string; level: number; bg: string; fg: string; accent: string }[] = [
  { v: 'peach', label: 'Peach', level: 1, bg: '#FDE2DC', fg: '#3B2522', accent: '#B9472F' },
  { v: 'sunset', label: 'Sunset', level: 2, bg: '#FFB38A', fg: '#3B2522', accent: '#9A3A26' },
  { v: 'berry', label: 'Berry', level: 3, bg: '#7A2E4F', fg: '#FFFFFF', accent: '#FFC2D4' },
  { v: 'ocean', label: 'Ocean', level: 4, bg: '#1F4E5F', fg: '#FFFFFF', accent: '#9FE2D8' },
  { v: 'gold', label: 'Gold', level: 5, bg: '#2B2118', fg: '#F6D58E', accent: '#F6D58E' },
];
export const themeOf = (t: ShareTheme | null | undefined) => THEMES.find((x) => x.v === t) ?? THEMES[0];

export async function myRewards(): Promise<Rewards | null> {
  const { data } = await supabase.rpc('my_rewards');
  return (data as Rewards) ?? null;
}

export async function setShareTheme(t: ShareTheme) {
  const { error } = await supabase.rpc('set_share_theme', { p_theme: t });
  if (error) throw error;
}

/** The tab's name: her circle's name when she has one, "My Circle" before, "My Circles" with several. */
export function circleTabTitle(list: CircleSummary[] | null | undefined) {
  if (!list || list.length === 0) return 'My Circle';
  if (list.length === 1) return list[0].name;
  return 'My Circles';
}
