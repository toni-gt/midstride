import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as StoreReview from 'expo-store-review';
import { Platform } from 'react-native';
import { storeGet, storeSet } from '@/onboarding/store';
import { supabase } from './supabase';

export type FeedbackKind = 'idea' | 'problem' | 'praise' | 'other' | 'prompt';

export async function sendFeedback(f: {
  kind: FeedbackKind;
  rating?: number | null;
  message?: string;
  contactOk?: boolean;
  source?: 'settings' | 'after_workout';
}) {
  const message = f.message?.trim() || null;
  const { error } = await supabase.from('feedback').insert({
    kind: f.kind,
    rating: f.rating ?? null,
    message,
    contact_ok: !!f.contactOk,
    source: f.source ?? 'settings',
    app_version: `${Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '?'} (${Application.nativeBuildVersion ?? 'dev'})`.slice(0, 40),
    platform: Platform.OS,
    os_version: String(Platform.Version ?? '').slice(0, 40),
  });
  if (error) throw error;
}

// The "How are you enjoying Allbody?" card shows once, after her third finished workout.
const PROMPT_KEY = 'allbody.feedbackPrompted';
export const PROMPT_AFTER_WORKOUTS = 3;

export async function shouldPromptFeedback(): Promise<boolean> {
  if (storeGet(PROMPT_KEY)) return false;
  const { count } = await supabase.from('workout_logs').select('id', { count: 'exact', head: true }).not('finished_at', 'is', null);
  return (count ?? 0) >= PROMPT_AFTER_WORKOUTS;
}

export function markFeedbackPrompted() {
  storeSet(PROMPT_KEY, '1');
}

/** Opens the store's own rating sheet (Apple and Google limit how often it actually appears). */
export async function askForStoreReview() {
  try {
    if (await StoreReview.isAvailableAsync()) await StoreReview.requestReview();
  } catch {
    // Not available (web, Expo Go or an unpublished app): nothing to do.
  }
}
