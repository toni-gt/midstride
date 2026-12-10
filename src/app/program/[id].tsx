import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import { ProgramCover } from '@/components/ProgramCover';
import { AppText, Button, Card, Chip, shadow, Stat } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { phaseList } from '@/lib/plan';
import { programById, challengeName } from '@/lib/programs';
import { GYM_EQUIPMENT } from '@/onboarding/toProfile';
import { supabase } from '@/lib/supabase';
import { colors, space } from '@/theme';
import { syncReminders } from '@/lib/reminders';

/** Workout lengths she can choose for a challenge, up to 90 minutes. */
const TIME_CHOICES = [10, 20, 30, 45, 60, 75, 90];

export default function ProgramDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { session } = useAuth();
  const p = programById(id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gymAsk, setGymAsk] = useState(false);
  const [minutes, setMinutes] = useState<number>(p?.minutes ?? 30);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/programs'));

  // Gym programs: if her equipment has no machines, ask before building.
  const onStart = async () => {
    if (!p || !session) return;
    if (p.needsGym && !gymAsk) {
      const { data } = await supabase.from('gym_profiles').select('equipment').eq('is_default', true).maybeSingle();
      const eq: string[] = data?.equipment ?? [];
      if (!eq.includes('machine')) {
        setGymAsk(true);
        return;
      }
    }
    start(false);
  };

  const start = async (switchToGym: boolean) => {
    if (!p || !session) return;
    setBusy(true);
    setError(null);
    if (switchToGym) {
      const { error: gErr } = await supabase
        .from('gym_profiles')
        .update({ name: 'Gym', equipment: GYM_EQUIPMENT })
        .eq('user_id', session.user.id)
        .eq('is_default', true);
      if (gErr) {
        setBusy(false);
        setError(gErr.message);
        return;
      }
    }
    const { error: pErr } = await supabase
      .from('profiles')
      .update({ days_per_week: p.days, weekly_target: p.days, minutes_pref: minutes, goal: p.goal })
      .eq('id', session.user.id);
    if (pErr) {
      setBusy(false);
      setError(pErr.message);
      return;
    }
    const { error: gErr } = await supabase.rpc('generate_plan', { p_weeks: p.weeks, p_program: p.id });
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
        <Button label="Back to challenges" variant="secondary" onPress={back} />
      </SafeAreaView>
    );
  }


  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.blush }} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: 120, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        <ProgramCover id={p.cover ?? p.id} height={240} style={{ padding: space.lg, justifyContent: 'space-between', marginBottom: space.lg }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} style={styles.back} hitSlop={8}>
            <Ionicons name="chevron-back" size={24} color={colors.ink} />
          </Pressable>
          <View>
            <AppText style={styles.goal}>{p.goalLabel}</AppText>
            <AppText variant="title">{challengeName(p)}</AppText>
            <AppText variant="heading" color={colors.salmonDeep}>{p.name}</AppText>
          </View>
        </ProgramCover>

        <View style={[styles.stats, shadow]}>
          <Stat value={String(p.weeks)} label="weeks" />
          <Stat value={String(p.days)} label="days / week" />
          <Stat value={String(minutes)} label="minutes" />
        </View>

        <Card>
          <AppText variant="heading" style={{ marginBottom: 2 }}>
            Time per workout
          </AppText>
          <AppText variant="small" color={colors.inkSoft} style={{ marginBottom: space.sm }}>
            Pick what fits your day. Longer workouts get more sets and exercises.
          </AppText>
          <View style={styles.times}>
            {TIME_CHOICES.map((m) => (
              <Chip key={m} label={`${m} min`} selected={minutes === m} onPress={() => setMinutes(m)} />
            ))}
          </View>
        </Card>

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
          {phaseList(p.weeks).map((ph) => (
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
        {gymAsk ? (
          <Card style={{ marginTop: space.md }}>
            <AppText variant="bodyStrong" style={{ marginBottom: 4 }}>
              This plan is built around gym machines
            </AppText>
            <AppText variant="small" color={colors.inkSoft} style={{ marginBottom: space.md }}>
              Your equipment is set to home. Do you train at a gym?
            </AppText>
            <Button label="Yes, I train at a gym" onPress={() => start(true)} loading={busy} />
            <Button label="Keep my home equipment" variant="secondary" onPress={() => start(false)} disabled={busy} style={{ marginTop: space.sm }} />
          </Card>
        ) : null}
        {error ? (
          <AppText color={colors.danger} style={{ marginTop: space.sm }}>
            {error}
          </AppText>
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        <Button label="Start this challenge" onPress={onStart} loading={busy} style={{ ...shadow, minHeight: 50, width: '100%', maxWidth: 512 }} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(42,28,25,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goal: { fontSize: 28, lineHeight: 34, fontWeight: '900', fontStyle: 'italic', color: colors.ink },
  stats: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 24, paddingVertical: space.md, marginBottom: space.lg },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  footer: { position: 'absolute', left: 0, right: 0, bottom: space.lg, paddingHorizontal: space.lg, alignItems: 'center' },
});
