import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode } from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { demoFor } from '@/content/demos';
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

/**
 * Square thumbnail for an exercise: a small photo of the move when one exists,
 * otherwise a soft gradient with the category icon. `seed` only varies the fallback colours.
 */
export function ExerciseArt({
  name,
  category,
  size = 64,
  seed,
  kind,
}: {
  name: string;
  category: string;
  size?: number;
  seed?: string;
  kind?: string | null;
}) {
  const demo = demoFor(name, kind);
  return (
    <LinearGradient
      colors={artGradient(seed ?? name)}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ width: size, height: size, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
    >
      {demo ? (
        <Image
          source={{ uri: demo.thumb }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={demo.thumb}
          accessibilityIgnoresInvertColors
          accessible={false}
        />
      ) : (
        <Ionicons name={CATEGORY_ICON[category] ?? 'barbell-outline'} size={size * 0.45} color={colors.salmonPressed} />
      )}
    </LinearGradient>
  );
}

/** Start and finish positions side by side, as two equal squares. Returns null if the exercise has no photos. */
export function DemoPair({ name, kind, style }: { name: string; kind?: string | null; style?: ViewStyle }) {
  const demo = demoFor(name, kind);
  if (!demo) return null;
  return (
    <View style={[styles.pair, style]} accessible accessibilityRole="image" accessibilityLabel={`${name}: start and finish positions`}>
      {(['start', 'end'] as const).map((k) => (
        <View key={k} style={styles.pairCell}>
          <View style={styles.pairFrame}>
            <Image
              source={{ uri: demo[k] }}
              // The small photo is already on the phone and shows the finish position, so it stands in instantly.
              placeholder={k === 'end' ? { uri: demo.thumb } : undefined}
              placeholderContentFit="cover"
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              cachePolicy="memory-disk"
              priority="high"
              transition={100}
            />
          </View>
          <Text style={styles.pairLabel}>{k === 'start' ? 'Start' : 'Finish'}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', justifyContent: 'center', gap: 10, alignSelf: 'stretch' },
  pairCell: { flex: 1, maxWidth: 260, gap: 6 },
  pairFrame: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.pinkSoft,
  },
  pairLabel: { textAlign: 'center', fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.inkSoft },
});

/** Wide decorative banner used on program cards and detail headers. */
export function ArtBanner({ seed, height = 140, style, children }: { seed: string; height?: number; style?: ViewStyle; children?: ReactNode }) {
  const g = artGradient(seed);
  const h = hash(seed);
  return (
    <LinearGradient colors={g} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[{ height, borderRadius: radius.xl, overflow: 'hidden' }, style]}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 300 140" preserveAspectRatio="xMidYMid slice">
          <Circle cx={230 + (h % 40)} cy={30} r={70} fill={colors.light} opacity={0.08} />
          <Circle cx={40} cy={140} r={60} fill={colors.light} opacity={0.06} />
          <Path d="M0 110 C 80 80, 160 140, 300 90 L300 140 L0 140 Z" fill={colors.salmon} opacity={0.22} />
        </Svg>
      </View>
      {children}
    </LinearGradient>
  );
}
