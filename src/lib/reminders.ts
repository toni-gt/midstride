import * as Notifications from 'expo-notifications';
import { registerForPush } from '@/lib/push';
import type { StreakInfo } from '@/lib/engagement';
import { Platform } from 'react-native';
import { storeGet, storeSet } from '@/onboarding/store';
import {
  type FeelingGoal,
  type MessageContext,
  moodStats,
  MORNING_TITLES,
  proofLine,
  restCandidates,
  weekAtRiskMessage,
  winBackMessage,
  workoutCandidates,
  WORKOUT_TITLES,
  type MoodLog,
} from './feelings';
import { enqueue, pendingCount } from './outbox';
import { supabase } from './supabase';

// Reminders live on the phone (local notifications): no server, no push tokens.
// They are rebuilt from her plan each time the app opens, after a workout and when settings change,
// so a moved or finished session never leaves a stale reminder behind.

export interface ReminderPrefs {
  workouts: boolean; // a nudge on each planned workout day, at the time she picks
  hour: number; // 0-23, her local time
  minute: number;
  motivation: boolean; // a kind message every morning
}

// Both are on by default: workout reminders and the daily message start at 6:00 AM local time.
export const MOTIVATION_HOUR = 6;
const KEY = 'allbody.reminders.v2';
const ASKED_KEY = 'allbody.notificationsAsked';
const DEFAULTS: ReminderPrefs = { workouts: true, hour: 6, minute: 0, motivation: true };
// iOS keeps at most 64 pending notifications: 28 daily messages + up to ~24 workout days fits.
const DAYS_AHEAD = 28;
/** Moves the message rotation each time reminders are refreshed. */
const SEED_KEY = 'reminder_seed';

/** 8:00 AM / 08:00, following the phone's clock setting. */
export function timeLabel(h: number, m: number) {
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function loadReminderPrefs(): ReminderPrefs {
  try {
    return { ...DEFAULTS, ...JSON.parse(storeGet(KEY) ?? '{}') };
  } catch {
    return DEFAULTS;
  }
}

export function saveReminderPrefs(p: ReminderPrefs) {
  storeSet(KEY, JSON.stringify(p));
  // Also saved to her account (in the background), so a new phone starts with her own settings.
  supabase.auth.getSession().then(({ data }) => {
    const uid = data.session?.user.id;
    if (uid) enqueue(uid, { kind: 'update', table: 'profiles', patch: { reminder_prefs: p }, match: { id: uid } });
  });
}

/**
 * Picks up the reminder settings saved on her account (for example after she moves to a new phone).
 * Settings saved on this phone that never reached the account are sent up instead.
 */
export async function pullReminderPrefs(): Promise<void> {
  // A change from this phone is still on its way up: keep it rather than the older account copy.
  if (pendingCount() > 0) return;
  const { data } = await supabase.from('profiles').select('reminder_prefs').maybeSingle();
  const remote = data?.reminder_prefs as Partial<ReminderPrefs> | null | undefined;
  if (remote && typeof remote === 'object') {
    storeSet(KEY, JSON.stringify({ ...DEFAULTS, ...remote }));
  } else if (storeGet(KEY)) {
    saveReminderPrefs(loadReminderPrefs());
  }
}

const supported = Platform.OS === 'ios' || Platform.OS === 'android';

// Show reminders even when the app is open.
if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

/** Asks for permission if needed. False when she said no (then only Settings can turn it on). */
export async function ensureNotificationPermission(): Promise<boolean> {
  if (!supported) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('reminders', {
      name: 'Workout reminders',
      // eslint-disable-next-line import/namespace -- re-exported by expo-notifications; the lint resolver misses it
      importance: Notifications.AndroidImportance.DEFAULT,
      lightColor: '#F4907D',
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) {
    registerForPush();
    return true;
  }
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  if (asked.granted) registerForPush();
  return asked.granted;
}


export const MOTIVATION_LINES = [
  'Strong looks like you. Have a beautiful day.',
  'Every rep you do is strength in the bank.',
  'Your body is not a before picture. It’s doing amazing things right now.',
  'Progress, not perfection. Showing up is everything.',
  'A short walk or a gentle stretch today will help tomorrow feel easier.',
  'You don’t have to be fast. You just have to keep going.',
  'Drink some water and give yourself credit. You’re doing the work.',
  'Strength is for every body. Including yours, especially yours.',
  'Rest days build muscle too. Be kind to yourself today.',
  'You are allowed to take up space, in the gym and everywhere else.',
  'Small steps, every week. That’s how strong is built.',
  'Your future self is already proud of you.',
  'Feeling tired? A five-minute stretch still counts.',
  'Breathe in. Stand tall. You’ve got this today.',
  'Comparison steals joy. Your only competition is yesterday’s you.',
  'Strong women lift each other up. Start with yourself.',
  'Celebrate one thing your body did for you this week.',
  'Consistency beats intensity. Keep showing up.',
  'You’re not starting over, you’re starting stronger.',
  'Move because you love your body, not because you have to.',
  'Every body is a strong body in progress.',
  'Your pace is the right pace.',
  'Today, choose the version of you that keeps promises.',
  'Soft heart, strong body. You can be both.',
  'Five minutes of movement beats zero minutes every time.',
  'Your body hears everything your mind says. Speak kindly.',
  'Strong is a feeling, not a size.',
  'You’re building something that lasts.',
  'Be the woman who doesn’t give up on herself.',
  'Show up messy. Show up tired. Just show up.',
  'There’s no finish line for feeling good. Keep going.',
  'Glow comes from the inside out. Feed it today.',
  'Your strongest muscle is the one that keeps you coming back.',
  'You’ve done hard things before. Today is no different.',
  'Rest, reset, rise again.',
  'You were made to move. Enjoy it today.',
  'Proud of you for still being here and still trying.',
  'Curves and courage. That’s a strong combination.',
  'Little by little becomes a lot.',
  'Treat your body like someone you love. Because you do.',
  'Make today count, even if it’s just a stretch.',
];

/** The daily message for a given morning; the same date always gets the same message. */
export function motivationFor(when: Date) {
  return MOTIVATION_LINES[Math.floor(when.getTime() / 86400000) % MOTIVATION_LINES.length];
}

function at(day: string, hour: number, minute: number) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute, 0, 0);
}

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Reminders are on by default, so the first time she reaches the app we ask for notification
 * permission once. If she says no, nothing is scheduled and Settings explains how to turn them on.
 */
