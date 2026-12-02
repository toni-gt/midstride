import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArtBanner } from '@/components/art';
import { HeartRating } from '@/components/HeartRating';
import { MoodPicker } from '@/components/MoodPicker';
import { StreakCard } from '@/components/StreakCard';
import { AppText, Brand, Button, Card, shadow, Stat } from '@/components/ui';
import { askForStoreReview, markFeedbackPrompted, sendFeedback, shouldPromptFeedback } from '@/lib/feedback';
import { health } from '@/lib/health';
import { saveWorkoutToHealth } from '@/lib/healthSync';
import { isLowMood, MOODS_AFTER, type Mood } from '@/lib/feelings';
import { type StreakInfo, syncReminders } from '@/lib/reminders';
import { supabase } from '@/lib/supabase';
import { FinishResult, finishWorkout } from '@/workout/api';
import { toDisplay, unitLabel, useSession } from '@/workout/session';
import { colors, radius, space, type } from '@/theme';

type Rating = 'too_easy' | 'just_right' | 'too_hard';

const RATINGS: { v: Rating; label: string; hint: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { v: 'too_easy', label: 'Too easy', hint: 'Go up a little next time', icon: 'trending-up' },
  { v: 'just_right', label: 'Just right', hint: 'Keep building steadily', icon: 'happy-outline' },
  { v: 'too_hard', label: 'Too hard', hint: 'Ease off next time', icon: 'trending-down' },
];

const PR_LABEL: Record<string, string> = {
  max_weight: 'heaviest weight',
  est_1rm: 'estimated strength',
  max_reps: 'most reps',
  max_volume: 'biggest set',
};

