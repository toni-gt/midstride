import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { ArtBanner } from '@/components/art';
import { radius } from '@/theme';

// Cover photos for Library programs (assets/programs/<program id>.jpg).
// A program without a photo falls back to the soft art banner.
const COVERS: Record<string, number> = {
  'ten-minute-start': require('../../assets/programs/ten-minute-start.jpg'),
  'strong-bones': require('../../assets/programs/strong-bones.jpg'),
  'muscle-keeper': require('../../assets/programs/muscle-keeper.jpg'),
  'joint-kind': require('../../assets/programs/joint-kind.jpg'),
  'upper-lower': require('../../assets/programs/upper-lower.jpg'),
  'shift-worker': require('../../assets/programs/shift-worker.jpg'),
  'push-pull-legs': require('../../assets/programs/push-pull-legs.jpg'),
  'machine-starter': require('../../assets/programs/machine-starter.jpg'),
  'gym-glutes': require('../../assets/programs/gym-glutes.jpg'),
  'gym-strength': require('../../assets/programs/gym-strength.jpg'),
};

export const hasCover = (id: string) => id in COVERS;

/** Photo cover with a soft fade on the left so the label on top stays readable. */
export function ProgramCover({ id, height, style, children }: { id: string; height: number; style?: ViewStyle; children?: ReactNode }) {
  const src = COVERS[id];
  if (!src) return <ArtBanner seed={id} height={height} style={style}>{children}</ArtBanner>;
  return (
    <View style={[{ height, borderRadius: radius.xl, overflow: 'hidden' }, style]}>
      <Image source={src} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="right center" transition={150} accessible={false} />
      <LinearGradient
        colors={['rgba(255,244,241,0.92)', 'rgba(255,244,241,0.55)', 'rgba(255,244,241,0)']}
        locations={[0, 0.45, 0.8]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}