export async function askNotificationsOnce() {
  if (!supported || storeGet(ASKED_KEY)) return;
  storeSet(ASKED_KEY, '1');
  const p = loadReminderPrefs();
  if (p.workouts || p.motivation) await ensureNotificationPermission();
}

/** Removes every scheduled Allbody notification (used on sign-out and account deletion). */
export function cancelAllReminders() {
  if (supported) Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
}

/** Cancels and re-creates all Allbody reminders from her current plan. Safe to call often. */
export async function syncReminders(prefs: ReminderPrefs = loadReminderPrefs()): Promise<number> {
  if (!supported) return 0;
  await Notifications.cancelAllScheduledNotificationsAsync();
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return 0;
  // The paywall promises a reminder before a free trial turns paid, so this one ignores her
  // reminder settings. The end date comes from our server, so it stays right on every phone.
  const trial = await scheduleTrialEndReminder();
  if (!prefs.workouts && !prefs.motivation) return trial;

  const now = new Date();
  const until = new Date(now.getTime() + DAYS_AHEAD * 86400000);
  const [{ data: plan }, { data: profile }, feelings] = await Promise.all([
    supabase.from('user_plans').select('id').eq('is_active', true).maybeSingle(),
    supabase.from('profiles').select('display_name').maybeSingle(),
    loadFeelingContext(),
  ]);
  const name = ((profile?.display_name as string | null) ?? '').trim();
  let sessions: { scheduled_on: string; title: string }[] = [];
  if (plan) {
    const { data } = await supabase
      .from('planned_workouts')
      .select('scheduled_on, title')
      .eq('plan_id', plan.id)
      .eq('status', 'scheduled')
      .gte('scheduled_on', iso(now))
      .lte('scheduled_on', iso(until))
      .order('scheduled_on');
    sessions = (data ?? []) as typeof sessions;
  }

  const seed = Number(storeGet(SEED_KEY) ?? '0') + 7;
  storeSet(SEED_KEY, String(seed % 100000));
  const planned = planNotifications(prefs, sessions, now, name, feelings, seed);
  for (const n of planned) {
    await Notifications.scheduleNotificationAsync({
      content: { title: n.title, body: n.body, data: { url: '/workout' } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: n.when,
        ...(Platform.OS === 'android' ? { channelId: 'reminders' } : {}),
      },
    });
  }
  return planned.length + trial;
}

