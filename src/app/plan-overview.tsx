import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArtBanner } from '@/components/art';
import { AppText } from '@/components/ui';
import { formatDay, loadPlanOverview, phaseList, PlanOverview, SPLIT_LABEL } from '@/lib/plan';
import { minutesLabel } from '@/lib/time';
import { colors, radius, space } from '@/theme';

// The whole plan, told as phases, with each week's sessions as day chips.
export default function PlanOverviewScreen() {
  const router = useRouter();
  const [o, setO] = useState<PlanOverview | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadPlanOverview()
      .then(setO)
      .catch((e) => setError(e?.message ?? 'Could not load your plan'));
  }, []);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/workout'));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.blush }} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <AppText variant="title" accessibilityRole="header">
          Plan overview
        </AppText>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={styles.close} hitSlop={8}>
          <Ionicons name="close" size={24} color={colors.ink} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingTop: 0, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        {error ? <AppText color={colors.danger}>{error}</AppText> : null}
        {o === undefined && !error ? <ActivityIndicator color={colors.salmonDeep} size="large" /> : null}
        {o ? (
          <>
            <ArtBanner seed={o.plan.id} height={120} style={{ padding: space.lg, justifyContent: 'flex-end', marginBottom: space.lg }}>
              <AppText variant="heading" style={{ fontStyle: 'italic', fontWeight: '800' }}>
                {o.plan.weeks} weeks · {o.plan.days_per_week} days a week
              </AppText>
              <AppText color={colors.ink}>
                {SPLIT_LABEL[o.plan.split]} · about {minutesLabel(o.plan.minutes)}
              </AppText>
            </ArtBanner>

            {phaseList(o.plan.weeks).map((p, i) => (
              <View key={p.name + p.from} style={styles.phase}>
                <View style={styles.rail}>
                  <View style={[styles.node, p.name === 'Recovery' && { backgroundColor: colors.peach }]}>
                    <AppText variant="bodyStrong" color={p.name === 'Recovery' ? colors.ink : colors.white}>
                      {i + 1}
                    </AppText>
                  </View>
                  <View style={styles.line} />
                </View>
                <View style={{ flex: 1, paddingBottom: space.lg }}>
                  <AppText variant="heading">{p.name}</AppText>
                  <AppText variant="small" color={colors.inkSoft}>
                    {p.from === p.to ? `Week ${p.from}` : `Weeks ${p.from}–${p.to}`} · {p.blurb}
                  </AppText>
                  {Array.from({ length: p.to - p.from + 1 }, (_, k) => p.from + k).map((week) => (
                    <View key={week} style={{ marginTop: space.sm }}>
                      <AppText variant="small" color={colors.inkSoft} style={{ fontWeight: '600' }}>
                        Week {week}
                      </AppText>
                      <View style={styles.chips}>
                        {o.workouts
                          .filter((w) => w.week === week)
                          .map((w) => (
                            <View
                              key={w.id}
                              style={[styles.dayChip, w.status === 'done' && { backgroundColor: colors.pinkSoft, borderColor: colors.salmon }]}
                              accessibilityLabel={`${w.title}, ${formatDay(w.scheduled_on)}${w.status === 'done' ? ', done' : ''}`}
                            >
                              {w.status === 'done' ? <Ionicons name="checkmark" size={14} color={colors.success} /> : null}
                              <AppText style={{ fontSize: 13, lineHeight: 18 }}>{formatDay(w.scheduled_on)}</AppText>
                            </View>
                          ))}
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: space.lg,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  phase: { flexDirection: 'row', gap: space.md },
  rail: { alignItems: 'center', width: 36 },
  node: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.salmonDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: { flex: 1, width: 2, backgroundColor: colors.border, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  dayChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
