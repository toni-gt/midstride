import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArtBanner } from '@/components/art';
import { AppText, Button, Card, shadow, Stat } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { phaseList } from '@/lib/plan';
import { programById } from '@/lib/programs';
import { supabase } from '@/lib/supabase';
import { colors, space } from '@/theme';
import { syncReminders } from '@/lib/reminders';

export default function ProgramDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { session } = useAuth();
  const p = programById(id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/library'));

  const start = async () => {
    if (!p || !session) return;
    setBusy(true);
    setError(null);
    const { error: pErr } = await supabase
      .from('profiles')
      .update({ days_per_week: p.days, weekly_target: p.days, minutes_pref: p.minutes, goal: p.goal })
      .eq('id', session.user.id);
    if (pErr) {
      setBusy(false);
      setError(pErr.message);
      return;
    }
    const { error: gErr } = await supabase.rpc('generate_plan', { p_weeks: p.weeks });
    setBusy(false);
    if (gErr) {
      setError(gErr.message);
      return;
    }
    syncReminders().catch(() => {});
    router.replace('/workout');
  };

  if (!p) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.blush, padding: space.lg }}>
        <AppText>That plan could not be found.</AppText>
        <Button label="Back to Library" variant="secondary" onPress={back} />
      </SafeAreaView>
    );
  }

  // Deload is the final week of plans of four weeks or more, matching generate_plan.
  const deload = p.weeks >= 4 ? p.weeks : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.blush }} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: 120, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        <ArtBanner seed={p.id} height={220} style={{ padding: space.lg, justifyContent: 'space-between', marginBottom: space.lg }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} style={styles.back} hitSlop={8}>
            <Ionicons name="chevron-back" size={24} color={colors.ink} />
          </Pressable>
          <View>
            <AppText style={styles.goal}>{p.goalLabel}</AppText>
            <AppText variant="heading">{p.name}</AppText>
          </View>
        </ArtBanner>

        <View style={[styles.stats, shadow]}>
          <Stat value={String(p.weeks)} label="weeks" />
          <Stat value={String(p.days)} label="days / week" />
          <Stat value={String(p.minutes)} label="minutes" />
        </View>

        <AppText style={{ marginBottom: space.lg }}>{p.blurb}</AppText>

        <Card>
          <AppText variant="heading" style={{ marginBottom: space.sm }}>
            Good for
          </AppText>
          {p.forWho.map((f) => (
            <View key={f} style={{ flexDirection: 'row', gap: space.sm, marginBottom: 4 }}>
              <Ionicons name="checkmark-circle" size={20} color={colors.salmonDeep} style={{ marginTop: 3 }} />
              <AppText style={{ flex: 1 }}>{f}</AppText>
            </View>
          ))}
        </Card>

        <Card>
          <AppText variant="heading" style={{ marginBottom: space.sm }}>
            How it unfolds
          </AppText>
          {phaseList(p.weeks, deload).map((ph) => (
            <View key={ph.name + ph.from} style={{ marginBottom: space.sm }}>
              <AppText variant="bodyStrong">
                {ph.name} · {ph.from === ph.to ? `week ${ph.from}` : `weeks ${ph.from}–${ph.to}`}
              </AppText>
              <AppText variant="small" color={colors.inkSoft}>
                {ph.blurb}
              </AppText>
            </View>
          ))}
        </Card>

        <AppText variant="small" color={colors.inkSoft}>
          Exercises are picked for your joints, equipment and experience. Starting this replaces your current plan; your workout
          history and records stay.
        </AppText>
        {error ? (
          <AppText color={colors.danger} style={{ marginTop: space.sm }}>
            {error}
          </AppText>
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        <Button label="Start this plan" onPress={start} loading={busy} style={{ ...shadow, minHeight: 50, width: '100%', maxWidth: 512 }} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goal: { fontSize: 28, lineHeight: 34, fontWeight: '900', fontStyle: 'italic', color: colors.ink },
  stats: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 24, paddingVertical: space.md, marginBottom: space.lg },
  footer: { position: 'absolute', left: 0, right: 0, bottom: space.lg, paddingHorizontal: space.lg, alignItems: 'center' },
});
