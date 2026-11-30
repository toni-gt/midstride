import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { colors, gradients, radius } from '@/theme';

type IconName = keyof typeof Ionicons.glyphMap;

const CATEGORY_ICON: Record<string, IconName> = {
  strength: 'barbell-outline',
  warmup: 'flame-outline',
  mobility: 'sync-outline',
  stretch: 'leaf-outline',
  balance: 'footsteps-outline',
  pelvic_floor: 'flower-outline',
  cardio: 'heart-outline',
};

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function artGradient(seed: string) {
  return gradients.art[hash(seed) % gradients.art.length];
}

/** Square thumbnail for an exercise: soft gradient + category icon (no stock photos). */
export function ExerciseArt({ name, category, size = 64 }: { name: string; category: string; size?: number }) {
  return (
    <LinearGradient
      colors={artGradient(name)}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ width: size, height: size, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }}
    >
      <Ionicons name={CATEGORY_ICON[category] ?? 'barbell-outline'} size={size * 0.45} color={colors.salmonPressed} />
    </LinearGradient>
  );
}

/** Wide decorative banner used on program cards and detail headers. */
export function ArtBanner({ seed, height = 140, style, children }: { seed: string; height?: number; style?: ViewStyle; children?: ReactNode }) {
  const g = artGradient(seed);
  const h = hash(seed);
  return (
    <LinearGradient colors={g} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[{ height, borderRadius: radius.xl, overflow: 'hidden' }, style]}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 300 140" preserveAspectRatio="xMidYMid slice">
          <Circle cx={230 + (h % 40)} cy={30} r={70} fill={colors.white} opacity={0.25} />
          <Circle cx={40} cy={140} r={60} fill={colors.white} opacity={0.18} />
          <Path d="M0 110 C 80 80, 160 140, 300 90 L300 140 L0 140 Z" fill={colors.salmon} opacity={0.22} />
        </Svg>
      </View>
      {children}
    </LinearGradient>
  );
}
