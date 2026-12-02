import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { storeGet, storeSet } from '@/onboarding/store';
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
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

const WORKOUT_LINES = [
  (t: string, n: string) => `${t} is ready for you${n ? `, ${n}` : ''}. Let’s get strong together.`,
  (t: string) => `Your ${t} is waiting. Even a short session counts.`,
  (t: string, n: string) => `${n ? `${n}, ` : ''}it’s ${t} day. Your future self says thank you.`,
  (t: string) => `Time for ${t}. Show up for yourself today.`,
];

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
  const [{ data: plan }, { data: profile }] = await Promise.all([
    supabase.from('user_plans').select('id').eq('is_active', true).maybeSingle(),
    supabase.from('profiles').select('display_name').maybeSingle(),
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

  const planned = planNotifications(prefs, sessions, now, name);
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
  kind: 'workout' | 'motivation';
}

/**
 * Works out which notifications to schedule (pure, so it can be tested):
 * - a workout reminder at her chosen time on each planned workout day;
 * - a motivational message every morning at 6:00. On a workout day whose reminder is also at
 *   6:00 she gets one combined notification, not two.
 */
export function planNotifications(
  prefs: ReminderPrefs,
  sessions: { scheduled_on: string; title: string }[],
  now: Date,
  name: string,
): PlannedNotification[] {
  const out: PlannedNotification[] = [];
  const sameSlot = prefs.workouts && prefs.motivation && prefs.hour === MOTIVATION_HOUR && prefs.minute === 0;
  const workoutDays = new Set<string>();
  if (prefs.workouts) {
    sessions.forEach((s, i) => {
      const when = at(s.scheduled_on, prefs.hour, prefs.minute);
      if (when <= now) return;
      workoutDays.add(s.scheduled_on);
      out.push({
        when,
        kind: 'workout',
        title: sameSlot ? 'Good morning, it’s workout day 💪' : 'Workout day 💪',
        body: WORKOUT_LINES[i % WORKOUT_LINES.length](s.title, name),
      });
    });
  }
  if (prefs.motivation) {
    for (let d = 0; d < DAYS_AHEAD; d++) {
      const day = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + d));
      const when = at(day, MOTIVATION_HOUR, 0);
      if (when <= now || (sameSlot && workoutDays.has(day))) continue;
      out.push({ when, kind: 'motivation', title: 'Good morning 🌸', body: motivationFor(when) });
    }
  }
  return out.sort((x, y) => x.when.getTime() - y.when.getTime());
}
