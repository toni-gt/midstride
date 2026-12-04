import { useEffect } from 'react';
import { AppState } from 'react-native';
import { importWeightFromHealth } from './healthSync';
import { askNotificationsOnce, syncReminders } from './reminders';

const EVERY_MS = 30 * 60 * 1000;
let last = 0;

function run() {
  if (Date.now() - last < EVERY_MS) return;
  last = Date.now();
  askNotificationsOnce()
    .catch(() => {})
    .then(() => syncReminders())
    .catch(() => {});
  importWeightFromHealth().catch(() => {});
}

/** Keeps reminders in step with her plan and pulls her latest weight from Health, at most every 30 minutes. */
export function useBackgroundSync(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    run();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && run());
    return () => sub.remove();
  }, [enabled]);
}
