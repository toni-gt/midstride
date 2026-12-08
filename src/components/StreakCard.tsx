import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Sheet } from '@/components/Sheet';
import { AppText, Button, Card, Chip } from '@/components/ui';
import { circleError, makePromise, PAUSE_REASONS, PauseReason, pauseWeek, StreakInfo, unpauseWeek } from '@/lib/engagement';
import { colors, radius, space } from '@/theme';

/**
 * Her weekly promise and streak. With `onChange` it also lets her make or change this week's promise,
 * and pause a week when life happens. `justFinished` celebrates a week completed now.
 */
export function StreakCard({
  streak,
  justFinished = false,
  onChange,
  openPromise,
}: {
  streak: StreakInfo;
  justFinished?: boolean;
  onChange?: (s: StreakInfo) => void;
  /** Open the promise sheet straight away (she tapped "Make this week's promise" in the streak pop-up). A new value opens it again. */
  openPromise?: string;
}) {
  const { weeks, this_week_done: done, this_week_target: target, week_complete: complete } = streak;
  const [sheet, setSheet] = useState<'none' | 'promise' | 'pause'>('none');
  const [days, setDays] = useState(streak.comeback ? Math.max(1, target - 1) : target);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const left = Math.max(0, target - done);
  const comeback = !!streak.comeback;
  const paused = !!streak.paused;
  // In a comeback week the target already holds the extra workout; her promise is the number without it.
  const base = comeback ? Math.max(1, target - 1) : target;

  // A new request to open the promise sheet (from the streak pop-up) opens it once.
  const [seenOpen, setSeenOpen] = useState<string | undefined>(undefined);
  if (openPromise && onChange && openPromise !== seenOpen) {
    setSeenOpen(openPromise);
    setDays(base);
    setSheet('promise');
  }

  const run = async (fn: () => Promise<StreakInfo>) => {
    setBusy(true);
    setError(null);
    try {
      onChange?.(await fn());
      setSheet('none');
    } catch (e) {
      setError(circleError(e));
    } finally {
      setBusy(false);
    }
  };

  const title = paused
    ? 'Week paused'
    : weeks > 0
      ? `${weeks}-week streak`
      : complete
        ? 'Promise kept'
        : done > 0
          ? 'Your week is underway'
          : 'Start your streak';

  const line = paused
    ? 'Life happens. This week is out of the count, so your streak is safe.'
    : complete
      ? comeback
        ? 'Comeback! You won your streak back. That’s what strong looks like.'
        : justFinished
          ? weeks > 1
            ? `Promise kept. That’s ${weeks} weeks in a row of keeping your word to yourself.`
            : 'Promise kept. That’s your first week, and the hardest one to start.'
          : 'Promise kept this week. Rest days count too: they’re when you get stronger.'
      : comeback
        ? `Last week slipped. Show up ${target} times this week, one extra, to win your streak back.`
        : `${left === 1 ? 'One more workout' : `${left} more workouts`} to keep your promise${weeks > 0 ? ' and your streak' : ''}.`;

  return (
    <Card tone={complete ? 'pink' : undefined} style={comeback && !complete && !paused ? styles.comebackCard : undefined}>
      <View style={styles.head}>
        <View style={[styles.flame, weeks > 0 && !paused && { backgroundColor: comeback && !complete ? colors.warning : colors.salmonDeep }]}>
          <Ionicons
            name={paused ? 'pause' : 'flame'}
            size={22}
            color={weeks > 0 && !paused ? colors.white : colors.salmonDeep}
          />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="heading" accessibilityRole="header">
            {title}
          </AppText>
          <AppText variant="small" color={colors.inkSoft}>
            {line}
          </AppText>
        </View>
      </View>

      {!paused ? (
        <View style={styles.dots} accessibilityLabel={`${done} of ${target} workouts done this week`}>
          {Array.from({ length: Math.max(target, done) }, (_, i) => (
            <View key={i} style={[styles.dot, i < done && styles.dotOn, i === target - 1 && comeback && i >= done && styles.dotExtra]}>
              {i < done ? <Ionicons name="checkmark" size={14} color={colors.white} /> : null}
            </View>
          ))}
          <AppText variant="small" color={colors.inkSoft} style={{ marginLeft: space.xs }}>
            {done} of {target} this week
          </AppText>
        </View>
      ) : null}

      {onChange ? (
        <View style={{ marginTop: space.md, gap: space.xs }}>
          {paused ? (
            <Button label="I’m back this week" variant="secondary" onPress={() => run(unpauseWeek)} loading={busy} />
          ) : !streak.promised && !complete ? (
            <Button
              label="Make this week’s promise"
              onPress={() => {
                setDays(base);
                setSheet('promise');
              }}
            />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Your promise: ${base} days this week. Change it`}
              onPress={() => {
                setDays(base);
                setSheet('promise');
              }}
              style={styles.linkRow}
            >
              <Ionicons name="ribbon-outline" size={16} color={colors.salmonDeep} />
              <AppText variant="small" color={colors.salmonDeep} style={{ fontWeight: '700' }}>
                Your promise: {base} day{base === 1 ? '' : 's'} this week{comeback ? ' + 1 comeback' : ''} · Change
              </AppText>
            </Pressable>
          )}
          {!paused && !complete && (streak.pauses_left ?? 0) > 0 ? (
            <Pressable accessibilityRole="button" onPress={() => setSheet('pause')} style={styles.linkRow}>
              <Ionicons name="leaf-outline" size={16} color={colors.inkSoft} />
              <AppText variant="small" color={colors.inkSoft}>
                Life happens? Pause this week
              </AppText>
            </Pressable>
          ) : null}
          {(streak.best ?? 0) > weeks && !paused ? (
            <AppText variant="small" color={colors.inkSoft}>
              Your best: {streak.best} weeks in a row.
            </AppText>
          ) : null}
        </View>
      ) : null}

      <Sheet visible={sheet === 'promise'} onClose={() => setSheet('none')} title="How many days will you show up this week?">
        <AppText color={colors.inkSoft} style={{ marginBottom: space.md }}>
          Pick what you can really do. A small promise kept beats a big one broken.
        </AppText>
        <View style={styles.dayRow}>
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <View key={n} style={{ flex: 1 }}>
              <Chip big label={`${n}`} selected={days === n} onPress={() => setDays(n)} accessibilityLabel={`${n} day${n === 1 ? '' : 's'}`} />
            </View>
          ))}
        </View>
        {done > days + (comeback ? 1 : 0) ? null : (
          <AppText variant="small" color={colors.inkSoft} style={{ marginVertical: space.sm }}>
            {comeback
              ? `Last week slipped, so add one extra to win your streak back: ${Math.min(7, days + 1)} workouts this week.`
              : 'Keep it and your streak grows. Miss it and next week is your comeback.'}
          </AppText>
        )}
        {error ? (
          <AppText variant="small" color={colors.danger} style={{ marginBottom: space.sm }}>
            {error}
          </AppText>
        ) : null}
        <Button label={`I promise: ${days} day${days === 1 ? '' : 's'}`} onPress={() => run(() => makePromise(days))} loading={busy} />
      </Sheet>

      <Sheet visible={sheet === 'pause'} onClose={() => setSheet('none')} title="Pause this week?">
        <AppText color={colors.inkSoft} style={{ marginBottom: space.md }}>
          This week won’t count either way, so your streak is safe. You have {streak.pauses_left} pause
          {streak.pauses_left === 1 ? '' : 's'} left this year. What’s going on?
        </AppText>
        <View style={{ gap: space.sm }}>
          {PAUSE_REASONS.map((r) => (
            <Pressable
              key={r.v}
              accessibilityRole="button"
              disabled={busy}
              onPress={() => run(() => pauseWeek(r.v as PauseReason))}
              style={({ pressed }) => [styles.reason, pressed && { backgroundColor: colors.pinkSoft }]}
            >
              <AppText variant="bodyStrong">{r.label}</AppText>
            </Pressable>
          ))}
        </View>
        {error ? (
          <AppText variant="small" color={colors.danger} style={{ marginTop: space.sm }}>
            {error}
          </AppText>
        ) : null}
      </Sheet>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flame: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.pinkSoft, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.md, flexWrap: 'wrap' },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.salmon, alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: colors.salmonDeep, borderColor: colors.salmonDeep },
  dotExtra: { borderColor: colors.warning, borderStyle: 'dashed' },
  comebackCard: { borderWidth: 2, borderColor: colors.warning },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 },
  dayRow: { flexDirection: 'row', gap: 6 },
  reason: {
    minHeight: 52,
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
