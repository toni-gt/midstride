import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { IslandProps } from '@/widgets/types';
import type WorkoutLiveActivityType from '@/widgets/WorkoutLiveActivity';
import type WorkoutNotificationType from '@/widgets/WorkoutNotification';

// Expo Go has no widget module, so the widgets load only in real builds.
const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
let widgets: { live: typeof WorkoutLiveActivityType; card: typeof WorkoutNotificationType } | null | undefined;
function loadWidgets() {
  if (widgets !== undefined) return widgets;
  if (inExpoGo) return (widgets = null);
  try {
    widgets = {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only outside Expo Go
      live: require('@/widgets/WorkoutLiveActivity').default,
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only outside Expo Go
      card: require('@/widgets/WorkoutNotification').default,
    };
  } catch {
    widgets = null;
  }
  return widgets;
}

// The workout "island": while a workout is in progress she sees it outside the app.
//  - iPhone: a Live Activity (Dynamic Island + Lock Screen) with a live rest countdown.
//  - Android: a pinned card in the notification shade that can't be swiped away.
// Plus a "Rest's over" alert at the end of each rest, so she can put the phone down.
// Everything here fails quietly: the workout never depends on it.

const ISLAND_ID = 'workout-island';
const REST_ALERT_ID = 'rest-over';
const PLAYER_URL = 'allbody://session/player';

let ios: ReturnType<typeof WorkoutLiveActivityType.start> | null = null;
let lastKey = '';

async function allowed() {
  if (Platform.OS === 'web') return false;
  try {
    return (await Notifications.getPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

async function ensureChannels() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('workout', {
    name: 'Workout in progress',
    description: 'Your current exercise while a workout is running',
    // eslint-disable-next-line import/namespace -- re-exported by expo-notifications; the lint resolver misses it
    importance: Notifications.AndroidImportance.LOW,
    showBadge: false,
  });
  await Notifications.setNotificationChannelAsync('rest', {
    name: 'Rest timer',
    description: 'When your rest between sets is over',
    // eslint-disable-next-line import/namespace -- re-exported by expo-notifications; the lint resolver misses it
    importance: Notifications.AndroidImportance.HIGH,
  });
}

function restLabel(ms: number | null) {
  return ms ? new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
}

/** Show or update the island. Pass null when the workout ends or is discarded. */
export async function syncIsland(p: Omit<IslandProps, 'resting' | 'restUntil'> | null) {
  try {
    if (!p) return endIsland();
    if (!(await allowed())) return;
    const props: IslandProps = { ...p, resting: !!p.restEndsAt && p.restEndsAt > Date.now(), restUntil: restLabel(p.restEndsAt) };
    const w = loadWidgets();
    const key = JSON.stringify(props);
    if (key === lastKey) return;
    lastKey = key;

    if (w && Platform.OS === 'ios') {
      const existing = ios ?? w.live.getInstances()[0] ?? null;
      if (existing) await existing.update(props);
      else ios = w.live.start(props, PLAYER_URL);
      ios = ios ?? existing;
    } else if (w && Platform.OS === 'android') {
      await ensureChannels();
      await w.card.post(props, {
        id: ISLAND_ID,
        channelId: 'workout',
        ongoing: true,
        alertOnlyOnce: true,
        title: `${props.title}: ${props.exercise}`,
        text: props.detail,
        url: PLAYER_URL,
        color: '#B9472F',
      });
    }
    await scheduleRestAlert(props);
  } catch {
    // Notifications off, an old phone, or Expo Go: the workout carries on without the island.
  }
}

/** "Rest's over" at the end of the rest, unless she skips it (a new sync replaces or cancels it). */
async function scheduleRestAlert(p: IslandProps) {
  await Notifications.cancelScheduledNotificationAsync(REST_ALERT_ID).catch(() => {});
  if (!p.resting || !p.restEndsAt) return;
  await Notifications.scheduleNotificationAsync({
    identifier: REST_ALERT_ID,
    content: {
      title: 'Rest’s over 💪',
      body: `Next up: ${p.exercise}, ${p.detail.split(' · ')[0].toLowerCase()}`,
      sound: 'default',
      data: { url: '/session/player' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(p.restEndsAt),
      channelId: 'rest',
    },
  });
}

export async function endIsland() {
  lastKey = '';
  try {
    await Notifications.cancelScheduledNotificationAsync(REST_ALERT_ID).catch(() => {});
    const w = loadWidgets();
    if (w && Platform.OS === 'ios') {
      const all = ios ? [ios] : w.live.getInstances();
      await Promise.all(all.map((a) => a.end('immediate')));
      ios = null;
    } else if (w && Platform.OS === 'android') {
      await w.card.cancelAll();
    }
  } catch {
    // nothing to end
  }
}
