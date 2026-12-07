import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';

// Push notifications from friends (cheers, nudges, someone joining her circle). The server sends them
// through Expo's push service; this file registers the phone and opens the right screen on a tap.

let lastToken: string | null = null;

/** Android shows friend pushes on their own channel, so she can mute them separately in system settings. */
async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('friends', {
    name: 'Friends',
    description: 'Cheers, nudges and friends joining your circle',
    // eslint-disable-next-line import/namespace -- re-exported by expo-notifications; the lint resolver misses it
    importance: Notifications.AndroidImportance.HIGH,
  });
}

/**
 * Registers this phone for pushes if she has already allowed notifications. Never asks on its own:
 * the reminders flow asks at a moment that makes sense. Safe to call often.
 */
export async function registerForPush(): Promise<string | null> {
  if (Platform.OS === 'web' || !Device.isDevice) return null;
  try {
    await ensureChannel();
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return null;
    const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    if (token !== lastToken) {
      const { error } = await supabase.rpc('save_push_token', { p_token: token, p_platform: Platform.OS });
      if (!error) lastToken = token;
    }
    return token;
  } catch {
    // No network, Expo Go on Android, or Firebase not set up yet: try again next time.
    return null;
  }
}

/** Before signing out, so this phone stops getting her pushes. */
export async function forgetPushToken() {
  if (!lastToken) return;
  await supabase.rpc('forget_push_token', { p_token: lastToken }).then(
    () => {},
    () => {},
  );
  lastToken = null;
}

export async function setNotifyFriends(on: boolean) {
  const { error } = await supabase.rpc('set_notify_friends', { p_on: on });
  if (error) throw error;
}

/** Where a tapped notification should take her (only screens inside the app). */
export function urlFromNotification(r: Notifications.NotificationResponse | null | undefined): string | null {
  const url = r?.notification.request.content.data?.url;
  return typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') ? url : null;
}
