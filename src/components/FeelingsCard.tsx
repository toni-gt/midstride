import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { AppText, Card } from '@/components/ui';
import { MOODS_AFTER, moodStats, proofLine, type MoodLog } from '@/lib/feelings';
import { colors, space } from '@/theme';

/** "How training makes you feel": her own before/after answers for the chosen range. */
export function FeelingsCard({ logs }: { logs: MoodLog[] }) {
  const s = moodStats(logs);
  const after = MOODS_AFTER.find((m) => m.value === s.topAfter);
  return (
    <Card>
      <AppText variant="heading" accessibilityRole="header">
        How training makes you feel
      </AppText>
      {s.rated === 0 ? (
        <AppText color={colors.inkSoft} style={{ marginTop: space.xs }}>
          Tap how you feel before and after your workouts. In a few sessions you’ll see what training does for you.
        </AppText>
      ) : (
        <>
          <View style={styles.row}>
            <View style={styles.big}>
              <AppText style={styles.num}>
                {s.better}/{s.rated}
              </AppText>
              <AppText variant="small" color={colors.inkSoft}>
                workouts left you feeling better
              </AppText>
            </View>
            {after ? (
              <View style={styles.big}>
                <Ionicons name={after.icon as keyof typeof Ionicons.glyphMap} size={28} color={colors.salmonDeep} />
                <AppText variant="small" color={colors.inkSoft}>
                  most often you finish {after.label.toLowerCase()}
                </AppText>
              </View>
            ) : null}
          </View>
          {proofLine(s) ? (
            <AppText variant="bodyStrong" style={{ marginTop: space.sm }}>
              {proofLine(s)}
            </AppText>
          ) : null}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, marginTop: space.sm },
  big: { flex: 1, gap: 2 },
  num: { fontSize: 28, lineHeight: 34, fontWeight: '900', color: colors.salmonDeep },
});
