import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackHeader } from '@/components/BackHeader';
import { AppText, Button, Card } from '@/components/ui';
import { INVITE_REWARD, myRewards, Rewards, setShareTheme, ShareTheme, THEMES } from '@/lib/engagement';
import { colors, radius, space, fonts } from '@/theme';

const EARN = [
  { icon: 'barbell' as const, label: 'Finish a workout', pts: 10 },
  { icon: 'ribbon' as const, label: 'Keep your weekly promise', pts: 50 },
  { icon: 'refresh' as const, label: 'Make a comeback week', pts: 30 },
  { icon: 'trophy' as const, label: 'Complete the monthly challenge', pts: 100 },
  { icon: 'people' as const, label: 'A friend you invite joins on the yearly plan', pts: 200 },
];

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

function daysUntil(isoDate: string) {
  return Math.max(0, Math.ceil((new Date(`${isoDate}T23:59:59`).getTime() - Date.now()) / 86400000));
}

/** Glow points, her level, this month's challenge and the share-card themes she has unlocked. */
export default function RewardsScreen() {
  const router = useRouter();
  const [r, setR] = useState<Rewards | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      myRewards()
        .then(setR)
        .catch(() => setError('Could not load your points'));
    }, []),
  );

  const pick = async (t: ShareTheme) => {
    if (!r) return;
    setR({ ...r, share_theme: t });
    try {
      await setShareTheme(t);
    } catch {
      setError('Could not save that theme');
    }
  };

  const pct = r?.next_level_at ? Math.min(1, (r.points - r.level_start) / (r.next_level_at - r.level_start)) : 1;
  const ch = r?.challenge;
  const daysLeft = ch ? daysUntil(ch.ends_on) : 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.blush }} edges={['top', 'bottom']}>
      <BackHeader title="Glow points" fallback="/workout" />
      {!r && !error ? <ActivityIndicator color={colors.salmonDeep} style={{ marginTop: space.xl }} /> : null}
      {error ? <AppText color={colors.danger} style={{ paddingHorizontal: space.lg }}>{error}</AppText> : null}
      {r ? (
        <ScrollView contentContainerStyle={styles.body}>
          <Card tone="pink">
            <AppText variant="small" color={colors.inkSoft} style={{ fontWeight: '800', letterSpacing: 1 }}>
              LEVEL {r.level}
            </AppText>
            <AppText style={styles.level}>{r.level_name}</AppText>
            <AppText variant="bodyStrong">{r.points.toLocaleString()} Glow points</AppText>
            <View style={styles.bar}>
              <View style={[styles.barFill, { width: `${Math.round(pct * 100)}%` }]} />
            </View>
            <AppText variant="small" color={colors.inkSoft}>
              {r.next_level_at
                ? `${(r.next_level_at - r.points).toLocaleString()} points to ${r.next_level_name}`
                : 'Top level. You’re an icon.'}
            </AppText>
          </Card>

          {ch ? (
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <Ionicons name="trophy" size={22} color={ch.complete ? colors.success : colors.salmonDeep} />
                <AppText variant="heading" style={{ flex: 1 }}>
                  {ch.title}
                </AppText>
              </View>
              <AppText color={colors.inkSoft} style={{ marginVertical: space.xs }}>
                {ch.blurb}
              </AppText>
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${Math.round(Math.min(1, ch.done / ch.goal) * 100)}%` }]} />
              </View>
              <AppText variant="small" color={ch.complete ? colors.success : colors.inkSoft} style={{ fontWeight: '700' }}>
                {ch.complete ? 'Challenge complete: +100 points!' : `${ch.done} of ${ch.goal} workouts · ${daysLeft} day${daysLeft === 1 ? '' : 's'} left`}
              </AppText>
            </Card>
          ) : null}

          <Card>
            <AppText variant="heading" style={{ marginBottom: space.sm }}>
              How you earn
            </AppText>
            {EARN.map((e) => (
              <View key={e.label} style={styles.earn}>
                <Ionicons name={e.icon} size={18} color={colors.salmonDeep} />
                <AppText style={{ flex: 1 }}>{e.label}</AppText>
                <AppText variant="bodyStrong">+{e.pts}</AppText>
              </View>
            ))}
            <AppText variant="small" color={colors.inkSoft} style={{ marginTop: space.sm }}>
              So far: {plural(r.breakdown.workouts, 'workout')}, {plural(r.breakdown.kept_weeks, 'promise')} kept,{' '}
              {plural(r.breakdown.comebacks, 'comeback')}, {plural(r.breakdown.challenges, 'challenge')},{' '}
              {plural(r.breakdown.friends, 'friend')}.
            </AppText>
          </Card>

          <Card>
            <AppText variant="heading">Share-card themes</AppText>
            <AppText variant="small" color={colors.inkSoft} style={{ marginBottom: space.md }}>
              Unlock a new look for your workout share cards as you level up.
            </AppText>
            <View style={styles.themes}>
              {THEMES.map((t) => {
                const locked = r.level < t.level;
                const on = r.share_theme === t.v;
                return (
                  <Pressable
                    key={t.v}
                    accessibilityRole="button"
                    accessibilityLabel={locked ? `${t.label}, unlocks at level ${t.level}` : `${t.label} theme`}
                    accessibilityState={{ selected: on, disabled: locked }}
                    disabled={locked}
                    onPress={() => pick(t.v)}
                    style={[styles.theme, { backgroundColor: t.bg }, on && styles.themeOn]}
                  >
                    {locked ? (
                      <Ionicons name="lock-closed" size={18} color={t.fg} />
                    ) : (
                      <AppText variant="small" color={t.fg} style={{ fontWeight: '800' }}>
                        Aa
                      </AppText>
                    )}
                    <AppText variant="small" color={t.fg} style={{ fontWeight: '700' }}>
                      {locked ? `Lv ${t.level}` : t.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </Card>

          <Card>
            <AppText variant="heading">Bring a friend: 2 months free each</AppText>
            <AppText color={colors.inkSoft} style={{ marginVertical: space.sm }}>
              Invite a friend to your circle. {INVITE_REWARD} You also get 200 points.
            </AppText>
            <Button label="Invite from my circle" variant="secondary" onPress={() => router.push('/circle')} />
          </Card>
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  body: { padding: space.lg, paddingTop: space.sm, gap: space.md, maxWidth: 560, width: '100%', alignSelf: 'center', paddingBottom: space.xxl },
  // lineHeight must fit the 34pt name: without it the body line height cut the top of the letters off.
  level: { fontSize: 34, lineHeight: 42, fontFamily: fonts.display, color: colors.ink, marginVertical: 2 },
  bar: { height: 10, borderRadius: 5, backgroundColor: colors.surface, overflow: 'hidden', marginVertical: space.sm, borderWidth: 1, borderColor: colors.border },
  barFill: { height: '100%', backgroundColor: colors.salmonDeep, borderRadius: 5 },
  earn: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 6 },
  themes: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  theme: { width: 72, height: 72, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', gap: 2 },
  themeOn: { borderWidth: 3, borderColor: colors.salmonDeep },
});
