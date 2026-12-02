import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { storeGet, storeSet } from '@/onboarding/store';
import { supabase } from './supabase';

// Reminders live on the phone (local notifications): no server, no push tokens.
// They are rebuilt from her plan each time the app opens, after a workout and when settings change,
// so a moved or finished session never leaves a stale reminder behind.

export interface ReminderPrefs {
  workouts: boolean; // a nudge on each planned workout day
  hour: number; // 0-23, her local time
  minute: number;
  motivation: boolean; // a few kind messages a week on rest days
}

const KEY = 'allbody.reminders.v1';
const DEFAULTS: ReminderPrefs = { workouts: false, hour: 8, minute: 0, motivation: false };
const DAYS_AHEAD = 21; // iOS keeps at most 64 pending; this stays well under it
const MOTIVATION_PER_WEEK = 2;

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
  'Strong looks like you. Rest well today, muscle grows on rest days.',
  'Every rep you’ve done this week is strength in the bank.',
  'Your body is not a before picture. It’s doing amazing things right now.',
  'Progress, not perfection. You’re showing up and that’s everything.',
  'A short walk or a gentle stretch today will help tomorrow feel easier.',
  'You don’t have to be fast. You just have to keep going.',
  'Drink some water and give yourself credit. You’re doing the work.',
  'Strength is for every body. Including yours, especially yours.',
];

function at(day: string, hour: number, minute: number) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute, 0, 0);
}

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Removes every scheduled Allbody notification (used on sign-out and account deletion). */
export function cancelAllReminders() {
  if (supported) Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
}

/** Cancels and re-creates all Allbody reminders from her current plan. Safe to call often. */
export async function syncReminders(prefs: ReminderPrefs = loadReminderPrefs()): Promise<number> {
  if (!supported) return 0;
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!prefs.workouts && !prefs.motivation) return 0;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return 0;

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

  const trigger = (date: Date): Notifications.DateTriggerInput => ({
    type: Notifications.SchedulableTriggerInputTypes.DATE,
    date,
    ...(Platform.OS === 'android' ? { channelId: 'reminders' } : {}),
  });
  let count = 0;

  if (prefs.workouts) {
    for (const [i, s] of sessions.entries()) {
      const when = at(s.scheduled_on, prefs.hour, prefs.minute);
      if (when <= now) continue;
      await Notifications.scheduleNotificationAsync({
        content: { title: 'Workout day 💪', body: WORKOUT_LINES[i % WORKOUT_LINES.length](s.title, name), data: { url: '/workout' } },
        trigger: trigger(when),
      });
      count++;
    }
  }

  if (prefs.motivation) {
    // Rest days only, spread out: at most two a week, never on a workout day.
    const workoutDays = new Set(sessions.map((s) => s.scheduled_on));
    let week = -1;
    let inWeek = 0;
    let last = -99;
    let line = Math.floor(now.getTime() / 86400000) % MOTIVATION_LINES.length;
    for (let d = 1; d <= DAYS_AHEAD; d++) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
      const w = Math.floor(d / 7);
      if (w !== week) {
        week = w;
        inWeek = 0;
      }
      if (workoutDays.has(iso(day)) || inWeek >= MOTIVATION_PER_WEEK || d - last < 3) continue;
      await Notifications.scheduleNotificationAsync({
        content: { title: 'A little love from Allbody 🌸', body: MOTIVATION_LINES[line++ % MOTIVATION_LINES.length], data: { url: '/workout' } },
        trigger: trigger(at(iso(day), Math.max(prefs.hour, 9), prefs.minute)),
      });
      inWeek++;
      last = d;
      count++;
    }
  }
  return count;
}
