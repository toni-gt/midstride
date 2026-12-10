import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { type Href, useRouter } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import * as Sharing from 'expo-sharing';
import { Platform, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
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
  const [card, setCard] = useState(0);
  const cardRefs = useRef<(ComponentRef<typeof View> | null)[]>([]);
  const { width } = useWindowDimensions();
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
        exercises: Object.values(session.logged).filter((l) => l.length > 0).length,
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
    const cardW = Math.min(width, 560);
    const cards = shareCards(result.volume_kg ? Number(result.volume_kg) : 0, result.minutes, result.sets, result.streak, result.moodBefore, result.moodAfter);
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.content}>
          {/* Top bar */}
          <View style={styles.topBar}>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={done} style={styles.round} hitSlop={6}>
              <Ionicons name="close" size={24} color={colors.ink} />
            </Pressable>
            <AppText><Brand name="Allbody+" size={20} /></AppText>
            <Pressable accessibilityRole="button" accessibilityLabel="Share" onPress={() => share(cards[card], cardRefs.current[card])} style={styles.round} hitSlop={6}>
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

          {/* Share cards: swipe through */}
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setCard(Math.round(e.nativeEvent.contentOffset.x / cardW))}
            style={{ marginHorizontal: -space.lg, marginBottom: space.sm }}
          >
            {cards.map((c, i) => (
              <View key={i} style={{ width: cardW, paddingHorizontal: space.lg }}>
                <View
                  ref={(r) => {
                    cardRefs.current[i] = r;
                  }}
                  collapsable={false}
                  style={[styles.shareCard, tinted && { backgroundColor: theme.bg, borderColor: theme.bg }]}
                  accessible accessibilityLabel={`${c.top} ${c.highlight} ${c.bottom}`}>
                  <AppText style={styles.shareLine} color={tinted ? theme.fg : undefined}>{c.top}</AppText>
                  <View style={[styles.shareBand, tinted && { backgroundColor: theme.accent }]}>
                    <AppText style={styles.shareHighlight} color={tinted ? theme.bg : colors.white}>
                      {c.highlight}
                    </AppText>
                  </View>
                  <AppText style={styles.shareLine} color={tinted ? theme.fg : undefined}>{c.bottom}</AppText>
                  <View style={styles.shareArt}>
                    <View style={[styles.shareIcon, tinted && { backgroundColor: 'rgba(255,255,255,0.14)' }]}>
                      <MaterialCommunityIcons name={c.icon} size={110} color={tinted ? theme.accent : colors.salmonDeep} />
                    </View>
                  </View>
                  <View style={[{ marginHorizontal: space.lg }, tinted && styles.brandPill]}>
                    <AppText color={tinted ? colors.white : colors.ink}><Brand name="Allbody+" size={14} /></AppText>
                  </View>
                </View>
              </View>
            ))}
          </ScrollView>
          <View style={styles.dots}>
            {cards.map((_, i) => (
              <View key={i} style={[styles.dotSm, i === card && styles.dotOn]} />
            ))}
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

type ShareCard = { top: string; highlight: string; bottom: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; text: string };

// Fun weights to compare against: the biggest one she lifted at least once wins.
const THINGS: { kg: number; one: string; many: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }[] = [
  { kg: 30, one: 'golden retriever', many: 'golden retrievers', icon: 'dog' },
  { kg: 100, one: 'giant panda', many: 'giant pandas', icon: 'panda' },
  { kg: 300, one: 'grand piano', many: 'grand pianos', icon: 'piano' },
  { kg: 1400, one: 'car', many: 'cars', icon: 'car-side' },
  { kg: 5000, one: 'elephant', many: 'elephants', icon: 'elephant' },
];

const APP_LINK = 'https://play.google.com/store/apps/details?id=com.allbody.app';

function shareCards(volumeKg: number, minutes: number, sets: number, streak: StreakInfo | null, before: Mood | null, after: Mood | null): ShareCard[] {
  const cards: ShareCard[] = [];
  const thing = [...THINGS].reverse().find((t) => volumeKg >= t.kg);
  if (thing) {
    const n = Math.floor(volumeKg / thing.kg);
    const what = `${n} ${n === 1 ? thing.one : thing.many}`.toUpperCase();
    cards.push({
      top: 'I LIFTED THE WEIGHT OF',
      highlight: what,
      bottom: 'DURING MY WORKOUT',
      icon: thing.icon,
      text: `I lifted the weight of ${n} ${n === 1 ? thing.one : thing.many} during my workout with Allbody+ 💪`,
    });
  }
  if (after && after !== 'drained' && after !== 'okay') {
    const word = WORD[after] ?? after;
    cards.push({
      top: before && isLowMood(before) ? `I CAME IN ${(WORD[before] ?? before).toUpperCase()}` : 'I FINISHED MY WORKOUT',
      highlight: `FEELING ${word.toUpperCase()}`,
      bottom: 'THAT’S WHAT TRAINING DOES',
      icon: 'heart',
      text: `Finished my workout feeling ${word} with Allbody+ 💕`,
    });
  }
  if (streak && streak.weeks > 0) {
    cards.push({
      top: 'I’M ON A',
      highlight: `${streak.weeks}-WEEK STREAK`,
      bottom: 'AND I’M NOT STOPPING',
      icon: 'fire',
      text: `I’m on a ${streak.weeks}-week workout streak with Allbody+ 🔥`,
    });
  }
  cards.push({
    top: 'I SHOWED UP FOR',
    highlight: `${minutes} MINUTES · ${sets} SETS`,
    bottom: 'STRONGER THAN YESTERDAY',
    icon: 'weight-lifter',
    text: `${minutes} minutes, ${sets} sets. Stronger than yesterday with Allbody+ 💪`,
  });
  return cards;
}

/** Shares the card as a picture (Instagram, TikTok, WhatsApp...); falls back to text on web or if capture fails. */
async function share(c: ShareCard | undefined, view: ComponentRef<typeof View> | null | undefined) {
  if (!c) return;
  const asText = () => Share.share({ message: `${c.text}\n${APP_LINK}` }).catch(() => {});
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
  shareCard: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, paddingVertical: space.lg, overflow: 'hidden', alignItems: 'flex-start' },
  shareLine: { fontSize: 22, lineHeight: 28, fontWeight: '900', paddingHorizontal: space.lg },
  shareBand: { alignSelf: 'stretch', backgroundColor: colors.salmonDeep, paddingHorizontal: space.lg, paddingVertical: 6, marginVertical: 6 },
  shareHighlight: { fontSize: 26, lineHeight: 32, fontWeight: '900' },
  shareArt: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', paddingVertical: space.md },
  shareIcon: { width: 190, height: 190, borderRadius: 95, backgroundColor: colors.pinkSoft, alignItems: 'center', justifyContent: 'center' },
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