/** Her feeling goals, before/after history and streak, for choosing messages. Never throws. */
export async function loadFeelingContext(): Promise<FeelingContext> {
  try {
    const [{ data: profile }, { data: logs }, { data: streak }] = await Promise.all([
      supabase.from('profiles').select('feeling_goals').maybeSingle(),
      supabase
        .from('workout_logs')
        .select('mood_before, mood_after, finished_at')
        .not('finished_at', 'is', null)
        .order('finished_at', { ascending: false })
        .limit(20),
      supabase.rpc('my_streak'),
    ]);
    const st = streak as StreakInfo | null;
    return {
      goals: ((profile?.feeling_goals as FeelingGoal[] | null) ?? []).slice(0, 2),
      proof: proofLine(moodStats((logs ?? []) as MoodLog[])),
      streakWeeks: st?.weeks ?? 0,
      weekLeft: st ? Math.max(0, st.this_week_target - st.this_week_done) : 0,
      passAvailable: st?.pass_available ?? true,
      lastWorkoutAt: st?.last_workout_at ? new Date(st.last_workout_at) : null,
    };
  } catch {
    return NO_FEELINGS;
  }
}

export type { StreakInfo };

/** Days before a trial turns paid that she gets a heads-up (the paywall's timeline says so). */
export const TRIAL_REMINDER_DAYS = 2;

async function scheduleTrialEndReminder(): Promise<number> {
  const { data } = await supabase.rpc('my_access');
  const a = data as { active?: boolean; until?: string | null; period_type?: string | null; status?: string | null } | null;
  if (!a?.active || a.period_type !== 'trial' || a.status === 'cancelled' || !a.until) return 0;
  const ends = Date.parse(a.until);
  const when = new Date(ends - TRIAL_REMINDER_DAYS * 86400000);
  if (!Number.isFinite(ends) || when.getTime() < Date.now() + 60000) return 0;
  const day = new Date(ends).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Your free trial ends in 2 days',
      body: `Your membership starts on ${day}. Nothing to do if you're staying. To cancel, use your store's subscription settings.`,
      data: { url: '/prefs/account' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: when,
      ...(Platform.OS === 'android' ? { channelId: 'reminders' } : {}),
    },
  });
  return 1;
}

export interface PlannedNotification {
  when: Date;
  title: string;
  body: string;
  kind: 'workout' | 'motivation' | 'week' | 'winback';
}

/** What the planner knows about her beyond the schedule. Everything is optional. */
export interface FeelingContext {
  goals: FeelingGoal[];
  proof: string | null;
  streakWeeks: number;
  /** Workouts still needed this week (0 when the week is done), and whether this month's pass is unused. */
  weekLeft: number;
  passAvailable: boolean;
  lastWorkoutAt: Date | null;
}

const NO_FEELINGS: FeelingContext = { goals: [], proof: null, streakWeeks: 0, weekLeft: 0, passAvailable: true, lastWorkoutAt: null };
/** Days after her last workout that a gentle "come back" message replaces the day's message. */
const WIN_BACK_DAYS = [3, 7, 14];
/** Saturday: the week-at-risk nudge when 1 or 2 workouts are still needed. */
const WEEK_NUDGE_WEEKDAY = 6;

/**
 * Works out which notifications to schedule (pure, so it can be tested). At most one a day:
 * - 3, 7 and 14 days after her last workout: a warm "whenever you're ready" message;
 * - Saturday, if this week still needs 1 or 2 workouts: keep your streak / finish your week;
 * - each planned workout day: a reminder at her chosen time, written around the feeling she
 *   wants (or, every third time, proof from her own workouts);
 * - other days: a morning message at 6:00 matched to her feeling goal.
 */
