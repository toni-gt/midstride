import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui';
import { colors } from '@/theme';

const SIZE = 148;
const NATIVE = Platform.OS !== 'web';
const RING = 8;
const ICON = 52;

/**
 * The "building your plan" animation: a spinning ring around a gently pulsing dumbbell, with a
 * percentage that counts up toward `progress` (0 to 1). Respects the phone's reduce-motion setting.
 */
export function PlanLoader({ progress }: { progress: number }) {
  const [spin] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(0));
  const [shown] = useState(() => new Animated.Value(0));
  const [pct, setPct] = useState(0);
  const [still, setStill] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
  }, []);

  useEffect(() => {
    if (still) return;
    const s = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: NATIVE }));
    const p = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
        Animated.timing(pulse, { toValue: 0, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
      ]),
    );
    s.start();
    p.start();
    return () => {
      s.stop();
      p.stop();
    };
  }, [spin, pulse, still]);

  // Count up smoothly to the current stage.
  useEffect(() => {
    const id = shown.addListener(({ value }) => setPct(Math.round(value * 100)));
    Animated.timing(shown, { toValue: progress, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => shown.removeListener(id);
  }, [progress, shown]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });
  const fillHeight = shown.interpolate({ inputRange: [0, 1], outputRange: [0, ICON], extrapolate: 'clamp' });

  return (
    <View style={styles.wrap} accessible accessibilityRole="progressbar" accessibilityLabel="Building your plan" accessibilityValue={{ min: 0, max: 100, now: pct }}>
      <View style={styles.track} />
      <Animated.View style={[styles.arc, { transform: [{ rotate }] }]} />
      <Animated.View style={[styles.center, { transform: [{ scale }] }]}>
        {/* The dumbbell fills with colour from the bottom up as the plan is built. */}
        <View style={styles.icon}>
          <MaterialCommunityIcons name="dumbbell" size={ICON} color="#F6C9BF" />
          <Animated.View style={[styles.fill, { height: fillHeight }]}>
            <MaterialCommunityIcons name="dumbbell" size={ICON} color={colors.salmonDeep} style={styles.fillIcon} />
          </Animated.View>
        </View>
        <AppText style={styles.pct}>{pct}%</AppText>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: SIZE, height: SIZE, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  track: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, borderWidth: RING, borderColor: 'rgba(253,226,220,0.9)' },
  // A quarter-and-a-bit of the ring in salmon; spinning it reads as a loader.
  arc: {
    position: 'absolute',
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: RING,
    borderColor: 'transparent',
    borderTopColor: colors.salmonDeep,
    borderRightColor: colors.salmonDeep,
  },
  center: {
    width: SIZE - RING * 2 - 16,
    height: SIZE - RING * 2 - 16,
    borderRadius: SIZE,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  icon: { width: ICON, height: ICON },
  fill: { position: 'absolute', left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  fillIcon: { position: 'absolute', left: 0, bottom: 0 },
  pct: { fontSize: 18, lineHeight: 22, fontWeight: '800', color: colors.ink },
});
