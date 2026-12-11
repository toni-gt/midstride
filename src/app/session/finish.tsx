import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, useRouter } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import * as Sharing from 'expo-sharing';
import { Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeartRating } from '@/components/HeartRating';
import { MoodPicker } from '@/components/MoodPicker';
import { StreakCard } from '@/components/StreakCard';
import { myRewards, Rewards, themeOf } from '@/lib/engagement';
import { AppText, Brand, Button, Card, shadow } from '@/components/ui';
import { askForStoreReview, markFeedbackPrompted, sendFeedback, shouldPromptFeedback } from '@/lib/feedback';
import { health } from '@/lib/health';
import { shouldAskBeforePhoto } from '@/lib/history';
import { saveWorkoutToHealth } from '@/lib/healthSync';
import { isLowMood, MOODS_AFTER, type Mood } from '@/lib/feelings';
import { type StreakInfo, syncReminders } from '@/lib/reminders';
import { supabase } from '@/lib/supabase';
import { invalidate } from '@/lib/appData';
import { celebrateFromServer, compareWithLast, finishBadges, type RecentWorkout, takeSessionPRs } from '@/lib/milestones';
import { FinishResult, finishWorkout, isWorkSet } from '@/workout/api';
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
  const cardRef = useRef<ComponentRef<typeof View> | null>(null);
  const [result, setResult] = useState<
    | (FinishResult & {
        badgeNames: string[];
        minutes: number;
        sets: number;
        exercises: number;
        units: 'metric' | 'imperial';
        kcal: number | null;
        weightKnown: boolean;
        savedToHealth: boolean;
        streak: StreakInfo | null;
        moodBefore: Mood | null;
        moodAfter: Mood | null;
        card: WorkoutCard;
        /** pending: being recorded; done: recorded; queued: no signal, it records itself once she's back online. */
        sync: 'pending' | 'done' | 'queued';
      })
    | null
  >(null);

  // Glow points before and after this workout, and her share-card theme
  const [pointsBefore, setPointsBefore] = useState<number | null>(null);
  const [after, setAfter] = useState<Rewards | null>(null);
  useEffect(() => {
    myRewards()
      .then((r) => setPointsBefore(r?.points ?? null))
      .catch(() => {});
  }, []);

  const finished = !!result;
  useEffect(() => {
    if (finished)
      myRewards()
        .then(setAfter)
        .catch(() => {});
  }, [finished]);
  const theme = themeOf(after?.share_theme);
  const tinted = theme.v !== 'peach';
  const earned = after && pointsBefore != null ? after.points - pointsBefore : 0;

  useEffect(() => {
    if (finished) shouldPromptFeedback().then(setAskFeedback).catch(() => {});
  }, [finished]);

  // First workout done and no photos yet: ask for her Before photo while it's still day one.
  const [askBefore, setAskBefore] = useState(false);
  useEffect(() => {
    if (finished) shouldAskBeforePhoto().then(setAskBefore);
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
    // Her summary appears the moment she taps Finish: everything here is known on the phone.
    const s = session;
    const items = new Map(s.items.map((i) => [i.key, i]));
    const logged = Object.entries(s.logged);
    const sets = logged.reduce((n, [, l]) => n + l.length, 0);
    const volume = logged.reduce(
      (v, [key, l]) => v + (items.get(key) && isWorkSet(items.get(key)!) ? l.reduce((t, x) => t + (x.weight_kg ?? 0) * (x.reps ?? 0), 0) : 0),
      0,
    );
    const reps = logged.reduce(
      (n, [key, l]) => n + (items.get(key) && isWorkSet(items.get(key)!) ? l.reduce((t, x) => t + (x.reps ?? 0), 0) : 0),
      0,
    );
    const workSets = logged.reduce((n, [key, l]) => n + (items.get(key) && isWorkSet(items.get(key)!) ? l.length : 0), 0);
    const minutesNow = Math.max(1, Math.round((Date.now() - s.startedAt) / 60000));
    const compare = compareWithLast({ title: s.title, volume_kg: Math.round(volume), sets: workSets, reps, minutes: minutesNow });
    const { prs, badges: during } = takeSessionPRs();
    const badges = [...during, ...finishBadges()];
    setResult({
      volume_kg: Math.round(volume),
      changes: [],
      new_prs: prs.map((p) => ({ exercise: p.exercise, kind: p.pr, value: p.value, previous: p.previous })),
      badges: badges.map((b) => (b.kind === 'badge' ? b.code : '')),
      badgeNames: badges.map((b) => (b.kind === 'badge' ? b.name : '')),
      minutes: minutesNow,
      sets,
      card: workoutCard(s.title, { title: s.title, volume_kg: Math.round(volume), sets: workSets, reps, minutes: minutesNow }, compare, prs.length, moodAfter),
      exercises: logged.filter(([, l]) => l.length > 0).length,
      units: s.units,
      kcal: null,
      weightKnown: false,
      savedToHealth: false,
      streak: null,
      moodBefore: null,
      moodAfter,
      sync: 'pending',
    });
    clear();
    setBusy(false);

    // The server records the workout (next weights, bests, badges, streak, calories) in the background.
    try {
      const r = await finishWorkout(s.workoutId, rating, moodAfter);
      if (!r) {
        setResult((cur) => (cur ? { ...cur, sync: 'queued' } : cur));
        return;
      }
      // Anything the phone couldn't predict (for example a workout done on another phone) shows now.
      const extra = (r.badges ?? []).filter((c) => !badges.some((b) => b.kind === 'badge' && b.code === c));
      celebrateFromServer(extra);
      let extraNames: string[] = [];
      if (extra.length) {
        const { data } = await supabase.from('achievements').select('code, name').in('code', extra);
        extraNames = (data ?? []).map((b) => b.name as string);
      }
      const [{ data: log }, { data: streak }] = await Promise.all([
        supabase.from('workout_logs').select('minutes, calories_kcal, calories_weight_known, mood_before').eq('id', s.workoutId).maybeSingle(),
        supabase.rpc('my_streak'),
      ]);
      setResult((cur) =>
        cur
          ? {
              ...cur,
              volume_kg: r.volume_kg,
              changes: r.changes,
              new_prs: r.new_prs.length ? r.new_prs : cur.new_prs,
              adjustment: r.adjustment,
              badgeNames: [...cur.badgeNames, ...extraNames],
              // The server measures to her last logged set (pauses don't count) and estimates calories.
              minutes: (log?.minutes as number | null) ?? cur.minutes,
              kcal: (log?.calories_kcal as number | null) ?? null,
              weightKnown: !!log?.calories_weight_known,
              streak: typeof (streak as StreakInfo | null)?.weeks === 'number' ? (streak as StreakInfo) : null,
              moodBefore: (log?.mood_before as Mood | null) ?? null,
              sync: 'done',
            }
          : cur,
      );
      invalidate('planHome');
      const savedToHealth = await saveWorkoutToHealth(s.workoutId);
      if (savedToHealth) setResult((cur) => (cur ? { ...cur, savedToHealth } : cur));
      syncReminders().catch(() => {});
    } catch (e) {
      const msg = (e as { message?: string })?.message ?? '';
      // Already finished (for example on another phone): her summary above still stands.
      setResult((cur) => (cur ? { ...cur, sync: msg.includes('already finished') ? 'done' : 'queued' } : cur));
    }
  };

  if (result) {
    const u = result.units;
    const changes = result.changes.filter((c) => c.action !== 'hold');
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.content}>
          {/* Top bar */}
          <View style={styles.topBar}>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={done} style={styles.round} hitSlop={6}>
              <Ionicons name="close" size={24} color={colors.ink} />
            </Pressable>
            <AppText><Brand name="Allbody+" size={20} /></AppText>
            <Pressable accessibilityRole="button" accessibilityLabel="Share" onPress={() => share(result.card.text, cardRef.current)} style={styles.round} hitSlop={6}>
              <Ionicons name="share-outline" size={22} color={colors.ink} />
            </Pressable>
          </View>

          <AppText style={styles.great} color={colors.salmonDeep} accessibilityRole="header">
            GREAT JOB!
          </AppText>
          {earned > 0 ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/rewards')} style={styles.pointsPill}>
              <Ionicons name="sparkles" size={16} color={colors.salmonDeep} />
              <AppText variant="small" color={colors.salmonDeep} style={{ fontWeight: '800' }}>
                +{earned} Glow points{after && after.level > 1 && after.points - earned < after.level_start ? ` · Level up: ${after.level_name}!` : ''}
              </AppText>
            </Pressable>
          ) : null}

          <View style={styles.bigStats}>
            <BigStat value={String(result.exercises)} label={'Completed\nexercises'} />
            <View style={styles.bigDivider} />
            <BigStat value={compact(toDisplay(Number(result.volume_kg), u))} label={`Weight lifted\n(${unitLabel(u)})`} />
            <View style={styles.bigDivider} />
            <BigStat value={result.kcal ? String(result.kcal) : '–'} label={'Calories\nburned'} />
          </View>
          {result.sync === 'queued' ? (
            <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center', marginTop: space.sm }}>
              No signal right now. Your workout is saved on your phone, and your next weights, calories and any new badges will
              update as soon as you’re back online.
            </AppText>
          ) : null}

          {/* One card: this workout next to her last one, and a few words for her. Shared from the top-right icon. */}
          <View
            ref={(r) => {
              cardRef.current = r;
            }}
            collapsable={false}
            style={[styles.shareCard, tinted && { backgroundColor: theme.bg, borderColor: theme.bg }]}
            accessible
            accessibilityLabel={`${result.card.kicker}. ${result.card.headline}. ${result.card.line}`}
          >
            <AppText style={styles.cardKicker} color={tinted ? theme.fg : colors.salmonDeep}>
              {result.card.kicker}
            </AppText>
            <AppText style={styles.cardHeadline} color={tinted ? theme.fg : colors.ink}>
              {result.card.headline}
            </AppText>
            <View style={[styles.compareRow, tinted && { borderColor: 'rgba(255,255,255,0.2)' }]}>
              {result.card.rows.map((r) => (
                <View key={r.label} style={styles.compareCell}>
                  <AppText style={styles.compareValue} color={tinted ? theme.fg : colors.ink}>
                    {r.label === 'Weight lifted' ? compact(toDisplay(Number(r.now), u)) : String(r.now)}
                  </AppText>
                  <AppText variant="small" color={tinted ? theme.fg : colors.inkSoft}>
                    {r.label === 'Weight lifted' ? `${r.label} (${unitLabel(u)})` : r.label}
                  </AppText>
                  {r.delta ? (
                    <AppText variant="small" style={styles.compareDelta} color={r.delta.up ? (tinted ? theme.accent : colors.salmonDeep) : tinted ? theme.fg : colors.inkSoft}>
                      {r.delta.up ? '▲ ' : ''}
                      {r.delta.text}
                    </AppText>
                  ) : null}
                </View>
              ))}
            </View>
            <AppText style={styles.cardLine} color={tinted ? theme.fg : colors.ink}>
              {result.card.line}
            </AppText>
            <View style={[{ marginTop: space.md }, tinted && styles.brandPill]}>
              <AppText color={tinted ? colors.white : colors.ink}>
                <Brand name="Allbody+" size={14} />
              </AppText>
            </View>
          </View>
          {/* Sharing lives in the share icon at the top; no second Share button here. */}
          <View style={{ height: space.lg }} />

          {askBefore ? (
            <Card tone="pink" style={styles.beforeCard}>
              <AppText style={styles.beforeEmoji}>📸</AppText>
              <AppText variant="heading" style={{ textAlign: 'center' }}>
                Day one deserves a Before photo
              </AppText>
              <AppText color={colors.inkSoft} style={{ textAlign: 'center', marginTop: space.xs, marginBottom: space.md }}>
                You just finished your first workout. Take a quick photo today, so in a few weeks you can see how far you’ve
                come. Only you can see it.
              </AppText>
              <Button
                label="Take my Before photo"
                onPress={() => {
                  clear();
                  router.replace('/photos?before=1' as Href);
                }}
                style={{ alignSelf: 'stretch' }}
              />
              <Pressable accessibilityRole="button" onPress={() => setAskBefore(false)} hitSlop={8} style={{ minHeight: 40, justifyContent: 'center' }}>
                <AppText variant="small" color={colors.inkSoft} style={{ textDecorationLine: 'underline' }}>
                  Maybe later
                </AppText>
              </Pressable>
            </Card>
          ) : null}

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

          {result.adjustment ? (
            <Card tone="pink">
              <AppText variant="heading">{result.adjustment === 'eased' ? 'A lighter week ahead' : 'Stepping it up'}</AppText>
              <AppText color={colors.inkSoft}>
                {result.adjustment === 'eased'
                  ? 'Your last two workouts felt too hard, so the next 7 days have one set fewer per exercise and a little more in the tank. Rest counts as training too.'
                  : 'Your last two workouts felt too easy, so the next 7 days ask a little more of each set. You are getting stronger.'}
              </AppText>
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

// ---------- The end-of-workout card ----------

const APP_LINK = 'https://play.google.com/store/apps/details?id=com.allbody.app';

interface WorkoutCard {
  kicker: string;
  headline: string;
  rows: { label: string; now: number; delta: { up: boolean; text: string } | null }[];
  line: string;
  /** What's posted with the picture, or instead of it where pictures can't be shared. */
  text: string;
}

// Our own words, picked to fit how the workout went. One line shows per workout.
const LINES = {
  first: [
    'Every strong woman started with a day one. This is yours.',
    'The first one is the bravest one. You did it.',
    'You started. That’s the part most people never do.',
  ],
  up: [
    'Stronger than last time, and it shows.',
    'Your body noticed. Keep giving it reasons to grow.',
    'This is what progress feels like. Remember it.',
    'Little by little becomes a lot. Look at you go.',
  ],
  steady: [
    'Showing up is the hardest rep, and you nailed it.',
    'Not every day is a record. Every day still counts.',
    'Consistency is your superpower. Keep using it.',
    'You kept the promise you made to yourself today.',
  ],
  best: ['New personal best today. You’re stronger than you were.', 'You just beat your own best. Nobody else did that for you.'],
};

function pick(list: string[]) {
  return list[Math.floor(Math.random() * list.length)];
}

function pct(now: number, before: number) {
  return before > 0 ? Math.round(((now - before) / before) * 100) : 0;
}

function workoutCard(
  title: string,
  now: RecentWorkout,
  cmp: { last: RecentWorkout; same: boolean } | null,
  bests: number,
  mood: Mood | null,
): WorkoutCard {
  const rows = (last: RecentWorkout | null): WorkoutCard['rows'] => {
    const d = (n: number, b: number | undefined, unit: string) => {
      if (b == null) return null;
      if (n > b) return { up: true, text: unit === '%' ? `${pct(n, b)}%` : `${n - b} ${unit}` };
      if (n === b) return { up: false, text: 'Same as last time' };
      return { up: false, text: `Last time ${unit === '%' ? '' : ''}${b}` };
    };
    return [
      { label: 'Weight lifted', now: now.volume_kg, delta: last && last.volume_kg > 0 && now.volume_kg > 0 ? d(now.volume_kg, last.volume_kg, '%') : null },
      { label: 'Sets', now: now.sets, delta: last ? d(now.sets, last.sets, 'more') : null },
      { label: 'Reps', now: now.reps, delta: last ? d(now.reps, last.reps, 'more') : null },
    ].map((r) => (r.delta && !r.delta.up && r.label === 'Weight lifted' && last ? { ...r, delta: null } : r));
  };

  const feeling = mood && mood !== 'okay' && mood !== 'drained' ? ` Finished feeling ${WORD[mood]}.` : '';

  if (!cmp) {
    const line = pick(LINES.first);
    return {
      kicker: 'WORKOUT ONE',
      headline: 'Day one, done.',
      rows: rows(null),
      line: line + feeling,
      text: `Day one, done. ${now.sets} sets of ${title} with Allbody+ 💪`,
    };
  }

  const { last, same } = cmp;
  const kicker = same ? `VS YOUR LAST ${title.toUpperCase()}` : 'VS YOUR LAST WORKOUT';
  const vol = last.volume_kg > 0 && now.volume_kg > 0 ? pct(now.volume_kg, last.volume_kg) : 0;
  let headline: string;
  let up = true;
  if (vol >= 1) headline = `${vol}% more weight than last time`;
  else if (now.reps > last.reps) headline = `${now.reps - last.reps} more reps than last time`;
  else if (now.sets > last.sets) headline = `${now.sets - last.sets} more sets than last time`;
  else {
    up = false;
    headline = 'Back again. That’s the habit.';
  }
  const line = (bests > 0 ? pick(LINES.best) : pick(up ? LINES.up : LINES.steady)) + feeling;
  return {
    kicker,
    headline,
    rows: rows(last),
    line,
    text: up ? `${headline} on ${title} with Allbody+ 💪` : `Another ${title} done with Allbody+. ${line}`,
  };
}

/** Shares the card as a picture (Instagram, TikTok, WhatsApp...); falls back to text on web or if capture fails. */
async function share(text: string, view: ComponentRef<typeof View> | null | undefined) {
  const asText = () => Share.share({ message: `${text}\n${APP_LINK}` }).catch(() => {});
  if (Platform.OS === 'web' || !view) return asText();
  try {
    const uri = await captureRef(view, { format: 'png', quality: 1, result: 'tmpfile' });
    if (!(await Sharing.isAvailableAsync())) return asText();
    await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Share your workout' });
  } catch {
    asText();
  }
}

/** 4,910 → "4.91K"; under 1,000 stays as it is. */
function compact(v: number): string {
  if (v < 1000) return String(Math.round(v));
  const k = v / 1000;
  return `${k >= 100 ? Math.round(k) : k >= 10 ? k.toFixed(1).replace(/\.0$/, '') : k.toFixed(2).replace(/0$/, '').replace(/\.0$/, '')}K`;
}

function BigStat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }} accessible accessibilityLabel={`${value} ${label.replace('\n', ' ')}`}>
      <AppText style={{ fontSize: 34, lineHeight: 40, fontWeight: '900' }}>{value}</AppText>
      <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center' }}>
        {label}
      </AppText>
    </View>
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
  beforeCard: { alignItems: 'center', marginBottom: space.md },
  beforeEmoji: { fontSize: 40, lineHeight: 48, marginBottom: space.xs },
  screen: { flex: 1, backgroundColor: colors.blush },
  content: { padding: space.lg, paddingBottom: 160, maxWidth: 560, width: '100%', alignSelf: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.md },
  round: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  great: { fontSize: 34, lineHeight: 42, fontWeight: '900', fontStyle: 'italic', textAlign: 'center', marginBottom: space.md },
  bigStats: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: space.lg },
  bigDivider: { width: 2, alignSelf: 'stretch', backgroundColor: colors.border, marginHorizontal: space.xs },
  pointsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'center',
    backgroundColor: colors.pinkSoft,
    borderRadius: 999,
    paddingHorizontal: space.md,
    paddingVertical: 6,
    marginTop: -space.sm,
    marginBottom: space.md,
  },
  brandPill: { backgroundColor: colors.light, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  shareCard: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, padding: space.lg, marginBottom: space.sm, overflow: 'hidden', alignItems: 'flex-start' },
  cardKicker: { fontSize: 13, lineHeight: 18, fontWeight: '800', letterSpacing: 1.2 },
  cardHeadline: { fontFamily: 'Fraunces_800ExtraBold', fontSize: 30, lineHeight: 36, marginTop: space.xs },
  compareRow: { flexDirection: 'row', alignSelf: 'stretch', borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border, paddingVertical: space.md, marginVertical: space.md },
  compareCell: { flex: 1, alignItems: 'center' },
  compareValue: { fontSize: 24, lineHeight: 30, fontWeight: '900' },
  compareDelta: { fontWeight: '700', marginTop: 2 },
  cardLine: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: space.md },
  dotSm: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  dotOn: { width: 24, backgroundColor: colors.salmonDeep },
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