export function planNotifications(
  prefs: ReminderPrefs,
  sessions: { scheduled_on: string; title: string }[],
  now: Date,
  name: string,
  feelings: FeelingContext = NO_FEELINGS,
  seed = 0,
): PlannedNotification[] {
  if (!prefs.workouts && !prefs.motivation) return [];
  // No message is used twice in the weeks scheduled, titles change every day, and `seed`
  // moves the starting point each time reminders are refreshed, so the order keeps changing.
  const usedBodies = new Set<string>();
  const fresh = (candidates: string[], start: number, fallback: string[] = MOTIVATION_LINES): string => {
    const pools = [candidates, fallback];
    for (const pool of pools) {
      for (let k = 0; k < pool.length; k++) {
        const line = pool[(((start + k) % pool.length) + pool.length) % pool.length];
        if (!usedBodies.has(line)) {
          usedBodies.add(line);
          return line;
        }
      }
    }
    return fallback[((start % fallback.length) + fallback.length) % fallback.length];
  };
  let lastTitle = '';
  const freshTitle = (titles: string[], start: number) => {
    let t = titles[(((start) % titles.length) + titles.length) % titles.length];
    if (t === lastTitle) t = titles[(((start + 1) % titles.length) + titles.length) % titles.length];
    lastTitle = t;
    return t;
  };
  const ctx: MessageContext = { goals: feelings.goals, name, proof: feelings.proof, streakWeeks: feelings.streakWeeks };
  const byDay = new Map<string, PlannedNotification>();
  const add = (day: string, n: PlannedNotification) => {
    if (n.when > now && !byDay.has(day)) byDay.set(day, n);
  };
  const nudgeHour = prefs.workouts ? prefs.hour : MOTIVATION_HOUR;
  const nudgeMinute = prefs.workouts ? prefs.minute : 0;

  // 1. Coming back after time away (most important, so it goes in first).
  if (feelings.lastWorkoutAt) {
    const last = feelings.lastWorkoutAt;
    for (const k of WIN_BACK_DAYS) {
      const day = iso(new Date(last.getFullYear(), last.getMonth(), last.getDate() + k));
      add(day, { when: at(day, nudgeHour, nudgeMinute), kind: 'winback', ...winBackMessage(k) });
    }
  }

  // 2. The end of a week that still needs one or two workouts.
  if (feelings.weekLeft > 0 && feelings.weekLeft <= 2) {
    const toSat = (WEEK_NUDGE_WEEKDAY - now.getDay() + 7) % 7;
    const day = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + toSat));
    add(day, { when: at(day, nudgeHour, nudgeMinute), kind: 'week', ...weekAtRiskMessage(ctx, feelings.weekLeft, feelings.passAvailable) });
  }

  // 3. Workout days.
  if (prefs.workouts) {
    sessions.forEach((s, i) => {
      if (byDay.has(s.scheduled_on)) return;
      const when = at(s.scheduled_on, prefs.hour, prefs.minute);
      const d = Math.floor(when.getTime() / 86400000) + seed;
      const proof = ctx.proof && i % 3 === 1 ? `${ctx.proof} ${s.title} is ready when you are.` : null;
      const body = proof && !usedBodies.has(proof) ? (usedBodies.add(proof), proof) : fresh(workoutCandidates(ctx, s.title, i), d);
      add(s.scheduled_on, { when, kind: 'workout', body, title: freshTitle(WORKOUT_TITLES, d) });
    });
  }

  // 4. Every other morning.
  if (prefs.motivation) {
    for (let d = 0; d < DAYS_AHEAD; d++) {
      const day = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + d));
      const when = at(day, MOTIVATION_HOUR, 0);
      // Feeling-goal lines are written for rest days; a workout day (with workout reminders off) gets a general one.
      if (byDay.has(day)) continue;
      const r = Math.floor(when.getTime() / 86400000) + seed;
      const restDay = !sessions.some((s) => s.scheduled_on === day);
      const body = fresh(restDay ? restCandidates(ctx) : [], r);
      add(day, { when, kind: 'motivation', title: freshTitle(MORNING_TITLES, r), body });
    }
  }
  return [...byDay.values()].sort((x, y) => x.when.getTime() - y.when.getTime());
}
