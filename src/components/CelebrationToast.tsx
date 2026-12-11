import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, shadow } from '@/components/ui';
import { type Celebration, onCelebration } from '@/lib/milestones';
import { toDisplay, unitLabel, useSession } from '@/workout/session';
import { colors, radius, space } from '@/theme';

const SHOW_MS = 3800;

const PR_TITLE: Record<string, string> = {
  max_weight: 'Heaviest weight yet',
  max_reps: 'Most reps yet',
  max_volume: 'Biggest set yet',
};

/** Drops in from the top the moment she earns a badge or beats a personal best. Taps dismiss it. */
export function CelebrationToast() {
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const units = session?.units ?? 'imperial';
  const [queue, setQueue] = useState<Celebration[]>([]);
  const current = queue[0] ?? null;
  const [y] = useState(() => new Animated.Value(-200));

  useEffect(() => onCelebration((c) => setQueue((q) => [...q, c])), []);

  const dismiss = useCallback(() => {
    Animated.timing(y, { toValue: -200, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start(() => setQueue((q) => q.slice(1)));
  }, [y]);

  useEffect(() => {
    if (!current) return;
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    Animated.spring(y, { toValue: 0, useNativeDriver: Platform.OS !== 'web', friction: 7 }).start();
    const t = setTimeout(dismiss, SHOW_MS);
    return () => clearTimeout(t);
  }, [current, y, dismiss]);

  if (!current) return null;

  const isBadge = current.kind === 'badge';
  const title = isBadge ? 'Badge unlocked' : PR_TITLE[current.pr];
  const name = isBadge ? current.name : current.exercise;
  const detail = isBadge
    ? current.description
    : current.pr === 'max_reps'
      ? `${current.value} reps, up from ${current.previous}`
      : `${fmt(current.value, units)} ${unitLabel(units)}, up from ${fmt(current.previous, units)} ${unitLabel(units)}`;

  return (
    <Animated.View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + space.sm, transform: [{ translateY: y }] }]}>
      <Pressable
        onPress={dismiss}
        accessibilityRole="alert"
        accessibilityLabel={`${title}. ${name}. ${detail ?? ''}`}
        style={[styles.card, shadow]}
      >
        <View style={styles.medal}>
          <MaterialCommunityIcons name={isBadge ? 'medal' : 'trophy'} size={28} color={colors.white} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="small" color={colors.salmonDeep} style={styles.kicker}>
            {title}
          </AppText>
          <AppText variant="heading">{name}</AppText>
          {detail ? (
            <AppText variant="small" color={colors.inkSoft}>
              {detail}
            </AppText>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

function fmt(kg: number, units: 'metric' | 'imperial') {
  const v = toDisplay(kg, units);
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.md, right: space.md, zIndex: 1000, alignItems: 'center' },
  card: {
    width: '100%',
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.salmon,
  },
  medal: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.salmon, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
});
