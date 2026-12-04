import { NAME_KEY, NEEDS_PASSWORD_KEY, PENDING_EMAIL_KEY, PLAN_CHOICE_KEY, storeSet } from '@/onboarding/store';
import { cancelAllReminders } from './reminders';
import { supabase } from './supabase';

const PHOTO_BUCKET = 'progress-photos';

/**
 * Deletes her account and everything in it (Apple guideline 5.1.1(v)):
 * photo files first (Storage API), then the account itself, which cascades to every table.
 * Does not cancel an App Store / Google Play subscription; the screen tells her how.
 */
export async function deleteAccount(userId: string) {
  // 1. Photo files, in pages of 100.
  for (;;) {
    const { data, error } = await supabase.storage.from(PHOTO_BUCKET).list(userId, { limit: 100 });
    if (error) throw error;
    const paths = (data ?? []).filter((f) => f.name && f.id).map((f) => `${userId}/${f.name}`);
    if (!paths.length) break;
    const { error: rmErr } = await supabase.storage.from(PHOTO_BUCKET).remove(paths);
    if (rmErr) throw rmErr;
    if (paths.length < 100) break;
  }
  // 2. The account (profile, plan, workouts, check-ins, measurements, photo records, subscription row).
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  // 3. Forget everything on this phone.
  await supabase.auth.signOut({ scope: 'local' });
  clearLocalData();
}

export function clearLocalData() {
  for (const k of [
    NAME_KEY,
    PENDING_EMAIL_KEY,
    NEEDS_PASSWORD_KEY,
    PLAN_CHOICE_KEY,
    'allbody.activeSession.v1',
    'allbody.onboarding.v1',
    'allbody.reminders.v1',
    'allbody.health.v1',
  ]) {
    storeSet(k, null);
  }
  cancelAllReminders();
}
