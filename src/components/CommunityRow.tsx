import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, shadow } from '@/components/ui';
import { Cheer, CircleSummary, markCheersSeen, myCircles, myRewards, Rewards, unseenCheers } from '@/lib/engagement';
import { colors, radius, space } from '@/theme';

/** Workout tab: new cheers from friends, her circle, and her Glow points level. */
export function CommunityRow() {
  const router = useRouter();
  const [circles, setCircles] = useState<CircleSummary[] | null>(null);
  const [rewards, setRewards] = useState<Rewards | null>(null);
  const [cheers, setCheers] = useState<Cheer[]>([]);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      Promise.all([myCircles().catch(() => []), myRewards().catch(() => null), unseenCheers().catch(() => [])]).then(
        ([c, r, ch]) => {
          if (!live) return;
          setCircles(c);
          setRewards(r);
          setCheers(ch);
        },
      );
      return () => {
        live = false;
      };
    }, []),
  );

  const first = circles?.[0];
  const pct = rewards?.next_level_at
    ? Math.min(1, (rewards.points - rewards.level_start) / (rewards.next_level_at - rewards.level_start))
    : 1;

  return (
    <View style={{ gap: space.sm }}>
      {cheers.length ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            markCheersSeen();
            setCheers([]);
            const id = cheers[0].circle_id;
            if (id) router.push(`/circle/${id}`);
          }}
          style={[styles.cheer, shadow]}
        >
          <AppText style={{ fontSize: 22 }}>{cheers[0].kind === 'cheer' ? '🎉' : '👋'}</AppText>
          <View style={{ flex: 1 }}>
            <AppText variant="bodyStrong">
              {cheers[0].kind === 'cheer' ? `${cheers[0].from} cheered you on` : `${cheers[0].from} nudged you`}
              {cheers.length > 1 ? ` (+${cheers.length - 1} more)` : ''}
            </AppText>
            <AppText variant="small" color={colors.inkSoft}>
              {cheers[0].kind === 'cheer' ? 'Proud of you. Keep going!' : 'Your week is waiting for you.'}
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.inkSoft} />
        </Pressable>
      ) : null}

      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={first ? `Your circle ${first.name}, ${first.streak}-week circle streak` : 'Start a circle with friends'}
          onPress={() => router.push(first && circles?.length === 1 ? `/circle/${first.id}` : '/circle')}
          style={({ pressed }) => [styles.tile, shadow, pressed && { opacity: 0.9 }]}
        >
          <View style={styles.tileHead}>
            <Ionicons name="people" size={18} color={colors.salmonDeep} />
            <AppText variant="small" color={colors.inkSoft} style={{ fontWeight: '700' }}>
              {first ? (circles!.length > 1 ? `${circles!.length} circles` : 'My circle') : 'Circle'}
            </AppText>
          </View>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {first ? first.name : 'Invite friends'}
          </AppText>
          <AppText variant="small" color={colors.inkSoft} numberOfLines={1}>
            {first ? (first.streak > 0 ? `🔥 ${first.streak}-week circle streak` : `${first.members} of 6 · keep it together`) : 'Keep each other going'}
          </AppText>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={rewards ? `${rewards.points} Glow points, level ${rewards.level_name}` : 'Glow points'}
          onPress={() => router.push('/rewards')}
          style={({ pressed }) => [styles.tile, shadow, pressed && { opacity: 0.9 }]}
        >
          <View style={styles.tileHead}>
            <Ionicons name="sparkles" size={18} color={colors.salmonDeep} />
            <AppText variant="small" color={colors.inkSoft} style={{ fontWeight: '700' }}>
              {rewards ? rewards.level_name : 'Glow points'}
            </AppText>
          </View>
          <AppText variant="bodyStrong">{rewards ? `${rewards.points.toLocaleString()} pts` : '—'}</AppText>
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${Math.round(pct * 100)}%` }]} />
          </View>
          {rewards?.challenge && !rewards.challenge.complete ? (
            <AppText variant="small" color={colors.inkSoft} numberOfLines={1}>
              {rewards.challenge.title}: {rewards.challenge.done}/{rewards.challenge.goal}
            </AppText>
          ) : null}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm },
  tile: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.md, gap: 4, minHeight: 104 },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.pinkSoft, overflow: 'hidden', marginTop: 4 },
  barFill: { height: 6, borderRadius: 3, backgroundColor: colors.salmonDeep },
  cheer: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.md },
});
