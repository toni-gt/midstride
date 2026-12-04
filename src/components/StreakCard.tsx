import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { AppText, Card } from '@/components/ui';
import type { StreakInfo } from '@/lib/reminders';
import { colors, space } from '@/theme';

/** Her weekly streak and this week's workouts as dots. `justFinished` celebrates a week completed now. */
export function StreakCard({ streak, justFinished = false }: { streak: StreakInfo; justFinished?: boolean }) {
  const { weeks, this_week_done: done, this_week_target: target, week_complete: complete } = streak;
  const left = Math.max(0, target - done);
  const title =
    weeks > 0 ? `${weeks}-week streak` : complete ? 'Week complete' : done > 0 ? 'Your week is underway' : 'Start your streak';
  const line = complete
    ? justFinished
      ? weeks > 1
        ? `Week done. That’s ${weeks} weeks in a row of keeping your word to yourself.`
        : 'Week done. That’s your first week, and the hardest one to start.'
      : 'This week is done. Rest days count too: they’re when you get stronger.'
    : `${left === 1 ? 'One more workout' : `${left} more workouts`} to complete this week${weeks > 0 ? ' and keep your streak' : ''}.`;

  return (
    <Card tone={complete ? 'pink' : undefined}>
      <View style={styles.head}>
        <View style={[styles.flame, weeks > 0 && { backgroundColor: colors.salmonDeep }]}>
          <Ionicons name="flame" size={22} color={weeks > 0 ? colors.white : colors.salmonDeep} />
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
      <View style={styles.dots} accessibilityLabel={`${done} of ${target} workouts done this week`}>
        {Array.from({ length: Math.max(target, done) }, (_, i) => (
          <View key={i} style={[styles.dot, i < done && styles.dotOn]}>
            {i < done ? <Ionicons name="checkmark" size={14} color={colors.white} /> : null}
          </View>
        ))}
        <AppText variant="small" color={colors.inkSoft} style={{ marginLeft: space.xs }}>
          {done} of {target} this week
        </AppText>
      </View>
      {streak.pass_available && weeks > 0 ? (
        <AppText variant="small" color={colors.inkSoft} style={{ marginTop: space.xs }}>
          Life happens: one missed week a month won’t break your streak.
        </AppText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flame: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.pinkSoft, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.md, flexWrap: 'wrap' },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.salmon, alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: colors.salmonDeep, borderColor: colors.salmonDeep },
});
