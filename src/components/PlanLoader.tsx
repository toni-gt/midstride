import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui';
import { colors } from '@/theme';

const NATIVE = Platform.OS !== 'web';
const ICON = 84; // the glyph's box; turned level, the dumbbell is wider than this
const WIDTH = 112; // room for the level dumbbell
const HEIGHT = ICON; // tall enough that the plates are never clipped
const TURN = '-45deg'; // the icon is drawn on a diagonal: turn it level

/**
 * The "building your plan" animation: a level dumbbell that fills with colour from left to right
 * as the percentage counts up toward `progress` (0 to 1), with a gentle pulse while it works.
 * Respects the phone's reduce-motion setting (no pulse; the fill still shows progress).
 */
export function PlanLoader({ progress }: { progress: number }) {
  const [pulse] = useState(() => new Animated.Value(0));
  const [shown] = useState(() => new Animated.Value(0));
  const [pct, setPct] = useState(0);
  const [still, setStill] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
  }, []);

  useEffect(() => {
    if (still) return;
    const p = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
        Animated.timing(pulse, { toValue: 0, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
      ]),
    );
    p.start();
    return () => p.stop();
  }, [pulse, still]);

  // Count up smoothly to the current stage.
  useEffect(() => {
    const id = shown.addListener(({ value }) => setPct(Math.round(value * 100)));
    Animated.timing(shown, { toValue: progress, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => shown.removeListener(id);
  }, [progress, shown]);

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });
  const fillWidth = shown.interpolate({ inputRange: [0, 1], outputRange: [0, WIDTH], extrapolate: 'clamp' });

  return (
    <View style={styles.wrap} accessible accessibilityRole="progressbar" accessibilityLabel="Building your plan" accessibilityValue={{ min: 0, max: 100, now: pct }}>
      <Animated.View style={[styles.bell, { transform: [{ scale }] }]}>
        <MaterialCommunityIcons name="dumbbell" size={ICON} color="#5A3A33" style={styles.glyph} />
        <Animated.View style={[styles.fill, { width: fillWidth }]}>
          <MaterialCommunityIcons name="dumbbell" size={ICON} color={colors.salmonDeep} style={styles.glyph} />
        </Animated.View>
      </Animated.View>
      <AppText style={styles.pct}>{pct}%</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'center', alignItems: 'center', gap: 4 },
  bell: { width: WIDTH, height: HEIGHT },
  // Both copies sit in exactly the same place; the coloured one is cut off at the fill line.
  glyph: {
    position: 'absolute',
    left: (WIDTH - ICON) / 2,
    top: (HEIGHT - ICON) / 2,
    width: ICON,
    height: ICON,
    transform: [{ rotate: TURN }],
  },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, overflow: 'hidden' },
  pct: { fontSize: 20, lineHeight: 26, fontWeight: '800', color: colors.ink },
});
