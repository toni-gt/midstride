import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { useAuth } from '@/lib/auth';
import { registerForPush, urlFromNotification } from '@/lib/push';

/** Registers the phone for friend pushes once she is signed in, and opens the right screen when one is tapped. */
export function PushBridge() {
  const { session } = useAuth();
  const router = useRouter();
  const handled = useRef<string | null>(null);
  const userId = session?.user.id;

  useEffect(() => {
    if (userId) registerForPush();
  }, [userId]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const open = (r: Notifications.NotificationResponse | null) => {
      const url = urlFromNotification(r);
      const id = r?.notification.request.identifier ?? null;
      if (!url || handled.current === id) return;
      handled.current = id;
      router.push(url as never);
    };
    // A tap that launched the app from closed, then taps while it's running
    open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [router]);

  return null;
}
