import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui';
import type { WorkoutSummary } from '@/lib/history';
import { toDisplay, unitLabel } from '@/workout/session';
import { colors, radius, space } from '@/theme';

type Units = 'metric' | 'imperial';

export const SOURCE_LABEL = { plan: 'My Plan', single: 'Single workout', custom: 'Custom' } as const;

/** One finished workout in a list; opens its detail. */
export function WorkoutRow({ w, units }: { w: WorkoutSummary; units: Units }) {
  const router = useRouter();
  const d = new Date(w.started_at);
  const sets = w.set_logs?.[0]?.count ?? 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${w.title ?? 'Workout'}, ${d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}, ${w.minutes ?? 0} minutes, ${sets} sets${w.calories_kcal ? `, about ${w.calories_kcal} calories` : ''}`}
      onPress={() => router.push({ pathname: '/history/workout/[id]', params: { id: w.id } })}
      style={({ pressed }) => [styles.wRow, pressed && { backgroundColor: colors.pinkSoft }]}
    >
      <View style={styles.dateBox}>
        <AppText style={{ fontSize: 12, lineHeight: 14, fontWeight: '700' }} color={colors.salmonDeep}>
          {d.toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}
        </AppText>
        <AppText style={{ fontSize: 17, lineHeight: 21, fontWeight: '800' }}>{d.getDate()}</AppText>
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong">{w.title ?? 'Workout'}</AppText>
        <AppText variant="small" color={colors.inkSoft}>
          {SOURCE_LABEL[w.source]} · {w.minutes ?? 0} min · {sets} sets
          {w.calories_kcal ? ` · ${w.calories_kcal} kcal` : ''}
          {Number(w.total_volume_kg) > 0 ? ` · ${Math.round(toDisplay(Number(w.total_volume_kg), units)).toLocaleString()} ${unitLabel(units)}` : ''}
        </AppText>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.inkSoft} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.sm,
    paddingRight: space.md,
    marginBottom: space.sm,
    minHeight: 56,
  },
  dateBox: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.pinkSoft, alignItems: 'center', justifyContent: 'center' },
});