export default function Finish() {
  const router = useRouter();
  const { session, clear } = useSession();
  const [rating, setRating] = useState<Rating | null>(null);
  const [moodAfter, setMoodAfter] = useState<Mood | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [askFeedback, setAskFeedback] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState<number | null>(null);
  const [result, setResult] = useState<
    | (FinishResult & {
        badgeNames: string[];
        minutes: number;
        sets: number;
        units: 'metric' | 'imperial';
        kcal: number | null;
        weightKnown: boolean;
        savedToHealth: boolean;
        streak: StreakInfo | null;
        moodBefore: Mood | null;
        moodAfter: Mood | null;
      })
    | null
  >(null);

  const finished = !!result;
  useEffect(() => {
    if (finished) shouldPromptFeedback().then(setAskFeedback).catch(() => {});
  }, [finished]);

  const rate = (n: number) => {
    setFeedbackRating(n);
    markFeedbackPrompted();
    sendFeedback({ kind: 'prompt', rating: n, source: 'after_workout' }).catch(() => {});
  };

  const done = () => {
    clear();
    router.replace('/workout');
  };

  if (!session && !result) {
    return (
      <SafeAreaView style={[styles.screen, { justifyContent: 'center', padding: space.lg }]}>
        <AppText variant="heading" style={{ textAlign: 'center', marginBottom: space.md }}>
          No workout to finish
        </AppText>
        <Button label="Back to my plan" onPress={() => router.replace('/workout')} />
      </SafeAreaView>
    );
  }

  const submit = async () => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      const r = await finishWorkout(session.workoutId, rating, moodAfter);
      let badgeNames: string[] = [];
      if (r.badges?.length) {
        const { data } = await supabase.from('achievements').select('code, name').in('code', r.badges);
        badgeNames = (data ?? []).map((b) => b.name as string);
      }
      const sets = Object.values(session.logged).reduce((n, l) => n + l.length, 0);
      // The server measures the workout to her last logged set (pauses don't count) and estimates calories.
      const { data: log } = await supabase
        .from('workout_logs')
        .select('minutes, calories_kcal, calories_weight_known, mood_before')
        .eq('id', session.workoutId)
        .maybeSingle();
      const { data: streak } = await supabase.rpc('my_streak');
      const savedToHealth = await saveWorkoutToHealth(session.workoutId);
      syncReminders().catch(() => {});
      setResult({
        ...r,
        badgeNames,
        minutes: (log?.minutes as number | null) ?? Math.max(1, Math.round((Date.now() - session.startedAt) / 60000)),
        sets,
        units: session.units,
        kcal: (log?.calories_kcal as number | null) ?? null,
        weightKnown: !!log?.calories_weight_known,
        savedToHealth,
        streak: typeof (streak as StreakInfo | null)?.weeks === 'number' ? (streak as StreakInfo) : null,
        moodBefore: (log?.mood_before as Mood | null) ?? null,
        moodAfter,
      });
      clear();
    } catch (e) {
      const msg = (e as { message?: string })?.message ?? 'Could not finish';
      if (msg.includes('already finished')) {
        clear();
        router.replace('/workout');
        return;
      }
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    const u = result.units;
    const changes = result.changes.filter((c) => c.action !== 'hold');
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.content}>
          <ArtBanner seed="finish-celebration" height={170} style={{ padding: space.lg, justifyContent: 'flex-end', marginBottom: space.lg }}>
            <AppText style={{ fontSize: 28, lineHeight: 34, fontWeight: '900', fontStyle: 'italic' }} accessibilityRole="header">
              Workout done!
            </AppText>
            <AppText>That’s strength in the bank.</AppText>
          </ArtBanner>

          {feelingLine(result.moodBefore, result.moodAfter) ? (
            <Card tone="pink">
              <View style={styles.line}>
                <Ionicons name="heart" size={20} color={colors.salmonDeep} />
                <AppText variant="bodyStrong" style={{ flex: 1 }}>
                  {feelingLine(result.moodBefore, result.moodAfter)}
                </AppText>
              </View>
            </Card>
          ) : null}

          {result.streak ? <StreakCard streak={result.streak} justFinished /> : null}

          <View style={[styles.stats, shadow]}>
            <Stat value={String(result.minutes)} label="minutes" />
            <View style={styles.divider} />
            <Stat value={String(result.sets)} label="sets" />
            <View style={styles.divider} />
            <Stat value={result.kcal ? `~${result.kcal}` : '–'} label="kcal" />
            <View style={styles.divider} />
            <Stat value={`${Math.round(toDisplay(Number(result.volume_kg), u)).toLocaleString()}`} label={`${unitLabel(u)} lifted`} />
          </View>

          {result.kcal || result.savedToHealth ? (
            <View style={styles.note}>
              {result.kcal ? (
                <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center' }}>
                  {result.weightKnown
                    ? 'Calories are an estimate from your body weight and what you did today.'
                    : 'Calories are a rough estimate. Add your weight in Progress, Body for a closer number.'}
                </AppText>
              ) : null}
              {result.savedToHealth ? (
                <View style={styles.healthSaved}>
                  <Ionicons name="heart" size={14} color={colors.salmonDeep} />
                  <AppText variant="small" color={colors.salmonDeep} style={{ fontWeight: '700' }}>
                    Saved to {health.name}
                  </AppText>
                </View>
              ) : null}
            </View>
          ) : null}

          {askFeedback ? (
            <Card tone="pink" style={{ alignItems: 'center' }}>
              {feedbackRating == null ? (
                <>
                  <AppText variant="heading" style={{ textAlign: 'center' }}>
                    How are you enjoying <Brand name="Allbody Plus" size={type.heading.fontSize} />?
                  </AppText>
                  <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center', marginBottom: space.sm }}>
                    You’ve finished a few workouts now. We’d love to know.
                  </AppText>
                  <HeartRating value={null} onChange={rate} size={32} />
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      markFeedbackPrompted();
                      setAskFeedback(false);
                    }}
                    hitSlop={8}
                    style={{ minHeight: 40, justifyContent: 'center' }}
                  >
                    <AppText variant="small" color={colors.inkSoft} style={{ textDecorationLine: 'underline' }}>
                      Not now
                    </AppText>
                  </Pressable>
                </>
              ) : feedbackRating === 5 ? (
                <>
                  <AppText variant="heading" style={{ textAlign: 'center' }}>
                    That makes our day! 💕
                  </AppText>
                  <AppText color={colors.inkSoft} style={{ textAlign: 'center', marginVertical: space.sm }}>
                    Would you leave a quick review? It helps other women find Allbody.
                  </AppText>
                  <Button label="Leave a review" onPress={askForStoreReview} style={{ alignSelf: 'stretch' }} />
                </>
              ) : (
                <>
                  <AppText variant="heading" style={{ textAlign: 'center' }}>
                    Thank you for telling us
                  </AppText>
                  <AppText color={colors.inkSoft} style={{ textAlign: 'center', marginVertical: space.sm }}>
                    {feedbackRating >= 4 ? 'What would make it a five?' : 'What could we do better? We read every message.'}
                  </AppText>
                  <Button
                    label="Tell us more"
                    variant="secondary"
                    onPress={() => {
                      done();
                      router.push('/prefs/feedback');
                    }}
                    style={{ alignSelf: 'stretch' }}
                  />
                </>
              )}
            </Card>
          ) : null}

          {result.badgeNames.length ? (
            <Card tone="pink">
              <AppText variant="heading">New badge{result.badgeNames.length > 1 ? 's' : ''}</AppText>
              {result.badgeNames.map((b) => (
                <View key={b} style={styles.line}>
                  <Ionicons name="ribbon" size={20} color={colors.salmonDeep} />
                  <AppText variant="bodyStrong">{b}</AppText>
                </View>
              ))}
            </Card>
          ) : null}

          {result.new_prs.length ? (
            <Card>
              <AppText variant="heading">Personal bests</AppText>
              {result.new_prs.map((p, i) => (
                <View key={i} style={styles.line}>
                  <Ionicons name="trophy-outline" size={20} color={colors.salmonDeep} />
                  <AppText style={{ flex: 1 }}>
                    {p.exercise}: new {PR_LABEL[p.kind] ?? 'best'}
                  </AppText>
                </View>
              ))}
            </Card>
          ) : null}

          <Card>
            <AppText variant="heading">Next time</AppText>
            {changes.length === 0 ? (
              <AppText color={colors.inkSoft}>Same weights next time. Keep building those reps.</AppText>
            ) : (
              changes.map((c, i) => (
                <View key={i} style={styles.line}>
                  <Ionicons
                    name={c.action === 'increase' ? 'arrow-up-circle' : c.action === 'decrease' ? 'arrow-down-circle' : 'sparkles-outline'}
                    size={20}
                    color={c.action === 'decrease' ? colors.warning : colors.success}
                  />
                  <AppText style={{ flex: 1 }}>
                    {c.exercise}:{' '}
                    {c.action === 'try_harder_version'
                      ? 'ready for a harder version (try Swap next time)'
                      : `${toDisplay(Number(c.from_kg), u)} → ${toDisplay(Number(c.to_kg), u)} ${unitLabel(u)}`}
                  </AppText>
                </View>
              ))
            )}
          </Card>
        </ScrollView>
        <View style={styles.footer}>
          <Button label="Done" onPress={done} style={{ ...shadow, minHeight: 50, width: '100%', maxWidth: 512 }} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText variant="small" color={colors.salmonDeep} style={{ fontWeight: '700', letterSpacing: 0.6 }}>
          {session!.title.toUpperCase()}
        </AppText>
        <AppText variant="title" accessibilityRole="header" style={{ marginBottom: space.xs }}>
          Nice work. Two quick taps
        </AppText>
        <AppText color={colors.inkSoft} style={{ marginBottom: space.lg }}>
          How you feel helps us show you what training does for you. How hard it was fine-tunes your weights.
        </AppText>
        <MoodPicker label="How do you feel now?" options={MOODS_AFTER} value={moodAfter} onChange={setMoodAfter} />
        <AppText variant="heading" style={{ marginBottom: space.sm }}>
          How hard was it?
        </AppText>
        {RATINGS.map((r) => {
          const on = rating === r.v;
          return (
            <Pressable
              key={r.v}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${r.label}. ${r.hint}`}
              onPress={() => setRating(r.v)}
              style={[styles.rate, on && { borderColor: colors.salmonDeep, backgroundColor: colors.pinkSoft }]}
            >
              <View style={[styles.rateIcon, on && { backgroundColor: colors.salmonDeep }]}>
                <Ionicons name={r.icon} size={22} color={on ? colors.white : colors.salmonDeep} />
              </View>
              <View style={{ flex: 1 }}>
                <AppText variant="bodyStrong">{r.label}</AppText>
                <AppText variant="small" color={colors.inkSoft}>
                  {r.hint}
                </AppText>
              </View>
            </Pressable>
          );
        })}
        {error ? <AppText color={colors.danger}>{error}</AppText> : null}
      </ScrollView>
      <View style={styles.footer}>
        <Button label="Save workout" onPress={submit} loading={busy} disabled={!rating} style={{ ...shadow, minHeight: 50, width: '100%', maxWidth: 512 }} />
        <Button label="Back to workout" variant="quiet" onPress={() => router.replace('/session/player')} disabled={busy} style={{ width: '100%', maxWidth: 512 }} />
      </View>
    </SafeAreaView>
  );
}

const WORD: Partial<Record<Mood, string>> = {
  drained: 'drained', stressed: 'stressed', low: 'low', okay: 'okay', good: 'good',
  calm: 'calm', energized: 'energized', proud: 'proud',
};

/** The moment to remember: how training changed how she feels. Null when there's nothing to say. */
function feelingLine(before: Mood | null, after: Mood | null): string | null {
  if (!after || after === 'okay' || after === 'drained') return null;
  if (before && isLowMood(before)) return `You came in ${WORD[before]} and left ${WORD[after]}. Remember this next time it’s hard to start.`;
  return `You’re finishing ${WORD[after]}. Hold on to that feeling.`;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.blush },
  content: { padding: space.lg, paddingBottom: 160, maxWidth: 560, width: '100%', alignSelf: 'center' },
  stats: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.xl, paddingVertical: space.md, marginBottom: space.md },
  divider: { width: 1, backgroundColor: colors.border },
  note: { alignItems: 'center', gap: space.xs, marginTop: -space.xs, marginBottom: space.md, paddingHorizontal: space.md },
  healthSaved: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.sm },
  rate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.border,
    padding: space.md,
    marginBottom: space.sm,
    minHeight: 60,
  },
  rateIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.pinkSoft, alignItems: 'center', justifyContent: 'center' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: space.lg, paddingBottom: space.xl, alignItems: 'center', gap: space.xs },
});
